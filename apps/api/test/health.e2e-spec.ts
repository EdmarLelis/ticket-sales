import type { INestApplication } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import request from 'supertest';
import type { App } from 'supertest/types';
import { PrismaService } from '../src/database/prisma.service';
import { PrismaClient } from '../src/generated/prisma/client';
import { createTestApplication } from './create-test-application';

const UNREACHABLE_DATABASE_URL = 'postgresql://nobody:nobody@127.0.0.1:1/nowhere';

describe('Health (e2e)', () => {
  describe('when the database is reachable', () => {
    let app: INestApplication<App>;

    beforeAll(async () => {
      app = await createTestApplication();
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /api/health reports the API and the database as up', async () => {
      const response = await request(app.getHttpServer()).get('/api/health').expect(200);

      expect(response.body).toEqual({
        status: 'ok',
        database: 'up',
        uptimeInSeconds: expect.any(Number),
        timestamp: expect.any(String),
      });
    });
  });

  describe('when the database is unreachable', () => {
    let app: INestApplication<App>;
    const unreachableDatabase = new PrismaClient({
      adapter: new PrismaPg({ connectionString: UNREACHABLE_DATABASE_URL }),
    });

    beforeAll(async () => {
      app = await createTestApplication((builder) =>
        builder.overrideProvider(PrismaService).useValue(unreachableDatabase),
      );
    });

    afterAll(async () => {
      await app.close();
      await unreachableDatabase.$disconnect();
    });

    it('GET /api/health answers 503 and reports the database as down', async () => {
      const response = await request(app.getHttpServer()).get('/api/health').expect(503);

      expect(response.body).toEqual({
        status: 'error',
        database: 'down',
        uptimeInSeconds: expect.any(Number),
        timestamp: expect.any(String),
      });
    });
  });
});
