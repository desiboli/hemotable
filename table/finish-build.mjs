// Mends what tsc leaves in dist/: it drops the first line of some files, which says that they come from TanStack, and keeps `.ts`
// in the import paths of type declarations. Run by `npm run build`.
import { globSync, readFileSync, writeFileSync } from 'node:fs'

for (const source of globSync('src/**/*.ts')) {
  const [notice = ''] = readFileSync(source, 'utf8').match(/^\/\/ From TanStack.*\n/) ?? []
  for (const end of ['.js', '.d.ts']) {
    const file = source.replace(/^src(.*)\.ts$/, `dist$1${end}`), text = readFileSync(file, 'utf8')
    writeFileSync(file, (text.startsWith(notice) ? '' : notice) + (end === '.js' ? text : text.replace(/((?:from |import\()['"]\.[^'"]*)\.ts(?=['"])/g, '$1.js')))
  }
}
