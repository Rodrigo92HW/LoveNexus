// Terra Exchange Market Engine. No React here.
// Every operation is a Cmd; commit() runs it on a private clone of the state, then
// auto-liquidates, settles Debt, validates, and appends one history entry plus an undo
// snapshot. If anything throws, the caller's state is untouched (atomic).
// Precision: all Capital and Market Values are kept at cent precision via r2() on every write.
import { SaveZ } from './schema'
import type { Config, Dir, FeatureId, GameState, Loss, Money, Position, PumpKind, Save, Tx, TxKind } from './schema'

export const LOT = 100
export const MAX = 1e13 // largest magnitude kept exactly at cent precision (1e15 cents < 2^53)
export const UNDO_LIMIT = 30
export const HISTORY_POINTS = 60 // shortcut: price history is capped per asset to bound save size; raise if long charts are wanted
export const GAMBLER = 'The Gambler'

export class RuleError extends Error {}
const fail = (msg: string): never => {
  throw new RuleError(msg)
}
const need = (ok: unknown, msg: string) => ok || fail(msg)
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

export const r2 = (x: number) => Math.round(x * 100) / 100 + 0 // +0 turns -0 into 0
export const fmt = (x: number) => x.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const signed = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '±') + fmt(Math.abs(x))
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

/** Validates a user-supplied number and rounds it to cents. */
export function amount(x: number, what: string, min = 0): number {
  need(Number.isFinite(x), `${what} must be a number`)
  need(Math.abs(x) <= MAX, `${what} is too large`)
  const v = r2(x)
  need(v >= min, `${what} cannot be below ${fmt(min)}`)
  return v
}

// ---------- Formulas (pure) ----------
export const sign = (d: Dir) => (d === 'LONG' ? 1 : -1)
export const pnl = (p: Pick<Position, 'dir' | 'entry' | 'lots'>, mv: number) => r2(p.lots * (mv - p.entry) * sign(p.dir))
export const positionValue = (p: Position, mv: number) => r2(p.margin + pnl(p, mv))
export const exposure = (lots: number) => lots * LOT
export const leverage = (lots: number, margin: number) => exposure(lots) / margin
export const liquidationPrice = (dir: Dir, entry: number, margin: number, lots: number) => entry - (sign(dir) * margin) / lots
export const marginCallDC = (spent: number) => 10 + spent / 10

/** One-tap trade size: a share of liquid Capital as Margin, Lots rounded down so leverage never exceeds the target. */
export function quickSize(capital: number, marginPct: number, targetLeverage: number) {
  const margin = r2((capital * marginPct) / 100)
  return { margin, lots: Math.floor((margin * targetLeverage) / LOT) }
}
export const nftBaseCost = (creatorValue: number) => r2(creatorValue / 2)

export function metrics(p: Position, mv: number) {
  const pl = pnl(p, mv)
  const value = r2(p.margin + pl)
  const liq = liquidationPrice(p.dir, p.entry, p.margin, p.lots)
  return {
    pl,
    value,
    exposure: exposure(p.lots),
    leverage: leverage(p.lots, p.margin),
    roe: (pl / p.margin) * 100,
    liq,
    liqReachable: p.dir === 'SHORT' || liq >= 0,
    distance: value / p.lots, // adverse Market points left before liquidation
  }
}

export const valueOf = (s: GameState, assetId: string) => findAsset(s, assetId).value

export function money(s: GameState): Money {
  const positions = r2(s.positions.reduce((t, p) => t + positionValue(p, valueOf(s, p.assetId)), 0))
  return { capital: s.capital, debt: s.debt, positions, netWorth: r2(s.capital + positions - s.debt) }
}

// ---------- Transactions ----------
export interface Ctx {
  s: GameState
  cfg: Config
  now: number
  seq: number
  title: string
  lines: string[]
  tags: Set<string>
  assetIds: Set<string>
}
export interface Cmd {
  kind: TxKind
  feature?: FeatureId
  run: (c: Ctx) => void
}

export function commit(save: Save, cmd: Cmd, now = Date.now()): { save: Save; tx: Tx } {
  const s = structuredClone(save.state)
  const c: Ctx = { s, cfg: save.config, now, seq: save.seq + 1, title: cmd.kind, lines: [], tags: new Set([cmd.kind]), assetIds: new Set() }
  cmd.run(c)
  liquidate(c)
  settle(s)
  if (s.debt === 0) s.bankrupt = false
  validate(s)
  const tx: Tx = {
    seq: c.seq,
    at: now,
    kind: cmd.kind,
    tags: [...c.tags],
    title: c.title,
    lines: c.lines,
    assetIds: [...c.assetIds],
    scene: save.state.scene,
    session: save.state.session,
    before: money(save.state),
    after: money(s),
    ...(cmd.feature && { feature: cmd.feature }),
  }
  const undo = [...save.undo, { seq: c.seq, historyLen: save.history.length, state: save.state }].slice(-UNDO_LIMIT)
  return { tx, save: { ...save, seq: c.seq, state: s, history: [...save.history, tx], undo } }
}

/** Restores the complete state from before the most recent transaction, and drops its history entry. */
export function undo(save: Save): Save {
  const last = save.undo.at(-1) ?? fail('Nothing to undo')
  return { ...save, state: last.state, history: save.history.slice(0, last.historyLen), undo: save.undo.slice(0, -1) }
}

/** Dry run: exactly what commit() would do, without keeping it. */
export function preview(save: Save, cmd: Cmd): { tx: Tx; error?: undefined } | { tx?: undefined; error: string } {
  try {
    return { tx: commit(save, cmd).tx }
  } catch (e) {
    return { error: errorText(e) }
  }
}

export function validate(s: GameState) {
  const ok = (x: number) => Number.isFinite(x) && x >= 0 && x <= MAX
  need(ok(s.capital) && ok(s.debt), 'Capital or Debt out of range')
  need(!(s.capital > 0 && s.debt > 0), 'Capital must repay Debt first')
  for (const a of s.assets) need(ok(a.value), `${a.ticker}: Market Value out of range`)
  for (const p of s.positions) {
    need(Number.isInteger(p.lots) && p.lots > 0 && ok(p.margin) && p.margin > 0, 'Invalid position')
    const v = positionValue(p, valueOf(s, p.assetId))
    need(v > 0 && v <= MAX && Math.abs(pnl(p, valueOf(s, p.assetId))) <= MAX, 'Position value out of range')
  }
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
    return fail(`Invalid save data at ${i?.path.join('.') || 'root'}: ${i?.message}`)
  }
  validate(r.data.state)
  return r.data
}

// ---------- Internal building blocks ----------
function findAsset(s: GameState, id: string) {
  return s.assets.find((a) => a.id === id) ?? fail('Unknown asset')
}
function findPosition(s: GameState, id: string) {
  return s.positions.find((p) => p.id === id) ?? fail('Position not found')
}

function settle(s: GameState) {
  const pay = Math.min(s.capital, s.debt)
  s.capital = r2(s.capital - pay)
  s.debt = r2(s.debt - pay)
}

/** Adds (or, if negative, removes) Capital; shortfalls become Debt and income repays Debt first. */
function credit(s: GameState, x: number) {
  x = r2(x)
  if (x >= 0) s.capital = r2(s.capital + x)
  else s.debt = r2(s.debt - x)
  settle(s)
}

/** Pays a Feature cost; anything beyond liquid Capital becomes Debt. */
function charge(c: Ctx, cost: number) {
  const fromCapital = Math.min(c.s.capital, cost)
  credit(c.s, -cost)
  c.lines.push(`Cost ${fmt(cost)} C${cost > fromCapital ? ` (${fmt(cost - fromCapital)} C as Debt)` : ''}`)
}

function setValue(c: Ctx, assetId: string, next: number) {
  const a = findAsset(c.s, assetId)
  a.value = r2(Math.max(0, next))
  a.history = [...a.history, a.value].slice(-HISTORY_POINTS)
  c.assetIds.add(a.id)
}

function liquidate(c: Ctx) {
  for (const p of [...c.s.positions]) {
    const a = findAsset(c.s, p.assetId)
    const v = positionValue(p, a.value)
    if (v > 0) continue
    c.s.positions = c.s.positions.filter((x) => x.id !== p.id)
    credit(c.s, v)
    c.tags.add('liquidation')
    c.assetIds.add(a.id)
    c.lines.push(`LIQUIDATED ${p.dir} ${p.lots} lots ${a.ticker} @ ${fmt(a.value)}: margin ${fmt(p.margin)} C lost${v < 0 ? `, ${fmt(-v)} C excess loss → Debt` : ''}`)
  }
}

function open(c: Ctx, assetId: string, dir: Dir, lots: number, margin: number) {
  const a = findAsset(c.s, assetId)
  need(!a.archived, `${a.name} is archived`)
  need(!a.isGambler, 'The Gambler cannot open positions on herself')
  need(Number.isInteger(lots) && lots > 0 && lots <= MAX, 'Lots must be a positive whole number')
  margin = amount(margin, 'Margin')
  need(margin > 0, 'Margin must be greater than 0')
  need(margin <= c.s.capital, `Margin exceeds liquid Capital (${fmt(c.s.capital)} C)`)
  c.s.capital = r2(c.s.capital - margin)
  c.s.positions.push({ id: uid(), assetId, dir, entry: a.value, lots, margin, openedAt: c.now })
  c.assetIds.add(a.id)
  c.lines.push(`${dir} ${lots} lots ${a.ticker} @ ${fmt(a.value)} · margin ${fmt(margin)} C · ×${fmt(leverage(lots, margin))}`)
}

/** Closes k lots; returns the realized Capital (before Debt repayment). */
function closeLots(c: Ctx, p: Position, k: number) {
  need(Number.isInteger(k) && k > 0 && k <= p.lots, `Lots to close must be a whole number from 1 to ${p.lots}`)
  const a = findAsset(c.s, p.assetId)
  const released = k === p.lots ? p.margin : r2((p.margin * k) / p.lots) // last lots release all remaining margin: no rounding drift
  const pl = pnl({ ...p, lots: k }, a.value)
  const realized = r2(released + pl)
  p.lots -= k
  p.margin = r2(p.margin - released)
  if (p.lots === 0) c.s.positions = c.s.positions.filter((x) => x.id !== p.id)
  credit(c.s, realized)
  c.assetIds.add(a.id)
  c.lines.push(`Closed ${k} lots ${p.dir} ${a.ticker} @ ${fmt(a.value)}: margin ${fmt(released)} ${signed(pl)} P/L = ${fmt(realized)} C`)
  return realized
}

function addLoss(c: Ctx, l: Omit<Loss, 'id' | 'txSeq' | 'at' | 'applied'>) {
  const applied = Math.min(l.value, c.s.debt)
  c.s.debt = r2(c.s.debt - applied)
  c.s.losses.push({ ...l, applied, id: uid(), txSeq: c.seq, at: c.now })
  return applied
}

// ---------- Commands ----------
export const market = (assetId: string, change: { delta: number } | { set: number }, label: string, note = ''): Cmd => ({
  kind: 'market',
  run(c) {
    const a = findAsset(c.s, assetId)
    const prev = a.value
    setValue(c, assetId, 'set' in change ? amount(change.set, 'Market Value') : prev + amount(change.delta, 'Adjustment', -MAX))
    c.title = `${a.ticker} ${signed(r2(a.value - prev))} · ${label}`
    c.lines.push(`${a.name}: ${fmt(prev)} → ${fmt(a.value)}${note ? ` — ${note}` : ''}`)
  },
})

export const openPosition = (o: { assetId: string; dir: Dir; lots: number; margin: number }): Cmd => ({
  kind: 'open',
  run(c) {
    open(c, o.assetId, o.dir, o.lots, o.margin)
    c.title = `Open ${o.dir} ${o.lots} × ${findAsset(c.s, o.assetId).ticker}`
  },
})

export const closePosition = (positionId: string, lots: number): Cmd => ({
  kind: 'close',
  run(c) {
    const p = findPosition(c.s, positionId)
    c.title = `Close ${lots}/${p.lots} ${p.dir} ${findAsset(c.s, p.assetId).ticker}`
    closeLots(c, p, lots)
  },
})

export const closeAsset = (assetId: string): Cmd => ({
  kind: 'close',
  run(c) {
    const ps = c.s.positions.filter((p) => p.assetId === assetId)
    need(ps.length, 'No open positions on this asset')
    c.title = `Close all ${findAsset(c.s, assetId).ticker} (${ps.length})`
    for (const p of ps) closeLots(c, p, p.lots)
  },
})

export const closeAll = (): Cmd => ({
  kind: 'close',
  run(c) {
    need(c.s.positions.length, 'No open positions')
    c.title = `Liquidate portfolio (${c.s.positions.length})`
    for (const p of [...c.s.positions]) closeLots(c, p, p.lots)
  },
})

export const endScene = (): Cmd => ({
  kind: 'scene',
  run(c) {
    const nw = money(c.s).netWorth
    c.title = `End Scene ${c.s.scene}`
    if (nw >= 0) c.lines.push(`Net Worth ${fmt(nw)} C: no forced liquidation`)
    else {
      c.lines.push(`Insolvent (Net Worth ${fmt(nw)} C): all positions liquidated`)
      for (const p of [...c.s.positions]) closeLots(c, p, p.lots)
      if (c.s.debt > 0) {
        c.s.bankrupt = true
        c.tags.add('bankruptcy')
        c.lines.push(`BANKRUPT: ${fmt(c.s.debt)} C of Debt must be covered with Collateral`)
      }
    }
    c.s.scene += 1
  },
})

export const newSession = (): Cmd => ({
  kind: 'session',
  run(c) {
    c.title = `Start Session ${c.s.session + 1}`
    c.s.session += 1
  },
})

export const sacrifice = (o: { name: string; value: number; description: string; permanent: boolean }): Cmd => ({
  kind: 'collateral',
  run(c) {
    need(o.name.trim(), 'Name the sacrificed quality')
    const value = amount(o.value, 'Collateral value')
    const source = c.s.bankrupt ? `Bankruptcy (Scene ${c.s.scene - 1})` : 'Collateral'
    const applied = addLoss(c, { name: o.name.trim(), value, description: o.description, permanent: o.permanent, source })
    c.title = `Collateral: ${o.name.trim()}`
    c.lines.push(`${o.permanent ? 'Permanent' : 'Temporary'} loss valued ${fmt(value)} C → Debt −${fmt(applied)} C`)
    if (value > applied) c.lines.push(`Excess ${fmt(value - applied)} C is not converted to Capital`)
  },
})

/** Generic Feature expense (Market Manipulation, and any GM-priced effect). */
export const featureSpend = (o: { feature: FeatureId; title: string; lines: string[]; cost: number; assetId?: string }): Cmd => ({
  kind: 'feature',
  feature: o.feature,
  run(c) {
    if (o.assetId) c.assetIds.add(findAsset(c.s, o.assetId).id)
    c.title = o.title
    c.lines.push(...o.lines)
    charge(c, amount(o.cost, 'Cost'))
  },
})

export const buyTheDip = (o: { assetId: string; lots: number; margin: number; lines: string[]; cost: number }): Cmd => ({
  kind: 'feature',
  feature: 'dip',
  run(c) {
    const cost = amount(o.cost, 'Cost')
    need(o.lots > 0 || cost > 0, 'Choose a Long position or an effect')
    c.title = `Buy the Dip · ${findAsset(c.s, o.assetId).name}`
    if (o.lots > 0) {
      c.tags.add('open')
      open(c, o.assetId, 'LONG', o.lots, o.margin)
    }
    c.lines.push(...o.lines)
    if (cost > 0) charge(c, cost)
  },
})

export const dividendYield = (o: { positionId: string; lots: number; target: string; lines: string[]; cost: number }): Cmd => ({
  kind: 'feature',
  feature: 'dividend',
  run(c) {
    const p = findPosition(c.s, o.positionId)
    need(pnl(p, valueOf(c.s, p.assetId)) > 0, 'Dividend Yield needs a profitable position')
    const cost = amount(o.cost, 'Cost')
    c.title = `Dividend Yield → ${o.target || 'ally'}`
    c.tags.add('close')
    const before = c.s.capital
    closeLots(c, p, o.lots)
    const available = r2(c.s.capital - before)
    need(cost <= available, `Effects cost ${fmt(cost)} C but only ${fmt(available)} C remains after Debt repayment (no Debt financing)`)
    c.lines.push(...o.lines)
    charge(c, cost)
  },
})

export const marginCall = (o: { assetId: string; cost: number; quality: string; roll: number | null }): Cmd => ({
  kind: 'feature',
  feature: 'marginCall',
  run(c) {
    const a = findAsset(c.s, o.assetId)
    const cost = amount(o.cost, 'Capital spent')
    const dc = marginCallDC(cost)
    c.title = `Margin Call · ${a.name}`
    c.assetIds.add(a.id)
    c.lines.push(`Target: ${o.quality || 'resource/quality'} · DC ${fmt(dc)}`)
    charge(c, cost)
    if (o.roll === null) return
    const diff = r2(amount(o.roll, 'Saving Throw', -MAX) - dc)
    c.lines.push(`Save ${fmt(o.roll)} vs DC ${fmt(dc)}: ${diff >= 0 ? 'SUCCESS' : 'FAILURE'} (${signed(diff)})`)
    if (diff > 0 && c.cfg.marginCallMarketRule) {
      const prev = a.value
      setValue(c, a.id, prev + diff)
      c.tags.add('market')
      c.lines.push(`Optional rule: ${a.ticker} ${fmt(prev)} → ${fmt(a.value)}`)
    }
  },
})

export const startPump = (o: { target: string; kind: PumpKind; detail: string; amount: number; cost: number; startRound: number }): Cmd => ({
  kind: 'effect',
  feature: 'pump',
  run(c) {
    need(o.target.trim(), 'Choose a target')
    need(Number.isInteger(o.startRound), 'Starting round must be a whole number')
    const cost = amount(o.cost, 'Cost')
    c.title = `Pump & Dump · ${o.target.trim()}`
    c.lines.push(`Pump: ${pumpLabel(o.kind, o.detail, o.amount)} (round ${o.startRound}), Dump next round`)
    charge(c, cost)
    c.s.effects.push({ id: uid(), target: o.target.trim(), kind: o.kind, detail: o.detail, amount: amount(o.amount, 'Amount'), cost, startRound: o.startRound, phase: 'PUMP' })
  },
})

export function pumpLabel(kind: PumpKind, detail: string, amt: number) {
  return {
    stages: `+6 Combat Stages ${detail || ''}`.trim(),
    dice: 'Double Damage Dice',
    advantage: 'Advantage on all rolls',
    hp: `Restore ${fmt(amt)} HP`,
  }[kind]
}

export const advanceEffect = (id: string, end = false): Cmd => ({
  kind: 'effect',
  feature: 'pump',
  run(c) {
    const e = c.s.effects.find((x) => x.id === id) ?? fail('Effect not found')
    need(e.phase !== 'DONE', 'Effect already completed')
    const prev = e.phase
    e.phase = end || e.phase === 'DUMP' ? 'DONE' : 'DUMP'
    c.title = `${e.target}: ${prev} → ${e.phase}`
    if (e.phase === 'DUMP') c.lines.push(`Dump: ${dumpLabel(e.kind, e.detail, e.amount)}`)
  },
})

export function dumpLabel(kind: PumpKind, detail: string, amt: number) {
  return { stages: `−6 Combat Stages ${detail}`.trim(), dice: 'Halve Damage Dice', advantage: 'Disadvantage on all rolls', hp: `Lose ${fmt(amt)} HP` }[kind]
}

export const createNft = (o: { power: string; creatorId: string; description: string; owner: string; image?: string; seed?: number; cost: number }): Cmd => ({
  kind: 'nft',
  feature: 'nft',
  run(c) {
    need(o.power.trim(), 'Name the recorded Power')
    const a = findAsset(c.s, o.creatorId)
    const cost = amount(o.cost, 'Recording cost')
    const number = ++c.s.nftSeq
    c.title = `Mint NFT #${number} · ${o.power.trim()}`
    c.lines.push(`Creator ${a.name} (MV ${fmt(a.value)}) · owner ${o.owner.trim() || GAMBLER}`)
    charge(c, cost)
    c.s.nfts.push({
      id: uid(),
      number,
      power: o.power.trim(),
      creator: a.name,
      creatorId: a.id,
      description: o.description,
      cost,
      owner: o.owner.trim() || GAMBLER,
      createdAt: c.now,
      status: 'AVAILABLE',
      ...(o.image && { image: o.image }),
      ...(o.seed !== undefined && { seed: o.seed }),
    })
  },
})

function findNft(c: Ctx, id: string) {
  return c.s.nfts.find((n) => n.id === id) ?? fail('NFT not found')
}

export const transferNft = (id: string, owner: string): Cmd => ({
  kind: 'nft',
  feature: 'nft',
  run(c) {
    const n = findNft(c, id)
    need(n.status === 'AVAILABLE' || n.status === 'TRANSFERRED', `NFT #${n.number} is ${n.status.toLowerCase()}`)
    need(owner.trim(), 'Name the new owner')
    c.title = `Transfer NFT #${n.number} → ${owner.trim()}`
    c.lines.push(`${n.power}: ${n.owner} → ${owner.trim()}`)
    n.owner = owner.trim()
    n.status = 'TRANSFERRED'
  },
})

export const sellNft = (id: string, price: number): Cmd => ({
  kind: 'nft',
  feature: 'nft',
  run(c) {
    const n = findNft(c, id)
    need(n.status === 'AVAILABLE', `Only an NFT held by ${GAMBLER} can be sold`)
    n.price = amount(price, 'Sale price')
    n.status = 'SOLD'
    c.title = `Sell NFT #${n.number} · ${fmt(n.price)} C`
    c.lines.push(`${n.power} sold for ${fmt(n.price)} C`)
    credit(c.s, n.price)
  },
})

export const consumeNft = (id: string): Cmd => ({
  kind: 'nft',
  feature: 'nft',
  run(c) {
    const n = findNft(c, id)
    need(n.status === 'AVAILABLE' || n.status === 'TRANSFERRED', `NFT #${n.number} is already ${n.status.toLowerCase()}`)
    n.status = 'CONSUMED'
    c.title = `Consume NFT #${n.number} · ${n.power}`
    c.lines.push(`${n.owner} reproduces ${n.power} once`)
  },
})

export const openBet = (o: { description: string; success: string; failure: string; wager: number; qualities: string; reward: string; multiplier: number | null }): Cmd => ({
  kind: 'bet',
  feature: 'allIn',
  run(c) {
    need(o.description.trim(), 'Describe the bet')
    const wager = amount(o.wager, 'Wager')
    need(wager > 0 || o.qualities.trim(), 'Wager Capital or personal qualities')
    need(wager <= c.s.capital, `Wager exceeds liquid Capital (${fmt(c.s.capital)} C)`)
    if (o.multiplier !== null) need(Number.isFinite(o.multiplier) && o.multiplier > 0, 'Multiplier must be positive')
    c.s.capital = r2(c.s.capital - wager)
    c.s.bets.push({
      id: uid(),
      description: o.description.trim(),
      success: o.success,
      failure: o.failure,
      wager,
      qualities: o.qualities.trim(),
      reward: o.reward,
      status: 'PENDING',
      createdAt: c.now,
      ...(o.multiplier !== null && { multiplier: o.multiplier }),
    })
    c.title = `All In · ${o.description.trim()}`
    c.lines.push(`Wager ${fmt(wager)} C${o.qualities.trim() ? ` + ${o.qualities.trim()}` : ''}${o.multiplier !== null ? ` at ×${fmt(o.multiplier)}` : ''}`)
  },
})

/** payout: total Capital returned on a win; defaults to wager × multiplier. */
export const resolveBet = (id: string, won: boolean, payout?: number): Cmd => ({
  kind: 'bet',
  feature: 'allIn',
  run(c) {
    const b = c.s.bets.find((x) => x.id === id) ?? fail('Bet not found')
    need(b.status === 'PENDING', 'This bet is already resolved')
    c.title = `${won ? 'WON' : 'LOST'} · ${b.description}`
    if (won) {
      const total = amount(payout ?? (b.multiplier ? b.wager * b.multiplier : 0), 'Payout')
      b.status = 'WON'
      b.payout = total
      c.lines.push(`Payout ${fmt(total)} C (net ${signed(r2(total - b.wager))} C)${b.reward ? ` · ${b.reward}` : ''}`)
      credit(c.s, total)
    } else {
      b.status = 'LOST'
      c.lines.push(`Wager ${fmt(b.wager)} C lost`)
      if (b.qualities) {
        addLoss(c, { name: b.qualities, value: 0, description: b.failure, permanent: true, source: `All In: ${b.description}` })
        c.lines.push(`Lost: ${b.qualities}`)
      }
    }
  },
})

export const addAsset = (o: { name: string; ticker: string; icon?: string; initial: number; isGambler: boolean }): Cmd => ({
  kind: 'asset',
  run(c) {
    const name = o.name.trim()
    const ticker = o.ticker.trim().toUpperCase()
    need(name && ticker, 'Name and ticker are required')
    need(!c.s.assets.some((a) => a.ticker === ticker), `Ticker ${ticker} already exists`)
    const v = amount(o.initial, 'Initial Market Value')
    const id = uid()
    c.s.assets.push({ id, name, ticker, value: v, initial: v, history: [v], archived: false, ...(o.icon && { icon: o.icon }), ...(o.isGambler && { isGambler: true }) })
    c.assetIds.add(id)
    c.title = `List ${ticker} · ${name} @ ${fmt(v)}`
  },
})

export const editAsset = (id: string, o: { name: string; ticker: string; icon?: string; isGambler: boolean }): Cmd => ({
  kind: 'asset',
  run(c) {
    const a = findAsset(c.s, id)
    const ticker = o.ticker.trim().toUpperCase()
    need(o.name.trim() && ticker, 'Name and ticker are required')
    need(!c.s.assets.some((x) => x.id !== id && x.ticker === ticker), `Ticker ${ticker} already exists`)
    need(!o.isGambler || !c.s.positions.some((p) => p.assetId === id), 'Close positions before marking this asset as The Gambler')
    c.title = `Edit ${a.ticker}`
    a.name = o.name.trim()
    a.ticker = ticker
    if (o.icon) a.icon = o.icon
    else delete a.icon
    if (o.isGambler) a.isGambler = true
    else delete a.isGambler
    c.assetIds.add(id)
  },
})

export const archiveAsset = (id: string, archived: boolean): Cmd => ({
  kind: 'asset',
  run(c) {
    const a = findAsset(c.s, id)
    a.archived = archived
    c.assetIds.add(id)
    c.title = `${archived ? 'Archive' : 'Restore'} ${a.ticker}`
  },
})

export const deleteAsset = (id: string): Cmd => ({
  kind: 'asset',
  run(c) {
    const a = findAsset(c.s, id)
    need(!c.s.positions.some((p) => p.assetId === id), `${a.ticker} has open positions: close them first`)
    c.s.assets = c.s.assets.filter((x) => x.id !== id)
    c.title = `Delete ${a.ticker} · ${a.name}`
  },
})
