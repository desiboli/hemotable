// Takes all measurements, one after the other, and writes the page about them. Close other apps first. It stops at the first step
// that fails, and then leaves the page as it was.
// Usage: node src/measure.ts <folder> [steps]    Without steps it takes all of them, in the order below.
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { pageScenarios } from './scenarios/pages.ts'

const [folder, ...only] = process.argv.slice(2)
if (!folder) throw new Error('Usage: node src/measure.ts <folder> [steps]')
const pages = pageScenarios.map(({ id }) => id).join(',')
const steps: ReadonlyArray<[step: string, script: string, args: ReadonlyArray<string>]> = [
  ['gate', 'gate', []],
  ['pages', 'run-hemotable', [pages, 'own']],
  ['rows', 'run-hemotable', ['rows', 'own']],
  ['scenarios', 'run-hemotable', ['step1', 'own']],
  ['lists', 'run-hemotable', ['lists', 'own']],
  ['fresh', 'run-hemotable', ['fresh', 'own']],
  ['cold-start', 'cold-start', []],
  ['kept-table', 'kept-table', []],
  // Once more at another time.
  ['gate-again', 'gate', []],
  ['size', 'size', []],
]
for (const step of only) if (!steps.some(([name]) => name === step)) throw new Error(`There is no step ${step}`)

function run(step: string, script: string, args: ReadonlyArray<string>): void {
  const { status, signal, error } = spawnSync(process.execPath, [path.join(import.meta.dirname, `${script}.ts`), ...args], { stdio: 'inherit' })
  if (status === 0) return
  console.error(`\nStopped at ${step}, which ended with ${error?.message ?? signal ?? `status ${status}`}. The page was not written.`)
  process.exit(1)
}
for (const [step, script, args] of steps) {
  if (only.length && !only.includes(step)) continue
  let file = path.join(folder, `${step}.json`)
  // Runs of the gate add up. Of the others only the last one counts, and none is left if it breaks off.
  if (script === 'gate') for (let run = 1; existsSync((file = path.join(folder, `gate-${run}.json`))); run++);
  else rmSync(file, { force: true })
  console.log(`\n${step}: ${file}`)
  run(step, script, [...args, file])
}
run('readme', 'readme', [folder])
