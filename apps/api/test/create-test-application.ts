import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-application';

export async function createTestApplication(): Promise<INestApplication<App>> {
  const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = testingModule.createNestApplication<INestApplication<App>>({ logger: false });

  configureApplication(app);
  await app.init();

  return app;
}
