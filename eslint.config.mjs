import { FlatCompat } from '@eslint/eslintrc'
import noLiteralText from './eslint-rules/no-literal-text.mjs'
import noPhysicalDirection from './eslint-rules/no-physical-direction.mjs'

const compat = new FlatCompat({ baseDirectory: import.meta.dirname })

const olive = {
  rules: { 'no-literal-text': noLiteralText, 'no-physical-direction': noPhysicalDirection },
}

export default [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    // `next lint` only ever scanned app/pages/components/lib/src; now that `lint`
    // runs the eslint CLI directly, restore that scope explicitly so the
    // Next-generated next-env.d.ts stays out of it. `eslint.config.mjs` itself
    // must stay un-ignored: `next build` detects the Next plugin by asking
    // ESLint for the config that applies to this very file, which returns
    // nothing for an ignored file and makes the build wrongly warn that the
    // plugin is missing.
    ignores: [
      '.next/**',
      'node_modules/**',
      'src/db/migrations/**',
      'playwright-report/**',
      // Can hold other checkouts of this repository.
      '.claude/**',
      'next-env.d.ts',
    ],
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Everything that draws a screen or writes a sentence for one.
    files: [
      'src/app/**/*.{ts,tsx}',
      'src/components/**/*.{ts,tsx}',
      'src/lib/**/*.ts',
      'src/server/{derive,learning,operations,queries}/**/*.ts',
      'src/server/form.ts',
    ],
    ignores: [
      '**/*.test.{ts,tsx}',
      // Not in the catalogue yet: teaching, administration, signing in.
      'src/app/\\(teach\\)/**',
      'src/app/\\(admin\\)/**',
      'src/app/\\(auth\\)/**',
      'src/components/olive/teaching/**',
      'src/components/olive/auth/**',
      'src/server/queries/teaching.ts',
      // Shows components to whoever works on them, and no reader of a course.
      'src/app/design-system/**',
      // Speaks to whoever starts the server.
      'src/lib/env.ts',
      // Writes its dates in English for every institution.
      'src/lib/format.ts',
    ],
    plugins: { olive },
    rules: { 'olive/no-literal-text': 'error' },
  },
  {
    // Everything that draws a screen. A page reads from right to left for some institutions.
    files: ['src/app/**/*.{ts,tsx}', 'src/components/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    plugins: { olive },
    rules: { 'olive/no-physical-direction': 'error' },
  },
  {
    // These are plain build-tool config files, not app source; the anonymous
    // default export they use (per their own spec) isn't the Fast-Refresh
    // hazard this rule exists to catch.
    files: ['eslint.config.mjs', 'postcss.config.mjs'],
    rules: {
      'import/no-anonymous-default-export': 'off',
    },
  },
]
