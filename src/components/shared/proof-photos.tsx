"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { addProof, proofLinks, removeProof } from "@/app/actions";
import { ClipIcon, CloseIcon } from "@/components/icons";
import { useToast } from "@/components/toast";
import { fmt } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { PROOFS_PER_PAYMENT } from "@/lib/bill";
import { SCAN_TYPES } from "@/lib/receipt-scan";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { cn } from "@/lib/utils";

export type LocalPhoto = { url: string; blob: Blob };
export type ProofWho = { ownerToken: string | null; byId: string | null };

type Thumb = { key: string; url: string | null; busy?: boolean };

async function readPhotos(files: FileList | null, room: number) {
  const picked = Array.from(files ?? []);
  const shrunk = await Promise.all(picked.slice(0, Math.max(room, 0)).map((file) => shrinkPhoto(file)));
  const photos = shrunk
    .filter((blob) => SCAN_TYPES.includes(blob.type))
    .map((blob) => ({ url: URL.createObjectURL(blob), blob }));
  return { photos, wrongType: photos.length < shrunk.length, tooMany: picked.length > room };
}

export async function sendProofs(billId: string, paymentId: string, who: ProofWho, photos: LocalPhoto[]) {
  let failed = 0;
  for (const photo of photos) {
    const form = new FormData();
    form.append("photo", photo.blob, "proof");
    const result = await addProof(billId, paymentId, form, who).catch(() => null);
    if (!result?.ok) failed++;
  }
  return failed;
}

function ProofStrip({
  thumbs,
  canAdd,
  optional,
  error,
  onAdd,
  onRemove,
  onOpen,
}: {
  thumbs: Thumb[];
  canAdd: boolean;
  optional?: boolean;
  error?: string | null;
  onAdd?: (files: FileList | null) => void;
  onRemove?: (key: string) => void;
  onOpen?: (key: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={t.proof.title}>
      <span className="text-[12.5px] font-semibold text-muted">
        {t.proof.title}
        {optional ? <span className="font-medium text-faint"> · {t.proof.optional}</span> : null}
      </span>
      <div className="flex flex-wrap gap-2">
        {thumbs.map((thumb, i) => (
          <div key={thumb.key} className="relative size-16 shrink-0">
            <button
              type="button"
              disabled={!onOpen || !thumb.url || thumb.busy}
              onClick={() => onOpen?.(thumb.key)}
              aria-label={fmt(t.proof.see, { n: i + 1 })}
              className="block size-16 overflow-hidden rounded-xl border border-line bg-chip"
            >
              {thumb.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumb.url}
                  alt=""
                  className={cn("size-full object-cover transition-opacity", thumb.busy && "opacity-50")}
                />
              ) : null}
              {thumb.busy ? (
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                </span>
              ) : null}
            </button>
            {onRemove && !thumb.busy ? (
              <button
                type="button"
                onClick={() => onRemove(thumb.key)}
                aria-label={fmt(t.proof.remove, { n: i + 1 })}
                className="absolute -top-2.5 -right-2.5 inline-flex size-8 items-center justify-center"
              >
                <span className="inline-flex size-[22px] items-center justify-center rounded-full bg-ink text-bg shadow-sm">
                  <CloseIcon size={12} strokeWidth={2.6} />
                </span>
              </button>
            ) : null}
          </div>
        ))}
        {canAdd && onAdd ? (
          <label className="flex size-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] border-dashed border-border text-green-ink focus-within:border-green-ink hover:bg-chip">
            <ClipIcon size={18} />
            <span className="px-1 text-center text-[10.5px] leading-tight font-bold">{t.proof.add}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label={t.proof.add}
              className="sr-only text-[16px]"
              onChange={(e) => {
                const files = e.target.files;
                onAdd(files);
                e.target.value = "";
              }}
            />
          </label>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="m-0 text-[11.5px] leading-snug font-semibold text-owe">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ProofPicker({
  value,
  onChange,
}: {
  value: LocalPhoto[];
  onChange: Dispatch<SetStateAction<LocalPhoto[]>>;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  const add = async (files: FileList | null) => {
    const room = PROOFS_PER_PAYMENT - value.length;
    const { photos, wrongType, tooMany } = await readPhotos(files, room);
    setError(tooMany ? fmt(t.proof.tooMany, { max: PROOFS_PER_PAYMENT }) : wrongType ? t.proof.notPhoto : null);
    if (photos.length) onChange((now) => [...now, ...photos]);
  };

  const remove = (url: string) => {
    URL.revokeObjectURL(url);
    setError(null);
    onChange((now) => now.filter((photo) => photo.url !== url));
  };

  return (
    <ProofStrip
      thumbs={value.map((photo) => ({ key: photo.url, url: photo.url }))}
      canAdd={value.length < PROOFS_PER_PAYMENT}
      optional
      error={error}
      onAdd={(files) => void add(files)}
      onRemove={remove}
    />
  );
}

export function PaymentProofs({
  billId,
  paymentId,
  proofs,
  canChange,
  who,
  onOpen,
}: {
  billId: string;
  paymentId: string;
  proofs: readonly string[];
  canChange: boolean;
  who: ProofWho;
  onOpen: (urls: string[], start: number) => void;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<LocalPhoto[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const key = proofs.join(",");
  const missing = proofs.some((id) => !urls[id]);

  useEffect(() => {
    if (!missing) return;
    let stale = false;
    void proofLinks(billId, paymentId).then((result) => {
      if (stale || !result.ok) return;
      setUrls((now) => ({ ...Object.fromEntries(result.data.map((p) => [p.id, p.url])), ...now }));
    });
    return () => {
      stale = true;
    };
  }, [billId, paymentId, key, missing]);

  const shown = [...proofs, ...added.filter((id) => !proofs.includes(id))].filter((id) => !gone.includes(id));
  const count = shown.length + sending.length;
  if (!canChange && shown.length === 0) return null;

  const add = async (files: FileList | null) => {
    const room = PROOFS_PER_PAYMENT - count;
    const { photos, wrongType, tooMany } = await readPhotos(files, room);
    setError(tooMany ? fmt(t.proof.tooMany, { max: PROOFS_PER_PAYMENT }) : wrongType ? t.proof.notPhoto : null);
    if (photos.length === 0) return;
    setSending((now) => [...now, ...photos]);
    for (const photo of photos) {
      const form = new FormData();
      form.append("photo", photo.blob, "proof");
      const result = await addProof(billId, paymentId, form, who).catch(() => null);
      if (result?.ok) {
        const { id } = result.data;
        setUrls((now) => ({ ...now, [id]: photo.url }));
        setAdded((now) => [...now, id]);
      } else {
        URL.revokeObjectURL(photo.url);
        toast({
          message:
            result?.ok === false && result.error === "too_many_photos"
              ? fmt(t.proof.tooMany, { max: PROOFS_PER_PAYMENT })
              : t.proof.addFailed,
        });
      }
      setSending((now) => now.filter((p) => p !== photo));
    }
  };

  const remove = async (id: string) => {
    setGone((now) => [...now, id]);
    setError(null);
    const result = await removeProof(billId, id, who).catch(() => null);
    if (!result?.ok) {
      setGone((now) => now.filter((g) => g !== id));
      return toast({ message: t.common.generic });
    }
    toast({ message: t.proof.removed });
  };

  const ready = shown.filter((id) => urls[id]);
  return (
    <ProofStrip
      thumbs={[
        ...shown.map((id) => ({ key: id, url: urls[id] ?? null })),
        ...sending.map((photo) => ({ key: photo.url, url: photo.url, busy: true })),
      ]}
      canAdd={canChange && count < PROOFS_PER_PAYMENT}
      optional={canChange && shown.length === 0}
      error={error}
      onAdd={canChange ? (files) => void add(files) : undefined}
      onRemove={canChange ? (id) => void remove(id) : undefined}
      onOpen={(id) =>
        onOpen(
          ready.map((r) => urls[r]),
          Math.max(ready.indexOf(id), 0),
        )
      }
    />
  );
}

export function ProofViewer({ urls, start }: { urls: string[]; start: number }) {
  const { t } = useI18n();
  const first = useRef<HTMLImageElement>(null);
  useEffect(() => {
    first.current?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <div className="flex flex-col gap-3">
      {urls.map((url, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={url}
          ref={i === start ? first : undefined}
          src={url}
          alt={fmt(t.proof.see, { n: i + 1 })}
          className="w-full scroll-mt-2 rounded-xl border border-line bg-chip"
        />
      ))}
    </div>
  );
}
