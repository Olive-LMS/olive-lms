import { eq } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { organizations, type Organization } from '@/db/schema'

export type InstitutionSettings = Pick<Organization, 'locale' | 'timeZone'>

/** How one institution reads and keeps time. */
export async function getInstitutionSettings(orgId: string): Promise<InstitutionSettings> {
  const [settings] = await getDb()
    .select({ locale: organizations.locale, timeZone: organizations.timeZone })
    .from(organizations)
    .where(eq(organizations.id, orgId))
  return settings!
}
