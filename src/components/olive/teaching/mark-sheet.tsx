import { ActionForm } from '@/components/olive/form/action-form'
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
import type { MarkbookStudent } from '@/server/queries/teaching'
import { saveMarks } from '@/server/teaching/grading-actions'

/** One item's marks for the whole class, saved together. */
export function MarkSheet({
  courseId,
  item,
  students,
}: {
  courseId: string
  item: GradeItem
  students: readonly MarkbookStudent[]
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
            <TableHead>Mark out of {item.pointsPossible}</TableHead>
            <TableHead>Feedback</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map(({ userId, name, marks }) => (
            <TableRow key={userId}>
              <TableCell className="font-semibold">{name}</TableCell>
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
