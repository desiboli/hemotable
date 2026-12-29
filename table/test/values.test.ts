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
/** 300 values of several kinds, their column read in both ways, and the rows whose value was read, in that order. */
const long = (read: (row: number) => void = () => {}) => [false, true].map((byKey) => {
  const list = Array.from({ length: 300 }, (_, row) => (row % 7 < 5 ? [row, `text ${row}`, undefined, null, new Date(row)][row % 7] : row)), rows: Array<number> = []
  const records = list.map((v, row) => ({ get v() { rows.push(row); read(row); return v } }))
  return { list, rows, values: new ColumnValues(300, (row) => records[row]!.v, byKey ? { records, key: 'v' } : undefined) }
})
const every = Array.from({ length: 300 }, (_, row) => row)
test('rows read in order, then from all over, then all of them, are each read once', () => {
  for (const { list, rows, values } of long()) {
    for (const row of [...every.slice(0, 100), 250, 7, 101, 100, 102, 103, 299, 104]) expect(values.read(row)).toBe(list[row])
    expect(rows).toEqual([...every.slice(0, 100), 250, 101, 100, 102, 103, 299, 104])
    expect(every.map((row) => values.next(row))).toEqual(list)
    expect(values.kinds()).toBe(number | string | date | none | missing)
    expect(every.map((row) => values.read(row))).toEqual(list)
    expect(rows.toSorted((a, b) => a - b)).toEqual(every)
  }
})
test('a pair of rows is read once, whichever comes first, as when a sort compares neighbors', () => {
  for (const { list, rows, values } of long()) {
    for (const row of every.slice(1)) expect([values.read(row), values.read(row - 1)]).toEqual([list[row], list[row - 1]])
    expect(rows).toEqual([1, 0, ...every.slice(2)])
    expect(every.map((row) => values.read(row))).toEqual(list)
    expect([values.missing()!.indexOf(1), values.missing()!.lastIndexOf(1), rows.length]).toEqual([list.indexOf(undefined), list.lastIndexOf(undefined), 300])
  }
})
test('an accessor that throws halfway is asked again for that row only', () => {
  let broken = true
  for (const how of ['read', 'kinds'] as const) for (const { list, rows, values } of long((row) => { if (broken && row === 150) throw new Error('bad row') })) {
    broken = true
    expect(() => { for (const row of every) values.read(row) }).toThrow('bad row')
    expect(() => values.kinds()).toThrow('bad row')
    expect([values.read(151), values.read(149)]).toEqual([list[151], list[149]])
    broken = false
    if (how === 'kinds') values.kinds()
    expect(every.map((row) => values.read(row))).toEqual(list)
    expect(rows).toEqual([...every.slice(0, 151), 150, 151, 150, ...every.slice(152)])
  }
})
test('an accessor may read other rows of its column, or all of them, while rows are read in order', () => {
  for (const [others, reads] of [[(row: number) => [row + 1], 300], [(row: number) => (row > 100 ? [100, 3] : [299]), 300], [() => undefined, 301]] as Array<[(row: number) => Array<number> | undefined, number]>) {
    const read: Array<number> = []
    let isInside = false
    const values: ColumnValues = new ColumnValues(300, (row) => {
      read.push(row)
      if (isInside || row % 50 !== 20) return `text ${row}`
      isInside = true
      const rows = others(row)
      if (rows) for (const other of rows) values.read(other)
      else values.kinds()
      isInside = false
      return `text ${row}`
    })
    expect(every.map((row) => values.read(row))).toEqual(every.map((row) => `text ${row}`))
    expect([values.kinds(), read.length]).toEqual([string, reads])
  }
})
test('an accessor that reads its own row leaves the value that it returned last', () => {
  for (const before of [0, 5]) {
    let depth = 0
    const values: ColumnValues = new ColumnValues(9, (row) => { if (row !== 5 || depth) return 'inner'; depth++; values.read(row); return 'outer' })
    for (let row = 0; row < before; row++) values.read(row)
    expect([values.read(5), values.read(5), values.all() ?? values.kinds(), values.read(5)]).toEqual(['outer', 'outer', string, 'outer'])
  }
})
test('reading a value again does not count as more once nobody can read the rest', () => {
  const values = of('a', 'b', 'c', 'd')
  for (const row of [0, 2, 1]) values.read(row)
  values.follow(undefined)
  expect([values.reach, values.read(2), values.read(3), values.read(0), values.reach]).toEqual([3, 'c', undefined, 'a', 3])
})
