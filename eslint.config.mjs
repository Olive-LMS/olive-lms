import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: import.meta.dirname })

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
    // These are plain build-tool config files, not app source; the anonymous
    // default export they use (per their own spec) isn't the Fast-Refresh
    // hazard this rule exists to catch.
    files: ['eslint.config.mjs', 'postcss.config.mjs'],
    rules: {
      'import/no-anonymous-default-export': 'off',
    },
  },
]
