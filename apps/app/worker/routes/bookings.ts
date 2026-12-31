import { getDb, schema } from '@club/db';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { and, desc, eq, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';

import type { AppEnv } from '../env';

import { bookingDecisionSchema, bookingSchema } from '../schemas/booking.schema';
import { apiErrorSchema } from '../schemas/me.schema';

const { coachAvailability, coachBooking, coachProfile, user } = schema;
const bookingParams = z.object({ id: z.string().min(1) });
const slotParams = z.object({ availabilityId: z.string().min(1), coachId: z.string().min(1) });
const response = {
  content: { 'application/json': { schema: z.array(bookingSchema) } },
  description: 'Booking requests.',
};

function bookingRows(db: ReturnType<typeof getDb>) {
  return db
    .select({
      availabilityId: coachBooking.availabilityId,
      coachId: coachBooking.coachId,
      coachName: coachProfile.name,
      createdAt: coachBooking.createdAt,
      endsAt: coachAvailability.endsAt,
      id: coachBooking.id,
      memberId: coachBooking.memberId,
      memberName: user.name,
      startsAt: coachAvailability.startsAt,
      status: coachBooking.status,
    })
    .from(coachBooking)
    .innerJoin(coachAvailability, eq(coachAvailability.id, coachBooking.availabilityId))
    .innerJoin(coachProfile, eq(coachProfile.userId, coachBooking.coachId))
    .innerJoin(user, eq(user.id, coachBooking.memberId));
}

export const bookingRoutes = new OpenAPIHono<AppEnv>()
  .openapi(
    createRoute({
      method: 'post',
      path: '/coaches/{coachId}/availability/{availabilityId}/booking',
      request: { params: slotParams },
      responses: {
        201: {
          content: { 'application/json': { schema: bookingSchema } },
          description: 'Booking requested.',
        },
        409: {
          content: { 'application/json': { schema: apiErrorSchema } },
          description: 'Slot is no longer available.',
        },
      },
      tags: ['Bookings'],
    }),
    async (c) => {
      const { availabilityId, coachId } = c.req.valid('param');
      if (coachId === c.var.user.id)
        throw new HTTPException(400, { message: 'You cannot book your own coaching slot' });
      const id = crypto.randomUUID();
      const createdAt = new Date();
      let result;
      try {
        result = await c.env.DB.prepare(
          `
          INSERT INTO coach_booking (id, availability_id, coach_id, member_id, status, created_at, updated_at)
          SELECT ?, a.id, a.coach_id, ?, 'pending', ?, ?
          FROM coach_availability a
          JOIN coach_profile p ON p.user_id = a.coach_id
          JOIN user coach ON coach.id = a.coach_id
          WHERE a.id = ? AND a.coach_id = ? AND a.starts_at > ? AND p.is_visible = 1
            AND coach.approved_at IS NOT NULL AND coach.disabled_at IS NULL
            AND EXISTS (SELECT 1 FROM json_each(coach.roles) WHERE value = 'coach')
            AND NOT EXISTS (SELECT 1 FROM coach_booking b WHERE b.availability_id = a.id AND b.status IN ('pending', 'confirmed'))
        `,
        )
          .bind(
            id,
            c.var.user.id,
            createdAt.getTime(),
            createdAt.getTime(),
            availabilityId,
            coachId,
            new Date().toISOString(),
          )
          .run();
      } catch (error) {
        if (String(error).toLowerCase().includes('unique'))
          throw new HTTPException(409, { message: 'This slot has already been requested' });
        throw error;
      }
      if (!result.meta.changes)
        throw new HTTPException(409, { message: 'This slot is no longer available' });
      const [booking] = await bookingRows(getDb(c.env.DB)).where(eq(coachBooking.id, id));
      if (!booking) throw new HTTPException(404, { message: 'Booking request not found' });
      return c.json({ ...booking, createdAt: booking.createdAt.toISOString() }, 201);
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/me/bookings',
      responses: { 200: response },
      tags: ['Bookings'],
    }),
    async (c) => {
      const rows = await bookingRows(getDb(c.env.DB))
        .where(eq(coachBooking.memberId, c.var.user.id))
        .orderBy(desc(coachBooking.createdAt));
      return c.json(
        rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/me/coach-bookings',
      responses: { 200: response },
      tags: ['Bookings'],
    }),
    async (c) => {
      if (!c.var.user.roles.includes('coach'))
        throw new HTTPException(403, { message: 'Coach role required' });
      const rows = await bookingRows(getDb(c.env.DB))
        .where(eq(coachBooking.coachId, c.var.user.id))
        .orderBy(desc(coachBooking.createdAt));
      return c.json(
        rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: 'patch',
      path: '/me/coach-bookings/{id}',
      request: {
        body: {
          content: { 'application/json': { schema: bookingDecisionSchema } },
          required: true,
        },
        params: bookingParams,
      },
      responses: {
        200: {
          content: { 'application/json': { schema: bookingSchema } },
          description: 'Booking decision saved.',
        },
        403: {
          content: { 'application/json': { schema: apiErrorSchema } },
          description: 'Coach role required.',
        },
        409: {
          content: { 'application/json': { schema: apiErrorSchema } },
          description: 'Booking is no longer pending.',
        },
      },
      tags: ['Bookings'],
    }),
    async (c) => {
      if (!c.var.user.roles.includes('coach'))
        throw new HTTPException(403, { message: 'Coach role required' });
      const { id } = c.req.valid('param');
      const { status } = c.req.valid('json');
      const updated = await getDb(c.env.DB)
        .update(coachBooking)
        .set({ status, updatedAt: new Date() })
        .where(
          and(
            eq(coachBooking.id, id),
            eq(coachBooking.coachId, c.var.user.id),
            eq(coachBooking.status, 'pending'),
            sql`exists (select 1 from coach_availability where coach_availability.id = ${coachBooking.availabilityId} and coach_availability.starts_at > ${new Date().toISOString()})`,
          ),
        )
        .returning({ id: coachBooking.id });
      if (!updated.length) {
        const [exists] = await getDb(c.env.DB)
          .select({ id: coachBooking.id })
          .from(coachBooking)
          .where(and(eq(coachBooking.id, id), eq(coachBooking.coachId, c.var.user.id)));
        if (!exists) throw new HTTPException(404, { message: 'Booking request not found' });
        throw new HTTPException(409, {
          message: 'This request is no longer pending or the session has started',
        });
      }
      const [booking] = await bookingRows(getDb(c.env.DB)).where(eq(coachBooking.id, id));
      if (!booking) throw new HTTPException(404, { message: 'Booking request not found' });
      return c.json({ ...booking, createdAt: booking.createdAt.toISOString() }, 200);
    },
  );
