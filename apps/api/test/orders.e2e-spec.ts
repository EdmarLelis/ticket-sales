import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApplication } from './create-test-application';
import { daysFromNow } from './dates';
import { resetDatabase } from './reset-database';

const MISSING_ID = '01936b2e-0000-7000-8000-000000000000';
const CONCURRENT_PURCHASES = 50;

function validOrder(overrides: object = {}) {
  return {
    buyerName: 'Maria Silva',
    buyerEmail: 'maria@example.com',
    quantity: 2,
    ...overrides,
  };
}

describe('Orders (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApplication();
    await app.listen(0);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  async function createBatch(overrides: object = {}) {
    const event = await prisma.event.create({
      data: { name: 'Rock in Recife', venue: 'Classic Hall', startsAt: new Date(daysFromNow(30)) },
    });

    return prisma.batch.create({
      data: {
        eventId: event.id,
        name: 'First batch',
        priceInCents: 15000,
        quantity: 100,
        available: 100,
        salesStartAt: new Date(daysFromNow(-1)),
        salesEndAt: new Date(daysFromNow(20)),
        ...overrides,
      },
    });
  }

  function purchase(batchId: string, body: object = validOrder()) {
    return request(app.getHttpServer()).post(`/api/batches/${batchId}/orders`).send(body);
  }

  async function availableTickets(batchId: string): Promise<number | undefined> {
    const batch = await prisma.batch.findUnique({ where: { id: batchId } });
    return batch?.available;
  }

  async function expectNothingSold(batchId: string, available: number) {
    await expect(availableTickets(batchId)).resolves.toBe(available);
    await expect(prisma.order.count()).resolves.toBe(0);
    await expect(prisma.ticket.count()).resolves.toBe(0);
  }

  describe('POST /api/batches/:batchId/orders', () => {
    it('creates the order with its tickets and the server total, and takes them from the batch', async () => {
      const batch = await createBatch();

      const response = await purchase(
        batch.id,
        validOrder({ buyerEmail: 'Maria@Example.com' }),
      ).expect(201);

      expect(response.body).toEqual({
        id: expect.any(String),
        batchId: batch.id,
        buyerName: 'Maria Silva',
        buyerEmail: 'maria@example.com',
        quantity: 2,
        unitPriceInCents: 15000,
        totalInCents: 30000,
        tickets: [{ id: expect.any(String) }, { id: expect.any(String) }],
        createdAt: expect.any(String),
      });
      await expect(availableTickets(batch.id)).resolves.toBe(98);
      await expect(prisma.ticket.count({ where: { orderId: response.body.id } })).resolves.toBe(2);
    });

    it('ignores the price and total sent by the client', async () => {
      const batch = await createBatch();

      const response = await purchase(
        batch.id,
        validOrder({ priceInCents: 1, unitPriceInCents: 1, totalInCents: 1 }),
      ).expect(201);

      expect(response.body).toMatchObject({ unitPriceInCents: 15000, totalInCents: 30000 });
    });

    it('sells the last ticket only once when 50 purchases arrive at the same time', async () => {
      const batch = await createBatch({ quantity: 1, available: 1 });

      const responses = await Promise.all(
        Array.from({ length: CONCURRENT_PURCHASES }, () =>
          purchase(batch.id, validOrder({ quantity: 1 })),
        ),
      );

      const statuses = responses.map((response) => response.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(1);
      expect(statuses.filter((status) => status === 409)).toHaveLength(CONCURRENT_PURCHASES - 1);
      await expect(availableTickets(batch.id)).resolves.toBe(0);
      await expect(prisma.order.count()).resolves.toBe(1);
      await expect(prisma.ticket.count()).resolves.toBe(1);
    });

    it('gives the tickets back to the batch when saving the order fails', async () => {
      const batch = await createBatch();
      await prisma.$executeRawUnsafe(
        `CREATE FUNCTION fail_order_insert() RETURNS trigger AS $$
         BEGIN RAISE EXCEPTION 'order insert failed'; END
         $$ LANGUAGE plpgsql`,
      );
      await prisma.$executeRawUnsafe(
        'CREATE TRIGGER fail_order_insert BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION fail_order_insert()',
      );

      try {
        await purchase(batch.id).expect(500);
      } finally {
        await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS fail_order_insert ON orders');
        await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS fail_order_insert');
      }

      await expectNothingSold(batch.id, 100);
    });

    it('answers 409 and changes nothing when the batch does not have enough tickets', async () => {
      const batch = await createBatch({ quantity: 1, available: 1 });

      const response = await purchase(batch.id, validOrder({ quantity: 2 })).expect(409);

      expect(response.body.message).toBe('Not enough tickets available');
      await expectNothingSold(batch.id, 1);
    });

    it('answers 409 when the batch sales have not started', async () => {
      const batch = await createBatch({ salesStartAt: new Date(daysFromNow(1)) });

      const response = await purchase(batch.id).expect(409);

      expect(response.body.message).toBe('Batch is not on sale');
      await expectNothingSold(batch.id, 100);
    });

    it('answers 409 when the batch sales have ended', async () => {
      const batch = await createBatch({
        salesStartAt: new Date(daysFromNow(-10)),
        salesEndAt: new Date(daysFromNow(-1)),
      });

      const response = await purchase(batch.id).expect(409);

      expect(response.body.message).toBe('Batch is not on sale');
      await expectNothingSold(batch.id, 100);
    });

    it.each([0, -1, 5])(
      'answers 400 pointing to quantity and changes nothing when it is %i',
      async (quantity) => {
        const batch = await createBatch();

        const response = await purchase(batch.id, validOrder({ quantity })).expect(400);

        expect(response.body.issues).toEqual([{ path: 'quantity', message: expect.any(String) }]);
        await expectNothingSold(batch.id, 100);
      },
    );

    it('answers 400 pointing to buyerEmail when the email is invalid', async () => {
      const batch = await createBatch();

      const response = await purchase(batch.id, validOrder({ buyerEmail: 'maria' })).expect(400);

      expect(response.body.issues).toEqual([{ path: 'buyerEmail', message: expect.any(String) }]);
      await expectNothingSold(batch.id, 100);
    });

    it('answers 404 when the batch does not exist', async () => {
      await purchase(MISSING_ID).expect(404);
    });
  });
});
