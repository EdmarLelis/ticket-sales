import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { IdempotencyKey } from './idempotency-key.decorator';
import { createOrderInputSchema, type CreateOrderInput, type OrderResponse } from './order.schema';
import { OrdersService } from './orders.service';

@Controller('events/:eventId/orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  purchase(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body({ schema: createOrderInputSchema }) input: CreateOrderInput,
  ): Promise<OrderResponse> {
    return this.ordersService.purchase(eventId, idempotencyKey, input);
  }
}
