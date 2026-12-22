import { Injectable } from '@nestjs/common';
import { isUniqueConstraintViolation } from '../database/prisma-errors';
import { PrismaService } from '../database/prisma.service';
import type { Batch, Prisma } from '../generated/prisma/client';
import type { CreateBatchInput, UpdateBatchInput } from './batch.schema';

export interface ReservedBatch {
  id: string;
  priceInCents: number;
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

  findById(id: string): Promise<Batch | null> {
    return this.prisma.batch.findUnique({ where: { id } });
  }

  async reserveFromFirstBatchOnSale(
    transaction: Prisma.TransactionClient,
    eventId: string,
    quantity: number,
  ): Promise<ReservedBatch | null> {
    const [firstBatchOnSale] = await transaction.$queryRaw<Pick<Batch, 'id'>[]>`
      SELECT id FROM batches
      WHERE event_id = ${eventId}::uuid
        AND available >= ${quantity}
        AND sales_start_at <= now()
        AND sales_end_at > now()
      ORDER BY sales_start_at, id
      LIMIT 1
      FOR UPDATE`;

    if (!firstBatchOnSale) {
      return null;
    }

    const [reservedBatch] = await transaction.$queryRaw<ReservedBatch[]>`
      UPDATE batches
      SET available = available - ${quantity}, updated_at = now()
      WHERE id = ${firstBatchOnSale.id}::uuid
      RETURNING id, price_in_cents AS "priceInCents"`;

    return reservedBatch ?? null;
  }

  async incrementAvailable(
    transaction: Prisma.TransactionClient,
    id: string,
    quantity: number,
  ): Promise<void> {
    await transaction.batch.update({
      where: { id },
      data: { available: { increment: quantity } },
    });
  }

  async hasBatchOnSale(transaction: Prisma.TransactionClient, eventId: string): Promise<boolean> {
    const now = new Date();
    const batchesOnSale = await transaction.batch.count({
      where: { eventId, salesStartAt: { lte: now }, salesEndAt: { gt: now } },
    });

    return batchesOnSale > 0;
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
