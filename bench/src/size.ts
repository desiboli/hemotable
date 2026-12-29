// What an app downloads: minified and compressed with Brotli, dependencies included. TanStack's own measurement, and ours made
// the same way. Usage: node src/size.ts <out.json>
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { rolldown } from 'rolldown'
import { tableVersion } from './browser.ts'
import { measureBundleSizes } from './bundle-size.ts'
import { getVersions } from './versions.ts'

const [out] = process.argv.slice(2)
if (!out) throw new Error('Usage: node src/size.ts <out.json>')
const bundle = await rolldown({ input: path.resolve(import.meta.dirname, '../../table/src/index.ts'), transform: { define: { 'process.env.NODE_ENV': '"production"' } } })
const { output } = await bundle.generate({ format: 'esm', minify: true })
await bundle.close()
const newest = getVersions()[2], sizes = { startedAt: new Date().toISOString(), table: tableVersion(), tanstack: newest.label.slice(1), bytes: { hemotable: brotliCompressSync(output[0].code).length, tanstack: await measureBundleSizes(newest) } }
console.log(sizes)
mkdirSync(path.dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(sizes, null, 1))
