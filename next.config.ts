import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const nextConfig: NextConfig = {
  outputFileTracingRoot: import.meta.dirname,
  // Set by the Dockerfile alone: `next start` does not support this output.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  // Next follows its own import of the compiler, which reads this file and has
  // no use once the build is done.
  outputFileTracingExcludes: { '*': ['node_modules/.pnpm/typescript@*/**'] },
}

/** Finds what it needs for each request in `src/i18n/request.ts`. */
export default createNextIntlPlugin()(nextConfig)
