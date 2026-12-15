import { describe, expect, it } from "vitest";
import {
  sharesIn,
  withShare,
  joinShareIn,
  baseShares,
  canEditItem,
  evenShare,
  itemShares,
  joinShare,
  leaveItem,
  withoutPerson,
  itemSplitText,
  latestMemberChange,
  liveRights,
  mineOf,
  canSetDetails,
  mergeMemberChanges,
  ownerDetailsWin,
  repeatedName,
  splitItem,
  summarize,
  taxShares,
  withoutOwnItem,
  type BillDoc,
  type BillRights,
  type Item,
} from "./bill";
import { formatMoney } from "./money";

const people = [
  { id: "h", name: "Haziq", color: 0 },
  { id: "n", name: "Najmi", color: 1 },
  { id: "a", name: "Afiq", color: 2 },
  { id: "i", name: "Imanul", color: 3 },
];
const all = people.map((p) => p.id);

const houseBills: BillDoc = {
  title: "House bills · October",
  currency: "MYR",
  createdAt: "2026-10-05T13:40:00Z",
  people,
  items: [
    { id: "1", name: "Bill api", amountMinor: 20160, payers: [{ id: "a", amountMinor: 20160 }], participants: all, overrides: {} },
    { id: "2", name: "Indah Water", amountMinor: 18000, payers: [{ id: "h", amountMinor: 18000 }], participants: all, overrides: {} },
    { id: "3", name: "Wifi", amountMinor: 9220, payers: [{ id: "h", amountMinor: 9220 }], participants: all, overrides: {} },
  ],
};

describe("withoutOwnItem", () => {
  const mine: Item = { ...houseBills.items[0], id: "mine" };
  const other: Item = { ...houseBills.items[0], id: "other" };
  const doc: BillDoc = { ...houseBills, items: [...houseBills.items, mine, other] };
  const rights: BillRights = { items: { mine: "my-hash", other: "other-hash" } };

  it("lets a member delete their own item", () => {
    expect(withoutOwnItem(doc, rights, "mine", "my-hash")?.items.map((i) => i.id)).toEqual(["1", "2", "3", "other"]);
  });

  it("refuses another member's item", () => {
    expect(withoutOwnItem(doc, rights, "other", "my-hash")).toBeNull();
  });

  it("refuses the owner's item, even with an empty key", () => {
    expect(withoutOwnItem(doc, rights, "1", "my-hash")).toBeNull();
    expect(withoutOwnItem(doc, rights, "1", "")).toBeNull();
  });

  it("refuses an item that does not exist", () => {
    expect(withoutOwnItem(doc, rights, "nope", "my-hash")).toBeNull();
  });
});

describe("liveRights", () => {
  const at = "2026-10-31T10:00:00.000Z";
  const added: Item = { ...houseBills.items[0], id: "added", addedAt: at, joins: { n: { at } } };
  const doc: BillDoc = { ...houseBills, items: [...houseBills.items, added] };
  const rights: BillRights = {
    people: { n: "person", gone: "person" },
    items: { added: "item", 1: "item", gone: "item" },
    joins: { added: { n: "join", a: "join" }, 1: { n: "join" }, gone: { n: "join" } },
  };

  it("keeps only keys that still do something", () => {
    expect(liveRights(doc, rights)).toEqual({
      people: { n: "person" },
      items: { added: "item" },
      joins: { added: { n: "join" } },
      payments: {},
    });
  });

  it("drops the delete key once the owner has edited the item", () => {
    const edited = { ...added, addedAt: undefined };
    const after = liveRights({ ...doc, items: [...houseBills.items, edited] }, rights);
    expect(after.items).toEqual({});
    expect(after.joins).toEqual({ added: { n: "join" } });
  });

  it("works on a bill with no keys yet", () => {
    expect(liveRights(doc, {})).toEqual({ people: {}, items: {}, joins: {}, payments: {} });
  });
});

describe("who can set bank details", () => {
  const at = "2026-11-01T01:00:00.000Z";
  const people = [
    { id: "o", name: "Owner", color: 0 },
    { id: "k", name: "Kane", color: 1 },
    { id: "h", name: "Hana", color: 2, bank: "Maybank", accountNo: "123" },
    { id: "q", name: "Qira", color: 3, payQr: "000201QR" },
    { id: "m", name: "Mira", color: 4, bank: "CIMB", accountNo: "456", detailsAt: at },
  ];
  const doc: BillDoc = { title: "T", currency: "MYR", createdAt: at, ownerId: "o", people, items: [] };

  it("lets someone on a name with no details add them, whoever typed the name", () => {
    expect(canSetDetails(doc, {}, "k", "b1", "k")).toBe(true);
  });

  it("lets someone on a name change details another phone added, so a mistake can be fixed", () => {
    expect(canSetDetails(doc, { people: { m: "b2" } }, "m", "b1", "m")).toBe(true);
  });

  it("refuses someone on a different name", () => {
    expect(canSetDetails(doc, {}, "k", "b1", "h")).toBe(false);
    expect(canSetDetails(doc, {}, "m", "b1", undefined)).toBe(false);
  });

  it("keeps details the owner typed, including a QR on its own", () => {
    expect(canSetDetails(doc, {}, "h", "b1", "h")).toBe(false);
    expect(canSetDetails(doc, {}, "q", "b1", "q")).toBe(false);
  });

  it("lets the phone that added them change them from any name", () => {
    expect(canSetDetails(doc, { people: { m: "b1" } }, "m", "b1", "k")).toBe(true);
  });

  it("never opens the owner's name or an unknown person", () => {
    expect(canSetDetails(doc, {}, "o", "b1", "o")).toBe(false);
    expect(canSetDetails(doc, {}, "nobody", "b1", "nobody")).toBe(false);
  });

  it("makes details the owner's once the owner replaces them", () => {
    const after = { ...doc, people: people.map((p) => (p.id === "m" ? { ...p, accountNo: "999" } : p)) };
    const won = ownerDetailsWin(doc, after, { people: { m: "b1", k: "b2" } });
    expect(won.people).toEqual({ k: "b2" });
    expect(won.doc.people.find((p) => p.id === "m")?.detailsAt).toBeUndefined();
    expect(canSetDetails(won.doc, { people: won.people }, "m", "b1", "m")).toBe(false);
  });

  it("leaves everything alone when the owner saves without changing details", () => {
    const won = ownerDetailsWin(doc, doc, { people: { m: "b1" } });
    expect(won.people).toEqual({ m: "b1" });
    expect(won.doc.people.find((p) => p.id === "m")?.detailsAt).toBe(at);
  });
});

describe("repeatedName", () => {
  const named = (...names: string[]): BillDoc => ({
    ...houseBills,
    people: names.map((name, i) => ({ id: String(i), name, color: i })),
  });

  it("is nothing when every name is different", () => {
    expect(repeatedName(named("Ali", "Abu", "Siti"))).toBeUndefined();
  });

  it("finds a repeat, ignoring capitals", () => {
    expect(repeatedName(named("Ali", "Abu", "ALI"))).toBe("ALI");
  });
});

describe("member items", () => {
  const memberItem: Item = {
    id: "f",
    name: "Petrol",
    amountMinor: 6000,
    payers: [{ id: "n", amountMinor: 6000 }],
    participants: all,
    overrides: {},
    addedAt: "2026-10-31T10:00:00.000Z",
  };
  const withMember: BillDoc = { ...houseBills, items: [...houseBills.items, memberItem] };
  const ids = (doc: BillDoc) => doc.items.map((i) => i.id);

  it("brings in an item the owner has not seen", () => {
    expect(ids(mergeMemberChanges(withMember, houseBills, ""))).toEqual(["1", "2", "3", "f"]);
  });

  it("keeps an item deleted once the owner has seen it", () => {
    expect(ids(mergeMemberChanges(withMember, houseBills, memberItem.addedAt!))).toEqual(["1", "2", "3"]);
  });

  it("drops an item the member undid", () => {
    expect(ids(mergeMemberChanges(houseBills, withMember, memberItem.addedAt!))).toEqual(["1", "2", "3"]);
  });

  it("keeps the owner's edit without a duplicate", () => {
    const edited: Item = { ...memberItem, name: "Petrol + toll", addedAt: undefined };
    const local = { ...houseBills, items: [...houseBills.items, edited] };
    const merged = mergeMemberChanges(withMember, local, "");
    expect(ids(merged)).toEqual(["1", "2", "3", "f"]);
    expect(merged.items[3].name).toBe("Petrol + toll");
  });

  it("does not touch the owner's own items", () => {
    const local = { ...houseBills, items: [...houseBills.items, { ...houseBills.items[0], id: "new" }] };
    expect(ids(mergeMemberChanges(houseBills, local, ""))).toEqual(["1", "2", "3", "new"]);
  });

  it("skips an item for a person the owner removed", () => {
    const local = { ...houseBills, people: people.filter((p) => p.id !== "n"), items: [] };
    expect(ids(mergeMemberChanges(withMember, local, ""))).toEqual([]);
  });

  it("keeps a member's edit made after the owner last looked", () => {
    const edited = { ...houseBills.items[0], name: "Electric", editedAt: "2026-10-31T11:00:00.000Z" };
    const server = { ...houseBills, items: [edited, ...houseBills.items.slice(1)] };
    expect(mergeMemberChanges(server, houseBills, "2026-10-31T10:00:00.000Z").items[0].name).toBe("Electric");
    expect(mergeMemberChanges(server, houseBills, edited.editedAt).items[0].name).toBe("Bill api");
    expect(latestMemberChange(server)).toBe(edited.editedAt);
  });

  it("keeps the owner's setting for who can change bills", () => {
    expect(mergeMemberChanges({ ...houseBills, ownEdits: true }, houseBills, "").ownEdits).toBe(true);
    expect(mergeMemberChanges(houseBills, { ...houseBills, ownEdits: true }, "").ownEdits).toBeUndefined();
  });

  it("lets anyone change any bill unless the owner limits it", () => {
    const rights: BillRights = { items: { f: "mine" } };
    expect(canEditItem(withMember, rights, houseBills.items[0], "other")).toBe(true);
    const limited = { ...withMember, ownEdits: true };
    expect(canEditItem(limited, rights, houseBills.items[0], "mine")).toBe(false);
    expect(canEditItem(limited, rights, memberItem, "other")).toBe(false);
    expect(canEditItem(limited, rights, memberItem, "mine")).toBe(true);
  });

  it("tracks the latest added time", () => {
    expect(latestMemberChange(houseBills)).toBe("");
    expect(latestMemberChange(withMember)).toBe(memberItem.addedAt);
    expect(latestMemberChange(houseBills, "2026-01-01")).toBe("2026-01-01");
  });

  it("settles a trip where each member paid for something different", () => {
    const trio = people.slice(0, 3);
    const everyone = trio.map((p) => p.id);
    const trip: BillDoc = {
      ...houseBills,
      people: trio,
      items: [
        { id: "1", name: "Hotel", amountMinor: 30000, payers: [{ id: "h", amountMinor: 30000 }], participants: everyone, overrides: {} },
        { ...memberItem, id: "2", amountMinor: 6000, payers: [{ id: "n", amountMinor: 6000 }], participants: everyone },
        { ...memberItem, id: "3", name: "Food", amountMinor: 9000, payers: [{ id: "a", amountMinor: 9000 }], participants: everyone },
      ],
    };
    const lines = summarize(trip).remaining.map((l) => [l.from, l.to, l.amount]);
    expect(lines).toEqual([
      ["n", "h", 9000],
      ["a", "h", 6000],
    ]);
  });
});

describe("splitItem", () => {
  it("splits equally by default", () => {
    expect(splitItem(20160, all, {})).toEqual({ ok: true, shares: { h: 5040, n: 5040, a: 5040, i: 5040 } });
  });

  it("re-splits the rest when one amount is typed", () => {
    expect(splitItem(12000, all, { h: 4000 })).toEqual({ ok: true, shares: { h: 4000, n: 2667, a: 2667, i: 2666 } });
  });

  it("flags typed amounts that exceed the bill", () => {
    expect(splitItem(1000, all, { h: 800, n: 300 })).toEqual({ ok: false, error: "over", diff: 100 });
  });

  it("flags when everyone is typed but it doesn't add up", () => {
    expect(splitItem(1000, ["h", "n"], { h: 300, n: 300 })).toEqual({ ok: false, error: "under", diff: 400 });
  });

  it("leaves unticked people out", () => {
    expect(splitItem(900, ["h", "n", "a"], {})).toEqual({ ok: true, shares: { h: 300, n: 300, a: 300 } });
  });
});

describe("summarize (the splitinn screenshot)", () => {
  const s = summarize(houseBills);

  it("totals and equal share", () => {
    expect(s.total).toBe(47380);
    expect(s.sameShare).toBe(11845);
  });

  it("who pays who", () => {
    expect(s.remaining).toEqual([
      { from: "n", to: "h", amount: 11845 },
      { from: "i", to: "h", amount: 3530 },
      { from: "i", to: "a", amount: 8315 },
    ]);
  });

  it("marked payments move from remaining to done", () => {
    const after = summarize(houseBills, [
      { id: "p1", from: "n", to: "h", amountMinor: 11845, byRole: "member", createdAt: "2026-10-05T14:00:00Z" },
    ]);
    expect(after.done).toHaveLength(1);
    expect(after.remaining).toEqual([
      { from: "i", to: "h", amount: 3530 },
      { from: "i", to: "a", amount: 8315 },
    ]);
  });
});

describe("itemSplitText", () => {
  const fmt = (m: number) => formatMoney(m, "MYR").replace(/[^\d.,]/g, "");
  const words = { each: "EACH", about: "ABOUT", others: "OTHERS", not: "NOT" };
  const bill = (amountMinor: number, overrides: Record<string, number> = {}, participants = all) => ({
    id: "x",
    name: "Bill",
    amountMinor,
    payers: [{ id: "h", amountMinor }],
    participants,
    overrides,
  });

  it("an even split", () => {
    expect(itemSplitText(bill(10000), people, fmt, words)).toBe("25.00 EACH");
  });

  it("a sen left over reads as about", () => {
    expect(itemSplitText(bill(10000, {}, ["h", "n", "a"]), people, fmt, words)).toBe("ABOUT 33.33 EACH · NOT IMANUL");
  });

  it("a typed amount, the rest shared", () => {
    expect(itemSplitText(bill(3000, { h: 500 }, ["h", "n", "a"]), people, fmt, words)).toBe(
      "HAZIQ 5.00 · OTHERS 12.50 EACH · NOT IMANUL",
    );
  });

  it("people left out", () => {
    expect(itemSplitText(bill(9000, {}, ["h", "n", "a"]), people, fmt, words)).toBe("30.00 EACH · NOT IMANUL");
  });

  it("only one person", () => {
    expect(itemSplitText(bill(3000, {}, ["n"]), people, fmt, words)).toBe("NAJMI 30.00 · NOT HAZIQ, AFIQ, IMANUL");
  });
});

describe("evenShare", () => {
  const bill = (amountMinor: number, overrides: Record<string, number> = {}, participants = all) => ({
    id: "x",
    name: "Electricity",
    amountMinor,
    payers: [{ id: "h", amountMinor }],
    participants,
    overrides,
  });

  it("is exact when the amount divides evenly", () => {
    expect(evenShare(bill(10000), 4)).toEqual({ amount: 2500, exact: true });
  });

  it("is still an equal split when one sen is left over", () => {
    expect(splitItem(24090, all, {})).toMatchObject({ ok: true, shares: { h: 6023, n: 6023, a: 6022, i: 6022 } });
    expect(evenShare(bill(24090), 4)).toEqual({ amount: 6023, exact: false });
    expect(evenShare(bill(10000, {}, ["h", "n", "a"]), 3)).toEqual({ amount: 3333, exact: false });
  });

  it("is null for typed amounts or people left out", () => {
    expect(evenShare(bill(12000, { h: 4000 }), 4)).toBeNull();
    expect(evenShare(bill(9000, {}, ["h", "n", "a"]), 4)).toBeNull();
  });
});

describe("mineOf", () => {
  const rights: BillRights = {
    people: { a: "me", b: "them" },
    items: { one: "me", two: "them" },
    joins: { one: { a: "me", b: "them" } },
    payments: { p1: "me", p2: "them" },
  };

  it("lists only what this browser added", () => {
    expect(mineOf(rights, "them", "me")).toEqual({
      owner: false,
      people: ["a"],
      items: ["one"],
      joins: [{ itemId: "one", personId: "a" }],
    });
  });

  it("knows the browser that created the bill", () => {
    expect(mineOf({}, "me", "me").owner).toBe(true);
  });

  it("gives nothing to a browser with no key", () => {
    expect(mineOf(rights, null, null)).toEqual({ owner: false, people: [], items: [], joins: [] });
  });
});

describe("service charge and SST", () => {
  const dinner: Item = {
    id: "d",
    name: "Dinner",
    amountMinor: 11660,
    payers: [{ id: "h", amountMinor: 11660 }],
    participants: ["h", "n", "a"],
    overrides: { h: 4000 },
    charges: { subtotalMinor: 10000, serviceBp: 1000, taxBp: 600 },
  };

  it("adds service by what each person had and splits SST equally", () => {
    expect(baseShares(dinner)).toEqual({ h: 4000, n: 3000, a: 3000 });
    expect(itemShares(dinner)).toEqual({ h: 4620, n: 3520, a: 3520 });
  });

  it("splits SST already in a receipt's prices equally between who had something", () => {
    const meal: Item = {
      ...dinner,
      amountMinor: 9850,
      overrides: { h: 802, n: 5660, a: 2830 },
      charges: { subtotalMinor: 9292, taxBp: 600 },
    };
    expect(itemShares(meal)).toEqual({ h: 988, n: 5846, a: 3016 });
    expect(taxShares(meal, baseShares(meal))).toEqual({ h: 186, n: 186, a: 186 });
  });

  it("keeps an equal split within a sen", () => {
    expect(itemShares({ ...dinner, overrides: {} })).toEqual({ h: 3887, n: 3887, a: 3886 });
  });

  it("always adds up to the total on the receipt", () => {
    const scanned: Item = { ...dinner, amountMinor: 11665, overrides: {}, charges: { subtotalMinor: 10000 } };
    const shares = itemShares(scanned);
    expect(Object.values(shares).reduce((s, v) => s + v, 0)).toBe(11665);
    expect(Math.max(...Object.values(shares)) - Math.min(...Object.values(shares))).toBeLessThanOrEqual(1);
  });

  it("works out a joining person's share with charges, from a price before them", () => {
    expect(joinShare(dinner, "i")).toBe(2365);
    expect(joinShare(dinner, "i", 3000)).toBe(3465);
  });

  it("checks typed amounts against the price before charges", () => {
    expect(leaveItem({ ...dinner, overrides: { h: 4000, n: 6000 } }, "a")).not.toBeNull();
    expect(joinShare(dinner, "i", 6001)).toBeNull();
  });

  it("keeps typed amounts when someone else is taken out", () => {
    const doc: BillDoc = { ...houseBills, items: [dinner] };
    expect(withoutPerson(doc, "a").items[0].overrides).toEqual({ h: 4000 });
  });

  it("shows the receipt each person's amount with charges", () => {
    const words = { each: "EACH", about: "ABOUT", others: "OTHERS", not: "NOT" };
    const plain = (minor: number) => formatMoney(minor, "MYR");
    expect(itemSplitText(dinner, people, plain, words)).toBe(
      `HAZIQ ${plain(4620)} · OTHERS ${plain(3520)} EACH · NOT IMANUL`,
    );
  });

  it("totals and who pays who use the amount with charges", () => {
    const summary = summarize({ ...houseBills, items: [dinner] });
    expect(summary.total).toBe(11660);
    expect(summary.remaining).toEqual([
      { from: "n", to: "h", amount: 3520 },
      { from: "a", to: "h", amount: 3520 },
    ]);
  });
});

describe("spare sen across the whole bill", () => {
  const people = ["h", "a", "n", "i"];
  const langkawi: BillDoc = {
    title: "Langkawi trip",
    currency: "MYR",
    createdAt: "2026-12-11T00:00:00.000Z",
    people: people.map((id, color) => ({ id, name: id, color })),
    items: [
      { id: "fuel", name: "Minyak", amountMinor: 7266, payers: [{ id: "h", amountMinor: 7266 }], participants: people, overrides: {} },
      { id: "toll", name: "Toll", amountMinor: 4551, payers: [{ id: "h", amountMinor: 4551 }], participants: people, overrides: {} },
    ],
  };

  it("previews a join with the same sen the bill will charge", () => {
    const [fuel, toll] = langkawi.items;
    const doc = { ...langkawi, items: [fuel, { ...toll, participants: ["h", "a", "n"] }] };
    const joined = withShare(doc.items[1], "i", undefined)!;
    const charged = sharesIn({ ...doc, items: [fuel, joined] }, joined).i;
    expect(joinShareIn(doc, doc.items[1], "i")).toBe(charged);
    expect(charged).toBe(1138);
  });

  it("never leaves anyone more than 1 sen apart", () => {
    const owes = summarize(langkawi).remaining.map((l) => [l.from, l.amount]);
    expect(owes).toEqual([
      ["a", 2954],
      ["n", 2954],
      ["i", 2954],
    ]);
  });

  it("treats 1 sen left after a marked payment as settled", () => {
    const paid = (amountMinor: number) => [
      { id: "p", from: "a", to: "h", amountMinor, byRole: "member" as const, createdAt: "" },
    ];
    for (const amount of [2953, 2955])
      expect(summarize(langkawi, paid(amount)).remaining.map((l) => l.from)).toEqual(["n", "i"]);
    expect(summarize(langkawi, paid(2952)).remaining.map((l) => [l.from, l.amount])).toEqual([
      ["a", 2],
      ["n", 2954],
      ["i", 2954],
    ]);
  });
});
