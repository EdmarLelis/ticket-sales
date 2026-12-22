import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { cancelOrderInputSchema, type CancelOrderInput, type OrderResponse } from './order.schema';
import { OrdersService } from './orders.service';

@Controller('orders/:orderId/cancellation')
export class OrderCancellationController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body({ schema: cancelOrderInputSchema }) input: CancelOrderInput,
  ): Promise<OrderResponse> {
    return this.ordersService.cancel(orderId, input.cancellationCode);
  }
}
