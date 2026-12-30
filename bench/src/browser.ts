// Opens each contender in a Chromium page of its own and measures it there, for the runners that are not TanStack's.
// Page set-up, warm-up, sampling and output hashing are TanStack's (src/page.ts), and a case is opened as in its src/run.ts.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { getVersions, libSource } from './versions.ts'
import type { AddressInfo } from 'node:net'
import type { Page } from 'playwright'
import type { PageApi } from './page.ts'

declare const bench: PageApi

const CASE_TIMEOUT_MS = 120_000
const root = path.resolve(import.meta.dirname, '../..')
const newest = getVersions()[2]

/** Puts our variants next to the scenarios, in the page only, so that TanStack's own runner and tests do not see them. */
const variants = `import { scenarios } from './scenarios/index.ts'
import { withLists, withoutSaved, withRows } from './variants.ts'
scenarios.push(...withLists, ...withRows, ...withoutSaved)`

/** What each page runs. The page gets the contender's own exports as `lib`, because some scenarios take a function from there. */
export const pages = {
  tanstack: `import * as lib from 'lib'
import { install } from './page.ts'
import { createTable } from './drivers/v9.ts'
${variants}
install(lib, createTable, 9)`,
  ours: `import * as lib from '../../table/src/index.ts'
import { install } from './page.ts'
import { createTable } from './drivers/ours.ts'
${variants}
install(lib, createTable, 9)`,
  // As in spike/bench/src/run-blood.ts.
  spike: `import * as lib from 'lib'
import { install } from './page.ts'
import { createTable } from '../../spike/bench/src/drivers/blood-table.ts'
import { load } from '../../spike/bench/src/blood/engine.ts'
import wasm from '../../spike/bench/src/blood/hemo.wasm'
load(wasm)
install(lib, createTable, 9)`,
  /** Only our engine, which starts when `hold` is called. */
  engine: `import { engine } from '../../table/src/engine/instance.ts'
window.bench = { setup() {}, async hold() { engine() } }`,
}
export type Role = keyof typeof pages

export interface Timing { ms: number; min: number; max: number; samples: number; hash: number }
export interface Failure { error: string }

async function bundle(contents: string): Promise<string> {
  const { outputFiles } = await build({
    stdin: { contents, resolveDir: import.meta.dirname },
    plugins: [{ name: 'lib', setup: ({ onResolve, onLoad }) => {
      onResolve({ filter: /^lib$/ }, () => ({ path: 'lib', namespace: 'lib' }))
      onLoad({ filter: /.*/, namespace: 'lib' }, () => ({ contents: libSource(newest), resolveDir: newest.dir }))
    } }],
    loader: { '.wasm': 'binary' }, bundle: true, minify: true, format: 'esm', write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  return outputFiles[0]!.text
}

/** The commit that last changed the table, and whether it was changed since. `unknown` in a copy without its Git history. */
export function tableVersion(folder = root): string {
  const git = (...args: Array<string>) => execFileSync('git', args, { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    const commit = git('log', '-1', '--format=%h', '--', 'table/src')
    return commit ? commit + (git('status', '--porcelain', '--', 'table/src') && ' with changes') : 'unknown'
  } catch { return 'unknown' }
}

export async function openBrowser(roles: ReadonlyArray<Role>) {
  const scripts = new Map(await Promise.all(roles.map(async (role) => [role as string, await bundle(pages[role])] as const)))
  const server = createServer((request, response) => {
    const role = path.basename(request.url!, '.js'), isScript = request.url!.endsWith('.js')
    // These two headers give the page the precise timer.
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    response.setHeader('Content-Type', isScript ? 'text/javascript' : 'text/html')
    response.end(isScript ? scripts.get(role) : `<!doctype html><script type="module" src="/${role}.js"></script>`)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const launch = () => chromium.launch({ args: ['--js-flags=--expose-gc'] })
  let browser = await launch()

  /** Runs `work` in a new page, so that nobody inherits another's heap or compiled code. */
  async function inPage<T>(role: Role, id: string, size: number, work: (page: Page) => Promise<T>): Promise<T | Failure> {
    if (!browser.isConnected()) browser = await launch()
    const context = await browser.newContext()
    let timer: NodeJS.Timeout | undefined
    try {
      const page = await context.newPage()
      const failed = new Promise<never>((_, reject) => {
        page.on('crash', () => reject(new Error('The page crashed')))
        page.on('pageerror', reject)
        timer = setTimeout(() => reject(new Error('Timed out')), CASE_TIMEOUT_MS)
      })
      const opened = async () => {
        await page.goto(`${origin}/${role}`)
        await page.waitForFunction(() => 'bench' in window)
        await page.evaluate(([id, size]) => bench.setup(id, size), [id, size] as const)
        return work(page)
      }
      return await Promise.race([opened(), failed])
    } catch (error) {
      return { error: String((error as Error).message).split('\n')[0]! }
    } finally {
      clearTimeout(timer)
      await context.close().catch(() => {})
    }
  }

  return {
    about: {
      startedAt: new Date().toISOString(),
      machine: `${os.cpus()[0]!.model}, ${Math.round(os.totalmem() / 2 ** 30)} GB`,
      cores: os.cpus().length,
      system: `${os.type()} ${os.release()}`,
      chromium: browser.version(),
      tanstack: JSON.parse(readFileSync(path.join(newest.dir, 'package.json'), 'utf8')).version as string,
      table: tableVersion(),
    },
    /** TanStack's measurement. With `keepsOne`, a table that was used once stays alive during it. */
    measure: (role: Role, id: string, size: number, keepsOne = false): Promise<Timing | Failure> => inPage(role, id, size, async (page) => {
      if (keepsOne) await page.evaluate(() => bench.hold())
      const time = await page.evaluate(() => bench.measure())
      await page.evaluate(() => bench.hold())
      return { ...time, hash: await page.evaluate(() => bench.hash()) }
    }),
    /** One run without a warm-up, in a page that did nothing before but make the data. */
    first: (role: Role, id: string, size: number): Promise<number | Failure> => inPage(role, id, size, (page) => page.evaluate(async () => {
      const start = performance.now()
      await bench.hold()
      return performance.now() - start
    })),
    async close() { await browser.close(); server.close() },
  }
}

export const load = (): number => Number(os.loadavg()[0]!.toFixed(2))
export const median = (values: ReadonlyArray<number>): number => {
  const sorted = values.toSorted((a, b) => a - b), middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}
/** Who goes first changes from turn to turn, so that a slow drift favors nobody. */
export const inTurn = <T>(all: ReadonlyArray<T>, turn: number): Array<T> => [...all.slice(turn % all.length), ...all.slice(0, turn % all.length)]
