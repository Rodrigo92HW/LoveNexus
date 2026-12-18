import { expect, it } from 'vitest'
import { diceRange, parseDice, rollDice, saveResult } from './dice'

it('parses the notations the class uses', () => {
  expect(parseDice('5d12')).toEqual({ groups: [{ sign: 1, count: 5, sides: 12 }], flat: 0 })
  expect(parseDice('4d10 + 20')).toEqual({ groups: [{ sign: 1, count: 4, sides: 10 }], flat: 20 })
  expect(parseDice('2d6+1d4−3')).toEqual({ groups: [{ sign: 1, count: 2, sides: 6 }, { sign: 1, count: 1, sides: 4 }], flat: -3 })
  expect(parseDice('d20').groups[0]).toEqual({ sign: 1, count: 1, sides: 20 })
})

it('rejects garbage', () => {
  for (const bad of ['', 'abc', '5d', '5d12 20', '+', '3d1']) expect(() => parseDice(bad)).toThrow()
})

it('computes range and rolls within it', () => {
  const d = parseDice('7d20+5')
  expect(diceRange(d)).toEqual({ min: 12, max: 145, avg: 78.5 })
  expect(rollDice(d, () => 0).total).toBe(12)
  expect(rollDice(d, () => 0.9999).total).toBe(145)
})

it('saves meet or beat the DC', () => {
  expect(saveResult(20, 20)).toEqual({ success: true, margin: 0 })
  expect(saveResult(20, 13)).toEqual({ success: false, margin: -7 })
})
