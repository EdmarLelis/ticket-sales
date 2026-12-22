import { z } from 'zod';

export const MAX_TICKETS_PER_BUYER = 4;

export const createOrderInputSchema = z.object({
  buyerName: z.string().trim().min(2).max(120),
  buyerEmail: z.email().max(254).toLowerCase(),
  quantity: z.int().min(1).max(MAX_TICKETS_PER_BUYER),
});

export const cancelOrderInputSchema = z.object({
  cancellationCode: z.string().min(1).max(100),
});

export const orderSchema = z.object({
  id: z.uuid(),
  batchId: z.uuid(),
  buyerName: z.string(),
  buyerEmail: z.email(),
  quantity: z.int(),
  unitPriceInCents: z.int(),
  totalInCents: z.int(),
  tickets: z.array(z.object({ id: z.uuid() })),
  status: z.enum(['confirmed', 'cancelled']),
  cancellationCode: z.string(),
  createdAt: z.iso.datetime(),
  cancelledAt: z.iso.datetime().nullable(),
});

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderInputSchema>;
export type OrderResponse = z.infer<typeof orderSchema>;
