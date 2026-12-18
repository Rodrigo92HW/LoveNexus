// Shared save management: localStorage autosave, JSON export/import, image downscaling.
import { errorText } from './journal'

export function loadSave<T>(key: string, parse: (raw: string) => T, fresh: () => T): { save: T; warning: string | null } {
  if (typeof localStorage === 'undefined') return { save: fresh(), warning: null }
  const raw = localStorage.getItem(key)
  if (!raw) return { save: fresh(), warning: null }
  try {
    return { save: parse(raw), warning: null }
  } catch (e) {
    try {
      localStorage.setItem(`${key}:unreadable:${Date.now()}`, raw) // never silently discard a character
    } catch {
      /* storage full: the original key stays untouched until the next save */
    }
    return { save: fresh(), warning: `Saved data could not be loaded (${errorText(e)}). A copy was kept in browser storage.` }
  }
}

/** Writes the save; returns an error message for the UI, or null. */
export function persist<T extends { undo: unknown[] }>(key: string, save: T): string | null {
  try {
    localStorage.setItem(key, JSON.stringify(save))
    return null
  } catch {
    try {
      localStorage.setItem(key, JSON.stringify({ ...save, undo: save.undo.slice(-3) }))
      return 'Storage is almost full: older undo steps were not saved. Export a backup.'
    } catch {
      return 'SAVE FAILED: browser storage is full. Export your save now.'
    }
  }
}

export const exportJson = (filename: string, data: unknown) => shareFile(new File([JSON.stringify(data)], filename, { type: 'application/json' }))

/** iOS standalone apps cannot follow a download link, so prefer the share sheet ("Save to Files"). */
export async function shareFile(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
    } catch {
      /* user closed the share sheet */
    }
    return
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Downscales an image file to a small JPEG data URL so saves stay small. */
export function readImage(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      const k = Math.min(1, size / Math.max(img.width, img.height))
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = reject
    img.src = URL.createObjectURL(file)
  })
}
