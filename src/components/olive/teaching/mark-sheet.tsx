import Link from 'next/link'
import { useFormatter } from 'next-intl'
import { ActionForm } from '@/components/olive/form/action-form'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { GradeItem } from '@/fixtures/types'
import { studentWorkHref } from '@/lib/routes'
import type { HandIn, MarkbookStudent } from '@/server/queries/teaching'
import { saveMarks } from '@/server/teaching/grading-actions'

function HandInCell({ work, name, href }: { work?: HandIn; name: string; href: string }) {
  const format = useFormatter()
  if (!work) return <span className="text-muted-foreground">Nothing yet</span>
  return (
    <span className="flex flex-col items-start gap-1">
      <Link href={href} className="font-bold text-primary-strong underline">
        Open work<span className="sr-only"> from {name}</span>
      </Link>
      <span className="text-xs whitespace-nowrap text-muted-foreground">
        {format.dateTime(new Date(work.submittedAt), 'deadline')}
      </span>
      <span className="flex gap-1">
        {work.isNew && <Badge variant="mint">To mark</Badge>}
        {work.isLate && <Badge variant="grey">Late</Badge>}
      </span>
    </span>
  )
}

/** One item's marks for the whole class, saved together. */
export function MarkSheet({
  courseId,
  item,
  students,
  handedIn,
}: {
  courseId: string
  item: GradeItem
  students: readonly MarkbookStudent[]
  /** Each student's latest hand-in, for an item that takes them. */
  handedIn?: Record<string, HandIn>
}) {
  // Each mark travels with the one this page was showing, which is how the
  // server tells a change from a row somebody else has since marked.
  const shown = Object.fromEntries(
    students.flatMap(({ userId, marks }) => [
      [`was:${userId}`, String(marks[item.id]?.points ?? '')],
      [`wasFeedback:${userId}`, marks[item.id]?.feedback ?? ''],
    ]),
  )
  return (
    <ActionForm
      action={saveMarks}
      hidden={{ courseId, itemId: item.id, ...shown }}
      submitLabel="Save marks"
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Student</TableHead>
            {handedIn && <TableHead>Handed in</TableHead>}
            <TableHead>Mark out of {item.pointsPossible}</TableHead>
            <TableHead>Feedback</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map(({ userId, name, marks }) => (
            <TableRow key={userId}>
              <TableCell className="font-semibold">{name}</TableCell>
              {handedIn && (
                <TableCell>
                  <HandInCell
                    work={handedIn[userId]}
                    name={name}
                    href={studentWorkHref(courseId, item.id, userId)}
                  />
                </TableCell>
              )}
              <TableCell>
                <Input
                  name={`mark:${userId}`}
                  aria-label={`Mark for ${name}`}
                  inputMode="decimal"
                  autoComplete="off"
                  defaultValue={marks[item.id]?.points}
                  className="w-24"
                />
              </TableCell>
              <TableCell>
                <Input
                  name={`feedback:${userId}`}
                  aria-label={`Feedback for ${name}`}
                  autoComplete="off"
                  maxLength={2000}
                  defaultValue={marks[item.id]?.feedback}
                  className="min-w-52"
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-xs text-muted-foreground">
        Leave a mark empty if there isn’t one. An empty mark doesn’t count as a zero.
      </p>
    </ActionForm>
  )
}
