"use client";

import type { ReactNode } from "react";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { Payer, Person } from "@/lib/bill";
import { parseMoney, toAutoPointInput, toInputValue } from "@/lib/money";
import { ChoiceChip } from "./person-chips";

export type OtherPayer = { id: string; value: string };

export const otherPayersFrom = (payers: readonly Payer[] = []): OtherPayer[] =>
  payers.slice(1).map((p) => ({ id: p.id, value: toInputValue(p.amountMinor, "MYR") }));

export function payersOf(main: string, others: readonly OtherPayer[], totalMinor: number) {
  const rest = others
    .filter((o) => o.id !== main)
    .map((o) => ({ id: o.id, amountMinor: parseMoney(o.value, "MYR") ?? 0 }));
  const restMinor = totalMinor - rest.reduce((sum, p) => sum + p.amountMinor, 0);
  const payers: Payer[] = main ? [{ id: main, amountMinor: restMinor }, ...rest] : [];
  const ok = rest.every((p) => p.amountMinor > 0) && (rest.length === 0 || restMinor > 0);
  return { payers, ok, restMinor };
}

export function tickPayer(main: string, others: readonly OtherPayer[], id: string): [string, OtherPayer[]] {
  if (!main) return [id, others.filter((o) => o.id !== id)];
  if (id === main) {
    const [next, ...rest] = others;
    return [next?.id ?? "", rest];
  }
  if (others.some((o) => o.id === id)) return [main, others.filter((o) => o.id !== id)];
  return [main, [...others, { id, value: "" }]];
}

export function PayerPicker({
  people,
  main,
  others,
  restMinor,
  onChange,
  children,
}: {
  people: readonly Person[];
  main: string;
  others: readonly OtherPayer[];
  restMinor: number;
  onChange: (main: string, others: OtherPayer[]) => void;
  children?: ReactNode;
}) {
  const { t, money } = useI18n();
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  const ticked = new Set([main, ...others.map((o) => o.id)]);
  const box = "flex h-10 w-[120px] shrink-0 items-center justify-between gap-1 rounded-lg px-2.5";

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {people.map((p) => (
          <ChoiceChip
            key={p.id}
            person={p}
            on={ticked.has(p.id)}
            onClick={() => onChange(...tickPayer(main, others, p.id))}
          />
        ))}
        {children}
      </div>
      {main && others.length > 0 ? (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{nameOf(main)}</span>
            <span aria-label={fmt(t.bill.paidPart, { name: nameOf(main) })} className={`${box} bg-chip`}>
              <span className="text-[13px] font-bold text-muted">RM</span>
              <span className={restMinor > 0 ? "text-[16px] font-extrabold tabular" : "text-[16px] font-extrabold text-owe tabular"}>
                {money(restMinor).replace(/^RM\s*/, "")}
              </span>
            </span>
          </div>
          {others.map((o) => (
            <div key={o.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{nameOf(o.id)}</span>
              <span className={`${box} border border-border bg-card focus-within:border-green`}>
                <span className="text-[13px] font-bold text-muted">RM</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={o.value}
                  autoFocus={!o.value}
                  aria-label={fmt(t.bill.paidPart, { name: nameOf(o.id) })}
                  onChange={(e) =>
                    onChange(
                      main,
                      others.map((x) => (x.id === o.id ? { ...x, value: toAutoPointInput(e.target.value, "MYR") } : x)),
                    )
                  }
                  className="w-full min-w-0 bg-transparent text-right text-[16px] font-extrabold text-ink tabular outline-none"
                />
              </span>
            </div>
          ))}
          <span className={restMinor > 0 ? "text-[12.5px] text-muted" : "text-[12.5px] font-semibold text-owe"}>
            {restMinor > 0 ? fmt(t.bill.paysRest, { name: nameOf(main) }) : t.join.tooMuch}
          </span>
        </div>
      ) : null}
    </>
  );
}
