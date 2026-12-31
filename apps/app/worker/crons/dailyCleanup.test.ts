import { getDb, schema } from '@club/db';
import { createExecutionContext, createScheduledController } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { expect, it } from 'vitest';

import { dailyCleanup } from './dailyCleanup';
import { scheduled } from './index';

const db = getDb(env.DB);
const day = 24 * 60 * 60 * 1000;

it('deletes expired sessions and ended availability while keeping active rows', async () => {
  const userId = crypto.randomUUID();
  await db.insert(schema.user).values({ email: `${userId}@example.com`, id: userId, name: 'Test' });
  const now = Date.now();
  const sessions = [
    { expiresAt: new Date(now - day), id: 'expired' },
    { expiresAt: new Date(now + day), id: 'live' },
  ];
  await db
    .insert(schema.session)
    .values(sessions.map((s) => ({ ...s, token: crypto.randomUUID(), userId })));
  const availability = [
    { endsAt: new Date(now - day).toISOString(), id: 'ended' },
    { endsAt: new Date(now + day).toISOString(), id: 'upcoming' },
  ];
  await db.insert(schema.coachAvailability).values(
    availability.map((slot) => ({
      ...slot,
      coachId: userId,
      startsAt: new Date(now - 2 * day).toISOString(),
    })),
  );

  const controller = createScheduledController({
    cron: dailyCleanup.schedule,
    scheduledTime: now,
  });
  await scheduled(controller, env, createExecutionContext());

  const remaining = await db
    .select({ id: schema.session.id })
    .from(schema.session)
    .where(eq(schema.session.userId, userId));
  expect(remaining).toEqual([{ id: 'live' }]);
  const remainingAvailability = await db
    .select({ id: schema.coachAvailability.id })
    .from(schema.coachAvailability)
    .where(eq(schema.coachAvailability.coachId, userId));
  expect(remainingAvailability).toEqual([{ id: 'upcoming' }]);
});
