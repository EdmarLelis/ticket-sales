import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ADMIN_KEY_HEADER } from '../src/common/admin-key.guard';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApplication } from './create-test-application';
import { testEnvironment } from './test-environment';

const ADMIN_KEY = testEnvironment.ADMIN_API_KEY;
const MISSING_EVENT_ID = '01936b2e-0000-7000-8000-000000000000';

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

const validEvent = {
  name: 'Rock in Recife',
  venue: 'Classic Hall',
  startsAt: daysFromNow(30),
};

describe('Events (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApplication();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await prisma.event.deleteMany();
  });

  function createEvent(body: object = validEvent) {
    return request(app.getHttpServer())
      .post('/api/events')
      .set(ADMIN_KEY_HEADER, ADMIN_KEY)
      .send(body);
  }

  describe('POST /api/events', () => {
    it('creates the event when the admin sends a valid one', async () => {
      const response = await createEvent().expect(201);

      expect(response.body).toEqual({ id: expect.any(String), ...validEvent });
      await expect(prisma.event.count()).resolves.toBe(1);
    });

    it.each([
      ['missing', undefined],
      ['wrong', 'wrong-admin-key-with-at-least-32-characters'],
    ])('answers 401 and creates nothing when the admin key is %s', async (_case, adminKey) => {
      const creation = request(app.getHttpServer()).post('/api/events').send(validEvent);

      await (adminKey ? creation.set(ADMIN_KEY_HEADER, adminKey) : creation).expect(401);
      await expect(prisma.event.count()).resolves.toBe(0);
    });

    it('answers 400 pointing to each invalid field', async () => {
      const response = await createEvent({
        name: '',
        venue: 'Classic Hall',
        startsAt: daysFromNow(-1),
      }).expect(400);

      expect(response.body.issues).toEqual([
        { path: 'name', message: expect.any(String) },
        { path: 'startsAt', message: 'Must be in the future' },
      ]);
      await expect(prisma.event.count()).resolves.toBe(0);
    });
  });

  describe('GET /api/events', () => {
    it('lists the events by start date without an admin key', async () => {
      await createEvent({ ...validEvent, name: 'Later show', startsAt: daysFromNow(60) });
      await createEvent({ ...validEvent, name: 'Sooner show', startsAt: daysFromNow(10) });

      const response = await request(app.getHttpServer()).get('/api/events').expect(200);

      expect(response.body.map((event: { name: string }) => event.name)).toEqual([
        'Sooner show',
        'Later show',
      ]);
    });
  });

  describe('GET /api/events/:id', () => {
    it('returns the event when it exists', async () => {
      const created = await createEvent();

      const response = await request(app.getHttpServer())
        .get(`/api/events/${created.body.id}`)
        .expect(200);

      expect(response.body).toEqual(created.body);
    });

    it('answers 404 when the event does not exist', async () => {
      await request(app.getHttpServer()).get(`/api/events/${MISSING_EVENT_ID}`).expect(404);
    });

    it('answers 400 when the id is not a UUID', async () => {
      await request(app.getHttpServer()).get('/api/events/not-a-uuid').expect(400);
    });
  });

  describe('PATCH /api/events/:id', () => {
    it('returns the updated event when the admin changes fields', async () => {
      const created = await createEvent();

      const response = await request(app.getHttpServer())
        .patch(`/api/events/${created.body.id}`)
        .set(ADMIN_KEY_HEADER, ADMIN_KEY)
        .send({ venue: 'Marco Zero' })
        .expect(200);

      expect(response.body).toEqual({ ...created.body, venue: 'Marco Zero' });
    });

    it('answers 401 and changes nothing without the admin key', async () => {
      const created = await createEvent();

      await request(app.getHttpServer())
        .patch(`/api/events/${created.body.id}`)
        .send({ venue: 'Marco Zero' })
        .expect(401);

      await expect(prisma.event.findUnique({ where: { id: created.body.id } })).resolves.toEqual(
        expect.objectContaining({ venue: validEvent.venue }),
      );
    });

    it('answers 404 when the event does not exist', async () => {
      await request(app.getHttpServer())
        .patch(`/api/events/${MISSING_EVENT_ID}`)
        .set(ADMIN_KEY_HEADER, ADMIN_KEY)
        .send({ venue: 'Marco Zero' })
        .expect(404);
    });
  });
});
