/**
 * Refuses a class or an inline style that names the left or the right of the
 * screen, where CSS has a name for the start or the end of the line.
 *
 * A page in Arabic or Hebrew starts at the right. What is written with a start
 * and an end turns round with it, and what is written with a left and a right
 * stays behind.
 *
 * It reads every string, wherever it is, because classes are kept in constants
 * and in `cva` as often as in `className`. A word of a sentence is not taken for
 * a class: `right-to-left` has no size after its dash.
 */

const SIZE = String.raw`(?=\d|\[|\(|(?:px|auto|full)$)`
const END_OF_NAME = '(?=-|$)'

const SIDE = { left: 'start', right: 'end', l: 's', r: 'e', tl: 'ss', tr: 'se', bl: 'es', br: 'ee' }

/** Each matches the whole of a class up to what is kept, with its side in the group. */
const PHYSICAL = [
  new RegExp(`^(?:scroll-)?[mp]([lr])-${SIZE}`),
  new RegExp(`^(left|right)-${SIZE}`),
  new RegExp(`^border-([lr])${END_OF_NAME}`),
  new RegExp(`^rounded-([lr]|[tb][lr])${END_OF_NAME}`),
  /^(?:text|float|clear)-(left|right)$/,
  new RegExp(`^slide-(?:in-from|out-to)-(left|right)${END_OF_NAME}`),
]

/** Styles whose names have a side in them, and what to write for each. */
const STYLES = {
  left: 'insetInlineStart',
  right: 'insetInlineEnd',
  marginLeft: 'marginInlineStart',
  marginRight: 'marginInlineEnd',
  paddingLeft: 'paddingInlineStart',
  paddingRight: 'paddingInlineEnd',
  borderLeft: 'borderInlineStart',
  borderRight: 'borderInlineEnd',
  borderTopLeftRadius: 'borderStartStartRadius',
  borderTopRightRadius: 'borderStartEndRadius',
  borderBottomLeftRadius: 'borderEndStartRadius',
  borderBottomRightRadius: 'borderEndEndRadius',
}

/**
 * `data-[side=left]:slide-in-from-right-2` is right as it is: a menu is told which
 * side of the screen it opened on, and comes from the other.
 */
const ON_A_KNOWN_SIDE = /(?:^|:)data-\[side=(?:left|right)\]:/

/** The class to write instead of `name`, or nothing when `name` has no side in it. */
function logical(name) {
  if (ON_A_KNOWN_SIDE.test(name)) return undefined
  // The variants end at the last colon outside brackets.
  const variants = /^(?:(?:[^:[\]()]|\[[^\]]*\]|\([^)]*\))+:)*/.exec(name)[0]
  const [, before, utility] = /^(!?-?)(.*)$/s.exec(name.slice(variants.length))
  for (const pattern of PHYSICAL) {
    const found = pattern.exec(utility)
    if (!found) continue
    const side = found[1]
    const at = found[0].lastIndexOf(side)
    // `left-4` is `start-4`, and `pl-4` is `ps-4`.
    const start = utility.slice(0, at) + SIDE[side]
    return variants + before + start + utility.slice(at + side.length)
  }
  return undefined
}

const isStyle = (node) => node?.type === 'JSXAttribute' && node.name.name === 'style'

/** @type {import('eslint').Rule.RuleModule} */
const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Lay screens out by the start and end of the line, not by left and right',
    },
    messages: {
      physical:
        'Write "{{instead}}" instead of "{{found}}", so that it changes sides where text reads from right to left. DESIGN.md says more under Layout.',
    },
    schema: [],
  },
  create(context) {
    const report = (node, found, instead) =>
      context.report({ node, messageId: 'physical', data: { found, instead } })

    function check(node, text) {
      for (const name of new Set(text.split(/\s+/))) {
        const instead = logical(name)
        if (instead) report(node, name, instead)
      }
    }

    return {
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value)
      },
      TemplateElement(node) {
        check(node, node.value.cooked ?? '')
      },
      'JSXAttribute[name.name="style"] Property'(node) {
        // Only the styles themselves, and not what is inside a value of one.
        let holder = node.parent
        while (holder && !isStyle(holder) && holder.type !== 'Property') holder = holder.parent
        if (!isStyle(holder)) return
        const name = node.key.name ?? node.key.value
        if (Object.hasOwn(STYLES, name)) report(node, name, STYLES[name])
        const { value } = node
        if (name === 'textAlign' && (value.value === 'left' || value.value === 'right')) {
          report(node, value.value, SIDE[value.value])
        }
      },
    }
  },
}

export default rule
