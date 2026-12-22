import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HealthService } from './health.service';
import { healthStatusSchema, type HealthStatus } from './health-status';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Report whether the API and the database are up' })
  @ApiOkResponse({ description: 'Everything is up', standardSchema: healthStatusSchema })
  @ApiServiceUnavailableResponse({
    description: 'The database is unreachable',
    standardSchema: healthStatusSchema,
  })
  async getStatus(): Promise<HealthStatus> {
    const health = await this.healthService.getStatus();

    if (health.status === 'error') {
      throw new ServiceUnavailableException(health);
    }

    return health;
  }
}
