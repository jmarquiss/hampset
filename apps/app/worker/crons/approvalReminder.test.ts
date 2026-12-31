import { getDb, schema } from '@club/db';
import { createScheduledController } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { eq, inArray, like } from 'drizzle-orm';
import { expect, it, vi } from 'vitest';

import { approvalReminderCrons } from './approvalReminder';
import { approvalReminderEmail } from './approvalReminderEmail';

function jsonBody(request?: RequestInit): unknown {
  if (typeof request?.body !== 'string') throw new Error('Expected a JSON request body');
  return JSON.parse(request.body);
}

it.each([
  { cron: '0 8 * * *', scheduledTime: '2026-01-15T08:00:00.000Z', sends: false },
  { cron: '0 9 * * *', scheduledTime: '2026-01-15T09:00:00.000Z', sends: true },
  { cron: '0 8 * * *', scheduledTime: '2026-07-15T08:00:00.000Z', sends: true },
  { cron: '0 9 * * *', scheduledTime: '2026-07-15T09:00:00.000Z', sends: false },
])(
  'sends only at 09:00 Europe/London for $scheduledTime',
  async ({ cron, scheduledTime, sends }) => {
    const db = getDb(env.DB);
    const recipientId = crypto.randomUUID();
    const pendingId = crypto.randomUUID();
    await db.insert(schema.user).values([
      {
        adminEmails: true,
        approvedAt: new Date(),
        email: `${recipientId}@example.com`,
        id: recipientId,
        name: 'Reminder schedule recipient',
      },
      { email: `${pendingId}@example.com`, id: pendingId, name: 'Pending member' },
    ]);

    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(new Response('{}', { status: 200 })),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const controller = createScheduledController({
        cron,
        scheduledTime: Date.parse(scheduledTime),
      });
      const handler = approvalReminderCrons.find((job) => job.schedule === cron);
      if (!handler) throw new Error(`Missing reminder schedule ${cron}`);
      await handler.run(controller, {
        ...env,
        RESEND_API_KEY: 'test-key',
      });
      expect(fetchMock).toHaveBeenCalledTimes(sends ? 1 : 0);
    } finally {
      vi.unstubAllGlobals();
      await db.delete(schema.user).where(inArray(schema.user.id, [recipientId, pendingId]));
    }
  },
);

it.each([
  { count: 1, subject: '1 member is waiting for approval.' },
  { count: 3, subject: '3 members are waiting for approval.' },
])('renders the $count-member reminder email', async ({ count, subject }) => {
  const email = await approvalReminderEmail(count, 'https://admin.hampset.co.uk/');
  expect(email.subject).toBe(subject);
  expect(email.html).toContain('scorpion-navy.svg');
  expect(email.text).toContain('Review approvals https://admin.hampset.co.uk/');
});

it('skips a disabled pending account', async () => {
  const db = getDb(env.DB);
  const id = crypto.randomUUID();
  await db.insert(schema.user).values({
    adminEmails: true,
    disabledAt: new Date(),
    email: `${id}@example.com`,
    id,
    name: 'Disabled test member',
  });

  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  try {
    const controller = createScheduledController({
      cron: '0 9 * * *',
      scheduledTime: Date.parse('2026-01-15T09:00:00.000Z'),
    });
    const handler = approvalReminderCrons.find((job) => job.schedule === controller.cron);
    if (!handler) throw new Error(`Missing reminder schedule ${controller.cron}`);
    await handler.run(controller, env);
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    await db.delete(schema.user).where(eq(schema.user.id, id));
  }
});

it('sends private reminders only to active members who opted in', async () => {
  const db = getDb(env.DB);
  const [activeId, disabledId, unmarkedId, pendingId] = [
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
    crypto.randomUUID(),
  ] as const;
  const activeEmail = `${activeId}@example.com`;
  const disabledEmail = `${disabledId}@example.com`;
  const unmarkedEmail = `${unmarkedId}@example.com`;
  const pendingEmail = `${pendingId}@example.com`;
  await db.insert(schema.user).values([
    {
      adminEmails: true,
      approvedAt: new Date(),
      email: activeEmail,
      id: activeId,
      name: 'Active admin recipient',
    },
    {
      adminEmails: true,
      approvedAt: new Date(),
      disabledAt: new Date(),
      email: disabledEmail,
      id: disabledId,
      name: 'Disabled admin recipient',
    },
    {
      adminEmails: false,
      approvedAt: new Date(),
      email: unmarkedEmail,
      id: unmarkedId,
      name: 'Unsubscribed admin recipient',
    },
    {
      email: pendingEmail,
      id: pendingId,
      name: 'Pending member',
    },
  ]);

  const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
    Promise.resolve(new Response('{}', { status: 200 })),
  );
  vi.stubGlobal('fetch', fetchMock);
  try {
    const controller = createScheduledController({
      cron: '0 8 * * *',
      scheduledTime: Date.parse('2026-07-15T08:00:00.000Z'),
    });
    const handler = approvalReminderCrons.find((job) => job.schedule === controller.cron);
    if (!handler) throw new Error(`Missing reminder schedule ${controller.cron}`);
    await handler.run(controller, {
      ...env,
      RESEND_API_KEY: 'test-key',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.resend.com/emails/batch');
    const firstCall = fetchMock.mock.calls[0];
    if (!firstCall) throw new Error('Expected a Resend request');
    expect(jsonBody(firstCall[1])).toEqual([
      expect.objectContaining({ from: 'noreply@hampset.co.uk', to: [activeEmail] }),
    ]);
  } finally {
    vi.unstubAllGlobals();
    await db
      .delete(schema.user)
      .where(inArray(schema.user.id, [activeId, disabledId, unmarkedId, pendingId]));
  }
});

it('splits a roster larger than Resend’s 100-email batch limit', async () => {
  const db = getDb(env.DB);
  await db.delete(schema.user).where(like(schema.user.name, 'Reminder test %'));
  const ids = Array.from({ length: 102 }, () => crypto.randomUUID());
  const users = ids.map((id, index) => ({
    adminEmails: index !== 101,
    approvedAt: index === 101 ? null : new Date(),
    email: `${id}@example.com`,
    id,
    name: `Reminder test ${index}`,
  }));
  for (let offset = 0; offset < users.length; offset += 10) {
    await db.insert(schema.user).values(users.slice(offset, offset + 10));
  }

  const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
    Promise.resolve(new Response('{}', { status: 200 })),
  );
  vi.stubGlobal('fetch', fetchMock);
  try {
    const controller = createScheduledController({
      cron: '0 9 * * *',
      scheduledTime: Date.parse('2026-01-15T09:00:00.000Z'),
    });
    const handler = approvalReminderCrons.find((job) => job.schedule === controller.cron);
    if (!handler) throw new Error(`Missing reminder schedule ${controller.cron}`);
    await handler.run(controller, {
      ...env,
      RESEND_API_KEY: 'test-key',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const payloads = fetchMock.mock.calls.map(([, request]) => jsonBody(request)) as {
      to: string[];
    }[][];
    expect(payloads.map((payload) => payload.length)).toEqual([100, 1]);
    expect(new Set(payloads.flatMap((payload) => payload.map(({ to }) => to[0]))).size).toBe(101);
  } finally {
    vi.unstubAllGlobals();
    for (let offset = 0; offset < ids.length; offset += 50) {
      await db.delete(schema.user).where(inArray(schema.user.id, ids.slice(offset, offset + 50)));
    }
  }
});
