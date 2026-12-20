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
  createBatchInputSchema,
  updateBatchInputSchema,
  type BatchResponse,
  type CreateBatchInput,
  type UpdateBatchInput,
} from './batch.schema';
import { BatchesService } from './batches.service';

@Controller()
export class BatchesController {
  constructor(private readonly batchesService: BatchesService) {}

  @Post('events/:eventId/batches')
  @UseGuards(AdminKeyGuard)
  create(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body({ schema: createBatchInputSchema }) input: CreateBatchInput,
  ): Promise<BatchResponse> {
    return this.batchesService.create(eventId, input);
  }

  @Get('events/:eventId/batches')
  listByEvent(@Param('eventId', ParseUUIDPipe) eventId: string): Promise<BatchResponse[]> {
    return this.batchesService.listByEvent(eventId);
  }

  @Patch('batches/:id')
  @UseGuards(AdminKeyGuard)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateBatchInputSchema }) input: UpdateBatchInput,
  ): Promise<BatchResponse> {
    return this.batchesService.update(id, input);
  }
}
