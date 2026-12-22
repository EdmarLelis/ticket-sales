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
  batchSchema,
  createBatchInputSchema,
  updateBatchInputSchema,
  type BatchResponse,
  type CreateBatchInput,
  type UpdateBatchInput,
} from './batch.schema';
import { BatchesService, DUPLICATE_NAME_MESSAGE } from './batches.service';

@ApiTags('Batches')
@Controller()
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Post('events/:eventId/batches')
  @AdminOnly()
  @ApiOperation({ summary: 'Create a ticket batch for an event' })
  @ApiCreatedResponse({ standardSchema: batchSchema })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(404, 'Event not found')
  @ApiErrorResponse(409, DUPLICATE_NAME_MESSAGE)
  create(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body({ schema: createBatchInputSchema }) input: CreateBatchInput,
  ): Promise<BatchResponse> {
    return this.batchesService.create(eventId, input);
  }

  @Get('events/:eventId/batches')
  @ApiOperation({ summary: 'List the batches of an event' })
  @ApiOkResponse({ standardSchema: z.array(batchSchema) })
  @ApiInvalidIdResponse()
  @ApiErrorResponse(404, 'Event not found')
  listByEvent(@Param('eventId', ParseUUIDPipe) eventId: string): Promise<BatchResponse[]> {
    return this.batchesService.listByEvent(eventId);
  }

  @Patch('batches/:id')
  @AdminOnly()
  @ApiOperation({ summary: 'Update a ticket batch' })
  @ApiOkResponse({ standardSchema: batchSchema })
  @ApiValidationErrorResponse()
  @ApiErrorResponse(404, 'Batch not found')
  @ApiErrorResponse(409, DUPLICATE_NAME_MESSAGE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateBatchInputSchema }) input: UpdateBatchInput,
  ): Promise<BatchResponse> {
    return this.batchesService.update(id, input);
  }
}
