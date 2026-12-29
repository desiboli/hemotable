// The spike's runner. Page set-up, sampling, warm-up, turn-taking and output hashing are TanStack's (src/run.ts, src/page.ts).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { scenarios } from './scenarios/index.ts'
import { libSource } from './versions.ts'
import type { AddressInfo } from 'node:net'
declare const bench: any
const root = path.resolve(import.meta.dirname, '..')
const [, , ids, sizeList, out] = process.argv
const dir = path.join(root, 'node_modules/table-v9-latest')
const roles = { tanstack: 'v9', inside: 'blood-in-tanstack', table: 'blood-table' } as const
type Role = keyof typeof roles
const scripts = new Map<string, string>()
await Promise.all((Object.keys(roles) as Array<Role>).map(async (role) => {
  const { outputFiles } = await build({
    stdin: { contents: `import * as lib from 'lib'
import { install } from './page.ts'
import { createTable } from './drivers/${roles[role]}.ts'
${role === 'tanstack' ? '' : `import { load } from './blood/engine.ts'
import wasm from './blood/hemo.wasm'
load(wasm)`}
install(lib, createTable, 9)`, resolveDir: import.meta.dirname },
    plugins: [{ name: 'lib', setup: ({ onResolve, onLoad }) => {
      onResolve({ filter: /^lib$/ }, () => ({ path: 'lib', namespace: 'lib' }))
      onLoad({ filter: /.*/, namespace: 'lib' }, () => ({ contents: libSource({ major: 9, dir } as any), resolveDir: dir }))
    } }],
    loader: { '.wasm': 'binary' }, bundle: true, minify: true, format: 'esm', write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  scripts.set(role, outputFiles[0]!.text)
}))
const server = createServer((request, response) => {
  const isScript = request.url!.endsWith('.js')
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  response.setHeader('Content-Type', isScript ? 'text/javascript' : 'text/html')
  response.end(isScript ? scripts.get(path.basename(request.url!, '.js')) : `<!doctype html><script type="module" src="/${path.basename(request.url!)}.js"></script>`)
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] })
async function measure(role: Role, id: string, size: number) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const crashed = new Promise<never>((_, reject) => { page.on('crash', () => reject(new Error('crashed'))); page.on('pageerror', reject); setTimeout(() => reject(new Error('Timed out')), 120_000).unref() })
    const work = async () => {
      await page.goto(`${origin}/${role}`)
      await page.waitForFunction(() => 'bench' in window)
      await page.evaluate(([id, size]) => bench.setup(id, size), [id, size] as const)
      const time = await page.evaluate(() => bench.measure())
      await page.evaluate(() => bench.hold())
      return { ...time, hash: await page.evaluate(() => bench.hash()) }
    }
    return await Promise.race([work(), crashed])
  } finally { await context.close().catch(() => {}) }
}
const results: any = { startedAt: new Date().toISOString(), machine: `${os.cpus()[0]!.model}, ${Math.round(os.totalmem() / 2 ** 30)} GB`, chromium: browser.version(), tanstack: JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).version, load: os.loadavg()[0], rows: [] }
let wrong = 0, turn = 0
for (const id of ids!.split(',')) for (const size of sizeList!.split(',').map(Number)) {
  const contenders = (id.startsWith('page-') ? ['tanstack', 'inside', 'table'] : ['tanstack', 'inside']) as Array<Role>
  const offset = turn++ % contenders.length
  const row: any = { id, size }
  for (const role of [...contenders.slice(offset), ...contenders.slice(0, offset)]) row[role] = await measure(role, id, size).catch((e) => ({ error: String(e.message).split('\n')[0] }))
  const again: any = await measure('tanstack', id, size).catch(() => null)
  row.noise = again && Math.abs(again.ms / row.tanstack.ms - 1)
  const hashes = new Set(contenders.map((role) => row[role].hash))
  row.same = hashes.size === 1; if (!row.same) wrong++
  results.rows.push(row)
  const cell = (r: any) => (r ? r.error ?? `${r.ms.toFixed(2)} (${r.min.toFixed(2)}-${r.max.toFixed(2)}, n${r.samples})` : '-')
  console.log([id, size, ...contenders.map((role) => `${role} ${cell(row[role])}`), `repeat ±${(row.noise * 100).toFixed(0)}%`, row.same ? 'same output' : 'OUTPUT DIFFERS'].join(' | '))
}
mkdirSync(path.dirname(out!), { recursive: true }); writeFileSync(out!, JSON.stringify(results, null, 1))
await browser.close(); server.close()
console.log(results.machine, 'Chromium', results.chromium, 'TanStack', results.tanstack, 'load', results.load, 'mismatches', wrong)
process.exitCode = wrong ? 1 : 0
