import { z } from 'zod';
import { environmentSchema, type Environment } from './environment.schema';

export function validateEnvironment(variables: Record<string, unknown>): Environment {
  const result = environmentSchema.safeParse(variables);

  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }

  return result.data;
}
