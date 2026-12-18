// The Stone Engine: progression, the two independent Stone pools, redistribution cost and validation.
// Pure functions only; engine.ts turns a validated allocation into an atomic operation.
import { fail, need } from '@shared/journal'
import { type Allocation, type Power, POWER, type Profile, type Rules, STATS, type Stat } from './schema'

export type Pool = 'stat' | 'power'
export const POOL_NAME: Record<Pool, string> = { stat: 'Stat Stones', power: 'Power Stones' }
/** combat: Complex Action, up to Mobility. outside: Free Action, up to Mobility × factor, once per Scene or Rest.
 *  allocate: level-ups, rewards and setup; no limit, never counts as a redistribution. */
export type Mode = 'combat' | 'outside' | 'allocate'

export interface Reserves {
  stat: number
  power: number
  mobility: number
}

/** Stones and Mobility for the character's level plus manual adjustments. Levels past the table are an error, never extrapolated. */
export function reserves(p: Profile, r: Rules): Reserves {
  const row = r.progression[p.level - 1] ?? fail(`Level ${p.level} is not in the progression table (it has ${r.progression.length} levels)`)
  return { stat: Math.max(0, row.stat + p.bonus.stat), power: Math.max(0, row.power + p.bonus.power), mobility: Math.max(0, row.mobility + p.bonus.mobility) }
}
export const limit = (mode: Mode, res: Reserves, r: Rules) => (mode === 'combat' ? res.mobility : mode === 'outside' ? res.mobility * r.outOfCombatFactor : Infinity)

const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
export const assigned = (a: Allocation): Record<Pool, number> => ({ stat: total(a.stat), power: total(a.power) })
/** Unassigned Stones per pool; negative when a lower level left the pool overspent. */
export function unassigned(a: Allocation, res: Reserves): Record<Pool, number> {
  const s = assigned(a)
  return { stat: res.stat - s.stat, power: res.power - s.power }
}

/** Stones moved within one pool. Unassigned Stones are a destination too, so moving one Stone from A to B costs 1, not 2.
 *  With freshStones 'free', placing unassigned Stones costs nothing: only Stones taken out of a destination count. */
function moved(from: Record<string, number>, to: Record<string, number>, freshFree: boolean) {
  let added = 0
  let removed = 0
  for (const k of Object.keys(to)) {
    const d = (to[k] ?? 0) - (from[k] ?? 0)
    if (d > 0) added += d
    else removed -= d
  }
  // Positive differences including the unassigned "destination": arrivals elsewhere, plus (removed − added) Stones going back to unassigned.
  return freshFree ? removed : Math.max(added, removed)
}
export function cost(from: Allocation, to: Allocation, r: Rules) {
  const free = r.freshStones === 'free'
  return { stat: moved(from.stat, to.stat, free), power: moved(from.power, to.power, free) }
}
export const totalCost = (c: Record<Pool, number>) => c.stat + c.power

/** One Stone more or less on one destination. Stat Stones only go to Statistics, Power Stones only to Features. */
export function adjust(a: Allocation, pool: Pool, key: string, delta: number): Allocation {
  const keys: readonly string[] = pool === 'stat' ? STATS : POWER
  need(keys.includes(key), pool === 'stat' ? 'Stat Stones can only go to Statistics' : 'Power Stones can only go to Features that take them')
  const next = structuredClone(a)
  const rec = next[pool] as Record<string, number>
  const v = (rec[key] ?? 0) + delta
  need(v >= 0, 'No Stone there to remove')
  rec[key] = v
  return next
}

export interface Check {
  cost: Record<Pool, number>
  limit: number
  problems: string[]
}
/** Everything that blocks confirming `to`. Stones cannot cross pools: each pool is counted against its own reserve. */
export function check(from: Allocation, to: Allocation, mode: Mode, res: Reserves, r: Rules, outsideUsed: boolean): Check {
  const c = cost(from, to, r)
  const lim = limit(mode, res, r)
  const problems: string[] = []
  const values = [...Object.values(to.stat), ...Object.values(to.power)]
  if (!values.every((v) => Number.isInteger(v) && v >= 0)) problems.push('Every allocation must be a whole number of 0 or more')
  const free = unassigned(to, res)
  for (const p of ['stat', 'power'] as const) if (free[p] < 0) problems.push(`${POOL_NAME[p]}: ${-free[p]} more assigned than you have (${res[p]})`)
  const n = totalCost(c)
  if (mode !== 'allocate') {
    if (n === 0) problems.push('Nothing moves yet')
    if (n > lim) problems.push(`Moves ${n} Stones; the limit ${mode === 'combat' ? 'in combat is Mobility' : `out of combat is Mobility × ${r.outOfCombatFactor}`} (${lim})`)
    if (mode === 'outside' && outsideUsed) problems.push(`The out-of-combat redistribution is used until the next ${r.recovery === 'scene' ? 'Scene or Rest' : 'Rest'}`)
  } else if (sameAllocation(from, to)) problems.push('Nothing changes yet')
  return { cost: c, limit: lim, problems }
}

export const sameAllocation = (a: Allocation, b: Allocation) => STATS.every((t) => a.stat[t] === b.stat[t]) && POWER.every((f) => a.power[f] === b.power[f])

/** Per-destination differences, for the preview. */
export function changes(from: Allocation, to: Allocation) {
  const stat = STATS.flatMap((t) => (to.stat[t] !== from.stat[t] ? [{ key: t as Stat, from: from.stat[t], to: to.stat[t] }] : []))
  const power = POWER.flatMap((f) => (to.power[f] !== from.power[f] ? [{ key: f as Power, from: from.power[f], to: to.power[f] }] : []))
  return { stat, power }
}
