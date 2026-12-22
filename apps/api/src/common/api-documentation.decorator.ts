import { STATUS_CODES } from 'node:http';
import { ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';
import { httpErrorSchema } from './http-error.schema';
import { validationErrorSchema } from './validation-error.schema';

const badRequestSchema = z.union([validationErrorSchema, httpErrorSchema]);

function toErrorExamples(statusCode: number, messages: string[]) {
  return Object.fromEntries(
    messages.map((message) => [
      message,
      { summary: message, value: { statusCode, error: STATUS_CODES[statusCode], message } },
    ]),
  );
}

export function ApiErrorResponse(statusCode: number, ...messages: string[]) {
  return ApiResponse({
    status: statusCode,
    description: messages.join(', or '),
    standardSchema: httpErrorSchema,
    examples: toErrorExamples(statusCode, messages),
  });
}

export function ApiInvalidIdResponse() {
  return ApiErrorResponse(400, 'Validation failed (uuid is expected)');
}

export function ApiValidationErrorResponse() {
  return ApiResponse({
    status: 400,
    description: 'Invalid path id, header or body',
    standardSchema: badRequestSchema,
  });
}
