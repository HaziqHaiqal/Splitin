"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import {
  ArrowRightIcon,
  BackIcon,
  CameraIcon,
  CheckIcon,
  ChevronDownIcon,
  ClipIcon,
  PlusIcon,
  ShareIcon,
} from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { HistoryBubble, HistoryRun } from "@/components/shared/history";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { splitItem } from "@/lib/bill";
import { addCharges } from "@/lib/money";
import { drawQrCard, loadQrCard, qrCardSize } from "@/lib/qr-card";
import { cn } from "@/lib/utils";

const NAMES = ["Haziq", "Najmi", "Afiq", "Imanul"];

export function useGuide() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const steps = t.help.steps;
  const count = steps.length;
  const last = step === count - 1;
  const nextRef = useRef<HTMLButtonElement>(null);

  const show = () => {
    setStep(0);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    nextRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setStep((s) => Math.min(count - 1, s + 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, count]);

  const sheet = (
    <>
      <Sheet open={open} onOpenChange={setOpen} title={t.help.title} wide>
        <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:grid-rows-[auto_1fr_auto] md:gap-x-7 md:gap-y-5">
          <div className="-my-[5px] flex gap-1.5 md:col-start-1 md:row-start-1" aria-hidden>
            {steps.map((s, i) => (
              <span
                key={s.title}
                data-step={i}
                onClick={() => setStep(i)}
                className="group flex h-4 flex-1 cursor-pointer items-center"
              >
                <span
                  className={cn(
                    "h-1.5 w-full rounded-full transition-colors group-hover:bg-green/70",
                    i === step ? "bg-green" : i < step ? "bg-green/40" : "bg-chip",
                  )}
                />
              </span>
            ))}
          </div>
          <div className="grid md:col-start-1 md:row-start-2">
            {steps.map((s, i) => (
              <div
                key={s.title}
                aria-hidden={i !== step}
                className={cn("col-start-1 row-start-1", i === step ? "animate-rise" : "invisible")}
              >
                <div className="text-[18px] font-extrabold md:text-[22px] md:leading-[1.25] md:tracking-[-0.01em]">
                  {s.title}
                </div>
                <p className="mt-1.5 mb-0 text-[14px] leading-[1.5] text-muted md:mt-2.5 md:text-[15px] md:leading-[1.55]">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
          <div className="flex h-[240px] flex-col overflow-hidden rounded-2xl bg-green-soft md:col-start-2 md:row-span-3 md:row-start-1 md:h-auto md:min-h-[340px]">
            <div key={step} className="flex flex-1 animate-rise items-center justify-center px-4 lg:scale-[1.15]">
              <Visual step={step} onJump={setStep} />
            </div>
            <div className="px-4 pb-3 text-center text-[12px] font-semibold text-green-soft-ink">
              {steps[step].hint}
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-line pt-4 md:col-start-1 md:row-start-3">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="flex h-11 items-center gap-1 rounded-xl border border-border bg-card pr-4 pl-2.5 text-[14px] font-bold text-ink disabled:opacity-40"
            >
              <BackIcon size={18} />
              {t.help.previous}
            </button>
            <span className="text-[13px] text-muted">
              {step + 1} / {count}
            </span>
            <button
              ref={nextRef}
              type="button"
              onClick={() => (last ? setOpen(false) : setStep((s) => s + 1))}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-green pr-3 pl-4 text-[14px] font-bold text-white"
            >
              {last ? t.help.getStarted : t.help.next}
              <ArrowRightIcon size={16} />
            </button>
          </div>
        </div>
      </Sheet>
    </>
  );
  return { show, sheet };
}

const mini = "rounded-xl bg-card shadow-[0_1px_2px_rgba(28,31,29,0.08)]";
const press = "transition-transform active:scale-95";

function useFlash(): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = setTimeout(() => setOn(false), 1200);
    return () => clearTimeout(id);
  }, [on]);
  return [on, () => setOn(true)];
}

function Chip({ name, color }: { name: string; color: number }) {
  return (
    <span className="inline-flex h-8 animate-pop items-center gap-1.5 rounded-full bg-card pr-3 pl-1 text-[13px] font-bold text-ink shadow-[0_1px_2px_rgba(28,31,29,0.08)]">
      <Avatar name={name} color={color} size={24} />
      {name}
    </span>
  );
}

function Paper({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "bg-[#ffffff] px-3 py-2.5 font-mono text-[10px] leading-[1.55] text-[#37352f] shadow-[0_2px_6px_rgba(0,0,0,0.12)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Visual({ step, onJump }: { step: number; onJump: (step: number) => void }) {
  switch (step) {
    case 0:
      return <Welcome onJump={onJump} />;
    case 1:
      return <PeopleDemo />;
    case 2:
      return <BillsDemo />;
    case 3:
      return <PayersDemo />;
    case 4:
      return <SplitDemo />;
    case 5:
      return <ReceiptDemo />;
    case 6:
      return <ShareDemo />;
    case 7:
      return <PayDemo />;
    case 8:
      return <QrDemo />;
    case 9:
      return <AddDemo />;
    case 10:
      return <JoinDemo />;
    default:
      return <HistoryDemo />;
  }
}

function Welcome({ onJump }: { onJump: (step: number) => void }) {
  const { t } = useI18n();
  const stops: [string, number][] = [
    [t.home.people, 1],
    [t.home.bills, 2],
    [t.receipt.title, 5],
  ];
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="text-[34px] font-extrabold tracking-[-0.03em] text-ink">
        split<span className="text-green-ink">in</span>
      </div>
      <div className="flex items-center gap-2 text-[12px] font-bold text-green-soft-ink">
        {stops.map(([label, to], i) => (
          <Fragment key={label}>
            {i > 0 ? <ArrowRightIcon size={14} /> : null}
            <button
              type="button"
              onClick={() => onJump(to)}
              style={{ animationDelay: `${150 + i * 140}ms` }}
              className={cn(mini, press, "animate-pop px-2.5 py-1.5 text-ink hover:text-green-ink")}
            >
              {label}
            </button>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function PeopleDemo() {
  const { t } = useI18n();
  const [count, setCount] = useState(1);
  const full = count === NAMES.length;
  const names = NAMES.slice(0, count);
  return (
    <div className="flex w-full max-w-[250px] flex-col items-center gap-3">
      <div className="w-full">
        <div className="h-1.5 rounded-full bg-[#37352f]/75" />
        <div className="px-2">
          <Paper className="flex flex-col gap-0.5 text-center">
            <div className="text-[12px] font-bold tracking-[0.3em]">SPLITIN</div>
            <div className="font-bold">{t.help.demoTitle.toUpperCase()}</div>
            <div className="my-1 border-t border-dashed border-[#37352f]" />
            <div key={count} className="-mx-1 animate-printed rounded px-1 text-left">
              {names.join(" · ").toUpperCase()}
            </div>
          </Paper>
        </div>
      </div>
      <div className={cn(mini, "flex min-h-9 w-full flex-wrap items-center gap-1 px-1.5 py-1.5")}>
        {names.map((n) => (
          <span
            key={n}
            className="inline-flex h-6 animate-pop items-center rounded-full bg-chip px-2.5 text-[12px] font-semibold text-ink"
          >
            {n}
          </span>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setCount(full ? 1 : count + 1)}
        className={cn(
          press,
          "h-8 rounded-lg px-3.5 text-[12px] font-bold",
          full ? "bg-card text-ink shadow-[0_1px_2px_rgba(28,31,29,0.08)]" : "animate-nudge bg-green text-white",
        )}
      >
        {full ? t.help.replay : t.home.addPerson}
      </button>
    </div>
  );
}

const BILLS: [string, number][] = [
  ["AFIQ", 20160],
  ["HAZIQ", 18000],
  ["HAZIQ", 9220],
];

const SCANNED = 4665;

function BillsDemo() {
  const { t, plain } = useI18n();
  const [count, setCount] = useState(1);
  const [scanned, setScanned] = useState(false);
  const full = count === BILLS.length;
  const r = t.receipt;
  const line = (i: number) => (
    <>
      <span className="truncate">
        {t.help.demoBills[i].toUpperCase()} · {BILLS[i][0]}
      </span>
      <span>{plain(BILLS[i][1])}</span>
    </>
  );
  return (
    <div className="flex w-full max-w-[250px] flex-col items-center gap-3">
      <div className="w-full">
        <div className="h-1.5 rounded-full bg-[#37352f]/75" />
        <div className="px-2">
          <Paper className="flex flex-col gap-0.5">
            <div className="text-center text-[12px] font-bold tracking-[0.3em]">SPLITIN</div>
            <div className="my-1 border-t border-dashed border-[#37352f]" />
            {BILLS.slice(0, count).map((_, i) => (
              <div
                key={i}
                className={cn("-mx-1 flex justify-between gap-2 rounded px-1", i === count - 1 && "animate-printed")}
              >
                {line(i)}
              </div>
            ))}
            {!full ? (
              <div className="-mx-1 flex justify-between gap-2 rounded border border-dashed border-[#c8c7c3] px-1 text-[#9b9a96]">
                {line(count)}
              </div>
            ) : null}
            {scanned ? (
              <div className="-mx-1 animate-printed rounded px-1">
                <div className="flex justify-between gap-2">
                  <span className="truncate">RESTORAN ALI · NAJMI</span>
                  <span>{plain(SCANNED)}</span>
                </div>
                <div className="pl-2 text-[10.5px] text-[#9b9a96]">
                  {fmt(r.incl, { list: `${fmt(r.service, { rate: "10" })} · ${fmt(r.sst, { rate: "6" })}` })}
                </div>
              </div>
            ) : null}
          </Paper>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            setCount(full ? 1 : count + 1);
            if (full) setScanned(false);
          }}
          className={cn(
            press,
            "h-8 rounded-lg px-3.5 text-[12px] font-bold",
            full ? "bg-card text-ink shadow-[0_1px_2px_rgba(28,31,29,0.08)]" : "animate-nudge bg-green text-white",
          )}
        >
          {full ? t.help.replay : `${t.bill.printIt} ↵`}
        </button>
        {!scanned ? (
          <button
            type="button"
            onClick={() => setScanned(true)}
            className={cn(
              press,
              "inline-flex h-8 items-center gap-1.5 rounded-lg bg-card px-3 text-[12px] font-bold text-green-ink shadow-[0_1px_2px_rgba(28,31,29,0.08)]",
            )}
          >
            <CameraIcon size={15} />
            {t.bill.scan}
          </button>
        ) : null}
      </div>
    </div>
  );
}

const SPLIT_TOTAL = 12000;
const SPLIT_FIXED = 5000;
const SPLIT_SST = addCharges(SPLIT_TOTAL, { taxBp: 600 });

function PayersDemo() {
  const { t, money, plain } = useI18n();
  const [both, setBoth] = useState(false);
  const total = 11800;
  const afiq = both ? 1800 : 0;
  const chips: [string, boolean, () => void][] = [
    ["Haziq", false, () => undefined],
    ["Najmi", true, () => undefined],
    ["Afiq", both, () => setBoth(!both)],
  ];
  return (
    <div className="flex w-full max-w-[290px] flex-col gap-2">
      <div className={cn(mini, "flex flex-col gap-2 px-3 py-2.5")}>
        <div className="flex items-center justify-between text-[12.5px] font-bold text-ink">
          <span>{t.help.demoBills[0]}</span>
          <span className="tabular">{money(total)}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {chips.map(([name, on, tap], i) => (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={tap}
              className={cn(
                press,
                "h-7 rounded-full border px-2.5 text-[11.5px] font-bold",
                on ? "border-green bg-green text-white" : "border-border bg-card text-ink",
                i === 2 && !both && "animate-nudge",
              )}
            >
              {on ? "✓ " : ""}
              {name}
            </button>
          ))}
        </div>
        {both ? (
          <>
            {[
              ["Najmi", total - afiq],
              ["Afiq", afiq],
            ].map(([name, amount]) => (
              <div key={name} className="flex items-center justify-between text-[12px] font-bold">
                <span>{name}</span>
                <span className="rounded-md border border-border bg-card px-2 py-0.5 tabular">
                  {money(Number(amount))}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-line pt-1.5 text-[12px] font-bold">
              <span>{t.bill.total}</span>
              <span className="tabular">{money(total)}</span>
            </div>
          </>
        ) : null}
      </div>
      <Paper>
        <div className="flex justify-between gap-2">
          <span className="truncate">{t.help.demoBills[0].toUpperCase()}</span>
          <span>NAJMI {plain(total - afiq)}</span>
        </div>
        {both ? (
          <div className="flex justify-end">
            <span>AFIQ {plain(afiq)}</span>
          </div>
        ) : null}
      </Paper>
    </div>
  );
}

function SplitDemo() {
  const { t, money, plain } = useI18n();
  const [on, setOn] = useState(NAMES.slice(0, 3));
  const [fixed, setFixed] = useState<string | null>(NAMES[0]);
  const [sst, setSst] = useState(false);

  const pinned = fixed !== null && on.length > 1 && on.includes(fixed) ? fixed : null;
  const split = splitItem(SPLIT_TOTAL, on, pinned ? { [pinned]: SPLIT_FIXED } : {});
  const shares: Record<string, number> = split.ok ? split.shares : {};

  const toggle = (name: string) => {
    if (!on.includes(name)) setOn(NAMES.filter((n) => n === name || on.includes(n)));
    else if (on.length > 1) setOn(on.filter((n) => n !== name));
  };
  const pin = (name: string) => {
    if (!on.includes(name)) toggle(name);
    else setFixed(fixed === name ? null : name);
  };

  return (
    <div className={cn(mini, "flex w-full max-w-[280px] flex-col gap-1.5 p-3")}>
      <div className="flex items-baseline justify-between pb-0.5 text-[12px] font-bold text-muted">
        <span>Wifi</span>
        <span className="text-ink tabular">{money(sst ? SPLIT_SST.total : SPLIT_TOTAL)}</span>
      </div>
      {NAMES.map((name) => {
        const included = on.includes(name);
        return (
          <div key={name} className="flex items-center gap-2.5">
            <button
              type="button"
              role="checkbox"
              aria-checked={included}
              onClick={() => toggle(name)}
              className="flex flex-1 items-center gap-2.5 text-left"
            >
              <span
                className={cn(
                  "inline-flex size-5 items-center justify-center rounded-md transition-colors",
                  included ? "bg-green text-white" : "border-2 border-dash",
                )}
              >
                {included ? <CheckIcon size={12} /> : null}
              </span>
              <span className={cn("text-[13px] font-semibold", included ? "text-ink" : "text-muted")}>{name}</span>
            </button>
            <button
              type="button"
              aria-label={`${name} ${plain(shares[name] ?? 0)}`}
              onClick={() => pin(name)}
              className={cn(
                press,
                "min-w-[68px] rounded-lg px-2 py-1 text-right text-[13px] font-bold tabular",
                pinned === name
                  ? "border-[1.5px] border-green text-ink shadow-[0_0_0_3px_var(--green-soft)]"
                  : "border border-border bg-field text-muted",
              )}
            >
              {included ? plain(shares[name] ?? 0) : "–"}
            </button>
          </div>
        );
      })}
      <button
        type="button"
        role="checkbox"
        aria-checked={sst}
        onClick={() => setSst(!sst)}
        className="flex items-center gap-2.5 border-t border-line pt-1.5 text-left"
      >
        <span
          className={cn(
            "inline-flex size-5 items-center justify-center rounded-md transition-colors",
            sst ? "bg-green text-white" : "border-2 border-dash",
          )}
        >
          {sst ? <CheckIcon size={12} /> : null}
        </span>
        <span className={cn("flex-1 text-[13px] font-semibold", sst ? "text-ink" : "text-muted")}>{t.bill.sst} 6%</span>
        <span className="min-w-[68px] px-2 text-right text-[13px] font-bold text-muted tabular">
          {sst ? `+${plain(SPLIT_SST.tax)}` : "–"}
        </span>
      </button>
    </div>
  );
}

const PAYS: [string, string, number][] = [
  ["NAJMI", "HAZIQ", 11845],
  ["IMANUL", "HAZIQ", 3530],
  ["IMANUL", "AFIQ", 8315],
];

function ReceiptDemo() {
  const { t, plain } = useI18n();
  const [run, setRun] = useState(0);
  const r = t.receipt;
  const print = () => setRun(run + 1);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={r.title}
      onClick={print}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") print();
      }}
      className="w-[236px] cursor-pointer"
    >
      <div className="h-1.5 rounded-full bg-[#37352f]/75" />
      <div className="overflow-hidden px-2 pb-2">
        <Paper key={run} className="animate-print">
          <div className="text-center text-[12px] font-bold tracking-[0.3em]">SPLITIN</div>
          <div className="my-1 border-t border-dashed border-[#37352f]" />
          <div className="flex justify-between text-[13px] font-bold">
            <span>{r.total}</span>
            <span>{plain(BILLS.reduce((sum, [, amount]) => sum + amount, 0))}</span>
          </div>
          <div className="my-1 border-t border-dashed border-[#37352f]" />
          <div className="font-bold tracking-[0.06em]">{r.settleUp}</div>
          <div className="flex justify-between">
            <span>
              <span style={{ color: "#b5413b" }}>{PAYS[0][0]}</span> {r.pays}{" "}
              <span style={{ color: "#2f7552" }}>{PAYS[0][1]}</span>
            </span>
            <span>{plain(PAYS[0][2])}</span>
          </div>
          <div>
            <span style={{ color: "#b5413b" }}>{PAYS[1][0]}</span> {r.pays}
          </div>
          {PAYS.slice(1).map(([, to, amount]) => (
            <div key={to} className="ml-1 flex justify-between border-l border-[#c8c7c3] pl-2">
              <span style={{ color: "#2f7552" }}>{to}</span>
              <span>{plain(amount)}</span>
            </div>
          ))}
        </Paper>
      </div>
    </div>
  );
}

function Thumb({ className }: { className?: string }) {
  return (
    <Paper className={className}>
      <div className="text-center text-[8px] font-bold tracking-[0.2em]">SPLITIN</div>
      <div className="my-1 border-t border-dashed border-[#37352f]" />
      <div className="my-1 h-1 w-[90%] bg-[#e6e5e2]" />
      <div className="my-1 h-1 w-[70%] bg-[#e6e5e2]" />
      <div className="my-1 h-1 w-[80%] bg-[#e6e5e2]" />
      <div className="my-1 border-t border-dashed border-[#37352f]" />
      <div className="my-1 h-1.5 w-full bg-[#cfcecb]" />
      <div className="my-1 h-1 w-[60%] bg-[#e6e5e2]" />
    </Paper>
  );
}

function ShareDemo() {
  const { t } = useI18n();
  const [sent, setSent] = useState(false);
  const [copied, flash] = useFlash();
  const plainButton = cn(mini, "flex h-8 items-center justify-center px-3 text-[12px] font-bold text-ink");
  return (
    <div className="flex items-center gap-4">
      <div className="flex w-[112px] justify-center">
        {sent ? (
          <div className="animate-pop rounded-xl rounded-tr-[3px] bg-[#d9fdd3] p-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.18)]">
            <Thumb className="w-[92px] shadow-none" />
            <div className="mt-1 flex items-center justify-between px-0.5 font-mono text-[9px]">
              <span className="text-[#027eb5] underline">/bill/K7QM3XPH</span>
              <span className="font-sans font-bold tracking-[-0.15em] text-[#53bdeb]">✓✓</span>
            </div>
          </div>
        ) : (
          <Thumb className="w-[86px] -rotate-3" />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          aria-pressed={sent}
          onClick={() => setSent(!sent)}
          className={cn(
            press,
            "flex h-9 items-center gap-2 rounded-xl bg-green px-3 text-[12px] font-bold text-white",
            !sent && "animate-nudge",
          )}
        >
          {sent ? <CheckIcon size={15} /> : <ShareIcon size={15} />}
          {t.share.send}
        </button>
        <span className={plainButton}>{t.share.saveImage}</span>
        <button type="button" onClick={flash} className={cn(press, plainButton)}>
          {copied ? t.common.copied : t.share.copyLink}
        </button>
      </div>
    </div>
  );
}

function PayDemo() {
  const { t, plain } = useI18n();
  const [asking, setAsking] = useState(true);
  const [me, setMe] = useState<string | null>(null);
  const [paid, setPaid] = useState<number[]>([]);
  const mine = PAYS.flatMap(([from], i) => (from === me?.toUpperCase() ? [i] : []));

  if (asking) {
    return (
      <div className="flex flex-col items-center gap-2.5">
        <div className="text-[15px] font-extrabold text-ink">{t.member.whoTitle}</div>
        <div className="flex flex-wrap justify-center gap-2">
          {NAMES.map((name, i) =>
            i === 0 || name === me ? null : (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setMe(name);
                  setPaid([]);
                  setAsking(false);
                }}
                className={cn(press, "rounded-full")}
              >
                <Chip name={name} color={i} />
              </button>
            ),
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setMe(null);
            setAsking(false);
          }}
          className="h-7 text-[12px] font-bold text-green-soft-ink"
        >
          {t.member.justLooking}
        </button>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-[280px] flex-col gap-1">
      {me ? (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="flex h-7 items-center gap-1 self-start text-[14px] font-extrabold text-ink"
        >
          {fmt(t.member.hi, { name: me })}
          <ChevronDownIcon className="text-muted" />
        </button>
      ) : null}
      <Paper className="w-full">
        <div className="font-bold tracking-[0.06em]">{t.receipt.settleUp}</div>
        {!me ? (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className={cn(
              press,
              "-mx-1 mt-1 flex w-[calc(100%+8px)] animate-nudge items-center justify-between gap-2 rounded bg-[#f3f2ef] px-1 py-1 text-left font-sans text-[10px] font-semibold",
            )}
          >
            {t.member.chooseHint}
            <span className="text-[#6b6a65]">›</span>
          </button>
        ) : mine.length > 0 ? (
          <div className="font-sans text-[10px] font-semibold text-[#6b6a65]">{t.member.tapHint}</div>
        ) : null}
        {PAYS.map(([from, to, amount], i) => {
          const done = paid.includes(i);
          const line = (
            <>
              <span style={{ color: "#b5413b" }}>{from}</span> {t.receipt.pays}{" "}
              <span style={{ color: "#2f7552" }}>{to}</span>
              <span className="flex-1 border-b border-dotted border-[#c8c7c3]" />
              <span className={done ? "text-[#9b9a96] line-through" : ""}>{plain(amount)}</span>
              {done ? (
                <ClipIcon
                  size={10}
                  strokeWidth={2.4}
                  role="img"
                  aria-hidden={false}
                  aria-label={t.receipt.withProof}
                  className="shrink-0 self-center text-[#9b9a96]"
                />
              ) : null}
              {done ? (
                <span className="absolute top-0 right-12 rotate-[-8deg] animate-stamp border-2 border-[#b5413b] bg-[#ffffff] px-1 text-[9px] font-bold tracking-[0.12em] text-[#b5413b]">
                  {t.receipt.paidStamp}
                </span>
              ) : null}
            </>
          );
          const shape = "relative -mx-1 mt-1 flex w-[calc(100%+8px)] items-baseline gap-1.5 rounded px-1 py-0.5";
          return mine.includes(i) ? (
            <button
              key={i}
              type="button"
              onClick={() => setPaid(done ? paid.filter((p) => p !== i) : [...paid, i])}
              className={cn(press, shape, "text-left font-mono", !done && "animate-nudge bg-[#f3f2ef]")}
            >
              {line}
            </button>
          ) : (
            <div key={i} className={shape}>
              {line}
            </div>
          );
        })}
      </Paper>
    </div>
  );
}

const QR_DEMOS = [
  { name: "HAZIQ BIN AHMAD", bank: "Maybank", kind: "DuitNow QR" },
  { name: "AMIR BIN ZULKIFLI", bank: "TNG eWallet", kind: "DuitNow QR" },
];

function QrDemo() {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [swapped, setSwapped] = useState(false);
  const card = QR_DEMOS[swapped ? 1 : 0];

  useEffect(() => {
    const shown = canvas.current;
    if (!shown) return;
    let live = true;
    void loadQrCard(shown, card.name, card).then(({ plate, word }) => {
      if (live) drawQrCard(shown, plate, word, 1);
    });
    return () => {
      live = false;
    };
  }, [card]);

  return (
    <div className="flex w-full max-w-[330px] items-center justify-center gap-3">
      <canvas ref={canvas} {...qrCardSize(card)} aria-hidden className="block h-auto w-[148px] shrink-0" />
      <div className="flex min-w-0 flex-col items-start gap-2">
        {swapped ? (
          <div className="animate-pop rounded-lg bg-card px-2.5 py-2 text-[11.5px] leading-[1.3] text-owe">
            <b className="block font-extrabold">{fmt(t.person.qrNameOff, { qr: card.name, name: NAMES[0] })}</b>
            {fmt(t.person.qrNameAsk, { name: NAMES[0] })}
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => setSwapped(!swapped)}
          className={cn(mini, press, "h-8 px-3 text-[12px] font-bold text-ink", !swapped && "animate-nudge")}
        >
          {swapped ? t.help.replay : t.help.swapQr}
        </button>
      </div>
    </div>
  );
}

function AddDemo() {
  const { t, plain } = useI18n();
  const [added, setAdded] = useState(false);

  if (!added) {
    return (
      <button
        type="button"
        onClick={() => setAdded(true)}
        className={cn(
          mini,
          press,
          "inline-flex h-10 animate-nudge items-center gap-1.5 px-3.5 text-[13px] font-bold text-ink",
        )}
      >
        <PlusIcon size={15} />
        {t.home.nextBill}
      </button>
    );
  }

  return (
    <div className="w-full max-w-[250px]">
      <div className="h-1.5 rounded-full bg-[#37352f]/75" />
      <div className="px-2">
        <Paper>
          <div className="-mx-1 flex animate-printed justify-between gap-2 rounded px-1">
            <span className="truncate">{t.help.demoBills[1].toUpperCase()}</span>
            <span>{plain(5000)}</span>
          </div>
        </Paper>
      </div>
      <button
        type="button"
        onClick={() => setAdded(false)}
        className={cn(press, "mx-auto mt-3 block animate-nudge text-[12px] font-bold text-owe")}
      >
        {t.bill.delete}
      </button>
    </div>
  );
}

function JoinDemo() {
  const { t, money } = useI18n();
  const [picked, setPicked] = useState([true, false, false]);
  const bills: [string, number, number][] = [
    [t.help.demoBills[0], 20160, 4032],
    [t.help.demoBills[1], 18000, 3600],
    [t.help.demoBills[2], 9220, 1844],
  ];
  const total = bills.reduce((sum, [, , share], i) => sum + (picked[i] ? share : 0), 0);
  const toggle = (i: number) => setPicked(picked.map((on, j) => (j === i ? !on : on)));
  const [before, after = ""] = t.page.yourShare.split("{amount}");
  return (
    <div className={cn(mini, "flex w-full max-w-[290px] flex-col px-3 pt-2.5 pb-1.5")}>
      <div className="flex items-baseline justify-between gap-2 pb-1 text-[12px] font-semibold text-muted">
        <span className="font-extrabold text-ink">{t.page.yourBills}</span>
        <span>
          {before}
          <b className="text-[13px] text-ink tabular">{money(total)}</b>
          {after}
        </span>
      </div>
      {bills.map(([name, amount, share], i) => (
        <div key={name} className="flex items-center gap-2.5 border-t border-line py-1.5">
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[12.5px] font-bold text-ink">{name}</b>
            <small className="block text-[11px] font-semibold text-muted">
              {fmt(t.page.paidBy, { name: NAMES[0], amount: money(amount) })}
            </small>
          </span>
          {picked[i] ? (
            <button
              type="button"
              aria-label={fmt(t.page.leave, { name })}
              onClick={() => toggle(i)}
              className={cn(press, "shrink-0 text-right")}
            >
              <b className="block text-[12.5px] font-bold text-ink tabular">{money(share)}</b>
              <small className="block text-[10.5px] font-semibold text-muted">{t.page.partLabel}</small>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toggle(i)}
              className={cn(
                press,
                "h-7 shrink-0 rounded-full bg-green-soft px-2.5 text-[11.5px] font-extrabold text-green-soft-ink tabular",
                i === 1 && "animate-nudge",
              )}
            >
              {fmt(t.page.joinFor, { amount: money(share) })}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function HistoryDemo() {
  const { t, money } = useI18n();
  const h = t.history;
  const [count, setCount] = useState(1);
  const rows = [
    { who: "Afiq", color: 2, text: fmt(h.itemAdded, { name: t.help.demoBills[1] }), amount: 5000 },
    { who: "Najmi", color: 1, text: fmt(h.paid, { to: "Haziq" }), amount: 11845, tone: "paid" as const },
    {
      who: "Haziq",
      color: 0,
      text: fmt(h.itemEdited, { name: "Wifi" }),
      notes: [fmt(h.changeAmount, { from: money(9220), to: money(12000) })],
    },
  ];
  const next = () => setCount(count === rows.length ? 1 : count + 1);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={h.title}
      onClick={next}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") next();
      }}
      className={cn(mini, "w-full max-w-[290px] cursor-pointer px-3 py-2.5")}
    >
      <div className="pb-2 text-[13px] font-extrabold text-ink">
        {h.title} · {count}
      </div>
      <div className="flex flex-col gap-2.5">
        {rows
          .slice(0, count)
          .reverse()
          .slice(0, 2)
          .map(({ color, ...row }, i) => (
            <HistoryRun key={row.text} who={row.who} color={color} className={i === 0 ? "animate-rise" : undefined}>
              <HistoryBubble {...row} />
            </HistoryRun>
          ))}
      </div>
    </div>
  );
}
