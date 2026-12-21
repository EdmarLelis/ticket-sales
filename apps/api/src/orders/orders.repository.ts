import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { Order, Prisma, Ticket } from '../generated/prisma/client';

export type NewOrder = Omit<Order, 'id' | 'createdAt'>;
export type OrderWithTickets = Order & { tickets: Pick<Ticket, 'id'>[] };

const includeTicketIds = {
  tickets: { select: { id: true }, orderBy: { id: 'asc' } },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersRepository {
  constructor(private readonly prisma: PrismaService) {}

  createWithTickets(
    transaction: Prisma.TransactionClient,
    order: NewOrder,
  ): Promise<OrderWithTickets> {
    return transaction.order.create({
      data: {
        ...order,
        tickets: { create: Array.from({ length: order.quantity }, () => ({})) },
      },
      include: includeTicketIds,
    });
  }

  findByIdempotencyKey(idempotencyKey: string): Promise<OrderWithTickets | null> {
    return this.prisma.order.findUnique({
      where: { idempotencyKey },
      include: includeTicketIds,
    });
  }
}
