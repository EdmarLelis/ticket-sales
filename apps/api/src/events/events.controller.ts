import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminKeyGuard } from '../common/admin-key.guard';
import {
  createEventInputSchema,
  updateEventInputSchema,
  type CreateEventInput,
  type EventResponse,
  type UpdateEventInput,
} from './event.schema';
import { EventsService } from './events.service';

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @UseGuards(AdminKeyGuard)
  create(
    @Body({ schema: createEventInputSchema }) input: CreateEventInput,
  ): Promise<EventResponse> {
    return this.eventsService.create(input);
  }

  @Get()
  list(): Promise<EventResponse[]> {
    return this.eventsService.list();
  }

  @Get(':id')
  getById(@Param('id', ParseUUIDPipe) id: string): Promise<EventResponse> {
    return this.eventsService.getById(id);
  }

  @Patch(':id')
  @UseGuards(AdminKeyGuard)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateEventInputSchema }) input: UpdateEventInput,
  ): Promise<EventResponse> {
    return this.eventsService.update(id, input);
  }
}
