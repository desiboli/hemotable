// What an app downloads: minified and compressed with Brotli, dependencies included. TanStack's own measurement, and ours made
// the same way. Fails if ours is over the limit. Usage: node src/size.ts [out.json]
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { rolldown } from 'rolldown'
import { tableVersion } from './browser.ts'
import { measureBundleSizes } from './bundle-size.ts'
import { getVersions } from './versions.ts'

/** Step 1 and a little room. Every step raises it on purpose, up to 50,000 for the finished table (design, section 8). */
const LIMIT = 33_000
const bundle = await rolldown({ input: path.resolve(import.meta.dirname, '../../table/src/index.ts'), transform: { define: { 'process.env.NODE_ENV': '"production"' } } })
const { output } = await bundle.generate({ format: 'esm', minify: true })
await bundle.close()
const newest = getVersions()[2], sizes = { startedAt: new Date().toISOString(), table: tableVersion(), tanstack: newest.label.slice(1), bytes: { ours: brotliCompressSync(output[0].code).length, tanstack: await measureBundleSizes(newest) } }
console.log(sizes)
const [out] = process.argv.slice(2)
if (out) {
  mkdirSync(path.dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify(sizes, null, 1))
}
if (sizes.bytes.ours > LIMIT) {
  console.error(`Our table is ${sizes.bytes.ours} bytes, and may be at most ${LIMIT}.`)
  process.exitCode = 1
}
