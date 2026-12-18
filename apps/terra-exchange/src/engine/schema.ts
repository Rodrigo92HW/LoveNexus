// Single source of truth for the save format: the TS types are inferred from these
// Zod schemas, which also validate localStorage loads and JSON imports.
import { z } from 'zod'

const num = z.number() // Zod 4 rejects NaN and ±Infinity
const nonNeg = num.min(0)
const int = z.number().int()
const id = z.string().min(1)

export const DIRS = ['LONG', 'SHORT'] as const
export const FEATURES = ['manipulation', 'dip', 'dividend', 'marginCall', 'pump', 'nft', 'allIn'] as const
export const KINDS = ['market', 'open', 'close', 'feature', 'collateral', 'bet', 'nft', 'effect', 'scene', 'session', 'asset'] as const
export const PUMPS = ['stages', 'dice', 'advantage', 'hp'] as const
export const NFT_STATUS = ['AVAILABLE', 'TRANSFERRED', 'SOLD', 'CONSUMED'] as const
export const BET_STATUS = ['PENDING', 'WON', 'LOST'] as const
export const PHASES = ['PUMP', 'DUMP', 'DONE'] as const

export const AssetZ = z.object({
  id,
  name: z.string().min(1),
  ticker: z.string().min(1),
  icon: z.string().optional(), // emoji/text, or a small data: URL image
  value: nonNeg,
  initial: nonNeg,
  history: z.array(nonNeg),
  archived: z.boolean(),
  isGambler: z.boolean().optional(),
})

export const PositionZ = z.object({
  id,
  assetId: id,
  dir: z.enum(DIRS),
  entry: nonNeg,
  lots: int.positive(),
  margin: num.positive(),
  openedAt: num,
})

export const NftZ = z.object({
  id,
  number: int,
  power: z.string(),
  creator: z.string(),
  creatorId: z.string().optional(),
  description: z.string(),
  cost: nonNeg,
  owner: z.string(),
  image: z.string().optional(),
  seed: int.min(0).optional(), // generative art seed (src/nftArt.tsx); absent on NFTs minted before it existed
  createdAt: num,
  status: z.enum(NFT_STATUS),
  price: nonNeg.optional(),
})

export const BetZ = z.object({
  id,
  description: z.string(),
  success: z.string(),
  failure: z.string(),
  wager: nonNeg,
  qualities: z.string(),
  reward: z.string(),
  multiplier: num.positive().optional(),
  status: z.enum(BET_STATUS),
  payout: nonNeg.optional(),
  createdAt: num,
})

export const EffectZ = z.object({
  id,
  target: z.string(),
  kind: z.enum(PUMPS),
  detail: z.string(),
  amount: nonNeg,
  cost: nonNeg,
  startRound: int,
  phase: z.enum(PHASES),
})

/** Collateral sacrifices and other permanent/temporary losses of personal qualities. */
export const LossZ = z.object({
  id,
  name: z.string(),
  value: nonNeg, // assigned Capital value
  applied: nonNeg, // part of value that actually repaid Debt
  description: z.string(),
  permanent: z.boolean(),
  source: z.string(),
  txSeq: int,
  at: num,
})

export const StateZ = z.object({
  capital: nonNeg,
  debt: nonNeg,
  assets: z.array(AssetZ),
  positions: z.array(PositionZ),
  nfts: z.array(NftZ),
  bets: z.array(BetZ),
  effects: z.array(EffectZ),
  losses: z.array(LossZ),
  scene: int,
  session: int,
  bankrupt: z.boolean(),
  nftSeq: int,
})

export const CostsZ = z.object({
  hp: nonNeg,
  dr: nonNeg,
  stage: nonNeg,
  proficiency: nonNeg,
  resistance: nonNeg,
  threshold: nonNeg,
  movement: nonNeg,
  free: nonNeg,
  reaction: nonNeg,
  complex: nonNeg,
  power: nonNeg,
})

export const ConfigZ = z.object({
  initialCapital: nonNeg,
  events: z.array(z.object({ id, label: z.string(), delta: num })),
  costs: CostsZ,
  pump: z.object({ stages: nonNeg, dice: nonNeg, advantage: nonNeg }),
  collateral: z.array(z.object({ label: z.string(), value: nonNeg.nullable() })),
  marginCallMarketRule: z.boolean(),
  showCharts: z.boolean(),
  riskPoints: nonNeg,
  // added after v1 shipped: the default keeps older saves loadable
  quickTrade: z.object({ marginPct: nonNeg, leverage: nonNeg }).default({ marginPct: 25, leverage: 10 }),
  portrait: z.string().optional(), // The Gambler's picture (small data: URL), shown in the header
})

const MoneyZ = z.object({ capital: num, debt: num, positions: num, netWorth: num })

export const TxZ = z.object({
  seq: int,
  at: num,
  kind: z.enum(KINDS),
  tags: z.array(z.string()),
  title: z.string(),
  lines: z.array(z.string()),
  assetIds: z.array(z.string()),
  feature: z.enum(FEATURES).optional(),
  scene: int,
  session: int,
  before: MoneyZ,
  after: MoneyZ,
})

export const SaveZ = z.object({
  app: z.literal('terra-exchange'),
  version: z.literal(1),
  seq: int,
  config: ConfigZ,
  state: StateZ,
  history: z.array(TxZ),
  undo: z.array(z.object({ seq: int, historyLen: int, state: StateZ })),
})

export type Dir = (typeof DIRS)[number]
export type FeatureId = (typeof FEATURES)[number]
export type TxKind = (typeof KINDS)[number]
export type PumpKind = (typeof PUMPS)[number]
export type Asset = z.infer<typeof AssetZ>
export type Position = z.infer<typeof PositionZ>
export type Nft = z.infer<typeof NftZ>
export type Bet = z.infer<typeof BetZ>
export type Effect = z.infer<typeof EffectZ>
export type Loss = z.infer<typeof LossZ>
export type GameState = z.infer<typeof StateZ>
export type Costs = z.infer<typeof CostsZ>
export type Config = z.infer<typeof ConfigZ>
export type Money = z.infer<typeof MoneyZ>
export type Tx = z.infer<typeof TxZ>
export type Save = z.infer<typeof SaveZ>
