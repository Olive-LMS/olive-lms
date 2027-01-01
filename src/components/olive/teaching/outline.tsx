import Link from 'next/link'
import { ActionForm } from '@/components/olive/form/action-form'
import { Disclosure } from '@/components/olive/form/disclosure'
import { CheckField, Field, SelectField } from '@/components/olive/form/field'
import { Icon } from '@/components/olive/icon'
import { LESSON_KIND_ICON } from '@/components/olive/lesson-kind-icon'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { materialHref } from '@/lib/routes'
import type { OutlineLesson, OutlineUnit } from '@/server/queries/teaching'
import {
  addLesson,
  addUnit,
  deleteLesson,
  deleteUnit,
  moveLesson,
  moveUnit,
  updateLesson,
  updateUnit,
} from '@/server/teaching/content-actions'
import { RowActions } from './row-actions'

const KIND_LABEL = {
  video: 'Video',
  reading: 'Reading',
  practice: 'Practice',
  quiz: 'Quiz',
} as const

function UnitFields({
  units,
  unit,
  timeZone,
}: {
  units: readonly OutlineUnit[]
  unit?: OutlineUnit
  timeZone: string
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Field label="Unit title" name="title" maxLength={200} defaultValue={unit?.title} />
      <SelectField
        label="Opens"
        name="release"
        defaultValue={unit?.release ?? 'immediate'}
        options={[
          { value: 'immediate', label: 'From the start' },
          { value: 'onDate', label: 'On a date' },
          ...units
            .filter((u) => u.id !== unit?.id)
            .map((u) => ({ value: `after:${u.id}`, label: `After unit ${u.ordinal}: ${u.title}` })),
        ]}
      />
      <Field
        label="Date (if it opens on one)"
        name="releaseOn"
        type="date"
        required={false}
        defaultValue={unit?.releaseOn}
        hint={`Opens at midnight, ${timeZone.replaceAll('_', ' ')} time.`}
      />
    </div>
  )
}

function LessonFields({ lesson }: { lesson?: OutlineLesson }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Lesson title" name="title" maxLength={200} defaultValue={lesson?.title} />
        <Field
          label="Subtitle (optional)"
          name="subtitle"
          maxLength={200}
          required={false}
          defaultValue={lesson?.subtitle}
        />
        <SelectField
          label="Kind"
          name="kind"
          defaultValue={lesson?.kind ?? 'reading'}
          options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <Field
          label="Length"
          name="length"
          defaultValue={lesson?.length ?? '10'}
          hint="Minutes, like 12, or 12:30."
        />
      </div>
      <CheckField
        label="Counts toward course progress"
        name="required"
        defaultChecked={lesson?.required ?? true}
      />
    </>
  )
}

function Lesson({
  courseId,
  lesson,
  isFirst,
  isLast,
}: {
  courseId: string
  lesson: OutlineLesson
  isFirst: boolean
  isLast: boolean
}) {
  const values = { courseId, lessonId: lesson.id }
  return (
    <li className="rounded-md bg-muted px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon
            name={LESSON_KIND_ICON[lesson.kind]}
            size={16}
            className="shrink-0 text-primary-strong"
            aria-hidden
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">
              {lesson.ordinal}. {lesson.title}
            </span>
            <span className="block text-xs text-muted-foreground">
              {KIND_LABEL[lesson.kind]} · {lesson.length}
              {!lesson.required && ' · Optional'}
            </span>
          </span>
        </div>
        <RowActions
          about={`lesson “${lesson.title}”`}
          values={values}
          move={moveLesson}
          remove={deleteLesson}
          isFirst={isFirst}
          isLast={isLast}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-start gap-2">
        <Button asChild size="sm" variant="mint">
          <Link href={materialHref(courseId, lesson.id)}>
            Material
            <span className="sr-only"> for lesson “{lesson.title}”</span>
          </Link>
        </Button>
        <Disclosure label="Edit" about={`lesson “${lesson.title}”`} className="open:w-full">
          <ActionForm action={updateLesson} hidden={values} submitLabel="Save lesson">
            <LessonFields lesson={lesson} />
          </ActionForm>
        </Disclosure>
      </div>
    </li>
  )
}

/** A course's units and lessons, each with everything that can be done to it. */
export function Outline({
  courseId,
  units,
  timeZone,
}: {
  courseId: string
  units: readonly OutlineUnit[]
  timeZone: string
}) {
  return (
    <>
      {units.length === 0 && (
        <p className="mb-4 rounded-lg bg-card px-6 py-10 text-center text-sm text-muted-foreground shadow-card-lg">
          No units yet. A unit groups the lessons students work through together.
        </p>
      )}
      <ol className="flex flex-col gap-4">
        {units.map((unit, i) => {
          const values = { courseId, unitId: unit.id }
          const about = `unit “${unit.title}”`
          return (
            <li key={unit.id} className="rounded-lg bg-card p-5 shadow-card-lg">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                  <h2 className="text-[15px] font-bold text-foreground">
                    Unit {unit.ordinal}: {unit.title}
                  </h2>
                  <Badge variant="grey">{unit.releaseLabel}</Badge>
                </div>
                <RowActions
                  about={about}
                  values={values}
                  move={moveUnit}
                  remove={deleteUnit}
                  isFirst={i === 0}
                  isLast={i === units.length - 1}
                />
              </div>
              {unit.lessons.length > 0 && (
                <ol className="mt-4 flex flex-col gap-2">
                  {unit.lessons.map((lesson, j) => (
                    <Lesson
                      key={lesson.id}
                      courseId={courseId}
                      lesson={lesson}
                      isFirst={j === 0}
                      isLast={j === unit.lessons.length - 1}
                    />
                  ))}
                </ol>
              )}
              <div className="mt-4 flex flex-col gap-2">
                <Disclosure label="Add a lesson" about={`to ${about}`}>
                  <ActionForm action={addLesson} hidden={values} submitLabel="Add lesson" adds>
                    <LessonFields />
                  </ActionForm>
                </Disclosure>
                <Disclosure label="Edit unit" about={`“${unit.title}”`}>
                  <ActionForm action={updateUnit} hidden={values} submitLabel="Save unit">
                    <UnitFields units={units} unit={unit} timeZone={timeZone} />
                  </ActionForm>
                </Disclosure>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="mt-4 rounded-lg bg-card p-5 shadow-card-lg">
        <h2 className="mb-4 text-[15px] font-bold text-foreground">Add a unit</h2>
        <ActionForm action={addUnit} hidden={{ courseId }} submitLabel="Add unit" adds>
          <UnitFields units={units} timeZone={timeZone} />
        </ActionForm>
      </div>
    </>
  )
}
