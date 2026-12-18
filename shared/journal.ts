// Shared, module-agnostic infrastructure: atomic operations with full-state undo snapshots and a
// history log. A character module keeps its undoable state in `state` and runs every change through commit().
import { z } from 'zod'

export const UNDO_LIMIT = 40

export class RuleError extends Error {}
export const fail = (msg: string): never => {
  throw new RuleError(msg)
}
export const need = (ok: unknown, msg: string) => ok || fail(msg)
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
/** Signed integer with a real minus sign: +2, −1, 0. */
export const signed = (x: number) => (x > 0 ? `+${x}` : x < 0 ? `−${-x}` : '0')
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export const TxZ = z.object({ seq: z.number().int(), at: z.number(), kind: z.string(), title: z.string(), lines: z.array(z.string()) })
export type Tx = z.infer<typeof TxZ>

export interface Journal<S> {
  seq: number
  state: S
  history: Tx[]
  undo: { seq: number; state: S }[]
}

export interface Step<S> {
  kind: string
  title: string
  /** Mutates the private draft; returns history detail lines. Throwing aborts the whole operation. */
  run: (draft: S) => string[] | void
}

/** Runs one operation on a private copy of the state: either all of it applies or none of it does. */
export function commit<S, J extends Journal<S>>(j: J, step: Step<S>, now = Date.now()): J {
  const draft = structuredClone(j.state)
  const lines = step.run(draft) ?? []
  const seq = j.seq + 1
  return {
    ...j,
    seq,
    state: draft,
    history: [...j.history, { seq, at: now, kind: step.kind, title: step.title, lines }],
    undo: [...j.undo, { seq, state: j.state }].slice(-UNDO_LIMIT),
  }
}

/** Restores the complete state from before the latest operation and drops its history entry. */
export function undo<S, J extends Journal<S>>(j: J): J {
  const last = j.undo.at(-1) ?? fail('Nothing to undo')
  return { ...j, state: last.state, history: j.history.filter((t) => t.seq !== last.seq), undo: j.undo.slice(0, -1) }
}
