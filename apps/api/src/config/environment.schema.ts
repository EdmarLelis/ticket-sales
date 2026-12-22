import { z } from 'zod';

export const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  ADMIN_API_KEY: z.string().min(32),
  CANCELLATION_CODE_SECRET: z.string().min(32),
});

export type Environment = z.infer<typeof environmentSchema>;
