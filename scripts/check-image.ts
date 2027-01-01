import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { LIVENESS_PATH, READINESS_PATH } from '../src/lib/routes'

/**
 * Builds the production image and checks it: what is in it, who it runs as, that
 * it refuses a database whose migrations are not its own, that it fills an empty
 * one and starts on it with settings it is given only then, as the web server and
 * as a worker, and that its health routes say when the database or storage is
 * gone.
 *
 * `pnpm check:image [platform]` needs Docker. Everything it makes has a name of
 * its own and is removed at the end, so it can run beside other copies.
 */
const platform = process.argv[2] ?? `linux/${process.arch === 'arm64' ? 'arm64' : 'amd64'}`
const name = `olive-check-${randomBytes(4).toString('hex')}`
const database = `${name}-db`
const server = `${name}-app`
const worker = `${name}-worker`
/** Every container that is expected to end by itself, one at a time. */
const brief = `${name}-brief`

const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim()
/** Both streams of a container, since a failure to start is on the second. */
const logs = (container: string) => {
  const { stdout, stderr } = spawnSync('docker', ['logs', container], { encoding: 'utf8' })
  return stdout + stderr
}
const inImage = (command: string) =>
  docker('run', '--rm', '--platform', platform, '--entrypoint', 'sh', name, '-c', command)
/** Docker picks a free port on this machine for each one a container publishes. */
const addressOf = (container: string, port: number) =>
  docker('port', container, `${port}/tcp`).split('\n')[0]

const readPackage = (folder: string) =>
  JSON.parse(readFileSync(new URL(`../${folder}package.json`, import.meta.url), 'utf8'))

function check(what: string, passed: boolean, detail = '') {
  if (!passed) throw new Error(`${what}: no${detail && `\n${detail}`}`)
  console.log(`${what}: yes`)
}

/** Starts a container. What is left is for Docker, then the image, then a command. */
function run(container: string, settings: Record<string, string>, ...rest: string[]) {
  docker(
    ...['run', '--detach', '--name', container, '--network', name, '--platform', platform],
    ...Object.entries(settings).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
    ...rest,
  )
}

/** Tries until there is an answer. Long, because an emulated server starts slowly. */
async function until<T>(
  what: string,
  attempt: () => T | undefined | Promise<T | undefined>,
): Promise<T> {
  const deadline = performance.now() + 300_000
  while (performance.now() < deadline) {
    try {
      const result = await attempt()
      if (result) return result
    } catch {
      // Not yet.
    }
    await sleep(250)
  }
  throw new Error(`Gave up waiting for ${what}`)
}

const PORT_OPENED = 'The port is open'

/**
 * Loaded into the server beside its own start command. The moment the port opens,
 * which is before Next has finished starting, it says so and sends a request.
 */
const EARLY_REQUEST = `import http from 'node:http'
const listen = http.Server.prototype.listen
http.Server.prototype.listen = function (...args) {
  this.once('listening', () => {
    console.log('${PORT_OPENED}')
    http.get({ port: this.address().port, path: '/while-starting' }, (r) => r.resume())
  })
  return listen.apply(this, args)
}`

function checkContents() {
  check('Runs as a user other than root', inImage('id -u') !== '0')
  check(
    'Cannot change its own code',
    inImage('test -w server.js || test -w .next/server || echo no') === 'no',
  )

  const files = inImage('find /app -type f -o -type l').split('\n')
  const unwanted = (pattern: RegExp) => files.filter((file) => pattern.test(file)).join('\n')
  const env = unwanted(/\/\.env[^/]*$/)
  check('Has no .env file', !env, env)
  const maps = unwanted(/\.map$/)
  check('Has no source map', !maps, maps)
  // What the image optimizer resizes pictures with, and its binaries.
  const resizer = unwanted(/\/(sharp|@img)([@+/]|$)/)
  check('Has no sharp', !resizer, resizer)

  // By version, because Next brings an older `postcss` of its own.
  const { devDependencies } = readPackage('')
  const development = Object.keys(devDependencies).filter((dependency) => {
    const { version } = readPackage(`node_modules/${dependency}/`)
    const folder = `/app/node_modules/.pnpm/${dependency.replace('/', '+')}@${version}`
    return files.some((file) => file.startsWith(`${folder}/`) || file.startsWith(`${folder}_`))
  })
  check('Has no development dependency', development.length === 0, development.join('\n'))
}

async function startDatabase() {
  docker('network', 'create', name)
  docker(
    ...['run', '--detach', '--name', database, '--network', name],
    ...['--env', 'POSTGRES_PASSWORD=olive', 'postgres:16-alpine'],
  )
  // Over TCP, because the server Postgres starts to create its files listens on a socket alone.
  await until('Postgres', () => docker('exec', database, 'pg_isready', '-h', '127.0.0.1'))
}

const DATABASE_URL = `postgres://postgres:olive@${database}:5432/postgres`
const SETTINGS = {
  APP_URL: 'https://olive.example',
  AUTH_SECRET: randomBytes(32).toString('base64'),
  SETUP_TOKEN: randomBytes(32).toString('base64'),
  DATABASE_URL,
  NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(EARLY_REQUEST)}`,
}

/**
 * Runs the image until it ends, and compares how. Nothing of this checkout is
 * mounted. A server that opens its port is not waited for, since it never ends.
 */
async function checkEnding(
  what: string,
  {
    settings = SETTINGS,
    command = [],
    status,
    says,
  }: {
    settings?: Record<string, string>
    command?: string[]
    status: number
    says: string
  },
) {
  run(brief, settings, name, ...command)
  const ending = await until(`the end of ${brief}`, () => {
    if (logs(brief).includes(PORT_OPENED)) return PORT_OPENED
    const state = docker('inspect', '--format', '{{.State.Status}} {{.State.ExitCode}}', brief)
    return state.startsWith('exited ') ? state : undefined
  })
  const output = logs(brief)
  docker('rm', '--force', brief)
  const passed = ending === `exited ${status}` && output.includes(says)
  check(what, passed && !output.includes(PORT_OPENED), `${ending}\n${output}`)
}

async function checkMigrations() {
  const query = (sql: string) =>
    docker('exec', database, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-tAc', sql)
  const journal = new URL('../src/db/migrations/meta/_journal.json', import.meta.url)
  const { length } = JSON.parse(readFileSync(journal, 'utf8')).entries
  const migrate = { settings: { DATABASE_URL }, command: ['migrate'] }

  await checkEnding('Refuses to start when it cannot reach the database', {
    settings: { ...SETTINGS, DATABASE_URL: DATABASE_URL.replace('5432', '1') },
    status: 1,
    says: 'The database could not be checked: connect ECONNREFUSED',
  })
  await checkEnding('Refuses to start on a database that lacks its migrations', {
    status: 1,
    says: `The database is missing ${length} migrations`,
  })
  await checkEnding('Refuses to run jobs there as well', {
    command: ['worker'],
    status: 1,
    says: `The database is missing ${length} migrations`,
  })
  await checkEnding('Migrates an empty database with nothing but the image', {
    ...migrate,
    status: 0,
    says: 'The database is up to date.',
  })
  const count = query('select count(*) from drizzle.__drizzle_migrations')
  check('Applies every migration', count === String(length), `${count} of ${length}`)

  const newer = 'The database has 1 migration that this release does not know'
  query(`insert into drizzle.__drizzle_migrations (hash, created_at)
    select 'newer', max(created_at) + 1 from drizzle.__drizzle_migrations`)
  await checkEnding('Refuses to start on a database a newer release has migrated', {
    status: 1,
    says: newer,
  })
  await checkEnding('Refuses to migrate that database', { ...migrate, status: 1, says: newer })
  query(`delete from drizzle.__drizzle_migrations where hash = 'newer'`)
}

/** The status, the caching and the body one health route of a server answers with. */
async function probe(container: string, path: string) {
  const response = await fetch(`http://${addressOf(container, 3000)}${path}`, {
    signal: AbortSignal.timeout(30_000),
  })
  return `${response.status} ${response.headers.get('cache-control')} ${await response.text()}`
}
const ALIVE = '200 no-store {"status":"alive"}'
const READY = '200 no-store {"status":"ready"}'
const unready = (check: string) => `503 no-store {"status":"unready","failed":["${check}"]}`

async function checkAnswer(what: string, container: string, path: string, expected: string) {
  const answer = await probe(container, path)
  check(what, answer === expected, answer)
}

/** Expects the server of `checkStart`, and leaves the database running. */
async function checkHealth() {
  await checkAnswer('Says it is alive', server, LIVENESS_PATH, ALIVE)
  await checkAnswer('Says it is ready', server, READINESS_PATH, READY)
  await until('Docker to call the container healthy', () => {
    const health = docker('inspect', '--format', '{{.State.Health.Status}}', server)
    return health === 'healthy'
  })
  check('Has a health check that Docker passes', true)
  const probes = logs(server)
  check(
    'Keeps answered probes out of the request log',
    !probes.includes(LIVENESS_PATH) && !probes.includes(READINESS_PATH),
    probes,
  )

  docker('stop', database)
  await checkAnswer(
    'Says it is not ready without its database',
    server,
    READINESS_PATH,
    unready('database'),
  )
  await checkAnswer('Still says it is alive', server, LIVENESS_PATH, ALIVE)
  await until('the log of the failed probe', () =>
    logs(server).includes(`"path":"${READINESS_PATH}","status":503`),
  )
  check('Logs a probe that fails', true)
  docker('start', database)
  await until('the server to be ready again', async () => {
    return (await probe(server, READINESS_PATH)) === READY
  })
  check('Says it is ready when the database is back', true)

  // A folder the server's user cannot make, since the code belongs to root.
  docker('rm', '--force', server)
  run(server, { ...SETTINGS, STORAGE_DIR: '/app/unwritable' }, '--publish', '127.0.0.1::3000', name)
  await until('the server without storage', () => probe(server, LIVENESS_PATH))
  await checkAnswer(
    'Says it is not ready without writable storage',
    server,
    READINESS_PATH,
    unready('storage'),
  )
}

async function checkStart() {
  run(server, SETTINGS, '--publish', '127.0.0.1::3000', name)
  const page = await until('the setup page', async () => {
    const response = await fetch(`http://${addressOf(server, 3000)}/`, {
      signal: AbortSignal.timeout(30_000),
    })
    return response.url.endsWith('/setup') && response.ok ? response.text() : undefined
  })
  check('Opens the setup page on an empty database', page.includes('Set up Olive'))
  check('Asks for the setup token it was started with', page.includes('Setup token'))

  // A file it serves, at a width and quality Next allows, so that the optimizer
  // would not answer 404 if there were one.
  const origin = `http://${addressOf(server, 3000)}`
  check('Serves the logo', (await fetch(`${origin}/olive-logo.svg`)).ok)
  const optimized = await fetch(`${origin}/_next/image?url=%2Folive-logo.svg&w=128&q=75`)
  check('Has no image optimizer', optimized.status === 404, `answered ${optimized.status}`)

  const early = await until('the log of the request', () => {
    const lines = logs(server).split('\n')
    return lines.some((line) => line.includes('"path":"/setup"')) ? lines : undefined
  })
  check(
    'Logs a request that arrives while it starts, once',
    early.filter((line) => line.includes('"path":"/while-starting"')).length === 1,
  )
}

/** The same image, running jobs and answering no requests. */
async function checkWorker() {
  run(worker, SETTINGS, name, 'worker')
  await until('the worker', () => logs(worker).includes('Running jobs'))
  // Long enough to have looked for jobs, which it cannot without the database.
  await sleep(3_000)
  check('Runs jobs on its own', logs(worker).trim() === 'Running jobs', logs(worker))
  const health = await until('Docker to judge the worker', () => {
    const status = docker('inspect', '--format', '{{.State.Health.Status}}', worker)
    return status === 'starting' ? undefined : status
  })
  check('Is not called unhealthy for serving nothing', health === 'healthy', health)
  docker('stop', worker)
  const code = docker('inspect', '--format', '{{.State.ExitCode}}', worker)
  check('Ends the worker when Docker asks', code === '0', `It exited with ${code}`)
}

try {
  execFileSync('docker', ['build', '--platform', platform, '--tag', name, '.'], {
    stdio: 'inherit',
  })
  checkContents()
  await startDatabase()
  await checkMigrations()
  await checkStart()
  await checkHealth()
  await checkWorker()
} catch (error) {
  console.error(logs(brief), logs(server), logs(worker))
  throw error
} finally {
  spawnSync('docker', ['rm', '--force', '--volumes', brief, worker, server, database])
  spawnSync('docker', ['network', 'rm', name])
  spawnSync('docker', ['image', 'rm', name])
}
