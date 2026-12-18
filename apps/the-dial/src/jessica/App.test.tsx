import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import App from './App'
import * as E from './engine'
import { newSave, type Save } from './schema'
import { type Tab, useStore } from './store'

const TABS: Tab[] = ['dial', 'features', 'workshop', 'settings']

function busySave(): Save {
  const gadget = { id: 'g', name: 'Gravity Manipulator', description: 'd', effect: 'e', complex: true, unconventional: true, extraEffects: 1, statMod: true, speed: 'rapid' as const, time: '', notes: 'n' }
  const cmds = [E.setBaseMax(200), E.rotate('hp'), E.rotate('hp'), E.rotate('atk'), E.rotate('atk'), E.rotate('atk'), E.useLastStanding(), E.grapple('Rex'), E.saveInvention(gadget), E.buildDevice(gadget, 'd', true), E.damage(30), E.rotate('spatk'), E.rotate('spatk')]
  return cmds.reduce((s, c) => E.exec(s, c), newSave())
}

it.each(TABS)('renders %s with a busy save in every control state', (tab) => {
  for (const c of [null, 'jessica', 'intervening', 'shared', 'monster'] as const) {
    const save = busySave()
    useStore.setState({ save: E.exec(save, E.setControl(c)), tab })
    expect(renderToString(<App />)).toContain('THE DIAL')
  }
})

it.each(TABS)('renders %s on a fresh character', (tab) => {
  useStore.setState({ save: newSave(), tab })
  expect(renderToString(<App />)).toContain('Jessica Oppenheimer')
})
