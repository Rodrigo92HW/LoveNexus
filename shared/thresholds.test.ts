import { expect, it } from 'vitest'
import { reached, thresholdValues } from './thresholds'

it('Thresholds sit at 75/50/25/0% of Max HP', () => {
  expect(thresholdValues(400)).toEqual([300, 200, 100, 0])
  expect(thresholdValues(250)).toEqual([187, 125, 62, 0])
})

it('one hit can reach several; lost ones are skipped', () => {
  expect(reached(190, 400, [false, false, false, false])).toEqual([0, 1])
  expect(reached(190, 400, [true, false, false, false])).toEqual([1])
  expect(reached(301, 400, [false, false, false, false])).toEqual([])
  expect(reached(0, 400, [true, true, true, false])).toEqual([3])
})
