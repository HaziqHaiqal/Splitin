"use client";

import { Avatar } from "@/components/avatar";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { inputRM } from "@/lib/bill-draft";
import { cn } from "@/lib/utils";
import { NewNameChip } from "./form-parts";
import { ChoiceChip } from "./person-chips";
import { autoPoint, type BillFormState, type Line } from "./use-bill-form";

const notches =
  "radial-gradient(circle at 0 50%, var(--tray) 11px, transparent 11.5px), radial-gradient(circle at 100% 50%, var(--tray) 11px, transparent 11.5px)";
const shown = (line: Line) => line.printedMinor ?? line.amountMinor;
const offShown = (line: Line) =>
  line.offMinor && line.printedMinor !== undefined
    ? Math.round((line.offMinor * line.printedMinor) / line.amountMinor)
    : (line.offMinor ?? 0);

export function ScannedItems({ form, bare, phone }: { form: BillFormState; bare: boolean; phone: boolean }) {
  const { t, money, plain } = useI18n();
  const {
    lines,
    open,
    openItem,
    stickTop,
    fixing,
    setFixing,
    commitFix,
    people,
    everyone,
    list,
    setWho,
    addNames,
    unpicked,
    taxEach,
    draft,
    refs,
  } = form;
  const { split, shares: finalShares } = draft;
  const { openRowRef } = refs;
  if (!lines) return null;

  return (
    <>
      <div
        className={cn("mt-1 flex h-10 items-center gap-3", phone && "-mx-4 px-[18px]", open !== null && "sticky z-[9]")}
        style={{
          top: open !== null ? stickTop : undefined,
          background: phone
            ? `${notches}, ${open !== null ? "var(--card)" : "transparent"}`
            : open !== null
              ? bare
                ? "var(--bg)"
                : "var(--card)"
              : undefined,
        }}
      >
        <i aria-hidden className="flex-1 border-t-2 border-dashed border-dash" />
        <h3 className="text-[13px] font-extrabold text-muted">{t.bill.whoHad}</h3>
        {open !== null ? (
          <span className="inline-flex h-[30px] shrink-0 items-center rounded-full bg-chip text-[12.5px] font-extrabold text-ink tabular">
            <button
              type="button"
              aria-label={t.bill.prevItem}
              disabled={open === 0}
              onClick={() => openItem(open - 1)}
              className="grid size-[30px] place-items-center text-[19px] leading-none disabled:opacity-30"
            >
              ‹
            </button>
            {fmt(t.bill.stepOf, { n: open + 1, count: lines.length })}
            <button
              type="button"
              aria-label={t.bill.nextItem}
              disabled={open >= lines.length - 1}
              onClick={() => openItem(open + 1)}
              className="grid size-[30px] place-items-center text-[19px] leading-none disabled:opacity-30"
            >
              ›
            </button>
          </span>
        ) : null}
        <i aria-hidden className="flex-1 border-t-2 border-dashed border-dash" />
      </div>

      <div data-items className="flex flex-col gap-3">
        <ol className="m-0 flex list-none flex-col p-0">
          {lines.map((line, i) => {
            const was = line.offMinor ? (
              <>
                <s className="font-semibold text-faint">{plain(shown(line) + offShown(line))}</s>{" "}
              </>
            ) : null;
            if (open !== i)
              return (
                <li key={i} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    aria-expanded={false}
                    onClick={() => openItem(i)}
                    className="flex w-full items-center gap-3 px-0.5 py-3 text-left"
                  >
                    <span
                      aria-hidden
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-chip text-[11.5px] font-extrabold text-muted"
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block text-[15px] leading-snug font-semibold [overflow-wrap:anywhere]">
                        {line.name}
                      </b>
                      <small className="mt-0.5 block truncate text-[12.5px] text-muted">
                        {line.who.length === 0 ? (
                          <span className="font-semibold text-green-ink">{t.bill.notPicked}</span>
                        ) : line.who.length === everyone.length ? (
                          t.bill.everyone
                        ) : (
                          list(line.who)
                        )}
                        {line.offMinor ? ` · ${fmt(t.bill.offShort, { amount: plain(offShown(line)) })}` : null}
                      </small>
                    </span>
                    <span className="text-right text-[14px] font-bold tabular">
                      {was}
                      {plain(shown(line))}
                    </span>
                  </button>
                </li>
              );
            return (
              <li
                key={i}
                ref={openRowRef}
                style={{ scrollMarginTop: stickTop + 46 }}
                className="-mx-1.5 my-1 rounded-2xl bg-chip px-2.5 pb-3"
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-expanded
                    onClick={() => openItem(null)}
                    className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-0.5 text-left"
                  >
                    <span
                      aria-hidden
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-green text-[11.5px] font-extrabold text-white"
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block text-[15px] leading-snug font-bold [overflow-wrap:anywhere]">{line.name}</b>
                      {line.offMinor ? (
                        <small className="mt-0.5 block text-[12.5px] font-semibold text-green-ink">
                          {fmt(t.bill.itemOff, { amount: money(offShown(line)) })}
                        </small>
                      ) : null}
                    </span>
                  </button>
                  {fixing !== null ? (
                    <input
                      autoFocus
                      type="text"
                      inputMode="numeric"
                      value={fixing}
                      aria-label={fmt(t.bill.priceOf, { name: line.name })}
                      onChange={(e) => setFixing(autoPoint(e.target.value))}
                      onBlur={() => commitFix(i)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          commitFix(i);
                        }
                      }}
                      className="h-[34px] w-[88px] shrink-0 rounded-lg border-[1.5px] border-green bg-card px-2.5 text-right text-[16px] font-extrabold text-ink tabular shadow-[0_0_0_3px_var(--green-soft)] outline-none"
                    />
                  ) : (
                    <button
                      type="button"
                      aria-label={fmt(t.bill.priceOf, { name: line.name })}
                      onClick={() => setFixing(inputRM(shown(line)))}
                      className="flex h-[34px] shrink-0 items-center gap-1 text-[14px] font-bold tabular"
                    >
                      {was}
                      {plain(shown(line))}
                      <span aria-hidden className="text-[12px] text-muted">
                        ✎
                      </span>
                    </button>
                  )}
                </div>
                <div
                  role="group"
                  aria-label={fmt(t.bill.whoHadItem, { name: line.name })}
                  className="flex flex-wrap gap-1.5"
                >
                  {people.map((p) => (
                    <ChoiceChip
                      key={p.id}
                      person={p}
                      tall
                      on={line.who.includes(p.id)}
                      onClick={() => setWho(i, p.id)}
                    />
                  ))}
                  <NewNameChip tall onAdd={(text) => addNames(text, i)} />
                </div>
              </li>
            );
          })}
        </ol>

        {unpicked < 0 && split.ok ? (
          <div className="flex flex-col rounded-xl border border-line px-3.5 py-2">
            <h3 className="m-0 py-1 text-[13px] font-extrabold text-muted">{t.bill.eachPays}</h3>
            {people
              .filter((p) => (finalShares[p.id] ?? 0) > 0)
              .map((p) => {
                const pays = finalShares[p.id];
                const taxed = taxEach[p.id] ?? 0;
                return (
                  <div key={p.id} className="flex min-h-9 items-center gap-2.5">
                    <Avatar name={p.name} color={p.color} size={24} />
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{p.name}</span>
                    {taxed > 0 ? (
                      <span className="shrink-0 text-[12.5px] text-muted tabular">
                        {fmt(t.bill.foodTax, { food: plain(pays - taxed), tax: plain(taxed) })}
                      </span>
                    ) : null}
                    <b className="w-[60px] shrink-0 text-right text-[14px] tabular">{plain(pays)}</b>
                  </div>
                );
              })}
          </div>
        ) : null}
      </div>
    </>
  );
}
