"use client";

import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { tickPayer } from "@/lib/bill-draft";
import { cn } from "@/lib/utils";
import { NewNameChip } from "./form-parts";
import { ChoiceChip } from "./person-chips";
import { autoPoint, type BillFormState } from "./use-bill-form";

export function WhoPaid({ form, onNewName }: { form: BillFormState; onNewName: (text: string) => void }) {
  const { t, money } = useI18n();
  const { people, entries, setPayers, draft, flash, setFlash, refs } = form;
  const { payerRef } = refs;
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  const valueOf = (id: string) => entries.find((p) => p.id === id)?.value ?? "";
  const newest = entries.at(-1)?.id;

  return (
    <div
      ref={payerRef}
      role="group"
      aria-label={t.bill.whoPaid}
      onAnimationEnd={() => setFlash(false)}
      className={cn("flex flex-col gap-1.5 rounded-xl", flash && "animate-flash")}
    >
      <span className="text-[12.5px] text-muted">
        {t.bill.whoPaid} <span className="text-faint">· {t.bill.tickPayers}</span>
      </span>
      <div className="flex flex-wrap gap-1.5">
        {people.map((p) => (
          <ChoiceChip
            key={p.id}
            person={p}
            on={entries.some((x) => x.id === p.id)}
            onClick={() => setPayers(tickPayer(entries, p.id))}
          />
        ))}
        <NewNameChip onAdd={onNewName} />
      </div>
      {draft.several ? (
        <div className="flex flex-col gap-1.5 pt-1">
          {draft.payers.map(({ id }) => (
            <div key={id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{nameOf(id)}</span>
              <span className="flex h-10 w-[120px] shrink-0 items-center justify-between gap-1 rounded-lg border border-border bg-card px-2.5 focus-within:border-green">
                <span className="text-[13px] font-bold text-muted">RM</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={valueOf(id)}
                  placeholder="0.00"
                  data-empty={draft.unpaid === id ? "" : undefined}
                  autoFocus={id === newest && !valueOf(id)}
                  aria-label={fmt(t.bill.paidPart, { name: nameOf(id) })}
                  onChange={(e) =>
                    setPayers(entries.map((x) => (x.id === id ? { ...x, value: autoPoint(e.target.value) } : x)))
                  }
                  className="w-full min-w-0 bg-transparent text-right text-[16px] font-extrabold text-ink tabular outline-none placeholder:text-faint"
                />
              </span>
            </div>
          ))}
          <div className="flex h-9 items-center justify-between border-t border-line text-[14px] font-bold">
            <span>{t.bill.total}</span>
            <span className="tabular">{money(draft.totalMinor)}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
