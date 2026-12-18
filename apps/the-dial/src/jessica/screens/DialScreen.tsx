import { CircleGauge, Contrast, Heart, Rows3, Sparkles, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { signed } from '@shared/journal'
import { THRESHOLD_PCT } from '@shared/thresholds'
import { Btn, cn, ConfirmBtn, Field, Input, int, IntInput, Panel, Seg, Sheet, signTone, ThresholdList } from '@shared/ui'
import { DialWheel, STAT_ICON } from '../DialWheel'
import * as E from '../engine'
import { FEATURES, ROMAN } from '../features'
import { CONTROL, type ControlState, FEATURE_STATS, LABEL, type Save, type Stat, STATS } from '../schema'
import { useStore } from '../store'

export function DialScreen() {
  const save = useStore((s) => s.save)
  const act = useStore((s) => s.act)
  const undo = useStore((s) => s.undo)
  const { state: s, rules: r, profile } = save
  const [pointer, setPointer] = useState<Stat>(r.order[0]!)
  const [sheet, setSheet] = useState<'hp' | 'control' | null>(null)
  const lastTx = save.history.at(-1)

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <HpCard save={save} onOpen={() => setSheet('hp')} />
        <ControlCard save={save} onOpen={() => setSheet('control')} />
      </div>
      <ControlOverride save={save} />

      <Panel title="The Dial" icon={CircleGauge} bodyClass="p-2">
        <DialWheel
          dial={s.dial}
          rules={r}
          pointer={pointer}
          blocked={STATS.filter((t) => E.atLimit(s.dial, r, t).length > 0)}
          control={E.control(s, r, profile.base)}
          monsterPct={E.monsterShare(s, r, profile.base).pct}
          onSelect={(stat) => act(E.rotate(stat)) && setPointer(stat)}
        />
        <p className="px-2 text-center text-sm text-zinc-400">Each tap turns the Dial once toward that statistic (Free Action).</p>
        <div className="grid grid-cols-2 gap-2 p-1">
          <Btn disabled={lastTx?.kind !== 'dial' || !save.undo.length} onClick={undo} className="flex items-center justify-center gap-1.5">
            <Undo2 size={17} /> Undo rotation
          </Btn>
          <ConfirmBtn onConfirm={() => act(E.resetDial())} confirm="Reset all to 0?" disabled={STATS.every((t) => s.dial[t] === 0)}>
            Reset Dial
          </ConfirmBtn>
        </div>
      </Panel>

      <FeatureSummary save={save} />
      <StatTable save={save} />

      <Sheet open={sheet === 'hp'} onClose={() => setSheet(null)} title="Health">
        <HpControls save={save} />
      </Sheet>
      <Sheet open={sheet === 'control'} onClose={() => setSheet(null)} title="Monster control">
        <ControlControls save={save} />
      </Sheet>
    </>
  )
}

function HpCard({ save, onOpen }: { save: Save; onOpen: () => void }) {
  const { state: s, rules: r } = save
  const max = E.maxHp(s, r)
  const pct = Math.min(100, (s.hp.current / max) * 100)
  return (
    <button type="button" onClick={onOpen} className="chamfer bg-zinc-700/80 p-px text-left [--c:10px]" aria-label={`Health ${s.hp.current} of ${max}. Open HP controls`}>
      <div className="chamfer h-full bg-zinc-900 [--c:10px]">
        <div className="flex items-center gap-1.5 bg-black px-3 py-1">
          <Heart size={15} className="text-acc" aria-hidden />
          <span className="flex-1 font-bold tracking-wide uppercase italic">Health</span>
          <span className="stripes w-6!" aria-hidden />
        </div>
        <div className="p-2.5">
          <div className="font-mono leading-none">
            <span className={cn('text-[26px] font-bold', s.hp.current === 0 ? 'text-loss' : 'text-zinc-50')}>{s.hp.current}</span>
            <span className="text-zinc-500"> / </span>
            <span className="text-[17px] font-bold text-zinc-300">{max}</span>
          </div>
          <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-zinc-800">
            <div className="bg-acc h-full transition-[width]" style={{ width: `${pct}%` }} />
            {THRESHOLD_PCT.slice(0, 3).map((p) => (
              <span key={p} className="absolute top-0 h-full w-0.5 bg-zinc-950" style={{ left: `${p}%` }} aria-hidden />
            ))}
          </div>
          <div className="mt-1.5 text-[12px] text-zinc-400">
            Base {s.hp.baseMax}
            {E.dialHp(s, r) !== 0 && <span className={E.dialHp(s, r) > 0 ? 'text-acc2' : 'text-neg'}> {signed(E.dialHp(s, r))} Dial</span>}
          </div>
        </div>
      </div>
    </button>
  )
}

function ControlCard({ save, onOpen }: { save: Save; onOpen: () => void }) {
  const { state: s, rules: r, profile } = save
  const c = E.control(s, r, profile.base)
  return (
    <button type="button" onClick={onOpen} className={cn('chamfer p-px text-left [--c:10px]', c === 'jessica' ? 'bg-zinc-700/80' : 'bg-acc/70')} aria-label={`${E.CONTROL_TEXT[c].name}. Open control details`}>
      <div className="chamfer h-full bg-zinc-900 [--c:10px]">
        <div className="flex items-center gap-1.5 bg-black px-3 py-1">
          <Contrast size={15} className="text-acc" aria-hidden />
          <span className="flex-1 font-bold tracking-wide uppercase italic">Control</span>
          <span className="stripes w-6!" aria-hidden />
        </div>
        <div className="p-2.5">
          <div className={cn('text-[19px] leading-tight font-bold uppercase', c === 'jessica' ? 'text-zinc-50' : 'text-acc2', c === 'intervening' && 'animate-jitter')}>{E.CONTROL_TEXT[c].name}</div>
          <div className="mt-1 text-[12px] text-zinc-400">{s.controlOverride ? 'GM override' : `Monster ${Math.floor(E.monsterShare(s, r, profile.base).pct)}%`}</div>
        </div>
      </div>
    </button>
  )
}

/** What the current Dial grants, and the next Feature on each side. */
function FeatureSummary({ save }: { save: Save }) {
  const go = useStore((s) => s.go)
  const { state: s, rules: r } = save
  const byDial = (stats: readonly Stat[]) => [...stats].sort((a, b) => r.order.indexOf(a) - r.order.indexOf(b))
  const unlocked = byDial(FEATURE_STATS).flatMap((t) => FEATURES.filter((f) => f.stat === t && E.isAvailable(f, s, r)))
  const next = byDial(FEATURE_STATS).flatMap((t) => FEATURES.find((f) => f.stat === t && !E.isAvailable(f, s, r)) ?? [])
  return (
    <Panel title={`Unlocked Features (${unlocked.length})`} icon={Sparkles}>
      {unlocked.length === 0 && <p className="text-sm text-zinc-500">None yet. Turn the Dial toward HP, ATK, DEF, S.DEF or SPD.</p>}
      <ul className="space-y-1">
        {unlocked.map((f) => {
          const Icon = STAT_ICON[f.stat]
          return (
            <li key={f.id} className="flex items-center gap-2">
              <Icon size={15} className="text-acc shrink-0" aria-hidden />
              <span className="flex-1 font-bold">{f.name}</span>
              <span className="text-[13px] text-zinc-400">{f.actions.join(' / ')}</span>
              <span className="text-acc2 w-16 text-right font-mono text-[13px] font-bold">
                {LABEL[f.stat]} {ROMAN[f.tier]}
              </span>
            </li>
          )
        })}
      </ul>
      {next.length > 0 && (
        <>
          <div className="label border-t border-zinc-800 pt-2">Possible next</div>
          <ul className="space-y-1">
            {next.map((f) => {
              const need = r.tiers[f.tier - 1]! - s.dial[f.stat]
              return (
                <li key={f.id} className="flex items-center gap-2 text-zinc-300">
                  <span className="flex-1">{f.name}</span>
                  <span className="font-mono text-[13px] text-zinc-400">
                    {LABEL[f.stat]} {ROMAN[f.tier]} · {need} more
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
      <Btn tone="ghost" className="w-full" onClick={() => go('features')}>
        Feature details
      </Btn>
    </Panel>
  )
}

function StatTable({ save }: { save: Save }) {
  const { state: s, rules: r, profile } = save
  return (
    <Panel title="Statistics" icon={Rows3}>
      <table className="w-full text-[15px]">
        <thead>
          <tr className="label text-right">
            <th className="text-left font-semibold">Stat</th>
            <th className="font-semibold">Base</th>
            <th className="font-semibold">CS</th>
            <th className="font-semibold">Value</th>
            <th className="pl-3 text-left font-semibold">Grants</th>
          </tr>
        </thead>
        <tbody>
          {r.order.map((t) => {
            const Icon = STAT_ICON[t]
            const v = s.dial[t]
            const tier = E.tierOf(v, r)
            return (
              <tr key={t} className="border-t border-zinc-800">
                <td className="py-1.5 font-bold whitespace-nowrap">
                  <Icon size={15} className="text-acc mr-1.5 inline align-[-2px]" aria-hidden />
                  {LABEL[t]}
                </td>
                <td className="text-right font-mono text-zinc-400">{profile.base[t]}</td>
                <td className={cn('text-right font-mono font-bold', signTone(v))}>{signed(v)}</td>
                <td className="text-right font-mono font-bold text-zinc-50">{E.statValue(s, profile.base, t)}</td>
                <td className="pl-3 text-[13px] leading-tight text-zinc-300">{t === 'hp' ? `${signed(E.dialHp(s, r))} Max HP` : t === 'spatk' ? `Tech Grade ${Math.max(0, v)}` : tier ? `Tier ${ROMAN[tier]}` : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="text-xs text-zinc-500">Each Combat Stage is one Dial point: +1 to the statistic, and each ATK stage adds a die to damaging Features (a negative one removes a die, minimum 1). Limit {signed(r.maxDial)}.</p>
    </Panel>
  )
}

function HpControls({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const { state: s, rules: r } = save
  const [amount, setAmount] = useState('')
  const [base, setBase] = useState(s.hp.baseMax)
  const n = int(amount)
  const ok = Number.isFinite(n) && n > 0
  const max = E.maxHp(s, r)
  const done = (cmd: E.Cmd) => act(cmd) && setAmount('')
  return (
    <>
      <div className="text-center font-mono">
        <span className="text-5xl font-bold">{s.hp.current}</span>
        <span className="text-2xl text-zinc-500"> / {max}</span>
      </div>
      <p className="text-center text-sm text-zinc-400">
        Base {s.hp.baseMax}, HP Dial {signed(s.dial.hp)}: {signed(E.dialHp(s, r))} Max HP
        <span className="block text-xs text-zinc-500">
          +{r.hpPerPoint} per positive point, −{r.hpLossPerPoint} per negative point, never below 25% of base
        </span>
      </p>
      <Field label="Amount">
        <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="text-center text-2xl" />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Btn tone="danger" disabled={!ok} onClick={() => done(E.damage(n))}>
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
      <p className="text-xs text-zinc-500">
        Raising Max HP never heals. When Max HP drops below Current HP, Current HP is {r.hpOverflow === 'clamp' ? 'lowered to the new maximum and not restored later' : 'kept as it is'} (Settings → HP).
      </p>
    </>
  )
}

const OVERRIDE_LABEL: Record<ControlState | 'auto', string> = { auto: 'Auto', jessica: 'Jessica', intervening: 'Interv.', shared: 'Shared', monster: 'Monster' }

/** Set who is in control at will; Auto follows the Dial. */
function ControlOverride({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  return (
    <Seg label="Set control" value={save.state.controlOverride ?? 'auto'} onChange={(k) => act(E.setControl(k === 'auto' ? null : k))} options={(['auto', ...CONTROL] as const).map((k) => ({ value: k, label: OVERRIDE_LABEL[k] }))} />
  )
}

function ControlControls({ save }: { save: Save }) {
  const { state: s, rules: r, profile } = save
  const m = E.monsterShare(s, r, profile.base)
  const suggested = E.suggestedControl(m.pct, r)
  const c = E.control(s, r, profile.base)
  const half = (label: string, ts: Stat[], total: number) => (
    <div className="rounded bg-black p-2">
      <div className="label">{label}</div>
      <div className="font-mono text-2xl font-bold">{total}</div>
      <div className="text-[12px] text-zinc-400">{ts.map((t) => LABEL[t]).join(' + ')}</div>
    </div>
  )
  const range: Record<ControlState, string> = {
    jessica: '0%',
    intervening: `under ${r.control.shared}%`,
    shared: `${r.control.shared}%+`,
    monster: `${r.control.monster}%`,
  }
  return (
    <>
      <div className="text-center">
        <div className="text-acc2 text-2xl font-bold uppercase">{E.CONTROL_TEXT[c].name}</div>
        <p className="text-zinc-300">{E.CONTROL_TEXT[c].line}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 text-center">
        {half('Upper half', m.upperStats, m.upper)}
        {half('Lower half', m.lowerStats, m.lower)}
      </div>
      <p className="text-center font-mono text-sm">
        Lower half {m.shortfall > 0 ? `${Math.floor(m.shortfall)}% below the upper half` : 'not below the upper half'}
        <span className="block">
          Jessica −{r.control.jessicaBonus}%: <b className="text-acc2">Monster {Math.floor(m.pct)}%</b>
        </span>
      </p>
      <ul className="space-y-0.5 text-sm">
        {CONTROL.map((k) => (
          <li key={k} className={cn('flex justify-between rounded px-2 py-1', k === suggested && 'bg-acc/15 font-bold')}>
            <span>{E.CONTROL_TEXT[k].name}</span>
            <span className="font-mono text-zinc-400">{range[k]}</span>
          </li>
        ))}
      </ul>
      {STATS.every((t) => profile.base[t] === 0) && <p className="text-sm text-amber-300">Base statistics are all 0. Enter Jessica's in Settings, or any rotation that raises the upper half hands the body to the monster.</p>}
      <ControlOverride save={save} />
      <p className="text-xs text-zinc-500">Statistic values are base + Combat Stages. Jessica's bonus is set in Settings. The app only suggests; the GM decides the narrative consequences.</p>
    </>
  )
}
