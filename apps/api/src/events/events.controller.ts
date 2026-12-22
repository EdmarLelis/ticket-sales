import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { AdminOnly } from '../common/admin-only.decorator';
import {
  ApiErrorResponse,
  ApiInvalidIdResponse,
  ApiValidationErrorResponse,
} from '../common/api-documentation.decorator';
import {
  createEventInputSchema,
  eventSchema,
  updateEventInputSchema,
  type CreateEventInput,
  type EventResponse,
  type UpdateEventInput,
} from './event.schema';
import { EventsService } from './events.service';

@ApiTags('Events')
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @AdminOnly()
  @ApiOperation({ summary: 'Create an event' })
  @ApiCreatedResponse({ standardSchema: eventSchema })
  @ApiValidationErrorResponse()
  create(
    @Body({ schema: createEventInputSchema }) input: CreateEventInput,
  ): Promise<EventResponse> {
    return this.eventsService.create(input);
  }

  @Get()
  @ApiOperation({ summary: 'List the events' })
  @ApiOkResponse({ standardSchema: z.array(eventSchema) })
  list(): Promise<EventResponse[]> {
    return this.eventsService.list();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an event' })
  @ApiOkResponse({ standardSchema: eventSchema })
  @ApiInvalidIdResponse()
  @ApiErrorResponse(404, 'Event not found')
  getById(@Param('id', ParseUUIDPipe) id: string): Promise<EventResponse> {
    return this.eventsService.getById(id);
  }

  @Patch(':id')
  @AdminOnly()
  @ApiOperation({ summary: 'Update an event' })
  @ApiOkResponse({ standardSchema: eventSchema })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(404, 'Event not found')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateEventInputSchema }) input: UpdateEventInput,
  ): Promise<EventResponse> {
    return this.eventsService.update(id, input);
  }
}
