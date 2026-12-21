import { undo } from '@shared/journal'
import { describe, expect, it } from 'vitest'
import * as E from './engine'
import { acrobaticsBonus, explosiveDice, feature, formulation, punchDice, webProps } from './features'
import { type Allocation, emptyAllocation, newSave, type Power, type Save, type Stat } from './schema'
import * as S from './stones'
import { useStore } from './store'

const run = (save: Save, ...cmds: E.Cmd[]) => cmds.reduce((s, c) => E.exec(s, c), save)
const alloc = (stat: Partial<Record<Stat, number>>, power: Partial<Record<Power, number>> = {}): Allocation => {
  const a = emptyAllocation()
  Object.assign(a.stat, stat)
  Object.assign(a.power, power)
  return a
}
/** A character at `level` with an initial allocation (setup, not a redistribution). */
function at(level: number, a?: Allocation): Save {
  const s = newSave()
  s.profile.level = level
  return a ? run(s, E.setAllocation(a)) : s
}
const envOf = (s: Save) => E.env(s.state, s.profile, s.rules)
const calc = (s: Save, id: string) => E.rows(feature(id), s.state, s.profile, s.rules)
const value = (rows: { label: string; value: string }[], label: string) => rows.find((r) => r.label === label)?.value

it('A — level progression', () => {
  const s = at(7)
  const res = S.reserves(s.profile, s.rules)
  expect(res).toEqual({ stat: 5, power: 12, mobility: 6 })
  expect(E.mobilityLeft(s.state, s.profile, s.rules)).toBe(6)
})

it('progression is never extrapolated past the table; manual adjustments apply', () => {
  const s = at(1)
  s.profile.level = 21
  expect(() => S.reserves(s.profile, s.rules)).toThrow(/not in the progression table/)
  s.profile.level = 20
  s.profile.bonus = { stat: 1, power: -1, mobility: 2 }
  expect(S.reserves(s.profile, s.rules)).toEqual({ stat: 18, power: 30, mobility: 20 })
})

it('B — Stat Stone allocation', () => {
  const s = at(7, alloc({ hp: 3, atk: 2 }))
  expect(E.maxHp(s.state, s.rules)).toBe(250) // 100 + 3 × 50
  expect(E.csOf(s.state, 'atk')).toBe(2)
  expect(S.assigned(s.state.alloc).stat).toBe(5)
})

it('C — independent reserves: a Stat Stone cannot go to a Feature', () => {
  expect(() => S.adjust(emptyAllocation(), 'stat', 'spiderSense', 1)).toThrow(/Stat Stones can only go to Statistics/)
  expect(() => S.adjust(emptyAllocation(), 'power', 'atk', 1)).toThrow(/Power Stones/)
  // a Power Stone "paid" with a spare Stat Stone still overspends the Power pool
  const s = at(1, alloc({}, { punch: 5 })) // level 1: 2 Stat, 5 Power
  expect(() => run(s, E.setAllocation(alloc({}, { punch: 5, spiderSense: 1 })))).toThrow(/Power Stones: 1 more assigned/)
  expect(() => run(s, E.moveStone('power', 'spiderSense', 1))).toThrow(/No unassigned Power Stones left/)
})

it('Stones move freely, one tap at a time, within the Stones owned', () => {
  let s = at(1) // 2 Stat, 5 Power
  s = run(s, E.moveStone('stat', 'atk', 1), E.moveStone('stat', 'atk', 1))
  expect(s.state.alloc.stat.atk).toBe(2)
  expect(s.history.at(-1)!.lines).toContain('ATK Stat Stones 1 → 2')
  expect(() => run(s, E.moveStone('stat', 'def', 1))).toThrow(/No unassigned Stat Stones left/)
  s = run(s, E.moveStone('stat', 'atk', -1), E.moveStone('stat', 'def', 1), E.moveStone('power', 'web', 1))
  expect(s.state.alloc.stat).toMatchObject({ atk: 1, def: 1 })
  expect(s.history.at(-1)!.lines).toContain('Web Tier 0 → I')
  expect(() => run(s, E.moveStone('stat', 'spd', -1))).toThrow(/No Stone there/)
  expect(undo(s).state.alloc.power.web).toBe(0)
})

it('Mobility is shown and spent by hand, then refilled', () => {
  let s = at(7) // Mobility 6
  s = run(s, E.spendMobility(), E.spendMobility())
  expect(E.mobilityLeft(s.state, s.profile, s.rules)).toBe(4)
  s = run(s, ...Array.from({ length: 4 }, () => E.spendMobility()))
  expect(() => run(s, E.spendMobility())).toThrow(/No Mobility left/)
  s = run(s, E.refillMobility())
  expect(E.mobilityLeft(s.state, s.profile, s.rules)).toBe(6)
  expect(() => run(s, E.refillMobility())).toThrow(/already full/)
})

it('a lower level never removes Stones; the overspent pool must be resolved first', () => {
  const s = at(7, alloc({ atk: 5 }, { web: 12 }))
  s.profile.level = 1 // 2 Stat, 5 Power
  expect(s.state.alloc.stat.atk).toBe(5)
  expect(S.unassigned(s.state.alloc, S.reserves(s.profile, s.rules))).toEqual({ stat: -3, power: -7 })
  expect(() => run(s, E.setAllocation(alloc({ def: 5 }, { web: 12 })))).toThrow(/more assigned than you have/)
  expect(() => run(s, E.moveStone('stat', 'def', 1))).toThrow(/No unassigned/)
  expect(run(s, E.moveStone('stat', 'atk', -1)).state.alloc.stat.atk).toBe(4)
  expect(run(s, E.setAllocation(alloc({ atk: 2 }, { web: 5 }))).state.alloc.stat.atk).toBe(2)
})

it('F — Web properties', () => {
  expect(webProps(5)).toEqual({ range: 35, dc: 18, displacement: 12, weight: 600, radius: 12 })
  expect(webProps(4)).toEqual({ range: 30, dc: 17, displacement: 10, weight: 500, radius: 10 })
})

it('G — Web maneuver availability at Tier 3', () => {
  const s = at(7, alloc({}, { web: 3 }))
  const ready = (id: string) => E.maneuverReady(id, s.state)
  expect(['rescue', 'bridge', 'pull', 'bind', 'trip'].map(ready)).toEqual([true, true, true, true, true])
  expect(['connect', 'shield', 'trap', 'network'].map(ready)).toEqual([false, false, false, false])
})

it('H — Features scale independently', () => {
  const s = at(9, alloc({}, { web: 5, punch: 3, versatile: 7 })) // 15 Power Stones
  const e = envOf(s)
  expect(E.webAt(s.state).dc).toBe(18)
  expect(punchDice(e)).toBe('4d10')
  expect(explosiveDice(e)).toBe('7d20')
  expect(value(formulation('impact')!.calc!(e), 'Distancia de empuje')).toBe('7 m')
  const reinforced = formulation('reinforced')!.calc!(e)
  expect(value(reinforced, 'DC de escape reforzada')).toBe('23')
  expect(value(reinforced, 'Peso reforzado')).toBe('1,200 kg')
})

it('ATK Combat Stages add damage dice (twice with Spider Strength VII); a negative total never drops below 1 die', () => {
  let s = at(9, alloc({ atk: 2 }))
  expect(punchDice(envOf(s))).toBe('3d6') // 1 + 2
  s = run(s, E.setAllocation(alloc({ atk: 2 }, { strength: 7 })))
  expect(punchDice(envOf(s))).toBe('5d6') // 1 + 2 × 2
  s = run(s, E.setCs('atk', -9))
  expect(punchDice(envOf(s))).toBe('1d6')
  expect(E.statValue(s.state, s.profile, 'atk')).toBe(-7) // base 0 + 2 Stones − 9
})

it('I — replacement upgrades do not stack', () => {
  expect(acrobaticsBonus(5)).toBe(8)
  const s = at(7, alloc({}, { acrobatics: 5 }))
  expect(value(calc(s, 'acrobatics'), 'Bonificación de Acrobacias')).toBe('+8')
  const f = feature('acrobatics')
  expect(E.upgradeStatus(f, f.upgrades[1]!, 5, true)).toBe('replaced')
})

it('Evasion and Damage Reduction from the sheet values', () => {
  const s = at(7, alloc({ spd: 1, def: 1 }, { acrobatics: 2, physiology: 3 }))
  s.profile.base.spd = 4
  s.profile.base.def = 2
  expect(value(calc(s, 'acrobatics'), 'Evasión')).toBe('—')
  s.profile.acrobatics = 3
  expect(value(calc(s, 'acrobatics'), 'Evasión')).toBe('16') // 6 + 3 + 2 + SPD 5
  expect(value(calc(s, 'physiology'), 'Reducción de Daño')).toBe('15') // 4 × 3 + DEF 3
})

it('J — losing the suit', () => {
  const s = run(at(9, alloc({}, { hud: 3, versatile: 4, punch: 2 })), E.setSuit(false))
  expect(E.usable(feature('hud'), s.state)).toBe(false)
  expect(E.usable(feature('karen'), s.state)).toBe(false)
  expect(E.usable(feature('punch'), s.state)).toBe(true)
  expect(E.formulationReady('impact', s.state)).toBe(false)
  expect(s.state.alloc.power).toMatchObject({ hud: 3, versatile: 4, punch: 2 })
  const hud = feature('hud')
  expect(E.upgradeStatus(hud, hud.upgrades[0]!, 3, false)).toBe('offline')
})

it('K — a recorded web keeps its creation resistance', () => {
  let s = at(9, alloc({}, { web: 5 }))
  s = run(s, E.recordWeb({ maneuver: 'bind', formulations: [], gmApproved: false }))
  s = run(s, E.setAllocation(alloc({}, { web: 2 })))
  expect(s.state.webs[0]!.props.dc).toBe(18)
  expect(s.state.webs[0]!.webTier).toBe(5)
  expect(E.webAt(s.state).dc).toBe(15)
  expect(E.maneuverReady('connect', s.state)).toBe(false) // manipulation uses the current Tier
  expect(() => run(s, E.recordWeb({ maneuver: 'connect', formulations: [], gmApproved: false }))).toThrow(/needs Web Tier IV/)
})

it('a preset puts its Stones in place at once; the store commits each tap', () => {
  let s = at(7, alloc({ hp: 1 }, { punch: 4 }))
  s = run(s, E.savePreset('Web', alloc({ atk: 1 }, { punch: 1, web: 3 })))
  s = run(s, E.setAllocation(s.state.presets[0]!.alloc, 'Preset applied: Web'))
  expect(s.state.alloc.power).toMatchObject({ punch: 1, web: 3 })
  expect(E.maxHp(s.state, s.rules)).toBe(100)
  expect(() => run(s, E.setAllocation(s.state.alloc))).toThrow(/already in place/)

  useStore.setState({ save: s })
  expect(useStore.getState().act(E.moveStone('power', 'web', -1))).toBe(true)
  expect(useStore.getState().save.state.alloc.power.web).toBe(2)
})

it('M — undo restores allocations, Tiers, Health and derived values', () => {
  let s = at(9, alloc({ hp: 2, atk: 1 }, { punch: 4, strength: 2, physiology: 2 })) // Mobility 8
  s = run(s, E.restoreHp(), E.takeDamage(40, { reduce: false, reaction: false })) // 200 → 160
  const before = s
  s = run(s, E.setAllocation(alloc({ atk: 3 }, { punch: 1, web: 3, strength: 2, physiology: 2 })))
  expect(E.maxHp(s.state, s.rules)).toBe(100)
  expect(s.state.hp.current).toBe(100) // clamped to the new maximum
  const back = undo(s)
  expect(back.state).toEqual(before.state)
  expect(back.state.alloc.power.punch).toBe(4)
  expect(E.maxHp(back.state, back.rules)).toBe(200)
  expect(back.state.hp.current).toBe(160)
  expect(punchDice(envOf(back))).toBe('6d10') // Tier IV d10: 5 + 1 ATK die
})

describe('Damage through the shared Health engine', () => {
  it('Enhanced Physiology applies once, then Thresholds', () => {
    let s = at(7, alloc({ def: 1 }, { physiology: 2 }))
    s.profile.base.def = 2 // DR 4 × 2 + 3 = 11
    s = run(s, E.takeDamage(41, { reduce: true, reaction: false })) // 30 through: 100 → 70
    expect(s.state.hp.current).toBe(70)
    expect(s.state.thresholds).toEqual([true, false, false, false])
    expect(s.history.at(-1)!.lines).toEqual(['Físico Privilegiado −11', 'HP 100 → 70', 'Threshold I lost'])
    expect(E.resolveDamage(5, { reduce: true, reaction: false }, s.state, s.profile, s.rules).final).toBe(0)
    expect(() => run(s, E.takeDamage(30, { reduce: true, reaction: true }))).toThrow(/Tier VI/)
  })

  it('the Tier VI Reaction lowers a hit to 1 before Thresholds are checked', () => {
    const s = run(at(7, alloc({}, { physiology: 6 })), E.takeDamage(90, { reduce: false, reaction: true }))
    expect(s.state.hp.current).toBe(99)
    expect(s.state.thresholds).toEqual([false, false, false, false])
  })
})

it('Defenses: Evasión acrobática for all three Evasions plus Spider-Sense; Passive Perception', () => {
  const s = at(7, alloc({ spd: 1, spdef: 1 }, { acrobatics: 2, spiderSense: 3 }))
  s.profile.base.spd = 4
  s.profile.base.spdef = 2
  expect(E.defenses(s.state, s.profile, s.rules).ev).toBeNull()
  s.profile.acrobatics = 3
  s.profile.perception = 4
  // EV: 6 + Acrobatics 3 + 2 (Tier II) + SPD 5 + Spider-Sense 3; Perception 4 + S.DEF 3 + 6
  expect(E.defenses(s.state, s.profile, s.rules)).toEqual({ ev: 19, perception: 13 })
})

it('saves: Jessica saves are refused; older saves gain new fields', () => {
  expect(() => E.parseSave(JSON.stringify({ format: 'oppenheimer-labs/jessica' }))).toThrow(/not a Spider-Man save/)
  const old = JSON.parse(JSON.stringify(at(7, alloc({}, { web: 2 })))) as { state: { alloc: { power: Record<string, number> }; thresholds?: unknown } }
  delete old.state.alloc.power.tracker
  delete old.state.thresholds
  const back = E.parseSave(JSON.stringify(old))
  expect(back.state.alloc.power.tracker).toBe(0)
  expect(back.state.thresholds).toEqual([false, false, false, false])
  const before = JSON.parse(JSON.stringify(at(7))) as { state: Record<string, unknown>; rules: Record<string, unknown>; profile: Record<string, unknown> }
  delete before.state.mobilityUsed
  delete before.profile.perception
  Object.assign(before.state, { outOfCombatUsed: true })
  Object.assign(before.rules, { outOfCombatFactor: 2, recovery: 'scene', freshStones: 'count' })
  const loaded = E.parseSave(JSON.stringify(before))
  expect(loaded.state.mobilityUsed).toBe(0)
  expect(loaded.profile.perception).toBe(0)
  expect(loaded.rules).toEqual(at(7).rules)
})

it('web configurations: combining formulations needs GM approval', () => {
  const s = at(9, alloc({}, { web: 4, versatile: 2 }))
  expect(() => run(s, E.saveWebConfig({ name: 'Net', maneuver: 'bind', formulations: ['reinforced', 'sensor'], gmApproved: false }))).toThrow(/GM approval/)
  const t = run(s, E.saveWebConfig({ name: 'Net', maneuver: 'bind', formulations: ['reinforced', 'sensor'], gmApproved: true }))
  expect(t.state.webConfigs[0]!.name).toBe('Net')
})

it('Web Action Builder: Bind + Reinforced Webbing at Web IV, Versatile II (the spec example)', () => {
  const s = at(9, alloc({}, { web: 4, versatile: 2 }))
  const a = E.webAction(s.state, s.profile, s.rules, { maneuver: 'bind', formulations: ['reinforced'], gmApproved: false })
  expect(a.maneuver.action).toBe('Complex')
  expect(a.rows.map((r) => [r.label, r.value])).toEqual([
    ['Alcance', '30 m'],
    ['Web DC', '17'],
    ['Peso (reforzado)', '1,000 kg'],
    ['DC de escape reforzada', '22'],
  ])
  expect(a.problems).toEqual([])
  const locked = E.webAction(s.state, s.profile, s.rules, { maneuver: 'network', formulations: ['reinforced', 'explosive'], gmApproved: false })
  expect(locked.problems).toEqual(['Telaraña needs Web Tier VII', 'Explosive Webbing needs Web Versátil Tier VII', 'Combining formulations needs GM approval'])
})
