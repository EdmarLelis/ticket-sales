import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/database/prisma.service';
import { IDEMPOTENCY_KEY_HEADER } from '../src/orders/idempotency-key.decorator';
import type { OrderResponse } from '../src/orders/order.schema';
import { createTestApplication } from './create-test-application';
import { daysFromNow } from './dates';
import { resetDatabase } from './reset-database';

const MISSING_ID = '01936b2e-0000-7000-8000-000000000000';
const CONCURRENT_CANCELLATIONS = 10;

describe('Order cancellation (e2e)', () => {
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

  async function createBatch(available = 100) {
    const event = await prisma.event.create({
      data: { name: 'Rock in Recife', venue: 'Classic Hall', startsAt: new Date(daysFromNow(30)) },
    });

    return prisma.batch.create({
      data: {
        eventId: event.id,
        name: 'First batch',
        priceInCents: 15000,
        quantity: available,
        available,
        salesStartAt: new Date(daysFromNow(-1)),
        salesEndAt: new Date(daysFromNow(20)),
      },
    });
  }

  function requestPurchase(
    eventId: string,
    buyerEmail: string,
    quantity: number,
    idempotencyKey: string = randomUUID(),
  ) {
    return request(app.getHttpServer())
      .post(`/api/events/${eventId}/orders`)
      .set(IDEMPOTENCY_KEY_HEADER, idempotencyKey)
      .send({ buyerName: 'Maria Silva', buyerEmail, quantity });
  }

  async function purchase(
    eventId: string,
    quantity = 2,
    buyerEmail = 'maria@example.com',
  ): Promise<OrderResponse> {
    const response = await requestPurchase(eventId, buyerEmail, quantity).expect(201);
    return response.body as OrderResponse;
  }

  function cancel(orderId: string, body: object) {
    return request(app.getHttpServer()).post(`/api/orders/${orderId}/cancellation`).send(body);
  }

  async function availableTickets(batchId: string): Promise<number> {
    const batch = await prisma.batch.findUniqueOrThrow({ where: { id: batchId } });
    return batch.available;
  }

  async function expectStillConfirmed(order: OrderResponse, available: number) {
    const savedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { batch: true },
    });
    const buyerCount = await prisma.buyerTicketCount.findFirstOrThrow({
      where: { eventId: savedOrder.batch.eventId, buyerEmail: order.buyerEmail },
    });

    expect(savedOrder).toMatchObject({ status: 'confirmed', cancelledAt: null });
    expect(savedOrder.batch.available).toBe(available);
    expect(buyerCount.purchased).toBe(order.quantity);
  }

  it('cancels the order and gives the tickets back to the batch when the code is right', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId);

    const response = await cancel(order.id, { cancellationCode: order.cancellationCode }).expect(
      200,
    );

    expect(response.body).toEqual({
      ...order,
      status: 'cancelled',
      cancelledAt: expect.any(String),
    });
    await expect(availableTickets(batch.id)).resolves.toBe(100);
  });

  it('lets the buyer purchase up to the limit again after cancelling', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId, 4);
    await requestPurchase(batch.eventId, order.buyerEmail, 1).expect(409);

    await cancel(order.id, { cancellationCode: order.cancellationCode }).expect(200);

    await requestPurchase(batch.eventId, order.buyerEmail, 4).expect(201);
    await requestPurchase(batch.eventId, order.buyerEmail, 1).expect(409);
  });

  it('answers 403 and changes nothing when the code belongs to another order', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId, 2, 'maria@example.com');
    const otherOrder = await purchase(batch.eventId, 1, 'joao@example.com');

    await cancel(order.id, { cancellationCode: otherOrder.cancellationCode }).expect(403);

    await expectStillConfirmed(order, 97);
    await expectStillConfirmed(otherOrder, 97);
  });

  it('answers a missing order exactly like a wrong code', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId);

    const wrongCode = await cancel(order.id, { cancellationCode: 'wrong' }).expect(403);
    const missingOrder = await cancel(MISSING_ID, { cancellationCode: 'wrong' }).expect(403);

    expect(missingOrder.body).toEqual(wrongCode.body);
  });

  it('answers 400 when the code is not sent', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId);

    const response = await cancel(order.id, {}).expect(400);

    expect(response.body.issues[0].path).toBe('cancellationCode');
    await expectStillConfirmed(order, 98);
  });

  it('answers 200 without giving the tickets back again when already cancelled', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId);
    const cancellation = { cancellationCode: order.cancellationCode };

    const first = await cancel(order.id, cancellation).expect(200);
    const second = await cancel(order.id, cancellation).expect(200);

    expect(second.body).toEqual(first.body);
    await expect(availableTickets(batch.id)).resolves.toBe(100);
  });

  it('gives the tickets back once when 10 cancellations arrive at the same time', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId, 1);
    await purchase(batch.eventId, 3);

    const responses = await Promise.all(
      Array.from({ length: CONCURRENT_CANCELLATIONS }, () =>
        cancel(order.id, { cancellationCode: order.cancellationCode }),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual(
      Array(CONCURRENT_CANCELLATIONS).fill(200),
    );
    await expect(availableTickets(batch.id)).resolves.toBe(97);
    await expect(prisma.buyerTicketCount.findFirstOrThrow()).resolves.toMatchObject({
      purchased: 3,
    });
  });

  it('answers 409 and changes nothing when the event has already started', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId);
    await prisma.event.update({
      where: { id: batch.eventId },
      data: { startsAt: new Date(daysFromNow(-1)) },
    });

    const response = await cancel(order.id, { cancellationCode: order.cancellationCode }).expect(
      409,
    );

    expect(response.body.message).toBe('Event has already started');
    await expectStillConfirmed(order, 98);
  });

  it('keeps the order confirmed when giving the tickets back fails', async () => {
    const batch = await createBatch();
    const order = await purchase(batch.eventId);
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION fail_batch_update() RETURNS trigger AS $$
       BEGIN RAISE EXCEPTION 'batch update failed'; END
       $$ LANGUAGE plpgsql`,
    );
    await prisma.$executeRawUnsafe(
      'CREATE TRIGGER fail_batch_update BEFORE UPDATE ON batches FOR EACH ROW EXECUTE FUNCTION fail_batch_update()',
    );

    try {
      await cancel(order.id, { cancellationCode: order.cancellationCode }).expect(500);
    } finally {
      await prisma.$executeRawUnsafe('DROP TRIGGER IF EXISTS fail_batch_update ON batches');
      await prisma.$executeRawUnsafe('DROP FUNCTION IF EXISTS fail_batch_update');
    }

    await expectStillConfirmed(order, 98);
  });

  it('returns the same cancellation code when the purchase is repeated with the same key', async () => {
    const batch = await createBatch();
    const idempotencyKey = randomUUID();

    const first = await requestPurchase(batch.eventId, 'maria@example.com', 2, idempotencyKey);
    const second = await requestPurchase(batch.eventId, 'maria@example.com', 2, idempotencyKey);

    expect(first.body.cancellationCode).toEqual(expect.any(String));
    expect(second.body.cancellationCode).toBe(first.body.cancellationCode);
    await cancel(first.body.id, { cancellationCode: second.body.cancellationCode }).expect(200);
  });

  it('lets someone else purchase the ticket given back to a sold out batch', async () => {
    const batch = await createBatch(1);
    const order = await purchase(batch.eventId, 1);
    await requestPurchase(batch.eventId, 'joao@example.com', 1).expect(409);

    await cancel(order.id, { cancellationCode: order.cancellationCode }).expect(200);

    await requestPurchase(batch.eventId, 'joao@example.com', 1).expect(201);
    await expect(availableTickets(batch.id)).resolves.toBe(0);
  });
});
