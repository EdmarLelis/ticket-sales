import { z } from 'zod';

export const httpErrorSchema = z.object({
  statusCode: z.int(),
  error: z.string(),
  message: z.string(),
});
