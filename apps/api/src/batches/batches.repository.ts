import { Injectable } from '@nestjs/common';
import { isUniqueConstraintViolation } from '../database/prisma-errors';
import { PrismaService } from '../database/prisma.service';
import type { Batch, Prisma } from '../generated/prisma/client';
import type { CreateBatchInput, UpdateBatchInput } from './batch.schema';

export interface ReservedBatch {
  priceInCents: number;
  eventId: string;
}

@Injectable()
export class BatchesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createUnlessNameTaken(eventId: string, input: CreateBatchInput): Promise<Batch | null> {
    try {
      return await this.prisma.batch.create({
        data: { ...input, eventId, available: input.quantity },
      });
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        return null;
      }

      throw error;
    }
  }

  findAllByEvent(eventId: string): Promise<Batch[]> {
    return this.prisma.batch.findMany({
      where: { eventId },
      orderBy: { salesStartAt: 'asc' },
    });
  }

  findById(id: string, client: Prisma.TransactionClient = this.prisma): Promise<Batch | null> {
    return client.batch.findUnique({ where: { id } });
  }

  async decrementAvailableIfOnSale(
    transaction: Prisma.TransactionClient,
    id: string,
    quantity: number,
  ): Promise<ReservedBatch | null> {
    const reservedBatches = await transaction.$queryRaw<ReservedBatch[]>`
      UPDATE batches
      SET available = available - ${quantity}, updated_at = now()
      WHERE id = ${id}::uuid
        AND available >= ${quantity}
        AND sales_start_at <= now()
        AND sales_end_at > now()
      RETURNING price_in_cents AS "priceInCents", event_id AS "eventId"`;

    return reservedBatches[0] ?? null;
  }

  async updateUnlessNameTaken(id: string, input: UpdateBatchInput): Promise<Batch | null> {
    try {
      return await this.prisma.batch.update({ where: { id }, data: input });
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        return null;
      }

      throw error;
    }
  }
}
