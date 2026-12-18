import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import * as E from './engine/engine'
import type { Asset, Tx } from './engine/schema'
import { useStore } from './store'

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
export const fmt = E.fmt
export const signed = E.signed
/** Parses a typed number; accepts a comma decimal separator. Empty or invalid → NaN. */
export const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')))
export const tone = (x: number) => (x > 0 ? 'text-emerald-400' : x < 0 ? 'text-red-400' : 'text-zinc-400')

type Tone = 'default' | 'green' | 'red' | 'gold' | 'ghost'
export function Btn({ tone: t = 'default', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return <button type="button" {...p} className={cn('btn', `btn-${t}`, className)} />
}

const inputCls = 'field' // see index.css

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(inputCls, className)} />
}

/** Numeric text field: keeps the raw string so partial input like "1." is not fought. */
export function NumInput({ value, onChange, className, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void }) {
  return <input type="text" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} {...p} className={cn(inputCls, 'tabular-nums', className)} />
}

export function Field({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block space-y-1', className)}>
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; active?: string }[] }) {
  return (
    <div className="flex gap-1 rounded-md bg-zinc-950 p-1 ring-1 ring-zinc-800">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn('min-h-10 flex-1 rounded-md px-2 text-[15px] font-bold', value === o.value ? (o.active ?? 'bg-zinc-700 text-white') : 'text-zinc-400')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Whole-number stepper. */
export function Stepper({ value, onChange, min = 0 }: { value: string; onChange: (v: string) => void; min?: number }) {
  const n = Number.parseInt(value, 10) || 0
  return (
    <div className="flex gap-1">
      <Btn className="w-11 shrink-0 text-lg" onClick={() => onChange(String(Math.max(min, n - 1)))}>
        −
      </Btn>
      <NumInput inputMode="numeric" value={value} onChange={onChange} className="text-center" />
      <Btn className="w-11 shrink-0 text-lg" onClick={() => onChange(String(n + 1))}>
        +
      </Btn>
    </div>
  )
}

/** Decorative silver chain line (links alternate face-on and edge-on), after the chains on her outfit. */
export function Chain({ className }: { className?: string }) {
  return (
    <svg aria-hidden className={cn('block h-2 w-full', className)}>
      <defs>
        <pattern id="chain-link" width="14" height="8" patternUnits="userSpaceOnUse">
          <ellipse cx="4.5" cy="4" rx="3.6" ry="2.3" fill="none" stroke="currentColor" strokeWidth="1.1" />
          <line x1="8.4" y1="4" x2="14" y2="4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#chain-link)" />
    </svg>
  )
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('card', className)}>{children}</div>
}

/** Collapsible section using native <details>: no state to manage. */
export function Section({ title, children, open, right }: { title: ReactNode; children: ReactNode; open?: boolean; right?: ReactNode }) {
  return (
    <details open={open} className="group rounded-lg bg-zinc-900 ring-1 ring-zinc-800 open:ring-zinc-700">
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-2 px-3 py-1.5 font-bold">
        <span className="text-amber-400/70 transition-transform group-open:rotate-90">›</span>
        <span className="flex-1">{title}</span>
        {right}
      </summary>
      <div className="space-y-3 border-t border-zinc-800 p-3">{children}</div>
    </details>
  )
}

export function Kv({ k, v, className }: { k: ReactNode; v: ReactNode; className?: string }) {
  return (
    <div className="min-w-0">
      <div className="label">{k}</div>
      <div className={cn('truncate font-mono text-[14px] font-bold', className)}>{v}</div>
    </div>
  )
}

function Change({ label, from, to, bad }: { label: string; from: number; to: number; bad?: boolean }) {
  const changed = from !== to
  return (
    <div className="flex justify-between">
      <span className="text-zinc-400">{label}</span>
      <span className={cn('font-mono', changed && (bad ? 'text-red-400' : 'text-zinc-100'))}>
        {fmt(from)} → <b>{fmt(to)}</b> C
      </span>
    </div>
  )
}

export function TxDelta({ tx, lines = true }: { tx: Tx; lines?: boolean }) {
  const { before: b, after: a } = tx
  const repaid = E.r2(b.debt - a.debt)
  return (
    <div className="space-y-0.5 text-[13px]">
      {lines && tx.lines.map((l, i) => <div key={i} className={cn('text-zinc-400', l.startsWith('LIQUIDATED') || l.startsWith('BANKRUPT') ? 'text-red-400' : '')}>{l}</div>)}
      {b.capital !== a.capital && <Change label="Capital" from={b.capital} to={a.capital} />}
      {b.debt !== a.debt && <Change label="Debt" from={b.debt} to={a.debt} bad={a.debt > b.debt} />}
      {repaid > 0 && <div className="text-emerald-400">Debt repaid {fmt(repaid)} C</div>}
      {b.netWorth !== a.netWorth && <Change label="Net Worth" from={b.netWorth} to={a.netWorth} bad={a.netWorth < b.netWorth} />}
    </div>
  )
}

/** Preview + execute button. The preview is a dry run of the exact command that will be committed. */
export function Exec({ cmd, label, tone: t = 'gold', onDone, showLines = true }: { cmd: E.Cmd | null; label: ReactNode; tone?: Tone; onDone?: () => void; showLines?: boolean }) {
  const save = useStore((s) => s.save)
  const act = useStore((s) => s.act)
  const r = cmd ? E.preview(save, cmd) : null
  return (
    <div className="space-y-2">
      {r?.tx && (
        <div className="rounded-lg bg-black/40 p-2 ring-1 ring-zinc-800">
          <TxDelta tx={r.tx} lines={showLines} />
        </div>
      )}
      {r?.error && <p className="text-sm text-red-400">{r.error}</p>}
      <Btn tone={t} className="w-full" disabled={!r?.tx} onClick={() => cmd && act(cmd) && onDone?.()}>
        {label}
      </Btn>
    </div>
  )
}

export function Avatar({ a, size = 36 }: { a: Pick<Asset, 'icon' | 'ticker'>; size?: number }) {
  const style = { width: size, height: size }
  if (a.icon?.startsWith('data:')) return <img src={a.icon} alt="" style={style} className="shrink-0 rounded-full object-cover" />
  return (
    <div style={style} className="grid shrink-0 place-items-center rounded-full bg-zinc-800 text-sm font-bold text-amber-400">
      {a.icon || a.ticker.slice(0, 2)}
    </div>
  )
}

export function Spark({ data, w = 64, h = 24 }: { data: number[]; w?: number; h?: number }) {
  if (data.length < 2) return <div style={{ width: w, height: h }} />
  const min = Math.min(...data)
  const span = Math.max(...data) - min || 1
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 1 - ((v - min) / span) * (h - 2)}`).join(' ')
  const up = data.at(-1)! >= data[0]!
  return (
    <svg width={w} height={h} className="shrink-0" aria-hidden>
      <polyline points={pts} fill="none" strokeWidth="1.5" className={up ? 'stroke-emerald-400' : 'stroke-red-400'} />
    </svg>
  )
}

export function AssetSelect({ value, onChange, assets }: { value: string; onChange: (id: string) => void; assets: Asset[] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      {assets.length === 0 && <option value="">No assets</option>}
      {assets.map((a) => (
        <option key={a.id} value={a.id}>
          {a.ticker} · {a.name} ({fmt(a.value)})
        </option>
      ))}
    </select>
  )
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
