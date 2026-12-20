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

  findById(id: string): Promise<Batch | null> {
    return this.prisma.batch.findUnique({ where: { id } });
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
