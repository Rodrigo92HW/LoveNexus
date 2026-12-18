// "Terra Genesis" generative NFT art. A seed deterministically picks weighted traits and draws an SVG,
// so the save stores one number per NFT instead of an image. Motifs follow The Gambler's look:
// horns, fangs, four-point sparkles, chains, hearts, dice.

const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function pick<T>(r: () => number, list: readonly (readonly [T, number])[]): T {
  let x = r() * list.reduce((t, [, w]) => t + w, 0)
  for (const [v, w] of list) if ((x -= w) < 0) return v
  return list[0]![0]
}

const PALETTES = {
  Onyx: { bg: '#0b0b0d', bg2: '#202026', fg: '#f4f4f6', accent: '#b9b9c2', tier: 0 },
  Ghost: { bg: '#d9d9df', bg2: '#f4f4f7', fg: '#121215', accent: '#55555f', tier: 0 },
  Blood: { bg: '#130407', bg2: '#3a0a13', fg: '#f6f6f8', accent: '#e11d48', tier: 1 },
  Blush: { bg: '#1c0a13', bg2: '#4a1430', fg: '#ffd9e6', accent: '#ff5c96', tier: 1 },
  Chrome: { bg: '#232329', bg2: '#55555f', fg: '#ffffff', accent: '#e4e4ec', tier: 2 },
  Gilded: { bg: '#0e0b03', bg2: '#352a0b', fg: '#f5c542', accent: '#fff0b3', tier: 3 },
  Holo: { bg: '#000', bg2: '#000', fg: '#15151c', accent: '#ffffff', tier: 4 },
} as const
type Palette = keyof typeof PALETTES
const SIGILS = { Sparkle: 0, 'Horned Heart': 0, 'Fanged Grin': 0, 'Evil Eye': 1, 'Loaded Dice': 1, 'Gambler Coin': 1, 'Halo & Horns': 2 } as const
type Sigil = keyof typeof SIGILS
type Pattern = 'Bands' | 'Stripes' | 'Dots' | 'Rays' | 'Void'

export const TIERS = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'] as const
export const TIER_COLOR = ['text-zinc-400', 'text-emerald-400', 'text-sky-400', 'text-fuchsia-400', 'text-amber-400'] as const

export function traits(seed: number) {
  const r = mulberry32(seed)
  const palette = pick<Palette>(r, [['Onyx', 30], ['Ghost', 20], ['Blood', 16], ['Blush', 14], ['Chrome', 10], ['Gilded', 7], ['Holo', 3]])
  const sigil = pick<Sigil>(r, [['Sparkle', 18], ['Horned Heart', 18], ['Fanged Grin', 16], ['Evil Eye', 14], ['Loaded Dice', 14], ['Gambler Coin', 12], ['Halo & Horns', 8]])
  const pattern = pick<Pattern>(r, [['Bands', 28], ['Stripes', 20], ['Dots', 20], ['Rays', 16], ['Void', 16]])
  const chained = r() < 0.35
  const shiny = r() < 0.06
  const tilt = Math.round((r() - 0.5) * 16)
  const sparkles = Array.from({ length: 1 + Math.floor(r() * 3) + (shiny ? 3 : 0) }, () => {
    const a = r() * Math.PI * 2
    const d = 33 + r() * 11
    return { x: 50 + Math.cos(a) * d, y: 50 + Math.sin(a) * d, s: 2.5 + r() * 4 }
  })
  const tier = Math.min(4, Math.max(PALETTES[palette].tier, SIGILS[sigil]) + (shiny ? 1 : 0))
  return { palette, sigil, pattern, chained, shiny, tilt, sparkles, tier }
}

export function traitText(seed: number) {
  const t = traits(seed)
  return [t.palette, t.sigil, t.pattern, t.chained && 'Chained', t.shiny && 'Shiny'].filter(Boolean).join(' · ')
}

/** NFTs minted before generative art existed get a stable seed from their id. */
export const seedOf = (n: { seed?: number; id: string }) => n.seed ?? [...n.id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0
export const newSeed = () => Math.floor(Math.random() * 2 ** 31)

/** Four-point sparkle, like the ones on her hair clips. */
export function star(cx: number, cy: number, r: number) {
  const k = r * 0.14
  return `M${cx} ${cy - r}C${cx + k} ${cy - k} ${cx + k} ${cy - k} ${cx + r} ${cy}C${cx + k} ${cy + k} ${cx + k} ${cy + k} ${cx} ${cy + r}C${cx - k} ${cy + k} ${cx - k} ${cy + k} ${cx - r} ${cy}C${cx - k} ${cy - k} ${cx - k} ${cy - k} ${cx} ${cy - r}Z`
}

type Colors = (typeof PALETTES)[Palette]

function PatternLayer({ kind, c }: { kind: Pattern; c: string }) {
  const n = Array.from({ length: 13 }, (_, i) => i)
  if (kind === 'Bands') return <g fill={c} opacity={0.07}>{n.slice(0, 5).map((i) => <rect key={i} x={i * 20 + 5} width="10" height="100" />)}</g>
  if (kind === 'Stripes') return <g stroke={c} strokeWidth="2.5" opacity={0.08}>{n.map((i) => <line key={i} x1={i * 9 - 20} y1="0" x2={i * 9 + 80} y2="100" />)}</g>
  if (kind === 'Dots') return <g fill={c} opacity={0.2}>{n.slice(0, 10).flatMap((i) => n.slice(0, 10).map((j) => <circle key={`${i}-${j}`} cx={i * 10 + 5} cy={j * 10 + 5} r="0.9" />))}</g>
  if (kind === 'Rays') return <g stroke={c} strokeWidth="4" opacity={0.06}>{n.slice(0, 12).map((i) => <line key={i} x1="50" y1="50" x2={50 + Math.cos((i * Math.PI) / 6) * 80} y2={50 + Math.sin((i * Math.PI) / 6) * 80} />)}</g>
  return null
}

function SigilShape({ kind, p }: { kind: Sigil; p: Colors }) {
  switch (kind) {
    case 'Sparkle':
      return (
        <>
          <circle cx="50" cy="50" r="21" fill="none" stroke={p.accent} strokeWidth="1.2" />
          <path d={star(50, 50, 32)} fill={p.fg} />
          <path d={star(50, 50, 11)} fill={p.accent} />
        </>
      )
    case 'Horned Heart':
      return (
        <>
          <path d="M39 36C31 30 29 19 35 9C36 20 40 27 46 33Z M61 36C69 30 71 19 65 9C64 20 60 27 54 33Z" fill={p.accent} />
          <path d="M50 80C22 62 22 36 38 34C45 33 50 38 50 43C50 38 55 33 62 34C78 36 78 62 50 80Z" fill={p.fg} />
          <path d={star(50, 54, 8)} fill={p.accent} />
        </>
      )
    case 'Fanged Grin':
      return (
        <>
          <path d={`${star(35, 30, 7)} ${star(65, 30, 7)}`} fill={p.fg} />
          <path d="M22 46Q50 88 78 46Q50 58 22 46Z" fill={p.accent} stroke={p.fg} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M35 51L39 63L43 53Z M57 53L61 63L65 51Z" fill={p.fg} />
        </>
      )
    case 'Evil Eye':
      return (
        <>
          <path d="M14 50Q50 16 86 50Q50 84 14 50Z" fill={p.fg} />
          <circle cx="50" cy="50" r="15" fill={p.accent} />
          <path d={star(50, 50, 10)} fill={p.bg} />
          <path d="M30 31L26 23 M50 26L50 17 M70 31L74 23" stroke={p.fg} strokeWidth="2.5" strokeLinecap="round" />
        </>
      )
    case 'Loaded Dice':
      return (
        <g transform="rotate(14 50 50)">
          <rect x="27" y="27" width="46" height="46" rx="9" fill={p.fg} />
          {[[37, 37], [63, 37], [37, 63], [63, 63]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="4" fill={p.bg} />)}
          <path d={star(50, 50, 8)} fill={p.accent} />
        </g>
      )
    case 'Gambler Coin':
      return (
        <>
          <circle cx="50" cy="50" r="29" fill={p.fg} />
          <circle cx="50" cy="50" r="23" fill="none" stroke={p.bg} strokeWidth="1.5" strokeDasharray="2 2.5" />
          <path d={star(50, 50, 15)} fill={p.bg} />
          <circle cx="50" cy="50" r="29" fill="none" stroke={p.accent} strokeWidth="1.5" />
        </>
      )
    case 'Halo & Horns':
      return (
        <>
          <ellipse cx="50" cy="22" rx="17" ry="4.5" fill="none" stroke={p.accent} strokeWidth="2.5" />
          <path d="M33 74C15 56 16 32 31 17C27 34 31 50 44 63Z M67 74C85 56 84 32 69 17C73 34 69 50 56 63Z" fill={p.fg} />
          <path d={star(50, 52, 13)} fill={p.accent} />
        </>
      )
  }
}

export function NftArt({ seed, size = 96, label, className }: { seed: number; size?: number; label?: string; className?: string }) {
  const t = traits(seed)
  const p = PALETTES[t.palette]
  const id = `nft${seed}`
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} role="img" aria-label={`${TIERS[t.tier]} ${traitText(seed)}`}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          {t.palette === 'Holo' ? (
            <>
              <stop offset="0" stopColor="#ffa3d7" />
              <stop offset=".35" stopColor="#a3bcff" />
              <stop offset=".7" stopColor="#a3ffe4" />
              <stop offset="1" stopColor="#ffe8a3" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor={p.bg2} />
              <stop offset="1" stopColor={p.bg} />
            </>
          )}
        </linearGradient>
        <radialGradient id={`${id}glow`}>
          <stop offset="0" stopColor={p.accent} stopOpacity={t.shiny ? 0.6 : 0.22} />
          <stop offset="1" stopColor={p.accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}foil`} x1="0" y1="0" x2="1" y2="1">
          <stop offset=".35" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".28" />
          <stop offset=".65" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}bg)`} />
      <PatternLayer kind={t.pattern} c={p.fg} />
      <circle cx="50" cy="50" r="42" fill={`url(#${id}glow)`} />
      {t.chained && (
        <g fill="none" stroke={p.accent} strokeWidth="1.3" opacity=".75">
          {Array.from({ length: 13 }, (_, i) => (i % 2 ? <line key={i} x1={i * 8 - 3} y1="88" x2={i * 8 + 5} y2="88" strokeWidth="2.2" /> : <ellipse key={i} cx={i * 8 + 1} cy="88" rx="4.5" ry="2.6" />))}
        </g>
      )}
      <g transform={`rotate(${t.tilt} 50 50)`}>
        <SigilShape kind={t.sigil} p={p} />
      </g>
      {t.sparkles.map((s, i) => (
        <path key={i} d={star(s.x, s.y, s.s)} fill={p.accent} />
      ))}
      {t.shiny && <rect width="100" height="100" fill={`url(#${id}foil)`} />}
      <rect x="3" y="3" width="94" height="94" fill="none" stroke={p.accent} strokeOpacity=".45" strokeWidth=".8" />
      {label && (
        <text x="7" y="94" fontFamily="JetBrains Mono, monospace" fontSize="7" fontWeight="700" fill={p.fg} opacity=".8">
          {label}
        </text>
      )}
    </svg>
  )
}
