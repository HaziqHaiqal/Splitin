"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { BillDoc, Item } from "@/lib/bill";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {}
  listeners.forEach((l) => l());
}

function useStored(key: string): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => undefined,
  );
}

const noop = () => () => {};
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export type Draft = { doc: BillDoc; billId: string | null };

const DRAFT_KEY = "splitin:draft:v2";
const SHARED_KEY = "splitin:shared";

export type LastShared = { id: string; title: string };

export function useLastShared(): LastShared | null {
  const raw = useStored(SHARED_KEY);
  return useMemo(() => {
    try {
      const value = raw ? (JSON.parse(raw) as LastShared) : null;
      return value && typeof value.id === "string" ? value : null;
    } catch {
      return null;
    }
  }, [raw]);
}

export function moveSharedDraft(draft: Draft) {
  if (!draft.billId) return;
  write(SHARED_KEY, JSON.stringify({ id: draft.billId, title: draft.doc.title }));
  write(DRAFT_KEY, null);
}

export function emptyDraft(): Draft {
  return {
    doc: { title: "", currency: "MYR", createdAt: new Date().toISOString(), people: [], items: [] },
    billId: null,
  };
}

function withPayers(item: Item & { paidBy?: string }): Item {
  if (Array.isArray(item.payers) || !item.paidBy) return item;
  const { paidBy, ...rest } = item;
  return { ...rest, payers: [{ id: paidBy, amountMinor: item.amountMinor }] };
}

function parseDraft(raw: string | null | undefined): Draft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Draft;
    if (!value?.doc || !Array.isArray(value.doc.people) || !Array.isArray(value.doc.items)) return null;
    return { ...value, doc: { ...value.doc, items: value.doc.items.map(withPayers) } };
  } catch {
    return null;
  }
}

export function useDraft(): Draft | null | undefined {
  const raw = useStored(DRAFT_KEY);
  return useMemo(() => (raw === undefined ? undefined : parseDraft(raw)), [raw]);
}

export const getDraft = () => parseDraft(read(DRAFT_KEY));

export function saveDraft(draft: Draft | null) {
  write(DRAFT_KEY, draft ? JSON.stringify(draft) : null);
}

export function updateDraft(fn: (draft: Draft) => Draft) {
  const current = parseDraft(read(DRAFT_KEY)) ?? emptyDraft();
  saveDraft(fn(current));
}

const ownerKey = (billId: string) => `splitin:owner:${billId}`;

export const useOwnerToken = (billId: string) => useStored(ownerKey(billId));
export const getOwnerToken = (billId: string) => read(ownerKey(billId));
export const setOwnerToken = (billId: string, token: string | null) => write(ownerKey(billId), token);

const meKey = (billId: string) => `splitin:me:${billId}`;

export const useMe = (billId: string) => useStored(meKey(billId));
export const getMe = (billId: string) => read(meKey(billId)) ?? undefined;
export const setMe = (billId: string, personId: string | null) => write(meKey(billId), personId);

const askedKey = (billId: string) => `splitin:asked:${billId}`;

export const getAsked = (billId: string) => read(askedKey(billId)) !== null;
export const setAsked = (billId: string) => write(askedKey(billId), "1");

const seenKey = (billId: string) => `splitin:seen:${billId}`;
export const getSeen = (billId: string) => read(seenKey(billId));
export const setSeen = (billId: string, at: string) => write(seenKey(billId), at);
