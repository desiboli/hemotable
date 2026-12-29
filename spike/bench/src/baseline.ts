// TanStack alone on every one of its scenarios at its largest size, to see how much time there is to win in each.
// Usage: node src/baseline.ts out/baseline.json
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { pageScenarios } from './scenarios/pages.ts'
import { scenarios } from './scenarios/index.ts'
import { libSource } from './versions.ts'
import type { AddressInfo } from 'node:net'
declare const bench: any
const dir = path.resolve(import.meta.dirname, '../node_modules/table-v9-latest')
const { outputFiles } = await build({
  stdin: { contents: `import * as lib from 'lib'\nimport { install } from './page.ts'\nimport { createTable } from './drivers/v9.ts'\ninstall(lib, createTable, 9)`, resolveDir: import.meta.dirname },
  plugins: [{ name: 'lib', setup: ({ onResolve, onLoad }) => {
    onResolve({ filter: /^lib$/ }, () => ({ path: 'lib', namespace: 'lib' }))
    onLoad({ filter: /.*/, namespace: 'lib' }, () => ({ contents: libSource({ major: 9, dir } as any), resolveDir: dir }))
  } }],
  bundle: true, minify: true, format: 'esm', write: false, define: { 'process.env.NODE_ENV': '"production"' },
})
const server = createServer((request, response) => {
  const script = request.url === '/x.js'
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
  response.setHeader('Content-Type', script ? 'text/javascript' : 'text/html')
  response.end(script ? outputFiles[0]!.text : '<!doctype html><script type="module" src="/x.js"></script>')
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] })
const own = new Set(pageScenarios.map((s) => s.id)), rows: Array<any> = []
for (const { id, group, sizes } of scenarios.filter((s) => !own.has(s.id))) {
  const size = sizes.at(-1)!, context = await browser.newContext(), page = await context.newPage()
  await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`)
  await page.waitForFunction(() => 'bench' in window)
  await page.evaluate(([id, size]) => bench.setup(id, size), [id, size] as const)
  const time = await page.evaluate(() => bench.measure())
  rows.push({ id, group, size, ...time })
  await context.close()
}
await browser.close(); server.close()
mkdirSync('out', { recursive: true }); writeFileSync(process.argv[2]!, JSON.stringify({ chromium: browser.version(), rows }, null, 1))
for (const r of rows) console.log(`${r.group.padEnd(12)} ${r.id.padEnd(36)} ${String(r.size).padStart(7)} ${r.ms.toFixed(2).padStart(9)} ms  ${r.min.toFixed(2)}-${r.max.toFixed(2)}`)
console.log(rows.length, 'scenarios')
