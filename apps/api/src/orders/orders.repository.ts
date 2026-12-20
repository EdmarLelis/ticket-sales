import { Injectable } from '@nestjs/common';
import type { Order, Prisma, Ticket } from '../generated/prisma/client';

export type NewOrder = Omit<Order, 'id' | 'createdAt'>;
export type OrderWithTickets = Order & { tickets: Pick<Ticket, 'id'>[] };

@Injectable()
export class OrdersRepository {
  createWithTickets(
    transaction: Prisma.TransactionClient,
    order: NewOrder,
  ): Promise<OrderWithTickets> {
    return transaction.order.create({
      data: {
        ...order,
        tickets: { create: Array.from({ length: order.quantity }, () => ({})) },
      },
      include: { tickets: { select: { id: true }, orderBy: { id: 'asc' } } },
    });
  }
}
