import { engine } from '../src/engine/instance.ts'

/** Crashes the engine for real: an empty address with a length traps. */
export const crash = () => {
  const { x, handle } = engine()
  return x.ht_rank_numbers(handle, 0, 0, 0, 8, 0, 0)
}
