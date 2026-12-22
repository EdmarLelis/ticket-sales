import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/database/prisma.service';
import { IDEMPOTENCY_KEY_HEADER } from '../src/orders/idempotency-key.decorator';
import { createTestApplication } from './create-test-application';
import { daysFromNow } from './dates';
import { resetDatabase } from './reset-database';

const MISSING_ID = '01936b2e-0000-7000-8000-000000000000';
const CONCURRENT_PURCHASES = 50;
const CONCURRENT_RETRIES = 10;
const CONCURRENT_BUYER_PURCHASES = 10;
const BUYER_LIMIT = 4;
const CONCURRENT_TURNOVER_PURCHASES = 8;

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

  async function createEventId(): Promise<string> {
    const event = await prisma.event.create({
      data: { name: 'Rock in Recife', venue: 'Classic Hall', startsAt: new Date(daysFromNow(30)) },
    });
    return event.id;
  }

  async function createBatch(overrides: object = {}, eventId?: string) {
    return prisma.batch.create({
      data: {
        eventId: eventId ?? (await createEventId()),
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

  function purchase(
    eventId: string,
    body: object = validOrder(),
    idempotencyKey: string = randomUUID(),
  ) {
    return request(app.getHttpServer())
      .post(`/api/events/${eventId}/orders`)
      .set(IDEMPOTENCY_KEY_HEADER, idempotencyKey)
      .send(body);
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

  describe('POST /api/events/:eventId/orders', () => {
    it('creates the order with its tickets and the server total, and takes them from the batch', async () => {
      const batch = await createBatch();

      const response = await purchase(
        batch.eventId,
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
        status: 'confirmed',
        cancellationCode: expect.any(String),
        createdAt: expect.any(String),
        cancelledAt: null,
      });
      await expect(availableTickets(batch.id)).resolves.toBe(98);
      await expect(prisma.ticket.count({ where: { orderId: response.body.id } })).resolves.toBe(2);
    });

    it('ignores the price and total sent by the client', async () => {
      const batch = await createBatch();

      const response = await purchase(
        batch.eventId,
        validOrder({ priceInCents: 1, unitPriceInCents: 1, totalInCents: 1 }),
      ).expect(201);

      expect(response.body).toMatchObject({ unitPriceInCents: 15000, totalInCents: 30000 });
    });

    it('sells the last ticket only once when 50 purchases arrive at the same time', async () => {
      const batch = await createBatch({ quantity: 1, available: 1 });

      const responses = await Promise.all(
        Array.from({ length: CONCURRENT_PURCHASES }, () =>
          purchase(batch.eventId, validOrder({ quantity: 1 })),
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
        await purchase(batch.eventId).expect(500);
      } finally {
        await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS fail_order_insert ON orders');
        await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS fail_order_insert');
      }

      await expectNothingSold(batch.id, 100);
    });

    it('answers 409 and changes nothing when the batch does not have enough tickets', async () => {
      const batch = await createBatch({ quantity: 1, available: 1 });

      const response = await purchase(batch.eventId, validOrder({ quantity: 2 })).expect(409);

      expect(response.body.message).toBe('Not enough tickets available');
      await expectNothingSold(batch.id, 1);
    });

    it('answers 409 when the batch sales have not started', async () => {
      const batch = await createBatch({ salesStartAt: new Date(daysFromNow(1)) });

      const response = await purchase(batch.eventId).expect(409);

      expect(response.body.message).toBe('No batch on sale for this event');
      await expectNothingSold(batch.id, 100);
    });

    it('answers 409 when the batch sales have ended', async () => {
      const batch = await createBatch({
        salesStartAt: new Date(daysFromNow(-10)),
        salesEndAt: new Date(daysFromNow(-1)),
      });

      const response = await purchase(batch.eventId).expect(409);

      expect(response.body.message).toBe('No batch on sale for this event');
      await expectNothingSold(batch.id, 100);
    });

    it.each([0, -1, 5])(
      'answers 400 pointing to quantity and changes nothing when it is %i',
      async (quantity) => {
        const batch = await createBatch();

        const response = await purchase(batch.eventId, validOrder({ quantity })).expect(400);

        expect(response.body.issues).toEqual([{ path: 'quantity', message: expect.any(String) }]);
        await expectNothingSold(batch.id, 100);
      },
    );

    it('answers 400 pointing to buyerEmail when the email is invalid', async () => {
      const batch = await createBatch();

      const response = await purchase(batch.eventId, validOrder({ buyerEmail: 'maria' })).expect(
        400,
      );

      expect(response.body.issues).toEqual([{ path: 'buyerEmail', message: expect.any(String) }]);
      await expectNothingSold(batch.id, 100);
    });

    it('answers 404 when the event does not exist', async () => {
      await purchase(MISSING_ID).expect(404);
    });
  });

  describe('POST /api/events/:eventId/orders with Idempotency-Key', () => {
    it('returns the same order and takes the tickets once when the key is sent twice', async () => {
      const batch = await createBatch();
      const idempotencyKey = randomUUID();

      const first = await purchase(batch.eventId, validOrder(), idempotencyKey).expect(201);
      const second = await purchase(batch.eventId, validOrder(), idempotencyKey).expect(201);

      expect(second.body).toEqual(first.body);
      await expect(availableTickets(batch.id)).resolves.toBe(98);
      await expect(prisma.order.count()).resolves.toBe(1);
      await expect(prisma.ticket.count()).resolves.toBe(2);
    });

    it.each([
      ['plenty of tickets', 100, 98],
      ['only the tickets of that order', 2, 0],
    ])(
      'creates one order when 10 requests with the same key arrive at the same time on a batch with %s',
      async (_case, available, availableAfter) => {
        const batch = await createBatch({ quantity: available, available });
        const idempotencyKey = randomUUID();

        const responses = await Promise.all(
          Array.from({ length: CONCURRENT_RETRIES }, () =>
            purchase(batch.eventId, validOrder(), idempotencyKey),
          ),
        );

        expect(responses.map((response) => response.status)).toEqual(
          Array(CONCURRENT_RETRIES).fill(201),
        );
        expect(new Set(responses.map((response) => response.body.id)).size).toBe(1);
        await expect(availableTickets(batch.id)).resolves.toBe(availableAfter);
        await expect(prisma.order.count()).resolves.toBe(1);
        await expect(prisma.ticket.count()).resolves.toBe(2);
      },
    );

    it('creates a new order for each different key', async () => {
      const batch = await createBatch();

      const first = await purchase(batch.eventId).expect(201);
      const second = await purchase(batch.eventId).expect(201);

      expect(second.body.id).not.toBe(first.body.id);
      await expect(availableTickets(batch.id)).resolves.toBe(96);
    });

    it('answers 422 and changes nothing when the key is reused with another quantity', async () => {
      const batch = await createBatch();
      const idempotencyKey = randomUUID();
      await purchase(batch.eventId, validOrder(), idempotencyKey).expect(201);

      const response = await purchase(
        batch.eventId,
        validOrder({ quantity: 3 }),
        idempotencyKey,
      ).expect(422);

      expect(response.body.message).toBe(
        'Idempotency-Key was already used with a different request',
      );
      await expect(availableTickets(batch.id)).resolves.toBe(98);
      await expect(prisma.order.count()).resolves.toBe(1);
    });

    it('answers 400 pointing to Idempotency-Key and changes nothing when the key is missing', async () => {
      const batch = await createBatch();

      const response = await request(app.getHttpServer())
        .post(`/api/events/${batch.eventId}/orders`)
        .send(validOrder())
        .expect(400);

      expect(response.body.issues).toEqual([
        { path: 'Idempotency-Key', message: expect.any(String) },
      ]);
      await expectNothingSold(batch.id, 100);
    });

    it('answers 400 when the key is not a UUID', async () => {
      const batch = await createBatch();

      await purchase(batch.eventId, validOrder(), 'not-a-uuid').expect(400);

      await expectNothingSold(batch.id, 100);
    });
  });

  describe('POST /api/events/:eventId/orders buyer limit per event', () => {
    function purchaseAs(eventId: string, buyerEmail: string, quantity: number) {
      return purchase(eventId, validOrder({ buyerEmail, quantity }));
    }

    async function purchasedBy(eventId: string, buyerEmail: string): Promise<number | undefined> {
      const count = await prisma.buyerTicketCount.findUnique({
        where: { eventId_buyerEmail: { eventId, buyerEmail } },
      });
      return count?.purchased;
    }

    it('confirms separate orders of the same email up to 4 tickets in the event', async () => {
      const batch = await createBatch();

      await purchaseAs(batch.eventId, 'maria@example.com', 2).expect(201);
      await purchaseAs(batch.eventId, 'maria@example.com', 1).expect(201);
      await purchaseAs(batch.eventId, 'maria@example.com', 1).expect(201);

      await expect(purchasedBy(batch.eventId, 'maria@example.com')).resolves.toBe(BUYER_LIMIT);
      await expect(availableTickets(batch.id)).resolves.toBe(96);
    });

    it('answers 409 and changes nothing when the email would pass 4 tickets in the event', async () => {
      const batch = await createBatch();
      await purchaseAs(batch.eventId, 'maria@example.com', 3).expect(201);

      const response = await purchaseAs(batch.eventId, 'maria@example.com', 2).expect(409);

      expect(response.body.message).toBe('Ticket limit per buyer reached for this event');
      await expect(availableTickets(batch.id)).resolves.toBe(97);
      await expect(prisma.order.count()).resolves.toBe(1);
      await expect(prisma.ticket.count()).resolves.toBe(3);
      await expect(purchasedBy(batch.eventId, 'maria@example.com')).resolves.toBe(3);
    });

    it('refuses a purchase in another batch of the same event once the email reached the limit', async () => {
      const firstBatch = await createBatch({ quantity: 4, available: 4 });
      const secondBatch = await createBatch({ name: 'Second batch' }, firstBatch.eventId);
      await purchaseAs(firstBatch.eventId, 'maria@example.com', 4).expect(201);

      await purchaseAs(secondBatch.eventId, 'maria@example.com', 1).expect(409);

      await expect(availableTickets(secondBatch.id)).resolves.toBe(100);
    });

    it('counts emails that differ only in letter case as the same buyer', async () => {
      const batch = await createBatch();
      await purchaseAs(batch.eventId, 'Maria@Example.com', 3).expect(201);

      await purchaseAs(batch.eventId, 'maria@example.com', 2).expect(409);

      await expect(purchasedBy(batch.eventId, 'maria@example.com')).resolves.toBe(3);
    });

    it('keeps a separate limit for the same email in another event', async () => {
      const firstEventBatch = await createBatch();
      const secondEventBatch = await createBatch();
      await purchaseAs(firstEventBatch.eventId, 'maria@example.com', 4).expect(201);

      await purchaseAs(secondEventBatch.eventId, 'maria@example.com', 4).expect(201);
    });

    it('keeps a separate limit for each email in the same event', async () => {
      const batch = await createBatch();
      await purchaseAs(batch.eventId, 'maria@example.com', 4).expect(201);

      await purchaseAs(batch.eventId, 'joao@example.com', 4).expect(201);

      await expect(availableTickets(batch.id)).resolves.toBe(92);
    });

    it('confirms only 4 tickets when 10 purchases of 1 from the same email arrive at the same time', async () => {
      const batch = await createBatch();

      const responses = await Promise.all(
        Array.from({ length: CONCURRENT_BUYER_PURCHASES }, () =>
          purchaseAs(batch.eventId, 'maria@example.com', 1),
        ),
      );

      const statuses = responses.map((response) => response.status);
      expect(statuses.filter((status) => status === 201)).toHaveLength(BUYER_LIMIT);
      expect(statuses.filter((status) => status === 409)).toHaveLength(
        CONCURRENT_BUYER_PURCHASES - BUYER_LIMIT,
      );
      await expect(availableTickets(batch.id)).resolves.toBe(100 - BUYER_LIMIT);
      await expect(prisma.ticket.count()).resolves.toBe(BUYER_LIMIT);
      await expect(purchasedBy(batch.eventId, 'maria@example.com')).resolves.toBe(BUYER_LIMIT);
    });
  });

  describe('POST /api/events/:eventId/orders batch turnover', () => {
    async function createTwoBatches(firstOverrides: object = {}, secondOverrides: object = {}) {
      const firstBatch = await createBatch({
        salesStartAt: new Date(daysFromNow(-2)),
        ...firstOverrides,
      });
      const secondBatch = await createBatch(
        { name: 'Second batch', priceInCents: 20000, ...secondOverrides },
        firstBatch.eventId,
      );
      return { eventId: firstBatch.eventId, firstBatch, secondBatch };
    }

    it('sells from the first batch while it has tickets, even with the second on sale', async () => {
      const { eventId, firstBatch, secondBatch } = await createTwoBatches();

      const response = await purchase(eventId).expect(201);

      expect(response.body).toMatchObject({ batchId: firstBatch.id, unitPriceInCents: 15000 });
      await expect(availableTickets(firstBatch.id)).resolves.toBe(98);
      await expect(availableTickets(secondBatch.id)).resolves.toBe(100);
    });

    it('sells from the second batch with its price once the first sells out', async () => {
      const { eventId, firstBatch, secondBatch } = await createTwoBatches({
        quantity: 2,
        available: 2,
      });
      await purchase(eventId, validOrder({ buyerEmail: 'maria@example.com' })).expect(201);

      const response = await purchase(
        eventId,
        validOrder({ buyerEmail: 'joao@example.com', quantity: 1 }),
      ).expect(201);

      expect(response.body).toMatchObject({ batchId: secondBatch.id, unitPriceInCents: 20000 });
      await expect(availableTickets(firstBatch.id)).resolves.toBe(0);
      await expect(availableTickets(secondBatch.id)).resolves.toBe(99);
    });

    it('sends an order bigger than the first batch leftover to the second batch', async () => {
      const { eventId, firstBatch, secondBatch } = await createTwoBatches({
        quantity: 1,
        available: 1,
      });

      const response = await purchase(eventId, validOrder({ quantity: 2 })).expect(201);

      expect(response.body.batchId).toBe(secondBatch.id);
      await expect(availableTickets(firstBatch.id)).resolves.toBe(1);
      await expect(availableTickets(secondBatch.id)).resolves.toBe(98);
    });

    it('skips the first batch when it is outside the sales window', async () => {
      const { eventId, firstBatch, secondBatch } = await createTwoBatches({
        salesStartAt: new Date(daysFromNow(-10)),
        salesEndAt: new Date(daysFromNow(-1)),
      });

      const response = await purchase(eventId).expect(201);

      expect(response.body.batchId).toBe(secondBatch.id);
      await expect(availableTickets(firstBatch.id)).resolves.toBe(100);
    });

    it('sells out the first batch before the second when 8 purchases arrive at the same time', async () => {
      const { eventId, firstBatch, secondBatch } = await createTwoBatches(
        { quantity: 5, available: 5 },
        { quantity: 5, available: 5 },
      );

      const responses = await Promise.all(
        Array.from({ length: CONCURRENT_TURNOVER_PURCHASES }, (_, index) =>
          purchase(eventId, validOrder({ buyerEmail: `buyer${index}@example.com`, quantity: 1 })),
        ),
      );

      expect(responses.map((response) => response.status)).toEqual(
        Array(CONCURRENT_TURNOVER_PURCHASES).fill(201),
      );
      await expect(availableTickets(firstBatch.id)).resolves.toBe(0);
      await expect(availableTickets(secondBatch.id)).resolves.toBe(2);
    });

    it('answers 409 and changes nothing when no batch on sale has the quantity', async () => {
      const { eventId, firstBatch, secondBatch } = await createTwoBatches(
        { quantity: 1, available: 1 },
        { quantity: 1, available: 1 },
      );

      const response = await purchase(eventId, validOrder({ quantity: 2 })).expect(409);

      expect(response.body.message).toBe('Not enough tickets available');
      await expectNothingSold(firstBatch.id, 1);
      await expect(availableTickets(secondBatch.id)).resolves.toBe(1);
    });

    it('answers 409 when no batch of the event is on sale', async () => {
      const { eventId } = await createTwoBatches(
        { salesStartAt: new Date(daysFromNow(1)) },
        { salesStartAt: new Date(daysFromNow(2)) },
      );

      const response = await purchase(eventId).expect(409);

      expect(response.body.message).toBe('No batch on sale for this event');
    });
  });
});
