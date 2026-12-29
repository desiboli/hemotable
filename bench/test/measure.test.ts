// Runs the measuring scripts themselves, copied into a folder where stubs take the place of the browser and of each other.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, type TestContext } from 'node:test'
import { tableVersion } from '../src/browser.ts'
import { isSwapped } from '../src/summary.ts'

/** Runs `script` next to these stubs. `out` is where it writes. */
function run(t: TestContext, script: string, stubs: Record<string, string>, args: (out: string) => ReadonlyArray<string>, env = {}) {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'bench-')), out = path.join(folder, 'out')
  t.after(() => rmSync(folder, { recursive: true }))
  mkdirSync(path.join(folder, 'src/scenarios'), { recursive: true })
  mkdirSync(out)
  writeFileSync(path.join(folder, 'package.json'), '{ "type": "module" }')
  cpSync(path.join(import.meta.dirname, '../src', script), path.join(folder, 'src', script))
  for (const [file, code] of Object.entries(stubs)) writeFileSync(path.join(folder, 'src', file), code)
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(folder, 'src', script), ...args(out)], { encoding: 'utf8', env: { ...process.env, ...env } })
  const read = (file: string) => (existsSync(path.join(out, file)) ? readFileSync(path.join(out, file), 'utf8') : '')
  return { status, said: stdout + stderr, read }
}

/** A step writes its file, and then ends in the way that BREAKS asks for. */
const step = `import { appendFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
const out = process.argv.at(-1), name = path.basename(out), [breaks, how] = (process.env.BREAKS ?? '').split(' ')
appendFileSync(path.join(path.dirname(out), 'log'), name + ' ')
writeFileSync(out, '{}')
if (name === breaks) how === 'signal' ? process.kill(process.pid, 'SIGKILL') : process.exit(3)
await new Promise((resolve) => setTimeout(resolve, 5))
`
const steps = {
  'browser.ts': `export const tableVersion = () => process.env.VERSION ?? 'abc1234'`,
  ...Object.fromEntries(['gate', 'run-ours', 'cold-start', 'kept-table', 'size'].map((name) => [`${name}.ts`, step])),
  'readme.ts': `import { writeFileSync } from 'node:fs'
if (process.env.BREAKS === 'readme') process.exit(1)
writeFileSync(process.argv[2] + '/README.md', 'the page')`,
  'scenarios/pages.ts': `export const pageScenarios = [{ id: 'page-open' }]`,
}
const measure = (t: TestContext, BREAKS = '', env = {}) => run(t, 'measure.ts', steps, (out) => [out], { BREAKS, ...env })

test('measure takes every step in order and then writes the page', (t) => {
  const { status, read } = measure(t)
  assert.equal(read('log').trim(), 'gate-1.json pages.json rows.json scenarios.json lists.json fresh.json cold-start.json kept-table.json gate-2.json size.json')
  assert.equal(read('README.md'), 'the page')
  assert.equal(status, 0)
})

for (const how of ['status', 'signal']) test(`measure stops at a step that ends with a ${how}, and writes no page`, (t) => {
  const { status, said, read } = measure(t, `lists.json ${how}`)
  assert.equal(read('log').trim(), 'gate-1.json pages.json rows.json scenarios.json lists.json')
  assert.equal(read('README.md'), '')
  assert.equal(status, 1)
  assert.match(said, how === 'signal' ? /Stopped at lists.*SIGKILL/ : /Stopped at lists.*status 3/)
})

test('measure fails if the page cannot be written', (t) => {
  const { status, said } = measure(t, 'readme')
  assert.equal(status, 1)
  assert.match(said, /Stopped at readme/)
})

test('measure does not start if it cannot name the commit', (t) => {
  const { status, said, read } = measure(t, '', { VERSION: 'unknown' })
  assert.deepEqual([status, read('log'), read('README.md')], [1, '', ''])
  assert.match(said, /which commit/)
})

test('the version is the last commit of the table and says if there are changes since, or is unknown without Git', (t) => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'bench-')), git = (...args: Array<string>) => {
    const { status, stdout, stderr } = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test', '-c', 'commit.gpgsign=false', ...args], { cwd: folder, encoding: 'utf8' })
    assert.equal(status, 0, stderr)
    return stdout.trim()
  }
  t.after(() => rmSync(folder, { recursive: true }))
  mkdirSync(path.join(folder, 'table/src'), { recursive: true })
  writeFileSync(path.join(folder, 'table/src/a.ts'), '1')
  assert.equal(tableVersion(folder), 'unknown')
  git('init', '-q')
  // No commit yet, and then one without the table.
  assert.equal(tableVersion(folder), 'unknown')
  git('commit', '-q', '--allow-empty', '-m', 'empty')
  assert.equal(tableVersion(folder), 'unknown')
  git('add', '.'); git('commit', '-q', '-m', 'table')
  const commit = git('rev-parse', '--short', 'HEAD')
  assert.equal(tableVersion(folder), commit)
  writeFileSync(path.join(folder, 'table/src/a.ts'), '2')
  assert.equal(tableVersion(folder), `${commit} with changes`)
})

/** A browser that says who was measured, and dies at the turn that DIES names. */
const browser = `export const load = () => 1
export const median = (all) => all[0]
export const inTurn = (all, turn) => [...all.slice(turn % all.length), ...all.slice(0, turn % all.length)]
let turn = 0
const next = (role) => { if (++turn === Number(process.env.DIES)) process.kill(process.pid, 'SIGKILL'); process.stdout.write('<' + role + '>') }
export const openBrowser = async () => ({
  about: {}, close: async () => {},
  measure: async (role) => { next(role); return { ms: 1, min: 1, max: 1, samples: 5, hash: 1 } },
  first: async (role) => { next(role); return 1 },
})`
const runner = {
  'browser.ts': browser,
  'scenarios/index.ts': `export const scenarios = [{ id: 'a', title: '', unit: 'rows', sizes: [1, 2] }]`,
  'step1.ts': `export const step1 = ['a']`,
  'variants.ts': 'export const withLists = [], withRows = [], withoutSaved = []',
}

test('a file of run-ours says that it is finished only when it is', (t) => {
  const measured = (DIES = '') => run(t, 'run-ours.ts', runner, (out) => ['step1', 'own', path.join(out, 'rows.json')], { DIES })
  const whole = JSON.parse(measured().read('rows.json')), half = JSON.parse(measured('6').read('rows.json'))
  assert.deepEqual([whole.rows.length, half.rows.length], [2, 1])
  assert.ok(whole.finishedAt)
  assert.equal(half.finishedAt, undefined)
  assert.ok(isSwapped(whole.rows))
})

test('the cold start is measured in two passes, and each contender goes first equally often', (t) => {
  const { said, read, status } = run(t, 'cold-start.ts', { 'browser.ts': browser }, (out) => [path.join(out, 'cold.json')])
  assert.equal(status, 0, said)
  const { pages, rows } = JSON.parse(read('cold.json'))
  for (const row of rows) for (const pass of [row, row.again]) for (const role of ['tanstack', 'ours', 'engine']) assert.equal(pass[role].length, pages)
  const first = said.match(/<(tanstack|ours)>/g)!.filter((_, i) => i % 2 === 0)
  assert.equal(first.filter((role) => role === '<tanstack>').length, first.length / 2)
})
