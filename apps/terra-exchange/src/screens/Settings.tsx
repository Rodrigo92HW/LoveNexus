import { useEffect, useState } from 'react'
import { defaultConfig, newGame } from '../engine/defaults'
import * as E from '../engine/engine'
import type { Asset, Config, Costs, Save } from '../engine/schema'
import { useStore } from '../store'
import { AssetSelect, Avatar, Btn, Card, cn, Field, fmt, Input, num, NumInput, readImage, Section } from '../ui'

/** Edits one non-negative number; keeps the typed text while it is incomplete. */
function CfgNum({ value, onChange, nullable }: { value: number | null; onChange: (v: number | null) => void; nullable?: boolean }) {
  const [s, setS] = useState(value === null ? '' : String(value))
  useEffect(() => {
    // resync only when the value changed elsewhere (e.g. defaults restored)
    if ((s.trim() === '' ? null : num(s)) !== value) setS(value === null ? '' : String(value))
  }, [value])
  return (
    <NumInput
      value={s}
      placeholder={nullable ? 'GM' : ''}
      className="w-24 shrink-0 text-right"
      onChange={(v) => {
        setS(v)
        const n = num(v)
        if (nullable && v.trim() === '') onChange(null)
        else if (Number.isFinite(n) && n >= 0 && n <= E.MAX) onChange(E.r2(n))
      }}
    />
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-sm">{label}</span>
      {children}
    </div>
  )
}

// Gain/loss direction of each event is fixed by its definition, so a value edited to 0 keeps its sign.
const EVENT_SIGN = Object.fromEntries(defaultConfig().events.map((e) => [e.id, Math.sign(e.delta)]))

const COST_LABELS: [keyof Costs, string][] = [
  ['hp', 'Restore 1 HP'],
  ['dr', 'Grant 1 Damage Reduction'],
  ['stage', 'Grant 1 Combat Stage'],
  ['proficiency', 'Grant one Proficiency'],
  ['resistance', 'Grant Resistance to one Type'],
  ['threshold', 'Restore one Threshold'],
  ['movement', 'Restore one Movement Action'],
  ['free', 'Restore one Free Action'],
  ['reaction', 'Restore one Reaction'],
  ['complex', 'Restore one Complex Action'],
  ['power', 'Restore one Power use'],
]

export function Settings() {
  const save = useStore((s) => s.save)
  const setConfig = useStore((s) => s.setConfig)
  const cfg = save.config
  const upd = (patch: Partial<Config>) => setConfig({ ...cfg, ...patch })
  return (
    <>
      <Section title="Manual Market adjustment">
        <MarketAdjust />
      </Section>
      <Section title="The Gambler">
        <div className="flex items-center gap-3">
          {cfg.portrait ? (
            <img src={cfg.portrait} alt="" className="size-16 shrink-0 rounded-full object-cover ring-2 ring-pink-400/50" style={{ objectPosition: '50% 22%' }} />
          ) : (
            <div className="grid size-16 shrink-0 place-items-center rounded-full bg-zinc-800 text-2xl text-pink-400">✦</div>
          )}
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="btn btn-default grid min-h-9 place-items-center text-xs">
              {cfg.portrait ? 'Change portrait' : 'Upload portrait'}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => e.target.files?.[0] && upd({ portrait: await readImage(e.target.files[0], 320) })} />
            </label>
            {cfg.portrait && (
              <Btn tone="ghost" className="min-h-9 text-xs" onClick={() => setConfig({ ...cfg, portrait: undefined })}>
                Remove
              </Btn>
            )}
          </div>
        </div>
        <p className="text-xs text-zinc-500">Shown in the header. Stored only on this device, never in the GitHub repo.</p>
      </Section>
      <p className="text-xs text-zinc-500">Changes apply to future operations only; past transactions keep their values.</p>
      <Section title="Market Event values">
        {cfg.events.map((ev, i) => (
          <Row key={ev.id} label={`${ev.label} (${EVENT_SIGN[ev.id] === -1 ? '−' : '+'})`}>
            {/* magnitude only: the sign is fixed by the event, so no minus key is needed */}
            <CfgNum value={Math.abs(ev.delta)} onChange={(v) => upd({ events: cfg.events.map((e, j) => (j === i ? { ...e, delta: (EVENT_SIGN[e.id] ?? 1) * (v ?? 0) } : e)) })} />
          </Row>
        ))}
        <Row label="Death">
          <span className="w-24 text-right text-sm text-zinc-400">sets 0</span>
        </Row>
      </Section>
      <Section title="Shared Feature costs (C)">
        {COST_LABELS.map(([k, label]) => (
          <Row key={k} label={label}>
            <CfgNum value={cfg.costs[k]} onChange={(v) => upd({ costs: { ...cfg.costs, [k]: v ?? 0 } })} />
          </Row>
        ))}
      </Section>
      <Section title="Pump and Dump costs (C)">
        <Row label="+6 Combat Stages">
          <CfgNum value={cfg.pump.stages} onChange={(v) => upd({ pump: { ...cfg.pump, stages: v ?? 0 } })} />
        </Row>
        <Row label="Double Damage Dice">
          <CfgNum value={cfg.pump.dice} onChange={(v) => upd({ pump: { ...cfg.pump, dice: v ?? 0 } })} />
        </Row>
        <Row label="Advantage on all rolls">
          <CfgNum value={cfg.pump.advantage} onChange={(v) => upd({ pump: { ...cfg.pump, advantage: v ?? 0 } })} />
        </Row>
        <p className="text-xs text-zinc-500">Restore all missing HP uses the shared “Restore 1 HP” cost per HP.</p>
      </Section>
      <Section title="Collateral reference values (C)">
        {cfg.collateral.map((c, i) => (
          <Row key={c.label} label={c.label}>
            <CfgNum nullable value={c.value} onChange={(v) => upd({ collateral: cfg.collateral.map((x, j) => (j === i ? { ...x, value: v } : x)) })} />
          </Row>
        ))}
        <p className="text-xs text-zinc-500">Leave empty for GM discretion.</p>
      </Section>
      <Section title="Rules & display">
        <Toggle label="Margin Call: a successful save raises the target's Market Value by (result − DC)" on={cfg.marginCallMarketRule} set={(v) => upd({ marginCallMarketRule: v })} />
        <Toggle label="Show price charts" on={cfg.showCharts} set={(v) => upd({ showCharts: v })} />
        <Row label="Highlight positions within this many points of liquidation">
          <CfgNum value={cfg.riskPoints} onChange={(v) => upd({ riskPoints: v ?? 0 })} />
        </Row>
        <Row label="Quick trade Margin (% of liquid Capital)">
          <CfgNum value={cfg.quickTrade.marginPct} onChange={(v) => upd({ quickTrade: { ...cfg.quickTrade, marginPct: v ?? 0 } })} />
        </Row>
        <Row label="Quick trade leverage (×)">
          <CfgNum value={cfg.quickTrade.leverage} onChange={(v) => upd({ quickTrade: { ...cfg.quickTrade, leverage: v ?? 0 } })} />
        </Row>
        <Row label="Initial Capital for a new game">
          <CfgNum value={cfg.initialCapital} onChange={(v) => upd({ initialCapital: v ?? 0 })} />
        </Row>
      </Section>
      <Section title={`Assets (${save.state.assets.length})`}>
        <AssetManager />
      </Section>
      <Section title="Save data" open>
        <DataTools />
      </Section>
    </>
  )
}

/** Custom Market changes that the quick event buttons don't cover: any amount, a direct value, and a note. */
function MarketAdjust() {
  const assets = useStore((s) => s.save.state.assets)
  const act = useStore((s) => s.act)
  const [id, setId] = useState('')
  const [amt, setAmt] = useState('')
  const [note, setNote] = useState('')
  const a = assets.find((x) => x.id === id) ?? assets[0]
  const v = num(amt)
  const fire = (change: { delta: number } | { set: number }, label: string) => {
    if (a && act(E.market(a.id, change, label, note.trim()))) {
      setAmt('')
      setNote('')
    }
  }
  return (
    <>
      <Field label="Asset">
        <AssetSelect value={a?.id ?? ''} onChange={setId} assets={assets} />
      </Field>
      <Field label="Amount">
        <div className="flex gap-1.5">
          <NumInput value={amt} onChange={setAmt} placeholder="e.g. 35" />
          <Btn tone="green" className="w-12 shrink-0 text-lg" disabled={!(v > 0)} onClick={() => fire({ delta: v }, 'Custom adjustment')}>
            +
          </Btn>
          <Btn tone="red" className="w-12 shrink-0 text-lg" disabled={!(v > 0)} onClick={() => fire({ delta: -v }, 'Custom adjustment')}>
            −
          </Btn>
          <Btn className="shrink-0" disabled={!(v >= 0)} onClick={() => fire({ set: v }, 'Set value')}>
            Set
          </Btn>
        </div>
      </Field>
      <Field label="Note (optional)">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why the Market moved" />
      </Field>
      <p className="text-xs text-zinc-500">Positions are liquidated immediately if this move wipes them out.</p>
    </>
  )
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => set(!on)} className="flex w-full items-center gap-3 text-left text-sm">
      <span className="flex-1">{label}</span>
      <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-amber-400' : 'bg-zinc-700')}>
        <span className={cn('absolute top-1 size-5 rounded-full bg-white transition-all', on ? 'left-6' : 'left-1')} />
      </span>
    </button>
  )
}

function AssetForm({ asset, onDone }: { asset?: Asset; onDone: () => void }) {
  const act = useStore((s) => s.act)
  const [name, setName] = useState(asset?.name ?? '')
  const [ticker, setTicker] = useState(asset?.ticker ?? '')
  const [icon, setIcon] = useState(asset?.icon ?? '')
  const [initial, setInitial] = useState('100')
  const [self, setSelf] = useState(!!asset?.isGambler)
  const submit = () => {
    const o = { name, ticker, icon: icon || undefined, isGambler: self }
    if (act(asset ? E.editAsset(asset.id, o) : E.addAsset({ ...o, initial: num(initial) }))) onDone()
  }
  return (
    <div className="space-y-2 rounded-lg bg-black/30 p-2">
      <div className="grid grid-cols-3 gap-2">
        <Field label="Name" className="col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Ticker">
          <Input value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase())} maxLength={6} />
        </Field>
      </div>
      <div className="flex items-end gap-2">
        <Avatar a={{ icon, ticker: ticker || '?' }} size={44} />
        <Field label="Icon (emoji/text)" className="flex-1">
          <Input value={icon.startsWith('data:') ? '' : icon} onChange={(e) => setIcon(e.target.value)} maxLength={4} placeholder="optional" />
        </Field>
        <label className="grid h-11 shrink-0 place-items-center rounded-lg bg-zinc-800 px-3 text-sm font-semibold">
          Image
          <input type="file" accept="image/*" className="hidden" onChange={async (e) => e.target.files?.[0] && setIcon(await readImage(e.target.files[0], 96))} />
        </label>
      </div>
      {!asset && (
        <Field label="Initial Market Value">
          <NumInput value={initial} onChange={setInitial} />
        </Field>
      )}
      <Toggle label="This is The Gambler herself (cannot be traded)" on={self} set={setSelf} />
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={onDone}>
          Cancel
        </Btn>
        <Btn tone="gold" onClick={submit}>
          {asset ? 'Save' : 'List asset'}
        </Btn>
      </div>
    </div>
  )
}

function AssetManager() {
  const save = useStore((s) => s.save)
  const act = useStore((s) => s.act)
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <>
      {editing === 'new' ? (
        <AssetForm onDone={() => setEditing(null)} />
      ) : (
        <Btn tone="gold" className="w-full" onClick={() => setEditing('new')}>
          + New asset
        </Btn>
      )}
      {save.state.assets.map((a) => {
        const open = save.state.positions.filter((p) => p.assetId === a.id).length
        return editing === a.id ? (
          <AssetForm key={a.id} asset={a} onDone={() => setEditing(null)} />
        ) : (
          <div key={a.id} className={cn('flex items-center gap-2', a.archived && 'opacity-50')}>
            <Avatar a={a} size={32} />
            <div className="min-w-0 flex-1 text-sm">
              <b>{a.ticker}</b> {a.name}
              <div className="text-xs text-zinc-500">
                MV {fmt(a.value)}
                {open > 0 && ` · ${open} open`}
                {a.archived && ' · archived'}
              </div>
            </div>
            <Btn className="min-h-9 px-2 text-xs" onClick={() => setEditing(a.id)}>
              Edit
            </Btn>
            <Btn className="min-h-9 px-2 text-xs" onClick={() => act(E.archiveAsset(a.id, !a.archived))}>
              {a.archived ? 'Restore' : 'Archive'}
            </Btn>
            <Btn tone="ghost" className="min-h-9 px-2 text-xs text-red-400" disabled={open > 0} onClick={() => act(E.deleteAsset(a.id))}>
              Delete
            </Btn>
          </div>
        )
      })}
      <p className="text-xs text-zinc-500">Assets with open positions cannot be deleted. Deleting is undoable from History.</p>
    </>
  )
}

function DataTools() {
  const save = useStore((s) => s.save)
  const replace = useStore((s) => s.replace)
  const setConfig = useStore((s) => s.setConfig)
  const [incoming, setIncoming] = useState<Save | null>(null)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<'new' | 'defaults' | null>(null)

  const exportSave = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(save)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `terra-exchange-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const summary = (s: Save) => {
    const m = E.money(s.state)
    return `Net Worth ${fmt(m.netWorth)} C · Capital ${fmt(m.capital)} · Debt ${fmt(m.debt)} · ${s.state.positions.length} positions · ${s.state.assets.length} assets · ${s.history.length} transactions · Scene ${s.state.scene}, Session ${s.state.session}`
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="gold" onClick={exportSave}>
          Export JSON
        </Btn>
        <label className="grid min-h-11 place-items-center rounded-lg bg-zinc-800 text-sm font-semibold">
          Import JSON
          <input
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                setIncoming(E.parseSave(await f.text()))
                setError('')
              } catch (x) {
                setIncoming(null)
                setError(E.errorText(x))
              }
            }}
          />
        </label>
      </div>
      {error && <p className="text-sm text-red-400">Import rejected: {error}</p>}
      {incoming && (
        <Card className="space-y-2 outline-2 outline-amber-400/60">
          <p className="text-sm">
            <b>Replace the current save?</b>
          </p>
          <p className="text-xs text-zinc-400">File: {summary(incoming)}</p>
          <p className="text-xs text-zinc-400">Current: {summary(save)}</p>
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setIncoming(null)}>
              Cancel
            </Btn>
            <Btn
              tone="red"
              onClick={() => {
                replace(incoming)
                setIncoming(null)
              }}
            >
              Replace
            </Btn>
          </div>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-2 pt-2">
        <Btn tone="ghost" onClick={() => setConfirm(confirm === 'new' ? null : 'new')}>
          New game
        </Btn>
        <Btn tone="ghost" onClick={() => setConfirm(confirm === 'defaults' ? null : 'defaults')}>
          Default settings
        </Btn>
      </div>
      {confirm === 'new' && (
        <Btn
          tone="red"
          className="w-full"
          onClick={() => {
            replace(newGame(save.config))
            setConfirm(null)
          }}
        >
          Erase all game data and start with {fmt(save.config.initialCapital)} C (settings are kept)
        </Btn>
      )}
      {confirm === 'defaults' && (
        <Btn
          tone="red"
          className="w-full"
          onClick={() => {
            setConfig({ ...defaultConfig(), portrait: save.config.portrait })
            setConfirm(null)
          }}
        >
          Restore all settings to the provisional defaults (game data is kept)
        </Btn>
      )}
      <p className="text-xs text-zinc-500">Everything is saved automatically on this device. Export regularly as a backup.</p>
    </>
  )
}
