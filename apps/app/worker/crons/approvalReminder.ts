import { getDb, schema, statusIs } from '@club/db';
import { and, count, eq } from 'drizzle-orm';

import type { Env } from '../env';

import { sendEmail } from '../email';
import { approvalReminderEmail } from './approvalReminderEmail';

const { user } = schema;
const APPROVALS_URL = 'https://admin.hampset.co.uk/';
const LONDON_TIME_ZONE = 'Europe/London';

function isNineAmInLondon(scheduledTime: number): boolean {
  const hour = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: LONDON_TIME_ZONE,
  }).format(new Date(scheduledTime));
  return hour === '09';
}

async function runApprovalReminder(controller: ScheduledController, env: Env) {
  if (!isNineAmInLondon(controller.scheduledTime)) return;

  const db = getDb(env.DB);
  const pendingRows = await db.select({ value: count() }).from(user).where(statusIs('pending'));
  const pendingCount = pendingRows[0]?.value ?? 0;
  if (pendingCount === 0) return;

  const recipients = await db
    .select({ email: user.email })
    .from(user)
    .where(and(statusIs('active'), eq(user.adminEmails, true)));
  if (recipients.length === 0) return;

  const uniqueEmails = new Map<string, string>();
  for (const { email } of recipients) uniqueEmails.set(email.toLowerCase(), email);
  const day = new Date(controller.scheduledTime).toISOString().slice(0, 10);
  await sendEmail(
    env,
    await approvalReminderEmail(pendingCount, APPROVALS_URL),
    [...uniqueEmails.values()].sort((a, b) => a.localeCompare(b)),
    `hampset-approval-reminder-${day}`,
  );
  console.log(`Sent approval reminders to ${uniqueEmails.size} administrator(s)`);
}

export const approvalReminderCrons = ['0 8 * * *', '0 9 * * *'].map((schedule) => ({
  run: runApprovalReminder,
  schedule,
}));
