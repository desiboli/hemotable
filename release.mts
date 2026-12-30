// Raises the version, or releases the one that is on main. README.md says when to do which, under "Versions".
//   node release.mts patch|minor|major    writes the next version into every file that names it. Commit that with the change.
//   node release.mts publish              checks main, then makes the tag and the release on GitHub
//   node release.mts npm                  publishes to npm what was tagged on GitHub
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const steps = ['major', 'minor', 'patch'] as const

export function raise(version: string, step: (typeof steps)[number]): string {
  const at = steps.indexOf(step)
  return version.split('.').map((part, i) => i < at ? part : i === at ? Number(part) + 1 : 0).join('.')
}

/** What the changelog says about a version, or about 'Unreleased'. */
export function notes(changelog: string, version: string): string {
  const part = changelog.split(/^## /m).find((text) => text.split(/\s/, 1)[0] === version) ?? ''
  return part.slice(part.indexOf('\n') + 1).trim()
}

/** Gives what is unreleased a version and a date. */
export function finish(changelog: string, version: string, date: string): string {
  if (!notes(changelog, 'Unreleased')) throw new Error('CHANGELOG.md has nothing under "Unreleased". Say there first what is new.')
  return changelog.replace(/^## Unreleased\b[^\n]*\n/m, () => `## Unreleased\n\n## ${version} - ${date}\n`)
}

function main(command: string | undefined): void {
  const root = import.meta.dirname, read = (file: string) => readFileSync(path.join(root, file), 'utf8')
  const run = (program: string, ...args: Array<string>) => execFileSync(program, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
  const { version } = JSON.parse(read('table/package.json')) as { version: string }, step = steps.find((name) => name === command), tag = `v${version}`

  if (step) {
    const next = raise(version, step)
    const inJson = (text: string) => {
      const json = JSON.parse(text)
      for (const place of [json, json.packages?.['']]) if (place) place.version = next
      return JSON.stringify(json, null, 2) + '\n'
    }
    // Nothing is written before all of it is known to work.
    const files = [
      ['CHANGELOG.md', (text: string) => finish(text, next, new Date().toISOString().slice(0, 10))],
      ['table/package.json', inJson],
      ['table/package-lock.json', inJson],
      ['table/src/version.ts', (text: string) => text.replace(`'${version}'`, `'${next}'`)],
    ] as const
    const changed = files.map(([file, change]) => {
      const old = read(file), text = change(old)
      if (text === old) throw new Error(`${file} does not name version ${version}. Correct that first.`)
      return [file, text] as const
    })
    for (const [file, text] of changed) writeFileSync(path.join(root, file), text)
    console.log(`${version} → ${next}. Commit this, and run "node release.mts publish" once it is on main.`)
  } else if (command === 'publish') {
    const changelog = read('CHANGELOG.md')
    if (run('git', 'branch', '--show-current') !== 'main' || run('git', 'status', '--porcelain')) throw new Error('Releases are made from main, with nothing left to commit.')
    run('git', 'fetch', '--quiet', 'origin', 'main')
    const commit = run('git', 'rev-parse', 'HEAD')
    if (commit !== run('git', 'rev-parse', 'origin/main')) throw new Error('main is not the same here and on GitHub. Pull or push first.')
    if (run('git', 'ls-remote', '--tags', 'origin', `refs/tags/${tag}`)) throw new Error(`${tag} is released already. Raise the version first.`)
    if (notes(changelog, 'Unreleased')) throw new Error('CHANGELOG.md still has something under "Unreleased". Raise the version first.')
    if (!notes(changelog, version)) throw new Error(`CHANGELOG.md says nothing about ${version}.`)
    execFileSync('sh', ['check.sh'], { cwd: root, stdio: 'inherit' })
    console.log(run('gh', 'release', 'create', tag, '--target', commit, '--title', `hemotable ${version}`, '--notes', notes(changelog, version)))
  } else if (command === 'npm') {
    const [released] = run('git', 'ls-remote', '--tags', 'origin', `refs/tags/${tag}`).split('\t')
    if (!released) throw new Error(`${tag} is not on GitHub yet. Run "node release.mts publish" first.`)
    if (released !== run('git', 'rev-parse', 'HEAD') || run('git', 'status', '--porcelain')) throw new Error(`Run "git checkout ${tag}" first, with nothing left to commit. npm gets exactly what was released.`)
    execFileSync('npm', ['publish'], { cwd: path.join(root, 'table'), stdio: 'inherit' })
  } else throw new Error('Usage: node release.mts patch|minor|major|publish|npm')
}

if (import.meta.main) {
  try { main(process.argv[2]) } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  }
}
