import { getDb, schema, statusIs } from '@club/db';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';

import type { AppEnv } from '../env';

import {
  availabilityInputSchema,
  availabilitySchema,
  coachDetailSchema,
} from '../schemas/coach.schema';
import { apiErrorSchema } from '../schemas/me.schema';

const { coachAvailability, coachProfile, user } = schema;
const params = z.object({ id: z.string().min(1) });
const tags = ['Coaches'];
const slotFields = {
  coachId: coachAvailability.coachId,
  endsAt: coachAvailability.endsAt,
  id: coachAvailability.id,
  isBooked:
    sql<boolean>`exists (select 1 from coach_booking where coach_booking.availability_id = coach_availability.id and coach_booking.status in ('pending', 'confirmed'))`.mapWith(
      Boolean,
    ),
  startsAt: coachAvailability.startsAt,
};

export const availabilityRoutes = new OpenAPIHono<AppEnv>({
  defaultHook: (result, c) => {
    if (!result.success)
      return c.json({ error: result.error.issues[0]?.message ?? 'Invalid session details' }, 400);
  },
})
  .openapi(
    createRoute({
      method: 'get',
      path: '/coaches/{id}',
      request: { params },
      responses: {
        200: {
          content: { 'application/json': { schema: coachDetailSchema } },
          description: 'Coach profile and upcoming availability.',
        },
      },
      tags,
    }),
    async (c) => {
      const db = getDb(c.env.DB);
      const [profile] = await db
        .select({
          description: coachProfile.description,
          id: coachProfile.userId,
          isVisible: coachProfile.isVisible,
          name: coachProfile.name,
          pricePerHourPence: coachProfile.pricePerHourPence,
        })
        .from(coachProfile)
        .innerJoin(user, eq(user.id, coachProfile.userId))
        .where(
          and(
            eq(coachProfile.userId, c.req.valid('param').id),
            eq(coachProfile.isVisible, true),
            statusIs('active'),
            sql`exists (select 1 from json_each(${user.roles}) where value = 'coach')`,
          ),
        );
      if (!profile) throw new HTTPException(404, { message: 'Coach not found' });
      const availability = await db
        .select(slotFields)
        .from(coachAvailability)
        .where(
          and(
            eq(coachAvailability.coachId, profile.id),
            gt(coachAvailability.startsAt, new Date().toISOString()),
          ),
        )
        .orderBy(asc(coachAvailability.startsAt));
      return c.json({ ...profile, availability }, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/me/coach-availability',
      responses: {
        200: {
          content: { 'application/json': { schema: z.array(availabilitySchema) } },
          description: 'Your upcoming availability.',
        },
      },
      tags,
    }),
    async (c) => {
      if (!c.var.user.roles.includes('coach'))
        throw new HTTPException(403, { message: 'Coach role required' });
      const slots = await getDb(c.env.DB)
        .select(slotFields)
        .from(coachAvailability)
        .where(
          and(
            eq(coachAvailability.coachId, c.var.user.id),
            gt(coachAvailability.startsAt, new Date().toISOString()),
          ),
        )
        .orderBy(asc(coachAvailability.startsAt));
      return c.json(slots, 200);
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/me/coach-availability',
      request: {
        body: {
          content: { 'application/json': { schema: availabilityInputSchema } },
          required: true,
        },
      },
      responses: {
        201: {
          content: { 'application/json': { schema: availabilitySchema } },
          description: 'Availability created.',
        },
        400: {
          content: { 'application/json': { schema: apiErrorSchema } },
          description: 'Invalid session times or duration.',
        },
      },
      tags,
    }),
    async (c) => {
      if (!c.var.user.roles.includes('coach'))
        throw new HTTPException(403, { message: 'Coach role required' });
      const input = c.req.valid('json');
      const startsAt = new Date(input.startsAt).toISOString();
      const endsAt = new Date(input.endsAt).toISOString();
      if (startsAt <= new Date().toISOString() || endsAt <= startsAt) {
        throw new HTTPException(400, {
          message: 'Choose a future start time and a later end time',
        });
      }
      const slot = { coachId: c.var.user.id, endsAt, id: crypto.randomUUID(), startsAt };
      // A single conditional insert keeps overlap checking and creation atomic.
      const result = await c.env.DB.prepare(
        `
      INSERT INTO coach_availability (id, coach_id, starts_at, ends_at)
      SELECT ?, ?, ?, ? WHERE NOT EXISTS (
        SELECT 1 FROM coach_availability WHERE coach_id = ? AND starts_at < ? AND ends_at > ?
      )
    `,
      )
        .bind(slot.id, slot.coachId, startsAt, endsAt, slot.coachId, endsAt, startsAt)
        .run();
      if (!result.meta.changes)
        throw new HTTPException(409, { message: 'This time overlaps existing availability' });
      return c.json({ ...slot, isBooked: false }, 201);
    },
  )
  .openapi(
    createRoute({
      method: 'delete',
      path: '/me/coach-availability/{id}',
      request: { params },
      responses: { 204: { description: 'Availability removed.' } },
      tags,
    }),
    async (c) => {
      if (!c.var.user.roles.includes('coach'))
        throw new HTTPException(403, { message: 'Coach role required' });
      const deleted = await getDb(c.env.DB)
        .delete(coachAvailability)
        .where(
          and(
            eq(coachAvailability.id, c.req.valid('param').id),
            eq(coachAvailability.coachId, c.var.user.id),
            sql`not exists (select 1 from coach_booking where coach_booking.availability_id = coach_availability.id and coach_booking.status in ('pending', 'confirmed'))`,
          ),
        )
        .returning({ id: coachAvailability.id });
      if (!deleted.length) {
        const [slot] = await getDb(c.env.DB)
          .select({ id: coachAvailability.id })
          .from(coachAvailability)
          .where(
            and(
              eq(coachAvailability.id, c.req.valid('param').id),
              eq(coachAvailability.coachId, c.var.user.id),
            ),
          );
        if (!slot) throw new HTTPException(404, { message: 'Availability not found' });
        throw new HTTPException(409, { message: 'This slot has an active booking request' });
      }
      return c.body(null, 204);
    },
  );
