// The Stone Engine: progression and the two independent Stone pools. Stones move freely; the only check is
// that a pool never holds more Stones than the character owns. Pure functions; engine.ts wraps them in operations.
import { fail, need } from '@shared/journal'
import { type Allocation, POWER, type Profile, type Rules, STATS } from './schema'

export type Pool = 'stat' | 'power'
export const POOL_NAME: Record<Pool, string> = { stat: 'Stat Stones', power: 'Power Stones' }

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

const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
export const assigned = (a: Allocation): Record<Pool, number> => ({ stat: total(a.stat), power: total(a.power) })
/** Unassigned Stones per pool; negative when a lower level left the pool overspent. */
export function unassigned(a: Allocation, res: Reserves): Record<Pool, number> {
  const s = assigned(a)
  return { stat: res.stat - s.stat, power: res.power - s.power }
}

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
