import { addCharges, simplifyDebts, splitByWeights, splitEqual, type Allocation, type Transfer } from "@/lib/money";

export type Person = {
  id: string;
  name: string;
  color: number;
  bank?: string | null;
  accountNo?: string | null;
  payQr?: string | null;
  addedAt?: string;
  detailsAt?: string;
};

export type Join = { at: string };

export type Charges = { subtotalMinor: number; serviceBp?: number; taxBp?: number };

export type ItemLine = { name: string; amountMinor: number; offMinor?: number; printedMinor?: number; who: string[] };

export type Payer = { id: string; amountMinor: number };

export type Item = {
  id: string;
  name: string;
  amountMinor: number;
  payers: Payer[];
  participants: string[];
  overrides: Record<string, number>;
  charges?: Charges;
  lines?: ItemLine[];
  addedAt?: string;
  editedAt?: string;
  joins?: Record<string, Join>;
};

export const pays = (item: Pick<Item, "payers">, id: string) => item.payers.some((p) => p.id === id);
export const payerLabel = (item: Pick<Item, "payers">, nameOf: (id: string) => string) =>
  item.payers.map((p) => nameOf(p.id)).join(" & ");

export type PreviewItem = Item & { newPeople?: Person[] };

export type BillDoc = {
  title: string;
  currency: "MYR";
  createdAt: string;
  people: Person[];
  items: Item[];
  ownerId?: string | null;
  locked?: boolean;
  ownEdits?: boolean;
};

export type Payment = {
  id: string;
  from: string;
  to: string;
  amountMinor: number;
  byRole: "member" | "owner";
  createdAt: string;
  proofs?: string[];
};

export const PROOFS_PER_PAYMENT = 5;

export type BillRights = {
  people?: Record<string, string>;
  items?: Record<string, string>;
  joins?: Record<string, Record<string, string>>;
  payments?: Record<string, string>;
};

export type Mine = {
  owner: boolean;
  people: string[];
  items: string[];
  joins: { itemId: string; personId: string }[];
};

export type ItemSplit =
  { ok: true; shares: Allocation } | { ok: false; error: "empty" | "over" | "under"; diff: number };

export function splitItem(
  amountMinor: number,
  participants: readonly string[],
  overrides: Readonly<Record<string, number>>,
): ItemSplit {
  if (participants.length === 0) return { ok: false, error: "empty", diff: 0 };
  const fixed: Allocation = {};
  for (const id of participants) if (overrides[id] !== undefined) fixed[id] = overrides[id];
  const fixedSum = Object.values(fixed).reduce((s, v) => s + v, 0);
  if (fixedSum > amountMinor) return { ok: false, error: "over", diff: fixedSum - amountMinor };

  const free = participants.filter((id) => fixed[id] === undefined);
  const rest = amountMinor - fixedSum;
  if (free.length === 0) {
    return rest === 0 ? { ok: true, shares: fixed } : { ok: false, error: "under", diff: rest };
  }
  return { ok: true, shares: { ...fixed, ...splitEqual(rest, free) } };
}

export const baseOf = (item: Pick<Item, "amountMinor" | "charges">) => item.charges?.subtotalMinor ?? item.amountMinor;

const inOrder = (ids: readonly string[], order?: readonly string[]) =>
  order ? [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)) : ids;

export function taxShares(
  item: Pick<Item, "amountMinor" | "charges">,
  shares: Allocation,
  order?: readonly string[],
): Allocation {
  const { charges } = item;
  const taxed = inOrder(
    Object.keys(shares).filter((id) => shares[id] > 0),
    order,
  );
  if (!charges?.taxBp || baseOf(item) === item.amountMinor || taxed.length === 0) return {};
  const rated = addCharges(charges.subtotalMinor, charges);
  return rated.total > 0 ? splitEqual(Math.round((rated.tax * item.amountMinor) / rated.total), taxed) : {};
}

export function withCharges(
  item: Pick<Item, "amountMinor" | "charges">,
  shares: Allocation,
  overrides: Readonly<Record<string, number>>,
  order?: readonly string[],
): Allocation {
  if (baseOf(item) === item.amountMinor || !Object.values(shares).some((v) => v > 0)) return shares;
  const each = taxShares(item, shares, order);
  const tax = Object.values(each).reduce((sum, v) => sum + v, 0);
  const scaled = splitByWeights(item.amountMinor - tax, shares);
  const total: Allocation = {};
  for (const id of Object.keys(shares)) total[id] = scaled[id] + (each[id] ?? 0);
  const free = inOrder(
    Object.keys(shares).filter((id) => overrides[id] === undefined),
    order,
  );
  if (free.length < 2) return total;
  return {
    ...total,
    ...splitEqual(
      free.reduce((sum, id) => sum + total[id], 0),
      free,
    ),
  };
}

export function baseShares(item: Item, order?: readonly string[]): Allocation {
  const result = splitItem(baseOf(item), inOrder(item.participants, order), item.overrides);
  return result.ok ? result.shares : {};
}

export const itemShares = (item: Item, order?: readonly string[]): Allocation =>
  withCharges(item, baseShares(item, order), item.overrides, order);

export function billShares(doc: BillDoc): Map<string, Allocation> {
  const spare: Record<string, number> = {};
  const out = new Map<string, Allocation>();
  for (const item of doc.items) {
    const order = [...item.participants].sort(
      (a, b) => (spare[a] ?? 0) - (spare[b] ?? 0) || item.participants.indexOf(a) - item.participants.indexOf(b),
    );
    const shares = itemShares(item, order);
    const free = item.participants.filter((id) => item.overrides[id] === undefined && id in shares);
    const high = Math.max(...free.map((id) => shares[id]));
    if (free.length > 1 && high - Math.min(...free.map((id) => shares[id])) === 1)
      for (const id of free) if (shares[id] === high) spare[id] = (spare[id] ?? 0) + 1;
    out.set(item.id, shares);
  }
  return out;
}

export function sharesIn(doc: BillDoc, item: Item): Allocation {
  const items = doc.items.some((i) => i.id === item.id)
    ? doc.items.map((i) => (i.id === item.id ? item : i))
    : [...doc.items, item];
  return billShares({ ...doc, items }).get(item.id) ?? {};
}

export function ownerOf(doc: BillDoc): Person | undefined {
  return doc.ownerId === undefined ? doc.people[0] : doc.people.find((p) => p.id === doc.ownerId);
}

export function activePeople(doc: BillDoc): Person[] {
  if (doc.items.length === 0) return doc.people;
  return doc.people.filter((p) => doc.items.some((i) => pays(i, p.id) || i.participants.includes(p.id)));
}

export function latestMemberChange(doc: BillDoc, after = ""): string {
  const times = [
    ...doc.people.flatMap((p) => [p.addedAt, p.detailsAt]),
    ...doc.items.flatMap((i) => [i.addedAt, i.editedAt, ...Object.values(i.joins ?? {}).map((j) => j.at)]),
  ];
  return times.reduce<string>((latest, at) => (at && at > latest ? at : latest), after);
}

function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  const next = { ...record };
  delete next[key];
  return next;
}

function withJoins(item: Item, joins: Record<string, Join>): Item {
  const next = { ...item };
  delete next.joins;
  return Object.keys(joins).length > 0 ? { ...next, joins } : next;
}

function mergeJoins(server: Item | undefined, local: Item, seenAt: string, people: Set<string>): Item {
  if (!server || (!server.joins && !local.joins)) return local;
  const joins = { ...local.joins };
  const overrides = { ...local.overrides };
  let participants = local.participants;

  for (const id of Object.keys(joins)) {
    if (server.joins?.[id]) continue;
    delete joins[id];
    delete overrides[id];
    participants = participants.filter((p) => p !== id);
  }
  for (const [id, join] of Object.entries(server.joins ?? {})) {
    if (join.at <= seenAt || !people.has(id) || joins[id]?.at === join.at) continue;
    joins[id] = join;
    if (!participants.includes(id)) participants = [...participants, id];
    const written = server.overrides[id];
    if (written === undefined || !splitItem(baseOf(local), participants, { ...overrides, [id]: written }).ok)
      delete overrides[id];
    else overrides[id] = written;
  }
  if (!splitItem(baseOf(local), participants, overrides).ok) return local;
  return withJoins({ ...local, participants, overrides }, joins);
}

export function mergeMemberChanges(server: BillDoc, local: BillDoc, seenAt: string): BillDoc {
  const serverPeople = new Map(server.people.map((p) => [p.id, p]));
  const localPeople = new Set(local.people.map((p) => p.id));
  const people = [
    ...local.people
      .filter((p) => !p.addedAt || serverPeople.has(p.id))
      .map((p) => {
        const current = serverPeople.get(p.id);
        return current?.detailsAt && current.detailsAt > seenAt
          ? {
              ...p,
              bank: current.bank,
              accountNo: current.accountNo,
              payQr: current.payQr,
              detailsAt: current.detailsAt,
            }
          : p;
      }),
    ...server.people.filter((p) => p.addedAt && p.addedAt > seenAt && !localPeople.has(p.id)),
  ];
  const known = new Set(people.map((p) => p.id));

  const serverItems = new Map(server.items.map((i) => [i.id, i]));
  const localItems = new Set(local.items.map((i) => i.id));
  const kept = local.items
    .filter((i) => !i.addedAt || serverItems.has(i.id))
    .map((i) => {
      const current = serverItems.get(i.id);
      return current?.editedAt && current.editedAt > seenAt ? current : mergeJoins(current, i, seenAt, known);
    });
  const fresh = server.items.filter(
    (i) =>
      i.addedAt &&
      i.addedAt > seenAt &&
      !localItems.has(i.id) &&
      i.payers.every((p) => known.has(p.id)) &&
      i.participants.every((id) => known.has(id)),
  );

  const merged: BillDoc = { ...local, people, items: [...kept, ...fresh] };
  delete merged.locked;
  delete merged.ownEdits;
  return { ...merged, ...(server.locked ? { locked: true } : {}), ...(server.ownEdits ? { ownEdits: true } : {}) };
}

export function withNewPeople(
  doc: BillDoc,
  added: readonly { id: string; name: string }[],
  at: string,
): BillDoc | null {
  const names = new Set(doc.people.map((p) => p.name.toLowerCase()));
  const ids = new Set(doc.people.map((p) => p.id));
  let color = doc.people.reduce((max, p) => Math.max(max, p.color + 1), 0);
  const people = [...doc.people];
  for (const { id, name } of added) {
    if (names.has(name.toLowerCase()) || ids.has(id)) return null;
    names.add(name.toLowerCase());
    ids.add(id);
    people.push({ id, name, color: color++ % 100, addedAt: at });
  }
  return { ...doc, people };
}

export function withoutPerson(doc: BillDoc, id: string): BillDoc {
  const items = doc.items
    .map((item) => {
      const overrides = without(item.overrides, id);
      const participants = item.participants.filter((p) => p !== id);
      const fits = splitItem(baseOf(item), participants, overrides).ok;
      return withJoins({ ...item, participants, overrides: fits ? overrides : {} }, without(item.joins ?? {}, id));
    })
    .filter((item) => item.participants.length > 0);
  return {
    ...doc,
    ...(doc.ownerId === id ? { ownerId: null } : {}),
    people: doc.people.filter((p) => p.id !== id),
    items,
  };
}

export function joinShare(item: Item, personId: string, written?: number): number | null {
  const participants = item.participants.includes(personId) ? item.participants : [...item.participants, personId];
  const others = without(item.overrides, personId);
  const overrides = written === undefined ? others : { ...others, [personId]: written };
  const split = splitItem(baseOf(item), participants, overrides);
  const share = split.ok ? (withCharges(item, split.shares, overrides)[personId] ?? 0) : 0;
  return share > 0 ? share : null;
}

export function joinShareIn(doc: BillDoc, item: Item, personId: string, written?: number): number | null {
  const next = withShare(item, personId, written);
  const share = next ? (sharesIn(doc, next)[personId] ?? 0) : 0;
  return share > 0 ? share : null;
}

export function withShare(item: Item, personId: string, written: number | undefined): Item | null {
  if (joinShare(item, personId, written) === null) return null;
  const others = without(item.overrides, personId);
  return {
    ...item,
    participants: item.participants.includes(personId) ? item.participants : [...item.participants, personId],
    overrides: written === undefined ? others : { ...others, [personId]: written },
  };
}

export function joinItem(item: Item, personId: string, written: number | undefined, join: Join): Item | null {
  const next = withShare(item, personId, written);
  return next && { ...next, joins: { ...item.joins, [personId]: join } };
}

export const withItem = (doc: BillDoc, item: Item): BillDoc => ({
  ...doc,
  items: doc.items.map((i) => (i.id === item.id ? item : i)),
});

export function leaveItem(item: Item, personId: string): Item | null {
  const participants = item.participants.filter((p) => p !== personId);
  const overrides = without(item.overrides, personId);
  if (participants.length === 0 || !splitItem(baseOf(item), participants, overrides).ok) return null;
  return withJoins({ ...item, participants, overrides }, without(item.joins ?? {}, personId));
}

export function previewMyBills(
  doc: BillDoc,
  personId: string,
  changes: {
    join: readonly { itemId: string; written?: number }[];
    change: readonly { itemId: string; written?: number }[];
    leave: readonly { itemId: string }[];
  },
): BillDoc {
  const items = new Map(doc.items.map((i) => [i.id, i]));
  for (const { itemId, written } of [...changes.join, ...changes.change]) {
    const item = items.get(itemId);
    const next = item && joinItem(item, personId, written, { at: "" });
    if (next) items.set(itemId, next);
  }
  for (const { itemId } of changes.leave) {
    const item = items.get(itemId);
    const next = item && leaveItem(item, personId);
    if (next) items.set(itemId, next);
  }
  return { ...doc, items: doc.items.map((i) => items.get(i.id) ?? i) };
}

export const previewPayment = (payment: Pick<Payment, "from" | "to" | "amountMinor">): Payment => ({
  ...payment,
  id: "preview",
  byRole: "member",
  createdAt: "",
});

export const canEditItem = (doc: BillDoc, rights: BillRights, item: Item, browser: string) =>
  !doc.ownEdits || Boolean(item.addedAt && rights.items?.[item.id] === browser);

export function withoutOwnItem(doc: BillDoc, rights: BillRights, itemId: string, browser: string): BillDoc | null {
  const hash = rights.items?.[itemId];
  if (!hash || hash !== browser) return null;
  return { ...doc, items: doc.items.filter((i) => i.id !== itemId) };
}

const keep = (record: Readonly<Record<string, string>> = {}, live: (id: string) => boolean) =>
  Object.fromEntries(Object.entries(record).filter(([id]) => live(id)));

export const hasPayDetails = (person: Pick<Person, "bank" | "accountNo" | "payQr">) =>
  Boolean(person.bank || person.accountNo || person.payQr);

export const samePayDetails = (a: Person, b: Person) =>
  (a.bank ?? "") === (b.bank ?? "") &&
  (a.accountNo ?? "") === (b.accountNo ?? "") &&
  (a.payQr ?? "") === (b.payQr ?? "");

export const detailsOpenToName = (doc: BillDoc, person: Person) =>
  person.id !== doc.ownerId && (!hasPayDetails(person) || Boolean(person.detailsAt));

export function canSetDetails(doc: BillDoc, rights: BillRights, personId: string, browser: string, byId: unknown) {
  const person = doc.people.find((p) => p.id === personId);
  if (!person) return false;
  return rights.people?.[personId] === browser || (byId === personId && detailsOpenToName(doc, person));
}

export function ownerDetailsWin(before: BillDoc, after: BillDoc, rights: BillRights) {
  const replaced = new Set(
    after.people
      .filter((p) => {
        const old = before.people.find((o) => o.id === p.id);
        return old && !samePayDetails(old, p);
      })
      .map((p) => p.id),
  );
  return {
    doc: { ...after, people: after.people.map((p) => (replaced.has(p.id) ? { ...p, detailsAt: undefined } : p)) },
    people: Object.fromEntries(Object.entries(rights.people ?? {}).filter(([id]) => !replaced.has(id))),
  };
}

export function liveRights(doc: BillDoc, rights: BillRights): BillRights {
  const people = new Set(doc.people.map((p) => p.id));
  const items = new Map(doc.items.map((i) => [i.id, i]));
  const joins = Object.entries(rights.joins ?? {})
    .map(([itemId, hashes]) => [itemId, keep(hashes, (id) => Boolean(items.get(itemId)?.joins?.[id]))] as const)
    .filter(([, hashes]) => Object.keys(hashes).length > 0);
  return {
    people: keep(rights.people, (id) => people.has(id)),
    items: keep(rights.items, (id) => Boolean(items.get(id)?.addedAt)),
    joins: Object.fromEntries(joins),
    payments: rights.payments ?? {},
  };
}

export function mineOf(rights: BillRights, ownerBrowser: string | null, browser: string | null): Mine {
  const own = (record: Readonly<Record<string, string>> = {}) =>
    browser ? Object.keys(record).filter((id) => record[id] === browser) : [];
  return {
    owner: Boolean(browser && ownerBrowser === browser),
    people: own(rights.people),
    items: own(rights.items),
    joins: Object.entries(rights.joins ?? {}).flatMap(([itemId, hashes]) =>
      own(hashes).map((personId) => ({ itemId, personId })),
    ),
  };
}

export function repeatedName(doc: BillDoc): string | undefined {
  const names = new Set<string>();
  for (const { name } of doc.people) {
    if (names.has(name.toLowerCase())) return name;
    names.add(name.toLowerCase());
  }
  return undefined;
}

export type PersonSummary = {
  id: string;
  share: number;
  paid: number;
  net: number;
};

export type PlanLine = Transfer & {
  paymentId?: string;
  byRole?: Payment["byRole"];
  paidAt?: string;
  proofs?: string[];
};

export type BillSummary = {
  total: number;
  people: PersonSummary[];
  sameShare: number | null;
  balances: Allocation;
  done: PlanLine[];
  remaining: PlanLine[];
};

export function summarize(doc: BillDoc, payments: readonly Payment[] = []): BillSummary {
  const ids = doc.people.map((p) => p.id);
  const share: Allocation = Object.fromEntries(ids.map((id) => [id, 0]));
  const paid: Allocation = Object.fromEntries(ids.map((id) => [id, 0]));
  let total = 0;

  const all = billShares(doc);
  for (const item of doc.items) {
    total += item.amountMinor;
    for (const p of item.payers) paid[p.id] = (paid[p.id] ?? 0) + p.amountMinor;
    for (const [id, amount] of Object.entries(all.get(item.id) ?? {})) share[id] = (share[id] ?? 0) + amount;
  }

  const people = ids.map((id) => ({ id, share: share[id], paid: paid[id], net: paid[id] - share[id] }));
  const active = new Set(activePeople(doc).map((p) => p.id));
  const shares = people.filter((p) => active.has(p.id)).map((p) => p.share);
  const sameShare = shares.length > 0 && shares.every((s) => s === shares[0]) ? shares[0] : null;

  const balances: Allocation = Object.fromEntries(people.map((p) => [p.id, p.net]));
  const counted = payments.filter((p) => p.from in balances && p.to in balances);
  for (const p of counted) {
    balances[p.from] += p.amountMinor;
    balances[p.to] -= p.amountMinor;
  }
  for (const p of [...counted].reverse()) {
    if (Math.abs(balances[p.from]) !== 1) continue;
    balances[p.to] += balances[p.from];
    balances[p.from] = 0;
  }

  return {
    total,
    people,
    sameShare,
    balances,
    done: payments
      .filter((p) => p.from in balances && p.to in balances)
      .map((p) => ({
        from: p.from,
        to: p.to,
        amount: p.amountMinor,
        paymentId: p.id,
        byRole: p.byRole,
        paidAt: p.createdAt,
        proofs: p.proofs,
      })),
    remaining: simplifyDebts(balances).sort(
      (x, y) => ids.indexOf(x.from) - ids.indexOf(y.from) || ids.indexOf(x.to) - ids.indexOf(y.to),
    ),
  };
}

export type SplitWords = { each: string; about: string; others: string; not: string };

export function itemSplitText(
  item: Item,
  people: readonly Person[],
  format: (minor: number) => string,
  words: SplitWords,
): string {
  const shares = itemShares(item);
  const included = people.filter((p) => item.participants.includes(p.id));
  const excluded = people.filter((p) => !item.participants.includes(p.id));
  const value = (p: Person) => shares[p.id] ?? 0;

  let common: number | null = null;
  let best = 1;
  for (const p of included) {
    const near = included.filter((q) => Math.abs(value(q) - value(p)) <= 1).length;
    if (near > best) {
      best = near;
      common = value(p);
    }
  }
  const inGroup = (p: Person) => common !== null && Math.abs(value(p) - common) <= 1;
  const group = included.filter(inGroup);
  const others = included.filter((p) => !inGroup(p));

  const parts = others.map((p) => `${p.name.toUpperCase()} ${format(value(p))}`);
  if (group.length > 0) {
    const sum = group.reduce((s, p) => s + value(p), 0);
    const exact = group.every((p) => value(p) === value(group[0]));
    const amount = exact ? value(group[0]) : Math.round(sum / group.length);
    parts.push(
      `${others.length > 0 ? `${words.others} ` : ""}${exact ? "" : `${words.about} `}${format(amount)} ${words.each}`,
    );
  }
  if (excluded.length > 0) parts.push(`${words.not} ${excluded.map((p) => p.name.toUpperCase()).join(", ")}`);
  return parts.join(" · ");
}

export function evenShare(item: Item, peopleCount: number): { amount: number; exact: boolean } | null {
  if (item.participants.length !== peopleCount || Object.keys(item.overrides).length > 0) return null;
  const values = Object.values(itemShares(item));
  if (values.length === 0) return null;
  const exact = Math.max(...values) === Math.min(...values);
  return { amount: exact ? values[0] : Math.round(item.amountMinor / values.length), exact };
}
