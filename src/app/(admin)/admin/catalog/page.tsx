import Link from 'next/link'
import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { Field } from '@/components/olive/form/field'
import type { Term } from '@/fixtures/types'
import { addTerm, updateTerm } from '@/server/admin/term-actions'
import { requireRole } from '@/server/auth/current-user'
import { getTerms } from '@/server/queries/teaching'

function TermFields({ term }: { term?: Term }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Field
        label="Term name"
        name="name"
        maxLength={200}
        placeholder="Spring 2027"
        defaultValue={term?.name}
      />
      <Field label="First day" name="startsOn" type="date" defaultValue={term?.startsOn} />
      <Field label="Last day" name="endsOn" type="date" defaultValue={term?.endsOn} />
    </div>
  )
}

export default async function CatalogPage() {
  const user = await requireRole('admin')
  const terms = await getTerms(user.orgId)

  return (
    <>
      <h1 className="mb-1 text-[22px] font-extrabold tracking-tight">Catalog</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        The terms courses run in. Courses themselves are created and edited under{' '}
        <Link href="/teaching" className="font-bold text-primary-strong underline">
          Teaching
        </Link>
        .
      </p>
      {terms.length > 0 && (
        <ul role="list" className="mb-4 flex flex-col gap-3">
          {terms.map((term) => (
            <li key={term.id} className="rounded-lg bg-card p-5 shadow-card-lg">
              <h2 className="text-[15px] font-bold text-foreground">{term.name}</h2>
              <p className="mt-1 mb-3 text-xs text-muted-foreground">
                {term.startsOn} to {term.endsOn}
              </p>
              <Disclosure label="Edit" about={term.name}>
                <ActionForm
                  action={updateTerm}
                  hidden={{ termId: term.id }}
                  submitLabel="Save term"
                >
                  <TermFields term={term} />
                </ActionForm>
              </Disclosure>
            </li>
          ))}
        </ul>
      )}
      <section className="rounded-lg bg-card p-5 shadow-card-lg">
        <h2 className="mb-4 text-[15px] font-bold text-foreground">Add a term</h2>
        <ActionForm action={addTerm} submitLabel="Add term" adds>
          <TermFields />
        </ActionForm>
      </section>
    </>
  )
}
