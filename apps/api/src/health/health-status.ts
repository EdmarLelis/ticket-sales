import { z } from 'zod';

const dependencyStatusSchema = z.enum(['up', 'down']);

export const healthStatusSchema = z
  .object({
    status: z.enum(['ok', 'error']),
    database: dependencyStatusSchema,
    uptimeInSeconds: z.int(),
    timestamp: z.iso.datetime(),
  })
  .meta({
    example: {
      status: 'ok',
      database: 'up',
      uptimeInSeconds: 120,
      timestamp: '2027-01-15T12:00:00.000Z',
    },
  });

export type DependencyStatus = z.infer<typeof dependencyStatusSchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;
