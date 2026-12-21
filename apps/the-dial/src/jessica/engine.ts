// The Dial Engine. No React here: Dial geometry and rotation, limits, HP, monster control, Feature
// availability, Technology Grade, and every operation as an atomic Cmd run through the shared journal.
import { commit, fail, need, signed } from '@shared/journal'
import * as H from '@shared/health'
import { THRESHOLD_NAMES } from '@shared/thresholds'
import { BLOOD_PRICE_HP, FEATURES, feature, type FeatureDef, turns } from './features'
import { type ControlState, type Device, type DeviceStatus, type Dial, type Invention, LABEL, type Profile, type Rules, type Save, SaveZ, type Speed, STATS, type Stat, type State, StateZ, zeroDial } from './schema'

// ---------- Dial geometry ----------
export type Relation = 'selected' | 'adjacent' | 'nearOpposite' | 'opposite'

/** Where `to` sits relative to `from` on the circular Dial. */
export function relation(order: readonly Stat[], from: Stat, to: Stat): Relation {
  const d = (order.indexOf(to) - order.indexOf(from) + 6) % 6
  return d === 0 ? 'selected' : d === 3 ? 'opposite' : d === 1 || d === 5 ? 'adjacent' : 'nearOpposite'
}

/** Change each statistic receives when `stat` is selected. */
export function rotationDelta(r: Rules, stat: Stat): Dial {
  const d = zeroDial()
  for (const t of STATS) d[t] = r.increments[relation(r.order, stat, t)]
  return d
}

/** Statistics already at the positive limit that selecting `stat` would raise. */
export const atLimit = (dial: Dial, r: Rules, stat: Stat) => STATS.filter((t) => rotationDelta(r, stat)[t] > 0 && dial[t] >= r.maxDial)

/**
 * Each selection adds its delta to the current values. The Dial cannot turn toward a statistic at the positive
 * limit, nor toward its neighbours. A change that only crosses a limit stops there; the excess is discarded.
 */
export function applyRotation(dial: Dial, r: Rules, stat: Stat): { dial: Dial; lost: Partial<Dial> } {
  const full = atLimit(dial, r, stat).map((t) => LABEL[t])
  if (full.length) fail(`${full.join(' and ')} at ${signed(r.maxDial)}: the Dial can't turn toward ${full.length > 1 ? 'them' : 'it'} or next to ${full.length > 1 ? 'them' : 'it'}`)
  const delta = rotationDelta(r, stat)
  const next = zeroDial()
  const lost: Partial<Dial> = {}
  for (const t of STATS) {
    const cur = dial[t]
    const raw = cur + delta[t]
    // limits only stop movement past them, so a value left outside a limit by a rules edit is never yanked
    let v = raw
    if (delta[t] > 0 && raw > r.maxDial) v = Math.max(cur, r.maxDial)
    if (delta[t] < 0 && r.minDial !== null && raw < r.minDial) v = Math.min(cur, r.minDial)
    if (v !== raw) lost[t] = raw - v
    next[t] = v
  }
  return { dial: next, lost }
}

// ---------- Derived values ----------
export const MIN_MAX_HP_SHARE = 0.25

/** Max HP change from the HP Dial: + per positive point, − per negative point, never below 25% of base Max HP. */
export function dialHp(s: State, r: Rules) {
  const d = s.dial.hp
  return d >= 0 ? d * r.hpPerPoint : Math.max(d * r.hpLossPerPoint, Math.ceil(s.hp.baseMax * MIN_MAX_HP_SHARE) - s.hp.baseMax)
}
export const maxHp = (s: State, r: Rules) => s.hp.baseMax + dialHp(s, r)
/** Each Combat Stage (one Dial point) adds 1 to the base statistic. */
export const statValue = (s: State, base: Dial, t: Stat) => base[t] + s.dial[t]

/** Lower half of the Dial against the upper half. `gap` is how many points the upper total leads by. */
export function monsterShare(s: State, r: Rules, base: Dial) {
  const lowerStats = r.order.slice(2, 5) // clockwise from the top: positions 2–4 are the lower half
  const upperStats = r.order.filter((t) => !lowerStats.includes(t))
  const sum = (ts: Stat[]) => ts.reduce((a, t) => a + statValue(s, base, t), 0)
  const upper = sum(upperStats)
  const lower = sum(lowerStats)
  return { upper, lower, gap: upper - lower, upperStats, lowerStats }
}

/** The monster's share at each level. */
export const CONTROL_LEVEL: Record<ControlState, number> = { jessica: 0, intervening: 25, shared: 50, monster: 100 }
/** Points the upper half must lead by for each level. Jessica's +10 for the lower half is built in (without it: 10, 20, 30). */
export const CONTROL_GAP: Record<ControlState, number> = { jessica: 0, intervening: 20, shared: 30, monster: 40 }
export const controlOf = (gap: number): ControlState => (gap >= CONTROL_GAP.monster ? 'monster' : gap >= CONTROL_GAP.shared ? 'shared' : gap >= CONTROL_GAP.intervening ? 'intervening' : 'jessica')
export const control = (s: State, r: Rules, base: Dial) => controlOf(monsterShare(s, r, base).gap)

export const CONTROL_TEXT: Record<ControlState, { name: string; short: string; line: string }> = {
  jessica: { name: 'Jessica in control', short: 'JESSICA', line: 'Jessica is in control.' },
  intervening: { name: 'Monster 25%', short: 'MONSTER', line: 'The monster begins to intervene.' },
  shared: { name: 'Monster 50%', short: 'MONSTER', line: 'Jessica and the monster share the body.' },
  monster: { name: 'Monster 100%', short: 'MONSTER', line: 'The monster takes control.' },
}

/** Evasions (8 + statistic + bonuses) and Passive Perception (Perception + S.DEF + bonuses + 6). Iron Hide and Sensitive Ears add their turns once unlocked. */
export function defenses(s: State, r: Rules, p: Profile) {
  const v = (t: Stat) => statValue(s, p.base, t)
  const iron = isAvailable(feature('ironHide'), s, r) ? turns(s.dial.def) : 0
  const ears = isAvailable(feature('sensitiveEars'), s, r) ? turns(s.dial.spdef) : 0
  return { def: 8 + v('def') + iron, spdef: 8 + v('spdef') + iron, spd: 8 + v('spd'), perception: p.perception + v('spdef') + ears + 6 }
}

/** Highest Tier unlocked by a Dial value (0 = none). */
export function tierOf(v: number, r: Rules) {
  let t = 0
  r.tiers.forEach((req, i) => v >= req && (t = i + 1))
  return t
}

export const isAvailable = (f: FeatureDef, s: State, r: Rules) => s.dial[f.stat] >= r.tiers[f.tier - 1]!
export const charmLeft = (s: State) => Math.max(0, turns(s.dial.spdef) - s.charmSpent)

export type FeatureStatus = 'available' | 'locked' | 'expended'
export function featureStatus(f: FeatureDef, s: State, r: Rules): FeatureStatus {
  if (!isAvailable(f, s, r)) return 'locked'
  if ((f.id === 'lastStanding' && !s.lastStanding) || (f.id === 'bunnyCharm' && charmLeft(s) === 0)) return 'expended'
  return 'available'
}

/** Countercharge: the higher Damage result inflicts the combined Damage on the other creature. */
export function countercharge(jessica: number, enemy: number) {
  return { winner: jessica > enemy ? 'jessica' : enemy > jessica ? 'enemy' : 'tie', combined: jessica + enemy } as const
}

// ---------- Technology Grade ----------
export type TechProps = Pick<Invention, 'complex' | 'unconventional' | 'extraEffects' | 'statMod' | 'speed'>

export function techGrade(p: TechProps, r: Rules) {
  const parts: [string, number][] = [['Base device', 0]]
  if (p.complex) parts.push(['Complex device', r.tech.complex])
  if (p.unconventional) parts.push(['Unconventional technology', r.tech.unconventional])
  if (p.extraEffects > 0) parts.push([`${p.extraEffects} additional effect${p.extraEffects > 1 ? 's' : ''}`, p.extraEffects * r.tech.extraEffect])
  if (p.statMod) parts.push(['Modifies a Statistic or ability', r.tech.statMod])
  parts.push([`${SPEED_NAME[p.speed]} construction`, r.speed[p.speed]])
  return { total: parts.reduce((t, [, v]) => t + v, 0), parts }
}
export const availableGrade = (s: State) => s.dial.spatk // provisional reference
export const SPEED_NAME: Record<Speed, string> = { standard: 'Standard', rapid: 'Rapid', instant: 'Instant' }
export const buildTime = (speed: Speed, time: string) => (speed === 'rapid' ? '1d4 Complex Actions' : speed === 'instant' ? '1 Complex Action' : time.trim() || 'Normal construction time')

// ---------- Operations ----------
export type Kind = 'dial' | 'hp' | 'feature' | 'workshop' | 'reset'
export interface Cmd {
  kind: Kind
  title: string
  run: (s: State, r: Rules) => string[] | void
}

/** Runs one atomic operation, then applies the HP overflow policy and logs Max HP and control changes. */
export function exec(save: Save, cmd: Cmd, now?: number): Save {
  const r = save.rules
  const before = save.state
  return commit<State, Save>(
    save,
    {
      kind: cmd.kind,
      title: cmd.title,
      run(s) {
        const lines = cmd.run(s, r) ?? []
        lines.push(...H.settleMax(s, maxHp(before, r), maxHp(s, r), r.hpOverflow))
        const c0 = control(before, r, save.profile.base)
        const c1 = control(s, r, save.profile.base)
        if (c0 !== c1) lines.push(`${CONTROL_TEXT[c0].name} → ${CONTROL_TEXT[c1].name}`)
        const ok = StateZ.safeParse(s)
        if (!ok.success) fail(`Invalid result: ${ok.error.issues[0]?.path.join('.')} ${ok.error.issues[0]?.message}`)
        return lines
      },
    },
    now,
  )
}

export function parseSave(text: string): Save {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return fail('Not a JSON file')
  }
  const r = SaveZ.safeParse(raw)
  if (!r.success) {
    const i = r.error.issues[0]
    return fail(`Not a valid Jessica save (${i?.path.join('.') || 'root'}: ${i?.message})`)
  }
  const save = r.data
  if (save.version === 1) {
    // version 2 moved the limit to +10 and the Tiers to one turn (+2) each; only rules still on the old defaults change
    if (save.rules.maxDial === 12) save.rules.maxDial = 10
    if (save.rules.tiers.join() === '1,2,3,4,5') save.rules.tiers = [2, 4, 6, 8, 10]
    save.version = 2
  }
  return save
}

/** Drops images of inventions that neither the state nor any undo step still references. */
export function prune(save: Save): Save {
  const ids = new Set([save.state, ...save.undo.map((u) => u.state)].flatMap((s) => s.inventions.map((i) => i.id)))
  const keys = Object.keys(save.images)
  if (keys.every((k) => ids.has(k))) return save
  return { ...save, images: Object.fromEntries(keys.filter((k) => ids.has(k)).map((k) => [k, save.images[k]!])) }
}

const requireFeature = (id: string, s: State, r: Rules) => {
  const f = feature(id)
  need(isAvailable(f, s, r), `${f.name} is locked: needs ${LABEL[f.stat]} Dial ${signed(r.tiers[f.tier - 1]!)}`)
}

// Dial
export const rotate = (stat: Stat): Cmd => ({
  kind: 'dial',
  title: `Dial → ${LABEL[stat]}`,
  run(s, r) {
    const { dial, lost } = applyRotation(s.dial, r, stat)
    const lines = STATS.filter((t) => dial[t] !== s.dial[t]).map((t) => `${LABEL[t]} ${signed(s.dial[t])} → ${signed(dial[t])}`)
    for (const t of STATS) if (lost[t]) lines.push(`${LABEL[t]}: ${signed(lost[t])} past the limit discarded`)
    s.dial = dial
    return lines
  },
})

export const resetDial = (): Cmd => ({
  kind: 'reset',
  title: 'Dial reset',
  run(s) {
    const lines = STATS.filter((t) => s.dial[t] !== 0).map((t) => `${LABEL[t]} ${signed(s.dial[t])} → 0`)
    s.dial = zeroDial()
    return lines
  },
})

// HP: the shared Health engine, with this module's Max HP
export const damage = (n: number): Cmd => ({ kind: 'hp', title: `Damage ${n}`, run: (s, r) => H.damage(s, n, maxHp(s, r)) })
export const restoreThreshold = (i: number): Cmd => ({ kind: 'hp', title: `Threshold ${THRESHOLD_NAMES[i]} restored`, run: (s) => H.restoreThreshold(s, i) })
export const restoreThresholds = (): Cmd => ({ kind: 'reset', title: 'All Thresholds restored', run: (s) => H.restoreThresholds(s) })
export const heal = (n: number): Cmd => ({ kind: 'hp', title: `Restore ${n} HP`, run: (s, r) => H.heal(s, n, maxHp(s, r)) })
export const setHp = (n: number): Cmd => ({ kind: 'hp', title: `Set HP to ${n}`, run: (s, r) => H.setHp(s, n, maxHp(s, r)) })
export const setBaseMax = (n: number): Cmd => ({ kind: 'hp', title: `Base Max HP ${n}`, run: (s) => H.setBaseMax(s, n) })
export const resetHp = (): Cmd => ({ kind: 'reset', title: 'HP reset to maximum', run: (s, r) => H.restoreHp(s, maxHp(s, r)) })

// Features
export const useLastStanding = (): Cmd => ({
  kind: 'feature',
  title: 'Last Standing used',
  run(s, r) {
    requireFeature('lastStanding', s, r)
    need(s.lastStanding, 'Last Standing is already expended')
    s.lastStanding = false
    return ['The Damage was reduced to 0']
  },
})

export const rechargeLastStanding = (reason: string): Cmd => ({
  kind: 'feature',
  title: 'Last Standing recharged',
  run(s) {
    need(!s.lastStanding, 'Last Standing is already ready')
    s.lastStanding = true
    return [reason]
  },
})

export const bloodPrice = (): Cmd => ({
  kind: 'feature',
  title: `Blood Price: −${BLOOD_PRICE_HP} HP`,
  run(s, r) {
    requireFeature('bloodPrice', s, r)
    const from = s.hp.current
    s.hp.current = Math.max(0, from - BLOOD_PRICE_HP) // the GM, not the app, decides whether a dangerous spend is allowed
    return [`HP ${from} → ${s.hp.current}`]
  },
})

export const spendCharm = (): Cmd => ({
  kind: 'feature',
  title: 'Bunny Charm reroll',
  run(s, r) {
    requireFeature('bunnyCharm', s, r)
    need(charmLeft(s) > 0, 'No Bunny Charm rerolls left today')
    s.charmSpent++
    return [`Rerolls spent today: ${s.charmSpent}`]
  },
})

export const resetDaily = (): Cmd => ({
  kind: 'reset',
  title: 'Daily uses reset',
  run(s) {
    const from = s.charmSpent
    s.charmSpent = 0
    return [`Bunny Charm rerolls spent ${from} → 0`]
  },
})

export const jump = (): Cmd => ({
  kind: 'feature',
  title: 'Rabbit Leap',
  run(s, r) {
    requireFeature('rabbitLeap', s, r)
    s.jumps++
    return [`Consecutive jumps: ${s.jumps}`]
  },
})

export const resetJumps = (): Cmd => ({
  kind: 'reset',
  title: 'Jump chain reset',
  run(s) {
    s.jumps = 0
  },
})

export const grapple = (name: string): Cmd => ({
  kind: 'feature',
  title: `Grappled: ${name.trim()}`,
  run(s) {
    need(name.trim(), 'Name the Grappled creature')
    need(s.grappled.length < 2, 'Already holding two creatures')
    s.grappled.push(name.trim())
  },
})

export const release = (i: number): Cmd => ({
  kind: 'feature',
  title: 'Released a Grappled creature',
  run(s) {
    const [name] = s.grappled.splice(i, 1)
    need(name !== undefined, 'Nothing to release')
    return [`${name} released`]
  },
})

// Workshop
export const saveInvention = (inv: Invention): Cmd => ({
  kind: 'workshop',
  title: `Invention saved: ${inv.name}`,
  run(s, r) {
    need(inv.name.trim(), 'Name the invention')
    const i = s.inventions.findIndex((x) => x.id === inv.id)
    if (i >= 0) s.inventions[i] = inv
    else s.inventions.push(inv)
    return [`Technology Grade ${techGrade(inv, r).total} · ${buildTime(inv.speed, inv.time)}`]
  },
})

export const deleteInvention = (id: string): Cmd => ({
  kind: 'workshop',
  title: 'Invention deleted',
  run(s) {
    const inv = s.inventions.find((x) => x.id === id) ?? fail('Invention not found')
    s.inventions = s.inventions.filter((x) => x.id !== id)
    return [inv.name] // devices built from it keep their own copy of the name
  },
})

export const buildDevice = (inv: Invention, id: string, override: boolean): Cmd => ({
  kind: 'workshop',
  title: `Device planned: ${inv.name}`,
  run(s, r) {
    const grade = techGrade(inv, r).total
    need(override || grade <= availableGrade(s), `Needs Technology Grade ${grade}; S.ATK Dial is ${signed(availableGrade(s))}`)
    s.devices.push({ id, inventionId: inv.id, name: inv.name, status: 'planned', grade, override: grade > availableGrade(s), speed: inv.speed, progress: 0, required: inv.speed === 'instant' ? 1 : null })
    return [`Technology Grade ${grade}${grade > availableGrade(s) ? ' (GM override)' : ''}`]
  },
})

const findDevice = (s: State, id: string): Device => s.devices.find((d) => d.id === id) ?? fail('Device not found')

export const advanceDevice = (id: string): Cmd => ({
  kind: 'workshop',
  title: 'Construction progress',
  run(s) {
    const d = findDevice(s, id)
    need(d.status === 'planned' || d.status === 'construction', `${d.name} is not under construction`)
    d.progress++
    d.status = d.required !== null && d.progress >= d.required ? 'ready' : 'construction'
    return [`${d.name}: ${d.progress}${d.required ? ` / ${d.required}` : ''}${d.status === 'ready' ? ' — ready' : ''}`]
  },
})

export const setDeviceRequired = (id: string, n: number): Cmd => ({
  kind: 'workshop',
  title: 'Construction time set',
  run(s) {
    const d = findDevice(s, id)
    need(Number.isInteger(n) && n >= 1, 'Enter a whole number of Complex Actions')
    d.required = n
    return [`${d.name}: ${n} Complex Action${n > 1 ? 's' : ''}`]
  },
})

export const setDeviceStatus = (id: string, status: DeviceStatus): Cmd => ({
  kind: 'workshop',
  title: 'Device status',
  run(s) {
    const d = findDevice(s, id)
    const from = d.status
    d.status = status
    return [`${d.name}: ${from} → ${status}`]
  },
})

export const removeDevice = (id: string): Cmd => ({
  kind: 'workshop',
  title: 'Device removed',
  run(s) {
    const d = findDevice(s, id)
    s.devices = s.devices.filter((x) => x.id !== id)
    return [d.name]
  },
})

export const resetDevices = (): Cmd => ({
  kind: 'reset',
  title: 'Active devices reset',
  run(s) {
    const n = s.devices.length
    s.devices = []
    return [`${n} device${n === 1 ? '' : 's'} removed`]
  },
})

export const featuresUnlocked = (s: State, r: Rules) => FEATURES.filter((f) => isAvailable(f, s, r))
