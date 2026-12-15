import { splitItem, withCharges, type Charges, type Payer } from "@/lib/bill";
import { addCharges, parseMoney, parseRate, toInputValue } from "@/lib/money";

export type Rate = { on: boolean; text: string };
export type Kept = { subtotalMinor: number; serviceBp?: number; taxBp?: number; totalMinor: number };
export type PayerEntry = { id: string; value: string };
export type Missing = "name" | "amount" | "payer" | "paid" | "who";

export const parseRM = (value: string) => parseMoney(value, "MYR");
export const inputRM = (minor: number) => toInputValue(minor, "MYR");

export const payerEntriesFrom = (payers: readonly Payer[]): PayerEntry[] =>
  payers.map((p) => ({ id: p.id, value: payers.length > 1 ? inputRM(p.amountMinor) : "" }));

export const tickPayer = (entries: readonly PayerEntry[], id: string): PayerEntry[] =>
  entries.some((p) => p.id === id) ? entries.filter((p) => p.id !== id) : [...entries, { id, value: "" }];

export function subtotalFor(totalMinor: number, rates: { serviceBp?: number; taxBp?: number }) {
  let low = 0;
  let high = totalMinor;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (addCharges(mid, rates).total <= totalMinor) low = mid;
    else high = mid - 1;
  }
  return low;
}

export type DraftInput = {
  everyone: readonly string[];
  isEdit: boolean;
  name: string;
  amount: string;
  service: Rate;
  tax: Rate;
  kept: Kept | null;
  scanned: boolean;
  paid: string;
  payers: readonly PayerEntry[];
  participants: readonly string[];
  overrides: Readonly<Record<string, number>>;
  unpicked: number;
};

export function readDraft(d: DraftInput) {
  const place = (id: string) => d.everyone.indexOf(id);
  const ticked = [...d.payers].sort((a, b) => place(a.id) - place(b.id));
  const several = ticked.length > 1;
  const paidEach: Payer[] = ticked.map((p) => ({ id: p.id, amountMinor: parseRM(p.value) ?? 0 }));
  const paidSum = paidEach.reduce((sum, p) => sum + p.amountMinor, 0);

  const serviceBp = d.service.on ? parseRate(d.service.text) : undefined;
  const taxBp = d.tax.on ? parseRate(d.tax.text) : undefined;
  const ratesOk = serviceBp !== null && taxBp !== null;
  const rates = { serviceBp: serviceBp ?? undefined, taxBp: taxBp ?? undefined };
  const kept = d.kept;
  const sameRates = kept !== null && rates.serviceBp === kept.serviceBp && rates.taxBp === kept.taxBp;

  let amountMinor: number;
  let totalMinor: number;
  let keepTotal = false;
  if (d.scanned) {
    amountMinor = parseRM(d.amount) ?? 0;
    totalMinor = several ? paidSum : (parseRM(d.paid) ?? 0);
  } else if (several) {
    totalMinor = paidSum;
    amountMinor =
      sameRates && kept.totalMinor === paidSum ? kept.subtotalMinor : ratesOk ? subtotalFor(paidSum, rates) : paidSum;
  } else {
    amountMinor = parseRM(d.amount) ?? 0;
    keepTotal = sameRates && amountMinor === kept.subtotalMinor;
    totalMinor = keepTotal && kept ? kept.totalMinor : addCharges(amountMinor, rates).total;
  }

  const base = addCharges(amountMinor, rates);
  const extra = several && !d.scanned ? totalMinor - base.total : 0;
  const added = {
    service: base.service + (rates.taxBp ? 0 : extra),
    tax: base.tax + (rates.taxBp ? extra : 0),
  };
  const offBy = keepTotal && kept && !d.isEdit ? Math.abs(base.total - kept.totalMinor) : 0;
  const asPrinted = kept !== null && amountMinor === kept.subtotalMinor && totalMinor === kept.totalMinor;

  const charges: Charges | undefined = d.scanned
    ? totalMinor > 0 && totalMinor !== amountMinor
      ? {
          subtotalMinor: amountMinor,
          ...(asPrinted && kept?.serviceBp ? { serviceBp: kept.serviceBp } : {}),
          ...(asPrinted && kept?.taxBp ? { taxBp: kept.taxBp } : {}),
        }
      : undefined
    : ratesOk && (totalMinor !== amountMinor || rates.serviceBp || rates.taxBp)
      ? {
          subtotalMinor: amountMinor,
          ...(rates.serviceBp ? { serviceBp: rates.serviceBp } : {}),
          ...(rates.taxBp ? { taxBp: rates.taxBp } : {}),
        }
      : undefined;

  const included = d.everyone.filter((id) => d.participants.includes(id));
  const split = splitItem(amountMinor, included, d.overrides);
  const shares = split.ok ? withCharges({ amountMinor: totalMinor, charges }, split.shares, d.overrides) : {};
  const overrides = Object.fromEntries(Object.entries(d.overrides).filter(([id]) => included.includes(id)));

  const payers: Payer[] = several ? paidEach : ticked.map((p) => ({ id: p.id, amountMinor: totalMinor }));
  const unpaid = several ? (paidEach.find((p) => p.amountMinor <= 0)?.id ?? null) : null;
  const hasName = d.name.trim() !== "";
  const missing: Missing | null = !hasName
    ? "name"
    : d.scanned
      ? ticked.length === 0
        ? "payer"
        : unpaid
          ? "paid"
          : d.unpicked >= 0
            ? "who"
            : null
      : several
        ? unpaid
          ? "paid"
          : null
        : amountMinor <= 0
          ? "amount"
          : ticked.length === 0
            ? "payer"
            : null;
  const canSave = missing === null && amountMinor > 0 && totalMinor > 0 && split.ok && (d.scanned || ratesOk);
  const splitProblem = hasName && amountMinor > 0 && !split.ok ? split.error : null;

  return {
    several,
    amountMinor,
    totalMinor,
    added,
    offBy,
    asPrinted,
    ratesOk,
    charges,
    included,
    split,
    shares,
    overrides,
    payers,
    unpaid,
    missing,
    canSave,
    splitProblem,
  };
}

export type Draft = ReturnType<typeof readDraft>;
