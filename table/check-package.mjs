// Uses the built package as its users do, by its name. Run by `npm run test:package`.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const { name, exports, files } = JSON.parse(readFileSync('package.json', 'utf8'))
for (const file of [exports['.'].types, ...files]) assert(existsSync(file), `package.json names ${file}, which does not exist`)

const { constructTable } = await import(name)
const table = constructTable({ data: [{ n: 2 }, { n: 10 }, { n: 1 }], columns: [{ accessorKey: 'n' }], initialState: { sorting: [{ id: 'n', desc: true }] } })
assert.deepEqual(table.getRowModel().rows.map((row) => row.getValue('n')), [10, 2, 1])
