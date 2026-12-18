import { useState } from 'react'
import * as E from '../engine/engine'
import type { Asset, Position } from '../engine/schema'
import { BannerHeader } from '../banners'
import { useStore } from '../store'
import { Avatar, Btn, Card, cn, Exec, fmt, Kv, num, NumInput, Seg, Section, signed, tone } from '../ui'

type Sort = 'risk' | 'pl' | 'size' | 'new'

export function Portfolio() {
  const save = useStore((s) => s.save)
  const go = useStore((s) => s.go)
  const [assetF, setAssetF] = useState('')
  const [dirF, setDirF] = useState<'ALL' | 'LONG' | 'SHORT'>('ALL')
  const [sort, setSort] = useState<Sort>('risk')
  const { positions, assets } = save.state
  const byId = new Map(assets.map((a) => [a.id, a]))
  const held = assets.filter((a) => positions.some((p) => p.assetId === a.id))
  const rows = positions
    .map((p) => ({ p, a: byId.get(p.assetId)!, m: E.metrics(p, byId.get(p.assetId)!.value) }))
    .filter((r) => (!assetF || r.p.assetId === assetF) && (dirF === 'ALL' || r.p.dir === dirF))
    .sort((x, y) => (sort === 'risk' ? x.m.distance - y.m.distance : sort === 'pl' ? y.m.pl - x.m.pl : sort === 'size' ? y.m.exposure - x.m.exposure : y.p.openedAt - x.p.openedAt))

  if (!positions.length)
    return (
      <Card className="space-y-3 text-center text-zinc-400">
        <p>No open positions.</p>
        <p className="text-sm italic">“Have fun staying poor.”</p>
        <Btn tone="gold" className="w-full" onClick={() => go('trade')}>
          Open a trade
        </Btn>
      </Card>
    )

  const filteredAsset = assetF && byId.get(assetF)
  return (
    <>
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3">
        {[{ id: '', ticker: 'All' }, ...held].map((a) => (
          <button type="button" key={a.id} onClick={() => setAssetF(a.id)} className={cn('min-h-9 shrink-0 rounded-full px-3 text-sm font-semibold ring-1', assetF === a.id ? 'bg-amber-400 text-black ring-amber-400' : 'bg-zinc-900 text-zinc-300 ring-zinc-800')}>
            {a.ticker}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Seg value={dirF} onChange={setDirF} options={[{ value: 'ALL', label: 'All' }, { value: 'LONG', label: 'L' }, { value: 'SHORT', label: 'S' }]} />
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-11 rounded-lg bg-zinc-950 px-2 text-sm ring-1 ring-zinc-800">
          <option value="risk">Sort: closest to liquidation</option>
          <option value="pl">Sort: P/L</option>
          <option value="size">Sort: exposure</option>
          <option value="new">Sort: newest</option>
        </select>
      </div>

      {rows.map((r) => (
        <PositionCard key={r.p.id} {...r} />
      ))}

      {filteredAsset && (
        <Section title={`Close all ${filteredAsset.ticker} positions`}>
          <Exec cmd={E.closeAsset(filteredAsset.id)} label={`Close all ${filteredAsset.ticker}`} tone="red" />
        </Section>
      )}
      <Section title={`Liquidate entire portfolio (${positions.length})`}>
        <Exec cmd={E.closeAll()} label="Liquidate everything" tone="red" />
      </Section>
    </>
  )
}

function PositionCard({ p, a, m }: { p: Position; a: Asset; m: ReturnType<typeof E.metrics> }) {
  const risk = useStore((s) => s.save.config.riskPoints)
  const [close, setClose] = useState('')
  const k = num(close)
  const near = m.distance <= risk
  const pick = (f: number) => setClose(String(Math.min(p.lots, Math.max(1, Math.round(p.lots * f)))))
  return (
    <Card className={cn('space-y-3', near && 'outline-2 outline-red-500/70')}>
      <div className="-mx-3 -mt-3 overflow-hidden rounded-t-lg">
      <BannerHeader assetId={a.id} className="flex items-center gap-2 p-3">
        <Avatar a={a} size={32} />
        <div className="flex-1">
          <div className="font-bold">
            {a.ticker}{' '}
            <span className={cn('rounded px-1.5 py-0.5 text-xs', p.dir === 'LONG' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300')}>{p.dir}</span>{' '}
            <span className="text-sm text-zinc-400">
              {p.lots} lots · ×{fmt(m.leverage)}
            </span>
          </div>
          {near && <div className="text-xs font-semibold text-red-400">⚠ {fmt(E.r2(m.distance))} points from liquidation</div>}
        </div>
        <div className="text-right">
          <div className={cn('text-lg font-bold', tone(m.pl))}>{signed(m.pl)} C</div>
          <div className={cn('text-xs', tone(m.pl))}>{signed(E.r2(m.roe))}%</div>
        </div>
      </BannerHeader>
      </div>
      <div className="grid grid-cols-4 gap-2 text-sm">
        <Kv k="Entry" v={fmt(p.entry)} />
        <Kv k="Now" v={fmt(a.value)} className={tone(E.sign(p.dir) * (a.value - p.entry))} />
        <Kv k="Liq." v={m.liqReachable ? fmt(E.r2(m.liq)) : 'none'} className="text-red-400" />
        <Kv k="Per pt" v={`${fmt(p.lots)} C`} />
        <Kv k="Margin" v={fmt(p.margin)} />
        <Kv k="Exposure" v={fmt(m.exposure)} />
        <Kv k="Value" v={fmt(m.value)} className="text-amber-400" />
        <Kv k="Opened" v={new Date(p.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} className="font-normal text-zinc-400" />
      </div>
      <div className="flex gap-1">
        <Btn className="min-h-9 flex-1 px-1 text-xs" onClick={() => setClose('1')}>
          1
        </Btn>
        {[0.25, 0.5, 0.75].map((f) => (
          <Btn key={f} className="min-h-9 flex-1 px-1 text-xs" onClick={() => pick(f)}>
            {f * 100}%
          </Btn>
        ))}
        <Btn className="min-h-9 flex-1 px-1 text-xs" onClick={() => setClose(String(p.lots))}>
          All
        </Btn>
        <NumInput inputMode="numeric" value={close} onChange={setClose} placeholder="lots" className="h-9 w-16 shrink-0 text-center text-sm" />
      </div>
      {close !== '' && <Exec cmd={E.closePosition(p.id, k)} label={`Close ${Number.isFinite(k) ? k : ''} of ${p.lots} lots`} tone="gold" onDone={() => setClose('')} />}
    </Card>
  )
}
