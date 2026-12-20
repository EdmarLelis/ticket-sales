import { z } from 'zod';

const nameSchema = z.string().trim().min(2).max(60);
const priceInCentsSchema = z.int().min(0).max(10_000_000);
const quantitySchema = z.int().min(1).max(100_000);
const salesDateSchema = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const salesEndAtSchema = salesDateSchema.refine(
  (date) => date > new Date(),
  'Must be in the future',
);

const SALES_WINDOW_FIELDS: PropertyKey[] = ['salesStartAt', 'salesEndAt'];

export const SALES_WINDOW_MESSAGE = 'Must be after salesStartAt';

export const createBatchInputSchema = z
  .object({
    name: nameSchema,
    priceInCents: priceInCentsSchema,
    quantity: quantitySchema,
    salesStartAt: salesDateSchema,
    salesEndAt: salesEndAtSchema,
  })
  .refine((input) => input.salesEndAt > input.salesStartAt, {
    message: SALES_WINDOW_MESSAGE,
    path: ['salesEndAt'],
    when: (payload) =>
      payload.issues.every((issue) => !SALES_WINDOW_FIELDS.includes(issue.path?.[0] ?? '')),
  });

export const updateBatchInputSchema = z
  .object({
    name: nameSchema.exactOptional(),
    priceInCents: priceInCentsSchema.exactOptional(),
    salesStartAt: salesDateSchema.exactOptional(),
    salesEndAt: salesEndAtSchema.exactOptional(),
  })
  .refine((input) => Object.keys(input).length > 0, 'Send at least one field to update');

export const batchSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  name: z.string(),
  priceInCents: z.int(),
  quantity: z.int(),
  available: z.int(),
  salesStartAt: z.iso.datetime(),
  salesEndAt: z.iso.datetime(),
});

export type CreateBatchInput = z.infer<typeof createBatchInputSchema>;
export type UpdateBatchInput = z.infer<typeof updateBatchInputSchema>;
export type BatchResponse = z.infer<typeof batchSchema>;
