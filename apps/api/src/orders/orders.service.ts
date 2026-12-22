import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { BatchesService } from '../batches/batches.service';
import { isUniqueConstraintViolation } from '../database/prisma-errors';
import { PrismaService } from '../database/prisma.service';
import { CancellationCodeService } from './cancellation-code.service';
import { MAX_TICKETS_PER_BUYER, type CreateOrderInput, type OrderResponse } from './order.schema';
import { OrdersRepository, type OrderWithTickets } from './orders.repository';

function isSameRequest(order: OrderWithTickets, eventId: string, input: CreateOrderInput) {
  return (
    order.batch.eventId === eventId &&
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
    private readonly cancellationCodeService: CancellationCodeService,
  ) {}

  async purchase(
    eventId: string,
    idempotencyKey: string,
    input: CreateOrderInput,
  ): Promise<OrderResponse> {
    const previousOrder = await this.findPreviousOrder(eventId, idempotencyKey, input);

    if (previousOrder) {
      return previousOrder;
    }

    try {
      return this.toOrderResponse(await this.createOrder(eventId, idempotencyKey, input));
    } catch (error) {
      const concurrentOrder = lostRaceToSameKey(error)
        ? await this.findPreviousOrder(eventId, idempotencyKey, input)
        : null;

      if (concurrentOrder) {
        return concurrentOrder;
      }

      throw error;
    }
  }

  async cancel(orderId: string, cancellationCode: string): Promise<OrderResponse> {
    if (!this.cancellationCodeService.matches(orderId, cancellationCode)) {
      throw new ForbiddenException('Invalid cancellation code');
    }

    return this.prisma.$transaction(async (transaction) => {
      const cancelledOrder = await this.ordersRepository.cancelIfConfirmedBeforeEvent(
        transaction,
        orderId,
      );

      if (cancelledOrder) {
        const { batchId, eventId, buyerEmail, quantity } = cancelledOrder;

        await this.batchesService.returnTickets(transaction, batchId, quantity);
        await this.ordersRepository.subtractFromBuyerCount(
          transaction,
          eventId,
          buyerEmail,
          quantity,
        );
      }

      const order = await this.ordersRepository.findById(transaction, orderId);

      if (!order) {
        throw new NotFoundException('Order not found');
      }

      if (order.status !== 'cancelled') {
        throw new ConflictException('Event has already started');
      }

      return this.toOrderResponse(order);
    });
  }

  private toOrderResponse(order: OrderWithTickets): OrderResponse {
    return {
      id: order.id,
      batchId: order.batchId,
      buyerName: order.buyerName,
      buyerEmail: order.buyerEmail,
      quantity: order.quantity,
      unitPriceInCents: order.unitPriceInCents,
      totalInCents: order.totalInCents,
      tickets: order.tickets.map((ticket) => ({ id: ticket.id })),
      status: order.status,
      cancellationCode: this.cancellationCodeService.generate(order.id),
      createdAt: order.createdAt.toISOString(),
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
    };
  }

  private async findPreviousOrder(
    eventId: string,
    idempotencyKey: string,
    input: CreateOrderInput,
  ): Promise<OrderResponse | null> {
    const order = await this.ordersRepository.findByIdempotencyKey(idempotencyKey);

    if (!order) {
      return null;
    }

    if (!isSameRequest(order, eventId, input)) {
      throw new UnprocessableEntityException(
        'Idempotency-Key was already used with a different request',
      );
    }

    return this.toOrderResponse(order);
  }

  private createOrder(
    eventId: string,
    idempotencyKey: string,
    input: CreateOrderInput,
  ): Promise<OrderWithTickets> {
    return this.prisma.$transaction(async (transaction) => {
      const { batchId, unitPriceInCents } = await this.batchesService.reserveTickets(
        transaction,
        eventId,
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
