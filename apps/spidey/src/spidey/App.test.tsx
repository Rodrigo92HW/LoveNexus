import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import App from './App'
import * as E from './engine'
import { emptyAllocation, newSave, type Save } from './schema'
import { type Tab, useStore } from './store'

const TABS: Tab[] = ['overview', 'stones', 'neighbor', 'weblab', 'suit', 'settings']

function busySave(): Save {
  const s = newSave()
  s.profile.level = 20 // 17 Stat, 31 Power Stones
  s.profile.acrobatics = 4
  s.profile.movement = 8
  const a = emptyAllocation()
  Object.assign(a.stat, { hp: 2, atk: 2, spd: 2 })
  Object.assign(a.power, { web: 5, punch: 3, versatile: 5, physiology: 6, spiderSense: 7 })
  const cmds = [
    E.redistribute(a, 'allocate'),
    E.restoreHp(),
    E.takeDamage(120, { reduce: true, reaction: false }),
    E.setCs('atk', 1),
    E.savePreset('Web Controller', a),
    E.saveWebConfig({ name: 'Elastic Rescue Line', maneuver: 'rescue', formulations: ['elastic', 'reinforced'], gmApproved: true }),
    E.recordWeb({ maneuver: 'bind', formulations: ['reinforced'], gmApproved: false }),
  ]
  return cmds.reduce((x, c) => E.exec(x, c), s)
}

it.each(TABS)('renders %s with a busy save, suit on and off, with a pending preview', (tab) => {
  for (const off of [false, true]) {
    const save = off ? E.exec(busySave(), E.setSuit(false)) : busySave()
    const pending = structuredClone(save.state.alloc)
    pending.power.web -= 2
    pending.power.hud += 2
    useStore.setState({ save, tab, pending })
    expect(renderToString(<App />)).toContain('Spider')
  }
})

it.each(TABS)('renders %s on a fresh character', (tab) => {
  useStore.setState({ save: newSave(), tab, pending: null })
  expect(renderToString(<App />)).toContain('Spider-Man')
})
