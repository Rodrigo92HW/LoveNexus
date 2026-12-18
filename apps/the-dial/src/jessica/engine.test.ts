// Mandatory cases A–K from the class specification, plus the edge rules they depend on.
import { describe, expect, it } from 'vitest'
import { undo } from '@shared/journal'
import * as E from './engine'
import { feature } from './features'
import { type Dial, type Invention, newSave, type Save, zeroDial } from './schema'

const withState = (patch: Partial<Save['state']>, save = newSave()): Save => ({ ...save, state: { ...save.state, ...patch } })
const dial = (d: Partial<Dial>) => ({ ...zeroDial(), ...d })
const run = (save: Save, ...cmds: E.Cmd[]) => cmds.reduce((s, c) => E.exec(s, c), save)
const values = (s: Save, id: string, d = s.state.dial[feature(id).stat]) => Object.fromEntries(feature(id).calc!(d, s.rules, s.state).map((o) => [o.label, o.value]))
/** A save whose base statistics are set, as monster control compares statistic values. */
const based = (b: Partial<Dial> = {}) => {
  const s = newSave()
  s.profile.base = { hp: 10, atk: 10, def: 10, spatk: 10, spdef: 10, spd: 10, ...b }
  return s
}

describe('Dial rotation', () => {
  it('A — selecting HP from zero', () => {
    expect(run(newSave(), E.rotate('hp')).state.dial).toEqual({ hp: 2, atk: 1, spdef: -1, spatk: -2, spd: -1, def: 1 })
  })

  it('B — selections accumulate', () => {
    expect(run(newSave(), E.rotate('hp'), E.rotate('hp')).state.dial).toEqual({ hp: 4, atk: 2, spdef: -2, spatk: -4, spd: -2, def: 2 })
  })

  it('C — the opposite selection cancels out', () => {
    expect(run(newSave(), E.rotate('hp'), E.rotate('spatk')).state.dial).toEqual(zeroDial())
  })

  it('D — positive cap at +12, excess discarded', () => {
    const s = run(withState({ dial: dial({ hp: 11 }) }), E.rotate('hp'))
    expect(s.state.dial.hp).toBe(12)
    expect(s.history.at(-1)!.lines).toContain('HP: +1 past the limit discarded')
  })

  it('at +12 the Dial cannot turn toward that statistic or its neighbours', () => {
    const save = withState({ dial: dial({ hp: 12 }) }) // HP's neighbours: ATK and DEF
    for (const t of ['hp', 'atk', 'def'] as const) expect(() => run(save, E.rotate(t))).toThrow(/HP at \+12/)
    expect(E.atLimit(save.state.dial, save.rules, 'spdef')).toEqual([])
    expect(run(save, E.rotate('spdef')).state.dial.hp).toBe(11)
    expect(run(save, E.rotate('spatk')).state.dial.hp).toBe(10)
  })

  it('optional negative limit stops values at it', () => {
    const save = newSave()
    save.rules.minDial = -3
    expect(run(withState({ dial: dial({ spatk: -2 }) }, save), E.rotate('hp')).state.dial.spatk).toBe(-3)
  })

  it('uses the configured node order', () => {
    const save = newSave()
    save.rules.order = ['hp', 'atk', 'def', 'spatk', 'spdef', 'spd']
    expect(run(save, E.rotate('hp')).state.dial).toEqual({ hp: 2, atk: 1, spd: 1, def: -1, spdef: -1, spatk: -2 })
  })
})

describe('HP', () => {
  it('E — transformation raises Max HP without healing', () => {
    const save = withState({ hp: { current: 150, baseMax: 200 } })
    const s = run(save, E.rotate('hp'), E.rotate('hp'))
    expect(s.state.dial.hp).toBe(4)
    expect(E.maxHp(s.state, s.rules)).toBe(400)
    expect(s.state.hp.current).toBe(150)
  })

  it('negative HP Dial costs 25 Max HP per point; clamp policy does not restore lost HP', () => {
    let s = run(withState({ dial: dial({ hp: 2 }), hp: { current: 300, baseMax: 200 } }), E.rotate('spatk'), E.rotate('spatk'))
    expect(s.state.dial.hp).toBe(-2)
    expect(E.maxHp(s.state, s.rules)).toBe(150)
    expect(s.state.hp.current).toBe(150)
    s = run(s, E.rotate('hp'), E.rotate('hp'))
    expect(E.maxHp(s.state, s.rules)).toBe(300)
    expect(s.state.hp.current).toBe(150)
  })

  it('negative HP Dial never takes Max HP below 25% of base', () => {
    const s = withState({ dial: dial({ hp: -12 }), hp: { current: 50, baseMax: 200 } })
    expect(E.dialHp(s.state, s.rules)).toBe(-150)
    expect(E.maxHp(s.state, s.rules)).toBe(50)
    expect(E.maxHp(withState({ dial: dial({ hp: -12 }), hp: { current: 1, baseMax: 101 } }).state, s.rules)).toBe(26) // 25.25 rounds up
  })

  it('Damage loses every Threshold it reaches, once, until restored', () => {
    let s = run(withState({ hp: { current: 400, baseMax: 400 } }), E.damage(210)) // 190: past I (300) and II (200)
    expect(s.state.thresholds).toEqual([true, true, false, false])
    expect(s.history.at(-1)!.lines).toEqual(['HP 400 → 190', 'Threshold I lost', 'Threshold II lost'])
    s = run(s, E.damage(10), E.heal(400)) // healing does not restore
    expect(s.state.thresholds).toEqual([true, true, false, false])
    s = run(s, E.restoreThreshold(1), E.damage(200)) // back to 200: II lost again
    expect(s.state.thresholds).toEqual([true, true, false, false])
    s = run(s, E.damage(200))
    expect(s.state.thresholds).toEqual([true, true, true, true]) // 0 HP reaches III and IV together
    expect(() => run(s, E.restoreThreshold(2), E.restoreThreshold(2))).toThrow(/not lost/)
    expect(run(s, E.restoreThresholds()).state.thresholds).toEqual([false, false, false, false])
  })

  it('Blood Price and Set HP spend HP without losing Thresholds', () => {
    const s = run(withState({ dial: dial({ hp: 5 }), hp: { current: 400, baseMax: 150 } }), E.setHp(100), E.bloodPrice())
    expect(s.state.thresholds).toEqual([false, false, false, false])
  })

  it('keep policy leaves Current HP above a lowered maximum', () => {
    const save = withState({ dial: dial({ hp: 2 }), hp: { current: 300, baseMax: 200 } })
    save.rules.hpOverflow = 'keep'
    expect(run(save, E.rotate('spatk')).state.hp.current).toBe(300)
  })

  it('damage, heal and Blood Price stay within 0..max', () => {
    let s = run(withState({ hp: { current: 50, baseMax: 100 } }), E.damage(70))
    expect(s.state.hp.current).toBe(0)
    s = run(s, E.heal(500))
    expect(s.state.hp.current).toBe(100)
    expect(() => run(s, E.heal(1))).toThrow()
    expect(() => run(s, E.bloodPrice())).toThrow(/locked/)
    s = run(withState({ dial: dial({ hp: 5 }), hp: { current: 15, baseMax: 100 } }), E.bloodPrice())
    expect(s.state.hp.current).toBe(0)
  })
})

describe('Features', () => {
  it('F — ATK +3 unlocks Tiers I–III only', () => {
    const s = withState({ dial: dial({ atk: 3 }) })
    const st = (id: string) => E.featureStatus(feature(id), s.state, s.rules)
    expect(['breach', 'titanicGrip', 'fastballSpecial', 'doubleTrouble', 'ragdoll'].map(st)).toEqual(['available', 'available', 'available', 'locked', 'locked'])
  })

  it('G — Tier V keeps scaling past +5 (9 Dial dice + 9 ATK Combat Stage dice)', () => {
    const s = withState({ dial: dial({ atk: 9 }) })
    expect(feature('ragdoll').tier).toBe(5)
    expect(E.featureStatus(feature('ragdoll'), s.state, s.rules)).toBe('available')
    expect(values(s, 'ragdoll')).toMatchObject({ Damage: '18d20', 'Dice from ATK Combat Stages': '+9', 'Throwing distance': '90 m' })
  })

  it('dynamic values for HP +5 and ATK +7', () => {
    const s = withState({ dial: dial({ hp: 5, atk: 7 }) })
    expect(E.dialHp(s.state, s.rules)).toBe(250)
    expect(values(s, 'massiveImpact')).toEqual({ 'Damage dice': '+5', 'Critical Hit range': '+5' })
    expect(values(s, 'unnaturalScream')['S.DEF Save DC']).toBe('22')
    expect(values(s, 'crushingCuddle')).toEqual({ 'Grapple DC (DEF/SPD)': '22', Damage: '12d12', 'Dice from ATK Combat Stages': '+7' })
    expect(values(s, 'titanicGrip')['Max target ATK Modifier']).toBe('7')
    expect(values(s, 'fastballSpecial')).toEqual({ 'Throwing distance': '70 m', 'Ally bonus Damage dice': '+7' })
    expect(values(s, 'ragdoll')).toMatchObject({ Damage: '14d20', 'Throwing distance': '70 m' })
  })

  it('negative ATK Combat Stages remove dice, down to 1', () => {
    expect(values(withState({ dial: dial({ hp: 4, atk: -1 }) }), 'crushingCuddle')).toMatchObject({ Damage: '3d12', 'Dice from ATK Combat Stages': '−1' })
    expect(values(withState({ dial: dial({ hp: 4, atk: -6 }) }), 'crushingCuddle').Damage).toBe('1d12')
  })

  it('a Combat Stage adds 1 to its statistic', () => {
    const s = run(based({ atk: 14 }), E.rotate('atk'))
    expect(E.statValue(s.state, s.profile.base, 'atk')).toBe(16)
    expect(E.statValue(s.state, s.profile.base, 'spd')).toBe(8)
  })

  it('Iron Hide threshold is strict; Burrow and Countercharge formulas', () => {
    const s = withState({ dial: dial({ def: 4, spd: 5 }) })
    expect(values(s, 'ironHide')).toMatchObject({ 'Damage reduced to 0': 'below 40', 'Not negated': '40 or more' })
    expect(values(s, 'burrow')).toMatchObject({ 'Burrowing movement': '13', 'Digging tunnels (half, rounded down)': '6' })
    expect(E.countercharge(30, 20)).toEqual({ winner: 'jessica', combined: 50 })
    expect(E.countercharge(20, 20).winner).toBe('tie')
  })

  it('K — Bunny Charm rerolls spent survive Dial changes', () => {
    let s = run(withState({ dial: dial({ spdef: 2 }) }), E.spendCharm())
    expect(s.state.charmSpent).toBe(1)
    s = run(s, E.rotate('spdef'), E.rotate('spatk'), E.rotate('spatk'))
    expect(s.state.charmSpent).toBe(1)
    expect(E.charmLeft(s.state)).toBe(Math.max(0, s.state.dial.spdef - 1))
    s = run(s, E.resetDaily())
    expect(s.state.charmSpent).toBe(0)
  })

  it('Last Standing is spent and recharged only on request', () => {
    let s = run(withState({ dial: dial({ hp: 1 }) }), E.useLastStanding())
    expect(E.featureStatus(feature('lastStanding'), s.state, s.rules)).toBe('expended')
    expect(() => run(s, E.useLastStanding())).toThrow()
    s = run(s, E.rechargeLastStanding('Complex Action'))
    expect(s.state.lastStanding).toBe(true)
  })
})

describe('Monster control', () => {
  const ctl = (s: Save) => E.control(s.state, s.rules, s.profile.base)

  it('H — the lower half of the Dial against the upper half', () => {
    const raw = (s: Save) => ((s.rules.control.jessicaBonus = 0), s)
    expect(ctl(raw(based()))).toBe('jessica') // 30 vs 30
    const s = run(raw(based()), E.rotate('hp')) // upper 34, lower 26: 23.5% short
    expect(E.monsterShare(s.state, s.rules, s.profile.base)).toMatchObject({ upper: 34, lower: 26 })
    expect(ctl(s)).toBe('intervening')
    expect(ctl(raw(based({ spatk: 5, spdef: 5, spd: 5 })))).toBe('shared') // 15 is 50% below 30
    expect(ctl(raw(based({ spatk: 0, spdef: 0, spd: 0 })))).toBe('monster') // 100% below
  })

  it("Jessica's bonus takes points off the monster's share", () => {
    const m = (s: Save) => E.monsterShare(s.state, s.rules, s.profile.base)
    const half = based({ spatk: 5, spdef: 5, spd: 5 }) // 50% short, default bonus 10
    expect(m(half)).toMatchObject({ shortfall: 50, pct: 40 })
    expect(ctl(half)).toBe('intervening')
    expect(ctl(based({ spatk: 0, spdef: 0, spd: 0 }))).toBe('shared') // 100 − 10 = 90
    expect(m(run(based(), E.rotate('hp'))).pct).toBeCloseTo(13.5, 1) // 23.5 − 10
    const tiny = based({ spatk: 9 }) // 30 vs 29: 3.3% short, under the bonus
    expect(m(tiny).pct).toBe(0)
    expect(ctl(tiny)).toBe('jessica')
  })

  it('maps the thresholds, follows the Dial order and honours the override', () => {
    const r = newSave().rules
    expect([0, 0.5, 49.9, 50, 99, 100].map((v) => E.suggestedControl(v, r))).toEqual(['jessica', 'intervening', 'intervening', 'shared', 'shared', 'monster'])
    const custom = based()
    custom.rules.order = ['hp', 'atk', 'def', 'spatk', 'spdef', 'spd']
    expect(E.monsterShare(custom.state, custom.rules, custom.profile.base).lowerStats).toEqual(['def', 'spatk', 'spdef'])
    expect(ctl(run(based({ spatk: 0, spdef: 0, spd: 0 }), E.setControl('shared')))).toBe('shared')
  })
})

describe('Workshop', () => {
  const inv = (p: Partial<Invention>): Invention => ({ id: 'x', name: 'X', description: '', effect: '', complex: false, unconventional: false, extraEffects: 0, statMod: false, speed: 'standard', time: '', notes: '', ...p })

  it('I — Technology Grade 8', () => {
    expect(E.techGrade(inv({ complex: true, unconventional: true, extraEffects: 2, statMod: true, speed: 'instant' }), newSave().rules).total).toBe(8)
  })

  it('Gravity Manipulator example is Grade 6, 1d4 Complex Actions', () => {
    const g = inv({ complex: true, unconventional: true, extraEffects: 1, statMod: true, speed: 'rapid' })
    expect(E.techGrade(g, newSave().rules).total).toBe(6)
    expect(E.buildTime(g.speed, g.time)).toBe('1d4 Complex Actions')
  })

  it('building past the available grade needs an override; a falling S.ATK never touches devices', () => {
    const g = inv({ complex: true, speed: 'rapid' }) // grade 2
    let s = run(newSave(), E.saveInvention(g))
    expect(() => run(s, E.buildDevice(g, 'd1', false))).toThrow(/Technology Grade 2/)
    s = run(s, E.buildDevice(g, 'd1', true), E.setDeviceRequired('d1', 2), E.advanceDevice('d1'))
    expect(s.state.devices[0]).toMatchObject({ override: true, status: 'construction', progress: 1 })
    s = run(s, E.advanceDevice('d1'), E.rotate('hp'))
    expect(s.state.devices[0]).toMatchObject({ status: 'ready', progress: 2 })
  })
})

it('J — undo restores Dial, Feature availability, HP and control', () => {
  const ctl = (s: Save) => E.control(s.state, s.rules, s.profile.base)
  const start = withState({ dial: dial({ hp: 4 }), hp: { current: 400, baseMax: 200 } }, based()) // upper 34, lower 30
  expect(ctl(start)).toBe('intervening')
  const after = run(start, E.rotate('spatk')) // HP −2; S.ATK +2, S.DEF +1, SPD +1
  expect(after.state.hp.current).toBe(300) // Max HP fell from 400 to 300 and clamped Current HP
  expect(ctl(after)).toBe('jessica')
  expect(E.featureStatus(feature('crushingCuddle'), after.state, after.rules)).toBe('locked')
  const back = undo(after)
  expect(back.state).toEqual(start.state)
  expect(E.featuresUnlocked(back.state, back.rules)).toEqual(E.featuresUnlocked(start.state, start.rules))
  expect(E.maxHp(back.state, back.rules)).toBe(400)
  expect(ctl(back)).toBe('intervening')
  expect(back.history).toEqual(start.history)
})

it('a failed operation changes nothing', () => {
  const s = newSave()
  expect(() => E.exec(s, E.damage(-5))).toThrow()
  expect(() => E.exec(s, E.setHp(9999))).toThrow(/exceed/)
})

it('loads a save from before the control and limit rule changes', () => {
  const old = newSave()
  const raw = { ...old, quick: true, rules: { ...old.rules, overflow: 'discard', control: { jessica: 1, intervening: 0, shared: -1 } } }
  expect(E.parseSave(JSON.stringify(raw)).rules.control).toEqual({ shared: 50, monster: 100, jessicaBonus: 10 })
  expect(E.parseSave(JSON.stringify({ ...old, rules: { ...old.rules, control: { shared: 60, monster: 90 } } })).rules.control).toEqual({ shared: 60, monster: 90, jessicaBonus: 10 })
})

it('loads a save from before Thresholds and negative HP loss', () => {
  const old = newSave()
  const { thresholds: _, ...state } = old.state
  const { hpLossPerPoint: __, ...rules } = old.rules
  const back = E.parseSave(JSON.stringify({ ...old, state, rules }))
  expect(back.state.thresholds).toEqual([false, false, false, false])
  expect(back.rules.hpLossPerPoint).toBe(25)
})

it('save round-trips through JSON', () => {
  const s = run(newSave(), E.rotate('hp'), E.damage(10))
  expect(E.parseSave(JSON.stringify(s))).toEqual(s)
  expect(() => E.parseSave('{"format":"terra"}')).toThrow(/Not a valid/)
})
