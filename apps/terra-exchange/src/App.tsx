import { ArrowLeftRight, Briefcase, CandlestickChart, ScrollText, Settings as Gear, Sparkles, Undo2 } from 'lucide-react'
import { useEffect } from 'react'
import * as E from './engine/engine'
import { Features } from './screens/Features'
import { History } from './screens/History'
import { Market } from './screens/Market'
import { Portfolio } from './screens/Portfolio'
import { Settings } from './screens/Settings'
import { Trade } from './screens/Trade'
import { type Tab, useStore } from './store'
import { Btn, Chain, cn, fmt } from './ui'

const TABS = [
  { id: 'market', label: 'Market', icon: CandlestickChart },
  { id: 'trade', label: 'Trade', icon: ArrowLeftRight },
  { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
  { id: 'features', label: 'Features', icon: Sparkles },
  { id: 'history', label: 'History', icon: ScrollText },
] as const

const SCREENS: Record<Tab, () => React.JSX.Element> = { market: Market, trade: Trade, portfolio: Portfolio, features: Features, history: History, settings: Settings }

function Summary() {
  const m = E.money(useStore((s) => s.save.state))
  const stat = (label: string, value: number, cls: string, right = false) => (
    <div className={right ? 'text-right' : ''}>
      <div className="label">{label}</div>
      <div className={cn('font-mono text-[15px] font-bold', cls)}>{fmt(value)}</div>
    </div>
  )
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-1.5 pb-2.5">
      <div className="col-span-2">
        <div className="label">Net Worth</div>
        <div className={cn('font-mono text-[26px] leading-tight font-bold', m.netWorth < 0 ? 'text-red-400' : 'text-zinc-50')}>
          {fmt(m.netWorth)}
          <span className="ml-1.5 text-base text-zinc-500">C</span>
        </div>
      </div>
      {stat(m.netWorth < 0 ? 'Debt if closed' : 'Avail. if closed', Math.abs(m.netWorth), m.netWorth < 0 ? 'text-red-400' : 'text-zinc-300', true)}
      {stat('Capital', m.capital, 'text-amber-400')}
      {stat('Positions', m.positions, 'text-zinc-100')}
      {stat('Debt', m.debt, m.debt > 0 ? 'text-red-400' : 'text-zinc-500', true)}
    </div>
  )
}

/** Shown only when something needs attention: a rejected action, a liquidation or a bankruptcy. Tap to dismiss. */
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
    <div className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md px-3">
      <button type="button" onClick={dismiss} className="w-full rounded-lg bg-red-950 px-3 py-2.5 text-left text-[15px] font-semibold text-red-100 shadow-lg ring-1 ring-red-700">
        {toast.text}
      </button>
    </div>
  )
}

export default function App() {
  const tab = useStore((s) => s.tab)
  const go = useStore((s) => s.go)
  const undo = useStore((s) => s.undo)
  const save = useStore((s) => s.save)
  const warning = useStore((s) => s.warning)
  const saveError = useStore((s) => s.saveError)
  const m = E.money(save.state)
  const Screen = SCREENS[tab]
  useEffect(() => {
    window.scrollTo(0, 0) // block body: Chrome's scrollTo now returns a Promise, which React would call as a cleanup
  }, [tab])

  return (
    <div className="mx-auto min-h-dvh max-w-md pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <header className="sticky top-0 z-20 bg-zinc-950/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="px-3">
          <div className="flex h-12 items-center gap-2">
            {save.config.portrait && <img src={save.config.portrait} alt="The Gambler" className="size-9 shrink-0 rounded-full object-cover ring-2 ring-pink-400/50" style={{ objectPosition: '50% 22%' }} />}
            <div className="font-display flex-1 text-[12px] font-bold tracking-[0.16em]">
              <span className="text-zinc-50">TERRA</span> <span className="text-pink-400">✦</span> <span className="text-zinc-400">EXCHANGE</span>
            </div>
            <span className="font-mono text-[11px] text-zinc-500">
              Sc{save.state.scene}·Ss{save.state.session}
            </span>
            <button type="button" aria-label="Undo last operation" disabled={!save.undo.length} onClick={undo} className="grid size-11 place-items-center rounded-lg text-zinc-300 active:bg-zinc-800 disabled:opacity-30">
              <Undo2 size={20} />
            </button>
            <button type="button" aria-label="Settings" onClick={() => go('settings')} className={cn('grid size-11 place-items-center rounded-lg active:bg-zinc-800', tab === 'settings' ? 'text-amber-400' : 'text-zinc-300')}>
              <Gear size={20} />
            </button>
          </div>
          <Summary />
        </div>
        <Chain className="text-zinc-600" />
      </header>

      <div className="space-y-2 px-3 pt-3 empty:hidden">
        {saveError && <div className="rounded-lg bg-red-950 p-3 text-sm text-red-200 ring-1 ring-red-700">{saveError}</div>}
        {warning && (
          <div className="flex items-start gap-2 rounded-lg bg-amber-950 p-3 text-sm text-amber-200 ring-1 ring-amber-700">
            <span className="flex-1">{warning}</span>
            <button type="button" className="font-semibold" onClick={() => useStore.setState({ warning: null })}>
              OK
            </button>
          </div>
        )}
        {save.state.bankrupt ? (
          <div className="flex items-center gap-2 rounded-lg bg-red-950 p-3 text-sm text-red-100 ring-1 ring-red-600">
            <span className="flex-1">
              <b>BANKRUPT.</b> {fmt(save.state.debt)} C of Debt must be covered with Collateral.
              <span className="block text-xs text-red-300/80 italic">“Sacrifice something. It’ll moon later.”</span>
            </span>
            {tab !== 'features' && (
              <Btn tone="red" className="shrink-0" onClick={() => go('features')}>
                Collateral
              </Btn>
            )}
          </div>
        ) : (
          m.netWorth < 0 && (
            <div className="rounded-lg bg-red-950/70 p-3 text-sm text-red-200 ring-1 ring-red-800">
              <b>INSOLVENT.</b> Net Worth {fmt(m.netWorth)} C. She can keep trading; at End Scene every position is liquidated. <i className="text-red-300/80">Diamond hands.</i>
            </div>
          )
        )}
      </div>

      <main className="space-y-3 p-3">
        <Screen />
      </main>

      <datalist id="creatures">
        {save.state.assets.map((a) => (
          <option key={a.id} value={a.name} />
        ))}
      </datalist>

      <Alert />

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} onClick={() => go(id)} className={cn('relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-bold tracking-wider uppercase', tab === id ? 'text-amber-400' : 'text-zinc-500')}>
              {tab === id && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-amber-400" />}
              <Icon size={22} />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
