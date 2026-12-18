import { signed } from '@shared/journal'
import { Btn, cn, ConfirmBtn, Input, Panel, Seg, Sheet } from '@shared/ui'
import { Bookmark, Footprints, Gem, Heart, type LucideIcon, Shield, ShieldCheck, Swords, Undo2, Zap } from 'lucide-react'
import { useState } from 'react'
import * as E from '../engine'
import { FEATURES, type FeatureDef, feature, GROUP_NAME, roman } from '../features'
import { TierBadge } from '../FeatureCard'
import { type Allocation, LABEL, type Power, type Save, STATS, type Stat } from '../schema'
import * as S from '../stones'
import { useStore } from '../store'

const STAT_ICON: Record<Stat, LucideIcon> = { hp: Heart, atk: Swords, def: Shield, spatk: Zap, spdef: ShieldCheck, spd: Footprints }
const MODE_TEXT: Record<S.Mode, string> = { combat: 'In combat', outside: 'Out of combat', allocate: 'Allocate' }

/** Stones of one pool: filled diamonds, or a compact counter when there are many. */
export function Gems({ used, total }: { used: number; total: number }) {
  const n = Math.max(used, total)
  if (n > 16) return <div className="font-mono text-[14px] text-zinc-400">◆ {used} of {total}</div>
  return (
    <div className="my-1 flex flex-wrap gap-1" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={cn('size-2.5 rotate-45', i < used ? (i < total ? 'bg-acc' : 'bg-loss') : 'ring-1 ring-zinc-600')} />
      ))}
    </div>
  )
}

/** Stones on one destination, committed versus pending: kept, added (green) and removed (hollow red). */
function StoneDots({ from, to }: { from: number; to: number }) {
  if (Math.max(from, to) > 10) return <span className="font-mono text-[15px] font-bold">{from === to ? `◆ ${to}` : `◆ ${from} → ${to}`}</span>
  const kept = Math.min(from, to)
  return (
    <span className="flex flex-wrap gap-1" aria-hidden>
      {Array.from({ length: kept }, (_, i) => <span key={`k${i}`} className="bg-acc size-2.5 rotate-45" />)}
      {Array.from({ length: Math.max(0, to - from) }, (_, i) => <span key={`a${i}`} className="bg-gain size-2.5 rotate-45" />)}
      {Array.from({ length: Math.max(0, from - to) }, (_, i) => <span key={`r${i}`} className="ring-loss size-2.5 rotate-45 ring-1" />)}
    </span>
  )
}

export function StonesScreen() {
  const save = useStore((s) => s.save)
  const pending = useStore((s) => s.pending)
  const mode = useStore((s) => s.mode)
  const setMode = useStore((s) => s.setMode)
  const undo = useStore((s) => s.undo)
  const [review, setReview] = useState(false)
  const { state: s, profile: p, rules: r } = save
  const res = S.reserves(p, r)
  const to = pending ?? s.alloc
  const previewing = pending !== null && !S.sameAllocation(pending, s.alloc)
  const check = S.check(s.alloc, to, mode, res, r, s.outOfCombatUsed)
  const free = S.unassigned(to, res)
  const lastIsStones = save.history.at(-1)?.kind === 'stones' && save.undo.length > 0

  return (
    <>
      <Panel title="Redistribute" icon={Gem}>
        <Seg label="Mode" value={mode} onChange={setMode} options={(['combat', 'outside', 'allocate'] as const).map((m) => ({ value: m, label: MODE_TEXT[m] }))} />
        <p className="text-[15px] leading-snug text-zinc-300">
          {mode === 'combat' && (
            <>
              <b>Complex Action.</b> Move up to <b>{res.mobility}</b> Stones (Mobility), shared by both pools.
            </>
          )}
          {mode === 'outside' && (
            <>
              <b>Free Action.</b> Move up to <b>{check.limit}</b> Stones (Mobility × {r.outOfCombatFactor}), once per {r.recovery === 'scene' ? 'Scene or Rest' : 'Rest'}.{' '}
              <b className={s.outOfCombatUsed ? 'text-loss' : 'text-gain'}>{s.outOfCombatUsed ? 'Used.' : 'Available.'}</b>
            </>
          )}
          {mode === 'allocate' && (
            <>
              <b>Level-ups, new Stones and setup.</b> No limit and not a redistribution. Use it to place new Stones or resolve an over-assigned pool.
            </>
          )}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {(['stat', 'power'] as const).map((pool) => (
            <div key={pool}>
              <div className="label">{S.POOL_NAME[pool]}</div>
              <Gems used={S.assigned(to)[pool]} total={res[pool]} />
              <div className={cn('text-[15px] font-semibold', free[pool] < 0 ? 'text-loss' : free[pool] > 0 ? 'text-gain' : 'text-zinc-500')}>{free[pool] < 0 ? `${-free[pool]} over the limit` : `${free[pool]} unassigned`}</div>
            </div>
          ))}
        </div>
        <Btn tone="ghost" className="flex w-full items-center justify-center gap-1.5" disabled={!lastIsStones} onClick={undo}>
          <Undo2 size={17} /> Undo last redistribution
        </Btn>
      </Panel>

      <Presets save={save} to={to} />

      <Panel title="Stat Stones" icon={Swords}>
        <div className="grid grid-cols-2 gap-2">
          {STATS.map((t) => (
            <StatCard key={t} t={t} save={save} to={to} canAdd={free.stat > 0} />
          ))}
        </div>
      </Panel>

      <Panel title="Power Stones" icon={Zap} bodyClass="space-y-4 p-3">
        {(['neighbor', 'web', 'suit'] as const).map((g) => (
          <div key={g} className="space-y-1.5">
            <div className="label">{GROUP_NAME[g]}</div>
            {FEATURES.filter((f) => f.group === g && f.investable).map((f) => (
              <PowerRow key={f.id} f={f} save={save} to={to} canAdd={free.power > 0} />
            ))}
          </div>
        ))}
        <p className="text-[13px] text-zinc-500">K.A.R.E.N. takes no Power Stones. Web maneuvers and Webbing formulations unlock through their parent Feature’s Tier.</p>
      </Panel>

      {previewing && (
        <>
          <div className="h-16" />
          <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-md px-2 pb-2">
            <button type="button" onClick={() => setReview(true)} className={cn('chamfer flex w-full items-center gap-3 px-3 py-2.5 text-left shadow-lg [--c:10px]', check.problems.length ? 'bg-amber-950 ring-1 ring-amber-700' : 'bg-zinc-800')}>
              <span className="flex-1">
                <span className="block text-[16px] font-bold uppercase">{check.problems.length ? 'Cannot confirm yet' : 'Ready to confirm'}</span>
                <span className="block text-[14px] text-zinc-300">{mode === 'allocate' ? 'Allocation: no limit' : `Moves ${S.totalCost(check.cost)} of ${check.limit} Stones`}</span>
              </span>
              <span className="btn btn-acc grid place-items-center">Review</span>
            </button>
          </div>
        </>
      )}
      <Sheet open={review && previewing} onClose={() => setReview(false)} title="Preview">
        <PreviewDetails save={save} to={to} check={check} onDone={() => setReview(false)} />
      </Sheet>
    </>
  )
}

function StatCard({ t, save, to, canAdd }: { t: Stat; save: Save; to: Allocation; canAdd: boolean }) {
  const bump = useStore((s) => s.bump)
  const { state: s, profile: p, rules: r } = save
  const Icon = STAT_ICON[t]
  const n = to.stat[t]
  return (
    <div className="chamfer space-y-1.5 bg-black p-2.5 [--c:9px]">
      <div className="flex items-center gap-1.5">
        <Icon size={16} className="text-acc" aria-hidden />
        <span className="flex-1 font-bold">{LABEL[t]}</span>
        <span className="font-mono text-[13px] text-zinc-500">base {p.base[t]}</span>
      </div>
      <div className="flex min-h-5 items-center">
        <StoneDots from={s.alloc.stat[t]} to={n} />
      </div>
      <div className={cn('font-mono text-[15px] font-bold', n ? 'text-gain' : 'text-zinc-500')}>{t === 'hp' ? `+${n * r.hpPerStone} Max HP` : `${signed(n)} CS`}</div>
      <div className="grid grid-cols-2 gap-1">
        <Btn className="px-0 text-lg" aria-label={`Remove a Stat Stone from ${LABEL[t]}`} disabled={n === 0} onClick={() => bump('stat', t, -1)}>
          −
        </Btn>
        <Btn className="px-0 text-lg" aria-label={`Add a Stat Stone to ${LABEL[t]}`} disabled={!canAdd} onClick={() => bump('stat', t, 1)}>
          +
        </Btn>
      </div>
    </div>
  )
}

function PowerRow({ f, save, to, canAdd }: { f: FeatureDef; save: Save; to: Allocation; canAdd: boolean }) {
  const bump = useStore((s) => s.bump)
  const id = f.id as Power
  const from = save.state.alloc.power[id]
  const tier = to.power[id]
  const next = E.nextUpgrade(f, tier)
  return (
    <details className={cn('group chamfer bg-black [--c:9px]', f.tech && !E.suitOn(save.state) && 'opacity-75')}>
      <summary className="flex cursor-pointer list-none items-center gap-2 p-2">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-bold uppercase">{f.name}</span>
            <TierBadge tier={tier} className={cn(tier !== from && (tier > from ? 'text-gain ring-gain/50' : 'text-loss ring-loss/50'))} />
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">{next ? `Tier ${roman(next.upgrade.tier)} in ${next.stones}: ${next.upgrade.name}` : 'All upgrades; numbers keep scaling'}</span>
          <span className="mt-1 flex min-h-3 items-center">
            <StoneDots from={from} to={tier} />
          </span>
        </span>
        <Btn className="w-11 shrink-0 px-0 text-lg" aria-label={`Remove a Power Stone from ${f.name}`} disabled={tier === 0} onClick={(e) => (e.preventDefault(), bump('power', id, -1))}>
          −
        </Btn>
        <Btn className="w-11 shrink-0 px-0 text-lg" aria-label={`Add a Power Stone to ${f.name}`} disabled={!canAdd} onClick={(e) => (e.preventDefault(), bump('power', id, 1))}>
          +
        </Btn>
      </summary>
      <ol className="space-y-1 border-t border-zinc-800 p-2">
        {f.upgrades.map((u) => (
          <li key={u.tier + u.name} className={cn('text-[14px] leading-snug whitespace-pre-line', u.tier <= tier ? 'text-zinc-200' : 'text-zinc-500')}>
            <b className="font-mono">{roman(u.tier)}</b> <b className="uppercase">{u.name}</b>: {u.text}
          </li>
        ))}
      </ol>
    </details>
  )
}

function Presets({ save, to }: { save: Save; to: Allocation }) {
  const act = useStore((s) => s.act)
  const setPending = useStore((s) => s.setPending)
  const [name, setName] = useState('')
  const presets = save.state.presets
  return (
    <Panel title="Presets" icon={Bookmark}>
      {presets.length === 0 && <p className="text-[15px] text-zinc-400">Save a whole distribution as a build. Applying one only loads it into the preview: it still follows the redistribution rules.</p>}
      {presets.map((x) => (
        <div key={x.id} className="flex items-center gap-2">
          <Btn className="min-w-0 flex-1 truncate text-left normal-case" onClick={() => setPending(x.alloc)}>
            {x.name} <span className="text-[13px] font-normal text-zinc-400">· moves {S.totalCost(S.cost(save.state.alloc, x.alloc, save.rules))}</span>
          </Btn>
          <ConfirmBtn className="shrink-0 px-2 text-[13px]" confirm="Delete?" onConfirm={() => act(E.deletePreset(x.id))}>
            Delete
          </ConfirmBtn>
        </div>
      ))}
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Web Controller" aria-label="Preset name" />
        <Btn className="shrink-0" disabled={!name.trim()} onClick={() => act(E.savePreset(name, to)) && setName('')}>
          Save
        </Btn>
      </div>
      <p className="text-[13px] text-zinc-500">Saves the distribution shown below, pending changes included.</p>
    </Panel>
  )
}

function PreviewDetails({ save, to, check, onDone }: { save: Save; to: Allocation; check: S.Check; onDone: () => void }) {
  const confirm = useStore((s) => s.confirm)
  const resetPending = useStore((s) => s.resetPending)
  const cancel = useStore((s) => s.cancel)
  const mode = useStore((s) => s.mode)
  const { state: s, profile: p, rules: r } = save
  const d = S.changes(s.alloc, to)
  const pv = E.preview(s, p, r, to)
  const free = S.unassigned(to, S.reserves(p, r))
  const move = (from: number, n: number) => (n > from ? <b className="text-gain">+{n - from}</b> : <b className="text-loss">−{from - n}</b>)
  return (
    <>
      <Block title="Stones">
        {d.stat.map((x) => (
          <Line key={x.key} k={`${LABEL[x.key]} (Stat)`} v={<>{x.from} → {x.to} {move(x.from, x.to)}</>} />
        ))}
        {d.power.map((x) => (
          <Line key={x.key} k={feature(x.key).name} v={<>Tier {roman(x.from)} → {roman(x.to)} {move(x.from, x.to)}</>} />
        ))}
        <Line k="Unassigned" v={`${free.stat} Stat · ${free.power} Power`} />
        <Line k="Redistribution cost" v={mode === 'allocate' ? 'none (allocation)' : `${S.totalCost(check.cost)} of ${check.limit} (Stat ${check.cost.stat} + Power ${check.cost.power})`} />
      </Block>
      {(pv.stats.length > 0 || pv.maxHp.from !== pv.maxHp.to) && (
        <Block title="Statistics">
          {pv.maxHp.from !== pv.maxHp.to && <Line k="Max HP" v={`${pv.maxHp.from} → ${pv.maxHp.to}`} />}
          {pv.stats.filter((x) => x.stat !== 'hp').map((x) => (
            <Line key={x.stat} k={LABEL[x.stat]} v={`${x.from} → ${x.to} (Stones ${signed(s.alloc.stat[x.stat])} → ${signed(to.stat[x.stat])} CS)`} />
          ))}
          {pv.maxHp.to < s.hp.current && r.hpOverflow === 'clamp' && <p className="text-warn text-[14px]">Current HP {s.hp.current} will drop to {pv.maxHp.to}.</p>}
        </Block>
      )}
      {pv.gained.length > 0 && (
        <Block title="Newly unlocked">
          {pv.gained.map((g) => (
            <Line key={g.feature.id + g.upgrade.tier} k={g.feature.name} v={<span className="text-gain">{roman(g.upgrade.tier)} {g.upgrade.name}</span>} />
          ))}
        </Block>
      )}
      {pv.lost.length > 0 && (
        <Block title="Will become unavailable">
          {pv.lost.map((g) => (
            <Line key={g.feature.id + g.upgrade.tier} k={g.feature.name} v={<span className="text-loss">{roman(g.upgrade.tier)} {g.upgrade.name}</span>} />
          ))}
        </Block>
      )}
      {pv.numbers.length > 0 && (
        <Block title="Numbers">
          {pv.numbers.map((x) => (
            <Line key={x.feature.id + x.label} k={`${x.feature.name}: ${x.label}`} v={`${x.from} → ${x.to}`} />
          ))}
        </Block>
      )}
      {check.problems.length > 0 && (
        <ul className="space-y-1 rounded-sm bg-amber-950 p-2 text-[15px] text-amber-200 ring-1 ring-amber-700">
          {check.problems.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
      <Btn tone="acc" className="w-full" disabled={check.problems.length > 0} onClick={() => confirm() && onDone()}>
        Confirm {mode === 'allocate' ? 'allocation' : 'redistribution'}
      </Btn>
      <div className="grid grid-cols-2 gap-2">
        <Btn onClick={() => (resetPending(), onDone())}>Reset preview</Btn>
        <Btn tone="ghost" onClick={() => (cancel(), onDone())}>
          Cancel changes
        </Btn>
      </div>
    </>
  )
}

const Block = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-1">
    <div className="label">{title}</div>
    {children}
  </div>
)
const Line = ({ k, v }: { k: React.ReactNode; v: React.ReactNode }) => (
  <div className="flex items-baseline justify-between gap-3 border-b border-zinc-800 py-1 text-[15px]">
    <span className="text-zinc-300">{k}</span>
    <span className="text-right font-mono">{v}</span>
  </div>
)
