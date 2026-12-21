import { CircleGauge, Dices, Eye, FlaskConical, Settings, Sparkles, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { DiceTool, SaveCheck } from '@shared/DiceTool'
import { cn, DefenseStrip, Sheet, ThresholdStrip } from '@shared/ui'
import { Bunny } from './Bunny'
import { STAT_ICON } from './DialWheel'
import * as E from './engine'
import { FEATURES, turns } from './features'
import type { ControlState, Save } from './schema'
import { DialScreen } from './screens/DialScreen'
import { FeaturesScreen } from './screens/FeaturesScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { WorkshopScreen } from './screens/WorkshopScreen'
import { type Tab, useStore } from './store'

const TABS = [
  { id: 'dial', label: 'The Dial', icon: CircleGauge, Screen: DialScreen },
  { id: 'features', label: 'Features', icon: Sparkles, Screen: FeaturesScreen },
  { id: 'workshop', label: 'Workshop', icon: FlaskConical, Screen: WorkshopScreen },
  { id: 'settings', label: 'Settings', icon: Settings, Screen: SettingsScreen },
] as const satisfies readonly { id: Tab; label: string; icon: unknown; Screen: unknown }[]

/** Dice of the unlocked Features (from their own formulas), plus everyday rolls, for the dice tool. */
function presets(save: Save) {
  const { state: s, rules: r } = save
  const features = FEATURES.filter((f) => E.isAvailable(f, s, r)).flatMap((f) => (f.calc?.(turns(s.dial[f.stat]), r, s) ?? []).flatMap((o) => (o.dice ? [{ label: f.name, expr: o.dice }] : [])))
  return [
    ...features,
    { label: 'Check', expr: '1d20' },
    { label: 'Rapid', expr: '1d4' },
  ]
}

export default function App() {
  const tab = useStore((s) => s.tab)
  const go = useStore((s) => s.go)
  const undo = useStore((s) => s.undo)
  const save = useStore((s) => s.save)
  const warning = useStore((s) => s.warning)
  const saveError = useStore((s) => s.saveError)
  const [dice, setDice] = useState(false)
  const control = E.control(save.state, save.rules, save.profile.base)
  const def = E.defenses(save.state, save.rules, save.profile)
  const { Screen } = TABS.find((t) => t.id === tab)!
  const last = save.history.at(-1)
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  return (
    <div className={cn('ctl-' + control, 'mx-auto min-h-dvh max-w-md pb-[calc(4.5rem+env(safe-area-inset-bottom))]')}>
      <Backdrop control={control} />
      <header className="sticky top-0 z-20 bg-zinc-950/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex h-13 items-center gap-2.5 px-3">
          {save.profile.portrait ? (
            <img src={save.profile.portrait} alt="" className="ring-acc/70 size-9 shrink-0 rounded-full object-cover ring-2" style={{ objectPosition: '50% 22%' }} />
          ) : (
            <Bunny size={34} className="text-acc shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <div className={cn('font-display text-[15px] leading-none tracking-[0.32em] text-zinc-50', control !== 'jessica' && 'animate-jitter')}>THE DIAL</div>
            <div className="mt-1 truncate text-[11px] leading-none font-semibold tracking-[0.14em] text-zinc-400 uppercase">
              {save.profile.name || 'Oppenheimer Labs'} · Lv {save.profile.level}
            </div>
          </div>
          <button type="button" aria-label="Dice and saving throws" onClick={() => setDice(true)} className="grid size-11 place-items-center rounded text-zinc-300 active:bg-zinc-800">
            <Dices size={21} />
          </button>
          <button type="button" aria-label={last ? `Undo: ${last.title}` : 'Nothing to undo'} disabled={!save.undo.length} onClick={undo} className="grid size-11 place-items-center rounded text-zinc-300 active:bg-zinc-800 disabled:opacity-30">
            <Undo2 size={21} />
          </button>
        </div>
        <ThresholdStrip hp={save.state.hp.current} max={E.maxHp(save.state, save.rules)} lost={save.state.thresholds} />
        <DefenseStrip
          items={[
            { icon: STAT_ICON.def, label: 'DEF', name: 'DEF Evasion', value: def.def },
            { icon: STAT_ICON.spdef, label: 'S.DEF', name: 'S.DEF Evasion', value: def.spdef },
            { icon: STAT_ICON.spd, label: 'SPD', name: 'SPD Evasion', value: def.spd },
            { icon: Eye, label: 'PER', name: 'Passive Perception', value: def.perception },
          ]}
        />
        <div className="from-acc via-acc/30 h-0.5 bg-linear-to-r to-transparent" />
      </header>

      <div className="space-y-2 px-3 pt-3 empty:hidden">
        {saveError && <div className="rounded bg-red-950 p-3 text-sm text-red-200 ring-1 ring-red-700">{saveError}</div>}
        {warning && (
          <div className="flex items-start gap-2 rounded bg-amber-950 p-3 text-sm text-amber-200 ring-1 ring-amber-700">
            <span className="flex-1">{warning}</span>
            <button type="button" className="font-semibold" onClick={() => useStore.setState({ warning: null })}>
              OK
            </button>
          </div>
        )}
      </div>

      <main className="space-y-3 p-3">
        <Screen />
      </main>

      <Alert />

      <Sheet open={dice} onClose={() => setDice(false)} title="Dice">
        <DiceTool presets={presets(save)} />
        <div className="border-t border-zinc-800 pt-3">
          <div className="label mb-2">Saving Throw</div>
          <SaveCheck />
        </div>
      </Sheet>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)} className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-bold tracking-wider uppercase', tab === id ? 'text-acc' : 'text-zinc-500')}>
              {tab === id && <span className="bg-acc absolute inset-x-5 top-0 h-0.5" />}
              <Icon size={22} />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

/** Shown only when an operation is refused. Tap to dismiss. */
function Alert() {
  const toast = useStore((s) => s.toast)
  const dismiss = useStore((s) => s.dismiss)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(dismiss, 6000)
    return () => clearTimeout(t)
  }, [toast, dismiss])
  if (!toast) return null
  return (
    <div className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md px-3" role="alert">
      <button type="button" onClick={dismiss} className="w-full rounded bg-red-950 px-3 py-2.5 text-left font-semibold text-red-100 shadow-lg ring-1 ring-red-700">
        {toast.text}
      </button>
    </div>
  )
}

/** Decorative skin for the control state: lab grid for Jessica, rabbit for the monster, claw marks when it takes over. */
function Backdrop({ control }: { control: ControlState }) {
  const grid = control === 'jessica' || control === 'shared'
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 0%, var(--tint), transparent 65%)' }} />
      {grid && (
        <div
          className="absolute inset-0 opacity-[.045]"
          style={{
            backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            clipPath: control === 'shared' ? 'polygon(0 0, 100% 0, 0 100%)' : undefined, // shared: lab on one side, beast on the other
          }}
        />
      )}
      <div className="halftone absolute -right-12 -bottom-12 size-80 opacity-[.14] [mask-image:radial-gradient(circle_at_70%_70%,#000,transparent_70%)]" />
      <div className="halftone absolute -top-10 -left-10 size-52 opacity-[.08] [mask-image:radial-gradient(circle_at_30%_30%,#000,transparent_70%)]" />
      {control !== 'jessica' && <Bunny size={control === 'monster' ? 360 : 280} className="text-acc absolute -right-20 bottom-28 opacity-[.07]" />}
      {control === 'monster' && (
        <svg viewBox="0 0 100 100" className="absolute top-20 -left-6 w-64 text-red-800 opacity-30">
          {[0, 1, 2].map((i) => {
            const x = 30 + i * 17
            return <path key={i} d={`M${x} 4 Q${x + 12} 50 ${x - 14} 96 Q${x + 4} 50 ${x} 4Z`} fill="currentColor" />
          })}
        </svg>
      )}
    </div>
  )
}
