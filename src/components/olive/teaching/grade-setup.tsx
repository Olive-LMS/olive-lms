import { ActionButton } from '@/components/olive/form/action-button'
import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { Field, SelectField } from '@/components/olive/form/field'
import type { GradeCategory, GradeItem } from '@/fixtures/types'
import { dayOf } from '@/lib/zoned-time'
import {
  addCategory,
  addItem,
  deleteCategory,
  deleteItem,
  updateCategory,
  updateItem,
} from '@/server/teaching/grading-actions'

function CategoryFields({ category }: { category?: GradeCategory }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field
        label="Category name"
        name="name"
        maxLength={200}
        placeholder="Assignments"
        defaultValue={category?.name}
      />
      <Field label="Weight (%)" name="weight" inputMode="decimal" defaultValue={category?.weight} />
    </div>
  )
}

function ItemFields({
  categories,
  item,
  timeZone,
}: {
  categories: readonly GradeCategory[]
  item?: GradeItem
  timeZone: string
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Field
        label="Item name"
        name="name"
        maxLength={200}
        placeholder="Essay 1"
        defaultValue={item?.name}
      />
      <SelectField
        label="Category"
        name="categoryId"
        defaultValue={item?.categoryId}
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
      />
      <Field
        label="Points"
        name="points"
        inputMode="decimal"
        defaultValue={item?.pointsPossible ?? 100}
      />
      <Field
        label="Due"
        name="due"
        type="date"
        defaultValue={item && dayOf(item.dueAt, timeZone)}
      />
    </div>
  )
}

/** Decimal weights such as 33.3 add up with a floating-point tail nobody should read. */
const tidy = (n: number) => Math.round(n * 100) / 100

/** What a course is graded on: weighted categories, and the items in each. */
export function GradeSetup({
  courseId,
  categories,
  items,
  timeZone,
}: {
  courseId: string
  categories: readonly GradeCategory[]
  items: readonly GradeItem[]
  timeZone: string
}) {
  const total = tidy(categories.reduce((sum, c) => sum + c.weight, 0))
  return (
    <section className="rounded-lg bg-card p-5 shadow-card-lg">
      <h2 className="text-[15px] font-bold text-foreground">What counts</h2>
      <p className="mt-1 mb-4 text-xs text-muted-foreground">
        {categories.length === 0
          ? 'Add a category first, such as Assignments or Exams.'
          : `Weights add up to ${total}%.`}
        {categories.length > 0 &&
          total !== 100 &&
          ' They are scaled to 100% when grades are worked out.'}
      </p>
      <ul role="list" className="flex flex-col gap-3">
        {categories.map((category) => (
          <li key={category.id} className="rounded-md bg-muted px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">
                {category.name} · {category.weight}%
              </h3>
              <ActionButton
                action={deleteCategory}
                values={{ courseId, categoryId: category.id }}
                confirm={`Delete the category “${category.name}”?`}
                variant="ghost"
                size="sm"
                aria-label={`Delete category “${category.name}”`}
              >
                Delete
              </ActionButton>
            </div>
            <Disclosure label="Edit" about={`category “${category.name}”`} className="mt-1">
              <ActionForm
                action={updateCategory}
                hidden={{ courseId, categoryId: category.id }}
                submitLabel="Save category"
              >
                <CategoryFields category={category} />
              </ActionForm>
            </Disclosure>
            <ul role="list" className="mt-3 flex flex-col gap-2">
              {items
                .filter((item) => item.categoryId === category.id)
                .map((item) => (
                  <li key={item.id} className="rounded-sm bg-card px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm text-foreground">
                        {item.name}
                        <span className="block text-xs text-muted-foreground">
                          {item.pointsPossible} points · due {dayOf(item.dueAt, timeZone)}
                        </span>
                      </span>
                      <ActionButton
                        action={deleteItem}
                        values={{ courseId, itemId: item.id }}
                        confirm={`Delete “${item.name}”?`}
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete “${item.name}”`}
                      >
                        Delete
                      </ActionButton>
                    </div>
                    <Disclosure label="Edit" about={`“${item.name}”`} className="mt-1">
                      <ActionForm
                        action={updateItem}
                        hidden={{ courseId, itemId: item.id }}
                        submitLabel="Save item"
                      >
                        <ItemFields categories={categories} item={item} timeZone={timeZone} />
                      </ActionForm>
                    </Disclosure>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-col gap-2">
        {categories.length > 0 && (
          <Disclosure label="Add an item">
            <ActionForm action={addItem} hidden={{ courseId }} submitLabel="Add item" adds>
              <ItemFields categories={categories} timeZone={timeZone} />
            </ActionForm>
          </Disclosure>
        )}
        <Disclosure label="Add a category">
          <ActionForm action={addCategory} hidden={{ courseId }} submitLabel="Add category" adds>
            <CategoryFields />
          </ActionForm>
        </Disclosure>
      </div>
    </section>
  )
}
