import { Fragment } from 'react'
import { useTranslations } from 'next-intl'
import { Badge } from '@/components/ui/badge'
import { CourseStart } from '@/components/olive/illustrations/course-start'
import { CourseSummit } from '@/components/olive/illustrations/course-summit'
import { cn } from '@/lib/utils'
import type { UnitState } from '@/server/derive/unit-state'
import type { ChainNode } from '@/server/queries/gradebook'

/**
 * Node fill per state, reusing `course-journey.tsx`'s colour rulings
 * exactly: `--olive` never sits behind a numeral (2.50:1 on white, 2.22:1 on
 * `--olive-pale` — under both the 4.5:1 text floor and the 3:1 non-text
 * floor a filled node's numeral has to clear), so `done` is `--primary`
 * (4.59:1) and `available` is `--primary-strong` (6.56:1) rather than the
 * design's literal `background`/`color: var(--olive)`. `current` is
 * `--pill-yellow` rather than the design's `#FFF7DC` fill with an
 * `--accent-yellow` border, for the same reason journey's `current` node
 * rejects that pair: `--card` is one of the tokens `.dark` redefines, so a
 * pale wash composited over it reads as a muddy yellow there, under navy
 * text with no contrast to speak of. `--pill-yellow` is brand-fixed and
 * self-contained, so it survives `.dark` unchanged with no `dark:` variant
 * anywhere in this file.
 *
 * Unlike the journey's node, no state here carries a border — the literal
 * design's own `border: 2px solid var(--olive-mint)` (default),
 * `var(--accent-yellow)` (current), and `var(--line)` (locked) would
 * reintroduce the exact brand-fixed-token-on-a-moving-surface problem the
 * fill substitutions above exist to avoid, for a ring that carries no text
 * of its own to fail a contrast floor over. A solid fill reads clearly
 * against this chain's own connectors without one.
 */
const NODE_STYLE: Record<UnitState, string> = {
  done: 'bg-primary text-primary-foreground',
  current: 'bg-pill-yellow text-pill-yellow-foreground',
  available: 'bg-accent text-primary-strong',
  locked: 'bg-muted text-muted-foreground-subtle',
}

/**
 * The 32px node. It always shows the unit's ordinal, in every state — the
 * one place this component does not mirror the journey's node exactly. The
 * design's own real markup (not just its CSS) settles this rather than
 * leaving it a guess: `GradesScreen`'s `progress-chain` renders every node,
 * done included, as `<div className="node done">{n}</div>` — a numeral, in
 * every state, never a checkmark or a lock. Swapping a done node's numeral
 * for a check the way the journey's roomier 44px node does would break
 * "reads left to right, unlike the journey which
 * climbs," which reads a rendered unit's own ordinal out of the first list
 * item as its proof of order — a done node with no numeral in the DOM at
 * all would have nothing for that assertion to find.
 */
function ChainNodeDot({ node }: { node: ChainNode }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold',
        NODE_STYLE[node.state],
      )}
    >
      {node.ordinal}
    </span>
  )
}

/**
 * A connector rule. `solid` means "bg-primary" (the design's plain `.ln`);
 * otherwise it is `.ln.dashed` (`border-dashed border-secondary`). The
 * design's own `.ln.dim` — a third, solid-but-pale variant — is not
 * reproduced: nothing in `GradesScreen`'s actual markup ever reaches for it,
 * every connector there is either the plain solid rule or the dashed one.
 * `border-secondary` reproduces the dashed rule's literal
 * `border-top: 2px dashed var(--olive-pale)` the same way `ScoreRing`'s
 * default border does: `--secondary` (`#8EDAB7`) is the exact hex of
 * `--olive-mint`, but is the token `.dark` redefines, so a segment ahead of
 * an unfinished unit does not stay a brand-fixed pale mint on a card that
 * has gone dark.
 */
function Connector({ solid }: { solid: boolean }) {
  return (
    <li
      aria-hidden="true"
      className={
        solid
          ? 'h-0.5 min-w-2 flex-1 bg-primary'
          : 'min-w-2 flex-1 border-t-2 border-dashed border-secondary'
      }
    />
  )
}

/**
 * The horizontal unit chain on the gradebook screen: a start flag on the
 * left, a summit on the right, one node per unit between them, and the
 * course's overall progress as a pill centred beneath. Unlike the journey,
 * units render in the order they're given — left to right, ordinal
 * ascending — because this chain reads across a page rather than climbing
 * up one; there is no `.reverse()` here.
 *
 * A connector is solid when the node (or, for the two connectors touching
 * the caps, the nearest real node) to its left is `done`, and dashed
 * otherwise. This is read directly off `GradesScreen`'s own markup rather
 * than guessed from its CSS: every `.ln` between two `done` nodes is solid,
 * so is the one connector leading out of the last `done` node into the
 * `current` one — progress reads as having reached the learner's current
 * position, not stopping one node short of it — and every connector after
 * that, including the one running into the summit cap, is dashed. The two
 * cap connectors extend the same rule to the two ends of the chain: solid
 * out of the start flag only if the first unit is already `done`, solid
 * into the summit only if the last one is.
 */
export function ProgressChain({
  nodes,
  progressPercent,
}: {
  nodes: readonly ChainNode[]
  progressPercent: number
}) {
  const common = useTranslations('common.unitState')
  const t = useTranslations('grades.chain')
  const first = nodes[0]
  const last = nodes[nodes.length - 1]

  return (
    <div>
      <div className="flex items-center gap-1">
        <CourseStart size={36} />
        <ul role="list" className="flex flex-1 items-center gap-1">
          <Connector solid={first?.state === 'done'} />
          {nodes.map((node, index) => (
            <Fragment key={node.id}>
              <li
                aria-label={t('unit', {
                  ordinal: node.ordinal,
                  title: node.title,
                  state: common(node.state),
                })}
              >
                <ChainNodeDot node={node} />
              </li>
              {index < nodes.length - 1 && <Connector solid={node.state === 'done'} />}
            </Fragment>
          ))}
          <Connector solid={last?.state === 'done'} />
        </ul>
        <CourseSummit size={32} />
      </div>
      <div className="mt-3 flex justify-center">
        <Badge variant="grey">{t('progress', { progress: progressPercent / 100 })}</Badge>
      </div>
    </div>
  )
}
