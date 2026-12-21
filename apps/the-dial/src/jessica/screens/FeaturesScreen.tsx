import { Atom, Lock } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { SaveCheck } from '@shared/DiceTool'
import { signed } from '@shared/journal'
import { Btn, cn, ConfirmBtn, DiceChip, Field, Input, int, Panel, Seg } from '@shared/ui'
import { STAT_ICON } from '../DialWheel'
import * as E from '../engine'
import { type Action, ACTIONS, BLOOD_PRICE_HP, type FeatureDef, FEATURES, GROUP, leapDistance, ROMAN, saveDC, turns } from '../features'
import { FEATURE_STATS, type FeatureStat, LABEL, type Save } from '../schema'
import { useStore } from '../store'

type Avail = 'available' | 'all' | 'locked'
const selCls = 'h-11 w-full min-w-0 rounded-md bg-zinc-950 px-2 text-[16px] ring-1 ring-zinc-700'

export function FeaturesScreen() {
  const save = useStore((s) => s.save)
  const go = useStore((s) => s.go)
  const { state: s, rules: r } = save
  const [avail, setAvail] = useState<Avail>('available')
  const [stat, setStat] = useState<FeatureStat | 'all'>('all')
  const [tier, setTier] = useState(0)
  const [action, setAction] = useState<Action | ''>('')

  const locked = (f: FeatureDef) => !E.isAvailable(f, s, r)
  const list = FEATURES.filter((f) => (avail === 'all' || (avail === 'locked') === locked(f)) && (stat === 'all' || f.stat === stat) && (!tier || f.tier === tier) && (!action || f.actions.includes(action)))
  // available first, then by the Dial's clockwise order and Tier
  list.sort((a, b) => Number(locked(a)) - Number(locked(b)) || r.order.indexOf(a.stat) - r.order.indexOf(b.stat) || a.tier - b.tier)

  return (
    <>
      <button type="button" onClick={() => go('workshop')} className="chamfer flex w-full items-center gap-3 bg-zinc-900 px-3 py-2.5 text-left [--c:10px]">
        <Atom className="text-acc shrink-0" aria-hidden />
        <span className="flex-1">
          <b>S.ATK — Technology Grade {Math.max(0, E.availableGrade(s))}</b>
          <span className="block text-sm text-zinc-400">S.ATK builds inventions instead of unlocking Features. Open the Workshop ›</span>
        </span>
      </button>

      <Seg
        value={avail}
        onChange={setAvail}
        options={[
          { value: 'available', label: `Available (${FEATURES.filter((f) => !locked(f)).length})` },
          { value: 'all', label: 'All' },
          { value: 'locked', label: 'Locked' },
        ]}
      />
      <div className="flex gap-1 overflow-x-auto">
        {(['all', ...FEATURE_STATS] as const).map((k) => (
          <button type="button" key={k} aria-pressed={stat === k} onClick={() => setStat(k)} className={cn('min-h-10 flex-1 rounded px-2 text-[14px] font-bold whitespace-nowrap ring-1', stat === k ? 'bg-acc text-black ring-transparent' : 'text-zinc-400 ring-zinc-700')}>
            {k === 'all' ? 'ALL' : LABEL[k]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="Tier" value={tier} onChange={(e) => setTier(Number(e.target.value))} className={selCls}>
          <option value={0}>All Tiers</option>
          {[1, 2, 3, 4, 5].map((t) => (
            <option key={t} value={t}>
              Tier {ROMAN[t]} (needs {signed(r.tiers[t - 1]!)})
            </option>
          ))}
        </select>
        <select aria-label="Action type" value={action} onChange={(e) => setAction(e.target.value as Action | '')} className={selCls}>
          <option value="">All actions</option>
          {ACTIONS.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </div>

      {list.length === 0 && <p className="py-6 text-center text-zinc-400">{avail === 'available' ? 'No Features unlocked. Rotate the Dial toward HP, ATK, DEF, S.DEF or SPD.' : 'No Features match these filters.'}</p>}
      {list.map((f) => (
        <FeatureCard key={f.id} f={f} save={save} />
      ))}
    </>
  )
}

const STATUS: Record<E.FeatureStatus, { label: string; cls: string }> = {
  available: { label: 'Available', cls: 'bg-gain/15 text-gain' },
  expended: { label: 'Expended', cls: 'bg-loss/15 text-loss' },
  locked: { label: 'Locked', cls: 'bg-zinc-800 text-zinc-400' },
}
const badge = 'rounded px-1.5 py-0.5 text-[12px] font-bold tracking-wide uppercase'

function FeatureCard({ f, save }: { f: FeatureDef; save: Save }) {
  const { state: s, rules: r } = save
  const st = E.featureStatus(f, s, r)
  const req = r.tiers[f.tier - 1]!
  const dial = s.dial[f.stat]
  const isLocked = st === 'locked'
  const d = turns(isLocked ? Math.max(dial, req) : dial) // locked: show what it would give at unlock
  const outs = f.calc?.(d, r, s) ?? []
  const Widget = WIDGETS[f.id]
  return (
    <Panel title={f.name} icon={STAT_ICON[f.stat]} right={<span className="text-acc2 font-mono text-[13px] font-bold">{`${LABEL[f.stat]} ${ROMAN[f.tier]}`}</span>}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cn(badge, STATUS[st].cls, 'inline-flex items-center gap-1')}>
          {isLocked && <Lock size={12} aria-hidden />}
          {STATUS[st].label}
          {isLocked && ` · needs ${signed(req)}`}
        </span>
        {f.actions.map((a) => (
          <span key={a} className={cn(badge, 'bg-black text-zinc-300 ring-1 ring-zinc-700')}>
            {a}
          </span>
        ))}
        {f.gm && <span className={cn(badge, 'bg-amber-400/15 text-amber-300')}>GM call</span>}
      </div>
      <p className="leading-snug text-zinc-200">{f.text}</p>
      {outs.length > 0 && (
        <div className="space-y-1">
          <div className="label">
            {isLocked ? `Values at ${LABEL[f.stat]} ${signed(req)} (${turns(req)} turns)` : `${GROUP[f.stat]} · ${LABEL[f.stat]} Dial ${signed(dial)} = ${d} turns`}
          </div>
          <dl className="grid grid-cols-2 gap-2">
            {outs.map((o) => (
              <div key={o.label} className="rounded bg-black px-2.5 py-2">
                <dt className="text-[12px] leading-tight text-zinc-400">{o.label}</dt>
                <dd className={cn('font-mono text-[18px] font-bold', isLocked ? 'text-zinc-400' : 'text-acc2')}>{o.value}</dd>
                {o.dice && !isLocked && <DiceChip expr={o.dice} />}
              </div>
            ))}
          </dl>
        </div>
      )}
      {Widget && <Widget save={save} enabled={!isLocked} d={d} />}
      {f.gm && <p className="text-sm text-amber-300/90">GM: {f.gm}</p>}
    </Panel>
  )
}

// ---------- Trackers and calculators, keyed by Feature id ----------
type WidgetProps = { save: Save; enabled: boolean; d: number }

function Tool({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded border border-dashed border-zinc-700 p-2.5">
      <div className="label">{title}</div>
      {children}
    </div>
  )
}

function useAct() {
  return useStore((s) => s.act)
}

const WIDGETS: Record<string, (p: WidgetProps) => ReactNode> = {
  lastStanding({ save, enabled }) {
    const act = useAct()
    const ready = save.state.lastStanding
    return (
      <Tool title="Use tracker">
        <p className={cn('font-bold', ready ? 'text-gain' : 'text-loss')}>{ready ? 'Ready' : 'Expended'}</p>
        {ready ? (
          <ConfirmBtn className="w-full" disabled={!enabled} onConfirm={() => act(E.useLastStanding())} confirm="Confirm: reduce that Damage to 0">
            Use Last Standing
          </ConfirmBtn>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Btn className="text-[13px]" onClick={() => act(E.rechargeLastStanding('Spent a Complex Action'))}>
              Recharge: Complex Action
            </Btn>
            <Btn className="text-[13px]" onClick={() => act(E.rechargeLastStanding('An ally lost a Threshold'))}>
              Recharge: ally lost Threshold
            </Btn>
          </div>
        )}
      </Tool>
    )
  },

  unnaturalScream() {
    const [mode, setMode] = useState<'one' | 'many'>('one')
    return (
      <Tool title="Targets">
        <Seg
          value={mode}
          onChange={setMode}
          options={[
            { value: 'one', label: 'One creature' },
            { value: 'many', label: 'Several' },
          ]}
        />
        <p className="text-sm">{mode === 'one' ? 'Free Action against a single creature.' : 'Complex Action: every affected creature makes the S.DEF Save.'}</p>
      </Tool>
    )
  },

  bloodPrice({ save, enabled }) {
    const act = useAct()
    const hp = save.state.hp.current
    return (
      <Tool title="Activation">
        <Btn tone="danger" className="w-full" disabled={!enabled} onClick={() => act(E.bloodPrice())}>
          Spend {BLOOD_PRICE_HP} HP ({hp} → {Math.max(0, hp - BLOOD_PRICE_HP)})
        </Btn>
        <p className="text-xs text-zinc-500">Resolve the reroll or the extra Damage die by hand. Once per roll.</p>
      </Tool>
    )
  },

  doubleTrouble({ save, enabled }) {
    const act = useAct()
    const [name, setName] = useState('')
    const held = save.state.grappled
    return (
      <Tool title={`Grappled creatures (${held.length}/2)`}>
        {held.map((n, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="flex-1 font-bold">{n}</span>
            <Btn tone="ghost" className="min-h-9 text-[13px]" onClick={() => act(E.release(i))}>
              Release
            </Btn>
          </div>
        ))}
        {held.length < 2 && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (act(E.grapple(name))) setName('')
            }}
          >
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Creature" disabled={!enabled} />
            <Btn type="submit" tone="acc" disabled={!enabled || !name.trim()}>
              Grapple
            </Btn>
          </form>
        )}
      </Tool>
    )
  },

  countercharge() {
    const [mine, setMine] = useState('')
    const [theirs, setTheirs] = useState('')
    const a = int(mine)
    const b = int(theirs)
    const res = Number.isFinite(a) && Number.isFinite(b) ? E.countercharge(a, b) : null
    return (
      <Tool title="Damage comparison">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Jessica's Damage">
            <Input inputMode="numeric" value={mine} onChange={(e) => setMine(e.target.value)} />
          </Field>
          <Field label="Enemy's Damage">
            <Input inputMode="numeric" value={theirs} onChange={(e) => setTheirs(e.target.value)} />
          </Field>
        </div>
        {res && (
          <p className="rounded bg-black p-2 text-center font-bold" aria-live="polite">
            {res.winner === 'tie' ? `Tie (${res.combined} combined): the GM decides` : res.winner === 'jessica' ? `Jessica wins: the enemy takes ${res.combined}` : `The enemy wins: Jessica takes ${res.combined}`}
          </p>
        )}
      </Tool>
    )
  },

  disarmingInnocence({ d }) {
    return (
      <Tool title="Attacker's S.DEF Saving Throw">
        <SaveCheck dc={saveDC(d)}>{(by) => <span className="block text-sm">{by >= 7 ? 'Attack lost, and Jessica recovers her Reaction.' : 'The attack is lost and its action ends.'}</span>}</SaveCheck>
      </Tool>
    )
  },

  bunnyCharm({ save, enabled }) {
    const act = useAct()
    const s = save.state
    const perDay = Math.max(0, turns(s.dial.spdef))
    return (
      <Tool title="Rerolls today">
        <p>
          <b className="font-mono text-lg">{E.charmLeft(s)}</b> left · {s.charmSpent} spent of {perDay}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="acc" disabled={!enabled || E.charmLeft(s) === 0} onClick={() => act(E.spendCharm())}>
            Spend reroll
          </Btn>
          <ConfirmBtn disabled={s.charmSpent === 0} onConfirm={() => act(E.resetDaily())} confirm="New day?">
            New day
          </ConfirmBtn>
        </div>
        <p className="text-xs text-zinc-500">Spent rerolls stay spent when the Dial moves, until the daily reset.</p>
      </Tool>
    )
  },

  rabbitLeap({ save, enabled, d }) {
    const act = useAct()
    const { rules: r, state: s } = save
    return (
      <Tool title="Jump calculator">
        <p className="font-mono text-sm">
          base {r.leap.base} + {r.leap.perDial} × {d} SPD turns + {r.leap.perJump} × {s.jumps} jump{s.jumps === 1 ? '' : 's'} = <b className="text-acc2 text-lg">{leapDistance(r, d, s.jumps)} m</b>
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="acc" disabled={!enabled} onClick={() => act(E.jump())}>
            Jump
          </Btn>
          <Btn tone="ghost" disabled={s.jumps === 0} onClick={() => act(E.resetJumps())}>
            Reset chain
          </Btn>
        </div>
      </Tool>
    )
  },

  rabbitCrash({ d }) {
    const [dist, setDist] = useState('')
    const n = int(dist)
    const bonus = Number.isFinite(n) ? n * d : null
    return (
      <Tool title="Crash calculator">
        <Field label="Distance traveled">
          <Input inputMode="numeric" value={dist} onChange={(e) => setDist(e.target.value)} />
        </Field>
        {bonus !== null && (
          <p className="font-mono text-sm" aria-live="polite">
            Bonus Damage <b className="text-acc2">{bonus}</b> · Knockback <b>{2 * d}</b> spaces · Hits a surface: <b className="text-acc2">{2 * bonus}</b> total bonus
          </p>
        )}
      </Tool>
    )
  },
}
