import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { ACCOUNT_STATUSES } from '../../lib/account-status'
import { ROLES } from '../../lib/roles'
import { id, instant, orgId } from '../columns'

/** The authentication library reads and writes these as `Date`, not as ISO strings. */
const authDate = (name: string) => timestamp(name, { withTimezone: true })
const authCreatedAt = () => authDate('created_at').notNull().defaultNow()
const authUpdatedAt = () => authDate('updated_at').notNull().defaultNow()

/**
 * Everyone who can sign in. `role` is what a person may do across the
 * institution; what they are in one particular course is `enrollments.role`.
 */
export const users = pgTable(
  'users',
  {
    id: id('usr'),
    orgId: orgId(),
    name: text('name').notNull(),
    initials: text('initials').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    program: text('program').notNull().default(''),
    role: text('role', { enum: ROLES }).notNull().default('learner'),
    status: text('status', { enum: ACCOUNT_STATUSES }).notNull().default('active'),
    /** Up to `SEEN_EVERY_MINUTES` behind. Null for somebody who has never been. */
    lastSeenAt: instant('last_seen_at'),
    createdAt: authCreatedAt(),
    updatedAt: authUpdatedAt(),
  },
  (t) => [
    // Sign-in lowers what was typed before looking it up, so an address
    // stored with capitals could never be found again.
    uniqueIndex('users_email_unique').on(t.email),
    check('users_email_lowercase_check', sql`${t.email} = lower(${t.email})`),
    index('users_org_id_idx').on(t.orgId),
    check('users_role_check', sql`${t.role} in ('learner', 'educator', 'admin')`),
    check('users_status_check', sql`${t.status} in ('invited', 'active', 'deactivated')`),
  ],
)

/**
 * `sessions`, `accounts` and `verifications` are the authentication library's
 * own models. They reach their institution through `user_id` and carry no
 * `org_id` of their own.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: id('ses'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    expiresAt: authDate('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: authCreatedAt(),
    updatedAt: authUpdatedAt(),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)],
)

/** One way a user can prove who they are: a password today, an identity provider later. */
export const accounts = pgTable(
  'accounts',
  {
    id: id('acc'),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: authDate('access_token_expires_at'),
    refreshTokenExpiresAt: authDate('refresh_token_expires_at'),
    scope: text('scope'),
    /** A salted scrypt hash. Null for an account an identity provider vouches for. */
    password: text('password'),
    createdAt: authCreatedAt(),
    updatedAt: authUpdatedAt(),
  },
  (t) => [
    index('accounts_user_id_idx').on(t.userId),
    uniqueIndex('accounts_provider_account_unique').on(t.providerId, t.accountId),
  ],
)

export const verifications = pgTable(
  'verifications',
  {
    id: id('ver'),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: authDate('expires_at').notNull(),
    createdAt: authCreatedAt(),
    updatedAt: authUpdatedAt(),
  },
  (t) => [index('verifications_identifier_idx').on(t.identifier)],
)

/**
 * Recent sign-in attempts per email address, whether or not the address
 * belongs to anyone. The key is a digest, because people type passwords into
 * the wrong field.
 */
export const signInAttempts = pgTable('sign_in_attempts', {
  key: text('key').primaryKey(),
  attempts: integer('attempts').notNull(),
  windowStartedAt: instant('window_started_at').notNull(),
})
