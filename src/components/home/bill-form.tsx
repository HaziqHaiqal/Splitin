"use client";

import { CameraIcon, CloseIcon } from "@/components/icons";
import { PanelHead } from "@/components/shared/panel-form";
import { Modal } from "@/components/sheet";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { addCharges, rateText } from "@/lib/money";
import { inputRM, type Missing } from "@/lib/bill-draft";
import type { ScanError } from "@/lib/receipt-scan";
import { cn } from "@/lib/utils";
import { ChargeRow } from "./form-parts";
import { ScannedItems } from "./scanned-items";
import { SplitPicker } from "./split-picker";
import { autoPoint, useBillForm, type BillFormProps } from "./use-bill-form";
import { WhoPaid } from "./who-paid";

export function BillForm(props: BillFormProps) {
  const { bare = false, autoFocus = false, title, onCancel } = props;
  const { t, money, plain } = useI18n();
  const f = useBillForm(props);
  const {
    isEdit,
    desktop,
    draft,
    scanned,
    canScan,
    name,
    setName,
    amount,
    setAmount,
    showCharges,
    setShowCharges,
    service,
    setService,
    tax,
    setTax,
    kept,
    lines,
    scan,
    receipt,
    showPhoto,
    setShowPhoto,
    reading,
    step,
    filled,
    paid,
    setPaid,
    commitPaid,
    scanPhoto,
    removeReceipt,
    showMissing,
    save,
    remove,
    addNames,
    addPayer,
    refs,
  } = f;
  const { amountMinor, totalMinor, added, offBy, missing, canSave } = draft;
  const { nameRef, amountRef, formRef } = refs;
  const phone = bare && !desktop;
  const onTop = draft.asPrinted && kept ? addCharges(kept.subtotalMinor, kept) : null;
  const sharers = new Set(lines?.flatMap((line) => line.who) ?? []).size;
  const taxInside = lines?.some((line) => line.printedMinor !== undefined) ?? false;
  const taxNote = (amount: number) =>
    sharers > 1 ? fmt(t.bill.taxEach, { amount: money(Math.round(amount / sharers)) }) : t.bill.taxEqual;
  const chargeRows = [
    { label: t.bill.service, bp: kept?.serviceBp, amount: onTop?.service ?? 0, note: t.bill.chargesSplit },
    {
      label: receipt?.taxLabel || t.bill.sst,
      bp: kept?.taxBp,
      amount: onTop?.tax ?? 0,
      note: taxNote(onTop?.tax ?? 0),
    },
  ].filter((c) => c.bp && c.amount > 0);
  const scannedLine = [
    lines?.length === 1 ? t.bill.scannedOne : fmt(t.bill.scannedItems, { count: lines?.length ?? 0 }),
    receipt?.offMinor ? fmt(t.bill.discountOff, { amount: money(receipt.offMinor) }) : "",
    receipt?.includedTaxBp ? fmt(t.bill.taxIncluded, { rate: rateText(receipt.includedTaxBp) }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const missingText = (what: Missing) =>
    what === "name"
      ? t.bill.needName
      : what === "amount"
        ? t.bill.needAmount
        : what === "payer"
          ? t.bill.needPayer
          : what === "paid"
            ? t.bill.needPaid
            : fmt(t.bill.needWho, { count: lines?.filter((line) => line.who.length === 0).length ?? 0 });

  const field =
    "h-[44px] w-full min-w-0 rounded-xl border border-border bg-card px-3.5 text-[16px] text-ink outline-none placeholder:font-normal focus:border-[1.5px] focus:border-green focus:shadow-[0_0_0_3px_var(--green-soft)]";

  const thumb = receipt ? (
    <button
      type="button"
      onClick={() => setShowPhoto(true)}
      disabled={!receipt.photo}
      aria-label={t.bill.seePhoto}
      className="h-[50px] w-[38px] shrink-0 -rotate-6 overflow-hidden rounded-[3px] bg-white shadow-[0_2px_5px_rgba(0,0,0,0.22)] transition-transform hover:rotate-0"
    >
      {receipt.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={receipt.photo} alt="" className="size-full object-cover" />
      ) : null}
    </button>
  ) : null;
  const unattach = (
    <button
      type="button"
      onClick={removeReceipt}
      aria-label={t.bill.removeReceipt}
      className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-card"
    >
      <CloseIcon size={14} strokeWidth={2.6} />
    </button>
  );

  return (
    <>
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className={cn("flex flex-col", bare ? "gap-2.5" : "gap-3 rounded-2xl border border-border bg-card p-4")}
      >
        <PanelHead title={title ?? (isEdit ? t.bill.editTitle : t.bill.addTitle)} onClose={onCancel} />

        {scanned && receipt && lines ? (
          <>
            <div className="flex animate-settle items-center gap-3 rounded-xl bg-chip py-2 pr-1 pl-3">
              {thumb}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <input
                  ref={nameRef}
                  type="text"
                  value={name}
                  aria-label={t.bill.whatFor}
                  placeholder={t.bill.namePlaceholder}
                  maxLength={60}
                  enterKeyHint="done"
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  className={cn(field, "h-10 font-semibold")}
                />
                <span className="truncate pl-1 text-[12.5px] text-muted">{scannedLine}</span>
              </div>
              {unattach}
            </div>

            <WhoPaid form={f} onNewName={addPayer} />

            <div className="flex flex-col gap-1 rounded-xl border border-line px-3.5 py-3">
              {chargeRows.length > 0 ? (
                <>
                  <div className="flex items-baseline justify-between gap-3 text-[14px] font-bold">
                    <span>{taxInside ? t.bill.beforeTax : t.bill.items}</span>
                    <span className="tabular">{money(amountMinor)}</span>
                  </div>
                  {chargeRows.map((c) => (
                    <div key={c.label} className="flex flex-col">
                      <div className="flex items-baseline justify-between gap-3 text-[14px] font-bold">
                        <span>
                          {c.label} {rateText(c.bp ?? 0)}%
                        </span>
                        <span className="tabular">{money(c.amount)}</span>
                      </div>
                      <span className="text-[12.5px] text-muted">{c.note}</span>
                    </div>
                  ))}
                </>
              ) : null}
              <label
                className={cn(
                  "flex items-center justify-between gap-3",
                  chargeRows.length > 0 && "mt-1.5 border-t border-line pt-2.5",
                )}
              >
                <span className="text-[15px] font-extrabold">{t.bill.totalPaid}</span>
                <span
                  className={cn(
                    "flex h-10 w-[140px] items-center gap-1 rounded-lg border border-border px-2.5",
                    draft.several ? "bg-chip" : "bg-card focus-within:border-green",
                  )}
                >
                  <span className="text-[13px] font-bold text-muted">RM</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={draft.several ? plain(totalMinor) : paid}
                    readOnly={draft.several}
                    tabIndex={draft.several ? -1 : undefined}
                    aria-label={t.bill.totalPaid}
                    onChange={(e) => setPaid(autoPoint(e.target.value))}
                    onBlur={commitPaid}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full min-w-0 bg-transparent text-right text-[16px] font-extrabold text-ink tabular outline-none"
                  />
                </span>
              </label>
            </div>
            {kept && totalMinor > 0 && totalMinor < kept.totalMinor ? (
              <span className="animate-pop self-start rounded-full bg-green-soft px-2.5 py-1 text-[12.5px] font-bold text-green-ink">
                {fmt(t.bill.paidLess, {
                  amount: money(kept.totalMinor - totalMinor),
                  percent: Math.max(1, Math.round((1 - totalMinor / kept.totalMinor) * 100)),
                })}
              </span>
            ) : null}

            <ScannedItems form={f} bare={bare} phone={phone} />

            <div
              className={cn(
                isEdit && "flex items-center gap-3",
                bare && "sticky bottom-0 z-10 pt-2",
                bare && (desktop ? "bg-bg pb-4" : "-mx-4 bg-card px-4"),
              )}
            >
              {isEdit ? (
                <button type="button" onClick={remove} className="h-10 shrink-0 text-[13.5px] font-bold text-owe">
                  {t.bill.delete}
                </button>
              ) : null}
              <button
                type="submit"
                disabled={!canSave && !missing}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  if (!missing) return;
                  e.preventDefault();
                  showMissing();
                }}
                className={cn(
                  "h-[44px] w-full rounded-xl px-5 text-[15px] font-bold disabled:bg-disabled disabled:text-disabled-ink",
                  missing ? "bg-green-soft text-green-ink" : "bg-green text-white",
                )}
              >
                {missing
                  ? missingText(missing)
                  : isEdit
                    ? t.common.save
                    : desktop
                      ? `${t.bill.printIt} ↵`
                      : t.bill.printIt}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-[1.3fr_1fr] gap-2">
              <input
                type="text"
                value={name}
                autoFocus={autoFocus}
                ref={nameRef}
                key={`name-${filled}`}
                aria-label={t.bill.whatFor}
                placeholder={t.bill.namePlaceholder}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                className={cn(field, "font-semibold", filled > 0 && "animate-flash")}
              />
              <label
                key={`amount-${filled}`}
                className={cn(
                  field,
                  "flex items-center gap-1.5",
                  draft.several
                    ? "bg-chip"
                    : "cursor-text focus-within:border-[1.5px] focus-within:border-green focus-within:shadow-[0_0_0_3px_var(--green-soft)]",
                  filled > 0 && "animate-flash",
                )}
              >
                <span className="text-[15px] font-bold text-muted">RM</span>
                <input
                  ref={amountRef}
                  type="text"
                  inputMode="numeric"
                  value={draft.several ? (amountMinor > 0 ? inputRM(amountMinor) : "") : amount}
                  readOnly={draft.several}
                  tabIndex={draft.several ? -1 : undefined}
                  aria-label={t.bill.amount}
                  placeholder="0.00"
                  onChange={(e) => setAmount(autoPoint(e.target.value))}
                  className="w-full min-w-0 bg-transparent font-extrabold text-ink tabular outline-none placeholder:font-normal"
                />
              </label>
            </div>
            {isEdit ? null : receipt ? (
              <div className="flex animate-settle items-center gap-3 rounded-xl bg-chip py-2 pr-1 pl-3">
                {thumb}
                <div className="min-w-0 flex-1 leading-snug">
                  <b className="block text-[14px]">{t.bill.attached}</b>
                  <span className="block text-[12.5px] text-muted tabular">{money(totalMinor)}</span>
                  {receipt.offMinor ? (
                    <span className="block text-[12px] font-semibold text-green-ink">
                      {fmt(t.bill.discountOff, { amount: money(receipt.offMinor) })}
                    </span>
                  ) : null}
                  {receipt.includedTaxBp ? (
                    <span className="block text-[12px] font-semibold text-green-ink">
                      {fmt(t.bill.taxIncluded, { rate: rateText(receipt.includedTaxBp) })}
                    </span>
                  ) : null}
                </div>
                {unattach}
              </div>
            ) : null}

            {scan === "reading" ? (
              <div
                role="status"
                className="flex animate-settle items-center gap-3.5 overflow-hidden rounded-xl bg-chip px-3.5 py-3"
              >
                <div aria-hidden className="relative shrink-0 p-1.5">
                  <i className="absolute top-0 left-0 size-3 rounded-tl-[5px] border-t-[2.5px] border-l-[2.5px] border-green-ink" />
                  <i className="absolute top-0 right-0 size-3 rounded-tr-[5px] border-t-[2.5px] border-r-[2.5px] border-green-ink" />
                  <i className="absolute bottom-0 left-0 size-3 rounded-bl-[5px] border-b-[2.5px] border-l-[2.5px] border-green-ink" />
                  <i className="absolute right-0 bottom-0 size-3 rounded-br-[5px] border-r-[2.5px] border-b-[2.5px] border-green-ink" />
                  <div className="h-[78px] w-[58px] -rotate-6 overflow-hidden rounded-[3px] bg-white shadow-[0_2px_6px_rgba(0,0,0,0.25)]">
                    {reading ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={reading} alt="" className="size-full object-cover" />
                    ) : null}
                  </div>
                  <i className="absolute inset-x-0 top-1.5 h-0.5 animate-sweep rounded-full bg-[#34c26a] shadow-[0_0_10px_2px_#34c26a] before:absolute before:inset-x-0 before:bottom-0.5 before:h-6 before:bg-linear-to-t before:from-[#34c26a]/30 before:to-transparent before:content-['']" />
                </div>
                <div className="min-w-0 flex-1">
                  <b className="block text-[14.5px] font-extrabold">{t.bill.scanning}</b>
                  <span className="block h-[18px] overflow-hidden text-[12.5px] text-muted">
                    <span key={step} className="block animate-rise">
                      {t.bill.scanSteps[step]}
                    </span>
                  </span>
                  <span className="relative mt-2 block h-[3px] overflow-hidden rounded-full bg-line">
                    <i className="absolute inset-y-0 left-0 w-2/5 animate-slide rounded-full bg-green" />
                  </span>
                </div>
              </div>
            ) : canScan || (!showCharges && amountMinor > 0) ? (
              <div className="-mt-1 flex flex-wrap items-center justify-between gap-x-4">
                {canScan ? (
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 text-[12.5px] font-bold text-green-ink focus-within:underline">
                    <CameraIcon size={15} />
                    {t.bill.scan}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only text-[16px]"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (file) void scanPhoto(file);
                      }}
                    />
                  </label>
                ) : null}
                {!showCharges && amountMinor > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowCharges(true)}
                    className="h-8 text-[12.5px] font-bold text-green-ink"
                  >
                    {t.bill.addCharges}
                  </button>
                ) : null}
              </div>
            ) : null}
            {scan in t.bill.scanErrors ? (
              <p role="alert" className="text-[11.5px] leading-snug font-semibold text-owe">
                {t.bill.scanErrors[scan as ScanError]}
              </p>
            ) : null}
            {showCharges ? (
              <div className="flex flex-col">
                <ChargeRow label={t.bill.service} rate={service} onChange={setService} added={plain(added.service)} />
                <ChargeRow label={t.bill.sst} rate={tax} onChange={setTax} added={plain(added.tax)} />
                <div className="flex h-9 items-center justify-between border-t border-line text-[14px] font-bold">
                  <span>{t.bill.total}</span>
                  <span className="tabular">{money(totalMinor)}</span>
                </div>
                {offBy > 10 && kept ? (
                  <div className="text-[12px] font-semibold text-owe">
                    {fmt(t.bill.addsUp, {
                      total: money(kept.totalMinor),
                      sum: money(amountMinor + added.service + added.tax),
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}

            <WhoPaid form={f} onNewName={addNames} />

            <SplitPicker form={f} />

            <div className={cn("flex items-center gap-3", isEdit ? "justify-between" : "justify-end")}>
              {isEdit ? (
                <button type="button" onClick={remove} className="h-10 text-[13.5px] font-bold text-owe">
                  {t.bill.delete}
                </button>
              ) : null}
              <button
                type="submit"
                disabled={!canSave && !missing}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  if (!missing) return;
                  e.preventDefault();
                  showMissing();
                }}
                className={cn(
                  "h-[44px] rounded-xl px-5 text-[15px] font-bold disabled:bg-disabled disabled:text-disabled-ink",
                  missing ? "bg-green-soft text-green-ink" : "bg-green text-white",
                  bare && !isEdit && "w-full",
                )}
              >
                {missing ? missingText(missing) : isEdit ? t.common.save : `${t.bill.printIt} ↵`}
              </button>
            </div>
          </>
        )}
      </form>
      {receipt?.photo ? (
        <Modal open={showPhoto} onOpenChange={setShowPhoto} title={t.bill.photoTitle}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={receipt.photo} alt={t.bill.photoTitle} className="w-full rounded-lg" />
        </Modal>
      ) : null}
    </>
  );
}
