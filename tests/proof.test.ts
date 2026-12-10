import { expect, test, type Page } from "@playwright/test";
import {
  BILL,
  button,
  closePhones,
  database,
  must,
  newPhone,
  openAs,
  openFresh,
  paymentRow,
  paymentsOf,
  payLine,
  seed,
  settled,
  sheet,
} from "./helpers";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const photo = (name: string) => ({ name, mimeType: "image/png", buffer: png });
const paid = { from: "n", to: "h", amountMinor: 10000 };

const proofIds = async () =>
  ((await must(database.from("payment_proofs").select("id").eq("bill_id", BILL).order("created_at"))) ?? []).map(
    (row) => row.id as string,
  );
const storedNames = async () =>
  ((await database.storage.from("receipts").list(BILL)).data ?? []).map((file) => file.name);
const stored = async (ids: string[]) => {
  const names = await storedNames();
  return ids.filter((id) => names.includes(id)).length;
};

const addPhotos = (page: Page, ...names: string[]) =>
  sheet(page).getByLabel("Add photo").setInputFiles(names.map(photo));

test.beforeEach(() => seed());
test.afterEach(() => closePhones());

test("the payer attaches photos when marking paid, and anyone with the link can see them", async ({
  page,
  browser,
}) => {
  await openAs(page, "Najmi");
  await payLine(page, "NAJMI", "HAZIQ").click();
  const confirm = sheet(page);
  await expect(confirm.getByText("Proof of payment · optional")).toBeVisible();
  await addPhotos(page, "one.png", "two.png", "three.png");
  await expect(confirm.getByRole("button", { name: /^See photo \d$/ })).toHaveCount(3);
  await confirm.getByRole("button", { name: "Remove photo 3" }).click();
  await expect(confirm.getByRole("button", { name: /^See photo \d$/ })).toHaveCount(2);
  await confirm.getByRole("button", { name: "Mark paid" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await settled(paymentsOf, [paid]);
  await expect.poll(async () => (await proofIds()).length).toBe(2);
  expect(await stored(await proofIds())).toBe(2);
  await expect(button(page, /NAJMI PAYS HAZIQ 100\.00 PAID · with proof/)).toBeVisible();

  const other = await newPhone(browser);
  await openFresh(other);
  await sheet(other).getByRole("button", { name: "Just looking" }).click();
  await expect(sheet(other)).toHaveCount(0);
  await button(other, /NAJMI PAYS HAZIQ 100\.00 PAID · with proof/).click();
  const view = sheet(other);
  await expect(view.getByRole("heading", { name: "Najmi paid Haziq", exact: true })).toBeVisible();
  await expect(view.getByRole("button", { name: "Mark unpaid" })).toHaveCount(0);
  await expect(view.getByLabel("Add photo")).toHaveCount(0);
  await expect(view.getByRole("button", { name: /^Remove photo/ })).toHaveCount(0);
  await view.getByRole("button", { name: "See photo 2" }).click();
  await expect(view.getByRole("heading", { name: "Proof of payment" })).toBeVisible();
  const image = view.getByRole("img", { name: "See photo 2" });
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await view.getByRole("button", { name: "Back" }).click();
  await expect(view.getByRole("heading", { name: "Najmi paid Haziq", exact: true })).toBeVisible();
});

test("a paid line without photos stays closed to others", async ({ page }) => {
  await seed(undefined, { payments: [paymentRow("n", "h", 10000)] });
  await openAs(page, "Afiq");
  await expect(page.getByText(/NAJMI PAYS HAZIQ/)).toBeVisible();
  await expect(payLine(page, "NAJMI", "HAZIQ")).toHaveCount(0);
});

test("the payer adds and removes photos later, and Mark unpaid deletes them", async ({ page }) => {
  await openAs(page, "Najmi");
  await payLine(page, "NAJMI", "HAZIQ").click();
  await sheet(page).getByRole("button", { name: "Mark paid" }).click();
  await settled(paymentsOf, [paid]);
  await expect(button(page, /NAJMI PAYS HAZIQ 100\.00 PAID$/)).toBeVisible();

  await button(page, /NAJMI PAYS HAZIQ 100\.00 PAID/).click();
  const view = sheet(page);
  await expect(view.getByText("Proof of payment · optional")).toBeVisible();
  await addPhotos(page, "late.png");
  await expect.poll(async () => (await proofIds()).length).toBe(1);
  const [first] = await proofIds();
  expect(await stored([first])).toBe(1);
  await expect(view.getByRole("button", { name: "See photo 1" })).toBeEnabled();

  await view.getByRole("button", { name: "Remove photo 1" }).click();
  await expect.poll(proofIds).toEqual([]);
  await expect.poll(() => stored([first])).toBe(0);

  await addPhotos(page, "again.png", "more.png");
  await expect.poll(async () => (await proofIds()).length).toBe(2);
  const kept = await proofIds();
  await expect(
    page.getByRole("button", { name: /NAJMI PAYS HAZIQ 100\.00 PAID · with proof/, includeHidden: true }),
  ).toBeAttached();

  await view.getByRole("button", { name: "Mark unpaid" }).click();
  await settled(paymentsOf, []);
  await expect.poll(proofIds).toEqual([]);
  await expect.poll(() => stored(kept)).toBe(0);
});

test("another phone with the payer's name can add photos, another name only looks", async ({ page, browser }) => {
  await seed(undefined, { payments: [paymentRow("n", "h", 10000)] });
  await openAs(page, "Najmi");
  await button(page, /NAJMI PAYS HAZIQ 100\.00 PAID/).click();
  await addPhotos(page, "other.png");
  await expect.poll(async () => (await proofIds()).length).toBe(1);

  const other = await newPhone(browser);
  await openAs(other, "Afiq");
  await button(other, /NAJMI PAYS HAZIQ 100\.00 PAID · with proof/).click();
  await expect(sheet(other).getByRole("button", { name: "See photo 1" })).toBeVisible();
  await expect(sheet(other).getByLabel("Add photo")).toHaveCount(0);
  await expect(sheet(other).getByRole("button", { name: "Mark unpaid" })).toHaveCount(0);
});

test("only five photos fit on one payment", async ({ page }) => {
  await openAs(page, "Najmi");
  await payLine(page, "NAJMI", "HAZIQ").click();
  await addPhotos(page, "1.png", "2.png", "3.png", "4.png", "5.png", "6.png");
  await expect(sheet(page).getByRole("button", { name: /^See photo \d$/ })).toHaveCount(5);
  await expect(sheet(page).getByText("Up to 5 photos for each payment.")).toBeVisible();
  await expect(sheet(page).getByLabel("Add photo")).toHaveCount(0);
});

test("when the link expires, the cleanup deletes every photo of the bill", async ({ request }) => {
  const payment = paymentRow("n", "h", 10000);
  await seed(undefined, { payments: [payment] });
  const ids = ["proofproofproof1", "proofproofproof2"];
  for (const id of ids) {
    await must(database.storage.from("receipts").upload(`${BILL}/${id}`, png, { contentType: "image/png" }));
    await must(database.from("payment_proofs").insert({ id, bill_id: BILL, payment_id: payment.id }));
  }
  expect(await stored(ids)).toBe(2);

  const kept = await request.get("/api/cleanup", { headers: { authorization: "Bearer test" } });
  expect(kept.ok()).toBe(true);
  expect(await stored(ids)).toBe(2);

  await must(
    database
      .from("bills")
      .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq("id", BILL),
  );
  await must(database.rpc("delete_old_bills"));
  expect(await proofIds()).toEqual([]);

  const cleaned = await request.get("/api/cleanup", { headers: { authorization: "Bearer test" } });
  expect(cleaned.ok()).toBe(true);
  expect(await storedNames()).toEqual([]);
});
