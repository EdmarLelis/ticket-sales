import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApplication } from '../src/configure-application';

type ModuleCustomization = (builder: TestingModuleBuilder) => TestingModuleBuilder;

export async function createTestApplication(
  customizeModule: ModuleCustomization = (builder) => builder,
): Promise<INestApplication<App>> {
  const testingModule = await customizeModule(
    Test.createTestingModule({ imports: [AppModule] }),
  ).compile();
  const app = testingModule.createNestApplication<INestApplication<App>>({ logger: false });

  configureApplication(app);
  await app.init();

  return app;
}
