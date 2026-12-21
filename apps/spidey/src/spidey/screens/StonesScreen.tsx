import { signed } from '@shared/journal'
import { Btn, cn, ConfirmBtn, Input, Panel } from '@shared/ui'
import { Bookmark, Footprints, Gem, Heart, type LucideIcon, Shield, ShieldCheck, Swords, Undo2, Zap } from 'lucide-react'
import { useState } from 'react'
import * as E from '../engine'
import { FEATURES, type FeatureDef, GROUP_NAME, roman } from '../features'
import { TierBadge } from '../FeatureCard'
import { LABEL, type Power, type Save, STATS, type Stat } from '../schema'
import * as S from '../stones'
import { useStore } from '../store'

const STAT_ICON: Record<Stat, LucideIcon> = { hp: Heart, atk: Swords, def: Shield, spatk: Zap, spdef: ShieldCheck, spd: Footprints }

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

/** Stones on one destination. */
function StoneDots({ n }: { n: number }) {
  if (n > 10) return <span className="font-mono text-[15px] font-bold">◆ {n}</span>
  return (
    <span className="flex flex-wrap gap-1" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="bg-acc size-2.5 rotate-45" />
      ))}
    </span>
  )
}

/** Mobility left, spent by hand with −1 and refilled at will. */
export function MobilityControl({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const { state: s, profile: p, rules: r } = save
  const max = S.reserves(p, r).mobility
  const left = E.mobilityLeft(s, p, r)
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="label">Mobility</span>
        <span className="font-mono text-[24px] leading-none font-bold">
          <span className={left === 0 ? 'text-loss' : undefined}>{left}</span>
          <span className="text-[15px] text-zinc-500"> / {max}</span>
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Btn className="px-0 text-[13px]" aria-label="Spend 1 Mobility" disabled={left === 0} onClick={() => act(E.spendMobility())}>
          Spend 1
        </Btn>
        <Btn className="px-0 text-[13px]" disabled={s.mobilityUsed === 0} onClick={() => act(E.refillMobility())}>
          Refill
        </Btn>
      </div>
    </div>
  )
}

export function StonesScreen() {
  const save = useStore((s) => s.save)
  const undo = useStore((s) => s.undo)
  const { state: s, profile: p, rules: r } = save
  const res = S.reserves(p, r)
  const used = S.assigned(s.alloc)
  const free = S.unassigned(s.alloc, res)
  const lastKind = save.history.at(-1)?.kind
  const canUndo = (lastKind === 'stones' || lastKind === 'mobility') && save.undo.length > 0

  return (
    <>
      <Panel title="Stones" icon={Gem}>
        <p className="text-[15px] leading-snug text-zinc-300">Move Stones freely with − and +; each tap applies at once. Spend Mobility by hand as you move them.</p>
        <MobilityControl save={save} />
        <div className="grid grid-cols-2 gap-3">
          {(['stat', 'power'] as const).map((pool) => (
            <div key={pool}>
              <div className="label">{S.POOL_NAME[pool]}</div>
              <Gems used={used[pool]} total={res[pool]} />
              <div className={cn('text-[15px] font-semibold', free[pool] < 0 ? 'text-loss' : free[pool] > 0 ? 'text-gain' : 'text-zinc-500')}>{free[pool] < 0 ? `${-free[pool]} over the limit` : `${free[pool]} unassigned`}</div>
            </div>
          ))}
        </div>
        <Btn tone="ghost" className="flex w-full items-center justify-center gap-1.5" disabled={!canUndo} onClick={undo}>
          <Undo2 size={17} /> Undo last change
        </Btn>
      </Panel>

      <Presets save={save} />

      <Panel title="Stat Stones" icon={Swords}>
        <div className="grid grid-cols-2 gap-2">
          {STATS.map((t) => (
            <StatCard key={t} t={t} save={save} canAdd={free.stat > 0} />
          ))}
        </div>
      </Panel>

      <Panel title="Power Stones" icon={Zap} bodyClass="space-y-4 p-3">
        {(['neighbor', 'web', 'suit'] as const).map((g) => (
          <div key={g} className="space-y-1.5">
            <div className="label">{GROUP_NAME[g]}</div>
            {FEATURES.filter((f) => f.group === g && f.investable).map((f) => (
              <PowerRow key={f.id} f={f} save={save} canAdd={free.power > 0} />
            ))}
          </div>
        ))}
        <p className="text-[13px] text-zinc-500">K.A.R.E.N. takes no Power Stones. Web maneuvers and Webbing formulations unlock through their parent Feature’s Tier.</p>
      </Panel>
    </>
  )
}

function StatCard({ t, save, canAdd }: { t: Stat; save: Save; canAdd: boolean }) {
  const act = useStore((s) => s.act)
  const { state: s, profile: p, rules: r } = save
  const Icon = STAT_ICON[t]
  const n = s.alloc.stat[t]
  return (
    <div className="chamfer space-y-1.5 bg-black p-2.5 [--c:9px]">
      <div className="flex items-center gap-1.5">
        <Icon size={16} className="text-acc" aria-hidden />
        <span className="flex-1 font-bold">{LABEL[t]}</span>
        <span className="font-mono text-[13px] text-zinc-500">base {p.base[t]}</span>
      </div>
      <div className="flex min-h-5 items-center">
        <StoneDots n={n} />
      </div>
      <div className={cn('font-mono text-[15px] font-bold', n ? 'text-gain' : 'text-zinc-500')}>{t === 'hp' ? `+${n * r.hpPerStone} Max HP` : `${signed(n)} CS`}</div>
      <div className="grid grid-cols-2 gap-1">
        <Btn className="px-0 text-lg" aria-label={`Remove a Stat Stone from ${LABEL[t]}`} disabled={n === 0} onClick={() => act(E.moveStone('stat', t, -1))}>
          −
        </Btn>
        <Btn className="px-0 text-lg" aria-label={`Add a Stat Stone to ${LABEL[t]}`} disabled={!canAdd} onClick={() => act(E.moveStone('stat', t, 1))}>
          +
        </Btn>
      </div>
    </div>
  )
}

function PowerRow({ f, save, canAdd }: { f: FeatureDef; save: Save; canAdd: boolean }) {
  const act = useStore((s) => s.act)
  const id = f.id as Power
  const tier = save.state.alloc.power[id]
  const next = E.nextUpgrade(f, tier)
  return (
    <details className={cn('group chamfer bg-black [--c:9px]', f.tech && !E.suitOn(save.state) && 'opacity-75')}>
      <summary className="flex cursor-pointer list-none items-center gap-2 p-2">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate font-bold uppercase">{f.name}</span>
            <TierBadge tier={tier} />
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-zinc-400">{next ? `Tier ${roman(next.upgrade.tier)} in ${next.stones}: ${next.upgrade.name}` : 'All upgrades; numbers keep scaling'}</span>
          <span className="mt-1 flex min-h-3 items-center">
            <StoneDots n={tier} />
          </span>
        </span>
        <Btn className="w-11 shrink-0 px-0 text-lg" aria-label={`Remove a Power Stone from ${f.name}`} disabled={tier === 0} onClick={(e) => (e.preventDefault(), act(E.moveStone('power', id, -1)))}>
          −
        </Btn>
        <Btn className="w-11 shrink-0 px-0 text-lg" aria-label={`Add a Power Stone to ${f.name}`} disabled={!canAdd} onClick={(e) => (e.preventDefault(), act(E.moveStone('power', id, 1)))}>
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

function Presets({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const [name, setName] = useState('')
  const presets = save.state.presets
  return (
    <Panel title="Presets" icon={Bookmark}>
      {presets.length === 0 && <p className="text-[15px] text-zinc-400">Save the current distribution as a build. Tapping a build puts its Stones in place at once.</p>}
      {presets.map((x) => (
        <div key={x.id} className="flex items-center gap-2">
          <Btn className="min-w-0 flex-1 truncate text-left normal-case" onClick={() => act(E.setAllocation(x.alloc, `Preset applied: ${x.name}`))}>
            {x.name}
          </Btn>
          <ConfirmBtn className="shrink-0 px-2 text-[13px]" confirm="Delete?" onConfirm={() => act(E.deletePreset(x.id))}>
            Delete
          </ConfirmBtn>
        </div>
      ))}
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Web Controller" aria-label="Preset name" />
        <Btn className="shrink-0" disabled={!name.trim()} onClick={() => act(E.savePreset(name, save.state.alloc)) && setName('')}>
          Save
        </Btn>
      </div>
    </Panel>
  )
}
