import type { INestApplication } from '@nestjs/common';

const GLOBAL_PREFIX = 'api';

export function configureApplication(app: INestApplication): void {
  app.setGlobalPrefix(GLOBAL_PREFIX);
}
