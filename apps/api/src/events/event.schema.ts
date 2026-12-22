import { z } from 'zod';

const nameSchema = z.string().trim().min(3).max(120);
const venueSchema = z.string().trim().min(2).max(120);
const startsAtSchema = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .refine((date) => date > new Date(), 'Must be in the future');

export const createEventInputSchema = z
  .object({
    name: nameSchema,
    venue: venueSchema,
    startsAt: startsAtSchema,
  })
  .meta({
    example: {
      name: 'Rock in Recife',
      venue: 'Classic Hall',
      startsAt: '2027-12-10T21:00:00-03:00',
    },
  });

export const updateEventInputSchema = z
  .object({
    name: nameSchema.exactOptional(),
    venue: venueSchema.exactOptional(),
    startsAt: startsAtSchema.exactOptional(),
  })
  .refine((input) => Object.keys(input).length > 0, 'Send at least one field to update')
  .meta({ example: { venue: 'Arena Lagoa' } });

export const eventSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    venue: z.string(),
    startsAt: z.iso.datetime(),
  })
  .meta({
    example: {
      id: '019b2f3c-7d1e-7a40-8f52-1c6e9a7b3d10',
      name: 'Rock in Recife',
      venue: 'Classic Hall',
      startsAt: '2027-12-11T00:00:00.000Z',
    },
  });

export type CreateEventInput = z.infer<typeof createEventInputSchema>;
export type UpdateEventInput = z.infer<typeof updateEventInputSchema>;
export type EventResponse = z.infer<typeof eventSchema>;
