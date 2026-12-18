// Single source of truth for Jessica's save format: TS types are inferred from these Zod schemas,
// which also validate every operation, localStorage loads and JSON imports.
// Every rule marked provisional in the class document lives in Rules, so playtest changes are data, not code.
import { z } from 'zod'
import { TxZ } from '@shared/journal'
import { noThresholdsLost } from '@shared/thresholds'

export const STATS = ['hp', 'atk', 'def', 'spatk', 'spdef', 'spd'] as const
export type Stat = (typeof STATS)[number]
export const LABEL: Record<Stat, string> = { hp: 'HP', atk: 'ATK', def: 'DEF', spatk: 'S.ATK', spdef: 'S.DEF', spd: 'SPD' }
export const FEATURE_STATS = ['hp', 'atk', 'def', 'spdef', 'spd'] as const
export type FeatureStat = (typeof FEATURE_STATS)[number]
export const CONTROL = ['jessica', 'intervening', 'shared', 'monster'] as const
export type ControlState = (typeof CONTROL)[number]
export const SPEEDS = ['standard', 'rapid', 'instant'] as const
export type Speed = (typeof SPEEDS)[number]
export const DEVICE_STATUS = ['planned', 'construction', 'ready', 'active', 'inactive', 'destroyed'] as const
export type DeviceStatus = (typeof DEVICE_STATUS)[number]

const int = z.number().int()
const nat = int.min(0)
const id = z.string().min(1)
const perStat = <T extends z.ZodType>(t: T) => z.object({ hp: t, atk: t, def: t, spatk: t, spdef: t, spd: t })

export const RulesZ = z.object({
  /** Clockwise node order, starting at the top of the Dial. */
  order: z
    .array(z.enum(STATS))
    .length(6)
    .refine((a) => new Set(a).size === 6, 'Each statistic must appear once in the Dial order'),
  increments: z.object({ selected: int, adjacent: int, nearOpposite: int, opposite: int }),
  maxDial: int, // at the limit the Dial cannot turn toward that statistic or its neighbours
  minDial: int.nullable(), // null = no negative limit
  tiers: z.array(int).length(5), // Dial value required for Tier I..V
  // monster share (%) at which each state starts; any share above 0 is "intervening". catch: saves from the old min(S.ATK, S.DEF) rule
  control: z.object({ shared: nat, monster: nat, jessicaBonus: nat.default(10) }).catch({ shared: 50, monster: 100, jessicaBonus: 10 }), // jessicaBonus: points off the monster %
  hpPerPoint: nat, // Max HP per positive HP Dial point
  hpLossPerPoint: nat.default(25), // Max HP lost per negative point; Max HP never drops below 25% of base
  hpOverflow: z.enum(['clamp', 'keep']), // when Max HP drops below Current HP
  tech: z.object({ complex: nat, unconventional: nat, extraEffect: nat, statMod: nat }),
  speed: z.object({ standard: nat, rapid: nat, instant: nat }),
  leap: z.object({ base: z.number().min(0), perDial: z.number(), perJump: z.number() }), // Rabbit Leap: formula not final
})

export const InventionZ = z.object({
  id,
  name: z.string().min(1),
  description: z.string(),
  effect: z.string(),
  complex: z.boolean(),
  unconventional: z.boolean(),
  extraEffects: nat,
  statMod: z.boolean(),
  speed: z.enum(SPEEDS),
  time: z.string(), // normal construction time, used by Standard construction
  notes: z.string(),
})

export const DeviceZ = z.object({
  id,
  inventionId: z.string(),
  name: z.string(),
  status: z.enum(DEVICE_STATUS),
  grade: int, // Technology Grade required when it was built
  override: z.boolean(), // built past her available grade on a GM override
  speed: z.enum(SPEEDS),
  progress: nat, // Complex Actions (or steps) spent so far
  required: int.min(1).nullable(), // null: not rolled yet (Rapid) or open-ended (Standard)
})

export const StateZ = z.object({
  dial: perStat(int),
  hp: z.object({ current: nat, baseMax: int.min(1) }),
  controlOverride: z.enum(CONTROL).nullable(),
  lastStanding: z.boolean(), // true = ready
  thresholds: z.array(z.boolean()).length(4).default(noThresholdsLost), // true = lost; independent of Current HP
  charmSpent: nat, // Bunny Charm rerolls spent today
  jumps: nat, // consecutive Rabbit Leaps
  grappled: z.array(z.string()).max(2),
  inventions: z.array(InventionZ),
  devices: z.array(DeviceZ),
})

export const ProfileZ = z.object({ name: z.string(), level: nat, base: perStat(nat), portrait: z.string().optional() })

export const FORMAT = 'oppenheimer-labs/jessica'
export const SaveZ = z.object({
  format: z.literal(FORMAT),
  version: z.literal(1),
  profile: ProfileZ,
  rules: RulesZ,
  seq: nat,
  state: StateZ,
  history: z.array(TxZ),
  undo: z.array(z.object({ seq: int, state: StateZ })),
  images: z.record(z.string(), z.string()), // invention id → data URL; kept out of state so undo snapshots stay small
})

export type Rules = z.infer<typeof RulesZ>
export type Invention = z.infer<typeof InventionZ>
export type Device = z.infer<typeof DeviceZ>
export type State = z.infer<typeof StateZ>
export type Dial = State['dial']
export type Profile = z.infer<typeof ProfileZ>
export type Save = z.infer<typeof SaveZ>

/** Provisional rules from the class document. */
export const defaultRules = (): Rules => ({
  order: ['hp', 'atk', 'spdef', 'spatk', 'spd', 'def'],
  increments: { selected: 2, adjacent: 1, nearOpposite: -1, opposite: -2 },
  maxDial: 12,
  minDial: null,
  tiers: [1, 2, 3, 4, 5],
  control: { shared: 50, monster: 100, jessicaBonus: 10 },
  hpPerPoint: 50,
  hpLossPerPoint: 25,
  hpOverflow: 'clamp',
  tech: { complex: 1, unconventional: 1, extraEffect: 1, statMod: 2 },
  speed: { standard: 0, rapid: 1, instant: 2 },
  leap: { base: 0, perDial: 1, perJump: 2 },
})

export const zeroDial = (): Dial => ({ hp: 0, atk: 0, def: 0, spatk: 0, spdef: 0, spd: 0 })

export const newState = (baseMax = 100): State => ({
  dial: zeroDial(),
  hp: { current: baseMax, baseMax },
  controlOverride: null,
  lastStanding: true,
  thresholds: noThresholdsLost(),
  charmSpent: 0,
  jumps: 0,
  grappled: [],
  inventions: [],
  devices: [],
})

export const newSave = (profile?: Profile, rules?: Rules): Save => ({
  format: FORMAT,
  version: 1,
  profile: profile ?? { name: 'Jessica Oppenheimer', level: 1, base: zeroDial() },
  rules: rules ?? defaultRules(),
  seq: 0,
  state: newState(),
  history: [],
  undo: [],
  images: {},
})
