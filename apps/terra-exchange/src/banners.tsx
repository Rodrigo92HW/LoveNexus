import type { ReactNode } from 'react'
import ash from './assets/banners/ash.webp'
import jess from './assets/banners/jess.webp'
import spell from './assets/banners/spell.webp'
import web from './assets/banners/web.webp'
import { cn } from './ui'

// Banner art for the campaign's default creatures, keyed by asset id (ids from engine/defaults.ts).
// shortcut: assets created later have no banner; add a per-asset upload if new creatures need one.
const BANNERS: Record<string, { src: string; ring: string }> = {
  web: { src: web, ring: 'ring-red-500/80' },
  jess: { src: jess, ring: 'ring-pink-400/80' },
  spell: { src: spell, ring: 'ring-teal-300/80' },
  ash: { src: ash, ring: 'ring-lime-400/80' },
}

/** Accent ring for a selected asset card: its banner's colour, or gold. */
export const bannerRing = (assetId: string) => BANNERS[assetId]?.ring ?? 'ring-amber-400/60'

/** Header strip with the asset's banner behind it; darkened at both ends so name and value stay readable.
 *  className styles the content box (layout, padding). */
export function BannerHeader({ assetId, className, children }: { assetId: string; className?: string; children: ReactNode }) {
  const b = BANNERS[assetId]
  return (
    <div className="relative overflow-hidden">
      {b && (
        <>
          <img src={b.src} alt="" aria-hidden className="pointer-events-none absolute inset-0 size-full object-cover" />
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(9_9_11/.88)_0%,rgb(9_9_11/.55)_30%,rgb(9_9_11/.15)_55%,rgb(9_9_11/.8)_100%)]" />
        </>
      )}
      <div className={cn('relative', b && '[text-shadow:0_1px_3px_rgb(0_0_0/.9)]', className)}>{children}</div>
    </div>
  )
}
