import { expect, test } from 'vitest'
import { ColumnValues, Kind } from '../src/values.ts'

const of = (...values: Array<unknown>) => new ColumnValues(values.length, (row) => values[row])
const { number, string, boolean, date, null: none, undefined: missing, other } = Kind

test('kinds has a bit for everything in the column', () => {
  const kinds = (...values: Array<unknown>) => of(...values).kinds()
  expect([kinds(), kinds(1, NaN), kinds('a', ''), kinds(true), kinds(new Date(0), new Date(NaN)), kinds(null), kinds(undefined)]).toEqual([0, number, string, boolean, date, none, missing])
  expect([kinds({}), kinds([1]), kinds(1n), kinds(() => 1), kinds(Symbol())]).toEqual([other, other, other, other, other])
  expect(kinds(1, 'a', null, undefined)).toBe(number | string | none | missing)
})
test('numbers and missing', () => {
  const values = of(3, null, true, false, undefined, new Date(7), NaN, -0)
  expect([...values.numbers()]).toEqual([3, 0, 1, 0, 0, 7, NaN, -0])
  expect([...values.missing()!]).toEqual([0, 0, 0, 0, 1, 0, 0, 0])
  expect(of(1, null).missing()).toBe(undefined)
  expect(() => of(1, 'a').numbers()).toThrow('bug')
})
test('each row is read once, whoever asks', () => {
  const read: Array<number> = []
  const values = new ColumnValues(3, (row) => { read.push(row); return row || undefined })
  values.read(2); values.read(0); values.read(0)
  values.kinds(); values.numbers(); values.missing(); values.read(1)
  expect(read).toEqual([2, 0, 1])
})
test('a reader that throws can be asked again', () => {
  let broken = true
  const values = new ColumnValues(3, (row) => { if (broken && row === 1) throw new Error('bad row'); return row })
  expect(() => values.numbers()).toThrow('bad row')
  broken = false
  expect([...values.numbers()]).toEqual([0, 1, 2])
})
test('a new reader serves the rows that were not read', () => {
  const values = of('a', 'b')
  values.read(0)
  values.follow((row) => row)
  expect([values.read(0), values.read(1)]).toEqual(['a', 1])
  values.follow(undefined)
  expect([values.read(0), values.read(1)]).toEqual(['a', 1])
})
test('kinds, numbers and missing describe what the newest reader gives', () => {
  const values = of(5, 6)
  values.read(0)
  values.follow(undefined)
  expect([values.kinds(), [...values.numbers()], [...values.missing()!]]).toEqual([number | missing, [5, 0], [0, 1]])
  values.follow(() => true)
  expect([values.kinds(), [...values.numbers()], values.missing(), values.read(1)]).toEqual([number | boolean, [5, 1], undefined, true])
})
