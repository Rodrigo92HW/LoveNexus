import { create } from 'zustand'
import { errorText, undo } from '@shared/journal'
import { loadSave, persist } from '@shared/persist'
import * as E from './engine'
import { newSave, type Save } from './schema'

const KEY = 'oppenheimer-labs:jessica'
export type Tab = 'dial' | 'features' | 'workshop' | 'settings'

interface Store {
  save: Save
  tab: Tab
  /** Only for rejected operations. */
  toast: { id: number; text: string } | null
  warning: string | null
  saveError: string | null
  /** Runs one atomic operation; a failure leaves everything untouched and shows why. */
  act: (cmd: E.Cmd) => boolean
  undo: () => void
  /** Non-undoable parts: profile, rules, preferences, images. */
  patch: (p: Partial<Pick<Save, 'profile' | 'rules' | 'images'>>) => void
  replace: (save: Save) => void
  go: (tab: Tab) => void
  dismiss: () => void
}

const initial = loadSave(KEY, E.parseSave, () => newSave())
const toast = (e: unknown) => ({ id: Date.now(), text: errorText(e) })

export const useStore = create<Store>((set, get) => ({
  ...initial,
  tab: 'dial',
  toast: null,
  saveError: null,
  act(cmd) {
    try {
      set({ save: E.exec(get().save, cmd), toast: null })
      return true
    } catch (e) {
      set({ toast: toast(e) })
      return false
    }
  },
  undo() {
    try {
      set({ save: undo(get().save), toast: null })
    } catch (e) {
      set({ toast: toast(e) })
    }
  },
  patch: (p) => set({ save: { ...get().save, ...p } }),
  replace: (save) => set({ save, toast: null }),
  go: (tab) => set({ tab }),
  dismiss: () => set({ toast: null }),
}))

if (typeof localStorage !== 'undefined') {
  useStore.subscribe((s, prev) => {
    if (s.save !== prev.save) {
      const saveError = persist(KEY, E.prune(s.save))
      if (saveError !== s.saveError) useStore.setState({ saveError })
    }
  })
}
