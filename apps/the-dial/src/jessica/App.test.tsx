import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import App from './App'
import * as E from './engine'
import { newSave, type Save, zeroDial } from './schema'
import { type Tab, useStore } from './store'

const TABS: Tab[] = ['dial', 'features', 'workshop', 'settings']

function busySave(): Save {
  const gadget = { id: 'g', name: 'Gravity Manipulator', description: 'd', effect: 'e', complex: true, unconventional: true, extraEffects: 1, statMod: true, speed: 'rapid' as const, time: '', notes: 'n' }
  const cmds = [E.setBaseMax(200), E.rotate('hp'), E.rotate('hp'), E.rotate('atk'), E.rotate('atk'), E.rotate('atk'), E.useLastStanding(), E.grapple('Rex'), E.saveInvention(gadget), E.buildDevice(gadget, 'd', true), E.damage(30), E.rotate('spatk'), E.rotate('spatk')]
  return cmds.reduce((s, c) => E.exec(s, c), newSave())
}

it.each(TABS)('renders %s with a busy save in every control state', (tab) => {
  const cases = [
    [[10, 10, 10, 10, 10, 10], 'jessica'], // gap 0
    [[10, 10, 10, 3, 3, 4], 'intervening'], // +20
    [[10, 10, 10, 0, 0, 0], 'shared'], // +30
    [[20, 10, 10, 0, 0, 0], 'monster'], // +40
  ] as const
  for (const [[hp, atk, def, spatk, spdef, spd], c] of cases) {
    const save = busySave()
    save.state.dial = zeroDial() // control from the base statistics alone
    save.profile.base = { hp, atk, def, spatk, spdef, spd }
    expect(E.control(save.state, save.rules, save.profile.base)).toBe(c)
    useStore.setState({ save, tab })
    expect(renderToString(<App />)).toContain('THE DIAL')
  }
})

it.each(TABS)('renders %s on a fresh character', (tab) => {
  useStore.setState({ save: newSave(), tab })
  expect(renderToString(<App />)).toContain('Jessica Oppenheimer')
})
