import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { SchemaValidationPipe } from './common/schema-validation.pipe';
import { validateEnvironment } from './config/validate-environment';
import { DatabaseModule } from './database/database.module';
import { BatchesModule } from './batches/batches.module';
import { EventsModule } from './events/events.module';
import { HealthModule } from './health/health.module';
import { OrdersModule } from './orders/orders.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnvironment,
    }),
    DatabaseModule,
    HealthModule,
    EventsModule,
    BatchesModule,
    OrdersModule,
  ],
  providers: [{ provide: APP_PIPE, useClass: SchemaValidationPipe }],
})
export class AppModule {}
