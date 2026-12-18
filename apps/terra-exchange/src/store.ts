import { create } from 'zustand'
import { defaultConfig, newGame } from './engine/defaults'
import * as E from './engine/engine'
import type { Config, Save } from './engine/schema'

const KEY = 'terra-exchange:save'
export type Tab = 'market' | 'trade' | 'portfolio' | 'features' | 'history' | 'settings'

interface Store {
  save: Save
  tab: Tab
  tradeAsset: string | null
  /** Only for things that need attention: a rejected operation, a liquidation or a bankruptcy. */
  toast: { id: number; text: string } | null
  warning: string | null
  saveError: string | null
  /** Runs one atomic transaction; failures leave the state untouched and show an alert. */
  act: (cmd: E.Cmd) => boolean
  undo: () => void
  setConfig: (config: Config) => void
  replace: (save: Save) => void
  go: (tab: Tab, tradeAsset?: string) => void
  dismiss: () => void
}

function load(): { save: Save; warning: string | null } {
  const fresh = { save: newGame(defaultConfig()), warning: null }
  if (typeof localStorage === 'undefined') return fresh
  const raw = localStorage.getItem(KEY)
  if (!raw) return fresh
  try {
    return { save: E.parseSave(raw), warning: null }
  } catch (e) {
    try {
      localStorage.setItem(`${KEY}:unreadable:${Date.now()}`, raw) // never silently discard a campaign
    } catch {
      /* storage full: the original key is still untouched until the next save */
    }
    return { save: fresh.save, warning: `Saved data could not be loaded (${E.errorText(e)}). A copy of it was kept in browser storage.` }
  }
}

function persist(save: Save): string | null {
  try {
    localStorage.setItem(KEY, JSON.stringify(save))
    return null
  } catch {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...save, undo: save.undo.slice(-3) }))
      return 'Storage is almost full: older undo steps were not saved. Export a backup.'
    } catch {
      return 'SAVE FAILED: browser storage is full. Export your save now.'
    }
  }
}

const initial = load()

export const useStore = create<Store>((set, get) => ({
  ...initial,
  tab: 'market',
  tradeAsset: null,
  toast: null,
  saveError: null,
  act(cmd) {
    try {
      const { save, tx } = E.commit(get().save, cmd)
      const liq = tx.lines.filter((l) => l.startsWith('LIQUIDATED')).length
      const alert = liq ? `${tx.title} — ${liq} position${liq > 1 ? 's' : ''} LIQUIDATED. Just a dip.` : tx.tags.includes('bankruptcy') ? `${tx.title} — BANKRUPT` : null
      set({ save, toast: alert ? { id: Date.now(), text: alert } : null })
      return true
    } catch (e) {
      set({ toast: { id: Date.now(), text: E.errorText(e) } })
      return false
    }
  },
  undo() {
    try {
      set({ save: E.undo(get().save), toast: null })
    } catch (e) {
      set({ toast: { id: Date.now(), text: E.errorText(e) } })
    }
  },
  setConfig: (config) => set({ save: { ...get().save, config } }),
  replace: (save) => set({ save, toast: null }),
  go: (tab, tradeAsset) => set({ tab, tradeAsset: tradeAsset ?? get().tradeAsset }),
  dismiss: () => set({ toast: null }),
}))

if (typeof localStorage !== 'undefined') {
  useStore.subscribe((s, prev) => {
    if (s.save !== prev.save) {
      const saveError = persist(s.save)
      if (saveError !== s.saveError) useStore.setState({ saveError })
    }
  })
}
