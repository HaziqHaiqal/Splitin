import "server-only";
import { db } from "@/lib/supabase/server";

const ID = /^[A-Za-z0-9]{1,40}$/;

export const PHOTO_BYTES = 4_000_000;
export const photos = () => db().storage.from("receipts");
export const photoPath = (billId: string, itemId: string) =>
  ID.test(billId) && ID.test(itemId) ? `${billId}/${itemId}` : null;

export async function billIsLive(billId: string): Promise<boolean> {
  if (!ID.test(billId)) return false;
  const { data, error } = await db().from("bills").select("expires_at").eq("id", billId).maybeSingle();
  if (error) throw error;
  return Boolean(data && Date.now() <= new Date(data.expires_at).getTime());
}

export async function removePhotos(billId: string, names: readonly string[]) {
  const paths = names.map((name) => photoPath(billId, name)).filter((path): path is string => path !== null);
  if (paths.length === 0) return;
  const { error } = await photos().remove(paths);
  if (error) console.error("[splitin] photo delete failed:", error);
}
