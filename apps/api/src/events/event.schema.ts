import { z } from 'zod';

const nameSchema = z.string().trim().min(3).max(120);
const venueSchema = z.string().trim().min(2).max(120);
const startsAtSchema = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .refine((date) => date > new Date(), 'Must be in the future');

export const createEventInputSchema = z.object({
  name: nameSchema,
  venue: venueSchema,
  startsAt: startsAtSchema,
});

export const updateEventInputSchema = z
  .object({
    name: nameSchema.exactOptional(),
    venue: venueSchema.exactOptional(),
    startsAt: startsAtSchema.exactOptional(),
  })
  .refine((input) => Object.keys(input).length > 0, 'Send at least one field to update');

export const eventSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  venue: z.string(),
  startsAt: z.iso.datetime(),
});

export type CreateEventInput = z.infer<typeof createEventInputSchema>;
export type UpdateEventInput = z.infer<typeof updateEventInputSchema>;
export type EventResponse = z.infer<typeof eventSchema>;
