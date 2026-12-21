// Jessica's Feature library as data. Every number a card shows comes from calc(), which receives the
// turns toward the Feature's own statistic (half its Dial value, see turns()). Interactive trackers and calculators live in the UI,
// keyed by Feature id; their formulas live in engine.ts.
import type { FeatureStat, Rules, State } from './schema'

export type Action = 'Passive' | 'Free' | 'Complex' | 'Reaction' | 'Movement'
export const ACTIONS: Action[] = ['Passive', 'Free', 'Complex', 'Reaction', 'Movement']

export interface Out {
  label: string
  value: string
  dice?: string // rollable notation
}

export interface FeatureDef {
  id: string
  name: string
  stat: FeatureStat
  tier: 1 | 2 | 3 | 4 | 5
  actions: Action[]
  text: string
  calc?: (d: number, r: Rules, s: State) => Out[]
  /** Part of the Feature the class document leaves to the GM. */
  gm?: string
}

export const GROUP: Record<FeatureStat, string> = {
  hp: 'Monstrous Vitality',
  atk: 'Strength and Grappling',
  def: 'Unstoppable Resistance',
  spdef: 'Rabbit Instinct',
  spd: 'Rabbit Mobility',
}

export const ROMAN = ['—', 'I', 'II', 'III', 'IV', 'V'] as const

export const BLOOD_PRICE_HP = 20
export const RAGDOLL_STUN = 15
export const BURROW_STEALTH = 5

/** Feature numbers count turns toward the statistic: half its Dial value (a turn adds +2), dropping any half. */
export const turns = (dial: number) => Math.trunc(dial / 2)
export const saveDC = (d: number) => 12 + d * 2
export const leapDistance = (r: Rules, spd: number, jumps: number) => r.leap.base + r.leap.perDial * spd + r.leap.perJump * jumps
export const burrowMove = (d: number) => 3 + 2 * d
/** Each ATK Combat Stage adds (or, when negative, removes) one die from a damaging Feature; it always rolls at least 1. */
export const damageDice = (dial: number, atk: number) => Math.max(1, dial + atk)
const plus = (x: number) => (x < 0 ? `−${-x}` : `+${x}`)
const m = (x: number) => `${x} m`

export const FEATURES: FeatureDef[] = [
  // ---------- HP: Monstrous Vitality ----------
  {
    id: 'lastStanding',
    name: 'Last Standing',
    stat: 'hp',
    tier: 1,
    actions: ['Passive', 'Complex'],
    text: 'The first time an instance of Damage would render Jessica unconscious, she may reduce that Damage to 0. The use is recovered by spending a Complex Action or when an ally loses a Threshold.',
  },
  {
    id: 'massiveImpact',
    name: 'Massive Impact',
    stat: 'hp',
    tier: 2,
    actions: ['Passive'],
    text: "For every positive HP Dial point, Jessica's attacks gain +1 Damage die and +1 to Critical Hit range.",
    calc: (d) => [
      { label: 'Damage dice', value: plus(Math.max(0, d)) },
      { label: 'Critical Hit range', value: plus(Math.max(0, d)) },
    ],
  },
  {
    id: 'unnaturalScream',
    name: 'Unnatural Scream',
    stat: 'hp',
    tier: 3,
    actions: ['Complex', 'Free'],
    text: 'Affected creatures must succeed on an S.DEF Saving Throw or be forced to attack Jessica. When targeting only one creature, it may be used as a Free Action.',
    calc: (d) => [{ label: 'S.DEF Save DC', value: String(saveDC(d)) }],
  },
  {
    id: 'crushingCuddle',
    name: 'Crushing Cuddle',
    stat: 'hp',
    tier: 4,
    actions: ['Free'],
    text: 'When attacking, Jessica may attempt to apply Grappled through a DEF or SPD Saving Throw. As a Free Action, Jessica may inflict HP Dial d12 Damage.',
    calc: (d, _r, s) => [
      { label: 'Grapple DC (DEF/SPD)', value: String(saveDC(d)) },
      { label: 'Damage', value: `${damageDice(d, s.dial.atk)}d12`, dice: `${damageDice(d, s.dial.atk)}d12` },
      { label: 'Dice from ATK Combat Stages', value: plus(s.dial.atk) },
    ],
  },
  {
    id: 'bloodPrice',
    name: 'Blood Price',
    stat: 'hp',
    tier: 5,
    actions: ['Reaction'],
    text: `Spend ${BLOOD_PRICE_HP} HP to reroll one of Jessica's own rolls or add one Damage die to a roll. Only once per roll.`,
    calc: () => [{ label: 'Cost', value: `${BLOOD_PRICE_HP} HP` }],
  },

  // ---------- ATK: Strength and Grappling ----------
  {
    id: 'breach',
    name: 'Breach',
    stat: 'atk',
    tier: 1,
    actions: ['Complex'],
    text: 'Attempt to destroy an obstacle through an ATK check against its DC. When hitting a creature with Breach, reduce its DEF by 1 Combat Stage.',
  },
  {
    id: 'titanicGrip',
    name: 'Titanic Grip',
    stat: 'atk',
    tier: 2,
    actions: ['Passive'],
    text: "When attacking a creature whose ATK Modifier is equal to or lower than Jessica's ATK Dial, immediately apply Grappled.",
    calc: (d) => [{ label: 'Max target ATK Modifier', value: String(d) }],
  },
  {
    id: 'fastballSpecial',
    name: 'Fastball Special',
    stat: 'atk',
    tier: 3,
    actions: ['Complex'],
    text: "Throw an ally or object. If the ally impacts an enemy, they may immediately attack with Advantage and gain additional Damage dice equal to Jessica's ATK Dial.",
    calc: (d) => [
      { label: 'Throwing distance', value: m(10 * d) },
      { label: 'Ally bonus Damage dice', value: plus(d) },
    ],
  },
  {
    id: 'doubleTrouble',
    name: 'Double Trouble',
    stat: 'atk',
    tier: 4,
    actions: ['Passive'],
    text: "Jessica may maintain up to two Grappled creatures simultaneously. Attacks against Grappled creatures cannot miss. Grappled creatures do not reduce Jessica's movement.",
  },
  {
    id: 'ragdoll',
    name: 'Ragdoll',
    stat: 'atk',
    tier: 5,
    actions: ['Complex'],
    text: `Throw a Grappled creature or collide two Grappled creatures with each other. An Accuracy roll of ${RAGDOLL_STUN} or higher applies Stunned.`,
    calc: (d) => [
      { label: 'Damage', value: `${Math.max(1, d)}d20`, dice: `${Math.max(1, d)}d20` }, // its own dice only: no extra ATK Combat Stage dice
      { label: 'Throwing distance', value: m(10 * d) },
      { label: 'Stunned on Accuracy', value: `${RAGDOLL_STUN}+` },
    ],
  },

  // ---------- DEF: Unstoppable Resistance ----------
  {
    id: 'immovableBody',
    name: 'Immovable Body',
    stat: 'def',
    tier: 1,
    actions: ['Passive'],
    text: 'Jessica is immune to involuntary displacement and Stunned.',
  },
  {
    id: 'ironHide',
    name: 'Iron Hide',
    stat: 'def',
    tier: 2,
    actions: ['Passive'],
    text: 'Any Damage strictly lower than 10 × DEF Dial is reduced to 0. Additionally, add the DEF Dial value to both DEF and S.DEF when calculating Evasion.',
    calc: (d) => [
      { label: 'Damage reduced to 0', value: `below ${10 * d}` },
      { label: 'Not negated', value: `${10 * d} or more` },
      { label: 'Physical Evasion (DEF)', value: plus(d) },
      { label: 'Special Evasion (S.DEF)', value: plus(d) },
    ],
  },
  {
    id: 'countercharge',
    name: 'Countercharge',
    stat: 'def',
    tier: 3,
    actions: ['Reaction'],
    text: 'When an enemy moves toward Jessica, she may intercept it by moving up to her DEF Dial. Both creatures attack and compare their Damage results. The creature with the higher result inflicts the combined Damage on the other.',
    calc: (d) => [{ label: 'Intercept movement', value: `up to ${d}` }],
    gm: 'Ties are decided by the GM.',
  },
  {
    id: 'humanShield',
    name: 'Human Shield',
    stat: 'def',
    tier: 4,
    actions: ['Reaction', 'Complex'],
    text: 'Use a Grappled creature to receive an instance of Damage directed at Jessica, without a roll. If the creature is only adjacent, Jessica may attempt to intercept the Damage with it.',
    gm: 'The check and DC to intercept with an adjacent (not Grappled) creature are not defined yet.',
  },
  {
    id: 'unstoppable',
    name: 'Unstoppable',
    stat: 'def',
    tier: 5,
    actions: ['Passive'],
    text: "While moving in a straight line, Jessica's movement cannot be reduced or stopped. She may move through walls, obstacles, and creatures. When passing through a creature, she inflicts Fighting Damage and moves it to an adjacent space.",
    calc: (d) => [{ label: 'Fighting Damage', value: String(10 * d) }],
  },

  // ---------- S.DEF: Rabbit Instinct ----------
  {
    id: 'bunnyCharm',
    name: 'Bunny Charm',
    stat: 'spdef',
    tier: 1,
    actions: ['Passive'],
    text: 'Add the S.DEF Dial value to friendly social interactions. Jessica may reroll Empathy or Insight checks a number of times per day equal to her S.DEF Dial.',
    calc: (d) => [
      { label: 'Friendly social bonus', value: plus(d) },
      { label: 'Rerolls per day', value: String(Math.max(0, d)) },
    ],
  },
  {
    id: 'sensitiveEars',
    name: 'Sensitive Ears',
    stat: 'spdef',
    tier: 2,
    actions: ['Passive', 'Complex'],
    text: 'Add the S.DEF Dial value to Perception. As a Complex Action, detect vibrations and movements within range. Obstacles reduce this range by half.',
    calc: (d) => [
      { label: 'Perception', value: plus(d) },
      { label: 'Detection range', value: m(10 * d) },
      { label: 'Through obstacles', value: m(5 * d) },
    ],
  },
  {
    id: 'disarmingInnocence',
    name: 'Disarming Innocence',
    stat: 'spdef',
    tier: 3,
    actions: ['Reaction'],
    text: 'When a creature attempts to attack Jessica, it must succeed on an S.DEF Saving Throw. On failure, the creature loses the attack and ends its action. If it fails by 7 or more, Jessica recovers her Reaction.',
    calc: (d) => [{ label: 'S.DEF Save DC', value: String(saveDC(d)) }],
  },
  {
    id: 'survivalInstinct',
    name: 'Survival Instinct',
    stat: 'spdef',
    tier: 4,
    actions: ['Reaction'],
    text: 'Jessica cannot be surprised. Once per round, as a Reaction, she completely avoids an attack or instance of Damage that she can perceive.',
  },
  {
    id: 'primalInstinct',
    name: 'Primal Instinct',
    stat: 'spdef',
    tier: 5,
    actions: ['Passive'],
    text: "Accuracy rolls against Jessica have Disadvantage. Jessica's Insight checks have Advantage.",
  },

  // ---------- SPD: Rabbit Mobility ----------
  {
    id: 'flickerStep',
    name: 'Flicker Step',
    stat: 'spd',
    tier: 1,
    actions: ['Passive'],
    text: 'Jessica may move through threatened or watched spaces without provoking movement-related Reactions.',
  },
  {
    id: 'rabbitLeap',
    name: 'Rabbit Leap',
    stat: 'spd',
    tier: 2,
    actions: ['Movement'],
    text: "Jessica's jumping distance is based on SPD and increases with her SPD Dial. Every consecutive jump increases the distance by an additional 2.",
    calc: (d, r, s) => [
      { label: 'Next jump', value: m(leapDistance(r, d, s.jumps)) },
      { label: 'Consecutive jumps', value: String(s.jumps) },
    ],
    gm: 'The base jump formula is not final. Set the base distance and the per-Dial scaling in Settings → Provisional formulas.',
  },
  {
    id: 'rabbitCrash',
    name: 'Rabbit Crash',
    stat: 'spd',
    tier: 3,
    actions: ['Passive'],
    text: 'When using Rabbit Leap to reach and attack a creature, add Distance Traveled × SPD Dial bonus Damage and knock the target back. If the target collides with a surface, the bonus Damage is repeated.',
    calc: (d) => [
      { label: 'Bonus Damage', value: `distance × ${d}` },
      { label: 'Knockback', value: `${2 * d} spaces` },
    ],
  },
  {
    id: 'silentHopper',
    name: 'Silent Hopper',
    stat: 'spd',
    tier: 4,
    actions: ['Passive'],
    text: 'Jessica produces no sound while moving through Rabbit Leap. Depending on the situation, she may be impossible to detect through hearing.',
    calc: (d) => [{ label: 'Stealth bonus', value: plus(5 * d) }],
  },
  {
    id: 'burrow',
    name: 'Burrow',
    stat: 'spd',
    tier: 5,
    actions: ['Complex'],
    text: `Jessica may hide underground. She ignores underground obstacles and gains +${BURROW_STEALTH} Stealth. She may reduce her movement by half to create tunnels that allies can traverse.`,
    calc: (d) => [
      { label: 'Burrowing movement', value: String(burrowMove(d)) },
      { label: 'Digging tunnels (half, rounded down)', value: String(Math.floor(burrowMove(d) / 2)) },
      { label: 'Stealth', value: plus(BURROW_STEALTH) },
    ],
  },
]

export const feature = (id: string) => FEATURES.find((f) => f.id === id)!
