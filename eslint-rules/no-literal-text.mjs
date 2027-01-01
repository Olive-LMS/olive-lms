/**
 * Rejects interface text written in the code rather than in `src/i18n/messages`.
 *
 * A string is interface text when it is one of these, looked at through `?:`,
 * `&&`, `||`, `??` and type assertions:
 *
 * 1. it is drawn: the text or a string child of an element, and has a letter;
 * 2. it fills something whose name says a person reads it (`SPOKEN`), and has a
 *    letter;
 * 3. wherever else it is, it reads like a sentence or a heading (`PROSE`).
 *
 * A string that `satisfies MessageKey` is a key rather than text, which the type
 * check proves.
 *
 * The third is a guess, which is why it is narrow: a class list is several
 * lower-case words too. What it misses, the browser test that draws every screen
 * in a pseudo-locale finds.
 */

/** Attributes, properties, variables and functions whose strings are read or heard. */
const SPOKEN = new Set([
  'about',
  'alert',
  'alt',
  'ariaLabel',
  'aria-description',
  'aria-label',
  'aria-placeholder',
  'aria-roledescription',
  'aria-valuetext',
  'body',
  'caption',
  'confirm',
  'containerAriaLabel',
  'description',
  'error',
  'heading',
  'hint',
  'label',
  'message',
  'placeholder',
  'prompt',
  'refuse',
  'saved',
  'submitLabel',
  'subtitle',
  'title',
])

/** Attributes, properties and functions whose strings are never text, however they read. */
const SILENT = new Set([
  'className',
  'classNames',
  'cn',
  'console',
  'cva',
  'displayName',
  'Error',
  'unicodeRange',
])

const LETTER = /\p{L}/u

/** `Unit 5`, `Save`; `nothing here yet.`; and after a value, `0, has an event`. */
const PROSE = /^\p{Lu}\p{Ll}|\p{L} .*[.!?…]$|^0, \p{L}/u

const nameOf = (node) => {
  switch (node?.type) {
    case 'Identifier':
    case 'JSXIdentifier':
      return node.name
    case 'Literal':
      return String(node.value)
    case 'MemberExpression':
      return nameOf(node.object) === 'console' ? 'console' : nameOf(node.property)
    default:
      return undefined
  }
}

const SEEN_THROUGH = new Set([
  'ConditionalExpression',
  'LogicalExpression',
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
])

/** Whether `node` is `… satisfies MessageKey`. */
const isKey = (node) =>
  node.type === 'TSSatisfiesExpression' && nameOf(node.typeAnnotation.typeName) === 'MessageKey'

/** Whether `child` names a thing in the code, and so is not a value at all. */
function isCode(parent, child) {
  switch (parent.type) {
    case 'ImportDeclaration':
    case 'ExportNamedDeclaration':
    case 'ExportAllDeclaration':
    case 'ImportExpression':
    case 'TSLiteralType':
    case 'TSImportType':
    case 'TSExternalModuleReference':
    case 'ExpressionStatement':
    case 'SwitchCase':
      return true
    case 'BinaryExpression':
      return parent.operator !== '+'
    case 'MemberExpression':
      return parent.property === child
    case 'Property':
    case 'PropertyDefinition':
    case 'TSPropertySignature':
      return parent.key === child
    case 'ConditionalExpression':
      return parent.test === child
    default:
      return false
  }
}

/** The name of what a string fills: an attribute, a property, a variable, or a call it is given to. */
function filled(parent, child) {
  switch (parent.type) {
    case 'JSXAttribute':
      return nameOf(parent.name)
    case 'Property':
    case 'PropertyDefinition':
      return nameOf(parent.key)
    case 'VariableDeclarator':
      return nameOf(parent.id)
    case 'AssignmentPattern':
    case 'AssignmentExpression':
      return nameOf(parent.left)
    case 'CallExpression':
    case 'NewExpression':
      return parent.callee === child ? undefined : nameOf(parent.callee)
    default:
      return undefined
  }
}

/** Whether `node` is part of an object or a list that as a whole fills something silent. */
function isInSilence(node) {
  while (node.type === 'Property' || node.type === 'ArrayExpression') {
    const whole = node.type === 'Property' ? node.parent : node
    const holder =
      whole.parent.type === 'JSXExpressionContainer' ? whole.parent.parent : whole.parent
    if (SILENT.has(filled(holder, whole))) return true
    node = holder
  }
  return false
}

const isElement = (node) => node.type === 'JSXElement' || node.type === 'JSXFragment'

/** @type {import('eslint').Rule.RuleModule} */
const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep interface text in the message catalogue' },
    messages: {
      literal:
        'Interface text belongs in the message catalogue. Put "{{text}}" in src/i18n/messages/en and read it with useTranslations or getTranslations.',
    },
    schema: [],
  },
  create(context) {
    const report = (node, text) =>
      context.report({ node, messageId: 'literal', data: { text: text.trim().slice(0, 60) } })

    function check(node, text) {
      if (!LETTER.test(text)) return
      let child = node
      let { parent } = node
      for (;;) {
        if (isKey(parent) || isCode(parent, child)) return
        if (parent.type === 'JSXExpressionContainer') {
          if (isElement(parent.parent)) return report(node, text)
        } else if (!SEEN_THROUGH.has(parent.type) && parent.type !== 'BinaryExpression') {
          break
        }
        child = parent
        parent = parent.parent
      }
      const name = filled(parent, child)
      if (SILENT.has(name) || isInSilence(parent)) return
      if (SPOKEN.has(name) || PROSE.test(text)) report(node, text)
    }

    return {
      JSXText(node) {
        if (LETTER.test(node.value)) report(node, node.value)
      },
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value)
      },
      TemplateLiteral(node) {
        // `${n} courses` reads as `0 courses`: something stands where a value goes.
        check(node, node.quasis.map((quasi) => quasi.value.cooked ?? '').join('0'))
      },
    }
  },
}

export default rule
