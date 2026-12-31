import { getDb, schema } from '@club/db';
import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { and, desc, eq, exists, gt } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { HTTPException } from 'hono/http-exception';

import type { AppEnv } from '../env';

import { bookingDecisionEmail, bookingRequestEmail } from '../bookingEmail';
import { emailLogoUrl, sendEmail } from '../email';
import { bookingDecisionSchema, bookingSchema } from '../schemas/booking.schema';
import { apiErrorSchema } from '../schemas/me.schema';

const { coachAvailability, coachBooking, coachProfile, user } = schema;
const coachUser = alias(user, 'booking_coach_user');
const memberUser = alias(user, 'booking_member_user');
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
      coachEmail: coachUser.email,
      coachId: coachBooking.coachId,
      coachName: coachProfile.name,
      createdAt: coachBooking.createdAt,
      endsAt: coachAvailability.endsAt,
      id: coachBooking.id,
      memberEmail: memberUser.email,
      memberId: coachBooking.memberId,
      memberName: memberUser.name,
      startsAt: coachAvailability.startsAt,
      status: coachBooking.status,
    })
    .from(coachBooking)
    .innerJoin(coachAvailability, eq(coachAvailability.id, coachBooking.availabilityId))
    .innerJoin(coachProfile, eq(coachProfile.userId, coachBooking.coachId))
    .innerJoin(coachUser, eq(coachUser.id, coachBooking.coachId))
    .innerJoin(memberUser, eq(memberUser.id, coachBooking.memberId));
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
      const result = await c.env.DB.prepare(
        `
          INSERT INTO coach_booking (id, availability_id, coach_id, member_id, status, created_at, updated_at)
          SELECT ?, a.id, a.coach_id, ?, 'pending', ?, ?
          FROM coach_availability a
          JOIN coach_profile p ON p.user_id = a.coach_id
          JOIN user coach ON coach.id = a.coach_id
          WHERE a.id = ? AND a.coach_id = ? AND a.starts_at > ? AND p.is_visible = 1
            AND coach.approved_at IS NOT NULL AND coach.disabled_at IS NULL
            AND EXISTS (SELECT 1 FROM json_each(coach.roles) WHERE value = 'coach')
          ON CONFLICT DO NOTHING
        `,
      )
        .bind(
          id,
          c.var.user.id,
          createdAt.getTime(),
          createdAt.getTime(),
          availabilityId,
          coachId,
          createdAt.toISOString(),
        )
        .run();
      if (!result.meta.changes)
        throw new HTTPException(409, { message: 'This slot is no longer available' });
      const [booking] = await bookingRows(getDb(c.env.DB)).where(eq(coachBooking.id, id));
      if (!booking) throw new HTTPException(404, { message: 'Booking request not found' });
      try {
        await sendEmail(
          c.env,
          await bookingRequestEmail(
            booking.memberName,
            booking.startsAt,
            booking.endsAt,
            new URL('/coach-profile', c.env.APP_URL).toString(),
            emailLogoUrl(c.env.APP_URL),
          ),
          [booking.coachEmail],
          `booking-request-${booking.id}`,
        );
      } catch (error) {
        console.error('Could not email coach about booking request', error);
      }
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
      const db = getDb(c.env.DB);
      const now = new Date();
      const ownedBooking = and(eq(coachBooking.id, id), eq(coachBooking.coachId, c.var.user.id));
      const futureSlot = db
        .select({ id: coachAvailability.id })
        .from(coachAvailability)
        .where(
          and(
            eq(coachAvailability.id, coachBooking.availabilityId),
            gt(coachAvailability.startsAt, now.toISOString()),
          ),
        );
      const [updated] = await db
        .update(coachBooking)
        .set({ status, updatedAt: now })
        .where(and(ownedBooking, eq(coachBooking.status, 'pending'), exists(futureSlot)))
        .returning({ id: coachBooking.id });
      const [booking] = await bookingRows(db).where(ownedBooking);
      if (!booking) throw new HTTPException(404, { message: 'Booking request not found' });
      if (!updated) {
        throw new HTTPException(409, {
          message: 'This request is no longer pending or the session has started',
        });
      }
      try {
        await sendEmail(
          c.env,
          await bookingDecisionEmail(
            status,
            booking.coachName,
            booking.startsAt,
            booking.endsAt,
            new URL('/coaches', c.env.APP_URL).toString(),
            emailLogoUrl(c.env.APP_URL),
          ),
          [booking.memberEmail],
          `booking-${status}-${booking.id}`,
        );
      } catch (error) {
        console.error('Could not email member about booking decision', error);
      }
      return c.json({ ...booking, createdAt: booking.createdAt.toISOString() }, 200);
    },
  );
