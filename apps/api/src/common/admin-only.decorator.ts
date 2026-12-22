import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiSecurity } from '@nestjs/swagger';
import { ADMIN_KEY_HEADER, AdminKeyGuard } from './admin-key.guard';
import { ApiErrorResponse } from './api-documentation.decorator';

export function AdminOnly() {
  return applyDecorators(
    UseGuards(AdminKeyGuard),
    ApiSecurity(ADMIN_KEY_HEADER),
    ApiErrorResponse(401, 'A valid admin key is required'),
  );
}
