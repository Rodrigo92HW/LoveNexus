import { DiceTool, SaveCheck } from '@shared/DiceTool'
import { cn, DefenseStrip, Sheet, ThresholdStrip } from '@shared/ui'
import { Bug, Cpu, Dices, Eye, Footprints, Gem, LayoutDashboard, Network, Settings, Shield, ShieldCheck, Undo2, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Emblem, WebPattern } from './Emblem'
import * as E from './engine'
import { explosiveDice, punchDice } from './features'
import type { Save } from './schema'
import { NeighborScreen } from './screens/NeighborScreen'
import { OverviewScreen } from './screens/OverviewScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { StonesScreen } from './screens/StonesScreen'
import { SuitScreen } from './screens/SuitScreen'
import { WebLabScreen } from './screens/WebLabScreen'
import { type Tab, useStore } from './store'

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, Screen: OverviewScreen },
  { id: 'stones', label: 'Stones', icon: Gem, Screen: StonesScreen },
  { id: 'neighbor', label: 'Neighbor', icon: Bug, Screen: NeighborScreen },
  { id: 'weblab', label: 'Web Lab', icon: Network, Screen: WebLabScreen },
  { id: 'suit', label: 'Suit', icon: Cpu, Screen: SuitScreen },
] as const satisfies readonly { id: Tab; label: string; icon: unknown; Screen: unknown }[]

/** Damage dice of the usable Features, from their own formulas, for the dice tool. */
function presets(save: Save) {
  const { state: s } = save
  const e = E.env(s, save.profile, save.rules)
  return [
    { label: 'Spider-Punch!', expr: punchDice(e) },
    ...(E.formulationReady('explosive', s) ? [{ label: 'Explosive Webbing', expr: explosiveDice(e) }] : []),
    { label: 'Check', expr: '1d20' },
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
  const Screen = tab === 'settings' ? SettingsScreen : TABS.find((t) => t.id === tab)!.Screen
  const last = save.history.at(-1)
  const suit = E.suitOn(save.state)
  const def = E.defenses(save.state, save.profile, save.rules) // Evasión acrobática: one EV for all three
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  return (
    <div className="mx-auto min-h-dvh max-w-md pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <Backdrop />
      <header className="sticky top-0 z-20 bg-zinc-950/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex h-13 items-center gap-2 pr-1 pl-3">
          {save.profile.portrait ? (
            <img src={save.profile.portrait} alt="" className="ring-acc/80 size-9 shrink-0 rounded-sm object-cover ring-2" style={{ objectPosition: '50% 22%' }} />
          ) : (
            <Emblem size={34} className="text-acc shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[21px] leading-none font-extrabold tracking-wide text-zinc-50 uppercase italic">
              Spider<span className="text-acc">-</span>Man
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] leading-none font-semibold tracking-[0.14em] text-zinc-400 uppercase">
              <span className="truncate">
                {save.profile.name || 'Spider-Man'} · Lv {save.profile.level}
              </span>
              {!suit && (
                <span className="text-loss flex shrink-0 items-center gap-1">
                  <WifiOff size={11} aria-hidden /> Suit offline
                </span>
              )}
            </div>
          </div>
          <IconBtn label="Dice and saving throws" onClick={() => setDice(true)}>
            <Dices size={21} />
          </IconBtn>
          <IconBtn label={last ? `Undo: ${last.title}` : 'Nothing to undo'} disabled={!save.undo.length} onClick={undo}>
            <Undo2 size={21} />
          </IconBtn>
          <IconBtn label="Settings" onClick={() => go('settings')} active={tab === 'settings'}>
            <Settings size={21} />
          </IconBtn>
        </div>
        <ThresholdStrip hp={save.state.hp.current} max={E.maxHp(save.state, save.rules)} lost={save.state.thresholds} />
        <DefenseStrip
          items={[
            { icon: Shield, label: 'DEF', name: 'DEF Evasion', value: def.ev },
            { icon: ShieldCheck, label: 'S.DEF', name: 'S.DEF Evasion', value: def.ev },
            { icon: Footprints, label: 'SPD', name: 'SPD Evasion', value: def.ev },
            { icon: Eye, label: 'PER', name: 'Passive Perception', value: def.perception },
          ]}
        />
        <div className="from-acc via-acc2/40 h-0.5 bg-linear-to-r to-transparent" />
      </header>

      <div className="space-y-2 px-3 pt-3 empty:hidden">
        {saveError && <div className="rounded-sm bg-red-950 p-3 text-sm text-red-200 ring-1 ring-red-700">{saveError}</div>}
        {warning && (
          <div className="flex items-start gap-2 rounded-sm bg-amber-950 p-3 text-sm text-amber-200 ring-1 ring-amber-700">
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
        <div className="mx-auto grid max-w-md grid-cols-5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)} className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[13px] font-bold tracking-wider uppercase', tab === id ? 'text-acc' : 'text-zinc-500')}>
              {tab === id && <span className="bg-acc absolute inset-x-4 top-0 h-0.5" />}
              <Icon size={22} />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}

function IconBtn({ label, onClick, disabled, active, children }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className={cn('grid size-11 place-items-center rounded-sm active:bg-zinc-800 disabled:opacity-30', active ? 'text-acc' : 'text-zinc-300')}>
      {children}
    </button>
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
      <button type="button" onClick={dismiss} className="w-full rounded-sm bg-red-950 px-3 py-2.5 text-left font-semibold text-red-100 shadow-lg ring-1 ring-red-700">
        {toast.text}
      </button>
    </div>
  )
}

/** Decorative: a red glow, a corner web and halftone dots. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgb(255 46 67 / .09), transparent 60%)' }} />
      <WebPattern size={340} className="absolute top-0 right-0 -scale-x-100 text-zinc-300 opacity-[.06]" />
      <div className="halftone absolute -bottom-14 -left-14 size-80 opacity-[.13] [mask-image:radial-gradient(circle_at_30%_70%,#000,transparent_70%)]" />
    </div>
  )
}
