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
/** `tables` holds the open tables. One that is not in it is lost. `ends` says that it stops when the current task ends. */
export interface Engine { x: EngineExports; handle: bigint; tables: Set<object>; ends?: boolean }

/** No window and no web worker. */
export const host = { server: typeof window === 'undefined' && !('WorkerGlobalScope' in globalThis) }

/** Thrown when a table is used after its engine is gone. */
export class LostTable extends Error {}
/** Thrown by a call that crashed the engine, with what the engine threw as `cause`. */
export class EngineCrash extends Error {}

let module: WebAssembly.Module | undefined
export let running: Engine | undefined

function compile() {
  // toolchain/embed.mjs describes the text.
  const bytes = new Uint8Array(wasm.length)
  let length = 0
  for (let i = 0; i < wasm.length; i++) {
    let code = wasm.charCodeAt(i)
    if (code > 98) code = (code - 98) * 64 + wasm.charCodeAt(++i)
    bytes[length++] = code - 35
  }
  try { return new WebAssembly.Module(bytes.subarray(0, length)) } catch (cause) {
    throw new Error("The table engine could not be compiled. If this page has a Content Security Policy, add 'wasm-unsafe-eval' to script-src.", { cause })
  }
}

function start(): Engine {
  if (typeof WebAssembly === 'undefined') throw new Error('The table engine needs WebAssembly, which this browser does not have.')
  module ??= compile()
  const x = guarded(new WebAssembly.Instance(module).exports)
  x.__wasm_call_ctors()
  return { x, handle: x.ht_open(), tables: new Set() }
}

/**
 * The exports, with a throw from inside turned into an EngineCrash. The engine has no imports, so it can only throw
 * when it traps or runs out of stack. Either may leave it half-changed, so it is dropped, and later calls to it fail
 * with that same crash. Cleaning up after a crash therefore cannot hide what caused it. With a full stack there may be no
 * room to make the EngineCrash. Then a bare RangeError comes out, and the engine is dropped all the same.
 */
function guarded(exports: WebAssembly.Exports) {
  const x = { memory: exports.memory } as WebAssembly.Exports & EngineExports & { __wasm_call_ctors(): void }
  let crash: EngineCrash | undefined
  for (const [name, call] of Object.entries(exports)) {
    if (typeof call !== 'function') continue
    x[name] = (...args: Array<number | bigint>) => {
      if (crash) throw crash
      try { return call(...args) } catch (cause) {
        if (running?.x === x) running = undefined
        throw crash = new EngineCrash('The table engine crashed.', { cause })
      }
    }
  }
  return x
}

export function engine(): Engine {
  running ??= start()
  // Nothing unmounts on a server, so all tables give up their memory when the task ends. Between two tasks nothing reads it.
  if (host.server && !running.ends) {
    running.ends = true
    // In Node a timer would keep the process alive.
    ;(setTimeout(stop) as { unref?(): void }).unref?.()
  }
  return running
}
/** Drops the engine and everything in it. */
export function stop(): void { running = undefined }
export const openTables = (): number => running?.tables.size ?? 0
export const memoryBytes = (): number => running?.x.memory.buffer.byteLength ?? 0

/** Runs `work`, and once more if the engine crashed. `work` must make its tables again when they are lost. */
export function attempt<T>(query: string, work: () => T): T {
  try { return work() } catch (error) { if (!isGone(error)) throw error }
  try { return work() } catch (error) {
    if (!isGone(error)) throw error
    throw new Error(`The table engine failed twice on: ${query}`, { cause: error })
  }
}
// A crash in work that `work` itself called may have taken its tables along, which shows as a LostTable.
const isGone = (error: unknown) => error instanceof EngineCrash || error instanceof LostTable
