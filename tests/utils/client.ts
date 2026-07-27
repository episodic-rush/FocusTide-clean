import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import request from 'supertest'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const serverEntry = resolve(projectRoot, '.output/server/index.mjs')

export interface TestClient {
  post(path: string): request.Test
  get(path: string): request.Test
  patch(path: string): request.Test
  put(path: string): request.Test
  delete(path: string): request.Test
  close(): Promise<void>
}

/** Deployed mode: hit a real URL over HTTP */
class RemoteClient implements TestClient {
  constructor (private baseUrl: string) {}
  post (path: string) { return request(this.baseUrl).post(path) }
  get (path: string) { return request(this.baseUrl).get(path) }
  patch (path: string) { return request(this.baseUrl).patch(path) }
  put (path: string) { return request(this.baseUrl).put(path) }
  delete (path: string) { return request(this.baseUrl).delete(path) }
  async close () {}
}

const getFreePort = (): Promise<number> => new Promise((resolvePort, reject) => {
  const srv = createServer()
  srv.unref()
  srv.on('error', reject)
  srv.listen(0, '127.0.0.1', () => {
    const port = (srv.address() as { port: number }).port
    srv.close(() => resolvePort(port))
  })
})

const run = (cmd: string, args: string[]) => new Promise<void>((resolvePromise, reject) => {
  const child = spawn(cmd, args, { cwd: projectRoot, stdio: 'inherit', env: { ...process.env } })
  child.on('error', reject)
  child.on('exit', code => code === 0 ? resolvePromise() : reject(new Error(`${cmd} ${args.join(' ')} exited with ${code}`)))
})

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

const waitForServer = async (baseUrl: string, timeoutMs = 120_000) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/`, { redirect: 'manual' })
      if (res.status > 0) { return }
    } catch { /* server not up yet */ }
    await sleep(500)
  }
  throw new Error(`Timed out waiting for local server at ${baseUrl}`)
}

/**
 * Local mode: build (if needed) the Nuxt/Nitro output and boot the SSR server
 * in a child process on a random free port. This app keeps all of its state
 * client-side (Pinia + localStorage), so there is no DB/auth to mock.
 */
class LocalClient implements TestClient {
  private proc?: ChildProcess
  private baseUrl = ''

  async init () {
    if (!existsSync(serverEntry)) {
      console.log('[test] .output/server/index.mjs missing - running `nuxi build`...')
      await run(process.execPath, [resolve(projectRoot, 'node_modules/nuxi/bin/nuxi.mjs'), 'build'])
    }

    const port = await getFreePort()
    this.baseUrl = `http://127.0.0.1:${port}`

    this.proc = spawn(process.execPath, [serverEntry], {
      cwd: projectRoot,
      env: {
        ...process.env,
        PORT: String(port),
        HOST: '127.0.0.1',
        NITRO_PORT: String(port),
        NITRO_HOST: '127.0.0.1',
        NODE_ENV: 'production'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    this.proc.stdout?.on('data', (d: Buffer) => { if (process.env.TEST_VERBOSE) { console.log(`[server] ${d}`) } })
    this.proc.stderr?.on('data', (d: Buffer) => { if (process.env.TEST_VERBOSE) { console.error(`[server] ${d}`) } })
    this.proc.on('exit', (code) => {
      if (code !== 0 && code !== null) { console.error(`[test] local server exited early with code ${code}`) }
    })

    await waitForServer(this.baseUrl)
    console.log(`[test] local SSR server ready at ${this.baseUrl}`)
  }

  post (path: string) { return request(this.baseUrl).post(path) }
  get (path: string) { return request(this.baseUrl).get(path) }
  patch (path: string) { return request(this.baseUrl).patch(path) }
  put (path: string) { return request(this.baseUrl).put(path) }
  delete (path: string) { return request(this.baseUrl).delete(path) }

  async close () {
    if (this.proc && !this.proc.killed) {
      this.proc.kill('SIGTERM')
      await sleep(300)
      if (this.proc.exitCode === null) { this.proc.kill('SIGKILL') }
    }
  }
}

export async function createClient (): Promise<TestClient> {
  const appUrl = process.env.APP_URL
  if (appUrl) {
    console.log(`[test] Running against deployed app: ${appUrl}`)
    return new RemoteClient(appUrl.replace(/\/$/, ''))
  }
  console.log('[test] Running locally with in-process SSR server')
  const client = new LocalClient()
  await client.init()
  return client
}
