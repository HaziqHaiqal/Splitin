"use client";

import { CheckIcon } from "@/components/icons";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { Rate } from "@/lib/bill-draft";
import { cn } from "@/lib/utils";
import { useState } from "react";

export function ChargeRow({
  label,
  rate,
  onChange,
  added,
}: {
  label: string;
  rate: Rate;
  onChange: (rate: Rate) => void;
  added: string;
}) {
  const { t } = useI18n();
  return (
    <div className="flex h-11 items-center gap-2.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={rate.on}
        aria-label={label}
        onClick={() => onChange({ ...rate, on: !rate.on })}
        className={cn(
          "inline-flex size-[22px] shrink-0 items-center justify-center rounded-md",
          rate.on ? "bg-green text-white" : "border-2 border-dash",
        )}
      >
        {rate.on ? <CheckIcon size={13} /> : null}
      </button>
      <span className={cn("min-w-0 flex-1 truncate text-[14px] font-semibold", !rate.on && "text-muted")}>{label}</span>
      <label className="flex h-[34px] w-[76px] shrink-0 items-center rounded-lg border border-border bg-card px-2.5 focus-within:border-[1.5px] focus-within:border-green">
        <input
          type="text"
          inputMode="decimal"
          maxLength={6}
          value={rate.text}
          aria-label={fmt(t.bill.rateOf, { name: label })}
          onChange={(e) => onChange({ on: true, text: e.target.value.replace(/[^\d.]/g, "") })}
          className="w-full min-w-0 bg-transparent text-right text-[16px] font-bold text-ink tabular outline-none"
        />
        <span className="pl-0.5 text-[14px] text-muted">%</span>
      </label>
      <span className="w-[64px] shrink-0 text-right text-[13px] font-semibold text-muted tabular">
        {rate.on ? `+${added}` : "–"}
      </span>
    </div>
  );
}

export function NewNameChip({ onAdd, tall = false }: { onAdd: (text: string) => void; tall?: boolean }) {
  const { t } = useI18n();
  const [value, setValue] = useState<string | null>(null);
  const commit = () => {
    if (value?.trim()) onAdd(value);
    setValue(null);
  };
  if (value === null) {
    return (
      <button
        type="button"
        onClick={() => setValue("")}
        className={cn(
          "inline-flex shrink-0 items-center rounded-full border-[1.5px] border-dashed border-dash px-3 text-[13px] font-bold whitespace-nowrap text-green-ink",
          tall ? "h-[38px]" : "h-[34px]",
        )}
      >
        {t.home.newPerson}
      </button>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border-[1.5px] border-green bg-card pr-1 pl-3 shadow-[0_0_0_3px_var(--green-soft)]",
        tall ? "h-[38px]" : "h-[34px]",
      )}
    >
      <input
        autoFocus
        type="text"
        value={value}
        maxLength={30}
        aria-label={t.home.addPersonLabel}
        placeholder={t.home.personPlaceholder}
        enterKeyHint="done"
        autoCapitalize="words"
        autoComplete="off"
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") setValue(null);
        }}
        className="w-24 bg-transparent text-[16px] font-semibold text-ink outline-none"
      />
      <button
        type="button"
        aria-label={t.common.add}
        onMouseDown={(e) => e.preventDefault()}
        onClick={commit}
        className="inline-flex size-[26px] shrink-0 items-center justify-center rounded-full bg-green text-white"
      >
        <CheckIcon size={13} />
      </button>
    </span>
  );
}
