// Writes README.md of a results folder from the files next to it. Every number that was measured comes from those files, so do not
// edit the page by hand. Usage: node src/readme.ts <folder>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { median } from './browser.ts'
import { sizes as coldSizes, type ColdRow } from './cold-start.ts'
import { cases as keptCases } from './kept-table.ts'
import { pageScenarios } from './scenarios/pages.ts'
import { firstPage } from './scenarios/shared.ts'
import { bold, changesOf, count, faster, isNearlyLost, isSwapped, largest, LEAST, lost, named, nameOf, nearlyLost, percent, results, slower, spread, judge, table, tally, verdictOf, wentFirst } from './summary.ts'
import { step1 } from './step1.ts'
import { saved, scenariosOf, withLists, withoutSaved } from './variants.ts'
import type { Contender, Row } from './run-hemotable.ts'
import type { Scenario } from './types.ts'

interface About { startedAt: string; finishedAt?: string; machine: string; cores?: number; system: string; chromium: string; tanstack: string; table: string }
interface Rows extends About { rows: Array<Row> }
interface Cold extends About { pages: number; rows: Array<Omit<ColdRow, 'again'> & Partial<Pick<ColdRow, 'again'>>> }
interface Kept extends About { rows: Array<{ id: string; size: number; role: Contender | 'spike'; load: number; asIs: Array<number>; kept: Array<number> }> }
interface Gate extends About { size: number; limit: number; passed: boolean; tasks: Array<{ id: string; load: Array<number>; ratio: number; spike: Array<unknown> }> }
interface Size { table: string; tanstack: string; bytes: { hemotable: number; tanstack: Record<string, number> } }

const all = (values: ReadonlyArray<number>) => spread(median(values), Math.min(...values), Math.max(...values))
const range = (values: ReadonlyArray<number>) => `${Math.min(...values).toFixed(2)} to ${Math.max(...values).toFixed(2)}`
const time = ({ startedAt }: About) => startedAt.slice(0, 16).replace('T', ' ')
const number = (value: number) => value.toLocaleString('en')

/** Refuses a file that broke off, or that has other cases than it should. */
function check(file: string, { finishedAt }: About, found: ReadonlyArray<string> = [], expected: ReadonlyArray<string> = []): void {
  if (!finishedAt) throw new Error(`${file} was not finished`)
  if (found.join() === expected.join()) return
  const missing = expected.filter((each) => !found.includes(each)), extra = found.filter((each) => !expected.includes(each))
  throw new Error(`${file} has other cases than it should. Missing: ${missing.join(', ') || 'none'}. Too many: ${extra.join(', ') || 'none'}. Otherwise one is there twice, or the order differs.`)
}
const casesOf = (all: ReadonlyArray<Pick<Scenario, 'id' | 'sizes'>>) => all.flatMap(({ id, sizes }) => sizes.map((size) => `${id} ${size}`))

/** Throws if a file is missing, was not finished, or lacks a case. */
export function page(folder: string): string {
  const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(folder, file), 'utf8'))
  const scenarios = read<Rows>('scenarios.json'), lists = read<Rows>('lists.json'), pages = read<Rows>('pages.json'), fresh = read<Rows>('fresh.json')
  const cold = read<Cold>('cold-start.json'), kept = read<Kept>('kept-table.json'), size = read<Size>('size.json')
  const gates = readdirSync(folder).flatMap((file) => file.match(/^gate-(\d+)\.json$/)?.[1] ?? []).map(Number).sort((a, b) => a - b).map((run) => ({ run, ...read<Gate>(`gate-${run}.json`) }))

  for (const [file, data, expected] of [['scenarios.json', scenarios, scenariosOf(step1)], ['lists.json', lists, withLists], ['pages.json', pages, pageScenarios], ['fresh.json', fresh, withoutSaved]] as const)
    check(file, data, data.rows.map(({ id, size }) => `${id} ${size}`), casesOf(expected))
  check('cold-start.json', cold, cold.rows.map(({ size }) => `page-open ${size}`), coldSizes.map((size) => `page-open ${size}`))
  check('kept-table.json', kept)
  for (const gate of gates) check(`gate-${gate.run}.json`, gate)
  if (!gates.length) throw new Error('There is no run of the gate')

  // Runs of the gate add up over time, so they may come from other systems.
  const files: Array<About> = [scenarios, lists, pages, fresh, cold, kept]
  /** Something that has to be the same in every file that has it. */
  const only = (key: 'machine' | 'cores' | 'system' | 'chromium' | 'tanstack') => {
    const found = new Set([...files, size].flatMap((file: Partial<About>) => file[key] ?? []))
    if (found.size !== 1) throw new Error(`The files differ in ${key}: ${[...found].join(', ')}`)
    return [...found][0]
  }
  const everyRow = [scenarios, lists, pages, fresh].flatMap(({ rows }) => rows), differed = everyRow.filter(({ same }) => !same)
  const top = largest(scenarios.rows), samples = everyRow.flatMap((row) => [judge(row).tanstack.samples, judge(row).hemotable.samples])
  const large = [["TanStack's scenarios", scenarios], ['With both lists read', lists], ['Page tasks', pages], ['Without saved work', fresh]] as const
  const unswapped = large.filter(([, { rows }]) => !isSwapped(rows))
  const loads = [...everyRow, ...cold.rows, ...kept.rows].map(({ load }) => load)
  const label = (row: Row) => (saved.includes(nameOf(row)) ? ' (saved work)' : '')
  /** The same case in the table of the scenarios as they are. */
  const plain = (row: Row) => judge([...scenarios.rows, ...pages.rows].find((other) => other.id === nameOf(row) && other.size === row.size)!).ratios.map(faster).join(' and ')
  /** Both ratios of a scenario at its largest size, as it is and with both lists read. */
  const [asIs, withBoth] = [top, lists.rows].map((rows) => (name: string) => judge(rows.find((row) => nameOf(row) === name)!).ratios) as [(name: string) => Array<number>, (name: string) => Array<number>]
  const times = (ratios: ReadonlyArray<number>) => ratios.map(faster).join(' and '), timesOurs = (ratios: ReadonlyArray<number>) => ratios.map((ratio) => slower(1 / ratio)).join(' and ')
  const colds = cold.rows.map((row) => {
    const passes = [row, ...(row.again ? [row.again] : [])], ratios = passes.map(({ tanstack, hemotable }) => median(tanstack) / median(hemotable))
    const changes = (['tanstack', 'hemotable'] as const).map((who) => passes.slice(1).map((again) => percent(Math.abs(median(again[who]) / median(row[who]) - 1))).join())
    return { row, ratios, verdict: verdictOf(ratios), changes }
  })
  const namedColds = (some: typeof colds) => some.map(({ row, ratios }) => `${number(row.size)} rows (${timesOurs(ratios)})`).join(', ') || 'none'
  const coldLost = namedColds(colds.filter(({ verdict }) => verdict === 'TanStack'))
  /** One line for each kind of measurement, about some of its cases. */
  const perKind = (some: (rows: ReadonlyArray<Row>) => ReadonlyArray<Row>, someColds: string) => `- **In its scenarios, at any size:** ${named(some(scenarios.rows))}.
- **With both lists read:** ${named(some(lists.rows))}.
- **In the page tasks:** ${named(some(pages.rows))}.
- **Without saved work:** ${named(some(fresh.rows))}.
- **In the first table of a new page:** ${someColds}.`
  /** The part of TanStack that has the same features as ours. */
  const rival = 'Sort, filter and paginate', rivalBytes = size.bytes.tanstack[rival]
  if (!rivalBytes) throw new Error(`size.json has no size for "${rival}"`)
  const headline = (what: string, [won, noise, less]: Array<number>) => [what, String(won), String(noise), bold(String(less), !!less)]
  const run = (what: string, file: Rows) => [what, `\`${file.table}\``, time(file), range(file.rows.map(({ load }) => load)), changesOf(file.rows, 'tanstack'), changesOf(file.rows, 'hemotable'), `${wentFirst(file.rows).join(' and ')} of ${file.rows.length}. At the largest size ${wentFirst(largest(file.rows)).join(' and ')} of ${largest(file.rows).length}`]
  const cases = [...new Set(kept.rows.map(({ id, size }) => `${id} ${size}`))].map((key) => kept.rows.filter(({ id, size }) => key === `${id} ${size}`))
  const effect = (row?: Kept['rows'][number]) => (row ? `${median(row.asIs).toFixed(3)} → ${median(row.kept).toFixed(3)} (${(median(row.asIs) / median(row.kept)).toFixed(2)})` : '')
  const keptMissing = keptCases.filter(([id, size]) => !kept.rows.some((row) => row.id === id && row.size === size))
  const tasks = gates.at(-1)!.tasks.map(({ id }) => id)

  return `# Results of step 1

<!-- Written by src/readme.ts from the files in this folder. Do not edit it by hand. -->

Our table against TanStack Table ${only('tanstack')}, measured on ${[...new Set(files.map((file) => file.startedAt.slice(0, 10)))].sort().join(' and ')}.

${table(['', 'Faster', 'Within noise', 'Slower'], [
    headline(`TanStack's ${top.length} scenarios that step 1 covers, each at its largest size`, count(top)),
    headline(`**The same, with the lists \`rowsById\` and \`flatRows\` read as well**`, count(lists.rows)),
    headline(`TanStack's scenarios at all their sizes, ${scenarios.rows.length} rows`, count(scenarios.rows)),
    headline(`${largest(pages.rows).length} page tasks of our own, ${pages.rows.length} rows`, count(pages.rows)),
    headline(`The ${saved.length} of all these that start from saved work, without it, ${fresh.rows.length} rows`, count(fresh.rows)),
    headline(`The first table of a new page, at ${cold.rows.length} sizes`, tally(colds.map(({ verdict }) => verdict))),
  ])}

**Which of the first two rows counts for you?** TanStack makes the lists \`rowsById\` and \`flatRows\` together with the rows of each row model. We make each list when somebody first reads it, and no scenario does. An app that never reads them does not wait for them, so the first row is fair for it. It is not fair for an app that reads them, and \`table.getRow(id)\` does: it looks in \`rowsById\`, so its first call makes that list for all rows. In the second row, both lists of every row model are read. An app that reads only some of them lies in between.

**Where TanStack is faster**, with how many times as long we take:

${perKind(lost, coldLost)}

**"Faster" and "slower" mean by more than ${percent(LEAST)} in both of two passes.** Anything else is "within noise". We were slower by more than that in only one of the passes in these cases:

${perKind(nearlyLost, namedColds(colds.filter(({ ratios }) => isNearlyLost(ratios))))}

This rule was chosen after a first look at the results. The rule before it compared the gap with how much the two passes differed, and it hid a clear loss (\`sort-custom\` at that time), because both libraries had drifted in the same direction.${colds.every(({ ratios }) => ratios.length > 1) ? '' : ' The first table of a new page was measured in one pass so far, and is judged by that one.'}

## How it was measured

${table(['', ''], [
    ['Machine', `${only('machine')}, ${only('cores')} cores, ${only('system')}`],
    ['Browser', `Chromium ${only('chromium')}, headless, started by Playwright`],
    ['TanStack', `\`@tanstack/table-core\` ${only('tanstack')} from npm`],
  ])}

${table(['Table on this page', 'Our table', 'Started (UTC)', 'Load', "TanStack's second pass differed, middle / most", 'Ours differed, middle / most', 'We went first, in the first and second pass'], [
    ...large.map(([what, file]) => run(what, file)),
    ...([['The first table of a page', cold], ['The harness and compiled code', kept]] as const).map(([what, file]) => [what, `\`${file.table}\``, time(file), range(file.rows.map(({ load }) => load)), '', '', '']),
  ])}

- **Load.** The load average was ${range(loads)} during these measurements, on ${only('cores')} cores. Each row in the files has its own.
- **TanStack's harness.** The scenarios, the TanStack driver, warm-up, sampling and output hashing are TanStack's own and unchanged. [Our driver](../../src/drivers/hemotable.ts) is one call. The page tasks ([\`pages.ts\`](../../src/scenarios/pages.ts)) and the stricter variants ([\`variants.ts\`](../../src/variants.ts)) are ours.
- **Same conditions.** Both run in the same browser, on the same data, each case in a new page.
- **Turns.** They take turns going first, and in the second pass the other one goes first.${unswapped.length ? ` **Not yet in these tables: ${unswapped.map(([what]) => what).join(', ')}.** There the same one went first in both passes, and the last column shows how often it was ours.` : ''}
- **Times** are the median of ${Math.min(...samples)} to ${Math.max(...samples)} samples in milliseconds, with the smallest and largest sample behind it. Every sample uses a new table.
- **Two passes.** The tables show the times of the first pass and the ratios of both. Ratios are never rounded in our favor.
- **Output.** ${differed.length ? `**It differed in ${named(differed)}.**` : `Both returned the same in all ${number(everyRow.length)} rows of the four large tables.`} For \`read-values\` and \`open-and-close\` this proves little, because they return only a count.

Run it again, from \`bench/\`. The second command takes every measurement in order and writes this page:

\`\`\`sh
npm ci && npx playwright install chromium
npm run measure
\`\`\`

## TanStack's scenarios

- **No scenario reads \`rowsById\` or \`flatRows\`.** Where a scenario makes rows while the clock runs, TanStack's time includes making these lists, and ours does not. The [next table](#with-both-lists-read) has the times with both.
- **\`search-as-you-type\` starts from saved work.** The table was sorted by name before the clock starts. We keep the order of all names and the copy of their text. The search covers all columns, so the text of four more is copied while the clock runs. TanStack sorts the rows that match again with each letter. The times [without saved work](#without-saved-work) are further down.
- **\`growing-log\`:** new data costs us nothing until it is read, and the scenario reads one page. That is work put off, and an app that reads all rows does it then. TanStack takes ${times(asIs('growing-log'))} times as long as we do here, and ${times(withBoth('growing-log'))} times with both lists read.
- **\`server-side-list\`** registers row selection in TanStack, as the scenario asks. Our table does not have that yet. Nothing in the scenario reads it.
- **\`many-tables\` and \`open-and-close\`** count tables, not rows.

${results(scenarios.rows, label)}

## With both lists read

The same scenarios at their largest size. Both libraries also read \`rowsById\` and \`flatRows\` of every row model that the scenario asks for, while the clock runs. The last column has the ratios of the table above.

**TanStack does some of this before the clock starts.** Many scenarios make all rows there, and TanStack makes their two lists with them. We make those lists when the scenario reads them, so for us they are on the clock.

**\`paginate\`** is one of them. We make \`rowsById\` of all rows once for all its page changes, and \`flatRows\` only for the ${firstPage.pageSize} rows of each page. We take ${timesOurs(withBoth('paginate'))} times as long as TanStack there, and ${timesOurs(asIs('paginate'))} times without the lists.

${results(lists.rows, label, ['Without the lists', plain])}

## Page tasks

What a person waits for in a table that shows ${firstPage.pageSize} rows at a time. Only the rows on the page are read, and neither of the two lists.

- **\`page-flip\` starts from saved work.** The column was sorted before the clock starts. We keep the order and read it backwards. TanStack sorts again. It says nothing about a first sort.
- **\`page-filter\` and \`page-filter-intl\` start from saved work.** They type four letters into a table that was sorted before the clock starts. We keep that order, and copy the text of the names while the clock runs. TanStack sorts the rows that match again with each letter.
- **The \`-intl\` tasks** have accents in the names. There, JavaScript has to lower-case the text before the engine gets it.

${results(pages.rows, label)}

## Without saved work

The scenarios that are labelled above, with our table told to give up all that its engine holds (\`dispose()\`) just before the clock starts. It then copies and sorts everything again, and it also has to start its engine again from the compiled code. TanStack has nothing to give up and does the same as before. Both keep the values that they have read from the records. The last column has the ratios with saved work.

No other scenario starts from saved work of ours. [A test](../../test/variants.test.ts) looks for anything left in the engine before the clock starts. It also finds \`refresh-data\`, but there each step sets new data, which takes all of it away.

${results(fresh.rows, undefined, ['With saved work', plain])}

## The first table of a page

Our table compiles and starts its engine the first time a page sorts or searches. That is part of the first \`page-open\` a visitor sees, but **the tables above do not show it**, because the harness warms up first. So it was measured on its own, in ${cold.pages} new pages per contender, size and pass, one run each, without a warm-up. The table is opened, sorted by name, and its first page is read.

${table(['Rows', 'TanStack, ms', 'Ours, ms', "The engine's start alone, ms", 'TanStack ÷ ours', 'Again', 'Second pass differed, TanStack / ours', 'Faster'], colds.map(({ row, ratios, changes, verdict }) =>
    [number(row.size), all(row.tanstack), all(row.hemotable), all(row.engine), faster(ratios[0]!), ...(ratios.length > 1 ? [faster(ratios[1]!), changes.join(' / ')] : ['not measured', '']), bold(verdict, verdict !== 'ours')]))}

- **The engine's start** is part of our time at every size, so it weighs most in small tables. We are slower than TanStack at: ${coldLost}.
- The start was timed in pages of its own, so it is not an exact part of the time next to it. Downloading and parsing the script is in none of these numbers.

## The harness and compiled code

The harness forces a garbage collection before each sample. If no table is alive at that moment, V8 throws away compiled code that was made for tables, and the sample runs partly in slower code. V8's own trace (\`--trace-deopt\`) showed this for both libraries in \`core-flat\`, and showed none of it with one table kept alive.

An app has a table on screen, so it should not see this. TanStack's harness was not changed for it, and **all results above include it**. In each cell: as measured → with one used table kept alive (how many times as long the first took). Medians of ${kept.rows[0]!.asIs.length} pages each, in ms.

${table(['Scenario', 'Size', 'TanStack', 'Ours', 'Spike', 'TanStack ÷ ours'], cases.map((rows) => {
    const [tanstack, ours, spike] = (['tanstack', 'hemotable', 'spike'] as const).map((role) => rows.find((row) => row.role === role))
    return [`\`${rows[0]!.id}\``, number(rows[0]!.size), effect(tanstack), effect(ours), effect(spike), (['asIs', 'kept'] as const).map((way) => faster(median(tanstack![way]) / median(ours![way]))).join(' → ')]
  }))}
${keptMissing.length ? `\nNot measured yet: ${keptMissing.map(([id, size]) => `\`${id}\` at ${number(size)}`).join(', ')}.\n` : ''}
## The speed gate

Step 1 may take at most ${gates.at(-1)!.limit.toFixed(2)} times as long as the spike on its ${tasks.length} page tasks at ${number(gates.at(-1)!.size)} rows. The numbers are our time divided by the spike's, each the median of ${gates.at(-1)!.tasks[0]!.spike.length} pages. There is one row for each \`gate-*.json\` in this folder.

${table(['Run', 'Started (UTC)', 'Machine', 'Our table', 'Load', ...tasks.map((id) => `\`${id}\``), ''], gates.map((gate) => [String(gate.run), time(gate), `${gate.machine}, ${gate.system}, Chromium ${gate.chromium}`, `\`${gate.table}\``, range(gate.tasks.flatMap((task) => task.load)), ...tasks.map((id) => { const { ratio } = gate.tasks.find((task) => task.id === id)!; return bold(ratio.toFixed(3), ratio > gate.limit) }), gate.passed ? 'passed' : '**failed**']))}

- **Runs that failed:** ${gates.filter(({ passed }) => !passed).map((gate) => `run ${gate.run} with \`${gate.table}\``).join(', ') || 'none'}.
- **After \`699ff80\`**, copying text into the engine was made faster (\`96f6fdd\`). The limit and the spike stayed as they were.
- **\`96f6fdd with changes\`** is the code of \`e0719e2\` just before it was committed. It reads single values faster, because \`sort-custom\`, \`filter-custom\` and \`read-values\` were slower than TanStack.

## Download size

Minified and compressed with Brotli, dependencies included, both measured the same way ([\`size.ts\`](../../src/size.ts)). An app downloads all of ours, whatever it uses, but of TanStack only what it imports.

${table(['', 'Bytes'], [[`Ours, \`${size.table}\``, number(size.bytes.hemotable)], ...Object.entries(size.bytes.tanstack).map(([what, bytes]) => [`TanStack: ${what.toLowerCase()}`, number(bytes)])])}

- **Compare ours with "${rival.toLowerCase()}".** Ours has only what step 1 covers: the same features, plus the search over all columns. It is **${slower(size.bytes.hemotable / rivalBytes)} times as large**.
- **"Everything" has far more in it:** grouping, aggregation, facets, expanding, row selection, cell selection and spanning, row pinning, and column visibility, order, pinning, sizing and resizing. Ours has none of these yet, and it will grow with steps 2 and 3.

## Not measured

- Firefox, Safari, and any other machine.
- Memory.
- Drawing the page. These times end when the values have been read.
- TanStack's other scenarios, which need grouping, totals, facets, nested rows, selection or column features. They come with steps 2 and 3.
`
}

if (import.meta.main) {
  const [folder] = process.argv.slice(2)
  if (!folder) throw new Error('Usage: node src/readme.ts <folder>')
  writeFileSync(path.join(folder, 'README.md'), page(folder))
}
