import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { Prisma, type Batch } from '../generated/prisma/client';
import type { CreateBatchInput, UpdateBatchInput } from './batch.schema';

const UNIQUE_CONSTRAINT_VIOLATION = 'P2002';

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_CONSTRAINT_VIOLATION
  );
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
  ): Promise<number | null> {
    const reservedBatches = await transaction.$queryRaw<{ price_in_cents: number }[]>`
      UPDATE batches
      SET available = available - ${quantity}, updated_at = now()
      WHERE id = ${id}::uuid
        AND available >= ${quantity}
        AND sales_start_at <= now()
        AND sales_end_at > now()
      RETURNING price_in_cents`;

    return reservedBatches[0]?.price_in_cents ?? null;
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
