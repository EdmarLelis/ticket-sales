import { Module } from '@nestjs/common';
import { BatchesModule } from '../batches/batches.module';
import { CancellationCodeService } from './cancellation-code.service';
import { OrderCancellationController } from './order-cancellation.controller';
import { OrdersController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';

@Module({
  imports: [BatchesModule],
  controllers: [OrdersController, OrderCancellationController],
  providers: [OrdersService, OrdersRepository, CancellationCodeService],
})
export class OrdersModule {}
