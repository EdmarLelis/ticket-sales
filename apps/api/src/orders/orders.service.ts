import { ConflictException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { BatchesService } from '../batches/batches.service';
import { isUniqueConstraintViolation } from '../database/prisma-errors';
import { PrismaService } from '../database/prisma.service';
import { MAX_TICKETS_PER_BUYER, type CreateOrderInput, type OrderResponse } from './order.schema';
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

function isSameRequest(order: OrderWithTickets, batchId: string, input: CreateOrderInput) {
  return (
    order.batchId === batchId &&
    order.buyerName === input.buyerName &&
    order.buyerEmail === input.buyerEmail &&
    order.quantity === input.quantity
  );
}

function lostRaceToSameKey(error: unknown): boolean {
  return isUniqueConstraintViolation(error) || error instanceof ConflictException;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly batchesService: BatchesService,
    private readonly ordersRepository: OrdersRepository,
  ) {}

  async purchase(
    batchId: string,
    idempotencyKey: string,
    input: CreateOrderInput,
  ): Promise<OrderResponse> {
    const previousOrder = await this.findPreviousOrder(batchId, idempotencyKey, input);

    if (previousOrder) {
      return previousOrder;
    }

    try {
      return toOrderResponse(await this.createOrder(batchId, idempotencyKey, input));
    } catch (error) {
      const concurrentOrder = lostRaceToSameKey(error)
        ? await this.findPreviousOrder(batchId, idempotencyKey, input)
        : null;

      if (concurrentOrder) {
        return concurrentOrder;
      }

      throw error;
    }
  }

  private async findPreviousOrder(
    batchId: string,
    idempotencyKey: string,
    input: CreateOrderInput,
  ): Promise<OrderResponse | null> {
    const order = await this.ordersRepository.findByIdempotencyKey(idempotencyKey);

    if (!order) {
      return null;
    }

    if (!isSameRequest(order, batchId, input)) {
      throw new UnprocessableEntityException(
        'Idempotency-Key was already used with a different request',
      );
    }

    return toOrderResponse(order);
  }

  private createOrder(
    batchId: string,
    idempotencyKey: string,
    input: CreateOrderInput,
  ): Promise<OrderWithTickets> {
    return this.prisma.$transaction(async (transaction) => {
      const { unitPriceInCents, eventId } = await this.batchesService.reserveTickets(
        transaction,
        batchId,
        input.quantity,
      );

      const withinBuyerLimit = await this.ordersRepository.addToBuyerCountWithinLimit(
        transaction,
        eventId,
        input.buyerEmail,
        input.quantity,
        MAX_TICKETS_PER_BUYER,
      );

      if (!withinBuyerLimit) {
        throw new ConflictException('Ticket limit per buyer reached for this event');
      }

      return this.ordersRepository.createWithTickets(transaction, {
        batchId,
        idempotencyKey,
        ...input,
        unitPriceInCents,
        totalInCents: unitPriceInCents * input.quantity,
      });
    });
  }
}
