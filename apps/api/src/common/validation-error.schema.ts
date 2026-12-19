import { z } from 'zod';

export const validationIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export const validationErrorSchema = z.object({
  message: z.literal('Validation failed'),
  issues: z.array(validationIssueSchema),
});

export type ValidationIssue = z.infer<typeof validationIssueSchema>;
export type ValidationError = z.infer<typeof validationErrorSchema>;
