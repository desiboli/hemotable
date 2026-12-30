// Raises the version, or releases the one that is on main. README.md says when to do which, under "Versions".
//   node release.mts patch|minor|major    writes the next version into every file that names it. Commit that with the change.
//   node release.mts publish              checks main, then makes the tag and the release on GitHub. It does not publish to npm.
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
  return changelog.replace('## Unreleased\n', `## Unreleased\n\n## ${version} - ${date}\n`)
}

if (import.meta.main) {
  const [command] = process.argv.slice(2), root = import.meta.dirname
  const read = (file: string) => readFileSync(path.join(root, file), 'utf8'), write = (file: string, text: string) => writeFileSync(path.join(root, file), text)
  const run = (program: string, ...args: Array<string>) => execFileSync(program, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
  const stop = (why: string): never => { console.error(why); process.exit(1) }
  const { version } = JSON.parse(read('table/package.json')) as { version: string }, step = steps.find((name) => name === command)

  if (step) {
    const next = raise(version, step), changelog = finish(read('CHANGELOG.md'), next, new Date().toISOString().slice(0, 10))
    for (const file of ['table/package.json', 'table/package-lock.json']) {
      const json = JSON.parse(read(file))
      json.version = next
      if (json.packages) json.packages[''].version = next
      write(file, JSON.stringify(json, null, 2) + '\n')
    }
    write('table/src/version.ts', read('table/src/version.ts').replace(`'${version}'`, `'${next}'`))
    write('CHANGELOG.md', changelog)
    console.log(`${version} → ${next}. Commit this, and run "node release.mts publish" once it is on main.`)
  } else if (command === 'publish') {
    const tag = `v${version}`
    if (run('git', 'branch', '--show-current') !== 'main' || run('git', 'status', '--porcelain')) stop('Releases are made from main, with nothing left to commit.')
    run('git', 'fetch', '--quiet', '--tags', 'origin', 'main')
    const commit = run('git', 'rev-parse', 'HEAD')
    if (commit !== run('git', 'rev-parse', 'origin/main')) stop('main is not the same here and on GitHub. Pull or push first.')
    if (run('git', 'tag', '--list', tag)) stop(`${tag} is released already. Raise the version first.`)
    console.log(run('sh', 'check.sh'))
    console.log(run('gh', 'release', 'create', tag, '--target', commit, '--title', `hemotable ${version}`, '--notes', notes(read('CHANGELOG.md'), version)))
    run('git', 'fetch', '--quiet', '--tags', 'origin')
  } else stop('Usage: node release.mts patch|minor|major|publish')
}
