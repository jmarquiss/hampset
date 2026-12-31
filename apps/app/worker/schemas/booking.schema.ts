import { z } from '@hono/zod-openapi';

export const bookingStatusSchema = z.enum(['pending', 'confirmed', 'rejected']);
export const bookingSchema = z.object({
  availabilityId: z.string(),
  coachId: z.string(),
  coachName: z.string(),
  createdAt: z.iso.datetime(),
  endsAt: z.string(),
  id: z.string(),
  memberId: z.string(),
  memberName: z.string(),
  startsAt: z.string(),
  status: bookingStatusSchema,
});
export const bookingDecisionSchema = z.object({ status: z.enum(['confirmed', 'rejected']) });
export type Booking = z.infer<typeof bookingSchema>;
