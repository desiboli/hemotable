// The one engine a page has. It starts with the first table and goes with the last, because its memory never shrinks.
import { wasm } from './wasm.ts'

type TableCall = (engine: bigint, table: number, ...args: Array<number>) => number
export interface EngineExports {
  memory: WebAssembly.Memory
  blood_alloc(bytes: number, align: number): number
  blood_free(at: number, bytes: number): void
  ht_open(): bigint
  ht_table_new(engine: bigint, rows: number): number
  ht_table_drop: TableCall
  ht_text_set: TableCall
  ht_rank_numbers: TableCall
  ht_rank_text: TableCall
  ht_rank_set: TableCall
  ht_mark_find: TableCall
  ht_mark_set: TableCall
  ht_filter: TableCall
  ht_sort: TableCall
  ht_window: TableCall
}
/** `tables` holds the open tables. One that is not in it is lost. */
export interface Engine { x: EngineExports; handle: bigint; tables: Set<object> }

/** No window and no web worker. */
export const host = { server: typeof window === 'undefined' && !('WorkerGlobalScope' in globalThis) }

/** Thrown when a table is used after its engine is gone. */
export class LostTable extends Error {}

let module: WebAssembly.Module | undefined
export let running: Engine | undefined

function compile() {
  const text = atob(wasm), bytes = new Uint8Array(text.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i)
  try { return new WebAssembly.Module(bytes) } catch (cause) {
    throw new Error("The table engine could not be compiled. If this page has a Content Security Policy, add 'wasm-unsafe-eval' to script-src.", { cause })
  }
}

function start(): Engine {
  if (typeof WebAssembly === 'undefined') throw new Error('hemotable needs WebAssembly, which this browser does not have.')
  module ??= compile()
  const exports = new WebAssembly.Instance(module).exports as unknown as EngineExports & { __wasm_call_ctors?(): void }
  exports.__wasm_call_ctors?.()
  return { x: exports, handle: exports.ht_open(), tables: new Set() }
}

export const engine = (): Engine => (running ??= start())
/** Drops the engine and everything in it. */
export function stop(): void { running = undefined }
export const openTables = (): number => running?.tables.size ?? 0
export const memoryBytes = (): number => running?.x.memory.buffer.byteLength ?? 0

/** Runs `work`, and once more if the engine crashed. `work` must make its tables again when they are lost. */
export function attempt<T>(query: string, work: () => T): T {
  try { return work() } catch (error) {
    // A crash in work that `work` itself called may have taken its tables along.
    if (!crashed(error) && !(error instanceof LostTable)) throw error
  }
  try { return work() } catch (error) {
    if (!crashed(error)) throw error
    throw new Error(`The table engine crashed twice on: ${query}`, { cause: error })
  }
}

/** A trap leaves the engine half-changed, so nothing in it can be used again. */
function crashed(error: unknown): boolean {
  // Without an engine there may be no WebAssembly to ask.
  if (!running || !(error instanceof WebAssembly.RuntimeError)) return false
  stop()
  return true
}
