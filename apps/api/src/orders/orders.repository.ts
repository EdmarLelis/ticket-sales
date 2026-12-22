import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { Batch, Order, Prisma, Ticket } from '../generated/prisma/client';

export type NewOrder = Omit<Order, 'id' | 'status' | 'createdAt' | 'cancelledAt'>;
export type OrderWithTickets = Order & {
  tickets: Pick<Ticket, 'id'>[];
  batch: Pick<Batch, 'eventId'>;
};

export interface CancelledOrder {
  batchId: string;
  eventId: string;
  buyerEmail: string;
  quantity: number;
}

const includeTicketsAndEvent = {
  tickets: { select: { id: true }, orderBy: { id: 'asc' } },
  batch: { select: { eventId: true } },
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
      include: includeTicketsAndEvent,
    });
  }

  async addToBuyerCountWithinLimit(
    transaction: Prisma.TransactionClient,
    eventId: string,
    buyerEmail: string,
    quantity: number,
    limit: number,
  ): Promise<boolean> {
    const updatedCounts = await transaction.$queryRaw<{ purchased: number }[]>`
      INSERT INTO buyer_ticket_counts (event_id, buyer_email, purchased)
      VALUES (${eventId}::uuid, ${buyerEmail}, ${quantity})
      ON CONFLICT (event_id, buyer_email)
      DO UPDATE SET purchased = buyer_ticket_counts.purchased + EXCLUDED.purchased
      WHERE buyer_ticket_counts.purchased + EXCLUDED.purchased <= ${limit}
      RETURNING purchased`;

    return updatedCounts.length > 0;
  }

  async subtractFromBuyerCount(
    transaction: Prisma.TransactionClient,
    eventId: string,
    buyerEmail: string,
    quantity: number,
  ): Promise<void> {
    await transaction.buyerTicketCount.update({
      where: { eventId_buyerEmail: { eventId, buyerEmail } },
      data: { purchased: { decrement: quantity } },
    });
  }

  async cancelIfConfirmedBeforeEvent(
    transaction: Prisma.TransactionClient,
    id: string,
  ): Promise<CancelledOrder | null> {
    const [cancelledOrder] = await transaction.$queryRaw<CancelledOrder[]>`
      UPDATE orders
      SET status = 'cancelled', cancelled_at = now()
      FROM batches
      JOIN events ON events.id = batches.event_id
      WHERE orders.id = ${id}::uuid
        AND batches.id = orders.batch_id
        AND orders.status = 'confirmed'
        AND events.starts_at > now()
      RETURNING
        orders.batch_id AS "batchId",
        batches.event_id AS "eventId",
        orders.buyer_email AS "buyerEmail",
        orders.quantity`;

    return cancelledOrder ?? null;
  }

  findById(transaction: Prisma.TransactionClient, id: string): Promise<OrderWithTickets | null> {
    return transaction.order.findUnique({ where: { id }, include: includeTicketsAndEvent });
  }

  findByIdempotencyKey(idempotencyKey: string): Promise<OrderWithTickets | null> {
    return this.prisma.order.findUnique({
      where: { idempotencyKey },
      include: includeTicketsAndEvent,
    });
  }
}
