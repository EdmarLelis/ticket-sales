import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import type { Environment } from '../config/environment.schema';
import { PrismaService } from '../database/prisma.service';
import { seedDatabase } from './seed-database';

async function runSeed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  const config = app.get<ConfigService<Environment, true>>(ConfigService);

  try {
    const created = await seedDatabase(
      app.get(PrismaService),
      config.get('NODE_ENV', { infer: true }),
    );

    Logger.log(
      created ? 'Example event created' : 'Example event already exists, nothing changed',
      'Seed',
    );
  } finally {
    await app.close();
  }
}

void runSeed();
