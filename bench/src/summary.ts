// Prints the results of run-hemotable.ts as a Markdown table, and how many were won and lost. Usage: node src/summary.ts <results.json>...
import { readFileSync } from 'node:fs'
import type { Failure, Timing } from './browser.ts'
import type { Row } from './run-hemotable.ts'

/** One is faster if it is by more than this in both passes. Anything else is within noise. */
const LEAST = 0.1

const timing = (time: Timing | Failure): Timing => { if ('error' in time) throw new Error(time.error); return time }
const percent = (part: number) => `${(part * 100).toFixed(0)}%`
const range = ({ ms, min, max }: Timing) => `${ms.toFixed(3)} (${min.toFixed(3)} to ${max.toFixed(3)})`
/** Rounded down, never in our favor. */
const times = (ratio: number) => (Math.floor(ratio * 100) / 100).toFixed(2)

function judge(row: Row) {
  const [first, second] = [row, row.again].map((pass) => ({ tanstack: timing(pass.tanstack), ours: timing(pass.hemotable) })) as [Pass, Pass]
  const ratios = [first, second].map(({ tanstack, ours }) => tanstack.ms / ours.ms)
  const verdict = ratios.every((ratio) => ratio > 1 + LEAST) ? 'ours' : ratios.every((ratio) => ratio < 1 / (1 + LEAST)) ? 'TanStack' : 'within noise'
  const repeat = (who: keyof Pass) => Math.abs(second[who].ms / first[who].ms - 1)
  return { ...first, ratios, verdict, repeats: { tanstack: repeat('tanstack'), ours: repeat('ours') } } as const
}
interface Pass { tanstack: Timing; ours: Timing }

if (import.meta.main) for (const file of process.argv.slice(2)) {
  const { rows } = JSON.parse(readFileSync(file, 'utf8')) as { rows: Array<Row> }
  console.log('| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |\n|---|---|---|---|---|---|---|---|')
  for (const row of rows) {
    const { tanstack, ours, repeats, ratios, verdict } = judge(row)
    console.log(`| \`${row.id}\` | ${row.size.toLocaleString('en')} ${row.unit} | ${range(tanstack)} | ${range(ours)} | ${times(ratios[0]!)} | ${times(ratios[1]!)} | ${percent(repeats.tanstack)} / ${percent(repeats.ours)} | ${verdict === 'ours' ? 'ours' : `**${verdict}**`} |`)
  }
  const count = (of: ReadonlyArray<Row>) => (['ours', 'within noise', 'TanStack'] as const).map((verdict) => `${verdict} ${of.filter((row) => judge(row).verdict === verdict).length}`).join(', ')
  const largest = rows.filter((row, i) => rows[i + 1]?.id !== row.id)
  const again = rows.map((row) => judge(row).repeats.tanstack).toSorted((a, b) => a - b)
  console.log(`\nAll ${rows.length} rows: ${count(rows)}. The ${largest.length} scenarios at their largest size: ${count(largest)}. Output differed in ${rows.filter(({ same }) => !same).length}.`)
  console.log(`TanStack's second pass differed by ${percent(again[again.length >> 1]!)} in the middle and ${percent(again.at(-1)!)} at most. Load ${Math.min(...rows.map(({ load }) => load))} to ${Math.max(...rows.map(({ load }) => load))}.`)
}
