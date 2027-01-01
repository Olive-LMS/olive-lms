import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { nextCookies } from 'better-auth/next-js'
import { eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { accounts, sessions, users, verifications } from '@/db/schema'
import { ACCOUNT_STATUSES, maySignIn } from '@/lib/account-status'
import { getEnv } from '@/lib/env'
import { PASSWORD_MAX, PASSWORD_MIN } from '@/lib/password'
import { ROLES } from '@/lib/roles'

const DAY_SECONDS = 24 * 60 * 60

function createAuth() {
  const env = getEnv()
  return betterAuth({
    baseURL: env.APP_URL,
    secret: env.AUTH_SECRET,
    telemetry: { enabled: false },
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema: { user: users, session: sessions, account: accounts, verification: verifications },
    }),
    // The columns generate their own prefixed ids.
    advanced: { database: { generateId: false } },
    emailAndPassword: {
      enabled: true,
      // Accounts are given out by the institution, never self-registered.
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
    },
    session: {
      expiresIn: 14 * DAY_SECONDS,
      // Extending a session means writing a cookie, and a page render cannot.
      // A refresh there would lengthen the row and leave the cookie behind.
      disableSessionRefresh: true,
    },
    user: {
      additionalFields: {
        orgId: { type: 'string', required: true, input: false },
        initials: { type: 'string', required: true, input: false },
        program: { type: 'string', required: true, input: false },
        role: { type: [...ROLES], required: true, input: false },
        status: { type: [...ACCOUNT_STATUSES], required: true, input: false },
        lastSeenAt: { type: 'string', required: false, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Every way in makes a session, so this holds for all of them. It runs
          // once the password has been checked, and the library answers a refusal
          // here with the status it gives a wrong password.
          before: async ({ userId }) => {
            const [person] = await getDb()
              .select({ status: users.status })
              .from(users)
              .where(eq(users.id, userId))
            return person !== undefined && maySignIn(person.status)
          },
        },
      },
    },
    // Last, because it copies the cookies the others set onto the response.
    plugins: [nextCookies()],
  })
}

let auth: ReturnType<typeof createAuth> | undefined

/**
 * The authentication library, configured on first use so that importing a page
 * needs neither an environment nor a database.
 *
 * Its HTTP routes are not mounted. The application calls it on the server
 * only, from `actions.ts` and `current-user.ts`, which leaves no second way in
 * that skips the sign-in throttle.
 */
export function getAuth(): ReturnType<typeof createAuth> {
  auth ??= createAuth()
  return auth
}
