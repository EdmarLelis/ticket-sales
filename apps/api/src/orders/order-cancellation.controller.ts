import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorResponse,
  ApiValidationErrorResponse,
} from '../common/api-documentation.decorator';
import {
  cancelOrderInputSchema,
  orderExample,
  orderSchema,
  type CancelOrderInput,
  type OrderResponse,
} from './order.schema';
import { OrdersService } from './orders.service';

@ApiTags('Orders')
@Controller('orders/:orderId/cancellation')
export class OrderCancellationController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel an order',
    description:
      'Gives the tickets back to the batch. Cancelling again returns the same cancelled order.',
  })
  @ApiOkResponse({
    standardSchema: orderSchema,
    example: { ...orderExample, status: 'cancelled', cancelledAt: '2027-01-16T12:00:00.000Z' },
  })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(403, 'Invalid cancellation code')
  @ApiErrorResponse(409, 'Event has already started')
  cancel(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body({ schema: cancelOrderInputSchema }) input: CancelOrderInput,
  ): Promise<OrderResponse> {
    return this.ordersService.cancel(orderId, input.cancellationCode);
  }
}
