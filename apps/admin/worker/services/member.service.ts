import type { BatchItem } from 'drizzle-orm/batch';

import { getDb, memberStatus, schema, statusIs, type DB, type MemberStatus } from '@club/db';
import { and, eq, ne, or, sql, type SQL } from 'drizzle-orm';

import type { Member, MemberAction, MemberSettings } from '../schemas/member.schema';

const { auditLog, user } = schema;

/**
 * What an admin can do to a member: the statuses it's allowed from, and the change. Rejecting a
 * sign-up is `disable`, so the person can't simply sign up again; `delete` is only for disabled
 * users and cascades to their sessions and linked Google account.
 */
const actions: Record<
  'delete' | MemberAction,
  { from: MemberStatus[]; run: (db: DB, where: SQL) => BatchItem<'sqlite'> }
> = {
  approve: {
    from: ['pending'],
    run: (db, where) =>
      db.update(user).set({ approvedAt: new Date() }).where(where).returning({ id: user.id }),
  },
  delete: {
    from: ['disabled'],
    run: (db, where) => db.delete(user).where(where).returning({ id: user.id }),
  },
  disable: {
    from: ['pending', 'active'],
    run: (db, where) =>
      db.update(user).set({ disabledAt: new Date() }).where(where).returning({ id: user.id }),
  },
  enable: {
    from: ['disabled'],
    run: (db, where) =>
      db.update(user).set({ disabledAt: null }).where(where).returning({ id: user.id }),
  },
};

export async function listMembers(database: D1Database): Promise<Member[]> {
  const users = await getDb(database).query.user.findMany({
    columns: {
      adminEmails: true,
      approvedAt: true,
      createdAt: true,
      disabledAt: true,
      email: true,
      id: true,
      name: true,
      roles: true,
    },
    orderBy: (user, { asc }) => asc(user.createdAt),
  });

  return users.map(({ approvedAt, createdAt, disabledAt, ...rest }) => ({
    ...rest,
    createdAt: createdAt.toISOString(),
    status: memberStatus({ approvedAt, disabledAt }),
  }));
}

export async function updateMemberRoles(
  database: D1Database,
  id: string,
  submittedRoles: Member['roles'],
  actorEmail: string,
) {
  return updateMemberSettings(database, id, { roles: submittedRoles }, actorEmail, 'update-roles');
}

/** Updates only supplied member settings and records their before/after values atomically. */
export async function updateMemberSettings(
  database: D1Database,
  id: string,
  settings: MemberSettings,
  actorEmail: string,
  action: 'update-roles' | 'update-settings' = 'update-settings',
) {
  const db = getDb(database);
  const roles = settings.roles ? [...new Set(settings.roles)].sort() : undefined;
  const target = eq(user.id, id);
  const changedFields: SQL[] = [];
  const changeJson: SQL[] = [];
  const updates: Partial<typeof user.$inferInsert> = { updatedAt: new Date() };

  if (roles !== undefined) {
    const rolesChanged = sql`(
      exists (select value from json_each(${user.roles}) except select value from json_each(${JSON.stringify(roles)}))
      or exists (select value from json_each(${JSON.stringify(roles)}) except select value from json_each(${user.roles}))
    )`;
    changedFields.push(rolesChanged);
    changeJson.push(
      sql`case when ${rolesChanged} then json_object('field', 'roles', 'before', json(${user.roles}), 'after', json(${JSON.stringify(roles)})) end`,
    );
    updates.roles = roles;
  }

  if (settings.adminEmails !== undefined) {
    const adminEmailsChanged = ne(user.adminEmails, settings.adminEmails);
    changedFields.push(adminEmailsChanged);
    changeJson.push(
      sql`case when ${adminEmailsChanged} then json_object('field', 'adminEmails', 'before', json(case when ${user.adminEmails} then 'true' else 'false' end), 'after', json(case when ${settings.adminEmails} then 'true' else 'false' end)) end`,
    );
    updates.adminEmails = settings.adminEmails;
  }

  const changed = and(target, changedFields.length ? or(...changedFields) : sql`0`);
  if (changeJson.length === 0) return false;
  const results = await db.batch([
    db.insert(auditLog).select(
      db
        /* eslint-disable perfectionist/sort-objects -- must match the table's column order */
        .select({
          id: sql<number>`null`.as('id'),
          actorEmail: sql<string>`${actorEmail}`.as('actor_email'),
          action: sql<schema.AuditAction>`${action}`.as('action'),
          targetUserId: user.id,
          targetEmail: user.email,
          createdAt: sql<Date>`${Date.now()}`.as('created_at'),
          changes: sql`
            (select json_group_array(json(value)) from json_each(
              json_array(${sql.join(changeJson, sql`, `)})
            ) where type = 'object')
          `.as('changes'),
        })
        /* eslint-enable perfectionist/sort-objects */
        .from(user)
        .where(changed),
    ),
    db.update(user).set(updates).where(target).returning({ id: user.id }),
  ]);

  return results[1].length > 0;
}

export type MemberActionResult =
  | { currentStatus: ReturnType<typeof memberStatus>; kind: 'conflict' }
  | { kind: 'not-found' }
  | { kind: 'updated' };

/** Applies the state change and its audit record in a single database batch. */
export async function applyMemberAction(
  database: D1Database,
  { action, actorEmail, id }: { action: 'delete' | MemberAction; actorEmail: string; id: string },
): Promise<MemberActionResult> {
  const db = getDb(database);
  const { from, run } = actions[action];
  const target = and(eq(user.id, id), or(...from.map(statusIs))) ?? sql`0`;
  const after =
    action === 'enable'
      ? sql`case when ${user.approvedAt} is not null then 'active' else 'pending' end`
      : sql`${action === 'delete' ? 'deleted' : action === 'disable' ? 'disabled' : 'active'}`;
  const results: unknown[] = await db.batch([
    db.insert(auditLog).select(
      db
        /* eslint-disable perfectionist/sort-objects -- must match the table's column order */
        .select({
          id: sql<number>`null`.as('id'),
          actorEmail: sql<string>`${actorEmail}`.as('actor_email'),
          action: sql<schema.AuditAction>`${action}`.as('action'),
          targetUserId: user.id,
          targetEmail: user.email,
          createdAt: sql<Date>`${Date.now()}`.as('created_at'),
          changes: sql`json_array(json_object('field', 'status', 'before',
            case when ${user.disabledAt} is not null then 'disabled'
              when ${user.approvedAt} is not null then 'active' else 'pending' end,
            'after', ${after}))`.as('changes'),
        })
        /* eslint-enable perfectionist/sort-objects */
        .from(user)
        .where(target),
    ),
    run(db, target),
  ]);

  if ((results[1] as unknown[]).length > 0) return { kind: 'updated' };

  const member = await db.query.user.findFirst({ where: eq(user.id, id) });
  if (!member) return { kind: 'not-found' };
  return { currentStatus: memberStatus(member), kind: 'conflict' };
}
