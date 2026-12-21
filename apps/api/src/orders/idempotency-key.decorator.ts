import { BadRequestException, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import type { ValidationError } from '../common/validation-error.schema';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

const idempotencyKeySchema = z.uuid();

export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const header = context.switchToHttp().getRequest<Request>().header(IDEMPOTENCY_KEY_HEADER);
    const idempotencyKey = idempotencyKeySchema.safeParse(header);

    if (idempotencyKey.success) {
      return idempotencyKey.data;
    }

    const validationError: ValidationError = {
      message: 'Validation failed',
      issues: [{ path: IDEMPOTENCY_KEY_HEADER, message: 'Send a UUID in this header' }],
    };

    throw new BadRequestException(validationError);
  },
);
