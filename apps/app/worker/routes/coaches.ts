import { getDb, schema, statusIs } from '@club/db';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { and, asc, eq, sql } from 'drizzle-orm';

import type { AppEnv } from '../env';

import { coachProfileInputSchema, coachProfileSchema } from '../schemas/coach.schema';
import { apiErrorSchema } from '../schemas/me.schema';

const { coachProfile, user } = schema;
const fields = {
  description: coachProfile.description,
  id: coachProfile.userId,
  isVisible: coachProfile.isVisible,
  name: coachProfile.name,
  pricePerHourPence: coachProfile.pricePerHourPence,
};
const profileResponse = {
  content: { 'application/json': { schema: coachProfileSchema.nullable() } },
  description: 'Your saved coach profile, or null before your first save.',
};
const forbiddenResponse = {
  content: { 'application/json': { schema: apiErrorSchema } },
  description: 'An active coach role is required.',
};

export const coachRoutes = new OpenAPIHono<AppEnv>()
  .openapi(
    createRoute({
      method: 'get',
      path: '/coaches',
      responses: {
        200: {
          content: { 'application/json': { schema: z.array(coachProfileSchema) } },
          description: 'Profiles of active coaches.',
        },
      },
      tags: ['Coaches'],
    }),
    async (c) => {
      const profiles = await getDb(c.env.DB)
        .select(fields)
        .from(coachProfile)
        .innerJoin(user, eq(user.id, coachProfile.userId))
        .where(
          and(
            statusIs('active'),
            eq(coachProfile.isVisible, true),
            sql`exists (select 1 from json_each(${user.roles}) where value = 'coach')`,
          ),
        )
        .orderBy(asc(coachProfile.name), asc(coachProfile.userId));
      return c.json(profiles, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/me/coach-profile',
      responses: { 200: profileResponse, 403: forbiddenResponse },
      tags: ['Coaches'],
    }),
    async (c) => {
      if (!c.var.user.roles.includes('coach')) return c.json({ error: 'Coach role required' }, 403);
      const [profile] = await getDb(c.env.DB)
        .select(fields)
        .from(coachProfile)
        .where(eq(coachProfile.userId, c.var.user.id));
      return c.json(profile ?? null, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/me/coach-profile',
      request: {
        body: {
          content: { 'application/json': { schema: coachProfileInputSchema } },
          required: true,
        },
      },
      responses: { 200: profileResponse, 403: forbiddenResponse },
      tags: ['Coaches'],
    }),
    async (c) => {
      if (!c.var.user.roles.includes('coach')) return c.json({ error: 'Coach role required' }, 403);
      const values = { ...c.req.valid('json'), updatedAt: new Date(), userId: c.var.user.id };
      const [profile] = await getDb(c.env.DB)
        .insert(coachProfile)
        .values(values)
        .onConflictDoUpdate({ set: values, target: coachProfile.userId })
        .returning(fields);
      return c.json(profile ?? null, 200);
    },
  );
