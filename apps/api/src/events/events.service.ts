import { Injectable, NotFoundException } from '@nestjs/common';
import type { Event, Prisma } from '../generated/prisma/client';
import type { CreateEventInput, EventResponse, UpdateEventInput } from './event.schema';
import { EventsRepository } from './events.repository';

function toEventResponse(event: Event): EventResponse {
  return {
    id: event.id,
    name: event.name,
    venue: event.venue,
    startsAt: event.startsAt.toISOString(),
  };
}

@Injectable()
export class EventsService {
  constructor(private readonly eventsRepository: EventsRepository) {}

  async create(input: CreateEventInput): Promise<EventResponse> {
    return toEventResponse(await this.eventsRepository.create(input));
  }

  async list(): Promise<EventResponse[]> {
    const events = await this.eventsRepository.findAllByStartDate();
    return events.map(toEventResponse);
  }

  async getById(id: string, transaction?: Prisma.TransactionClient): Promise<EventResponse> {
    const event = await this.eventsRepository.findById(id, transaction);

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return toEventResponse(event);
  }

  async update(id: string, input: UpdateEventInput): Promise<EventResponse> {
    const event = await this.eventsRepository.update(id, input);

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return toEventResponse(event);
  }
}
