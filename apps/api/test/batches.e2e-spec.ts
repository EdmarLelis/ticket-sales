import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ADMIN_KEY_HEADER } from '../src/common/admin-key.guard';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApplication } from './create-test-application';
import { daysFromNow } from './dates';
import { resetDatabase } from './reset-database';
import { testEnvironment } from './test-environment';

const ADMIN_KEY = testEnvironment.ADMIN_API_KEY;
const MISSING_ID = '01936b2e-0000-7000-8000-000000000000';

function validBatch(overrides: object = {}) {
  return {
    name: 'First batch',
    priceInCents: 15000,
    quantity: 100,
    salesStartAt: daysFromNow(-1),
    salesEndAt: daysFromNow(20),
    ...overrides,
  };
}

describe('Batches (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let eventId: string;

  beforeAll(async () => {
    app = await createTestApplication();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    eventId = await createEvent();
  });

  async function createEvent(): Promise<string> {
    const event = await prisma.event.create({
      data: { name: 'Rock in Recife', venue: 'Classic Hall', startsAt: new Date(daysFromNow(30)) },
    });
    return event.id;
  }

  function createBatch(body: object = validBatch(), targetEventId = eventId) {
    return request(app.getHttpServer())
      .post(`/api/events/${targetEventId}/batches`)
      .set(ADMIN_KEY_HEADER, ADMIN_KEY)
      .send(body);
  }

  async function createBatchId(): Promise<string> {
    const response = await createBatch().expect(201);
    return response.body.id;
  }

  function updateBatch(id: string, body: object) {
    return request(app.getHttpServer())
      .patch(`/api/batches/${id}`)
      .set(ADMIN_KEY_HEADER, ADMIN_KEY)
      .send(body);
  }

  describe('POST /api/events/:eventId/batches', () => {
    it('creates the batch with every ticket available when the admin sends a valid one', async () => {
      const batch = validBatch();

      const response = await createBatch(batch).expect(201);

      expect(response.body).toEqual({
        id: expect.any(String),
        eventId,
        ...batch,
        available: 100,
      });
    });

    it('ignores the available count sent by the client', async () => {
      const response = await createBatch(validBatch({ available: 999 })).expect(201);

      expect(response.body.available).toBe(100);
      await expect(
        prisma.batch.findUnique({ where: { id: response.body.id } }),
      ).resolves.toMatchObject({ available: 100 });
    });

    it('answers 401 and creates nothing without the admin key', async () => {
      await request(app.getHttpServer())
        .post(`/api/events/${eventId}/batches`)
        .send(validBatch())
        .expect(401);

      await expect(prisma.batch.count()).resolves.toBe(0);
    });

    it('answers 400 pointing to each invalid field', async () => {
      const response = await createBatch(
        validBatch({
          priceInCents: -1,
          quantity: 0,
          salesStartAt: daysFromNow(10),
          salesEndAt: daysFromNow(5),
        }),
      ).expect(400);

      expect(response.body.issues).toEqual([
        { path: 'priceInCents', message: expect.any(String) },
        { path: 'quantity', message: expect.any(String) },
        { path: 'salesEndAt', message: 'Must be after salesStartAt' },
      ]);
      await expect(prisma.batch.count()).resolves.toBe(0);
    });

    it('answers 400 when sales end after the event starts', async () => {
      const response = await createBatch(validBatch({ salesEndAt: daysFromNow(31) })).expect(400);

      expect(response.body.issues).toEqual([
        { path: 'salesEndAt', message: 'Must not be after the event starts' },
      ]);
      await expect(prisma.batch.count()).resolves.toBe(0);
    });

    it('answers 404 when the event does not exist', async () => {
      await createBatch(validBatch(), MISSING_ID).expect(404);
    });

    it('answers 409 when the event already has a batch with that name', async () => {
      await createBatch().expect(201);

      await createBatch().expect(409);
      await expect(prisma.batch.count()).resolves.toBe(1);
    });
  });

  describe('GET /api/events/:eventId/batches', () => {
    it('lists only the event batches by sales start without an admin key', async () => {
      await createBatch(validBatch({ name: 'Second batch', salesStartAt: daysFromNow(5) }));
      await createBatch(validBatch({ name: 'First batch', salesStartAt: daysFromNow(-1) }));
      await createBatch(validBatch({ name: 'Other event batch' }), await createEvent());

      const response = await request(app.getHttpServer())
        .get(`/api/events/${eventId}/batches`)
        .expect(200);

      expect(response.body.map((batch: { name: string }) => batch.name)).toEqual([
        'First batch',
        'Second batch',
      ]);
    });

    it('answers 404 when the event does not exist', async () => {
      await request(app.getHttpServer()).get(`/api/events/${MISSING_ID}/batches`).expect(404);
    });
  });

  describe('PATCH /api/batches/:id', () => {
    it('returns the updated batch when the admin changes price and sales window', async () => {
      const id = await createBatchId();
      const changes = {
        priceInCents: 18000,
        salesStartAt: daysFromNow(1),
        salesEndAt: daysFromNow(25),
      };

      const response = await updateBatch(id, changes).expect(200);

      expect(response.body).toMatchObject(changes);
    });

    it('keeps quantity and available when the client sends them', async () => {
      const id = await createBatchId();

      const response = await updateBatch(id, {
        name: 'Renamed batch',
        quantity: 5,
        available: 999,
      }).expect(200);

      expect(response.body).toMatchObject({ name: 'Renamed batch', quantity: 100, available: 100 });
    });

    it('answers 401 and changes nothing without the admin key', async () => {
      const id = await createBatchId();

      await request(app.getHttpServer())
        .patch(`/api/batches/${id}`)
        .send({ priceInCents: 1 })
        .expect(401);

      await expect(prisma.batch.findUnique({ where: { id } })).resolves.toMatchObject({
        priceInCents: 15000,
      });
    });

    it('answers 400 when the new window ends before it starts', async () => {
      const id = await createBatchId();

      const response = await updateBatch(id, { salesStartAt: daysFromNow(25) }).expect(400);

      expect(response.body.issues).toEqual([
        { path: 'salesEndAt', message: 'Must be after salesStartAt' },
      ]);
    });

    it('answers 404 when the batch does not exist', async () => {
      await updateBatch(MISSING_ID, { priceInCents: 1 }).expect(404);
    });
  });
});
