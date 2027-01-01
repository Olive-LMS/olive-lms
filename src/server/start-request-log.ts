// Named with its extension because Node loads this file as it stands when it is
// given to `--import`, and Node does not guess one.
import { logRequests } from './request-log.ts'

logRequests({
  now: () => performance.now(),
  write: (line) => process.stdout.write(line),
})
