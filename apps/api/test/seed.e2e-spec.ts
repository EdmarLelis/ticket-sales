import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/database/prisma.service';
import { IDEMPOTENCY_KEY_HEADER } from '../src/orders/idempotency-key.decorator';
import { MAX_TICKETS_PER_BUYER, type OrderResponse } from '../src/orders/order.schema';
import { EXAMPLE_EVENT_ID } from '../src/seed/example-event';
import { seedDatabase } from '../src/seed/seed-database';
import { createTestApplication } from './create-test-application';
import { resetDatabase } from './reset-database';

describe('Database seed (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApplication();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  function findBatches() {
    return prisma.batch.findMany({
      orderBy: { salesStartAt: 'asc' },
      include: { orders: { include: { tickets: true } } },
    });
  }

  async function readEverything() {
    return {
      events: await prisma.event.findMany(),
      batches: await findBatches(),
      buyerCounts: await prisma.buyerTicketCount.findMany({ orderBy: { buyerEmail: 'asc' } }),
    };
  }

  it('creates an event with a sold out batch, one on sale and one not open yet', async () => {
    await expect(seedDatabase(prisma, 'development')).resolves.toBe(true);

    const now = new Date();
    const event = await prisma.event.findUniqueOrThrow({ where: { id: EXAMPLE_EVENT_ID } });
    const batches = await findBatches();
    const [soldOut, onSale, notOpenYet] = batches;

    expect(event.startsAt > now).toBe(true);
    expect(batches.map((batch) => batch.name)).toEqual([
      'Early bird',
      'Second batch',
      'Last batch',
    ]);
    expect(batches.every((batch) => batch.salesEndAt <= event.startsAt)).toBe(true);
    expect(soldOut).toMatchObject({ quantity: 20, available: 0 });
    expect(onSale).toMatchObject({ quantity: 100, available: 74 });
    expect(onSale && onSale.salesStartAt < now && onSale.salesEndAt > now).toBe(true);
    expect(notOpenYet).toMatchObject({ quantity: 200, available: 200 });
    expect(notOpenYet && notOpenYet.salesStartAt > now).toBe(true);
  });

  it('keeps the available tickets equal to the quantity minus the confirmed orders', async () => {
    await seedDatabase(prisma, 'development');

    const batches = await findBatches();
    const orders = batches.flatMap((batch) => batch.orders);

    for (const batch of batches) {
      const sold = batch.orders
        .filter((order) => order.status === 'confirmed')
        .reduce((total, order) => total + order.quantity, 0);

      expect(batch.available).toBe(batch.quantity - sold);
      expect(batch.orders.every((order) => order.createdAt >= batch.salesStartAt)).toBe(true);
    }

    expect(orders.every((order) => order.tickets.length === order.quantity)).toBe(true);
    expect(orders.filter((order) => order.status === 'cancelled')).toHaveLength(1);
  });

  it('keeps every buyer within the limit and the counts equal to the confirmed orders', async () => {
    await seedDatabase(prisma, 'development');

    const orders = await prisma.order.findMany();
    const buyerCounts = await prisma.buyerTicketCount.findMany();

    expect(new Set(orders.map((order) => order.buyerEmail)).size).toBe(buyerCounts.length);

    for (const { buyerEmail, purchased } of buyerCounts) {
      const confirmed = orders
        .filter((order) => order.buyerEmail === buyerEmail && order.status === 'confirmed')
        .reduce((total, order) => total + order.quantity, 0);

      expect(purchased).toBe(confirmed);
      expect(purchased).toBeLessThanOrEqual(MAX_TICKETS_PER_BUYER);
    }
  });

  it('changes nothing when it runs again', async () => {
    await seedDatabase(prisma, 'development');
    const dataAfterFirstRun = await readEverything();

    await expect(seedDatabase(prisma, 'development')).resolves.toBe(false);

    expect(await readEverything()).toEqual(dataAfterFirstRun);
  });

  it('creates a single event when it runs twice at the same time', async () => {
    const results = await Promise.all([
      seedDatabase(prisma, 'development'),
      seedDatabase(prisma, 'development'),
    ]);

    expect(results.sort()).toEqual([false, true]);
    expect(await prisma.event.count()).toBe(1);
    expect(await prisma.batch.count()).toBe(3);
  });

  it('sells from the second batch after the seed', async () => {
    await seedDatabase(prisma, 'development');
    const [, secondBatch] = await findBatches();

    const response = await request(app.getHttpServer())
      .post(`/api/events/${EXAMPLE_EVENT_ID}/orders`)
      .set(IDEMPOTENCY_KEY_HEADER, randomUUID())
      .send({ buyerName: 'Maria Silva', buyerEmail: 'maria@example.com', quantity: 2 })
      .expect(201);

    expect(response.body as OrderResponse).toMatchObject({
      batchId: secondBatch?.id,
      unitPriceInCents: 12000,
    });
  });

  it('refuses to run in production and saves nothing', async () => {
    await expect(seedDatabase(prisma, 'production')).rejects.toThrow(
      'The seed does not run in production',
    );

    expect(await prisma.event.count()).toBe(0);
  });
});
