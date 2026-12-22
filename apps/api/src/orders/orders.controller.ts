import { Body, Controller, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorResponse,
  ApiValidationErrorResponse,
} from '../common/api-documentation.decorator';
import { IDEMPOTENCY_KEY_HEADER, IdempotencyKey } from './idempotency-key.decorator';
import {
  createOrderInputSchema,
  orderSchema,
  type CreateOrderInput,
  type OrderResponse,
} from './order.schema';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@Controller('events/:eventId/orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({
    summary: 'Purchase tickets from the first batch on sale',
    description:
      'The server picks the batch and the price. Repeating the request with the same Idempotency-Key returns the same order.',
  })
  @ApiHeader({
    name: IDEMPOTENCY_KEY_HEADER,
    required: true,
    description: 'A new UUID for each purchase, reused only when retrying it',
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({ standardSchema: orderSchema })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(404, 'Event not found')
  @ApiErrorResponse(
    409,
    'No batch on sale for this event',
    'Not enough tickets available',
    'Ticket limit per buyer reached for this event',
  )
  @ApiErrorResponse(422, 'Idempotency-Key was already used with a different request')
  purchase(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body({ schema: createOrderInputSchema }) input: CreateOrderInput,
  ): Promise<OrderResponse> {
    return this.ordersService.purchase(eventId, idempotencyKey, input);
  }
}
