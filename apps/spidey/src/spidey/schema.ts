// Spider-Man's save format (Zod), the class rules as editable data, and defaults.
// Every load and import is validated here; fields added later carry defaults so older saves still load.
import { TxZ } from '@shared/journal'
import { noThresholdsLost } from '@shared/thresholds'
import { z } from 'zod'

export const STATS = ['hp', 'atk', 'def', 'spatk', 'spdef', 'spd'] as const
export type Stat = (typeof STATS)[number]
export const LABEL: Record<Stat, string> = { hp: 'HP', atk: 'ATK', def: 'DEF', spatk: 'S.ATK', spdef: 'S.DEF', spd: 'SPD' }
/** Statistics with ordinary Combat Stages. HP Stat Stones raise Max HP instead. */
export const CS_STATS = ['atk', 'def', 'spatk', 'spdef', 'spd'] as const
export type CsStat = (typeof CS_STATS)[number]

/** Features that take Power Stones. K.A.R.E.N. takes none. */
export const POWER = ['strength', 'acrobatics', 'wallCrawling', 'spiderSense', 'physiology', 'mental', 'punch', 'web', 'hud', 'drones', 'tracker', 'versatile'] as const
export type Power = (typeof POWER)[number]

const nat = z.number().int().min(0)
const int = z.number().int()
/** One whole-number count per key; a key added in a later version defaults to 0. */
const counts = <K extends string>(keys: readonly K[], v: z.ZodNumber = nat) => z.object(Object.fromEntries(keys.map((k) => [k, v.default(0)])) as Record<K, z.ZodDefault<z.ZodNumber>>)

export const AllocationZ = z.object({ stat: counts(STATS), power: counts(POWER) })
export type Allocation = z.infer<typeof AllocationZ>

export const WebPropsZ = z.object({ range: nat, dc: nat, displacement: nat, weight: nat, radius: nat })
export type WebProps = z.infer<typeof WebPropsZ>

export const RulesZ = z.object({
  progression: z.array(z.object({ stat: nat, power: nat, mobility: nat })).min(1), // row i = level i + 1; never extrapolated
  hpPerStone: nat, // Max HP per HP Stat Stone
  outOfCombatFactor: nat, // out-of-combat limit = Mobility × this
  recovery: z.enum(['scene', 'rest']), // what recharges the out-of-combat redistribution
  freshStones: z.enum(['count', 'free']), // placing unallocated Stones during a redistribution
  hpOverflow: z.enum(['clamp', 'keep']),
  carryPerAtk: nat, // kg of carrying capacity per point of ATK; 0 = not configured
  trackWebs: z.boolean(), // optional persistent web records
})
export type Rules = z.infer<typeof RulesZ>

export const ProfileZ = z.object({
  name: z.string(),
  level: z.number().int().min(1),
  base: counts(STATS),
  acrobatics: int.nullable(), // the sheet's Acrobatics, double proficiency included
  movement: nat.nullable(), // normal movement speed in m
  bonus: z.object({ stat: int, power: int, mobility: int }), // narrative rewards and GM adjustments
  portrait: z.string().optional(),
})
export type Profile = z.infer<typeof ProfileZ>

export const SUIT = ['operational', 'unavailable'] as const

export const StateZ = z.object({
  hp: z.object({ current: nat, baseMax: z.number().int().positive() }),
  thresholds: z.array(z.boolean()).length(4).default(noThresholdsLost),
  alloc: AllocationZ, // the committed allocation; previews live outside the save
  cs: counts(CS_STATS, int), // ordinary Combat Stages, kept apart from Stat Stones
  suit: z.enum(SUIT),
  outOfCombatUsed: z.boolean(),
  presets: z.array(z.object({ id: z.string(), name: z.string(), alloc: AllocationZ })),
  webConfigs: z.array(z.object({ id: z.string(), name: z.string(), maneuver: z.string(), formulations: z.array(z.string()), gmApproved: z.boolean() })),
  webs: z.array(z.object({ id: z.string(), label: z.string(), at: z.number(), webTier: nat, versatileTier: nat, formulations: z.array(z.string()), props: WebPropsZ })),
})
export type State = z.infer<typeof StateZ>

export const SAVE_FORMAT = 'love-nexus/spidey'
export const SaveZ = z.object({
  format: z.literal(SAVE_FORMAT),
  version: z.literal(1),
  profile: ProfileZ,
  rules: RulesZ,
  seq: nat,
  state: StateZ,
  history: z.array(TxZ),
  undo: z.array(z.object({ seq: nat, state: StateZ })),
})
export type Save = z.infer<typeof SaveZ>

// Level: Stat Stones, Power Stones, Mobility
const TABLE = [
  [2, 5, 2], [2, 6, 3], [3, 7, 3], [3, 9, 4], [4, 10, 5], [4, 11, 6], [5, 12, 6], [5, 13, 7], [6, 15, 8], [7, 16, 8],
  [8, 17, 9], [9, 19, 10], [10, 20, 11], [11, 22, 12], [12, 23, 13], [13, 25, 14], [14, 26, 15], [15, 28, 16], [16, 29, 17], [17, 31, 18],
] as const

export const defaultRules = (): Rules => ({
  progression: TABLE.map(([stat, power, mobility]) => ({ stat, power, mobility })),
  hpPerStone: 50,
  outOfCombatFactor: 2,
  recovery: 'scene',
  freshStones: 'count',
  hpOverflow: 'clamp',
  carryPerAtk: 0,
  trackWebs: true,
})

const zeros = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>
export const emptyAllocation = (): Allocation => ({ stat: zeros(STATS), power: zeros(POWER) })

export const newState = (): State => ({
  hp: { current: 100, baseMax: 100 },
  thresholds: noThresholdsLost(),
  alloc: emptyAllocation(),
  cs: zeros(CS_STATS),
  suit: 'operational',
  outOfCombatUsed: false,
  presets: [],
  webConfigs: [],
  webs: [],
})

export const newSave = (): Save => ({
  format: SAVE_FORMAT,
  version: 1,
  profile: { name: 'Spider-Man', level: 1, base: zeros(STATS), acrobatics: null, movement: null, bonus: { stat: 0, power: 0, mobility: 0 } },
  rules: defaultRules(),
  seq: 0,
  state: newState(),
  history: [],
  undo: [],
})
