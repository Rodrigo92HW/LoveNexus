import { Btn, cn, ConfirmBtn, Field, Input, int, Panel, Toggle } from '@shared/ui'
import { Bookmark, Lock, Network, Spline, Waypoints } from 'lucide-react'
import { useState } from 'react'
import * as E from '../engine'
import { elasticMax, FORMULATIONS, MANEUVERS, PROP_LABEL, propText, roman } from '../features'
import { Numbers, TierBadge } from '../FeatureCard'
import type { Save, WebProps } from '../schema'
import { useStore } from '../store'

type Draft = { maneuver: string; formulations: string[]; gmApproved: boolean }

export function WebLabScreen() {
  const save = useStore((s) => s.save)
  const [draft, setDraft] = useState<Draft>({ maneuver: 'bind', formulations: [], gmApproved: false })
  return (
    <>
      <LiveProperties save={save} />
      <Builder save={save} draft={draft} setDraft={setDraft} />
      <SavedConfigs save={save} onLoad={setDraft} />
      <Maneuvers save={save} />
      {save.rules.trackWebs && <Webs save={save} />}
    </>
  )
}

function LiveProperties({ save }: { save: Save }) {
  const s = save.state
  const w = E.webAt(s)
  return (
    <Panel title="Web Lab" icon={Network}>
      <div className="grid grid-cols-3 gap-2 text-center">
        {(
          [
            ['Web', s.alloc.power.web],
            ['Versatile', s.alloc.power.versatile],
            ['Spider-Punch!', s.alloc.power.punch],
          ] as const
        ).map(([k, t]) => (
          <div key={k} className="rounded-sm bg-black p-1.5">
            <div className="label">{k}</div>
            <TierBadge tier={t} className="mt-1 inline-block text-[16px]" />
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
        {(Object.keys(PROP_LABEL) as (keyof WebProps)[]).map((k) => (
          <div key={k}>
            <dt className="label">{PROP_LABEL[k]}</dt>
            <dd className="text-acc2 font-mono text-[20px] font-bold">{propText(k, w[k])}</dd>
          </div>
        ))}
      </dl>
      <p className="text-[14px] text-zinc-400">Webs persist without maintenance. Manipulating a web follows your action economy and uses your current Tier.</p>
    </Panel>
  )
}

function Builder({ save, draft, setDraft }: { save: Save; draft: Draft; setDraft: (d: Draft) => void }) {
  const act = useStore((s) => s.act)
  const [name, setName] = useState('')
  const { state: s, profile: p, rules: r } = save
  const result = E.webAction(s, p, r, draft)
  const toggle = (id: string) => setDraft({ ...draft, formulations: draft.formulations.includes(id) ? draft.formulations.filter((x) => x !== id) : [...draft.formulations, id] })
  return (
    <Panel title="Web Action Builder" icon={Waypoints}>
      <div className="label">1 · Maneuver</div>
      <div className="grid grid-cols-3 gap-1.5">
        {MANEUVERS.map((m) => {
          const ready = E.maneuverReady(m.id, s)
          return (
            <button type="button" key={m.id} aria-pressed={draft.maneuver === m.id} onClick={() => setDraft({ ...draft, maneuver: m.id })} className={cn('chamfer min-h-11 px-1 text-[15px] leading-tight font-bold uppercase [--c:6px]', draft.maneuver === m.id ? 'bg-acc text-black' : ready ? 'bg-zinc-800 text-zinc-100' : 'bg-zinc-950 text-zinc-600 ring-1 ring-zinc-800 ring-inset')}>
              {m.name}
              {!ready && <span className="block text-[11px] font-semibold">Tier {roman(m.tier)}</span>}
            </button>
          )
        })}
      </div>
      <div className="label">2 · Formulations (Web Versátil)</div>
      <div className="flex flex-wrap gap-1.5">
        {FORMULATIONS.map((f) => {
          const on = draft.formulations.includes(f.id)
          const ready = E.formulationReady(f.id, s)
          return (
            <button type="button" key={f.id} aria-pressed={on} onClick={() => toggle(f.id)} className={cn('rounded-sm px-2 py-1.5 text-[14px] font-bold uppercase ring-1', on ? 'bg-acc2 text-black ring-acc2' : ready ? 'bg-zinc-900 text-zinc-200 ring-zinc-700' : 'bg-zinc-950 text-zinc-600 ring-zinc-800')}>
              {f.name.replace(' Webbing', '')}
              {!ready && <Lock size={11} className="ml-1 inline" aria-label="not available now" />}
            </button>
          )
        })}
      </div>
      {draft.formulations.length > 1 && <Toggle checked={draft.gmApproved} onChange={(gmApproved) => setDraft({ ...draft, gmApproved })} label="The GM approved combining these formulations" />}
      <div className="chamfer space-y-2.5 bg-black p-3 [--c:10px]">
        <div className="flex items-baseline gap-2">
          <span className="flex-1 text-[20px] font-extrabold uppercase italic">{[result.maneuver.name, ...draft.formulations.map((id) => FORMULATIONS.find((f) => f.id === id)!.name.replace(' Webbing', ''))].join(' + ')}</span>
          <span className="text-acc2 text-[14px] font-bold uppercase">{result.maneuver.action}</span>
        </div>
        <Numbers rows={result.rows} />
        <p className="text-[15px] leading-snug text-zinc-300">{result.maneuver.text}</p>
        {draft.formulations.length > 0 && <p className="text-[13px] text-zinc-500">A formulation changes the webbing of this action at no extra Action. Whether it suits this maneuver is the GM’s call.</p>}
        {draft.formulations.includes('elastic') && <ElasticCalculator versatileTier={s.alloc.power.versatile} />}
        {result.problems.length > 0 && (
          <ul className="text-warn space-y-0.5 text-[14px]">
            {result.problems.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex gap-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Reinforced Restraint" aria-label="Configuration name" />
        <Btn className="shrink-0" disabled={!name.trim()} onClick={() => act(E.saveWebConfig({ ...draft, name })) && setName('')}>
          Save
        </Btn>
      </div>
      {r.trackWebs && (
        <Btn className="w-full" disabled={result.problems.length > 0} onClick={() => act(E.recordWeb(draft))}>
          Record this web (keeps today’s strength)
        </Btn>
      )}
    </Panel>
  )
}

/** Elastic Webbing: fall cushioning and stretch damage. The stretch cannot pass the maximum without an override. */
export function ElasticCalculator({ versatileTier }: { versatileTier: number }) {
  const [stretch, setStretch] = useState('')
  const [webs, setWebs] = useState('1')
  const [override, setOverride] = useState(false)
  const max = elasticMax(versatileTier)
  const st = Math.max(0, int(stretch) || 0)
  const w = Math.max(0, int(webs) || 0)
  const over = st > max && !override
  return (
    <div className="space-y-2 rounded-sm bg-zinc-900 p-2.5 ring-1 ring-zinc-800">
      <div className="label flex items-center gap-1">
        <Spline size={13} aria-hidden /> Elastic Webbing · maximum {max} m
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Stretched (m)">
          <Input inputMode="numeric" value={stretch} onChange={(e) => setStretch(e.target.value)} placeholder="0" className={cn(over && 'ring-loss')} />
        </Field>
        <Field label="Webs cushioning a fall">
          <Input inputMode="numeric" value={webs} onChange={(e) => setWebs(e.target.value)} />
        </Field>
      </div>
      <Toggle checked={override} onChange={setOverride} label="Manual override: stretch past the maximum" />
      {over ? (
        <p className="text-loss text-[14px]">More than the maximum extension ({max} m). Enable the override if the GM allows it.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-2">
          <div>
            <dt className="label">Falling Damage</dt>
            <dd className="font-mono text-[16px] font-bold">−{w * max} dice</dd>
          </div>
          <div>
            <dt className="label">Extra melee dice</dt>
            <dd className="font-mono text-[16px] font-bold">+{st}</dd>
          </div>
        </dl>
      )}
    </div>
  )
}

function SavedConfigs({ save, onLoad }: { save: Save; onLoad: (d: Draft) => void }) {
  const act = useStore((s) => s.act)
  const { state: s, profile: p, rules: r } = save
  return (
    <Panel title="Saved configurations" icon={Bookmark}>
      {s.webConfigs.length === 0 && <p className="text-[15px] text-zinc-400">Save combinations you use often. They reserve no Stones; their values always follow your current Tiers.</p>}
      {s.webConfigs.map((c) => {
        const a = E.webAction(s, p, r, c)
        const ok = a.problems.length === 0
        return (
          <div key={c.id} className="chamfer space-y-1.5 bg-black p-2.5 [--c:9px]">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[17px] font-bold uppercase">{c.name}</span>
              <span className={cn('text-[13px] font-bold uppercase', ok ? 'text-gain' : 'text-warn')}>{ok ? 'Available' : 'Temporarily unavailable'}</span>
            </div>
            <div className="text-[14px] text-zinc-400">{[a.maneuver.name, ...c.formulations.map((id) => FORMULATIONS.find((f) => f.id === id)?.name ?? id)].join(' + ')}</div>
            <div className="font-mono text-[14px] text-zinc-200">{a.rows.slice(0, 3).map((x) => `${x.label} ${x.value}`).join(' · ')}</div>
            {!ok && <div className="text-warn text-[13px]">{a.problems.join('. ')}</div>}
            <div className="grid grid-cols-2 gap-2">
              <Btn className="min-h-9 text-[14px]" onClick={() => onLoad({ maneuver: c.maneuver, formulations: c.formulations, gmApproved: c.gmApproved })}>
                Load
              </Btn>
              <ConfirmBtn className="min-h-9 text-[14px]" confirm="Delete?" onConfirm={() => act(E.deleteWebConfig(c.id))}>
                Delete
              </ConfirmBtn>
            </div>
          </div>
        )
      })}
    </Panel>
  )
}

function Maneuvers({ save }: { save: Save }) {
  const s = save.state
  const w = E.webAt(s)
  return (
    <Panel title="Web maneuvers" icon={Network}>
      {MANEUVERS.map((m) => {
        const ready = E.maneuverReady(m.id, s)
        return (
          <div key={m.id} className={cn('rounded-sm p-2 ring-1', ready ? 'bg-black ring-zinc-700' : 'bg-zinc-950 ring-zinc-800')}>
            <div className="flex items-center gap-2">
              <TierBadge tier={m.tier} className={cn(!ready && 'text-zinc-500')} />
              <span className={cn('flex-1 font-bold uppercase', !ready && 'text-zinc-500')}>{m.name}</span>
              <span className="text-acc2 text-[13px] font-bold uppercase">{m.action}</span>
              <span className={cn('text-[13px] font-bold uppercase', ready ? 'text-gain' : 'text-zinc-500')}>{ready ? 'Available' : 'Locked'}</span>
            </div>
            <p className={cn('mt-1 text-[15px] leading-snug', ready ? 'text-zinc-300' : 'text-zinc-500')}>{m.text}</p>
            <div className="mt-1 font-mono text-[13px] text-zinc-400">{m.props.map((k) => `${PROP_LABEL[k]} ${propText(k, w[k])}`).join(' · ')}</div>
          </div>
        )
      })}
      <div className="space-y-1.5 rounded-sm bg-zinc-950 p-2 text-[15px] leading-snug text-zinc-300 ring-1 ring-zinc-800">
        <p><b className="uppercase">Web DC:</b> Las criaturas pueden resistir mediante ATK o SPD; el arrastre también depende de ATK, Fuerza Arácnida y los anclajes.</p>
        <p><b className="uppercase">Escape:</b> Una criatura Grappled puede usar una Acción de Movimiento para realizar una tirada de ATK o SPD contra Web DC (<b className="font-mono">{w.dc}</b>), o una Acción Compleja para realizar la misma tirada con ventaja. Puede intentarlo una vez por ronda. El éxito rompe las conexiones que la sujetan.</p>
        <p><b className="uppercase">Persistencia:</b> La telaraña es física y conserva la resistencia que tenía al crearse, aunque redistribuyas Stones. Manipularla activamente requiere el Tier actual.</p>
        <p><b className="uppercase">Acciones:</b> Utilizas una Acción de Movimiento para balancearte y una Acción Compleja para crear anclajes, controlar objetivos o construir estructuras elaboradas. Crear una conexión como parte de una maniobra no requiere una acción adicional.</p>
      </div>
    </Panel>
  )
}

function Webs({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const webs = save.state.webs
  return (
    <Panel title="Recorded webs" icon={Spline}>
      <p className="text-[14px] text-zinc-400">Optional. A web keeps the strength it had when created, even after you redistribute Stones. Turn this off in Settings.</p>
      {webs.map((x) => {
        const reinforced = x.formulations.includes('reinforced')
        return (
          <div key={x.id} className="flex items-start gap-2 rounded-sm bg-black p-2 ring-1 ring-zinc-800">
            <div className="min-w-0 flex-1">
              <div className="font-bold uppercase">{x.label}</div>
              <div className="font-mono text-[13px] text-zinc-300">
                Web {roman(x.webTier)} · DC {x.props.dc}
                {reinforced && ` · escape DC ${x.props.dc + 5}`} · {propText('weight', reinforced ? x.props.weight * 2 : x.props.weight)}
              </div>
            </div>
            <Btn tone="ghost" className="min-h-9 shrink-0 text-[13px]" onClick={() => act(E.removeWeb(x.id))}>
              Remove
            </Btn>
          </div>
        )
      })}
      {webs.length > 1 && (
        <ConfirmBtn className="w-full" onConfirm={() => act(E.clearWebs())}>
          Remove all
        </ConfirmBtn>
      )}
    </Panel>
  )
}
