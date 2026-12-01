import { z } from '@hono/zod-openapi';

export const coachProfileInputSchema = z.object({
  description: z.string().trim().min(1).max(5000),
  isVisible: z.boolean().default(true),
  name: z.string().trim().min(1).max(100),
  pricePerHourPence: z.number().int().min(0).max(10000000),
});

export const coachProfileSchema = coachProfileInputSchema.extend({ id: z.string() });
export type CoachProfile = z.infer<typeof coachProfileSchema>;
