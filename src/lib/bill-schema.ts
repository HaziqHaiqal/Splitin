import { z } from "zod";
import { isPaymentQr } from "./pay-qr";

const id = z.string().min(1).max(40);
const minor = z.int().min(0).max(100_000_000_00);

export const MAX_ITEMS = 200;
export const MAX_PEOPLE = 50;

const when = z.iso.datetime();
const rate = z.int().min(1).max(10_000).optional();

export const chargesSchema = z.object({ subtotalMinor: minor.min(1), serviceBp: rate, taxBp: rate });

const lineSchema = z.object({
  name: z.string().trim().min(1).max(60),
  amountMinor: minor.min(1),
  offMinor: minor.optional(),
  printedMinor: minor.optional(),
  who: z.array(id).max(50),
});

export const itemSchema = z
  .object({
  id,
  name: z.string().trim().min(1).max(60),
  amountMinor: minor.min(1),
  payers: z.array(z.object({ id, amountMinor: minor.min(1) })).min(1).max(10),
  participants: z.array(id).min(1).max(50),
  overrides: z.record(id, minor),
  charges: chargesSchema.optional(),
  lines: z.array(lineSchema).min(1).max(60).optional(),
  addedAt: when.optional(),
  editedAt: when.optional(),
  joins: z.record(id, z.object({ at: when })).optional(),
})
  .refine(
    (i) =>
      !i.lines ||
      (i.lines.reduce((sum, line) => sum + line.amountMinor, 0) === (i.charges?.subtotalMinor ?? i.amountMinor) &&
        i.lines.every((line) => line.who.every((p) => i.participants.includes(p)))),
    { message: "lines don't add up" },
  )
  .refine(
    (i) =>
      i.payers.reduce((sum, p) => sum + p.amountMinor, 0) === i.amountMinor &&
      new Set(i.payers.map((p) => p.id)).size === i.payers.length,
    { message: "payers don't add up" },
  );

export const personNameSchema = z.string().trim().min(1).max(30);
export const bankSchema = z.string().trim().max(40).nullable();
export const payQrSchema = z.string().trim().refine(isPaymentQr).nullable();

export const billDocSchema = z
  .object({
    title: z.string().trim().min(1).max(60),
    currency: z.literal("MYR"),
    createdAt: z.iso.datetime(),
    people: z
      .array(
        z.object({
          id,
          name: personNameSchema,
          color: z.int().min(0).max(99),
          bank: bankSchema.optional(),
          accountNo: bankSchema.optional(),
          payQr: payQrSchema.optional(),
          addedAt: when.optional(),
          detailsAt: when.optional(),
        }),
      )
      .min(1)
      .max(MAX_PEOPLE),
    items: z.array(itemSchema).max(MAX_ITEMS),
    ownerId: id.nullable().optional(),
    locked: z.boolean().optional(),
    ownEdits: z.boolean().optional(),
  })
  .refine(
    (doc) => {
      const ids = new Set(doc.people.map((p) => p.id));
      if (doc.ownerId && !ids.has(doc.ownerId)) return false;
      return doc.items.every((i) => i.payers.every((p) => ids.has(p.id)) && i.participants.every((p) => ids.has(p)));
    },
    { message: "unknown person" },
  );
