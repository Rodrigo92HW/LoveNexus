// Shared Health engine: Current HP, Base Max HP and the four Thresholds of any character whose state has `hp` and
// `thresholds`. Each app computes its own effective Max HP and passes it in. Every function mutates a draft inside
// the app's atomic operation (see journal.ts) and returns its history lines; throwing aborts the operation.
import { need } from './journal'
import { noThresholdsLost, reached, THRESHOLD_NAMES } from './thresholds'

export interface Health {
  hp: { current: number; baseMax: number }
  thresholds: boolean[] // true = lost; independent of Current HP
}
export type Overflow = 'clamp' | 'keep' // when Max HP drops below Current HP

const positiveInt = (n: number, what: string) => need(Number.isInteger(n) && n > 0, `${what} must be a whole number above 0`)

/** Damage loses every available Threshold the new HP reaches, several at once if needed. */
export function damage(s: Health, n: number, max: number) {
  positiveInt(n, 'Damage')
  const from = s.hp.current
  s.hp.current = Math.max(0, from - n)
  const lines = [`HP ${from} → ${s.hp.current}`]
  for (const i of reached(s.hp.current, max, s.thresholds)) {
    s.thresholds[i] = true
    lines.push(`Threshold ${THRESHOLD_NAMES[i]} lost`)
  }
  return lines
}

/** Healing never restores Thresholds. */
export function heal(s: Health, n: number, max: number) {
  positiveInt(n, 'Healing')
  const from = s.hp.current
  need(from < max, 'HP is already at its maximum')
  s.hp.current = Math.min(max, from + n)
  return [`HP ${from} → ${s.hp.current}`]
}

export function setHp(s: Health, n: number, max: number) {
  need(Number.isInteger(n) && n >= 0, 'HP must be a whole number')
  need(n <= max, `HP cannot exceed the maximum (${max})`)
  const from = s.hp.current
  s.hp.current = n
  return [`HP ${from} → ${n}`]
}

export function setBaseMax(s: Health, n: number) {
  positiveInt(n, 'Base Max HP')
  const from = s.hp.baseMax
  s.hp.baseMax = n
  return [`Base Max HP ${from} → ${n}`]
}

export function restoreHp(s: Health, max: number) {
  const from = s.hp.current
  s.hp.current = Math.max(from, max)
  return [`HP ${from} → ${s.hp.current}`]
}

export function restoreThreshold(s: Health, i: number) {
  need(s.thresholds[i], `Threshold ${THRESHOLD_NAMES[i]} is not lost`)
  s.thresholds[i] = false
  return []
}

export function restoreThresholds(s: Health) {
  const lost = s.thresholds.flatMap((x, i) => (x ? [THRESHOLD_NAMES[i]] : []))
  need(lost.length, 'No Threshold is lost')
  s.thresholds = noThresholdsLost()
  return [`Restored ${lost.join(', ')}`]
}

/** Run after every operation: logs a Max HP change and applies the overflow policy. Never heals. */
export function settleMax(s: Health, before: number, max: number, overflow: Overflow) {
  const lines = before !== max ? [`Max HP ${before} → ${max}`] : []
  if (overflow === 'clamp' && s.hp.current > max) {
    lines.push(`Current HP ${s.hp.current} → ${max} (clamped to the new maximum)`)
    s.hp.current = max
  }
  return lines
}
