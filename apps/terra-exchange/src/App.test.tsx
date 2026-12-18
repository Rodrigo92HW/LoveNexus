import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import App from './App'
import { defaultConfig, newGame } from './engine/defaults'
import * as E from './engine/engine'
import type { Save } from './engine/schema'
import { type Tab, useStore } from './store'

function busySave(): Save {
  const cmds: E.Cmd[] = [
    E.openPosition({ assetId: 'jess', dir: 'LONG', lots: 10, margin: 50 }),
    E.openPosition({ assetId: 'web', dir: 'SHORT', lots: 2, margin: 100 }),
    E.market('jess', { delta: 15 }, 'Critical Hit', 'crit on Rex'),
    E.createNft({ power: 'Thunderbolt', creatorId: 'jess', description: 'd', owner: '', cost: 10 }),
    E.openBet({ description: 'Duel', success: 'win', failure: 'lose', wager: 20, qualities: 'Memory', reward: '', multiplier: 4 }),
    E.startPump({ target: 'Jessica', kind: 'hp', detail: '', amount: 30, cost: 30, startRound: 2 }),
    E.featureSpend({ feature: 'manipulation', title: 'MM', lines: [], cost: 500 }),
    E.endScene(),
    E.sacrifice({ name: 'Proficiency', value: 50, description: '', permanent: true }),
  ]
  return cmds.reduce((s, c) => E.commit(s, c).save, newGame(defaultConfig()))
}

it.each(['market', 'trade', 'portfolio', 'features', 'history', 'settings'] satisfies Tab[])('renders %s with a busy save', (tab) => {
  useStore.setState({ save: busySave(), tab })
  const html = renderToString(<App />)
  expect(html).toContain('TERRA')
})

it('renders every screen on an empty game', () => {
  for (const tab of ['market', 'trade', 'portfolio', 'features', 'history', 'settings'] satisfies Tab[]) {
    useStore.setState({ save: newGame(defaultConfig()), tab })
    expect(renderToString(<App />)).toContain('Net Worth')
  }
})
