// Spider-Man's operations and derived values. No React. Every change is an atomic Cmd run through the shared
// journal (full-state undo); HP and Thresholds go through the shared Health engine.
import * as H from '@shared/health'
import { commit, fail, need, uid } from '@shared/journal'
import { THRESHOLD_NAMES } from '@shared/thresholds'
import { damageReduction, type Env, evasionBase, FEATURES, type FeatureDef, feature, formulation, maneuver, PROP_LABEL, propText, roman, type Row, type Upgrade, webProps } from './features'
import { type Allocation, AllocationZ, type CsStat, LABEL, type Power, POWER, type Profile, type Rules, SAVE_FORMAT, type Save, SaveZ, STATS, type Stat, type State, StateZ } from './schema'
import * as S from './stones'

export interface Ctx {
  r: Rules
  p: Profile
}
export interface Cmd {
  kind: string
  title: string
  run: (s: State, c: Ctx) => string[] | void
}

// ---------- derived values ----------
export const maxHp = (s: State, r: Rules) => s.hp.baseMax + s.alloc.stat.hp * r.hpPerStone
/** Total Combat Stages: Stat Stones plus ordinary Combat Stages, which are tracked apart. */
export const csOf = (s: State, t: CsStat) => s.alloc.stat[t] + s.cs[t]
export const statValue = (s: State, p: Profile, t: Stat) => p.base[t] + (t === 'hp' ? 0 : csOf(s, t))
export const suitOn = (s: State) => s.suit === 'operational'

export function env(s: State, p: Profile, r: Rules): Env {
  return { tiers: s.alloc.power, stat: (t) => statValue(s, p, t), cs: (t) => csOf(s, t), profile: p, rules: r, suit: suitOn(s) }
}
export const tierOf = (f: FeatureDef, s: State) => (f.investable ? s.alloc.power[f.id as Power] : 0)
/** Technology stops working without the suit; its Stones stay where they are. */
export const usable = (f: FeatureDef, s: State) => !f.tech || suitOn(s)
export const rows = (f: FeatureDef, s: State, p: Profile, r: Rules): Row[] => f.calc?.(env(s, p, r), tierOf(f, s)) ?? []

export type UpgradeStatus = 'unlocked' | 'locked' | 'replaced' | 'offline'
export function upgradeStatus(f: FeatureDef, u: Upgrade, tier: number, suit: boolean): UpgradeStatus {
  if (u.tier > tier) return 'locked'
  if (f.tech && !suit) return 'offline'
  return f.upgrades.some((v) => v.replaces === u.tier && v.tier <= tier) ? 'replaced' : 'unlocked'
}
export function nextUpgrade(f: FeatureDef, tier: number) {
  const u = f.upgrades.find((x) => x.tier > tier)
  return u ? { upgrade: u, stones: u.tier - tier } : null
}
export const maneuverReady = (id: string, s: State) => (maneuver(id)?.tier ?? Infinity) <= s.alloc.power.web
export const formulationReady = (id: string, s: State) => suitOn(s) && (formulation(id)?.tier ?? Infinity) <= s.alloc.power.versatile
export const webAt = (s: State) => webProps(s.alloc.power.web)

/** Evasión acrobática replaces all three Evasions (DEF, S.DEF, SPD): 6 + Acrobatics + its bonus + SPD, plus Spider-Sense +1 per Tier.
 *  Passive Perception = Perception + S.DEF + 6. Evasion is null until Acrobatics is set. */
export function defenses(s: State, p: Profile, r: Rules) {
  const e = env(s, p, r)
  const base = evasionBase(e) // 6 + Acrobatics + its +2/+8 + SPD
  return { ev: base === null ? null : base + s.alloc.power.spiderSense, perception: p.perception + e.stat('spdef') + 6 }
}

/** Físico Privilegiado (Enhanced Physiology) applied once to one incoming hit. The Reaction (Tier VI) then lowers what remains to 1. */
export function resolveDamage(incoming: number, o: { reduce: boolean; reaction: boolean }, s: State, p: Profile, r: Rules) {
  const dr = o.reduce ? damageReduction(env(s, p, r)) : 0
  const afterDr = Math.max(0, incoming - dr)
  return { dr, final: o.reaction ? Math.min(afterDr, 1) : afterDr }
}

// ---------- atomic execution ----------
export function exec(save: Save, cmd: Cmd, now?: number): Save {
  const { rules: r, profile: p } = save
  const before = maxHp(save.state, r)
  return commit<State, Save>(
    save,
    {
      kind: cmd.kind,
      title: cmd.title,
      run(s) {
        const lines = cmd.run(s, { r, p }) ?? []
        lines.push(...H.settleMax(s, before, maxHp(s, r), r.hpOverflow))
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
  const format = (raw as { format?: unknown } | null)?.format
  need(format === SAVE_FORMAT, typeof format === 'string' ? `This is not a Spider-Man save (it is “${format}”). Import it in its own app.` : 'Not a Spider-Man save')
  const r = SaveZ.safeParse(raw)
  if (!r.success) {
    const i = r.error.issues[0]
    return fail(`Not a valid Spider-Man save (${i?.path.join('.') || 'root'}: ${i?.message})`)
  }
  need(r.data.profile.level <= r.data.rules.progression.length, `Level ${r.data.profile.level} is not in this save's progression table`)
  return r.data
}

// ---------- Stones ----------
const destName = (pool: S.Pool, key: string) => (pool === 'stat' ? (LABEL[key as Stat] ?? key) : (FEATURES.find((f) => f.id === key)?.name ?? key))

/** One Stone on or off one destination, applied at once. A Stone can only be placed while its pool has one unassigned. */
export const moveStone = (pool: S.Pool, key: string, delta: 1 | -1): Cmd => ({
  kind: 'stones',
  title: `${destName(pool, key)} ${delta > 0 ? '+1' : '−1'} ${pool === 'stat' ? 'Stat' : 'Power'} Stone`,
  run(s, { r, p }) {
    if (delta > 0) need(S.unassigned(s.alloc, S.reserves(p, r))[pool] > 0, `No unassigned ${S.POOL_NAME[pool]} left`)
    s.alloc = S.adjust(s.alloc, pool, key, delta)
    const v = (s.alloc[pool] as Record<string, number>)[key]!
    return [pool === 'stat' ? `${destName(pool, key)} Stat Stones ${v - delta} → ${v}` : `${destName(pool, key)} Tier ${roman(v - delta)} → ${roman(v)}`]
  },
})

/** Puts a whole distribution (a preset) in place at once, as long as each pool fits the Stones owned. */
export const setAllocation = (to: Allocation, title = 'Stones set'): Cmd => ({
  kind: 'stones',
  title,
  run(s, { r, p }) {
    const target = AllocationZ.parse(to)
    const free = S.unassigned(target, S.reserves(p, r))
    for (const pool of ['stat', 'power'] as const) need(free[pool] >= 0, `${S.POOL_NAME[pool]}: ${-free[pool]} more assigned than you have`)
    const lines = [
      ...STATS.filter((t) => target.stat[t] !== s.alloc.stat[t]).map((t) => `${LABEL[t]} Stat Stones ${s.alloc.stat[t]} → ${target.stat[t]}`),
      ...POWER.filter((f) => target.power[f] !== s.alloc.power[f]).map((f) => `${feature(f).name} Tier ${roman(s.alloc.power[f])} → ${roman(target.power[f])}`),
    ]
    need(lines.length, 'Those Stones are already in place')
    s.alloc = target
    return lines
  },
})

/** Mobility left this turn: the level's Mobility minus what was spent by hand. */
export const mobilityLeft = (s: State, p: Profile, r: Rules) => Math.max(0, S.reserves(p, r).mobility - s.mobilityUsed)
export const spendMobility = (): Cmd => ({
  kind: 'mobility',
  title: 'Mobility −1',
  run(s, { r, p }) {
    const left = mobilityLeft(s, p, r)
    need(left > 0, 'No Mobility left')
    s.mobilityUsed++
    return [`Mobility ${left} → ${left - 1}`]
  },
})
export const refillMobility = (): Cmd => ({
  kind: 'mobility',
  title: 'Mobility refilled',
  run(s, { r, p }) {
    need(s.mobilityUsed > 0, 'Mobility is already full')
    s.mobilityUsed = 0
    return [`Mobility back to ${S.reserves(p, r).mobility}`]
  },
})

export const savePreset = (name: string, alloc: Allocation, id = uid()): Cmd => ({
  kind: 'preset',
  title: `Preset saved: ${name.trim()}`,
  run(s) {
    need(name.trim(), 'Give the preset a name')
    s.presets.push({ id, name: name.trim(), alloc: AllocationZ.parse(alloc) })
  },
})
export const deletePreset = (id: string): Cmd => ({
  kind: 'preset',
  title: 'Preset deleted',
  run(s) {
    const i = s.presets.findIndex((x) => x.id === id)
    need(i >= 0, 'No such preset')
    return [s.presets.splice(i, 1)[0]!.name]
  },
})

// ---------- Combat Stages and suit ----------
export const setCs = (t: CsStat, v: number): Cmd => ({
  kind: 'cs',
  title: `${LABEL[t]} Combat Stages ${v}`,
  run(s) {
    need(Number.isInteger(v), 'Combat Stages must be a whole number')
    const from = s.cs[t]
    s.cs[t] = v
    return [`${LABEL[t]} ${from} → ${v} (Stat Stones not included)`]
  },
})
export const clearCs = (): Cmd => ({
  kind: 'cs',
  title: 'Combat Stages cleared',
  run(s) {
    need(Object.values(s.cs).some((v) => v !== 0), 'No Combat Stages to clear')
    for (const t of Object.keys(s.cs) as CsStat[]) s.cs[t] = 0
  },
})
export const setSuit = (on: boolean): Cmd => ({
  kind: 'suit',
  title: on ? 'Stark Suit equipped' : 'Stark Suit unavailable',
  run(s) {
    need(suitOn(s) !== on, on ? 'The suit is already operational' : 'The suit is already unavailable')
    s.suit = on ? 'operational' : 'unavailable'
    return [on ? 'Technological Features work again' : 'Technological Features unusable; their Power Stones stay invested']
  },
})

// ---------- HP: the shared Health engine with Spider-Man's Max HP ----------
export const takeDamage = (incoming: number, o: { reduce: boolean; reaction: boolean }): Cmd => ({
  kind: 'hp',
  title: `Damage ${incoming}`,
  run(s, { r, p }) {
    need(Number.isInteger(incoming) && incoming > 0, 'Damage must be a whole number above 0')
    need(!o.reaction || s.alloc.power.physiology >= 6, 'Reducing Damage to 1 needs Físico Privilegiado Tier VI')
    const { dr, final } = resolveDamage(incoming, o, s, p, r)
    const lines = [...(dr ? [`Físico Privilegiado −${dr}`] : []), ...(o.reaction ? ['Reaction: Damage reduced to 1'] : [])]
    return final > 0 ? [...lines, ...H.damage(s, final, maxHp(s, r))] : [...lines, 'No Damage gets through']
  },
})
export const heal = (n: number): Cmd => ({ kind: 'hp', title: `Restore ${n} HP`, run: (s, { r }) => H.heal(s, n, maxHp(s, r)) })
export const setHp = (n: number): Cmd => ({ kind: 'hp', title: `Set HP to ${n}`, run: (s, { r }) => H.setHp(s, n, maxHp(s, r)) })
export const setBaseMax = (n: number): Cmd => ({ kind: 'hp', title: `Base Max HP ${n}`, run: (s) => H.setBaseMax(s, n) })
export const restoreHp = (): Cmd => ({ kind: 'reset', title: 'HP restored to maximum', run: (s, { r }) => H.restoreHp(s, maxHp(s, r)) })
export const restoreThreshold = (i: number): Cmd => ({ kind: 'hp', title: `Threshold ${THRESHOLD_NAMES[i]} restored`, run: (s) => H.restoreThreshold(s, i) })
export const restoreThresholds = (): Cmd => ({ kind: 'reset', title: 'All Thresholds restored', run: (s) => H.restoreThresholds(s) })

// ---------- Web Lab ----------
export interface WebConfig {
  name: string
  maneuver: string
  formulations: string[]
  gmApproved: boolean
}
function checkConfig(c: Omit<WebConfig, 'name'>) {
  need(maneuver(c.maneuver), 'Choose a Web maneuver')
  need(c.formulations.every((f) => formulation(f)), 'Unknown formulation')
  need(c.formulations.length < 2 || c.gmApproved, 'Combining formulations needs GM approval')
}
export const saveWebConfig = (c: WebConfig, id = uid()): Cmd => ({
  kind: 'weblab',
  title: `Web configuration saved: ${c.name.trim()}`,
  run(s) {
    need(c.name.trim(), 'Give the configuration a name')
    checkConfig(c)
    s.webConfigs.push({ id, ...c, name: c.name.trim() })
  },
})
export const deleteWebConfig = (id: string): Cmd => ({
  kind: 'weblab',
  title: 'Web configuration deleted',
  run(s) {
    const i = s.webConfigs.findIndex((x) => x.id === id)
    need(i >= 0, 'No such configuration')
    return [s.webConfigs.splice(i, 1)[0]!.name]
  },
})

/** The Web Action Builder's result: only the properties the maneuver uses, changed by the chosen formulations. */
export function webAction(s: State, p: Profile, r: Rules, c: Omit<WebConfig, 'name'>) {
  const mv = maneuver(c.maneuver) ?? fail('Choose a Web maneuver')
  const w = webAt(s)
  const e = env(s, p, r)
  const reinforced = c.formulations.includes('reinforced')
  const out: Row[] = mv.props.map((k) => (k === 'weight' && reinforced ? { label: 'Peso (reforzado)', value: propText('weight', w.weight * 2), note: `${propText('weight', w.weight)} × 2` } : { label: PROP_LABEL[k], value: propText(k, w[k]) }))
  if (reinforced) out.push({ label: 'DC de escape reforzada', value: String(w.dc + 5), note: `Web DC ${w.dc} + 5` })
  for (const id of c.formulations) if (id !== 'reinforced') out.push(...(formulation(id)?.calc?.(e) ?? []))
  const problems = [
    ...(maneuverReady(mv.id, s) ? [] : [`${mv.name} needs Web Tier ${roman(mv.tier)}`]),
    ...c.formulations.flatMap((id) => {
      const f = formulation(id)
      if (!f) return ['Unknown formulation']
      if (!suitOn(s)) return [`${f.name} needs the Stark Suit`]
      return f.tier <= s.alloc.power.versatile ? [] : [`${f.name} needs Web Versátil Tier ${roman(f.tier)}`]
    }),
    ...(c.formulations.length > 1 && !c.gmApproved ? ['Combining formulations needs GM approval'] : []),
  ]
  return { maneuver: mv, rows: out, problems }
}

/** Records a physical web with the properties it had when created; later Tier changes never alter it. */
export const recordWeb = (c: Omit<WebConfig, 'name'>, now = Date.now(), id = uid()): Cmd => ({
  kind: 'weblab',
  title: `Web recorded: ${maneuver(c.maneuver)?.name ?? c.maneuver}`,
  run(s) {
    checkConfig(c)
    need(maneuverReady(c.maneuver, s), `${maneuver(c.maneuver)!.name} needs Web Tier ${roman(maneuver(c.maneuver)!.tier)}`)
    for (const f of c.formulations) need(formulationReady(f, s), `${formulation(f)!.name} is not available now`)
    const label = [maneuver(c.maneuver)!.name, ...c.formulations.map((f) => formulation(f)!.name)].join(' + ')
    s.webs.push({ id, label, at: now, webTier: s.alloc.power.web, versatileTier: s.alloc.power.versatile, formulations: c.formulations, props: webAt(s) })
    return [`${label} at Web Tier ${roman(s.alloc.power.web)}`]
  },
})
export const removeWeb = (id: string): Cmd => ({
  kind: 'weblab',
  title: 'Web removed',
  run(s) {
    const i = s.webs.findIndex((x) => x.id === id)
    need(i >= 0, 'No such web')
    return [s.webs.splice(i, 1)[0]!.label]
  },
})
export const clearWebs = (): Cmd => ({
  kind: 'weblab',
  title: 'All recorded webs removed',
  run(s) {
    need(s.webs.length, 'No recorded webs')
    s.webs = []
  },
})
