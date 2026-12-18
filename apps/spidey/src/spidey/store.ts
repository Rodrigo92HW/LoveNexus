import { errorText, undo } from '@shared/journal'
import { loadSave, persist } from '@shared/persist'
import { create } from 'zustand'
import * as E from './engine'
import { type Allocation, newSave, type Save } from './schema'
import * as S from './stones'

const KEY = 'love-nexus:spidey'
export type Tab = 'overview' | 'stones' | 'neighbor' | 'weblab' | 'suit' | 'settings'

interface Store {
  save: Save
  tab: Tab
  toast: { id: number; text: string } | null // only for rejected operations
  warning: string | null
  saveError: string | null
  /** The allocation being previewed. Never saved: a refresh discards it, it never commits silently. */
  pending: Allocation | null
  mode: S.Mode
  /** Runs one atomic operation; a failure leaves everything untouched and shows why. */
  act: (cmd: E.Cmd) => boolean
  undo: () => void
  /** Non-undoable parts: profile and rules. */
  patch: (p: Partial<Pick<Save, 'profile' | 'rules'>>) => void
  replace: (save: Save) => void
  go: (tab: Tab) => void
  dismiss: () => void
  bump: (pool: S.Pool, key: string, delta: number) => void
  setPending: (a: Allocation) => void
  setMode: (m: S.Mode) => void
  resetPending: () => void
  cancel: () => void
  confirm: () => boolean
}

const initial = loadSave(KEY, E.parseSave, () => newSave())
const toast = (e: unknown) => ({ id: Date.now(), text: errorText(e) })

export const useStore = create<Store>((set, get) => ({
  ...initial,
  tab: 'overview',
  toast: null,
  saveError: null,
  pending: null,
  mode: 'combat',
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
      set({ save: undo(get().save), toast: null, pending: null })
    } catch (e) {
      set({ toast: toast(e) })
    }
  },
  patch: (p) => set({ save: { ...get().save, ...p } }),
  replace: (save) => set({ save, toast: null, pending: null }),
  go: (tab) => set({ tab }),
  dismiss: () => set({ toast: null }),
  bump(pool, key, delta) {
    const { pending, save } = get()
    try {
      set({ pending: S.adjust(pending ?? save.state.alloc, pool, key, delta), toast: null })
    } catch (e) {
      set({ toast: toast(e) })
    }
  },
  setPending: (a) => set({ pending: structuredClone(a) }),
  setMode: (mode) => set({ mode }),
  resetPending: () => set({ pending: structuredClone(get().save.state.alloc) }),
  cancel: () => set({ pending: null }),
  confirm() {
    const { pending, mode } = get()
    if (!pending || !get().act(E.redistribute(pending, mode))) return false
    set({ pending: null })
    return true
  },
}))

if (typeof localStorage !== 'undefined') {
  useStore.subscribe((s, prev) => {
    if (s.save !== prev.save) {
      const saveError = persist(KEY, s.save)
      if (saveError !== s.saveError) useStore.setState({ saveError })
    }
  })
}
