import { getDb, schema, type MemberStatus } from '@club/db';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { app } from '../worker/index';

const db = getDb(env.DB);
const { privateKey, publicKey } = await generateKeyPair('RS256');
const adminEmail = 'admin@example.com';

beforeAll(async () => {
  // Exercise Access authentication rather than the local development bypass.
  vi.stubEnv('DEV', false);
  const jwk = { ...(await exportJWK(publicKey)), alg: 'RS256', kid: 'test' };
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === `${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`) {
      return Promise.resolve(Response.json({ keys: [jwk] }));
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
});

/** Signs an Access-style login token; override fields to make it invalid. */
function accessToken(
  opts: { aud?: string; email?: null | string; exp?: string; iss?: string; key?: CryptoKey } = {},
): Promise<string> {
  return new SignJWT(opts.email === null ? {} : { email: opts.email ?? adminEmail })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer(opts.iss ?? env.ACCESS_TEAM_DOMAIN)
    .setAudience(opts.aud ?? env.ACCESS_AUD)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '5m')
    .sign(opts.key ?? privateKey);
}

/**
 * Calls the admin API as a signed-in admin from the admin page itself (same Origin, as a browser
 * sends), returning the status and parsed JSON body.
 */
async function call(path: string, method = 'GET', body?: unknown) {
  const headers = {
    'Cf-Access-Jwt-Assertion': await accessToken(),
    'Content-Type': 'application/json',
    Origin: 'http://localhost',
  };
  const res = await app.request(
    `/api${path}`,
    { body: body === undefined ? undefined : JSON.stringify(body), headers, method },
    env,
  );
  const text = await res.text();
  return { body: text ? JSON.parse(text) : null, status: res.status };
}

const statusFields: Record<MemberStatus, { approvedAt?: Date; disabledAt?: Date }> = {
  active: { approvedAt: new Date() },
  disabled: { approvedAt: new Date(), disabledAt: new Date() },
  pending: {},
};

/** Inserts a user in the given status, with one session, as if they had signed in. */
async function addMember(status: MemberStatus) {
  const id = crypto.randomUUID();
  const email = `${id}@example.com`;
  await db.insert(schema.user).values({ email, id, name: 'Test Member', ...statusFields[status] });
  await db.insert(schema.session).values({
    expiresAt: new Date(Date.now() + 60_000),
    id: crypto.randomUUID(),
    token: crypto.randomUUID(),
    userId: id,
  });
  return { email, id };
}

/** Returns the member's current status from the list endpoint, or undefined once deleted. */
async function statusOf(id: string) {
  const members = (await call('/members')).body as { id: string; status: MemberStatus }[];
  return members.find((m) => m.id === id)?.status;
}

describe('OpenAPI document', () => {
  it('documents the protected routes and Access security scheme', async () => {
    const { body, status } = await call('/openapi.json');
    expect(status).toBe(200);
    expect(body).toMatchObject({
      components: {
        securitySchemes: {
          CloudflareAccess: {
            in: 'header',
            name: 'Cf-Access-Jwt-Assertion',
            type: 'apiKey',
          },
        },
      },
      security: [{ CloudflareAccess: [] }],
    });
    expect(body).toHaveProperty(['paths', '/api/members']);
    expect(body).toHaveProperty(['paths', '/api/audit']);
  });
});

describe('Cloudflare Access check', () => {
  it.each([
    { name: 'no token', status: 401, token: () => Promise.resolve(null) },
    { name: 'wrong audience', status: 401, token: () => accessToken({ aud: 'other-app' }) },
    {
      name: 'wrong issuer',
      status: 401,
      token: () => accessToken({ iss: 'https://evil.example' }),
    },
    { name: 'expired', status: 401, token: () => accessToken({ exp: '1 minute ago' }) },
    {
      name: 'signed by another key',
      status: 401,
      token: async () => accessToken({ key: (await generateKeyPair('RS256')).privateKey }),
    },
    { name: 'no email', status: 401, token: () => accessToken({ email: null }) },
    { name: 'valid token', status: 200, token: () => accessToken() },
  ])('$name → $status', async ({ status, token }) => {
    const value = await token();
    const headers: HeadersInit = value ? { 'Cf-Access-Jwt-Assertion': value } : {};
    const res = await app.request('/api/members', { headers }, env);
    expect(res.status).toBe(status);
  });
});

describe('member actions', () => {
  it('records pending status when re-enabling a rejected signup', async () => {
    const member = await addMember('pending');
    expect((await call(`/members/${member.id}/disable`, 'POST')).status).toBe(204);
    expect((await call(`/members/${member.id}/enable`, 'POST')).status).toBe(204);

    expect(await statusOf(member.id)).toBe('pending');
    const [latest] = (await call('/audit')).body;
    expect(latest).toMatchObject({
      action: 'enable',
      changes: [{ after: 'pending', before: 'disabled', field: 'status' }],
      targetUserId: member.id,
    });
  });

  it('logs role additions and removals, but not unchanged roles or missing members', async () => {
    const member = await addMember('active');
    for (const roles of [['coach'], ['coach', 'coach'], []]) {
      expect((await call(`/members/${member.id}/roles`, 'PUT', { roles })).status).toBe(204);
    }
    const audits = await db.query.auditLog.findMany({
      where: eq(schema.auditLog.targetUserId, member.id),
    });
    expect(audits).toHaveLength(2);
    expect(audits.map((entry) => entry.changes)).toEqual([
      [{ after: ['coach'], before: [], field: 'roles' }],
      [{ after: [], before: ['coach'], field: 'roles' }],
    ]);
    for (const entry of audits) {
      expect(entry).toMatchObject({
        action: 'update-roles',
        actorEmail: adminEmail,
        targetEmail: member.email,
        targetUserId: member.id,
      });
    }
    const saved = await db.query.user.findFirst({ where: eq(schema.user.id, member.id) });
    expect(saved?.roles).toEqual([]);
    expect((await call('/members/nope/roles', 'PUT', { roles: ['coach'] })).status).toBe(404);
    expect(
      await db.query.auditLog.findMany({ where: eq(schema.auditLog.targetUserId, 'nope') }),
    ).toEqual([]);
    expect((await call('/audit')).body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'update-roles', targetUserId: member.id }),
      ]),
    );
  });

  it('updates reminder preference without overwriting omitted settings and audits changed fields', async () => {
    const member = await addMember('active');
    expect((await call('/members')).body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ adminEmails: false, id: member.id, roles: [] }),
      ]),
    );

    expect((await call(`/members/${member.id}`, 'PATCH', { adminEmails: true })).status).toBe(204);
    let saved = await db.query.user.findFirst({ where: eq(schema.user.id, member.id) });
    expect(saved).toMatchObject({ adminEmails: true, roles: [] });

    expect((await call(`/members/${member.id}`, 'PATCH', { roles: ['coach'] })).status).toBe(204);
    saved = await db.query.user.findFirst({ where: eq(schema.user.id, member.id) });
    expect(saved).toMatchObject({ adminEmails: true, roles: ['coach'] });

    const audits = await db.query.auditLog.findMany({
      orderBy: (audit, { asc }) => asc(audit.id),
      where: eq(schema.auditLog.targetUserId, member.id),
    });
    expect(audits.map((entry) => entry.changes)).toEqual([
      [{ after: true, before: false, field: 'adminEmails' }],
      [{ after: ['coach'], before: [], field: 'roles' }],
    ]);
    expect((await call('/members')).body).toEqual(
      expect.arrayContaining([expect.objectContaining({ adminEmails: true, id: member.id })]),
    );
  });

  it('accepts combined settings but audits only fields that actually changed', async () => {
    const member = await addMember('active');
    expect(
      (await call(`/members/${member.id}`, 'PATCH', { adminEmails: true, roles: [] })).status,
    ).toBe(204);
    const [audit] = await db.query.auditLog.findMany({
      where: eq(schema.auditLog.targetUserId, member.id),
    });
    expect(audit?.changes).toEqual([{ after: true, before: false, field: 'adminEmails' }]);
    expect((await call(`/members/${member.id}`, 'PATCH', {})).status).toBe(400);
  });

  it.each([
    { after: 'active', audit: 'approve', from: 'pending', method: 'POST', path: '/approve' },
    { after: 'disabled', audit: 'disable', from: 'pending', method: 'POST', path: '/disable' },
    { after: 'disabled', audit: 'disable', from: 'active', method: 'POST', path: '/disable' },
    { after: 'active', audit: 'enable', from: 'disabled', method: 'POST', path: '/enable' },
    { after: undefined, audit: 'delete', from: 'disabled', method: 'DELETE', path: '' },
  ] as const)(
    '$method $path on a $from user → $audit',
    async ({ after, audit, from, method, path }) => {
      const member = await addMember(from);
      expect((await call(`/members/${member.id}${path}`, method)).status).toBe(204);

      const [latest] = (await call('/audit')).body;
      const sessions = await db.query.session.findMany({
        where: eq(schema.session.userId, member.id),
      });
      expect({ latest, sessions: sessions.length, status: await statusOf(member.id) }).toEqual({
        status: after,
        // Only deleting removes sessions; disabled users stay signed in but are refused access.
        latest: expect.objectContaining({
          action: audit,
          actorEmail: adminEmail,
          changes: [{ after: after ?? 'deleted', before: from, field: 'status' }],
          targetEmail: member.email,
          targetUserId: member.id,
        }),
        sessions: after ? 1 : 0,
      });
    },
  );

  it.each([
    { from: 'active', method: 'POST', path: '/approve' },
    { from: 'active', method: 'POST', path: '/enable' },
    { from: 'pending', method: 'DELETE', path: '' },
    { from: 'active', method: 'DELETE', path: '' },
  ] as const)('refuses $method $path on a $from user', async ({ from, method, path }) => {
    const member = await addMember(from);
    const res = await call(`/members/${member.id}${path}`, method);
    const audits = await db.query.auditLog.findMany({
      where: eq(schema.auditLog.targetUserId, member.id),
    });
    expect({ after: await statusOf(member.id), audits, status: res.status }).toEqual({
      after: from,
      audits: [],
      status: 409,
    });
  });

  it('refuses requests from another site', async () => {
    const member = await addMember('pending');
    const res = await app.request(
      `/api/members/${member.id}/approve`,
      {
        headers: { 'Cf-Access-Jwt-Assertion': await accessToken(), Origin: 'https://evil.example' },
        method: 'POST',
      },
      env,
    );
    expect({ after: await statusOf(member.id), status: res.status }).toEqual({
      after: 'pending',
      status: 403,
    });
  });

  it.each([
    { method: 'DELETE', path: '/members/nope' },
    { method: 'POST', path: '/members/nope/approve' },
  ])('$method $path → 404', async ({ method, path }) => {
    expect(await call(path, method)).toEqual({ body: { error: 'Member not found' }, status: 404 });
  });
});
