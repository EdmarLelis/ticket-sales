import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { Prisma, type Event } from '../generated/prisma/client';
import type { CreateEventInput, UpdateEventInput } from './event.schema';

const RECORD_NOT_FOUND = 'P2025';

@Injectable()
export class EventsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateEventInput): Promise<Event> {
    return this.prisma.event.create({ data: input });
  }

  findAllByStartDate(): Promise<Event[]> {
    return this.prisma.event.findMany({ orderBy: { startsAt: 'asc' } });
  }

  findById(id: string, client: Prisma.TransactionClient = this.prisma): Promise<Event | null> {
    return client.event.findUnique({ where: { id } });
  }

  async update(id: string, input: UpdateEventInput): Promise<Event | null> {
    try {
      return await this.prisma.event.update({ where: { id }, data: input });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === RECORD_NOT_FOUND
      ) {
        return null;
      }

      throw error;
    }
  }
}
