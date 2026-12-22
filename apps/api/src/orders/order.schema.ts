import { z } from 'zod';

export const MAX_TICKETS_PER_BUYER = 4;

export const createOrderInputSchema = z
  .object({
    buyerName: z.string().trim().min(2).max(120),
    buyerEmail: z.email().max(254).toLowerCase(),
    quantity: z.int().min(1).max(MAX_TICKETS_PER_BUYER),
  })
  .meta({ example: { buyerName: 'Maria Silva', buyerEmail: 'maria@example.com', quantity: 2 } });

export const cancelOrderInputSchema = z
  .object({
    cancellationCode: z.string().min(1).max(100),
  })
  .meta({ example: { cancellationCode: 'cancellationCode from the purchase response' } });

export const orderExample = {
  id: '019b2f3d-1b07-7e93-9c4d-8a3b7f25e601',
  batchId: '019b2f3c-9a42-7c15-b3e8-5d2f60c1a784',
  buyerName: 'Maria Silva',
  buyerEmail: 'maria@example.com',
  quantity: 2,
  unitPriceInCents: 15000,
  totalInCents: 30000,
  tickets: [
    { id: '019b2f3d-1b08-7201-a6d5-4e9c0b8f7132' },
    { id: '019b2f3d-1b08-7202-8b3a-90f1d2c6e547' },
  ],
  status: 'confirmed',
  cancellationCode: 'code used to cancel this order',
  createdAt: '2027-01-15T12:00:00.000Z',
  cancelledAt: null,
};

export const orderSchema = z
  .object({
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
  })
  .meta({ example: orderExample });

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderInputSchema>;
export type OrderResponse = z.infer<typeof orderSchema>;
