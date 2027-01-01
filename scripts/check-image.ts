import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

/**
 * Builds the production image and checks it: what is in it, who it runs as, and
 * that it starts on an empty database with settings it is given only then.
 *
 * `pnpm check:image [platform]` needs Docker. Everything it makes has a name of
 * its own and is removed at the end, so it can run beside other copies.
 */
const platform = process.argv[2] ?? `linux/${process.arch === 'arm64' ? 'arm64' : 'amd64'}`
const name = `olive-check-${randomBytes(4).toString('hex')}`
const database = `${name}-db`
const server = `${name}-app`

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

/**
 * Loaded into the server beside its own start command. It sends a request the
 * moment the port opens, which is before Next has finished starting.
 */
const EARLY_REQUEST = `import http from 'node:http'
const listen = http.Server.prototype.listen
http.Server.prototype.listen = function (...args) {
  this.once('listening', () => {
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

  // By version, because Next brings an older `postcss` of its own.
  const { devDependencies } = readPackage('')
  const development = Object.keys(devDependencies).filter((dependency) => {
    const { version } = readPackage(`node_modules/${dependency}/`)
    const folder = `/app/node_modules/.pnpm/${dependency.replace('/', '+')}@${version}`
    return files.some((file) => file.startsWith(`${folder}/`) || file.startsWith(`${folder}_`))
  })
  check('Has no development dependency', development.length === 0, development.join('\n'))
}

async function checkStart() {
  docker('network', 'create', name)
  docker(
    ...['run', '--detach', '--name', database, '--network', name],
    ...['--publish', '127.0.0.1::5432', '--env', 'POSTGRES_PASSWORD=olive'],
    'postgres:16-alpine',
  )
  // Over TCP, because the server Postgres starts to create its files listens on a socket alone.
  await until('Postgres', () => docker('exec', database, 'pg_isready', '-h', '127.0.0.1'))
  execFileSync('pnpm', ['db:migrate'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: `postgres://postgres:olive@${addressOf(database, 5432)}/postgres`,
    },
  })

  const settings = {
    APP_URL: 'https://olive.example',
    AUTH_SECRET: randomBytes(32).toString('base64'),
    SETUP_TOKEN: randomBytes(32).toString('base64'),
    DATABASE_URL: `postgres://postgres:olive@${database}:5432/postgres`,
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(EARLY_REQUEST)}`,
  }
  docker(
    ...['run', '--detach', '--name', server, '--network', name, '--platform', platform],
    ...['--publish', '127.0.0.1::3000'],
    ...Object.entries(settings).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
    name,
  )
  const page = await until('the setup page', async () => {
    const response = await fetch(`http://${addressOf(server, 3000)}/`, {
      signal: AbortSignal.timeout(30_000),
    })
    return response.url.endsWith('/setup') && response.ok ? response.text() : undefined
  })
  check('Opens the setup page on an empty database', page.includes('Set up Olive'))
  check('Asks for the setup token it was started with', page.includes('Setup token'))

  const early = await until('the log of the request', () => {
    const lines = logs(server).split('\n')
    return lines.some((line) => line.includes('"path":"/setup"')) ? lines : undefined
  })
  check(
    'Logs a request that arrives while it starts, once',
    early.filter((line) => line.includes('"path":"/while-starting"')).length === 1,
  )
}

try {
  execFileSync('docker', ['build', '--platform', platform, '--tag', name, '.'], {
    stdio: 'inherit',
  })
  checkContents()
  await checkStart()
} catch (error) {
  console.error(logs(server))
  throw error
} finally {
  spawnSync('docker', ['rm', '--force', '--volumes', server, database])
  spawnSync('docker', ['network', 'rm', name])
  spawnSync('docker', ['image', 'rm', name])
}
