import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ADMIN_KEY_HEADER } from './common/admin-key.guard';

const DOCUMENTATION_PATH = 'docs';

export function configureDocumentation(app: INestApplication): void {
  const configuration = new DocumentBuilder()
    .setTitle('Ticket Sales API')
    .setDescription('Sells event tickets in limited batches without ever overselling.')
    .setVersion('1.0.0')
    .addApiKey({ type: 'apiKey', in: 'header', name: 'X-Admin-Key' }, ADMIN_KEY_HEADER)
    .build();

  SwaggerModule.setup(
    DOCUMENTATION_PATH,
    app,
    () => SwaggerModule.createDocument(app, configuration),
    { useGlobalPrefix: true, customSiteTitle: 'Ticket Sales API' },
  );
}
