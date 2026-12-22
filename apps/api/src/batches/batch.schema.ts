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
  })
  .meta({
    example: {
      name: 'First batch',
      priceInCents: 15000,
      quantity: 100,
      salesStartAt: '2026-12-01T00:00:00-03:00',
      salesEndAt: '2027-12-01T23:59:00-03:00',
    },
  });

export const updateBatchInputSchema = z
  .object({
    name: nameSchema.exactOptional(),
    priceInCents: priceInCentsSchema.exactOptional(),
    salesStartAt: salesDateSchema.exactOptional(),
    salesEndAt: salesEndAtSchema.exactOptional(),
  })
  .refine((input) => Object.keys(input).length > 0, 'Send at least one field to update')
  .meta({ example: { priceInCents: 18000 } });

export const batchSchema = z
  .object({
    id: z.uuid(),
    eventId: z.uuid(),
    name: z.string(),
    priceInCents: z.int(),
    quantity: z.int(),
    available: z.int(),
    salesStartAt: z.iso.datetime(),
    salesEndAt: z.iso.datetime(),
  })
  .meta({
    example: {
      id: '019b2f3c-9a42-7c15-b3e8-5d2f60c1a784',
      eventId: '019b2f3c-7d1e-7a40-8f52-1c6e9a7b3d10',
      name: 'First batch',
      priceInCents: 15000,
      quantity: 100,
      available: 98,
      salesStartAt: '2026-12-01T03:00:00.000Z',
      salesEndAt: '2027-12-02T02:59:00.000Z',
    },
  });

export type CreateBatchInput = z.infer<typeof createBatchInputSchema>;
export type UpdateBatchInput = z.infer<typeof updateBatchInputSchema>;
export type BatchResponse = z.infer<typeof batchSchema>;
