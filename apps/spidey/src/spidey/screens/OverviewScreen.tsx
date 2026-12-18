import { signed } from '@shared/journal'
import { THRESHOLD_PCT } from '@shared/thresholds'
import { Btn, cn, Field, Input, int, IntInput, Panel, Sheet, Stepper, ThresholdList, Toggle } from '@shared/ui'
import { Activity, Gem, Heart, Rows3 } from 'lucide-react'
import { useState } from 'react'
import * as E from '../engine'
import { roman } from '../features'
import { CS_STATS, LABEL, type Save, STATS } from '../schema'
import * as S from '../stones'
import { useStore } from '../store'
import { Gems } from './StonesScreen'

export function OverviewScreen() {
  const save = useStore((s) => s.save)
  const [sheet, setSheet] = useState<'hp' | 'cs' | null>(null)
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <HpCard save={save} onOpen={() => setSheet('hp')} />
        <StatusCard save={save} />
      </div>
      <StonesCard save={save} />
      <StatTable save={save} onEditCs={() => setSheet('cs')} />
      <Sheet open={sheet === 'hp'} onClose={() => setSheet(null)} title="Health">
        <HpControls save={save} />
      </Sheet>
      <Sheet open={sheet === 'cs'} onClose={() => setSheet(null)} title="Combat Stages">
        <CsControls save={save} />
      </Sheet>
    </>
  )
}

function HpCard({ save, onOpen }: { save: Save; onOpen: () => void }) {
  const { state: s, rules: r } = save
  const max = E.maxHp(s, r)
  const bonus = s.alloc.stat.hp * r.hpPerStone
  return (
    <button type="button" onClick={onOpen} className="chamfer bg-zinc-700/80 p-px text-left [--c:10px]" aria-label={`Health ${s.hp.current} of ${max}. Open HP controls`}>
      <div className="chamfer h-full bg-zinc-900 [--c:10px]">
        <div className="flex items-center gap-1.5 bg-black px-3 py-1">
          <Heart size={15} className="text-acc" aria-hidden />
          <span className="flex-1 font-bold tracking-wide uppercase italic">Health</span>
        </div>
        <div className="p-2.5">
          <div className="font-mono text-[28px] leading-none font-bold">
            {s.hp.current}
            <span className="text-[17px] text-zinc-500"> / {max}</span>
          </div>
          <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
            <div className="bg-acc h-full transition-[width]" style={{ width: `${max ? Math.min(100, (s.hp.current / max) * 100) : 0}%` }} />
            {THRESHOLD_PCT.slice(0, 3).map((p) => (
              <span key={p} className="absolute top-0 h-full w-0.5 bg-zinc-950" style={{ left: `${p}%` }} aria-hidden />
            ))}
          </div>
          <div className="mt-1.5 text-[13px] text-zinc-400">
            Base {s.hp.baseMax}
            {bonus > 0 && <span className="text-gain"> +{bonus} Stones</span>}
          </div>
        </div>
      </div>
    </button>
  )
}

function StatusCard({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const { state: s, profile: p, rules: r } = save
  const res = S.reserves(p, r)
  const on = E.suitOn(s)
  return (
    <div className={cn('chamfer p-px [--c:10px]', on ? 'bg-zinc-700/80' : 'bg-loss/60')}>
      <div className="chamfer h-full bg-zinc-900 [--c:10px]">
        <div className="flex items-center gap-1.5 bg-black px-3 py-1">
          <Activity size={15} className="text-acc2" aria-hidden />
          <span className="flex-1 font-bold tracking-wide uppercase italic">Status</span>
        </div>
        <div className="space-y-1.5 p-2.5">
          <div className="flex items-baseline justify-between">
            <span className="label">Mobility</span>
            <span className="font-mono text-[24px] leading-none font-bold">{res.mobility}</span>
          </div>
          <Toggle checked={on} onChange={(v) => act(E.setSuit(v))} label={<span className="label">Stark Suit</span>} hint={on ? 'Operational' : <span className="text-loss font-bold">Unavailable</span>} />
        </div>
      </div>
    </div>
  )
}

function StonesCard({ save }: { save: Save }) {
  const go = useStore((s) => s.go)
  const act = useStore((s) => s.act)
  const { state: s, profile: p, rules: r } = save
  const res = S.reserves(p, r)
  const used = S.assigned(s.alloc)
  const free = S.unassigned(s.alloc, res)
  const over = free.stat < 0 || free.power < 0
  return (
    <Panel title="Stones" icon={Gem}>
      {over && <p className="rounded-sm bg-amber-950 p-2 text-[15px] text-amber-200 ring-1 ring-amber-700">More Stones are assigned than this level gives. Resolve it on the Stones screen with an Allocation; nothing is removed for you.</p>}
      <div className="grid grid-cols-2 gap-3">
        {(['stat', 'power'] as const).map((pool) => (
          <div key={pool}>
            <div className="label">{S.POOL_NAME[pool]}</div>
            <div className="font-mono text-[20px] font-bold">
              {used[pool]}
              <span className="text-[15px] text-zinc-500"> / {res[pool]}</span>
            </div>
            <Gems used={used[pool]} total={res[pool]} />
            <div className={cn('text-[14px]', free[pool] < 0 ? 'text-loss' : free[pool] > 0 ? 'text-gain' : 'text-zinc-500')}>{free[pool] < 0 ? `${-free[pool]} over` : `${free[pool]} available`}</div>
          </div>
        ))}
      </div>
      <div className="space-y-0.5 text-[15px] text-zinc-300">
        <div className="flex justify-between">
          <span>In combat (Complex Action)</span>
          <span className="font-mono font-bold">up to {S.limit('combat', res, r)}</span>
        </div>
        <div className="flex justify-between">
          <span>Out of combat (Free Action)</span>
          <span className={cn('font-mono font-bold', s.outOfCombatUsed && 'text-loss')}>{s.outOfCombatUsed ? 'used' : `up to ${S.limit('outside', res, r)}`}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="acc" onClick={() => go('stones')}>
          Redistribute
        </Btn>
        {s.outOfCombatUsed ? (
          <Btn onClick={() => act(E.recharge(r.recovery === 'scene' ? 'scene' : 'rest'))}>{r.recovery === 'scene' ? 'New Scene' : 'Rest'}</Btn>
        ) : (
          <Btn onClick={() => go('neighbor')}>Features</Btn>
        )}
      </div>
    </Panel>
  )
}

function StatTable({ save, onEditCs }: { save: Save; onEditCs: () => void }) {
  const { state: s, profile: p, rules: r } = save
  return (
    <Panel
      title="Statistics"
      icon={Rows3}
      right={
        <Btn tone="ghost" className="min-h-9 text-[14px]" onClick={onEditCs}>
          Combat Stages
        </Btn>
      }
      bodyClass="p-0"
    >
      <table className="w-full text-[16px]">
        <thead>
          <tr className="label text-left [&>th]:px-2 [&>th]:pt-2.5 [&>th]:pb-1 [&>th]:font-semibold">
            <th className="pl-3!">Stat</th>
            <th className="text-right">Base</th>
            <th className="text-right">Stones</th>
            <th className="text-right">CS</th>
            <th className="pr-3! text-right">Value</th>
          </tr>
        </thead>
        <tbody>
          {STATS.map((t) => (
            <tr key={t} className="border-t border-zinc-800 [&>td]:px-2 [&>td]:py-2">
              <td className="pl-3! font-bold">{LABEL[t]}</td>
              <td className="text-right font-mono text-zinc-300">{p.base[t]}</td>
              <td className={cn('text-right font-mono', s.alloc.stat[t] ? 'text-gain' : 'text-zinc-600')}>{t === 'hp' ? (s.alloc.stat.hp ? `+${s.alloc.stat.hp * r.hpPerStone} HP` : '—') : signed(s.alloc.stat[t])}</td>
              <td className={cn('text-right font-mono', t !== 'hp' && s.cs[t] ? (s.cs[t] > 0 ? 'text-acc2' : 'text-neg') : 'text-zinc-600')}>{t === 'hp' ? '—' : signed(s.cs[t])}</td>
              <td className="pr-3! text-right font-mono font-bold">{E.statValue(s, p, t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-3 pb-3 text-[13px] text-zinc-500">Each Stat Stone is +1 Combat Stage (HP: +{r.hpPerStone} Max HP). Ordinary Combat Stages are tracked separately. Value = base + Stones + CS.</p>
    </Panel>
  )
}

function CsControls({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const s = save.state
  return (
    <>
      <p className="text-[15px] text-zinc-400">Combat Stages from moves and effects. Stat Stones are not included here and never change.</p>
      {CS_STATS.map((t) => (
        <div key={t} className="flex items-center gap-3">
          <span className="w-14 font-bold">{LABEL[t]}</span>
          <span className="flex-1 font-mono text-[14px] text-zinc-500">Stones {signed(s.alloc.stat[t])}</span>
          <Stepper value={s.cs[t]} onChange={(v) => act(E.setCs(t, v))} min={-20} max={20} />
        </div>
      ))}
      <Btn tone="ghost" className="w-full" disabled={CS_STATS.every((t) => s.cs[t] === 0)} onClick={() => act(E.clearCs())}>
        Clear Combat Stages (end of combat)
      </Btn>
    </>
  )
}

function HpControls({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const { state: s, profile: p, rules: r } = save
  const max = E.maxHp(s, r)
  const [amount, setAmount] = useState('')
  const [reduce, setReduce] = useState(true)
  const [reaction, setReaction] = useState(false)
  const [base, setBase] = useState(s.hp.baseMax)
  const n = int(amount)
  const ok = Number.isFinite(n) && n > 0
  const phys = s.alloc.power.physiology
  const dmg = ok ? E.resolveDamage(n, { reduce, reaction: reaction && phys >= 6 }, s, p, r) : null
  const done = (cmd: E.Cmd) => act(cmd) && setAmount('')
  return (
    <>
      <div className="text-center font-mono text-5xl font-bold">
        {s.hp.current}
        <span className="text-2xl text-zinc-500"> / {max}</span>
      </div>
      <p className="text-center text-[15px] text-zinc-400">
        Base {s.hp.baseMax} + {s.alloc.stat.hp} HP Stone{s.alloc.stat.hp === 1 ? '' : 's'} × {r.hpPerStone}
      </p>
      <Field label="Amount">
        <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="text-center text-2xl" />
      </Field>
      <div className="rounded-sm bg-black p-2 ring-1 ring-zinc-800">
        <Toggle checked={reduce} onChange={setReduce} label={`Físico Privilegiado: −${E.resolveDamage(1, { reduce: true, reaction: false }, s, p, r).dr} Damage`} hint="Applied once to this hit. Turn off if the GM already subtracted it." />
        {phys >= 6 && <Toggle checked={reaction} onChange={setReaction} label="Reaction: reduce this hit to 1" hint={`Físico Privilegiado Tier ${roman(phys)}`} />}
        {dmg && (
          <p className="mt-1 text-center font-mono text-[16px]">
            {n} → <b className="text-acc">{dmg.final}</b> Damage
          </p>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Btn tone="danger" disabled={!ok} onClick={() => done(E.takeDamage(n, { reduce, reaction: reaction && phys >= 6 }))}>
          Damage
        </Btn>
        <Btn tone="acc" disabled={!ok || s.hp.current >= max} onClick={() => done(E.heal(n))}>
          Restore
        </Btn>
        <Btn disabled={!Number.isFinite(n) || n < 0 || n > max} onClick={() => done(E.setHp(n))}>
          Set HP
        </Btn>
      </div>
      <ThresholdList max={max} lost={s.thresholds} onRestore={(i) => act(E.restoreThreshold(i))} onRestoreAll={() => act(E.restoreThresholds())} />
      <div className="flex items-end gap-2 border-t border-zinc-800 pt-3">
        <Field label="Base Max HP" className="flex-1">
          <IntInput value={base} onChange={setBase} min={1} />
        </Field>
        <Btn disabled={base === s.hp.baseMax} onClick={() => act(E.setBaseMax(base))}>
          Save
        </Btn>
      </div>
      <p className="text-[13px] text-zinc-500">Raising Max HP never heals. When Max HP drops below Current HP, Current HP follows the setting in Settings → HP.</p>
    </>
  )
}
