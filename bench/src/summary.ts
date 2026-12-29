// Judges the results of run-hemotable.ts, and puts them in Markdown.
import { contenders, type Contender, type Row } from './run-hemotable.ts'
import type { Failure, Timing } from './browser.ts'

/** One is faster if it is by more than this in both passes. Anything else is within noise. */
export const LEAST = 0.1
const verdicts = ['ours', 'within noise', 'TanStack'] as const
export type Verdict = (typeof verdicts)[number]

/** Rounded so that it never favors us: how much faster we are goes down, and how much slower goes up. */
export const faster = (ratio: number) => (Math.floor(ratio * 100) / 100).toFixed(2)
export const slower = (ratio: number) => (Math.ceil(ratio * 100) / 100).toFixed(2)
export const percent = (part: number) => `${(part * 100).toFixed(0)}%`
export const spread = (ms: number, min: number, max: number) => `${ms.toFixed(3)} (${min.toFixed(3)} to ${max.toFixed(3)})`
export const bold = (text: string, isBold = true) => (isBold ? `**${text}**` : text)
export const table = (head: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>) => [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n')

const timing = (time: Timing | Failure): Timing => { if ('error' in time) throw new Error(time.error); return time }
/** Each number is how many times as long TanStack takes, one for each pass. */
export const verdictOf = (ratios: ReadonlyArray<number>): Verdict =>
  ratios.every((ratio) => ratio > 1 + LEAST) ? 'ours' : ratios.every((ratio) => ratio < 1 / (1 + LEAST)) ? 'TanStack' : 'within noise'

export function judge(row: Row) {
  const passes = [row, row.again].map((pass) => ({ tanstack: timing(pass.tanstack), hemotable: timing(pass.hemotable) }))
  const ratios = passes.map(({ tanstack, hemotable }) => tanstack.ms / hemotable.ms)
  const change = (who: Contender) => Math.abs(passes[1]![who].ms / passes[0]![who].ms - 1)
  return { ...passes[0]!, ratios, verdict: verdictOf(ratios), changes: { tanstack: change('tanstack'), hemotable: change('hemotable') } }
}

/** How many we won, how many are within noise, and how many we lost. */
export const tally = (all: ReadonlyArray<Verdict>): Array<number> => verdicts.map((verdict) => all.filter((each) => each === verdict).length)
export const count = (rows: ReadonlyArray<Row>): Array<number> => tally(rows.map((row) => judge(row).verdict))
export const largest = (rows: ReadonlyArray<Row>): Array<Row> => rows.filter((row, i) => rows[i + 1]?.id !== row.id)
/** Without the name of the variant. */
export const nameOf = ({ id }: Row): string => id.split('+')[0]!
export const sizeOf = ({ size, unit }: Row) => `${size.toLocaleString('en')} ${unit}`

/** `label` stands after the name, and `more` is one more column at the end. */
export function results(rows: ReadonlyArray<Row>, label: (row: Row) => string = () => '', more?: [head: string, cell: (row: Row) => string]): string {
  const head = ['Scenario', 'Size', 'TanStack, ms', 'Ours, ms', 'TanStack ÷ ours', 'Again', 'Second pass differed, TanStack / ours', 'Faster', ...(more ? [more[0]] : [])]
  return table(head, rows.map((row) => {
    const { tanstack, hemotable, ratios, changes, verdict } = judge(row)
    return [`\`${nameOf(row)}\`${label(row)}`, sizeOf(row), ...[tanstack, hemotable].map(({ ms, min, max }) => spread(ms, min, max)), ...ratios.map(faster), `${percent(changes.tanstack)} / ${percent(changes.hemotable)}`, bold(verdict, verdict !== 'ours'), ...(more ? [more[1](row)] : [])]
  }))
}

/** Says who takes how many times as long as the other. */
export function whoTakes(ratios: ReadonlyArray<number>): string {
  const say = (some: ReadonlyArray<number>) => (some[0]! >= 1 ? `TanStack takes ${some.map(faster).join(' and ')} times as long as we do` : `we take ${some.map((ratio) => slower(1 / ratio)).join(' and ')} times as long as TanStack`)
  if (ratios.every((ratio) => ratio >= 1 === ratios[0]! >= 1)) return say(ratios)
  return ratios.map((ratio, pass) => `${say([ratio])} in the ${pass ? 'second' : 'first pass'}`).join(', and ')
}

/** Names these cases, with how many times as long we take in each pass. */
export const named = (rows: ReadonlyArray<Row>): string =>
  rows.map((row) => `\`${nameOf(row)}\` at ${sizeOf(row)} (${judge(row).ratios.map((ratio) => slower(1 / ratio)).join(' and ')})`).join(', ') || 'none'
export const lost = (rows: ReadonlyArray<Row>): Array<Row> => rows.filter((row) => judge(row).verdict === 'TanStack')
/** Within noise, but slower by more than the limit in one of the passes. */
export const isNearlyLost = (ratios: ReadonlyArray<number>): boolean => verdictOf(ratios) !== 'TanStack' && ratios.some((ratio) => verdictOf([ratio]) === 'TanStack')
export const nearlyLost = (rows: ReadonlyArray<Row>): Array<Row> => rows.filter((row) => isNearlyLost(judge(row).ratios))

/** How much the second pass differed: in the middle, and at most. */
export function changesOf(rows: ReadonlyArray<Row>, who: Contender): string {
  const all = rows.map((row) => judge(row).changes[who]).toSorted((a, b) => a - b)
  return `${percent(all[all.length >> 1]!)} / ${percent(all.at(-1)!)}`
}
/** Who went first in a pass. A file keeps the order. */
const firstOf = (pass: object) => Object.keys(pass).find((key) => contenders.includes(key as Contender))
/** In how many of these cases we went first, in each pass. */
export const wentFirst = (rows: ReadonlyArray<Row>): Array<number> =>
  [rows, rows.map(({ again }) => again)].map((passes) => passes.filter((pass) => firstOf(pass) === 'hemotable').length)
/** Whether the second pass always had the other one first. Then each goes first in half of the runs of every case and size. */
export const isSwapped = (rows: ReadonlyArray<Row>): boolean => rows.every((row) => firstOf(row) !== firstOf(row.again))
