import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { Environment } from '../config/environment.schema';

export const ADMIN_KEY_HEADER = 'x-admin-key';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

@Injectable()
export class AdminKeyGuard implements CanActivate {
  private readonly adminKeyDigest: Buffer;

  constructor(configService: ConfigService<Environment, true>) {
    this.adminKeyDigest = digest(configService.get('ADMIN_API_KEY', { infer: true }));
  }

  canActivate(context: ExecutionContext): boolean {
    const providedKey = context.switchToHttp().getRequest<Request>().header(ADMIN_KEY_HEADER);

    if (providedKey && timingSafeEqual(digest(providedKey), this.adminKeyDigest)) {
      return true;
    }

    throw new UnauthorizedException('A valid admin key is required');
  }
}
