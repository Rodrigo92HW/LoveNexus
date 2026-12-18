// Shared Threshold Engine: four Health Thresholds at fixed shares of a character's effective Max HP.
// A module stores which are lost (independently of Current HP) and calls reached() after Damage.

export const THRESHOLD_PCT = [75, 50, 25, 0] as const
export const THRESHOLD_NAMES = ['I', 'II', 'III', 'IV'] as const
export const noThresholdsLost = () => [false, false, false, false]

/** HP value of each Threshold, rounded down: a whole HP total at or below it has reached it. */
export const thresholdValues = (maxHp: number) => THRESHOLD_PCT.map((p) => Math.floor((maxHp * p) / 100))

/** Indexes of the available Thresholds that `hp` reaches or falls below. */
export const reached = (hp: number, maxHp: number, lost: readonly boolean[]) => thresholdValues(maxHp).flatMap((v, i) => (!lost[i] && hp <= v ? [i] : []))
