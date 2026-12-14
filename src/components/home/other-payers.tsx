"use client";

import type { ReactNode } from "react";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { Payer, Person } from "@/lib/bill";
import { parseMoney, toAutoPointInput, toInputValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ChoiceChip } from "./person-chips";

export type PayerEntry = { id: string; value: string };

export const payerEntriesFrom = (payers: readonly Payer[] = []): PayerEntry[] =>
  payers.map((p) => ({ id: p.id, value: payers.length > 1 ? toInputValue(p.amountMinor, "MYR") : "" }));

export function payersOf(ticked: readonly PayerEntry[], people: readonly Person[], totalMinor: number) {
  const place = (id: string) => people.findIndex((p) => p.id === id);
  const list = [...ticked].sort((a, b) => place(a.id) - place(b.id));
  if (list.length < 2) {
    const payers: Payer[] = list.map((p) => ({ id: p.id, amountMinor: totalMinor }));
    return { payers, ok: list.length === 1, leftMinor: 0, fillId: null };
  }
  const typed = list.map((p) => (p.value.trim() ? (parseMoney(p.value, "MYR") ?? 0) : null));
  const empty = list.filter((_, i) => typed[i] === null);
  const typedLeft = totalMinor - typed.reduce<number>((sum, v) => sum + (v ?? 0), 0);
  const fillId = empty.length === 1 && typedLeft > 0 ? empty[0].id : null;
  const payers: Payer[] = list.map((p, i) => ({
    id: p.id,
    amountMinor: p.id === fillId ? typedLeft : (typed[i] ?? 0),
  }));
  const leftMinor = totalMinor - payers.reduce((sum, p) => sum + p.amountMinor, 0);
  const ok = leftMinor === 0 && payers.every((p) => p.amountMinor > 0);
  return { payers, ok, leftMinor, fillId };
}

export function tickPayer(ticked: readonly PayerEntry[], id: string): PayerEntry[] {
  return ticked.some((p) => p.id === id) ? ticked.filter((p) => p.id !== id) : [...ticked, { id, value: "" }];
}

export function PayerPicker({
  people,
  ticked,
  totalMinor,
  onChange,
  children,
}: {
  people: readonly Person[];
  ticked: readonly PayerEntry[];
  totalMinor: number;
  onChange: (ticked: PayerEntry[]) => void;
  children?: ReactNode;
}) {
  const { t, money, plain } = useI18n();
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  const { payers, ok, leftMinor, fillId } = payersOf(ticked, people, totalMinor);
  const valueOf = (id: string) => ticked.find((p) => p.id === id)?.value ?? "";
  const newest = ticked.at(-1)?.id;
  const status = ok
    ? { text: `${fmt(t.bill.payAddsUp, { total: money(totalMinor) })} ✓`, tone: "font-semibold text-green-ink" }
    : leftMinor > 0
      ? { text: fmt(t.bill.payLeft, { amount: money(leftMinor), total: money(totalMinor) }), tone: "text-muted" }
      : leftMinor < 0
        ? { text: fmt(t.bill.payOver, { amount: money(-leftMinor) }), tone: "font-semibold text-owe" }
        : { text: t.bill.payNone, tone: "font-semibold text-owe" };

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {people.map((p) => (
          <ChoiceChip
            key={p.id}
            person={p}
            on={ticked.some((x) => x.id === p.id)}
            onClick={() => onChange(tickPayer(ticked, p.id))}
          />
        ))}
        {children}
      </div>
      {payers.length > 1 ? (
        <div className="flex flex-col gap-1.5 pt-1">
          {payers.map(({ id, amountMinor }) => (
            <div key={id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{nameOf(id)}</span>
              <span className="flex h-10 w-[120px] shrink-0 items-center justify-between gap-1 rounded-lg border border-border bg-card px-2.5 focus-within:border-green">
                <span className="text-[13px] font-bold text-muted">RM</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={valueOf(id)}
                  placeholder={id === fillId ? plain(amountMinor) : "0.00"}
                  autoFocus={id === newest && !valueOf(id)}
                  aria-label={fmt(t.bill.paidPart, { name: nameOf(id) })}
                  onChange={(e) =>
                    onChange(
                      ticked.map((x) => (x.id === id ? { ...x, value: toAutoPointInput(e.target.value, "MYR") } : x)),
                    )
                  }
                  className="w-full min-w-0 bg-transparent text-right text-[16px] font-extrabold text-ink tabular outline-none placeholder:text-faint"
                />
              </span>
            </div>
          ))}
          <span className={cn("text-[12.5px]", status.tone)}>{status.text}</span>
        </div>
      ) : null}
    </>
  );
}
