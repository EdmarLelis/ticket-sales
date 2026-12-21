import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { IdempotencyKey } from './idempotency-key.decorator';
import { createOrderInputSchema, type CreateOrderInput, type OrderResponse } from './order.schema';
import { OrdersService } from './orders.service';

@Controller('batches/:batchId/orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  purchase(
    @Param('batchId', ParseUUIDPipe) batchId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body({ schema: createOrderInputSchema }) input: CreateOrderInput,
  ): Promise<OrderResponse> {
    return this.ordersService.purchase(batchId, idempotencyKey, input);
  }
}
