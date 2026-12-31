import { coachingSessionError } from '@club/shared/coaching';
import { z } from '@hono/zod-openapi';

export const coachProfileInputSchema = z.object({
  description: z.string().trim().min(1).max(5000),
  isVisible: z.boolean().default(true),
  name: z.string().trim().min(1).max(100),
  pricePerHourPence: z.number().int().min(0).max(10000000),
});

export const coachProfileSchema = coachProfileInputSchema.extend({ id: z.string() });
export type CoachProfile = z.infer<typeof coachProfileSchema>;

export const availabilityInputSchema = z
  .object({
    endsAt: z.iso.datetime(),
    startsAt: z.iso.datetime(),
  })
  .superRefine((slot, ctx) => {
    const error = coachingSessionError(new Date(slot.startsAt), new Date(slot.endsAt));
    if (error) ctx.addIssue({ code: 'custom', message: error, path: ['endsAt'] });
  });
export const availabilitySchema = z.object({
  coachId: z.string(),
  endsAt: z.string(),
  id: z.string(),
  isBooked: z.boolean().default(false),
  startsAt: z.string(),
});
export type Availability = z.infer<typeof availabilitySchema>;
export const coachDetailSchema = coachProfileSchema.extend({
  availability: z.array(availabilitySchema),
});
export type CoachDetail = z.infer<typeof coachDetailSchema>;
