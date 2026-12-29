// The speed gate of step 1: on each of the spike's page tasks, our table may be at most 20% slower than the spike.
// Usage: node src/gate.ts [out.json]
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { inTurn, load, median, openBrowser } from './browser.ts'
import type { Timing } from './browser.ts'

const LIMIT = 1.2
const ROUNDS = 5
const size = 100_000
const contenders = ['spike', 'hemotable'] as const

const { about, measure, close } = await openBrowser(contenders)
const tasks = ['page-open', 'page-sort-number', 'page-sort-text', 'page-flip', 'page-filter'].map((id) => ({
  id, spike: [] as Array<Timing>, hemotable: [] as Array<Timing>, load: [] as Array<number>, ratio: NaN, same: false,
}))
// One round of all tasks after the other, so that a busy moment does not hit all five runs of one task.
for (let round = 0; round < ROUNDS; round++) for (const [i, task] of tasks.entries()) {
  task.load.push(load())
  for (const role of inTurn(contenders, round + i)) {
    const time = await measure(role, task.id, size)
    if ('error' in time) throw new Error(`${role} failed on ${task.id}: ${time.error}`)
    task[role].push(time)
  }
}
await close()

const text = (times: Array<Timing>) => `${median(times.map(({ ms }) => ms)).toFixed(3)} ms (${times.map(({ ms }) => ms.toFixed(2)).join(' ')})`
for (const task of tasks) {
  task.ratio = median(task.hemotable.map(({ ms }) => ms)) / median(task.spike.map(({ ms }) => ms))
  task.same = new Set([...task.spike, ...task.hemotable].map(({ hash }) => hash)).size === 1
  const verdict = !task.same ? 'OUTPUT DIFFERS' : task.ratio > LIMIT ? 'TOO SLOW' : 'ok'
  console.log(`${task.id.padEnd(17)} ${task.ratio.toFixed(3)} | spike ${text(task.spike)} | hemotable ${text(task.hemotable)} | ${verdict}`)
}
const passed = tasks.every(({ same, ratio }) => same && ratio <= LIMIT)
const loads = tasks.flatMap((task) => task.load)
console.log(`${about.machine}, Chromium ${about.chromium}, table ${about.table}, load ${Math.min(...loads)} to ${Math.max(...loads)}: ${passed ? 'passed' : 'FAILED'}`)
const [out] = process.argv.slice(2)
if (out) {
  mkdirSync(path.dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify({ ...about, finishedAt: new Date().toISOString(), size, limit: LIMIT, passed, tasks }, null, 1))
}
process.exitCode = passed ? 0 : 1
