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
/** The same column twice: read by calling a function, and by its key. */
const both = (...values: Array<unknown>) => {
  const records = values.map((v) => ({ v }))
  return [new ColumnValues(values.length, (row) => values[row]), new ColumnValues(values.length, (row) => records[row]!.v, { records, key: 'v' })]
}
test('a column that is read by its key holds the same', () => {
  const date = new Date(7)
  for (const list of [[], [1, NaN, -0], ['a', 'b'], [1, 2, null, true, undefined, date, 3], [1, 2, 'a', 3], [undefined, 1], [{}, 1]]) {
    const [called, keyed] = both(...list).map((values) => {
      const kinds = values.kinds()
      return { kinds, missing: values.missing(), numbers: kinds & (string | other) ? undefined : values.numbers(), values: list.map((_, row) => values.read(row)) }
    })
    expect(keyed).toEqual(called)
    expect(keyed!.values).toEqual(list)
  }
})
test('a loop over the rows in order leaves nothing to read for the rest', () => {
  const read: Array<number> = [], list = [3, 'a', undefined, null]
  const values = new ColumnValues(4, (row) => { read.push(row); return list[row] })
  values.read(2)
  expect(list.map((_, row) => values.next(row))).toEqual(list)
  expect([values.kinds(), [...values.missing()!], list.map((_, row) => values.next(row))]).toEqual([number | string | none | missing, [0, 0, 1, 0], list])
  expect(read).toEqual([2, 0, 1, 3])
})
test('a loop reads what it can from a column without a reader', () => {
  const values = of('a', 'b')
  values.next(0)
  values.follow(undefined)
  expect([values.next(0), values.next(1), values.kinds()]).toEqual(['a', undefined, string | missing])
  values.follow((row) => row)
  expect([values.next(1), values.kinds()]).toEqual([1, string | number])
})
test('a loop that stops halfway is finished by the rest', () => {
  for (const values of both(1, 2, 3, 4)) {
    expect([values.next(0), values.next(1), values.read(3), [...values.numbers()], values.kinds()]).toEqual([1, 2, 4, [1, 2, 3, 4], number])
  }
})
test('a record that cannot be read by its key can be asked again', () => {
  const records: Array<any> = [{ v: 0 }, null, { v: 2 }], values = new ColumnValues(3, () => 0, { records, key: 'v' })
  expect(() => values.numbers()).toThrow(TypeError)
  records[1] = { v: 1 }
  expect([...values.numbers()]).toEqual([0, 1, 2])
})
test('an accessor that has the whole column read runs once for every other row', () => {
  for (const first of [1, 'a']) {
    const read: Array<number> = [], list = [first, 2, 3, 4]
    const values: ColumnValues = new ColumnValues(4, (row) => { read.push(row); if (read.length === 2) values.kinds(); return list[row] })
    expect(list.map((_, row) => values.next(row))).toEqual(list)
    expect([values.kinds() & number, read]).toEqual([number, [0, 1, 1, 2, 3]])
  }
})
test('a getter that is read by its key runs once per row', () => {
  for (const list of [[1, 2, 'a', 3], [null, 1], [1, undefined, 2], [1, 2]]) {
    const read: Array<number> = [], records = list.map((v, row) => ({ get v() { read.push(row); return v } }))
    const values = new ColumnValues(list.length, (row) => records[row]!.v, { records, key: 'v' })
    values.kinds()
    expect(list.map((_, row) => values.read(row))).toEqual(list)
    expect(read).toEqual(list.map((_, row) => row))
  }
})
test('reading the whole column goes around the rows that were read before', () => {
  for (const list of [[1, 2, 3, 4, 5, 6], ['a', 'b', 'c', 'd', 'e', 'f'], [1, 'b', null, 'd', 5, undefined]]) for (const before of [[0], [5, 2], [1, 2, 4], [0, 1, 2, 3, 4, 5]]) {
    const read: Array<number> = [], records = list.map((v, row) => ({ get v() { read.push(row); return v } }))
    const values = new ColumnValues(6, (row) => records[row]!.v, { records, key: 'v' })
    expect([values.all(1)![0], ...before.map((row) => values.read(row))]).toEqual([list[0], ...before.map((row) => list[row])])
    expect([Array.from(values.all(3)!).slice(0, 3), values.read(4), Array.from(values.all()!)]).toEqual([list.slice(0, 3), list[4], list])
    expect(read.toSorted()).toEqual([0, 1, 2, 3, 4, 5])
  }
})
test('all stops at the last row, and does not call an accessor', () => {
  const [called, keyed] = both('a', 'b')
  expect([called!.all(), Array.from(keyed!.all(9)!)]).toEqual([undefined, ['a', 'b']])
  called!.kinds()
  expect(called!.all()).toEqual(['a', 'b'])
})
test('first is the first value that is there', () => {
  for (const [list, expected] of [[[undefined, null, 0, 'a'], 0], [['', 1], ''], [[null, undefined], undefined], [[], undefined]] as Array<[Array<unknown>, unknown]>) for (const values of both(...list)) expect(values.first()).toBe(expected)
})
