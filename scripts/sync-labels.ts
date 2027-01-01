import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { syncLabels, type Label } from './labels'

const labels: Label[] = JSON.parse(
  readFileSync(new URL('../.github/labels.json', import.meta.url), 'utf8'),
)

syncLabels(
  labels,
  process.argv.slice(2),
  (args) => execFileSync('gh', args, { stdio: 'inherit' }),
  (line) => console.log(line),
)
