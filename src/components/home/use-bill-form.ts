"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { photoLink } from "@/app/actions";
import { useToast } from "@/components/toast";
import { fmt, intlLocale } from "@/i18n";
import { useIsDesktop } from "@/hooks/use-is-desktop";
import { useI18n } from "@/i18n/client";
import { baseOf, taxShares, type BillDoc, type Item, type Person, type PreviewItem } from "@/lib/bill";
import { inputRM, parseRM, payerEntriesFrom, readDraft, type Kept, type PayerEntry, type Rate } from "@/lib/bill-draft";
import { rateText, toAutoPointInput } from "@/lib/money";
import { loadPhoto, savePhoto } from "@/lib/receipt-photos";
import { lineSplit, linesMatch, SCAN_TYPES, type Scan, type ScanError, type ScanLine } from "@/lib/receipt-scan";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { newId, parseNames } from "@/lib/utils";

export const autoPoint = (v: string) => toAutoPointInput(v, "MYR");

const rateOf = (bp: number | undefined, fallback: string): Rate =>
  bp ? { on: true, text: rateText(bp) } : { on: false, text: fallback };

export type Line = ScanLine & { who: string[] };
type Attached = { shop: string; includedTaxBp?: number; taxLabel?: string; offMinor?: number; photo: string | null };
type Editing = { id: string; value: string; start: string };

export type BillFormProps = {
  item: Item | null;
  billId?: string;
  doc: BillDoc;
  update?: (fn: (doc: BillDoc) => BillDoc) => void;
  bare?: boolean;
  autoFocus?: boolean;
  title?: string;
  defaultPaidBy?: string;
  onAdd?: (item: Item, newPeople: Person[]) => void;
  onDelete?: (item: Item) => void;
  canDelete?: boolean;
  onPrinted: (id: string) => void;
  onCancel?: () => void;
  onPreview: (item: PreviewItem | null) => void;
};

export function useBillForm({
  item,
  billId,
  doc,
  update,
  defaultPaidBy,
  onAdd,
  onDelete,
  onPrinted,
  onCancel,
  onPreview,
}: BillFormProps) {
  const { t, money, locale } = useI18n();
  const toast = useToast();
  const desktop = useIsDesktop();
  const isEdit = Boolean(item);
  const [newPeople, setNewPeople] = useState<Person[]>([]);
  const people = [...doc.people, ...newPeople];
  const everyone = people.map((p) => p.id);

  const [name, setName] = useState(item?.name ?? "");
  const [amount, setAmount] = useState(item ? inputRM(baseOf(item)) : "");
  const saved = item?.charges;
  const [showCharges, setShowCharges] = useState(Boolean(saved));
  const [service, setService] = useState(rateOf(saved?.serviceBp, "10"));
  const [tax, setTax] = useState(rateOf(saved?.taxBp, "6"));
  const [kept, setKept] = useState<Kept | null>(item && saved ? { ...saved, totalMinor: item.amountMinor } : null);
  const reopened = item?.lines && linesMatch(item, everyone) ? item.lines : null;
  const reopenId = reopened ? item?.id : undefined;
  const [lines, setLines] = useState<Line[] | null>(reopened);
  const [scan, setScan] = useState<"idle" | "reading" | ScanError>("idle");
  const [receipt, setReceipt] = useState<Attached | null>(reopened ? { shop: item?.name ?? "", photo: null } : null);
  const [showPhoto, setShowPhoto] = useState(false);
  const [reading, setReading] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [filled, setFilled] = useState(0);
  const [entries, setEntries] = useState<PayerEntry[]>(() =>
    item ? payerEntriesFrom(item.payers) : defaultPaidBy ? [{ id: defaultPaidBy, value: "" }] : [],
  );
  const [participants, setParticipants] = useState<string[]>(item?.participants ?? everyone);
  const [overrides, setOverrides] = useState<Record<string, number>>(item?.overrides ?? {});
  const [editing, setEditing] = useState<Editing | null>(null);
  const [showSplit, setShowSplit] = useState(false);
  const [paid, setPaid] = useState(reopened && item ? inputRM(item.amountMinor) : "");
  const [flash, setFlash] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [fixing, setFixing] = useState<string | null>(null);
  const [headH, setHeadH] = useState(0);
  const photos = useRef<string[]>([]);
  const blobs = useRef(new Map<string, Blob>());
  const nameRef = useRef<HTMLInputElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const payerRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const openRowRef = useRef<HTMLLIElement>(null);
  const jump = useRef(false);
  const payerPicked = useRef(false);
  const typedBefore = useRef("");

  const liveOverrides = { ...overrides };
  if (editing && editing.value !== editing.start) {
    const v = parseRM(editing.value);
    if (v === null) delete liveOverrides[editing.id];
    else liveOverrides[editing.id] = v;
  }
  const scanned = receipt !== null && lines !== null;
  const unpicked = scanned && lines ? lines.findIndex((line) => line.who.length === 0) : -1;
  const draft = readDraft({
    everyone,
    isEdit,
    name,
    amount,
    service,
    tax,
    kept,
    scanned,
    paid,
    payers: entries,
    participants,
    overrides: liveOverrides,
    unpicked,
  });
  const { amountMinor, totalMinor, included, split } = draft;
  const hasOverrides = Object.keys(liveOverrides).some((id) => included.includes(id));
  const custom = hasOverrides || included.length !== everyone.length;

  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  const list = (ids: string[]) =>
    new Intl.ListFormat(intlLocale(locale), { type: "conjunction" }).format(ids.map(nameOf));
  const restHint = (() => {
    const freeIds = included.filter((id) => liveOverrides[id] === undefined);
    if (!hasOverrides || freeIds.length === 0 || !split.ok) return null;
    const setIds = included.filter((id) => liveOverrides[id] !== undefined);
    const fixedSum = included.reduce((s, id) => s + (liveOverrides[id] ?? 0), 0);
    const freeShares = freeIds.map((id) => split.shares[id] ?? 0);
    const rest = money(Math.max(0, amountMinor - fixedSum));
    const same = freeShares.every((v) => v === freeShares[0]);
    const each = same
      ? money(freeShares[0])
      : `${t.bill.about} ${money(Math.round(freeShares.reduce((a, b) => a + b, 0) / freeShares.length))}`;
    if (included.length === everyone.length) return fmt(t.bill.restExcept, { names: list(setIds), rest, each });
    return fmt(freeIds.length === 1 ? t.bill.restOne : t.bill.restNames, { names: list(freeIds), rest, each });
  })();
  const taxEach = taxShares({ amountMinor: totalMinor, charges: draft.charges }, split.ok ? split.shares : {});

  const previewKey = JSON.stringify([
    name,
    amountMinor,
    totalMinor,
    draft.charges,
    draft.payers,
    included,
    draft.overrides,
    split.ok,
    newPeople,
  ]);
  useEffect(() => {
    const typing = isEdit || name.trim() !== "" || amountMinor > 0;
    onPreview(
      typing
        ? {
            id: item?.id ?? "preview",
            name,
            amountMinor: totalMinor,
            payers: draft.payers,
            participants: included,
            overrides: split.ok ? draft.overrides : {},
            ...(draft.charges && split.ok ? { charges: draft.charges } : {}),
            newPeople,
          }
        : null,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey, isEdit]);
  useEffect(() => () => onPreview(null), [onPreview]);
  useEffect(() => {
    if (scan !== "reading") return;
    const last = t.bill.scanSteps.length - 1;
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, last)), 2600);
    return () => clearInterval(timer);
  }, [scan, t.bill.scanSteps.length]);
  useLayoutEffect(() => {
    const head = formRef.current?.firstElementChild;
    if (scanned && head instanceof HTMLElement) setHeadH(head.offsetHeight);
  }, [scanned]);
  useEffect(() => {
    const row = openRowRef.current;
    if (!jump.current || !row?.parentElement) return;
    jump.current = false;
    let box = row.parentElement.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const page = box ?? document.documentElement;
    const target =
      page.scrollTop +
      row.getBoundingClientRect().top -
      (box?.getBoundingClientRect().top ?? 0) -
      (parseFloat(getComputedStyle(row).scrollMarginTop) || 0);
    const items = row.closest<HTMLElement>("[data-items]") ?? row.parentElement;
    const room = page.scrollHeight - (parseFloat(items.style.paddingBottom) || 0) - page.clientHeight;
    items.style.paddingBottom = `${Math.max(0, Math.ceil(target - room))}px`;
    page.scrollTo({ top: target, behavior: "smooth" });
  }, [open]);
  useEffect(() => {
    const made = photos.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  useEffect(() => {
    if (!reopenId) return;
    let gone = false;
    const show = (url: string) => setReceipt((r) => (r && !r.photo ? { ...r, photo: url } : r));
    void loadPhoto(reopenId).then(async (blob) => {
      if (gone) return;
      if (blob) {
        const url = URL.createObjectURL(blob);
        photos.current.push(url);
        return show(url);
      }
      const link = billId ? await photoLink(billId, reopenId) : null;
      if (link?.ok && !gone) show(link.data.url);
    });
    return () => {
      gone = true;
    };
  }, [reopenId, billId]);

  const setPayers = (next: PayerEntry[]) => {
    payerPicked.current = true;
    const was = entries.length > 1;
    const now = next.length > 1;
    if (!was && now) typedBefore.current = scanned ? paid : amount;
    if (was && !now) {
      const back = (minor: number) => (totalMinor > 0 ? inputRM(minor) : typedBefore.current);
      if (scanned) setPaid(back(totalMinor));
      else setAmount(back(amountMinor));
    }
    setEntries(next);
  };

  const commitEditing = () => {
    if (!editing) return;
    if (editing.value === editing.start) {
      setEditing(null);
      return;
    }
    const v = parseRM(editing.value);
    setOverrides((o) => {
      const next = { ...o };
      if (v === null) delete next[editing.id];
      else next[editing.id] = v;
      return next;
    });
    setEditing(null);
  };

  const toggle = (id: string) => {
    setParticipants((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    setOverrides((o) => {
      const next = { ...o };
      delete next[id];
      return next;
    });
  };

  const resetSplit = () => {
    setOverrides({});
    setParticipants(everyone);
    setEditing(null);
  };

  const applyLines = (next: Line[], all = everyone) => {
    setLines(next);
    setAmount(inputRM(next.reduce((sum, line) => sum + line.amountMinor, 0)));
    const fromLines = lineSplit(next, all, all);
    setParticipants(fromLines.participants);
    setOverrides(fromLines.overrides);
    setEditing(null);
  };

  const addNames = (text: string, to?: number) => {
    const taken = new Set(people.map((p) => p.name.toLowerCase()));
    let color = people.reduce((max, p) => Math.max(max, p.color + 1), 0);
    const added: Person[] = [];
    for (const person of parseNames(text)) {
      if (taken.has(person.toLowerCase())) {
        toast({ message: fmt(t.home.duplicateName, { name: person }) });
        continue;
      }
      taken.add(person.toLowerCase());
      added.push({ id: newId(6), name: person, color: color++ % 100 });
    }
    setNewPeople((p) => [...p, ...added]);
    const ids = added.map((a) => a.id);
    if (!lines) setParticipants((p) => [...p, ...ids]);
    else
      applyLines(
        lines.map((l, j) => (j === to ? { ...l, who: [...l.who, ...ids] } : l)),
        [...everyone, ...ids],
      );
    return ids;
  };

  const addPayer = (text: string) => {
    const [id] = addNames(text);
    if (id) setPayers([...entries, { id, value: "" }]);
  };

  const fill = (result: Scan, photo: string | null) => {
    if (result.shop) setName(result.shop);
    const linesMinor = result.lines.reduce((sum, line) => sum + line.amountMinor, 0);
    setAmount(inputRM(linesMinor > 0 ? linesMinor : result.subtotalMinor));
    setShowCharges(Boolean(result.serviceBp || result.taxBp || result.totalMinor !== result.subtotalMinor));
    setService(rateOf(result.serviceBp, "10"));
    setTax(rateOf(result.taxBp, "6"));
    setKept({
      subtotalMinor: result.subtotalMinor,
      serviceBp: result.serviceBp,
      taxBp: result.taxBp,
      totalMinor: result.totalMinor,
    });
    setLines(linesMinor > 0 ? result.lines.map((line) => ({ ...line, who: [] })) : null);
    setReceipt({
      shop: result.shop,
      includedTaxBp: result.includedTaxBp,
      taxLabel: result.taxLabel,
      offMinor: result.offMinor,
      photo,
    });
    setPaid(inputRM(result.totalMinor));
    setOpen(0);
    if (!payerPicked.current) setEntries([]);
    setFixing(null);
    setParticipants(everyone);
    setOverrides({});
    setEditing(null);
    setShowSplit(false);
  };

  const scanPhoto = async (file: File) => {
    setScan("reading");
    setStep(0);
    setReading(null);
    const photo = await shrinkPhoto(file);
    if (!SCAN_TYPES.includes(photo.type)) return setScan("photo");
    const url = URL.createObjectURL(photo);
    photos.current.push(url);
    blobs.current.set(url, photo);
    setReading(url);
    const body = new FormData();
    body.append("photo", photo, "receipt");
    const response = await fetch("/api/scan", { method: "POST", body }).catch(() => null);
    if (!response) return setScan("offline");
    const reply: { ok: true; data: Scan } | { ok: false; error: ScanError } | null = await response
      .json()
      .catch(() => null);
    if (!reply?.ok) return setScan(reply && reply.error in t.bill.scanErrors ? reply.error : "failed");
    fill(reply.data, url);
    setFilled((n) => n + 1);
    setScan("idle");
  };

  const removeReceipt = () => {
    const before = { name, amount, showCharges, service, tax, kept, lines, receipt, participants, overrides, paid };
    if (receipt?.shop && name === receipt.shop) setName("");
    setAmount("");
    setShowCharges(false);
    setService(rateOf(undefined, "10"));
    setTax(rateOf(undefined, "6"));
    setKept(null);
    setLines(null);
    setReceipt(null);
    setParticipants(everyone);
    setOverrides({});
    setEditing(null);
    toast({
      message: t.bill.receiptRemoved,
      action: {
        label: t.common.undo,
        onClick: () => {
          setName(before.name);
          setAmount(before.amount);
          setShowCharges(before.showCharges);
          setService(before.service);
          setTax(before.tax);
          setKept(before.kept);
          setLines(before.lines);
          setReceipt(before.receipt);
          setParticipants(before.participants);
          setOverrides(before.overrides);
          setPaid(before.paid);
        },
      },
    });
  };

  const openItem = (i: number | null) => {
    jump.current = i !== null;
    setOpen(i);
    setFixing(null);
  };

  const setWho = (i: number, id: string) => {
    if (!lines) return;
    applyLines(
      lines.map((l, j) =>
        j !== i
          ? l
          : {
              ...l,
              who: l.who.includes(id)
                ? l.who.filter((x) => x !== id)
                : everyone.filter((x) => x === id || l.who.includes(x)),
            },
      ),
    );
  };

  const commitFix = (i: number) => {
    const v = fixing === null ? null : parseRM(fixing);
    if (lines && v !== null && v > 0)
      applyLines(
        lines.map((l, j) =>
          j !== i
            ? l
            : l.printedMinor !== undefined && kept?.taxBp
              ? { ...l, printedMinor: v, amountMinor: Math.round((v * 10_000) / (10_000 + kept.taxBp)) }
              : { ...l, amountMinor: v },
        ),
      );
    setFixing(null);
  };

  const commitPaid = () => {
    if ((parseRM(paid) ?? 0) <= 0 && kept) setPaid(inputRM(kept.totalMinor));
  };

  const showMissing = () => {
    const focus = (input: HTMLElement | null | undefined) => {
      input?.focus();
      input?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    const missing = draft.missing;
    if (missing === "name") focus(nameRef.current);
    else if (missing === "amount") focus(amountRef.current);
    else if (missing === "paid") focus(payerRef.current?.querySelector<HTMLInputElement>("input[data-empty]"));
    else if (missing === "payer") {
      payerRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      setFlash(true);
    } else if (missing === "who") openItem(unpicked);
  };

  const save = () => {
    if (!draft.canSave) return;
    const joins = Object.fromEntries(Object.entries(item?.joins ?? {}).filter(([id]) => included.includes(id)));
    const next: Item = {
      id: item?.id ?? newId(6),
      name: name.trim().slice(0, 60),
      amountMinor: totalMinor,
      payers: draft.payers,
      participants: included,
      overrides: draft.overrides,
      ...(draft.charges ? { charges: draft.charges } : {}),
      ...(scanned && lines
        ? { lines: lines.map((line) => ({ ...line, who: line.who.filter((id) => included.includes(id)) })) }
        : {}),
      ...(Object.keys(joins).length > 0 ? { joins } : {}),
    };
    const photo = scanned && receipt?.photo ? blobs.current.get(receipt.photo) : undefined;
    if (photo) void savePhoto(next.id, photo);
    if (onAdd) onAdd(next, newPeople);
    else
      update?.((d) => ({
        ...d,
        people: [...d.people, ...newPeople],
        items: isEdit ? d.items.map((i) => (i.id === next.id ? next : i)) : [...d.items, next],
      }));
    onPreview(null);
    onPrinted(next.id);
    if (!isEdit) {
      setName("");
      setAmount("");
      setEntries(defaultPaidBy ? [{ id: defaultPaidBy, value: "" }] : []);
      setOverrides({});
      setParticipants(doc.people.map((p) => p.id));
      setNewPeople([]);
      setShowSplit(false);
      setShowCharges(false);
      setService(rateOf(undefined, "10"));
      setTax(rateOf(undefined, "6"));
      setKept(null);
      setLines(null);
      setReceipt(null);
      setPaid("");
      setOpen(null);
      setFixing(null);
      payerPicked.current = false;
      setScan("idle");
    }
  };

  const remove = () => {
    if (!item) return;
    if (onDelete) {
      onDelete(item);
      onPreview(null);
      onCancel?.();
      return;
    }
    const index = doc.items.findIndex((i) => i.id === item.id);
    update?.((d) => ({ ...d, items: d.items.filter((i) => i.id !== item.id) }));
    onCancel?.();
    toast({
      message: fmt(t.bill.deleted, { name: item.name }),
      action: {
        label: t.common.undo,
        onClick: () =>
          update?.((d) => {
            if (d.items.some((i) => i.id === item.id)) return d;
            const items = [...d.items];
            items.splice(Math.min(index, items.length), 0, item);
            return { ...d, items };
          }),
      },
    });
  };

  return {
    isEdit,
    desktop,
    people,
    everyone,
    list,
    draft,
    restHint,
    taxEach,
    custom,
    expanded: showSplit || custom,
    unpicked,
    scanned,
    canScan: !isEdit && !receipt,
    stickTop: (desktop ? 64 : 0) + headH,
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
    entries,
    setPayers,
    addPayer,
    participants,
    liveOverrides,
    editing,
    setEditing,
    commitEditing,
    toggle,
    resetSplit,
    setShowSplit,
    paid,
    setPaid,
    commitPaid,
    flash,
    setFlash,
    open,
    openItem,
    fixing,
    setFixing,
    commitFix,
    setWho,
    addNames,
    scanPhoto,
    removeReceipt,
    showMissing,
    save,
    remove,
    refs: { nameRef, amountRef, payerRef, formRef, openRowRef },
  };
}

export type BillFormState = ReturnType<typeof useBillForm>;
