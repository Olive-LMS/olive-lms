import type { User } from './types'

export const users: readonly User[] = [
  {
    id: 'usr_donna',
    name: 'Donna Leblanc',
    initials: 'DL',
    email: 'donna.l@olivelx.edu',
    program: 'Bachelor of Psychology Major',
  },
  {
    id: 'usr_carl',
    name: 'Carl Winkel',
    initials: 'CW',
    email: 'carl.w@olivelx.edu',
    program: 'Bachelor of Psychology Major',
  },
  {
    id: 'usr_anisha',
    name: 'Anisha Bowes',
    initials: 'AB',
    email: 'anisha.b@olivelx.edu',
    program: 'Bachelor of Sociology Major',
  },
]

/**
 * The learner every screen renders for. There is no session yet, so queries
 * take a user id and the pages pass this one. Introducing real sessions
 * changes the caller, not the query.
 */
export const CURRENT_USER_ID = 'usr_donna'
