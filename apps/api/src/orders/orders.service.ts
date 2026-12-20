import { Injectable } from '@nestjs/common';
import { BatchesService } from '../batches/batches.service';
import { PrismaService } from '../database/prisma.service';
import type { CreateOrderInput, OrderResponse } from './order.schema';
import { OrdersRepository, type OrderWithTickets } from './orders.repository';

function toOrderResponse(order: OrderWithTickets): OrderResponse {
  return {
    id: order.id,
    batchId: order.batchId,
    buyerName: order.buyerName,
    buyerEmail: order.buyerEmail,
    quantity: order.quantity,
    unitPriceInCents: order.unitPriceInCents,
    totalInCents: order.totalInCents,
    tickets: order.tickets.map((ticket) => ({ id: ticket.id })),
    createdAt: order.createdAt.toISOString(),
  };
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly batchesService: BatchesService,
    private readonly ordersRepository: OrdersRepository,
  ) {}

  async purchase(batchId: string, input: CreateOrderInput): Promise<OrderResponse> {
    const order = await this.prisma.$transaction(async (transaction) => {
      const { unitPriceInCents } = await this.batchesService.reserveTickets(
        transaction,
        batchId,
        input.quantity,
      );

      return this.ordersRepository.createWithTickets(transaction, {
        batchId,
        ...input,
        unitPriceInCents,
        totalInCents: unitPriceInCents * input.quantity,
      });
    });

    return toOrderResponse(order);
  }
}
