import { randomUUID } from 'node:crypto';
import type { Environment } from '../config/environment.schema';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import {
  EXAMPLE_EVENT_ID,
  exampleBatches,
  exampleEvent,
  type ExampleBatch,
  type ExampleSale,
} from './example-event';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_IN_MS);
}

function keptQuantity(sale: ExampleSale): number {
  return sale.cancelledDaysAgo === undefined ? sale.quantity : 0;
}

function toOrder(sale: ExampleSale, unitPriceInCents: number, now: Date) {
  const createdAt = addDays(now, -sale.daysAgo);
  const cancelledAt =
    sale.cancelledDaysAgo === undefined ? null : addDays(now, -sale.cancelledDaysAgo);

  return {
    idempotencyKey: randomUUID(),
    buyerName: sale.buyerName,
    buyerEmail: sale.buyerEmail,
    quantity: sale.quantity,
    unitPriceInCents,
    totalInCents: unitPriceInCents * sale.quantity,
    status: cancelledAt ? 'cancelled' : 'confirmed',
    cancelledAt,
    createdAt,
    tickets: { create: Array.from({ length: sale.quantity }, () => ({ createdAt })) },
  } satisfies Prisma.OrderCreateWithoutBatchInput;
}

function toBatch(batch: ExampleBatch, now: Date) {
  const sold = batch.sales.reduce((total, sale) => total + keptQuantity(sale), 0);

  return {
    eventId: EXAMPLE_EVENT_ID,
    name: batch.name,
    priceInCents: batch.priceInCents,
    quantity: batch.quantity,
    available: batch.quantity - sold,
    salesStartAt: addDays(now, batch.salesStartInDays),
    salesEndAt: addDays(now, batch.salesEndInDays),
    orders: { create: batch.sales.map((sale) => toOrder(sale, batch.priceInCents, now)) },
  };
}

function countTicketsPerBuyer(sales: ExampleSale[]) {
  const purchasedByEmail = new Map<string, number>();

  for (const sale of sales) {
    const purchased = purchasedByEmail.get(sale.buyerEmail) ?? 0;
    purchasedByEmail.set(sale.buyerEmail, purchased + keptQuantity(sale));
  }

  return Array.from(purchasedByEmail, ([buyerEmail, purchased]) => ({
    eventId: EXAMPLE_EVENT_ID,
    buyerEmail,
    purchased,
  }));
}

export async function seedDatabase(
  prisma: PrismaClient,
  nodeEnvironment: Environment['NODE_ENV'],
): Promise<boolean> {
  if (nodeEnvironment === 'production') {
    throw new Error('The seed does not run in production');
  }

  const now = new Date();

  return prisma.$transaction(async (transaction) => {
    const { count } = await transaction.event.createMany({
      data: {
        id: EXAMPLE_EVENT_ID,
        name: exampleEvent.name,
        venue: exampleEvent.venue,
        startsAt: addDays(now, exampleEvent.startsInDays),
      },
      skipDuplicates: true,
    });

    if (count === 0) {
      return false;
    }

    for (const batch of exampleBatches) {
      await transaction.batch.create({ data: toBatch(batch, now) });
    }

    await transaction.buyerTicketCount.createMany({
      data: countTicketsPerBuyer(exampleBatches.flatMap((batch) => batch.sales)),
    });

    return true;
  });
}
