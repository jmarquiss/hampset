import { getDb, schema } from '@club/db';
import { lte, lt } from 'drizzle-orm';

import type { Env } from '../env';

const { coachAvailability, session } = schema;

/**
 * Deletes expired auth sessions and availability slots that have fully ended. Better Auth only
 * removes an expired session when its cookie is next used, so sessions from abandoned browsers
 * would otherwise stay forever.
 *
 * Each run reads every session row. An index on expires_at would make this cheaper but cost a
 * write on every sign-in and daily session refresh, which is worse on D1's free write allowance.
 * Queries D1 directly rather than through Better Auth, which would be slow to start within the
 * free plan's 10 ms CPU limit.
 */
export const deleteExpiredSessions = {
  async run(controller: ScheduledController, env: Env) {
    const db = getDb(env.DB);
    const now = new Date(controller.scheduledTime);
    const expiredSessions = await db
      .delete(session)
      .where(lt(session.expiresAt, now))
      .run();
    const pastAvailability = await db
      .delete(coachAvailability)
      .where(lte(coachAvailability.endsAt, now.toISOString()))
      .run();
    console.log(
      `Deleted ${expiredSessions.meta.changes} expired sessions and ${pastAvailability.meta.changes} past availability slots`,
    );
  },
  schedule: '0 3 * * *',
};
