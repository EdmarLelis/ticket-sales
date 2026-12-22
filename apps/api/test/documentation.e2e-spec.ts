import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import type { Express } from 'express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createTestApplication } from './create-test-application';

const DOCUMENTATION_ROUTE = '/api/docs';

interface RouterLayer {
  route?: { path: string; stack: { method: string }[] };
}

interface DocumentedOperation {
  security?: Record<string, string[]>[];
}

describe('Documentation (e2e)', () => {
  let app: INestApplication<App>;
  let document: OpenAPIObject;

  beforeAll(async () => {
    app = await createTestApplication();
    const response = await request(app.getHttpServer())
      .get(`${DOCUMENTATION_ROUTE}-json`)
      .expect(200);
    document = response.body as OpenAPIObject;
  });

  afterAll(async () => {
    await app.close();
  });

  function registeredRoutes(): string[] {
    const { router } = app.getHttpAdapter().getInstance() as Express;
    const layers = router.stack as RouterLayer[];

    return layers
      .flatMap(({ route }) =>
        (route?.stack ?? []).map(({ method }) => `${method} ${String(route?.path)}`),
      )
      .filter((route) => !route.includes(DOCUMENTATION_ROUTE))
      .map((route) => route.replace(/:(\w+)/g, '{$1}'));
  }

  function documentedOperations(): [string, DocumentedOperation][] {
    return Object.entries(document.paths).flatMap(([path, operations]) =>
      Object.entries(operations as Record<string, DocumentedOperation>).map(
        ([method, operation]): [string, DocumentedOperation] => [`${method} ${path}`, operation],
      ),
    );
  }

  it('opens the documentation page without any key', async () => {
    const response = await request(app.getHttpServer()).get(DOCUMENTATION_ROUTE).expect(200);

    expect(response.text).toContain('Ticket Sales API');
  });

  it('documents every route of the API', () => {
    const documentedRoutes = documentedOperations().map(([route]) => route);

    expect(documentedRoutes.length).toBeGreaterThan(0);
    expect(documentedRoutes.sort()).toEqual(registeredRoutes().sort());
  });

  it('requires the admin key only on the admin routes', () => {
    const adminRoutes = documentedOperations()
      .filter(([, operation]) => operation.security)
      .map(([route]) => route);

    expect(adminRoutes.sort()).toEqual([
      'patch /api/batches/{id}',
      'patch /api/events/{id}',
      'post /api/events',
      'post /api/events/{eventId}/batches',
    ]);
  });

  it('shows the quantity limits and the required Idempotency-Key of a purchase', () => {
    expect(document.paths['/api/events/{eventId}/orders']?.post).toMatchObject({
      parameters: expect.arrayContaining([
        expect.objectContaining({ name: 'Idempotency-Key', in: 'header', required: true }),
      ]),
      requestBody: {
        content: {
          'application/json': {
            schema: { properties: { quantity: { type: 'integer', minimum: 1, maximum: 4 } } },
          },
        },
      },
    });
  });
});
