import type { User } from './types'

export const users: readonly User[] = [
  {
    id: 'usr_donna',
    name: 'Donna Leblanc',
    initials: 'DL',
    email: 'donna.l@olivelx.edu',
    program: 'Bachelor of Psychology Major',
    role: 'learner',
  },
  {
    id: 'usr_carl',
    name: 'Carl Winkel',
    initials: 'CW',
    email: 'carl.w@olivelx.edu',
    program: 'Bachelor of Psychology Major',
    role: 'learner',
  },
  {
    id: 'usr_anisha',
    name: 'Anisha Bowes',
    initials: 'AB',
    email: 'anisha.b@olivelx.edu',
    program: 'Bachelor of Sociology Major',
    role: 'learner',
  },
  {
    id: 'usr_maya',
    name: 'Maya Haddad',
    initials: 'MH',
    email: 'maya.h@olivelx.edu',
    program: '',
    role: 'educator',
  },
  {
    id: 'usr_tomas',
    name: 'Tomas Reyes',
    initials: 'TR',
    email: 'tomas.r@olivelx.edu',
    program: '',
    role: 'admin',
  },
]

/** The learner most demo data belongs to. */
export const CURRENT_USER_ID = 'usr_donna'
