// Cost of handing out every row as an object, in a shuffled order, kept alive. Usage: node src/rows.ts
import { createServer } from 'node:http'
import { build } from 'esbuild'
import { chromium } from 'playwright'
const { outputFiles } = await build({ entryPoints: [new URL('./blood/rows-page.ts', import.meta.url).pathname], bundle: true, minify: true, format: 'esm', write: false })
const server = createServer((q, r) => { r.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); r.setHeader('Cross-Origin-Embedder-Policy', 'require-corp'); const js = q.url === '/x.js'; r.setHeader('Content-Type', js ? 'text/javascript' : 'text/html'); r.end(js ? outputFiles[0]!.text : '<!doctype html><script type="module" src="/x.js"></script>') })
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc'] }), page = await browser.newPage()
await page.goto(`http://127.0.0.1:${(server.address() as any).port}/`)
await page.waitForFunction(() => 'rows' in window)
for (const r of await page.evaluate(() => (window as any).rows())) console.log(`${r.n} rows: make all ${r.make.toFixed(2)} ms, then read one value from each ${r.read.toFixed(2)} ms`)
await browser.close(); server.close()
