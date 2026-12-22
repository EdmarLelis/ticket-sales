import type { INestApplication } from '@nestjs/common';
import { configureDocumentation } from './configure-documentation';

const GLOBAL_PREFIX = 'api';

export function configureApplication(app: INestApplication): void {
  app.setGlobalPrefix(GLOBAL_PREFIX);
  configureDocumentation(app);
}
