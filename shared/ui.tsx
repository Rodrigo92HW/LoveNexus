// Shared UI kit for every character app: panels, inputs and dice widgets. Each app skins it through its own
// index.css (.btn, .field, .label, .stripes, .halftone, the chamfer utility and the acc/acc2 colours).
import { Dices, Heart, type LucideIcon, X } from 'lucide-react'
import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, useEffect, useState } from 'react'
import { type Dice, parseDice, type Roll, rollDice } from './dice'
import { THRESHOLD_NAMES, THRESHOLD_PCT, thresholdValues } from './thresholds'

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')
/** Parses a typed whole number ("−3" too). Empty or invalid → NaN. */
export const int = (s: string) => (/^\s*[-−]?\d+\s*$/.test(s) ? Number(s.replace('−', '-')) : NaN)
/** Text colour for a signed value: positive pink, negative steel blue. */
export const signTone = (x: number) => (x > 0 ? 'text-acc' : x < 0 ? 'text-neg' : 'text-zinc-400')

type Tone = 'default' | 'acc' | 'danger' | 'ghost'
export function Btn({ tone = 'default', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return <button type="button" {...p} className={cn('btn', `btn-${tone}`, className)} />
}

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn('field', className)} />
}

export function TextArea({ className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={2} {...p} className={cn('field h-auto py-2 font-sans', className)} />
}

/** Whole-number field bound to a number; keeps partial typing ("-") until it parses. */
export function IntInput({ value, onChange, min = 0, max = 99999, className, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max'> & { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  const [s, setS] = useState(String(value))
  useEffect(() => {
    if (int(s) !== value) setS(String(value)) // resync only when changed elsewhere
  }, [value])
  return (
    <input
      type="text"
      // iOS numeric keypads have no minus key
      inputMode={min < 0 ? 'text' : 'numeric'}
      autoComplete="off"
      value={s}
      onChange={(e) => {
        setS(e.target.value)
        const n = int(e.target.value)
        if (n >= min && n <= max) onChange(n)
      }}
      onBlur={() => setS(String(value))}
      {...p}
      className={cn('field', className)}
    />
  )
}

export function Field({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block space-y-1', className)}>
      <span className="label">{label}</span>
      {children}
    </label>
  )
}

/** Button group. Give it `label`, not a wrapping Field: a <label> would name only the first button. */
export function Seg<T extends string>({ value, onChange, options, className, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; label?: string }) {
  const group = (
    <div role="group" aria-label={label} className={cn('flex gap-1 rounded-md bg-zinc-950 p-1 ring-1 ring-zinc-800', className)}>
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cn('min-h-10 flex-1 rounded px-1.5 text-[14px] font-bold uppercase', value === o.value ? 'bg-acc text-black' : 'text-zinc-400')}>
          {o.label}
        </button>
      ))}
    </div>
  )
  return label ? (
    <div className="space-y-1">
      <span className="label" aria-hidden>
        {label}
      </span>
      {group}
    </div>
  ) : (
    group
  )
}

export function Stepper({ value, onChange, min = -999, max = 999 }: { value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <div className="flex gap-1">
      <Btn className="w-11 shrink-0 px-0 text-lg" aria-label="Decrease" disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </Btn>
      <IntInput value={value} onChange={onChange} min={min} max={max} className="w-16 text-center" />
      <Btn className="w-11 shrink-0 px-0 text-lg" aria-label="Increase" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </Btn>
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="peer-checked:bg-acc peer-focus-visible:ring-acc relative h-6 w-10 shrink-0 rounded-full bg-zinc-700 transition-colors peer-focus-visible:ring-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4"
      />
      <span className="flex-1 leading-tight">
        {label}
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </span>
    </label>
  )
}

/** Black header bar with //// stripes over a chamfered body, as on her character sheet. */
export function Panel({ title, icon: Icon, right, children, className, bodyClass }: { title?: ReactNode; icon?: LucideIcon; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn('chamfer bg-zinc-700/80 p-px', className)}>
      <div className="chamfer bg-zinc-900">
        {title && (
          <header className="flex min-h-10 items-center gap-2 bg-black py-1.5 pr-3 pl-4">
            {Icon && <Icon size={18} className="text-acc shrink-0" aria-hidden />}
            <h2 className="min-w-0 flex-1 truncate text-[17px] font-bold tracking-wide uppercase italic">{title}</h2>
            {right}
            <span className="stripes" aria-hidden />
          </header>
        )}
        <div className={cn('space-y-3 p-3', bodyClass)}>{children}</div>
      </div>
    </section>
  )
}

/** Collapsible section on native <details>: no state to manage. */
export function Section({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group chamfer bg-zinc-900 [--c:10px]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 font-bold tracking-wide uppercase italic">
        <span className="text-acc transition-transform group-open:rotate-90">›</span>
        <span className="flex-1">{title}</span>
      </summary>
      <div className="space-y-3 border-t border-zinc-800 p-3">{children}</div>
    </details>
  )
}

export function Kv({ k, v, className }: { k: ReactNode; v: ReactNode; className?: string }) {
  return (
    <div className="min-w-0">
      <div className="label">{k}</div>
      <div className={cn('font-mono text-[15px] font-bold break-words', className)}>{v}</div>
    </div>
  )
}

/** Two-tap button for destructive actions: the first tap arms it for 4 seconds. */
export function ConfirmBtn({ onConfirm, children, confirm = 'Tap again to confirm', className, disabled }: { onConfirm: () => void; children: ReactNode; confirm?: ReactNode; className?: string; disabled?: boolean }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <Btn tone={armed ? 'danger' : 'ghost'} disabled={disabled} className={className} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>
      {armed ? confirm : children}
    </Btn>
  )
}

/** HP and the four Health Thresholds, for the top of a character's screen. */
export function ThresholdStrip({ hp, max, lost }: { hp: number; max: number; lost: readonly boolean[] }) {
  return (
    <div className="flex items-center gap-1.5 px-3 pb-2">
      <span className="flex w-[5.25rem] shrink-0 items-center gap-1 font-mono text-[13px] font-bold">
        <Heart size={13} className="text-acc shrink-0" aria-hidden />
        <span className={hp === 0 ? 'text-loss' : 'text-zinc-50'}>{hp}</span>
        <span className="text-zinc-500">/{max}</span>
      </span>
      {thresholdValues(max).map((v, i) => (
        <span
          key={i}
          aria-label={`Threshold ${THRESHOLD_NAMES[i]} at ${v} HP: ${lost[i] ? 'lost' : 'available'}`}
          className={cn('min-w-0 flex-1 truncate rounded px-1 py-0.5 text-center font-mono text-[12px] font-bold', lost[i] ? 'bg-red-950 text-red-300/80 line-through' : 'ring-acc/50 bg-zinc-800 text-zinc-100 ring-1')}
        >
          {THRESHOLD_NAMES[i]} {v}
        </span>
      ))}
    </div>
  )
}

/** Defenses as small icon chips under the HP strip: just the numbers, no formulas. A null value shows a dash. */
export function DefenseStrip({ items }: { items: { icon: LucideIcon; label: string; name: string; value: number | null }[] }) {
  return (
    <div className="flex gap-1.5 px-3 pb-2">
      {items.map(({ icon: Icon, label, name, value }) => (
        <span key={label} className="flex min-w-0 flex-1 items-center justify-center gap-1 rounded bg-zinc-900 px-1 py-0.5 font-mono text-[12px] ring-1 ring-zinc-800">
          <Icon size={13} className="text-acc2 shrink-0" aria-hidden />
          <span className="truncate text-zinc-400" aria-hidden>
            {label}
          </span>
          <span className="sr-only">{name}</span>
          <b className="text-zinc-50">{value ?? '—'}</b>
        </span>
      ))}
    </div>
  )
}

/** The four Thresholds with their HP values, each restorable once lost. */
export function ThresholdList({ max, lost, onRestore, onRestoreAll }: { max: number; lost: readonly boolean[]; onRestore: (i: number) => void; onRestoreAll: () => void }) {
  return (
    <div className="space-y-1.5 border-t border-zinc-800 pt-3">
      <div className="flex items-center gap-2">
        <span className="label flex-1">Thresholds</span>
        <Btn tone="ghost" className="min-h-9 text-[13px]" disabled={!lost.some(Boolean)} onClick={onRestoreAll}>
          Restore all
        </Btn>
      </div>
      {thresholdValues(max).map((v, i) => (
        <div key={i} className="flex min-h-9 items-center gap-2">
          <span className="w-9 font-bold">{THRESHOLD_NAMES[i]}</span>
          <span className="flex-1 font-mono">
            {v} HP <span className="text-[12px] text-zinc-500">({THRESHOLD_PCT[i]}%)</span>
          </span>
          {lost[i] ? (
            <>
              <span className="text-loss font-bold">Lost</span>
              <Btn className="min-h-9 text-[13px]" onClick={() => onRestore(i)}>
                Restore
              </Btn>
            </>
          ) : (
            <span className="text-gain font-bold">Available</span>
          )}
        </div>
      ))}
      <p className="text-xs text-zinc-500">Damage that brings HP to or below an available Threshold loses it, several at once if needed. Healing does not restore them.</p>
    </div>
  )
}

/** Inline roller for a calculated dice value (e.g. 7d20). */
export function DiceChip({ expr }: { expr: string }) {
  const [roll, setRoll] = useState<Roll | null>(null)
  useEffect(() => setRoll(null), [expr])
  let dice: Dice | null = null
  try {
    dice = parseDice(expr)
  } catch {
    return null
  }
  if (!dice.groups.some((g) => g.count > 0)) return null
  const d = dice
  return (
    <button type="button" onClick={() => setRoll(rollDice(d))} className="text-acc mt-1 flex min-h-9 items-center gap-1.5 rounded bg-black px-2 text-left text-[13px] font-bold ring-1 ring-zinc-700">
      <Dices size={15} aria-hidden />
      {roll ? (
        <span>
          <span className="font-mono text-[15px] text-zinc-50">{roll.total}</span> <span className="font-mono text-[11px] font-normal text-zinc-400">[{roll.groups.flatMap((g) => g.values).join(' ')}]</span>
        </span>
      ) : (
        'ROLL'
      )}
    </button>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/75" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="chamfer max-h-[88dvh] w-full max-w-md overflow-y-auto overscroll-contain bg-zinc-900 pb-[env(safe-area-inset-bottom)] [--c:16px]" onClick={(e) => e.stopPropagation()}>
        <header className="sticky top-0 z-10 flex min-h-12 items-center gap-2 bg-black pr-1 pl-4">
          <h2 className="flex-1 text-[17px] font-bold tracking-wide uppercase italic">{title}</h2>
          <span className="stripes" aria-hidden />
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 place-items-center text-zinc-300">
            <X size={22} />
          </button>
        </header>
        <div className="space-y-3 p-3">{children}</div>
      </div>
    </div>
  )
}
