import { useState } from 'react'
import * as E from '../engine/engine'
import type { Asset, Dir } from '../engine/schema'
import { BannerHeader, bannerRing } from '../banners'
import { useStore } from '../store'
import { Avatar, Btn, Card, cn, Exec, fmt, Section, signed, Spark, tone } from '../ui'

export function Market() {
  const assets = useStore((s) => s.save.state.assets)
  const go = useStore((s) => s.go)
  const [sel, setSel] = useState<string | null>(null)
  const row = (a: Asset) => <AssetRow key={a.id} a={a} open={sel === a.id} toggle={() => setSel(sel === a.id ? null : a.id)} />
  const archived = assets.filter((a) => a.archived)
  return (
    <>
      <div className="space-y-2">{assets.filter((a) => !a.archived).map(row)}</div>
      {archived.length > 0 && <Section title={`Archived (${archived.length})`}>{archived.map(row)}</Section>}
      <Btn tone="ghost" className="w-full" onClick={() => go('settings')}>
        + Add or edit assets
      </Btn>
      <SceneControls />
    </>
  )
}

function AssetRow({ a, open, toggle }: { a: Asset; open: boolean; toggle: () => void }) {
  const positions = useStore((s) => s.save.state.positions.filter((p) => p.assetId === a.id).length)
  const charts = useStore((s) => s.save.config.showCharts)
  const last = a.history.length > 1 ? E.r2(a.value - a.history.at(-2)!) : 0
  const vsInitial = a.initial > 0 ? ((a.value - a.initial) / a.initial) * 100 : 0
  return (
    <div className={cn('overflow-hidden rounded-lg bg-zinc-900 ring-1', open ? cn('ring-2', bannerRing(a.id)) : 'ring-zinc-800')}>
      <button type="button" onClick={toggle} className="block w-full text-left">
        <BannerHeader assetId={a.id} className="flex min-h-19 items-center gap-3 p-3">
        <Avatar a={a} />
        <div className="min-w-0 flex-1">
          <div className="font-mono font-bold tracking-wide">
            {a.ticker}
            {a.isGambler && <span className="ml-1 text-xs text-amber-400">★ self</span>}
          </div>
          <div className="truncate text-sm text-zinc-400">
            {a.name}
            {positions > 0 && <span className="text-amber-400"> · {positions} pos</span>}
          </div>
        </div>
        {charts && <Spark data={a.history} />}
        <div className="w-24 text-right">
          <div className={cn('font-mono text-lg font-bold', a.value === 0 && 'text-red-400')}>{fmt(a.value)}</div>
          <div className={cn('font-mono text-[11px]', tone(last))}>
            {signed(last)} <span className={tone(vsInitial)}>({signed(E.r2(vsInitial))}%)</span>
          </div>
        </div>
        </BannerHeader>
      </button>
      {open && <EventPanel a={a} />}
    </div>
  )
}

function EventPanel({ a }: { a: Asset }) {
  const events = useStore((s) => s.save.config.events)
  const charts = useStore((s) => s.save.config.showCharts)
  const act = useStore((s) => s.act)
  // custom amounts, set value and notes live in Settings → Manual Market adjustment
  const fire = (change: { delta: number } | { set: number }, label: string) => act(E.market(a.id, change, label))
  const ev = (label: string, delta: number, onClick: () => void, key: string) => (
    <button
      type="button"
      key={key}
      onClick={onClick}
      className={cn(
        'flex min-h-11 w-full items-center justify-between gap-1 rounded-md px-2.5 text-left text-[15px] leading-tight font-semibold',
        delta >= 0 ? 'bg-emerald-500/10 text-emerald-300 active:bg-emerald-500/30' : 'bg-red-500/10 text-red-300 active:bg-red-500/30',
      )}
    >
      <span>{label}</span>
      <b className="font-mono text-[14px]">{key === 'death' ? '→0' : signed(delta)}</b>
    </button>
  )
  return (
    <div className="space-y-3 border-t border-zinc-800 p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">{events.filter((e) => e.delta >= 0).map((e) => ev(e.label, e.delta, () => fire({ delta: e.delta }, e.label), e.id))}</div>
        <div className="space-y-1.5">
          {events.filter((e) => e.delta < 0).map((e) => ev(e.label, e.delta, () => fire({ delta: e.delta }, e.label), e.id))}
          {ev('Death', -1, () => fire({ set: 0 }, 'Death'), 'death')}
        </div>
      </div>
      {charts && a.history.length > 1 && (
        <div className="rounded-lg bg-black/40 p-2">
          <Spark data={a.history} w={340} h={64} />
          <div className="mt-1 flex justify-between font-mono text-[11px] text-zinc-500">
            <span>Low {fmt(Math.min(...a.history))}</span>
            <span>Initial {fmt(a.initial)}</span>
            <span>High {fmt(Math.max(...a.history))}</span>
          </div>
        </div>
      )}
      {!a.isGambler && !a.archived && <QuickTrade a={a} />}
    </div>
  )
}

function QuickTrade({ a }: { a: Asset }) {
  const capital = useStore((s) => s.save.state.capital)
  const q = useStore((s) => s.save.config.quickTrade)
  const act = useStore((s) => s.act)
  const go = useStore((s) => s.go)
  const { margin, lots } = E.quickSize(capital, q.marginPct, q.leverage)
  const ok = lots > 0 && margin > 0
  const open = (dir: Dir) => act(E.openPosition({ assetId: a.id, dir, lots, margin }))
  return (
    <div className="space-y-2 rounded-lg bg-black/40 p-2">
      <div className="flex flex-wrap justify-between gap-x-2 text-xs">
        <span className="label">
          Quick trade · {fmt(q.marginPct)}% · ×{fmt(q.leverage)}
        </span>
        <span className="font-mono text-zinc-400">{ok ? `${lots} lots · ${fmt(margin)} C · liq. after ${fmt(E.r2(margin / lots))} pts` : 'Not enough Capital for 1 lot'}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="green" disabled={!ok} onClick={() => open('LONG')}>
          LONG ▲
        </Btn>
        <Btn tone="red" disabled={!ok} onClick={() => open('SHORT')}>
          SHORT ▼
        </Btn>
      </div>
      <Btn tone="ghost" className="min-h-9 w-full text-xs" onClick={() => go('trade', a.id)}>
        Custom size for {a.ticker}…
      </Btn>
    </div>
  )
}

function SceneControls() {
  const state = useStore((s) => s.save.state)
  const [pending, setPending] = useState<'scene' | 'session' | null>(null)
  const insolvent = E.money(state).netWorth < 0
  return (
    <Card className="space-y-2">
      <div className="text-sm text-zinc-400">
        Scene <b className="text-zinc-100">{state.scene}</b> · Session <b className="text-zinc-100">{state.session}</b>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone={pending === 'scene' ? 'gold' : 'default'} onClick={() => setPending(pending === 'scene' ? null : 'scene')}>
          End Scene
        </Btn>
        <Btn tone={pending === 'session' ? 'gold' : 'default'} onClick={() => setPending(pending === 'session' ? null : 'session')}>
          New Session
        </Btn>
      </div>
      {pending === 'scene' && insolvent && <p className="text-sm text-red-400">Net Worth is negative: every open position will be liquidated and remaining Debt must be covered with Collateral.</p>}
      {pending && <Exec cmd={pending === 'scene' ? E.endScene() : E.newSession()} label={pending === 'scene' ? `Confirm End Scene ${state.scene}` : `Start Session ${state.session + 1}`} tone={pending === 'scene' && insolvent ? 'red' : 'gold'} onDone={() => setPending(null)} />}
    </Card>
  )
}
