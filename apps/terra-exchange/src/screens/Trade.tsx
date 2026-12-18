import { useState } from 'react'
import * as E from '../engine/engine'
import type { Dir } from '../engine/schema'
import { BannerHeader } from '../banners'
import { useStore } from '../store'
import { Avatar, Btn, Card, cn, Exec, Field, fmt, Kv, num, NumInput, Seg, Stepper } from '../ui'

export function Trade() {
  const save = useStore((s) => s.save)
  const preset = useStore((s) => s.tradeAsset)
  const tradable = save.state.assets.filter((a) => !a.archived && !a.isGambler)
  const [assetId, setAssetId] = useState(preset ?? '')
  const [dir, setDir] = useState<Dir>('LONG')
  const [lots, setLots] = useState('10')
  const [margin, setMargin] = useState('')
  const a = tradable.find((x) => x.id === assetId) ?? tradable[0]
  const capital = save.state.capital
  const L = num(lots)
  const M = num(margin)
  const valid = a && Number.isInteger(L) && L > 0 && M > 0

  if (!a) return <Card>No tradable assets. Add one in Settings.</Card>

  const distance = valid ? M / L : 0 // adverse points to liquidation at entry
  const liq = valid ? E.liquidationPrice(dir, a.value, M, L) : 0
  // smallest single configured event that would wipe out this position
  const adverse = save.config.events.filter((e) => (dir === 'LONG' ? e.delta < 0 : e.delta > 0)).sort((x, y) => Math.abs(x.delta) - Math.abs(y.delta))
  const killer = adverse.find((e) => Math.abs(e.delta) >= distance)
  const unreachable = dir === 'LONG' && liq < 0

  return (
    <>
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1">
        {tradable.map((x) => (
          <button
            type="button"
            key={x.id}
            onClick={() => setAssetId(x.id)}
            className={cn('flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 ring-1', x.id === a.id ? 'bg-amber-400/10 ring-amber-400' : 'bg-zinc-900 ring-zinc-800')}
          >
            <Avatar a={x} size={28} />
            <span className="text-sm font-bold">{x.ticker}</span>
            <span className="text-sm text-zinc-400">{fmt(x.value)}</span>
          </button>
        ))}
      </div>

      <Card className="space-y-3">
        <div className="-mx-3 -mt-3 overflow-hidden rounded-t-lg">
          <BannerHeader assetId={a.id} className="flex min-h-16 items-end justify-between p-3">
            <span className="text-lg font-bold">{a.name}</span>
            <span className="text-sm text-zinc-300">
              Entry at <b className="font-mono text-lg text-zinc-100">{fmt(a.value)}</b>
            </span>
          </BannerHeader>
        </div>
        <Seg
          value={dir}
          onChange={setDir}
          options={[
            { value: 'LONG', label: 'LONG ▲ bet it rises', active: 'bg-emerald-500 text-black' },
            { value: 'SHORT', label: 'SHORT ▼ bet it falls', active: 'bg-red-500 text-white' },
          ]}
        />
        <Field label="Lots (each = 100 C exposure, 1 C per Market point)">
          <Stepper value={lots} onChange={setLots} min={1} />
        </Field>
        <div className="flex gap-1">
          {[1, 5, 10, 50, 100].map((n) => (
            <Btn key={n} className="min-h-9 flex-1 text-xs" onClick={() => setLots(String(n))}>
              {n}
            </Btn>
          ))}
        </div>
        <Field label={`Margin (liquid Capital ${fmt(capital)} C)`}>
          <NumInput value={margin} onChange={setMargin} placeholder="Capital to commit" />
        </Field>
        <div className="flex gap-1">
          {[0.1, 0.25, 0.5, 1].map((k) => (
            <Btn key={k} className="min-h-9 flex-1 text-xs" disabled={capital <= 0} onClick={() => setMargin(String(E.r2(capital * k)))}>
              {k === 1 ? 'Max' : `${k * 100}%`}
            </Btn>
          ))}
        </div>
      </Card>

      {valid && (
        <Card className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <Kv k="Exposure" v={`${fmt(E.exposure(L))} C`} />
            <Kv k="Leverage" v={`×${fmt(E.leverage(L, M))}`} className="text-amber-400" />
            <Kv k="Liq. price" v={unreachable ? 'none' : fmt(liq)} className="text-red-400" />
            <Kv k="Per point ▲" v={`${dir === 'LONG' ? '+' : '−'}${fmt(L)} C`} className={dir === 'LONG' ? 'text-emerald-400' : 'text-red-400'} />
            <Kv k="Per point ▼" v={`${dir === 'LONG' ? '−' : '+'}${fmt(L)} C`} className={dir === 'LONG' ? 'text-red-400' : 'text-emerald-400'} />
            <Kv k="Capital after" v={`${fmt(E.r2(capital - M))} C`} className={M > capital ? 'text-red-400' : 'text-amber-400'} />
          </div>
          {unreachable ? (
            <p className="text-sm text-zinc-400">Market Value cannot fall below 0, so falling prices alone can never liquidate this position.</p>
          ) : (
            <p className={cn('rounded-lg p-2 text-sm', distance <= save.config.riskPoints ? 'bg-red-500/15 text-red-300' : 'bg-zinc-800 text-zinc-300')}>
              Liquidated after a move of <b>{fmt(E.r2(distance))}</b> points {dir === 'LONG' ? 'down' : 'up'}
              {killer ? (
                <>
                  {' '}
                  — a single <b>{killer.label}</b> ({E.signed(killer.delta)}) is enough.
                </>
              ) : (
                '.'
              )}
              {distance <= save.config.riskPoints && ' Extreme risk.'}
            </p>
          )}
        </Card>
      )}

      <Exec
        cmd={valid ? E.openPosition({ assetId: a.id, dir, lots: L, margin: M }) : null}
        label={`Open ${dir} ${valid ? L : ''} × ${a.ticker}`}
        tone={dir === 'LONG' ? 'green' : 'red'}
        showLines={false}
        onDone={() => setMargin('')}
      />
    </>
  )
}
