import { Injectable } from '@nestjs/common';
import type { HealthStatus } from './health-status';

@Injectable()
export class HealthService {
  getStatus(): HealthStatus {
    return {
      status: 'ok',
      uptimeInSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
}
