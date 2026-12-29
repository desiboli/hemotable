// What the design's building blocks cost at 100,000 rows in Chromium. Usage: node src/costs.ts out/costs.json
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { build } from 'esbuild'
import { chromium } from 'playwright'
const { outputFiles } = await build({ entryPoints: [new URL('./blood/costs-page.ts', import.meta.url).pathname], loader: { '.wasm': 'binary' }, bundle: true, minify: true, format: 'esm', write: false })
const server = createServer((q, r) => { r.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); r.setHeader('Cross-Origin-Embedder-Policy', 'require-corp'); const js = q.url === '/x.js'; r.setHeader('Content-Type', js ? 'text/javascript' : 'text/html'); r.end(js ? outputFiles[0]!.text : '<!doctype html><script type="module" src="/x.js"></script>') })
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] }), page = await browser.newPage()
page.on('pageerror', (e) => { console.error(e); process.exit(1) })
await page.goto(`http://127.0.0.1:${(server.address() as any).port}/`)
await page.waitForFunction(() => 'costs' in window)
const rows: Array<any> = await page.evaluate(() => (window as any).costs())
writeFileSync(process.argv[2]!, JSON.stringify({ chromium: browser.version(), rows }, null, 1))
for (const r of rows) console.log(r.name.padEnd(48), r.ms.toFixed(3).padStart(8), 'ms', ` ${r.min.toFixed(3)}-${r.max.toFixed(3)}`, ' ->', r.value)
await browser.close(); server.close()
