"use client";

import { useState } from "react";
import { CloseIcon } from "@/components/icons";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { Payer, Person } from "@/lib/bill";
import { parseMoney, toAutoPointInput, toInputValue } from "@/lib/money";
import { PersonChips } from "./person-chips";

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

export function OtherPayers({
  people,
  main,
  others,
  restMinor,
  onChange,
}: {
  people: readonly Person[];
  main: string;
  others: readonly OtherPayer[];
  restMinor: number;
  onChange: (others: OtherPayer[]) => void;
}) {
  const { t, money } = useI18n();
  const [picking, setPicking] = useState(false);
  const shown = others.filter((o) => o.id !== main);
  const free = people.filter((p) => p.id !== main && !shown.some((o) => o.id === p.id));
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  if (!main) return null;

  return (
    <div className="flex flex-col gap-1.5">
      {shown.length > 0 ? (
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{nameOf(main)}</span>
          <span
            aria-label={fmt(t.bill.paidPart, { name: nameOf(main) })}
            className="flex h-10 w-[120px] items-center justify-between gap-1 rounded-lg bg-chip px-2.5"
          >
            <span className="text-[13px] font-bold text-muted">RM</span>
            <span className={restMinor > 0 ? "text-[16px] font-extrabold tabular" : "text-[16px] font-extrabold text-owe tabular"}>
              {money(restMinor).replace(/^RM\s*/, "")}
            </span>
          </span>
          <span className="size-9 shrink-0" />
        </div>
      ) : null}
      {shown.map((o) => (
        <div key={o.id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{nameOf(o.id)}</span>
          <span className="flex h-10 w-[120px] items-center gap-1 rounded-lg border border-border bg-card px-2.5 focus-within:border-green">
            <span className="text-[13px] font-bold text-muted">RM</span>
            <input
              type="text"
              inputMode="numeric"
              value={o.value}
              autoFocus={!o.value}
              aria-label={fmt(t.bill.paidPart, { name: nameOf(o.id) })}
              onChange={(e) =>
                onChange(
                  others.map((x) => (x.id === o.id ? { ...x, value: toAutoPointInput(e.target.value, "MYR") } : x)),
                )
              }
              className="w-full min-w-0 bg-transparent text-right text-[16px] font-extrabold text-ink tabular outline-none"
            />
          </span>
          <button
            type="button"
            aria-label={fmt(t.bill.removePayer, { name: nameOf(o.id) })}
            onClick={() => onChange(others.filter((x) => x.id !== o.id))}
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-chip"
          >
            <CloseIcon size={15} />
          </button>
        </div>
      ))}
      {picking && free.length > 0 ? (
        <PersonChips
          people={free}
          value=""
          onChange={(id) => {
            setPicking(false);
            onChange([...others.filter((o) => o.id !== main), { id, value: "" }]);
          }}
        />
      ) : free.length > 0 ? (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="self-start text-[13px] font-bold text-green-ink"
        >
          {t.bill.someoneElsePaid}
        </button>
      ) : null}
      {shown.length > 0 ? (
        <span className={restMinor > 0 ? "text-[12.5px] text-muted" : "text-[12.5px] font-semibold text-owe"}>
          {restMinor > 0 ? fmt(t.bill.paysRest, { name: nameOf(main) }) : t.join.tooMuch}
        </span>
      ) : null}
    </div>
  );
}
