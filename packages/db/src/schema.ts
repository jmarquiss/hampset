import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const createdAt = integer('created_at', { mode: 'timestamp_ms' })
  .notNull()
  .default(sql`(unixepoch() * 1000)`);
const updatedAt = integer('updated_at', { mode: 'timestamp_ms' })
  .notNull()
  .default(sql`(unixepoch() * 1000)`);

// ---- Better Auth tables (field keys must match Better Auth's model fields) ----

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  /** Set when an admin approves the sign-up; null while pending. */
  approvedAt: integer('approved_at', { mode: 'timestamp_ms' }),
  /** Set when an admin disables the member; null while they have access. */
  disabledAt: integer('disabled_at', { mode: 'timestamp_ms' }),
  /** Include this active member in daily admin approval reminder emails. */
  adminEmails: integer('admin_emails', { mode: 'boolean' }).notNull().default(false),
  /** Additive capabilities granted by an admin; kept separate from member access status. */
  roles: text('roles', { mode: 'json' }).$type<Role[]>().notNull().default([]),
  createdAt,
  updatedAt,
});

export const roles = ['coach'] as const;
export type Role = (typeof roles)[number];

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt,
    updatedAt,
  },
  (t) => [index('session_user_idx').on(t.userId)],
);

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('password'),
    createdAt,
    updatedAt,
  },
  (t) => [index('account_user_idx').on(t.userId)],
);

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    createdAt,
    updatedAt,
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

// ---- Club tables ----

export const coachProfile = sqliteTable('coach_profile', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull(),
  pricePerHourPence: integer('price_per_hour_pence').notNull(),
  isVisible: integer('is_visible', { mode: 'boolean' }).notNull().default(true),
  updatedAt,
});

export const auditActions = [
  'approve',
  'disable',
  'enable',
  'delete',
  'update-roles',
  'update-settings',
] as const;
export type AuditAction = (typeof auditActions)[number];

/** One admin action on a member. The target's email is copied so entries outlive the user. */
export const auditLog = sqliteTable('audit_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  actorEmail: text('actor_email').notNull(),
  action: text('action', { enum: auditActions }).notNull(),
  targetUserId: text('target_user_id').notNull(),
  targetEmail: text('target_email').notNull(),
  createdAt,
  changes: text('changes', { mode: 'json' }).$type<
    {
      after: boolean | string | string[];
      before: boolean | string | string[];
      field: 'adminEmails' | 'roles' | 'status';
    }[]
  >(),
});
export const coachAvailability = sqliteTable(
  'coach_availability',
  {
    id: text('id').primaryKey(),
    coachId: text('coach_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    startsAt: text('starts_at').notNull(),
    endsAt: text('ends_at').notNull(),
    createdAt,
  },
  (t) => [index('coach_availability_coach_start_idx').on(t.coachId, t.startsAt)],
);

export const bookingStatuses = ['pending', 'confirmed', 'rejected'] as const;

/** A member's request to book one coach availability slot. */
export const coachBooking = sqliteTable(
  'coach_booking',
  {
    id: text('id').primaryKey(),
    availabilityId: text('availability_id')
      .notNull()
      .references(() => coachAvailability.id, { onDelete: 'cascade' }),
    coachId: text('coach_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status', { enum: bookingStatuses }).notNull().default('pending'),
    active: integer('active').generatedAlwaysAs(
      sql`case when status in ('pending', 'confirmed') then 1 end`,
    ),
    createdAt,
    updatedAt,
  },
  (t) => [
    index('coach_booking_member_created_idx').on(t.memberId, t.createdAt),
    index('coach_booking_coach_created_idx').on(t.coachId, t.createdAt),
    // NULL allows multiple declined requests. The slot prefix also indexes cascade deletes.
    uniqueIndex('coach_booking_active_availability_unique').on(t.availabilityId, t.active),
  ],
);
