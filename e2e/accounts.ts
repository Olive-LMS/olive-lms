/** Demo accounts, by the role they are signed in for. The password is `DEMO_PASSWORD`. */
export const ACCOUNTS = {
  learner: 'donna.l@olivelx.edu',
  /** For tests that change what a learner has done, which `learner`'s screens are read for. */
  classmate: 'carl.w@olivelx.edu',
  educator: 'maya.h@olivelx.edu',
  admin: 'tomas.r@olivelx.edu',
} as const

export type Account = keyof typeof ACCOUNTS

export const PASSWORD = 'olive-demo-password'

/** Where a signed-in browser state is kept between tests. */
export const stateFor = (account: Account) => `e2e/.auth/${account}.json`

export const SIGNED_OUT = { cookies: [], origins: [] }
