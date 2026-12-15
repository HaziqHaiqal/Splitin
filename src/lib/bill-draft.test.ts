import { describe, expect, it } from "vitest";
import { addCharges } from "@/lib/money";
import { readDraft, subtotalFor, tickPayer, type DraftInput } from "./bill-draft";

const off = { on: false, text: "10" };
const base: DraftInput = {
  everyone: ["h", "n", "a"],
  isEdit: false,
  name: "Ikan bakar",
  amount: "118.00",
  service: off,
  tax: { on: false, text: "6" },
  kept: null,
  scanned: false,
  paid: "",
  payers: [{ id: "n", value: "" }],
  participants: ["h", "n", "a"],
  overrides: {},
  unpicked: -1,
};

describe("readDraft", () => {
  it("one payer pays the typed amount", () => {
    const d = readDraft(base);
    expect(d.several).toBe(false);
    expect(d.totalMinor).toBe(11800);
    expect(d.payers).toEqual([{ id: "n", amountMinor: 11800 }]);
    expect(d.canSave).toBe(true);
  });

  it("several payers make the total, ignoring the typed amount, in people order", () => {
    const d = readDraft({
      ...base,
      amount: "999.00",
      payers: [
        { id: "a", value: "18.00" },
        { id: "n", value: "100.00" },
      ],
    });
    expect(d.several).toBe(true);
    expect(d.totalMinor).toBe(11800);
    expect(d.amountMinor).toBe(11800);
    expect(d.payers).toEqual([
      { id: "n", amountMinor: 10000 },
      { id: "a", amountMinor: 1800 },
    ]);
    expect(d.canSave).toBe(true);
  });

  it("an empty payer box blocks saving and is named as missing", () => {
    const d = readDraft({
      ...base,
      payers: [
        { id: "n", value: "100.00" },
        { id: "a", value: "" },
      ],
    });
    expect(d.missing).toBe("paid");
    expect(d.unpaid).toBe("a");
    expect(d.canSave).toBe(false);
  });

  it("with charges, several payers' total works the price before charges back", () => {
    const d = readDraft({
      ...base,
      service: { on: true, text: "10" },
      tax: { on: true, text: "6" },
      payers: [
        { id: "n", value: "100.00" },
        { id: "a", value: "16.60" },
      ],
    });
    expect(d.totalMinor).toBe(11660);
    expect(d.amountMinor).toBe(10000);
    expect(d.amountMinor + d.added.service + d.added.tax).toBe(11660);
    expect(d.charges).toEqual({ subtotalMinor: 10000, serviceBp: 1000, taxBp: 600 });
  });

  it("a scanned bill with several payers takes the total paid from them", () => {
    const d = readDraft({
      ...base,
      scanned: true,
      amount: "100.00",
      paid: "118.00",
      kept: { subtotalMinor: 10000, totalMinor: 11800 },
      payers: [
        { id: "n", value: "100.00" },
        { id: "a", value: "10.00" },
      ],
    });
    expect(d.totalMinor).toBe(11000);
    expect(d.asPrinted).toBe(false);
  });

  it("asks for the payer before the amount only once the amount is typed", () => {
    expect(readDraft({ ...base, amount: "", payers: [] }).missing).toBe("amount");
    expect(readDraft({ ...base, payers: [] }).missing).toBe("payer");
  });
});

describe("subtotalFor", () => {
  it("finds the largest price whose charges stay within the total", () => {
    const rates = { serviceBp: 1000, taxBp: 600 };
    for (const total of [1, 99, 11660, 12345]) {
      const s = subtotalFor(total, rates);
      expect(addCharges(s, rates).total).toBeLessThanOrEqual(total);
      expect(addCharges(s + 1, rates).total).toBeGreaterThan(total);
    }
  });
});

describe("tickPayer", () => {
  it("adds a new payer with an empty box and takes a ticked one off", () => {
    const one = [{ id: "n", value: "" }];
    expect(tickPayer(one, "a")).toEqual([...one, { id: "a", value: "" }]);
    expect(tickPayer(one, "n")).toEqual([]);
  });
});
