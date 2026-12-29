import { engine } from '../src/engine/instance.ts'

/** Crashes the engine for real: an empty address with a length traps. */
export const crash = () => {
  const { x, handle } = engine()
  return x.ht_rank_numbers(handle, 0, 0, 0, 8, 0, 0)
}

/** Fills the engine's memory up to `spare` bytes, so that a call which needs more than that traps halfway. */
export const fill = (spare: number) => {
  const { x } = engine(), at = x.blood_alloc(spare, 16)
  for (let size = 2 ** 31; size >= 2 ** 16; size /= 2) while (x.blood_alloc(size, 16));
  x.blood_free(at, spare)
}
