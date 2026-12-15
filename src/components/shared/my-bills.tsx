"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { photoLink } from "@/app/actions";
import { Avatar } from "@/components/avatar";
import { ChevronDownIcon, LeaveIcon, PencilIcon, PlusIcon, ReceiptIcon, ResetIcon } from "@/components/icons";
import { Modal } from "@/components/sheet";
import { fmt, intlLocale } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { baseOf, baseShares, joinShareIn, sharesIn, type BillDoc, type Item } from "@/lib/bill";
import { parseMoney, toAutoPointInput, toInputValue } from "@/lib/money";
import { cn } from "@/lib/utils";
import { MenuItem } from "./bill-menu";
import { PanelHead } from "./panel-form";

export type BillRules = {
  canPart: (item: Item) => boolean;
  canEdit: (item: Item) => boolean;
  dim: (item: Item) => boolean;
};

function PayerFaces({ doc, item }: { doc: BillDoc; item: Item }) {
  const shown = item.payers.slice(0, 2);
  return (
    <span className="flex w-11 shrink-0 items-center">
      {shown.map((p, i) => {
        const person = doc.people.find((x) => x.id === p.id);
        return (
          <Avatar
            key={p.id}
            name={person?.name ?? "?"}
            color={person?.color ?? 0}
            size={shown.length > 1 ? 28 : 36}
            className={cn(i > 0 && "-ml-3 ring-2 ring-card")}
          />
        );
      })}
    </span>
  );
}

export function BillRows({
  doc,
  me,
  rules,
  onOpen,
  onToggle,
  onHover,
}: {
  doc: BillDoc;
  me: string | null;
  rules: BillRules;
  onOpen: (item: Item) => void;
  onToggle: (item: Item) => void;
  onHover?: (id: string | null) => void;
}) {
  const { t, money } = useI18n();
  const nameOf = (id: string) => (id === me ? t.page.you : (doc.people.find((p) => p.id === id)?.name ?? "?"));
  return (
    <div className="flex flex-col">
      {me && doc.items.length > 0 ? (
        <div className="flex justify-between px-2.5 pb-1 text-[11.5px] font-semibold text-faint">
          <span>{t.page.billCol}</span>
          <span className="pr-6">{t.page.partCol}</span>
        </div>
      ) : null}
      {doc.items.map((item) => {
        const on = Boolean(me && item.participants.includes(me));
        const amount = me ? (on ? (sharesIn(doc, item)[me] ?? 0) : joinShareIn(doc, item, me)) : undefined;
        const joinable = Boolean(me && !on && !rules.dim(item));
        return (
          <div
            key={item.id}
            data-row={item.id}
            onMouseEnter={() => onHover?.(item.id)}
            onMouseLeave={() => onHover?.(null)}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-chip active:bg-chip"
            >
              <PayerFaces doc={doc} item={item} />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[15px] font-bold">{item.name}</b>
                <small className="block truncate text-[12.5px] font-semibold text-muted">
                  {item.payers.length === 1 && item.payers[0].id === me
                    ? fmt(t.page.youPaid, { amount: money(item.amountMinor) })
                    : fmt(t.page.paidBy, {
                        name: item.payers
                          .map((p) => nameOf(p.id))
                          .join(" & ")
                          .replace(/^./, (c) => c.toUpperCase()),
                        amount: money(item.amountMinor),
                      })}
                </small>
              </span>
              {joinable ? null : (
                <>
                  <b className={cn("shrink-0 text-[15px] font-bold tabular", !on && "text-faint")}>
                    {on ? money(amount ?? 0) : "–"}
                  </b>
                  <ChevronDownIcon size={16} className="-mr-1 shrink-0 -rotate-90 text-faint" />
                </>
              )}
            </button>
            {joinable ? (
              <button
                type="button"
                onClick={() => onToggle(item)}
                className="mr-1 h-9 shrink-0 rounded-full bg-green-soft px-3.5 text-[13px] font-extrabold text-green-soft-ink tabular transition-transform active:scale-95"
              >
                {amount === null || amount === undefined ? t.page.join : fmt(t.page.joinFor, { amount: money(amount) })}
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function AddBillRow({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[56px] w-full items-center gap-3 rounded-xl px-2.5 text-left text-[15px] font-bold text-green-ink transition-colors hover:bg-chip active:bg-chip"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-green-ink/50">
        <PlusIcon size={16} />
      </span>
      {t.home.nextBill}
    </button>
  );
}

const autoPoint = (v: string) => toAutoPointInput(v, "MYR");

export function BillDetail({
  billId,
  item,
  doc,
  me,
  rules,
  pending,
  onClose,
  note,
  onPart,
  onEdit,
  onJoin,
  onLeave,
}: {
  billId: string;
  item: Item;
  doc: BillDoc;
  me: string | null;
  rules: BillRules;
  pending: boolean;
  onClose: () => void;
  note?: string;
  onPart: (item: Item, written: number | undefined) => void;
  onEdit: (item: Item) => void;
  onJoin: (item: Item) => void;
  onLeave: (item: Item) => void;
}) {
  const { t, money, locale } = useI18n();
  const share = me ? sharesIn(doc, item)[me] : undefined;
  const charged = baseOf(item) !== item.amountMinor;
  const typed = me ? (charged ? baseShares(item)[me] : share) : undefined;
  const on = share !== undefined;
  const joining = me && !on ? joinShareIn(doc, item, me) : null;
  const [value, setValue] = useState(on && typed !== undefined ? toInputValue(typed, "MYR") : "");
  const written = parseMoney(value, "MYR");
  const withExtras = charged && me && written ? joinShareIn(doc, item, me, written) : null;
  const input = useRef<HTMLInputElement>(null);
  const part = on && rules.canPart(item);
  const edit = rules.canEdit(item);
  const own = Boolean(me && item.overrides[me] !== undefined);
  const scanned = Boolean(item.lines);
  const [photo, setPhoto] = useState<string | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);

  useEffect(() => {
    if (!scanned) return;
    let gone = false;
    void photoLink(billId, item.id).then((link) => {
      if (link.ok && !gone) setPhoto(link.data.url);
    });
    return () => {
      gone = true;
    };
  }, [billId, item.id, scanned]);

  const list = new Intl.ListFormat(intlLocale(locale), { type: "conjunction" });
  const names = list.format(
    item.participants.map((id) => (id === me ? t.page.you : (doc.people.find((p) => p.id === id)?.name ?? "?"))),
  );
  const paid = list.format(
    item.payers.map((p) =>
      fmt(p.id === me ? t.page.youPaid : t.page.paidBy, {
        name: doc.people.find((person) => person.id === p.id)?.name ?? "?",
        amount: money(p.amountMinor),
      }),
    ),
  );

  const changed = written !== null && written > 0 && written !== typed;

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (written === null || written <= 0) return input.current?.focus();
    onPart(item, written === typed && !own ? undefined : written);
  };

  return (
    <>
      <PanelHead title={item.name} sub={fmt(t.page.splitWith, { paid, names })} onClose={onClose} />
      {part ? (
        <>
          <div className="px-2.5 pt-1 text-[12.5px] font-semibold text-muted">{t.page.yourPart}</div>
          <form onSubmit={save} className="flex gap-1.5 p-1">
            <label className="flex h-[42px] min-w-0 flex-1 items-center gap-1.5 rounded-[11px] border border-border bg-bg px-2.5 font-bold focus-within:border-green-ink">
              <span className="text-[15px] text-muted">RM</span>
              <input
                ref={input}
                type="text"
                inputMode="numeric"
                value={value}
                aria-label={fmt(t.join.amountOf, { name: item.name })}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setValue(autoPoint(e.target.value))}
                className="min-w-0 flex-1 border-0 bg-transparent text-[16px] font-bold text-ink tabular outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={pending}
              className={cn(
                "h-[42px] shrink-0 rounded-[11px] px-3.5 text-[14px] font-bold transition-colors disabled:opacity-60",
                changed ? "bg-green text-white" : "bg-chip text-faint",
              )}
            >
              {t.common.save}
            </button>
          </form>
          {charged ? (
            <p className="m-0 px-2.5 pb-1 text-[12px] leading-[1.45] text-muted">
              {withExtras === null ? t.page.beforeCharges : fmt(t.page.withCharges, { amount: money(withExtras) })}
            </p>
          ) : null}
          {own ? (
            <MenuItem
              icon={<ResetIcon size={16} />}
              label={t.page.splitEqually}
              onClick={() => onPart(item, undefined)}
            />
          ) : null}
        </>
      ) : on ? (
        <>
          <div className="mx-1 mt-1 flex items-center justify-between rounded-xl bg-chip px-3 py-2.5">
            <span className="text-[13px] font-semibold text-muted">{t.page.yourPart}</span>
            <b className="text-[15px] font-extrabold tabular">{money(share ?? 0)}</b>
          </div>
          {note ? <p className="m-0 pt-2 pr-14 pb-1 pl-2.5 text-[12.5px] leading-[1.45] text-muted">{note}</p> : null}
        </>
      ) : me && !rules.dim(item) ? (
        <div className="p-1">
          <button
            type="button"
            disabled={pending}
            onClick={() => onJoin(item)}
            className="h-[42px] w-full rounded-[11px] bg-green px-3.5 text-[14px] font-bold text-white tabular disabled:opacity-60"
          >
            {joining === null ? t.page.join : fmt(t.page.joinFor, { amount: money(joining) })}
          </button>
        </div>
      ) : me && note ? (
        <p className="m-0 pt-2 pr-14 pb-1 pl-2.5 text-[12.5px] leading-[1.45] text-muted">{note}</p>
      ) : null}
      {part ? <div className="mx-1.5 my-1 h-px bg-line" /> : null}
      {edit ? <MenuItem icon={<PencilIcon size={16} />} label={t.page.editBill} onClick={() => onEdit(item)} /> : null}
      {photo ? (
        <>
          <MenuItem icon={<ReceiptIcon size={16} />} label={t.bill.seePhoto} onClick={() => setShowPhoto(true)} />
          <Modal open={showPhoto} onOpenChange={setShowPhoto} title={t.bill.photoTitle}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt={t.bill.photoTitle} className="w-full rounded-lg" />
          </Modal>
        </>
      ) : null}
      {part ? (
        <MenuItem
          danger
          icon={<LeaveIcon size={16} />}
          label={fmt(t.page.leave, { name: item.name })}
          onClick={() => onLeave(item)}
        />
      ) : null}
    </>
  );
}

export function NameBody({
  name,
  pending,
  onSave,
}: {
  name: string;
  pending: boolean;
  onSave: (name: string) => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(name);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) onSave(value.trim());
      }}
      className="flex gap-1.5 p-1"
    >
      <input
        type="text"
        value={value}
        autoFocus
        maxLength={30}
        autoCapitalize="words"
        autoComplete="off"
        aria-label={t.page.nameTitle}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setValue(e.target.value)}
        className="h-[42px] min-w-0 flex-1 rounded-[11px] border border-border bg-bg px-2.5 text-[16px] font-bold text-ink outline-none focus:border-green-ink"
      />
      <button
        type="submit"
        disabled={pending || !value.trim()}
        className="h-[42px] shrink-0 rounded-[11px] bg-green px-3.5 text-[14px] font-bold text-white disabled:opacity-60"
      >
        {t.common.save}
      </button>
    </form>
  );
}
