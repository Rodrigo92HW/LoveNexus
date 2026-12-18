import { describe, expect, it } from 'vitest'
import { defaultConfig, newGame } from './defaults'
import * as E from './engine'
import type { Save } from './schema'

const J = 'jess'
function game(capital: number, debt = 0): Save {
  const s = newGame(defaultConfig())
  return { ...s, state: { ...s.state, capital, debt } }
}
const run = (s: Save, ...cmds: E.Cmd[]) => cmds.reduce((acc, c) => E.commit(acc, c).save, s)
const m = (s: Save) => E.money(s.state)
const setMV = (v: number) => E.market(J, { set: v }, 'set')
const long = (lots: number, margin: number) => E.openPosition({ assetId: J, dir: 'LONG', lots, margin })

describe('mandatory cases', () => {
  it('A: profitable long', () => {
    const s = run(game(100), long(10, 100), setMV(120))
    expect(m(s)).toEqual({ capital: 0, positions: 300, debt: 0, netWorth: 300 })
  })

  it('B: debt and partial liquidation', () => {
    let s = run(game(100), long(10, 100), setMV(120))
    s = run(s, E.featureSpend({ feature: 'manipulation', title: 'x', lines: [], cost: 80 }), setMV(115))
    expect(s.state.debt).toBe(80)
    s = run(s, E.closePosition(s.state.positions[0]!.id, 5))
    expect(m(s)).toEqual({ capital: 45, positions: 125, debt: 0, netWorth: 170 })
    s = run(s, E.closePosition(s.state.positions[0]!.id, 5))
    expect(m(s)).toEqual({ capital: 170, positions: 0, debt: 0, netWorth: 170 })
  })

  it('C: automatic liquidation turns excess loss into debt', () => {
    let s = run(game(100), long(10, 100))
    s = { ...s, state: { ...s.state, debt: 80 } }
    const { save, tx } = E.commit(s, setMV(85))
    expect(m(save)).toEqual({ capital: 0, positions: 0, debt: 130, netWorth: -130 })
    expect(save.state.positions).toHaveLength(0)
    expect(tx.tags).toContain('liquidation')
    // stays closed when the asset recovers
    expect(run(save, setMV(200)).state.positions).toHaveLength(0)
  })

  it('D: profitable short', () => {
    const s = run(game(100), E.openPosition({ assetId: J, dir: 'SHORT', lots: 10, margin: 100 }), setMV(70))
    const p = s.state.positions[0]!
    expect(E.metrics(p, 70)).toMatchObject({ pl: 300, value: 400 })
  })

  it('E: market value floors at 0 and positions use the floored value', () => {
    let s = run(game(100), setMV(10), long(1, 5))
    s = run(s, E.market(J, { delta: -50 }, 'crash'))
    expect(s.state.assets[0]!.value).toBe(0)
    // value at 0 = 5 + 1×(0−10) = −5 → liquidated; the 5 C excess is repaid from the 95 C left (−40 would have cost 35)
    expect(m(s)).toMatchObject({ capital: 90, debt: 0, positions: 0 })
  })

  it('F: bankruptcy at end of scene', () => {
    let s = run(game(100), long(1, 100))
    s = { ...s, state: { ...s.state, debt: 150 } }
    s = run(s, E.endScene())
    expect(s.state.positions).toHaveLength(0)
    expect(m(s)).toMatchObject({ capital: 0, debt: 50 })
    expect(s.state.bankrupt).toBe(true)
    expect(s.state.assets).toHaveLength(4)
    s = run(s, E.sacrifice({ name: 'Proficiency: Athletics', value: 80, description: '', permanent: true }))
    expect(m(s)).toMatchObject({ capital: 0, debt: 0 }) // excess 30 C is not paid out
    expect(s.state.bankrupt).toBe(false)
  })

  it('F2: end scene with non-negative net worth keeps positions', () => {
    const s = run(game(100), long(1, 50), E.endScene())
    expect(s.state.positions).toHaveLength(1)
    expect(s.state.scene).toBe(2)
  })

  it('G: atomic undo restores everything', () => {
    const before = run(game(100), long(10, 50), E.openPosition({ assetId: J, dir: 'LONG', lots: 1, margin: 50 }))
    const after = run(before, setMV(90))
    expect(after.state.positions).toHaveLength(1)
    const undone = E.undo(after)
    expect(undone.state).toEqual(before.state)
    expect(undone.history).toEqual(before.history)
  })

  it('G2: a failing operation changes nothing', () => {
    const s = game(10)
    expect(() => E.commit(s, long(1, 50))).toThrow(E.RuleError)
    expect(s.state.capital).toBe(10)
  })

  it('H: buy the dip does not move the market', () => {
    let s = run(game(100), E.openPosition({ assetId: J, dir: 'SHORT', lots: 2, margin: 20 }), setMV(80))
    const positions = s.state.positions
    s = run(s, E.buyTheDip({ assetId: J, lots: 0, margin: 0, lines: ['Restore 1 Threshold'], cost: 100 }))
    expect(s.state.assets[0]!.value).toBe(80)
    expect(s.state.positions).toEqual(positions)
    expect(m(s)).toMatchObject({ capital: 0, debt: 20 })
  })

  it('I: closing lot by lot releases the exact margin', () => {
    for (const [lots, margin] of [[3, 100], [7, 10], [9, 0.05]] as const) {
      let s = run(game(margin), long(lots, margin))
      let released = 0
      while (s.state.positions.length) {
        const cap = s.state.capital
        s = run(s, E.closePosition(s.state.positions[0]!.id, 1))
        released += s.state.capital - cap
      }
      expect(s.state.capital).toBe(margin)
      expect(E.r2(released)).toBe(margin)
    }
  })

  it('J: an NFT can only be consumed once', () => {
    let s = run(game(100), E.createNft({ power: 'Thunderbolt', creatorId: J, description: '', owner: '', cost: E.nftBaseCost(100) }))
    expect(s.state.capital).toBe(50)
    const id = s.state.nfts[0]!.id
    s = run(s, E.consumeNft(id))
    expect(() => run(s, E.consumeNft(id))).toThrow(/already consumed/)
    expect(s.state.nfts[0]!.status).toBe('CONSUMED')
    expect(s.history.some((t) => t.title.includes('Mint NFT #1'))).toBe(true)
  })

  it('K: all in pays the total multiplier and repays debt first', () => {
    const bet = { description: 'Rival falls', success: '', failure: '', wager: 100, qualities: '', reward: '', multiplier: 5 }
    let s = run(game(300), E.openBet(bet))
    expect(s.state.capital).toBe(200)
    s = run(s, E.resolveBet(s.state.bets[0]!.id, true))
    expect(s.state.capital).toBe(700)
    // with debt outstanding
    let d = run(game(100), E.openBet(bet), E.featureSpend({ feature: 'pump', title: 'x', lines: [], cost: 150 }))
    d = run(d, E.resolveBet(d.state.bets[0]!.id, true))
    expect(m(d)).toMatchObject({ capital: 350, debt: 0 })
    expect(() => run(d, E.resolveBet(d.state.bets[0]!.id, true))).toThrow(/already resolved/)
  })
})

describe('rules', () => {
  it('feature cost beyond capital becomes debt', () => {
    const s = run(game(30), E.featureSpend({ feature: 'manipulation', title: 'x', lines: [], cost: 100 }))
    expect(m(s)).toMatchObject({ capital: 0, debt: 70 })
  })

  it('margin cannot exceed liquid capital; lots must be whole', () => {
    expect(() => run(game(10), long(1, 11))).toThrow(/exceeds/)
    expect(() => run(game(10), long(1.5, 1))).toThrow(/whole/)
    expect(() => run(game(10), long(1, 0))).toThrow(/greater than 0/)
  })

  it('no leverage cap', () => {
    const s = run(game(1), long(1_000_000, 0.01))
    expect(E.metrics(s.state.positions[0]!, 100).leverage).toBe(1e10)
  })

  it('liquidation price', () => {
    expect(E.liquidationPrice('LONG', 100, 100, 10)).toBe(90)
    expect(E.liquidationPrice('SHORT', 100, 100, 10)).toBe(110)
    expect(E.liquidationPrice('LONG', 10, 100, 1)).toBeLessThan(0)
  })

  it('dividend yield cannot be financed by debt', () => {
    let s = run(game(100), long(10, 100), setMV(110)) // +100 P/L
    s = { ...s, state: { ...s.state, debt: 150 } }
    const id = s.state.positions[0]!.id
    // closing 5 lots realizes 100 → all to debt, nothing left for effects
    expect(() => run(s, E.dividendYield({ positionId: id, lots: 5, target: 'ally', lines: [], cost: 1 }))).toThrow(/no Debt financing/)
    s = { ...s, state: { ...s.state, debt: 0 } }
    const ok = run(s, E.dividendYield({ positionId: id, lots: 5, target: 'ally', lines: [], cost: 100 }))
    expect(m(ok).capital).toBe(0)
  })

  it('margin call optional market rule is off by default', () => {
    const cmd = E.marginCall({ assetId: J, cost: 50, quality: 'Speed', roll: 20 })
    expect(run(game(100), cmd).state.assets[0]!.value).toBe(100)
    const on = game(100)
    on.config.marginCallMarketRule = true
    expect(run(on, cmd).state.assets[0]!.value).toBe(105) // DC 15, save 20 → +5
  })

  it('cannot trade on the Gambler or delete an asset with positions', () => {
    const s = run(game(100), E.addAsset({ name: 'Me', ticker: 'me', initial: 100, isGambler: true }))
    expect(() => run(s, E.openPosition({ assetId: s.state.assets[4]!.id, dir: 'LONG', lots: 1, margin: 1 }))).toThrow(/herself/)
    expect(() => run(s, long(1, 1), E.deleteAsset(J))).toThrow(/open positions/)
  })

  it('lost bet records wagered qualities as a loss', () => {
    let s = run(game(0), E.openBet({ description: 'x', success: '', failure: 'gone', wager: 0, qualities: 'Her name', reward: '', multiplier: null }))
    s = run(s, E.resolveBet(s.state.bets[0]!.id, false))
    expect(s.state.losses[0]).toMatchObject({ name: 'Her name', permanent: true })
  })

  it('quick trade size', () => {
    expect(E.quickSize(300, 25, 10)).toEqual({ margin: 75, lots: 7 }) // 750 C exposure → 7 whole lots
    expect(E.quickSize(5, 25, 10).lots).toBe(0) // too poor for one lot: the button is disabled
  })

  it('saves from before quick trade still load', () => {
    const old = game(100)
    const { quickTrade: _, ...config } = old.config
    expect(E.parseSave(JSON.stringify({ ...old, config })).config.quickTrade).toEqual({ marginPct: 25, leverage: 10 })
  })

  it('save round-trips through JSON validation', () => {
    const s = run(game(100), long(2, 10), setMV(103))
    expect(E.parseSave(JSON.stringify(s))).toEqual(s)
    expect(() => E.parseSave('{"app":"terra-exchange"}')).toThrow(/Invalid save/)
  })
})
