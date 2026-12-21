import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ValidationError } from '../common/validation-error.schema';
import { EventsService } from '../events/events.service';
import type { Batch, Prisma } from '../generated/prisma/client';
import {
  SALES_WINDOW_MESSAGE,
  type BatchResponse,
  type CreateBatchInput,
  type UpdateBatchInput,
} from './batch.schema';
import { BatchesRepository } from './batches.repository';

const DUPLICATE_NAME_MESSAGE = 'The event already has a batch with this name';

interface TicketReservation {
  unitPriceInCents: number;
  eventId: string;
}

interface SalesWindow {
  salesStartAt: Date;
  salesEndAt: Date;
}

function toBatchResponse(batch: Batch): BatchResponse {
  return {
    id: batch.id,
    eventId: batch.eventId,
    name: batch.name,
    priceInCents: batch.priceInCents,
    quantity: batch.quantity,
    available: batch.available,
    salesStartAt: batch.salesStartAt.toISOString(),
    salesEndAt: batch.salesEndAt.toISOString(),
  };
}

function salesEndAtError(message: string): BadRequestException {
  const validationError: ValidationError = {
    message: 'Validation failed',
    issues: [{ path: 'salesEndAt', message }],
  };

  return new BadRequestException(validationError);
}

@Injectable()
export class BatchesService {
  constructor(
    private readonly batchesRepository: BatchesRepository,
    private readonly eventsService: EventsService,
  ) {}

  async create(eventId: string, input: CreateBatchInput): Promise<BatchResponse> {
    await this.assertSalesEndBeforeEvent(eventId, input);

    const batch = await this.batchesRepository.createUnlessNameTaken(eventId, input);

    if (!batch) {
      throw new ConflictException(DUPLICATE_NAME_MESSAGE);
    }

    return toBatchResponse(batch);
  }

  async listByEvent(eventId: string): Promise<BatchResponse[]> {
    await this.eventsService.getById(eventId);

    const batches = await this.batchesRepository.findAllByEvent(eventId);
    return batches.map(toBatchResponse);
  }

  async update(id: string, input: UpdateBatchInput): Promise<BatchResponse> {
    const currentBatch = await this.batchesRepository.findById(id);

    if (!currentBatch) {
      throw new NotFoundException('Batch not found');
    }

    const salesWindow: SalesWindow = {
      salesStartAt: input.salesStartAt ?? currentBatch.salesStartAt,
      salesEndAt: input.salesEndAt ?? currentBatch.salesEndAt,
    };

    if (salesWindow.salesEndAt <= salesWindow.salesStartAt) {
      throw salesEndAtError(SALES_WINDOW_MESSAGE);
    }

    await this.assertSalesEndBeforeEvent(currentBatch.eventId, salesWindow);

    const batch = await this.batchesRepository.updateUnlessNameTaken(id, input);

    if (!batch) {
      throw new ConflictException(DUPLICATE_NAME_MESSAGE);
    }

    return toBatchResponse(batch);
  }

  async reserveTickets(
    transaction: Prisma.TransactionClient,
    batchId: string,
    quantity: number,
  ): Promise<TicketReservation> {
    const reservedBatch = await this.batchesRepository.decrementAvailableIfOnSale(
      transaction,
      batchId,
      quantity,
    );

    if (reservedBatch) {
      return { unitPriceInCents: reservedBatch.priceInCents, eventId: reservedBatch.eventId };
    }

    const batch = await this.batchesRepository.findById(batchId, transaction);

    if (!batch) {
      throw new NotFoundException('Batch not found');
    }

    const now = new Date();

    if (now < batch.salesStartAt || now >= batch.salesEndAt) {
      throw new ConflictException('Batch is not on sale');
    }

    throw new ConflictException('Not enough tickets available');
  }

  private async assertSalesEndBeforeEvent(eventId: string, salesWindow: SalesWindow) {
    const event = await this.eventsService.getById(eventId);

    if (salesWindow.salesEndAt > new Date(event.startsAt)) {
      throw salesEndAtError('Must not be after the event starts');
    }
  }
}
