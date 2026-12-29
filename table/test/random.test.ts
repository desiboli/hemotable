import { settle } from './helpers.ts'
import { difference, randomCase } from './random.ts'
import { expect, test } from './table.ts'

const cases = Number(process.env.CASES ?? 500)
test(`${cases} random tables sort as in TanStack`, async () => {
  for (let seed = 1; seed <= cases; seed++) {
    expect(difference(randomCase(seed, { sorting: true, filtering: false })), `seed ${seed}`).toBe(null)
    // Memory of finished cases is only given back between tasks.
    if (seed % 100 === 0) await settle()
  }
}, 600_000)
