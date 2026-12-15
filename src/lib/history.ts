import { ownerOf, samePayDetails, sharesIn, type BillDoc, type Item } from "./bill";

export type ItemChanges = {
  name?: [string, string];
  amount?: [number, number];
  payer?: [string, string];
  split?: boolean;
  shares?: ShareChange[];
};

export type ShareChange = { name: string; from: number; to: number };

export type StartItem = { name: string; amountMinor: number; payer: string };

export type EventBody =
  | { kind: "created"; items?: StartItem[] }
  | { kind: "item_added"; name: string; amountMinor: number; payer: string }
  | { kind: "item_deleted"; name: string; amountMinor: number }
  | { kind: "item_edited"; name: string; changes: ItemChanges }
  | { kind: "title_changed"; to: string }
  | { kind: "person_added"; name: string }
  | { kind: "person_removed"; name: string }
  | { kind: "person_renamed"; from: string; to: string }
  | { kind: "person_details"; name: string }
  | { kind: "person_joined"; name: string }
  | { kind: "bill_joined"; name: string; amountMinor: number }
  | { kind: "bill_left"; name: string }
  | { kind: "share_changed"; name: string; from: number; to: number }
  | { kind: "locked" }
  | { kind: "unlocked" }
  | { kind: "own_edits" }
  | { kind: "open_edits" }
  | { kind: "paid"; from: string; to: string; amountMinor: number; paymentId?: string }
  | { kind: "unpaid"; from: string; to: string; amountMinor: number };

export type ByRole = "owner" | "member";

export type Who = { role: ByRole; personId?: string; name?: string };

export type BillEvent = EventBody & {
  id: string;
  byRole: ByRole;
  byPersonId?: string;
  byName?: string;
  createdAt: string;
};

export const personName = (doc: BillDoc, id: string) => doc.people.find((p) => p.id === id)?.name ?? "?";

export const payerNames = (doc: BillDoc, item: Item) =>
  item.payers.length === 1
    ? personName(doc, item.payers[0].id)
    : item.payers.map((p) => `${personName(doc, p.id)} ${(p.amountMinor / 100).toFixed(2)}`).join(" + ");

const payKey = (item: Item) => item.payers.map((p) => `${p.id}:${p.amountMinor}`).join(",");

export const createdEvent = (doc: BillDoc): EventBody => ({
  kind: "created",
  items: doc.items.map((i) => ({ name: i.name, amountMinor: i.amountMinor, payer: payerNames(doc, i) })),
});

export const memberWho = (doc: BillDoc, id: unknown): Who => {
  const person = id === doc.ownerId ? undefined : doc.people.find((p) => p.id === id);
  return { role: "member", personId: person?.id, name: person?.name };
};

export const ownerWho = (doc: BillDoc): Who => {
  const person = ownerOf(doc);
  return { role: "owner", personId: person?.id, name: person?.name };
};

const splitKey = (item: Item) =>
  JSON.stringify([
    [...item.participants].sort(),
    Object.entries(item.overrides).sort(([a], [b]) => a.localeCompare(b)),
    item.charges ? [item.charges.subtotalMinor, item.charges.serviceBp ?? 0, item.charges.taxBp ?? 0] : null,
  ]);

function shareChanges(before: BillDoc, old: Item, after: BillDoc, item: Item): ShareChange[] {
  const was = sharesIn(before, old);
  const now = sharesIn(after, item);
  const ids = [...new Set([...old.participants, ...item.participants])];
  return after.people
    .filter((p) => ids.includes(p.id) && (was[p.id] ?? 0) !== (now[p.id] ?? 0))
    .map((p) => ({ name: p.name, from: was[p.id] ?? 0, to: now[p.id] ?? 0 }));
}

export function diffDocs(before: BillDoc, after: BillDoc): EventBody[] {
  const events: EventBody[] = [];
  if (before.title !== after.title) events.push({ kind: "title_changed", to: after.title });

  for (const person of after.people) {
    const old = before.people.find((p) => p.id === person.id);
    if (!old) {
      events.push({ kind: "person_added", name: person.name });
      continue;
    }
    if (old.name !== person.name) events.push({ kind: "person_renamed", from: old.name, to: person.name });
    if (!samePayDetails(old, person)) events.push({ kind: "person_details", name: person.name });
  }
  for (const old of before.people) {
    if (!after.people.some((p) => p.id === old.id)) events.push({ kind: "person_removed", name: old.name });
  }

  for (const item of after.items) {
    const old = before.items.find((i) => i.id === item.id);
    if (!old) {
      events.push({
        kind: "item_added",
        name: item.name,
        amountMinor: item.amountMinor,
        payer: payerNames(after, item),
      });
      continue;
    }
    const changes: ItemChanges = {};
    if (old.name !== item.name) changes.name = [old.name, item.name];
    if (old.amountMinor !== item.amountMinor) changes.amount = [old.amountMinor, item.amountMinor];
    if (payKey(old) !== payKey(item)) changes.payer = [payerNames(before, old), payerNames(after, item)];
    const shares = shareChanges(before, old, after, item);
    if (shares.length > 0) changes.shares = shares;
    else if (splitKey(old) !== splitKey(item)) changes.split = true;
    if (Object.keys(changes).length > 0) events.push({ kind: "item_edited", name: item.name, changes });
  }
  for (const old of before.items) {
    if (!after.items.some((i) => i.id === old.id))
      events.push({ kind: "item_deleted", name: old.name, amountMinor: old.amountMinor });
  }
  return events;
}
