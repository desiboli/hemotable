import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { page } from '../src/readme.ts'
import { isSwapped } from '../src/summary.ts'
import type { Row } from '../src/run-hemotable.ts'

const folder = path.join(import.meta.dirname, '../out/step-1')

test('the results page is what the files next to it give', () => {
  assert.equal(readFileSync(path.join(folder, 'README.md'), 'utf8'), page(folder))
})

for (const file of ['lists.json', 'fresh.json'])
  test(`each contender goes first in half of the runs of every case in ${file}`, () => {
    const { rows } = JSON.parse(readFileSync(path.join(folder, file), 'utf8')) as { rows: Array<Row> }
    assert.ok(rows.length > 0)
    assert.ok(isSwapped(rows))
  })
