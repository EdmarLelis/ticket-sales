import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment.schema';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

@Injectable()
export class CancellationCodeService {
  private readonly secret: string;

  constructor(configService: ConfigService<Environment, true>) {
    this.secret = configService.get('CANCELLATION_CODE_SECRET', { infer: true });
  }

  generate(orderId: string): string {
    return createHmac('sha256', this.secret).update(orderId).digest('base64url');
  }

  matches(orderId: string, providedCode: string): boolean {
    return timingSafeEqual(digest(providedCode), digest(this.generate(orderId)));
  }
}
