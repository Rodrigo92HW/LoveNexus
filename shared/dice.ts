// Shared dice utilities: notation parser ("5d12", "4d10 + 20", "2d6+1d4-3"), roller, save checks.
import { fail } from './journal'

export interface DiceGroup {
  sign: 1 | -1
  count: number
  sides: number
}
export interface Dice {
  groups: DiceGroup[]
  flat: number
}

export function parseDice(expr: string): Dice {
  const s = expr.replace(/\s+/g, '').replace(/−/g, '-').toLowerCase()
  if (!s) fail('Enter a dice expression, e.g. 5d12 or 4d10+20')
  const re = /([+-])?(?:(\d*)d(\d+)|(\d+))/y
  const groups: DiceGroup[] = []
  let flat = 0
  for (let i = 0; i < s.length; i = re.lastIndex) {
    re.lastIndex = i
    const m = re.exec(s)
    if (!m || (i > 0 && !m[1])) fail(`Can't read “${expr.trim()}”`)
    const sign = m![1] === '-' ? -1 : 1
    if (m![3]) {
      const count = m![2] ? Number(m![2]) : 1
      const sides = Number(m![3])
      if (count > 200 || sides < 2 || sides > 1000) fail('Use at most 200 dice of 2–1000 sides')
      groups.push({ sign, count, sides })
    } else flat += sign * Number(m![4])
  }
  return { groups, flat }
}

export function diceRange(d: Dice) {
  let min = d.flat
  let max = d.flat
  let avg = d.flat
  for (const g of d.groups) {
    const lo = g.count
    const hi = g.count * g.sides
    min += g.sign > 0 ? lo : -hi
    max += g.sign > 0 ? hi : -lo
    avg += (g.sign * g.count * (g.sides + 1)) / 2
  }
  return { min, max, avg }
}

export interface Roll {
  groups: (DiceGroup & { values: number[] })[]
  dice: number // signed sum of the dice alone
  total: number
}

export function rollDice(d: Dice, rng = Math.random): Roll {
  const groups = d.groups.map((g) => ({ ...g, values: Array.from({ length: g.count }, () => 1 + Math.floor(rng() * g.sides)) }))
  const dice = groups.reduce((t, g) => t + g.sign * g.values.reduce((a, b) => a + b, 0), 0)
  return { groups, dice, total: dice + d.flat }
}

/** Meets-or-beats save. margin < 0 means it failed by -margin. */
export const saveResult = (dc: number, total: number) => ({ success: total >= dc, margin: total - dc })
