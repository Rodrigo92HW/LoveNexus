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
  return a ? run(s, E.redistribute(a, 'allocate')) : s
}
const envOf = (s: Save) => E.env(s.state, s.profile, s.rules)
const calc = (s: Save, id: string) => E.rows(feature(id), s.state, s.profile, s.rules)
const value = (rows: { label: string; value: string }[], label: string) => rows.find((r) => r.label === label)?.value

it('A — level progression', () => {
  const s = at(7)
  const res = S.reserves(s.profile, s.rules)
  expect(res).toEqual({ stat: 5, power: 12, mobility: 6 })
  expect(S.limit('outside', res, s.rules)).toBe(12)
  expect(S.limit('combat', res, s.rules)).toBe(6)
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
  expect(() => run(s, E.redistribute(alloc({}, { punch: 5, spiderSense: 1 }), 'allocate'))).toThrow(/Power Stones: 1 more assigned/)
})

it('D — moving 3 Power Stones costs 3, not 6', () => {
  const s = at(7, alloc({}, { punch: 4 }))
  const to = alloc({}, { punch: 1, web: 3 })
  expect(S.totalCost(S.cost(s.state.alloc, to, s.rules))).toBe(3)
  expect(run(s, E.redistribute(to, 'combat')).history.at(-1)!.lines).toContain('Moved 3 of 6 Stones')
})

it('E — both pools share Mobility', () => {
  const s = at(7, alloc({ atk: 2 }, { punch: 5 })) // Mobility 6
  const ok = alloc({ def: 2 }, { punch: 1, web: 4 }) // 2 + 4
  expect(S.check(s.state.alloc, ok, 'combat', S.reserves(s.profile, s.rules), s.rules, false).problems).toEqual([])
  expect(run(s, E.redistribute(ok, 'combat')).state.alloc).toEqual(ok)
  const tooMuch = alloc({ def: 2 }, { web: 5 }) // 2 + 5
  expect(() => run(s, E.redistribute(tooMuch, 'combat'))).toThrow(/limit in combat is Mobility \(6\)/)
})

it('placing unassigned Stones counts by default, or is free when configured; setup never counts', () => {
  const s = at(7)
  expect(S.totalCost(S.cost(s.state.alloc, alloc({ atk: 2 }), s.rules))).toBe(2)
  s.rules.freshStones = 'free'
  expect(S.totalCost(S.cost(s.state.alloc, alloc({ atk: 2 }), s.rules))).toBe(0)
  expect(S.totalCost(S.cost(alloc({ atk: 2 }), alloc({ def: 1 }), s.rules))).toBe(2) // two leave ATK
  expect(run(at(7), E.redistribute(alloc({ hp: 5 }, { web: 12 }), 'allocate')).state.alloc.power.web).toBe(12)
})

it('out of combat: Mobility × 2, once until the next Scene or Rest', () => {
  let s = at(7, alloc({ atk: 5 }))
  expect(() => run(s, E.redistribute(alloc({ def: 5 }, { web: 8 }), 'outside'))).toThrow(/out of combat is Mobility × 2 \(12\)/) // 5 + 8 = 13
  s = run(s, E.redistribute(alloc({ def: 5 }, { web: 7 }), 'outside'))
  expect(s.state.outOfCombatUsed).toBe(true)
  expect(() => run(s, E.redistribute(alloc({ atk: 5 }, { web: 7 }), 'outside'))).toThrow(/used until the next Scene or Rest/)
  s = run(s, E.recharge('scene'))
  expect(s.state.outOfCombatUsed).toBe(false)
  s.rules.recovery = 'rest'
  s = run(s, E.redistribute(alloc({ atk: 5 }, { web: 7 }), 'outside'))
  expect(() => run(s, E.recharge('scene'))).toThrow(/Only a Rest/)
  expect(run(s, E.recharge('rest')).state.outOfCombatUsed).toBe(false)
})

it('a lower level never removes Stones; the overspent pool must be resolved first', () => {
  const s = at(7, alloc({ atk: 5 }, { web: 12 }))
  s.profile.level = 1 // 2 Stat, 5 Power
  expect(s.state.alloc.stat.atk).toBe(5)
  expect(S.unassigned(s.state.alloc, S.reserves(s.profile, s.rules))).toEqual({ stat: -3, power: -7 })
  expect(() => run(s, E.redistribute(alloc({ def: 5 }, { web: 12 }), 'combat'))).toThrow(/more assigned than you have/)
  expect(run(s, E.redistribute(alloc({ atk: 2 }, { web: 5 }), 'allocate')).state.alloc.stat.atk).toBe(2)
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
  s = run(s, E.redistribute(alloc({ atk: 2 }, { strength: 7 }), 'allocate'))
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
  s = run(s, E.redistribute(alloc({}, { web: 2 }), 'allocate'))
  expect(s.state.webs[0]!.props.dc).toBe(18)
  expect(s.state.webs[0]!.webTier).toBe(5)
  expect(E.webAt(s.state).dc).toBe(15)
  expect(E.maneuverReady('connect', s.state)).toBe(false) // manipulation uses the current Tier
  expect(() => run(s, E.recordWeb({ maneuver: 'connect', formulations: [], gmApproved: false }))).toThrow(/needs Web Tier IV/)
})

it('L — a preview never touches the committed character; cancel discards it', () => {
  const s = at(7, alloc({ hp: 1 }, { punch: 4 }))
  const pending = alloc({ atk: 1 }, { punch: 1, web: 3 })
  const p = E.preview(s.state, s.profile, s.rules, pending)
  expect(s.state.alloc.power.punch).toBe(4)
  expect(E.maxHp(s.state, s.rules)).toBe(150)
  expect(p.maxHp).toEqual({ from: 150, to: 100 })
  expect(p.stats).toEqual([{ stat: 'hp', from: 0, to: 0 }, { stat: 'atk', from: 0, to: 1 }])
  expect(p.numbers).toContainEqual(expect.objectContaining({ label: 'Daño', from: '5d10', to: '3d6' })) // Tier IV (d10) → I (d6), +1 ATK die
  expect(p.numbers).toContainEqual(expect.objectContaining({ label: 'Web DC', from: '13', to: '16' }))
  expect(p.gained.map((g) => g.upgrade.name)).toContain('Tirar')
  expect(p.lost.map((g) => g.upgrade.name)).toContain('Golpe pesado')

  useStore.setState({ save: s, pending: null, mode: 'combat' })
  useStore.getState().bump('power', 'punch', -1)
  useStore.getState().bump('power', 'web', 1)
  expect(useStore.getState().pending!.power).toMatchObject({ punch: 3, web: 1 })
  expect(useStore.getState().save.state.alloc.power.punch).toBe(4)
  useStore.getState().cancel()
  expect(useStore.getState().pending).toBeNull()
  expect(useStore.getState().save).toBe(s)
})

it('M — undo restores allocations, Tiers, Health and derived values', () => {
  let s = at(9, alloc({ hp: 2, atk: 1 }, { punch: 4, strength: 2, physiology: 2 })) // Mobility 8
  s = run(s, E.restoreHp(), E.takeDamage(40, { reduce: false, reaction: false })) // 200 → 160
  const before = s
  s = run(s, E.redistribute(alloc({ atk: 3 }, { punch: 1, web: 3, strength: 2, physiology: 2 }), 'combat'))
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

it('saves: Jessica saves are refused; older saves gain new fields', () => {
  expect(() => E.parseSave(JSON.stringify({ format: 'oppenheimer-labs/jessica' }))).toThrow(/not a Spider-Man save/)
  const old = JSON.parse(JSON.stringify(at(7, alloc({}, { web: 2 })))) as { state: { alloc: { power: Record<string, number> }; thresholds?: unknown } }
  delete old.state.alloc.power.tracker
  delete old.state.thresholds
  const back = E.parseSave(JSON.stringify(old))
  expect(back.state.alloc.power.tracker).toBe(0)
  expect(back.state.thresholds).toEqual([false, false, false, false])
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
