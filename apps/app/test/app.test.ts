import { getDb, schema } from '@club/db';
import { betterAuth } from 'better-auth';
import { testUtils } from 'better-auth/plugins';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { authOptions, MAX_NAME_LENGTH } from '../worker/auth';
import { DEV_EMAIL } from '../worker/dev';
import { app } from '../worker/index';

const db = getDb(env.DB);
const day = 24 * 60 * 60 * 1000;

/** Creates a user with a live session, returning their id, email and request headers. */
async function signedInUser(
  fields: { approvedAt?: Date; disabledAt?: Date; roles?: schema.Role[] } = {},
) {
  // Without the sign-up gate, which needs a real OAuth request, so the helper can create users.
  const options = authOptions(env);
  const user = { ...options.user, validateUserInfo: undefined };
  const ctx = await betterAuth({ ...options, plugins: [testUtils()], user }).$context;
  const saved = await ctx.test.saveUser(
    ctx.test.createUser({ email: `${crypto.randomUUID()}@example.com`, name: 'Test Member' }),
  );
  await db
    .update(schema.user)
    .set({ approvedAt: null, disabledAt: null, ...fields })
    .where(eq(schema.user.id, saved.id));
  return { ...saved, headers: await ctx.test.getAuthHeaders({ userId: saved.id }) };
}

describe('sign-up gate', () => {
  const validate = authOptions(env).user.validateUserInfo;
  const source = { method: 'oauth', oauth: { providerId: 'google' } } as const;

  it.each([
    { action: 'create-user', emailVerified: false, expected: { error: 'email_not_verified' } },
    { action: 'create-user', emailVerified: true, expected: undefined },
    { action: 'sign-in', emailVerified: false, expected: undefined },
  ] as const)(
    '$action, verified: $emailVerified → $expected',
    ({ action, emailVerified, expected }) => {
      const user = { email: 'new@example.com', emailVerified, name: 'New Member' };
      expect(validate({ source: { ...source, action }, user })).toEqual(expected);
    },
  );
});

describe('member access', () => {
  it('returns 401 without a session', async () => {
    const res = await app.request('/api/me', {}, env);
    expect(res.status).toBe(401);
  });

  // /api/nope stands in for any members-only route: active members reach the 404 handler.
  it.each([
    { fields: {}, name: 'pending', routeStatus: 403 },
    { fields: { approvedAt: new Date() }, name: 'active', routeStatus: 404 },
    {
      fields: { approvedAt: new Date(), disabledAt: new Date() },
      name: 'disabled',
      routeStatus: 403,
    },
  ])(
    '$name user sees their status and gets $routeStatus elsewhere',
    async ({ fields, name, routeStatus }) => {
      const user = await signedInUser(fields);
      const me = await app.request('/api/me', { headers: user.headers }, env);
      const other = await app.request('/api/nope', { headers: user.headers }, env);
      expect({ me: await me.json(), other: other.status }).toEqual({
        me: { email: user.email, id: user.id, name: 'Test Member', roles: [], status: name },
        other: routeStatus,
      });
    },
  );

  /**
   * Sends Better Auth's update-user request as a signed-in user, returning the response and their
   * row.
   */
  async function updateUser(body: Record<string, unknown>) {
    const user = await signedInUser();
    const headers = new Headers(user.headers);
    headers.set('Content-Type', 'application/json');
    headers.set('Origin', env.APP_URL);
    const res = await app.request(
      '/api/auth/update-user',
      { body: JSON.stringify(body), headers, method: 'POST' },
      env,
    );
    const row = await db.query.user.findFirst({ where: eq(schema.user.id, user.id) });
    return { res, row };
  }

  it("doesn't let a user approve themselves", async () => {
    const { res, row } = await updateUser({ approvedAt: Date.now(), name: 'Sneaky' });
    expect({ approvedAt: row?.approvedAt, body: await res.json(), status: res.status }).toEqual({
      approvedAt: null,
      body: expect.objectContaining({ code: 'FIELD_NOT_ALLOWED' }),
      status: 400,
    });
  });

  it.each([
    {
      body: { image: 'https://evil.example/a.png', name: `  ${'x'.repeat(MAX_NAME_LENGTH + 50)}` },
      expected: { image: null, name: 'x'.repeat(MAX_NAME_LENGTH), status: 200 },
      name: 'trims an over-long name and drops the image',
    },
    {
      body: { name: { first: 'Sneaky' } },
      expected: { image: null, name: 'Test Member', status: 400 },
      name: "rejects a name that isn't text",
    },
  ])('$name', async ({ body, expected }) => {
    const { res, row } = await updateUser(body);
    expect({ image: row?.image, name: row?.name, status: res.status }).toEqual(expected);
  });

  it('extends a session that is more than a day old', async () => {
    const user = await signedInUser({ approvedAt: new Date() });
    // A 30-day session with one day left was created 29 days ago.
    await db
      .update(schema.session)
      .set({ expiresAt: new Date(Date.now() + day) })
      .where(eq(schema.session.userId, user.id));

    const res = await app.request('/api/me', { headers: user.headers }, env);
    expect(res.headers.getSetCookie().some((c) => c.includes('session_token'))).toBe(true);
  });
});

describe('coach profiles', () => {
  async function availabilityRequest(
    headers: Headers,
    body: unknown,
    path = '/api/me/coach-availability',
    method = 'POST',
  ) {
    const requestHeaders = new Headers(headers);
    requestHeaders.set('Content-Type', 'application/json');
    return app.request(path, { body: JSON.stringify(body), headers: requestHeaders, method }, env);
  }

  const futureSlot = () => {
    const startsAt = Math.ceil((Date.now() + 7 * day) / 900000) * 900000;
    return {
      endsAt: new Date(startsAt + 3600000).toISOString(),
      startsAt: new Date(startsAt).toISOString(),
    };
  };

  it('publishes availability on the full profile and limits removal to its owner', async () => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const other = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const member = await signedInUser({ approvedAt: new Date() });
    await saveProfile(coach.headers);
    const input = futureSlot();
    const created = await availabilityRequest(coach.headers, { ...input, coachId: other.id });
    expect(created.status).toBe(201);
    const slot = await created.json<{ coachId: string; id: string }>();
    expect(slot.coachId).toBe(coach.id);
    const detail = await app.request(`/api/coaches/${coach.id}`, { headers: member.headers }, env);
    expect(await detail.json()).toEqual({
      ...profile,
      availability: [expect.objectContaining({ ...input, id: slot.id })],
      id: coach.id,
    });
    expect((await availabilityRequest(member.headers, input)).status).toBe(403);
    expect(
      (await app.request('/api/me/coach-availability', { headers: member.headers }, env)).status,
    ).toBe(403);
    const path = `/api/me/coach-availability/${slot.id}`;
    const otherHeaders = new Headers(other.headers);
    otherHeaders.set('Origin', 'http://localhost');
    const coachHeaders = new Headers(coach.headers);
    coachHeaders.set('Origin', 'http://localhost');
    expect((await app.request(path, { headers: otherHeaders, method: 'DELETE' }, env)).status).toBe(
      404,
    );
    expect((await app.request(path, { headers: coachHeaders, method: 'DELETE' }, env)).status).toBe(
      204,
    );
    const own = await app.request('/api/me/coach-availability', { headers: coach.headers }, env);
    expect(await own.json()).toEqual([]);
  });

  it('rejects overlapping sessions but permits adjacent sessions and other coaches', async () => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const other = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const slot = futureSlot();
    expect((await availabilityRequest(coach.headers, slot)).status).toBe(201);
    expect((await availabilityRequest(coach.headers, slot)).status).toBe(409);
    expect((await availabilityRequest(other.headers, slot)).status).toBe(201);
    expect(
      (
        await availabilityRequest(coach.headers, {
          endsAt: new Date(new Date(slot.endsAt).getTime() + 3600000).toISOString(),
          startsAt: slot.endsAt,
        })
      ).status,
    ).toBe(201);
  });

  it('rejects past, reversed, equal and malformed session times', async () => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const slot = futureSlot();
    for (const invalid of [
      { endsAt: slot.endsAt, startsAt: new Date(Date.now() - day).toISOString() },
      { endsAt: slot.startsAt, startsAt: slot.endsAt },
      { endsAt: slot.startsAt, startsAt: slot.startsAt },
      { endsAt: slot.endsAt, startsAt: 'tomorrow' },
    ])
      expect((await availabilityRequest(coach.headers, invalid)).status).toBe(400);
  });

  it.each(Array.from({ length: 15 }, (_, index) => 30 + index * 15))(
    'accepts a %i-minute session',
    async (minutes) => {
      const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
      const slot = futureSlot();
      const res = await availabilityRequest(coach.headers, {
        endsAt: new Date(new Date(slot.startsAt).getTime() + minutes * 60000).toISOString(),
        startsAt: slot.startsAt,
      });
      expect(res.status).toBe(201);
    },
  );

  it.each([0, -15, 15, 29, 31, 44, 239, 241, 255])(
    'rejects a %i-minute session with a helpful message',
    async (minutes) => {
      const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
      const slot = futureSlot();
      const res = await availabilityRequest(coach.headers, {
        endsAt: new Date(new Date(slot.startsAt).getTime() + minutes * 60000).toISOString(),
        startsAt: slot.startsAt,
      });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: minutes <= 0 ? 'End time must be after start time.' : expect.any(String),
      });
      if (minutes === 0)
        expect(
          await db.query.coachAvailability.findFirst({
            where: eq(schema.coachAvailability.coachId, coach.id),
          }),
        ).toBeUndefined();
    },
  );

  it.each([60000, 1000, 1])('rejects times offset from a quarter-hour by %i ms', async (offset) => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const slot = futureSlot();
    const res = await availabilityRequest(coach.headers, {
      endsAt: new Date(new Date(slot.endsAt).getTime() + offset).toISOString(),
      startsAt: new Date(new Date(slot.startsAt).getTime() + offset).toISOString(),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.stringContaining('15-minute increments') });
  });

  it('protects full profiles when hidden, disabled or no longer a coach', async () => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const member = await signedInUser({ approvedAt: new Date() });
    const path = `/api/coaches/${coach.id}`;
    await saveProfile(coach.headers, { ...profile, isVisible: false });
    expect((await app.request(path, { headers: member.headers }, env)).status).toBe(404);
    await saveProfile(coach.headers);
    await db.update(schema.user).set({ roles: [] }).where(eq(schema.user.id, coach.id));
    expect((await app.request(path, { headers: member.headers }, env)).status).toBe(404);
    await db
      .update(schema.user)
      .set({ disabledAt: new Date(), roles: ['coach'] })
      .where(eq(schema.user.id, coach.id));
    expect((await app.request(path, { headers: member.headers }, env)).status).toBe(404);
    expect((await app.request(path, {}, env)).status).toBe(401);
  });

  const profile = {
    description: 'Batting and bowling coaching',
    isVisible: true,
    name: 'Club Coach',
    pricePerHourPence: 2550,
  };

  async function saveProfile(headers: Headers, body: unknown = profile) {
    const requestHeaders = new Headers(headers);
    requestHeaders.set('Content-Type', 'application/json');
    return app.request(
      '/api/me/coach-profile',
      {
        body: JSON.stringify(body),
        headers: requestHeaders,
        method: 'PUT',
      },
      env,
    );
  }

  it('lets coaches create and update only their own profile and members view it', async () => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const member = await signedInUser({ approvedAt: new Date() });
    const empty = await app.request('/api/me/coach-profile', { headers: coach.headers }, env);
    expect(await empty.json()).toBeNull();
    expect((await saveProfile(coach.headers)).status).toBe(200);
    const updated = { ...profile, name: 'Updated Coach' };
    expect(
      await (await saveProfile(coach.headers, { ...updated, userId: member.id })).json(),
    ).toEqual({ ...updated, id: coach.id });
    const list = await app.request('/api/coaches', { headers: member.headers }, env);
    expect(await list.json()).toContainEqual({ ...updated, id: coach.id });
    expect((await saveProfile(member.headers)).status).toBe(403);
    expect(
      (await app.request('/api/me/coach-profile', { headers: member.headers }, env)).status,
    ).toBe(403);
  });

  it('lets a coach hide and restore their profile without losing their details', async () => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const member = await signedInUser({ approvedAt: new Date() });
    for (const isVisible of [false, true]) {
      const saved = { ...profile, isVisible };
      expect((await saveProfile(coach.headers, saved)).status).toBe(200);
      const own = await app.request('/api/me/coach-profile', { headers: coach.headers }, env);
      expect(await own.json()).toEqual({ ...saved, id: coach.id });
      const list = await app.request('/api/coaches', { headers: member.headers }, env);
      const profiles = await list.json<{ id: string }[]>();
      expect(profiles.some(({ id }) => id === coach.id)).toBe(isVisible);
    }
  });

  it.each([
    { change: { roles: [] }, reason: 'coach role removed' },
    { change: { disabledAt: new Date() }, reason: 'account disabled' },
  ])('hides the profile and blocks editing when $reason', async ({ change }) => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const member = await signedInUser({ approvedAt: new Date() });
    await saveProfile(coach.headers);
    await db.update(schema.user).set(change).where(eq(schema.user.id, coach.id));
    const list = await app.request('/api/coaches', { headers: member.headers }, env);
    expect(await list.json()).not.toContainEqual(expect.objectContaining({ id: coach.id }));
    expect((await saveProfile(coach.headers)).status).toBe(403);
  });

  it('deletes the profile when its member is deleted', async () => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    await saveProfile(coach.headers);
    await db.delete(schema.user).where(eq(schema.user.id, coach.id));
    expect(
      await db.query.coachProfile.findFirst({ where: eq(schema.coachProfile.userId, coach.id) }),
    ).toBeUndefined();
  });

  it.each([
    { name: '  ' },
    { description: '' },
    { description: 'x'.repeat(5001) },
    { pricePerHourPence: -1 },
    { pricePerHourPence: 25.5 },
    { pricePerHourPence: '25' },
    { isVisible: 'false' },
  ])('rejects invalid profile fields: %j', async (invalid) => {
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    expect((await saveProfile(coach.headers, { ...profile, ...invalid })).status).toBe(400);
  });

  it('requires a session and active membership', async () => {
    expect((await app.request('/api/coaches', {}, env)).status).toBe(401);
    const pending = await signedInUser({ roles: ['coach'] });
    expect((await app.request('/api/coaches', { headers: pending.headers }, env)).status).toBe(403);
    expect((await saveProfile(pending.headers)).status).toBe(403);
  });
});

describe('dev sign-in', () => {
  const signIn = (bindings = env) =>
    app.request(
      '/api/dev/sign-in',
      { headers: { Origin: 'http://localhost' }, method: 'POST' },
      bindings,
    );

  /** Signs in through the dev route and returns the signed-in user from /api/me. */
  async function devSignIn() {
    const res = await signIn();
    expect(res.status).toBe(204);
    const setCookie = res.headers.getSetCookie()[0] ?? '';
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    expect(setCookie).toMatch(/Path=\//);
    const cookie = setCookie.split(';')[0] ?? '';
    return (await app.request('/api/me', { headers: { Cookie: cookie } }, env)).json();
  }

  it('creates the test account as a pending sign-up once, then signs in as it', async () => {
    const first = await devSignIn();
    expect([first, await devSignIn()]).toEqual([
      {
        email: DEV_EMAIL,
        id: expect.any(String),
        name: 'Test Member',
        roles: [],
        status: 'pending',
      },
      first,
    ]);
  });

  it("refuses when APP_URL isn't localhost", async () => {
    const res = await signIn({ ...env, APP_URL: 'https://app.example.com' });
    expect(res.status).toBe(404);
  });

  it('serializes competing booking requests, hides participants publicly, and reopens rejected slots', async () => {
    const saveCoachProfile = (headers: Headers) =>
      app.request(
        '/api/me/coach-profile',
        {
          body: JSON.stringify({
            description: 'Batting and bowling coaching',
            isVisible: true,
            name: 'Club Coach',
            pricePerHourPence: 2550,
          }),
          headers: new Headers([...headers, ['Content-Type', 'application/json']]),
          method: 'PUT',
        },
        env,
      );
    const startsAt = Math.ceil((Date.now() + 7 * day) / 900000) * 900000;
    const coach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const member = await signedInUser({ approvedAt: new Date() });
    const otherMember = await signedInUser({ approvedAt: new Date() });
    const outsider = await signedInUser({ approvedAt: new Date() });
    const otherCoach = await signedInUser({ approvedAt: new Date(), roles: ['coach'] });
    const bookingRequest = (headers: Headers) => {
      const requestHeaders = new Headers(headers);
      requestHeaders.set('Origin', 'http://localhost');
      requestHeaders.set('Content-Type', 'application/json');
      return app.request(path, { body: '{}', headers: requestHeaders, method: 'POST' }, env);
    };
    await saveCoachProfile(coach.headers);
    const slotHeaders = new Headers(coach.headers);
    slotHeaders.set('Content-Type', 'application/json');
    const slotResponse = await app.request(
      '/api/me/coach-availability',
      {
        body: JSON.stringify({
          endsAt: new Date(startsAt + 3600000).toISOString(),
          startsAt: new Date(startsAt).toISOString(),
        }),
        headers: slotHeaders,
        method: 'POST',
      },
      env,
    );
    const slot = await slotResponse.json<{ id: string }>();
    const path = `/api/coaches/${coach.id}/availability/${slot.id}/booking`;
    const [first, competing] = await Promise.all([
      bookingRequest(member.headers),
      bookingRequest(otherMember.headers),
    ]);
    expect([first.status, competing.status].sort()).toEqual([201, 409]);
    const booking =
      first.status === 201
        ? await first.json<{ id: string; status: string }>()
        : await competing.json<{ id: string; status: string }>();
    expect(booking.status).toBe('pending');

    const detail = await app.request(
      `/api/coaches/${coach.id}`,
      { headers: outsider.headers },
      env,
    );
    const detailJson = await detail.json<{
      availability: { id: string; isBooked: boolean; memberId?: string }[];
    }>();
    expect(detailJson.availability).toEqual([
      expect.objectContaining({ id: slot.id, isBooked: true }),
    ]);
    expect(detailJson.availability[0]).not.toHaveProperty('memberId');
    const incoming = await app.request(
      '/api/me/coach-bookings',
      { headers: outsider.headers },
      env,
    );
    expect(incoming.status).toBe(403);
    const ownIncoming = await app.request(
      '/api/me/coach-bookings',
      { headers: coach.headers },
      env,
    );
    expect(await ownIncoming.json()).toEqual([
      expect.objectContaining({ id: booking.id, memberName: 'Test Member', status: 'pending' }),
    ]);
    const protectedDeleteHeaders = new Headers(coach.headers);
    protectedDeleteHeaders.set('Origin', 'http://localhost');
    expect(
      (
        await app.request(
          `/api/me/coach-availability/${slot.id}`,
          { headers: protectedDeleteHeaders, method: 'DELETE' },
          env,
        )
      ).status,
    ).toBe(409);

    const unauthorizedHeaders = new Headers(outsider.headers);
    unauthorizedHeaders.set('Content-Type', 'application/json');
    unauthorizedHeaders.set('Origin', 'http://localhost');
    expect(
      (
        await app.request(
          `/api/me/coach-bookings/${booking.id}`,
          {
            body: JSON.stringify({ status: 'confirmed' }),
            headers: unauthorizedHeaders,
            method: 'PATCH',
          },
          env,
        )
      ).status,
    ).toBe(403);
    const otherCoachHeaders = new Headers(otherCoach.headers);
    otherCoachHeaders.set('Content-Type', 'application/json');
    otherCoachHeaders.set('Origin', 'http://localhost');
    expect(
      (
        await app.request(
          `/api/me/coach-bookings/${booking.id}`,
          {
            body: JSON.stringify({ status: 'confirmed' }),
            headers: otherCoachHeaders,
            method: 'PATCH',
          },
          env,
        )
      ).status,
    ).toBe(404);
    const decisionHeaders = new Headers(coach.headers);
    decisionHeaders.set('Content-Type', 'application/json');
    decisionHeaders.set('Origin', 'http://localhost');
    const rejected = await app.request(
      `/api/me/coach-bookings/${booking.id}`,
      { body: JSON.stringify({ status: 'rejected' }), headers: decisionHeaders, method: 'PATCH' },
      env,
    );
    expect(rejected.status).toBe(200);
    expect((await rejected.json<{ status: string }>()).status).toBe('rejected');
    const reopened = await bookingRequest(member.headers);
    expect(reopened.status).toBe(201);
    const reopenedBooking = await reopened.json<{ id: string; status: string }>();
    expect(reopenedBooking.status).toBe('pending');
    const confirmed = await app.request(
      `/api/me/coach-bookings/${reopenedBooking.id}`,
      {
        body: JSON.stringify({ status: 'confirmed' }),
        headers: decisionHeaders,
        method: 'PATCH',
      },
      env,
    );
    expect((await confirmed.json<{ status: string }>()).status).toBe('confirmed');
    expect((await bookingRequest(outsider.headers)).status).toBe(409);
    const bookedDetail = await app.request(
      `/api/coaches/${coach.id}`,
      { headers: outsider.headers },
      env,
    );
    const bookedJson = await bookedDetail.json<{
      availability: { id: string; isBooked: boolean; memberId?: string }[];
    }>();
    expect(bookedJson.availability[0]).toEqual({
      coachId: coach.id,
      endsAt: new Date(startsAt + 3600000).toISOString(),
      id: slot.id,
      isBooked: true,
      startsAt: new Date(startsAt).toISOString(),
    });
    expect(bookedJson.availability[0]).not.toHaveProperty('memberId');
  });
});
