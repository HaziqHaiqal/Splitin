"use client";

import { CheckIcon } from "@/components/icons";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { inputRM } from "@/lib/bill-draft";
import { cn } from "@/lib/utils";
import { autoPoint, type BillFormState } from "./use-bill-form";

export function SplitPicker({ form }: { form: BillFormState }) {
  const { t, money, plain } = useI18n();
  const {
    people,
    participants,
    liveOverrides,
    editing,
    setEditing,
    commitEditing,
    toggle,
    resetSplit,
    setShowSplit,
    custom,
    expanded,
    restHint,
    draft,
  } = form;
  const { split, amountMinor, totalMinor, charges, splitProblem: problem } = draft;
  const shares = Object.values(draft.shares);
  const evenEach = shares.length > 0 ? Math.round(totalMinor / shares.length) : 0;
  const exact = shares.length > 0 && shares.every((v) => v === shares[0]);
  const problemText =
    problem === "over"
      ? fmt(t.bill.over, { amount: money(split.ok ? 0 : split.diff) })
      : problem === "under"
        ? fmt(t.bill.under, { amount: money(split.ok ? 0 : split.diff) })
        : problem
          ? t.bill.empty
          : null;
  const equalLine =
    amountMinor > 0 && shares.length > 0
      ? fmt(exact ? t.bill.splitEachLine : t.bill.splitAboutLine, { amount: money(evenEach) })
      : t.bill.splitEveryone;

  return expanded ? (
    <div className="flex flex-col">
      <div className="flex items-baseline justify-between">
        <span className="text-[12.5px] text-muted">{t.bill.split}</span>
        {custom ? (
          <button type="button" onClick={resetSplit} className="h-7 text-[12.5px] font-bold text-green-ink">
            {t.bill.resetEqual}
          </button>
        ) : (
          <span className="text-[12px] text-faint">{t.bill.tapToChange}</span>
        )}
      </div>
      {people.map((p) => {
        const on = participants.includes(p.id);
        const isSet = on && liveOverrides[p.id] !== undefined;
        const share = split.ok ? split.shares[p.id] : undefined;
        const isEditing = editing?.id === p.id;
        return (
          <div key={p.id} className="flex h-11 items-center gap-2.5">
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              aria-label={fmt(t.bill.include, { name: p.name })}
              onClick={() => toggle(p.id)}
              className={cn(
                "inline-flex size-[22px] shrink-0 items-center justify-center rounded-md",
                on ? "bg-green text-white" : "border-2 border-dash",
              )}
            >
              {on ? <CheckIcon size={13} /> : null}
            </button>
            <span className={cn("min-w-0 flex-1 truncate text-[14px] font-semibold", !on && "text-muted")}>
              {p.name}
              {isSet ? <span className="ml-1.5 text-[11.5px] text-green-ink">{t.bill.youSetThis}</span> : null}
            </span>
            {isEditing || isSet ? (
              <input
                type="text"
                inputMode="numeric"
                autoFocus={isEditing}
                aria-label={fmt(t.bill.amountOf, { name: p.name })}
                value={isEditing ? editing.value : inputRM(liveOverrides[p.id] ?? 0)}
                onFocus={() => {
                  if (!isEditing) {
                    const current = inputRM(liveOverrides[p.id] ?? 0);
                    setEditing({ id: p.id, value: current, start: current });
                  }
                }}
                onChange={(e) =>
                  setEditing({ id: p.id, value: autoPoint(e.target.value), start: editing?.start ?? "" })
                }
                onBlur={commitEditing}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitEditing();
                  }
                }}
                className="h-[34px] w-[92px] rounded-lg border-[1.5px] border-green bg-card px-2.5 text-right text-[16px] font-extrabold text-ink tabular shadow-[0_0_0_3px_var(--green-soft)] outline-none"
              />
            ) : (
              <button
                type="button"
                disabled={!on || amountMinor <= 0}
                onClick={() => {
                  const current = share !== undefined ? inputRM(share) : "";
                  setEditing({ id: p.id, value: current, start: current });
                }}
                className="h-[34px] w-[92px] rounded-lg border border-border bg-bg px-2.5 text-right text-[14px] font-bold text-muted tabular"
              >
                {on && share !== undefined ? plain(share) : "–"}
              </button>
            )}
          </div>
        );
      })}
      {problemText ? (
        <div className="text-[12.5px] font-semibold text-owe">{problemText}</div>
      ) : restHint ? (
        <div className="text-[12px] text-muted">{restHint}</div>
      ) : null}
      {charges ? <div className="pt-1 text-[12px] text-muted">{t.bill.beforeCharges}</div> : null}
    </div>
  ) : (
    <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
      <span className="text-[14px] font-semibold text-ink">{equalLine}</span>
      <button
        type="button"
        onClick={() => setShowSplit(true)}
        className="h-8 shrink-0 text-[13.5px] font-bold text-green-ink"
      >
        {t.bill.change}
      </button>
    </div>
  );
}
