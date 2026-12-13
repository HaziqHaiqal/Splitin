import { billShares, summarize, type BillDoc, type Item, type Payment, type PlanLine } from "./bill";
import type { Allocation } from "./money";

export type Debt = { from: string; to: string; amount: number };

export type Change =
  | { kind: "new"; from: string; to: string; amount: number }
  | { kind: "more"; from: string; to: string; before: number; added: number; amount: number }
  | {
      kind: "cancel";
      ower: string;
      owed: string;
      owes: number;
      back: number;
      from: string;
      to: string;
      amount: number;
    };

export type ItemStep = { item: Item; shares: Record<string, number>; changes: Change[]; debts: Debt[] };

export type Tally = { id: string; gets: number[]; pays: number[]; net: number };

export type Workings = {
  steps: ItemStep[];
  debts: Debt[];
  tally: Tally[];
  paid: Debt[];
  after: Record<string, number>;
  plan: PlanLine[];
};

const key = (from: string, to: string) => `${from}>${to}`;

const list = (owed: Map<string, number>): Debt[] =>
  [...owed].map(([k, amount]) => {
    const [from, to] = k.split(">");
    return { from, to, amount };
  });

function itemDebts(item: Item, shares: Allocation) {
  const paid = new Map(item.payers.map((p) => [p.id, p.amountMinor]));
  const net = (id: string) => (paid.get(id) ?? 0) - (shares[id] ?? 0);
  const owing = Object.keys(shares)
    .filter((id) => net(id) < 0)
    .map((id) => ({ id, left: -net(id) }));
  const owed = item.payers.filter((p) => net(p.id) > 0).map((p) => ({ id: p.id, left: net(p.id) }));
  const debts: { from: string; to: string; owes: number }[] = [];
  for (const debtor of owing)
    for (const creditor of owed) {
      const owes = Math.min(debtor.left, creditor.left);
      if (owes <= 0) continue;
      debts.push({ from: debtor.id, to: creditor.id, owes });
      debtor.left -= owes;
      creditor.left -= owes;
    }
  return debts;
}

export function workings(doc: BillDoc, payments: readonly Payment[] = []): Workings {
  const owed = new Map<string, number>();
  const steps: ItemStep[] = [];
  const all = billShares(doc);

  for (const item of doc.items) {
    const shares = all.get(item.id) ?? {};
    const changes: Change[] = [];
    for (const { from: id, to: payer, owes } of itemDebts(item, shares)) {
      const before = owed.get(key(id, payer)) ?? 0;
      const back = owed.get(key(payer, id)) ?? 0;
      if (back === 0) {
        owed.set(key(id, payer), before + owes);
        changes.push(
          before === 0
            ? { kind: "new", from: id, to: payer, amount: owes }
            : { kind: "more", from: id, to: payer, before, added: owes, amount: before + owes },
        );
        continue;
      }
      owed.delete(key(payer, id));
      const [from, to] = back >= owes ? [payer, id] : [id, payer];
      const amount = Math.abs(back - owes);
      if (amount > 0) owed.set(key(from, to), amount);
      changes.push({ kind: "cancel", ower: id, owed: payer, owes, back, from, to, amount });
    }
    steps.push({ item, shares, changes, debts: list(owed) });
  }

  const debts = list(owed);
  const ids = doc.people.map((p) => p.id).filter((id) => debts.some((d) => d.from === id || d.to === id));
  const tally = ids.map((id) => {
    const gets = debts.filter((d) => d.to === id).map((d) => d.amount);
    const pays = debts.filter((d) => d.from === id).map((d) => d.amount);
    const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
    return { id, gets, pays, net: sum(gets) - sum(pays) };
  });

  const summary = summarize(doc, payments);
  const paid = summary.done.map((l) => ({ from: l.from, to: l.to, amount: l.amount }));
  return { steps, debts, tally, paid, after: summary.balances, plan: summary.remaining };
}
