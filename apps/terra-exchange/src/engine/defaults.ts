import type { Asset, Config, Save } from './schema'

// Provisional playtest values; every one of them is editable in Settings.
export const defaultConfig = (): Config => ({
  initialCapital: 300,
  events: [
    { id: 'attack', label: 'Successful Attack', delta: 5 },
    { id: 'check', label: 'Successful Check / Save', delta: 5 },
    { id: 'crit', label: 'Critical Hit', delta: 15 },
    { id: 'inflict', label: 'Inflict Condition', delta: 5 },
    { id: 'remove', label: 'Remove Condition', delta: 5 },
    { id: 'protect', label: 'Protect an Ally', delta: 5 },
    { id: 'break', label: 'Cause Threshold Loss', delta: 20 },
    { id: 'recover', label: 'Recover Threshold', delta: 20 },
    { id: 'defeat', label: 'Defeat a Creature', delta: 30 },
    { id: 'miss', label: 'Failed Attack', delta: -5 },
    { id: 'failcheck', label: 'Failed Check / Save', delta: -5 },
    { id: 'critfail', label: 'Critical Failure', delta: -15 },
    { id: 'suffer', label: 'Suffer Condition', delta: -5 },
    { id: 'lose', label: 'Lose Threshold', delta: -20 },
    { id: 'ko', label: 'Fall Unconscious', delta: -50 },
  ],
  costs: {
    hp: 1,
    dr: 5,
    stage: 20,
    proficiency: 30,
    resistance: 30,
    threshold: 50,
    movement: 20,
    free: 20,
    reaction: 30,
    complex: 50,
    power: 50,
  },
  // The spec gives no Pump & Dump prices; these placeholders follow the shared cost table (+6 stages = 6 × 20).
  pump: { stages: 120, dice: 100, advantage: 100 },
  collateral: [
    { label: 'One Current HP Threshold', value: 25 },
    { label: 'One Proficiency', value: 50 },
    { label: 'One Permanent Statistic Point', value: 100 },
    { label: 'One Permanent Maximum Threshold', value: 150 },
    { label: 'Item', value: null },
    { label: 'Feature', value: null },
    { label: 'Supernatural Authority', value: null },
    { label: 'Other Personal Quality', value: null },
  ],
  marginCallMarketRule: false,
  showCharts: true,
  riskPoints: 10,
  quickTrade: { marginPct: 25, leverage: 10 },
})

const asset = (id: string, name: string, ticker: string): Asset => ({
  id,
  name,
  ticker,
  value: 100,
  initial: 100,
  history: [100],
  archived: false,
})

export function newGame(config: Config): Save {
  return {
    app: 'terra-exchange',
    version: 1,
    seq: 0,
    config,
    state: {
      capital: config.initialCapital,
      debt: 0,
      assets: [asset('jess', 'Jessica', 'JESS'), asset('web', 'Spider-Man', 'WEB'), asset('spell', 'Spica', 'SPELL'), asset('ash', 'Bilbo', 'ASH')],
      positions: [],
      nfts: [],
      bets: [],
      effects: [],
      losses: [],
      scene: 1,
      session: 1,
      bankrupt: false,
      nftSeq: 0,
    },
    history: [],
    undo: [],
  }
}

export const FEATURE_INFO = {
  manipulation: { n: '01', name: 'Market Manipulation', action: 'Complex', tagline: 'Buy Combat Stages, a Proficiency or Power uses' },
  dip: { n: '02', name: 'Buy the Dip', action: 'Reaction', tagline: 'After a Threshold loss: go Long and patch it up' },
  dividend: { n: '03', name: 'Dividend Yield', action: 'Free', tagline: 'Cash out profit as actions or HP for an ally' },
  marginCall: { n: '04', name: 'Margin Call', action: 'Complex', tagline: 'Force a save at DC 10 + Capital ÷ 10' },
  pump: { n: '05', name: 'Pump and Dump', action: 'Complex', tagline: 'Huge boost now, equal penalty next round' },
  nft: { n: '06', name: 'NFT — Non-Fungible Technique', action: 'Reaction / Complex', tagline: 'Record a Power; its owner reuses it once' },
  allIn: { n: '07', name: 'All In', action: 'Any', tagline: 'Bet Capital or qualities on an outcome' },
} as const
