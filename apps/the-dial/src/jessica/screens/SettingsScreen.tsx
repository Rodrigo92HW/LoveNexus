import { Database, RotateCcw, UserRound } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { errorText, signed } from '@shared/journal'
import { exportJson, readImage } from '@shared/persist'
import { Btn, ConfirmBtn, Field, Input, IntInput, Panel, Section, Seg, Stepper, Toggle } from '@shared/ui'
import * as E from '../engine'
import { ROMAN } from '../features'
import { defaultRules, LABEL, newSave, type Rules, type Save, type Stat, STATS } from '../schema'
import { useStore } from '../store'
import { Bunny } from '../Bunny'

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 leading-tight">
        {label}
        {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      </span>
      {children}
    </div>
  )
}

export function SettingsScreen() {
  const save = useStore((s) => s.save)
  const patch = useStore((s) => s.patch)
  const { rules: r, profile: p } = save
  const setR = (x: Partial<Rules>) => patch({ rules: { ...r, ...x } })
  const step = (value: number, onChange: (v: number) => void, min = -99, max = 99) => <Stepper value={value} onChange={onChange} min={min} max={max} />

  return (
    <>
      <Panel title="Character" icon={UserRound}>
        <div className="flex items-center gap-3">
          {p.portrait ? <img src={p.portrait} alt="" className="ring-acc/60 size-16 shrink-0 rounded-full object-cover ring-2" style={{ objectPosition: '50% 22%' }} /> : <Bunny size={64} className="text-acc shrink-0" />}
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="btn btn-default grid min-h-9 place-items-center text-xs">
              {p.portrait ? 'Change portrait' : 'Upload portrait'}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => e.target.files?.[0] && patch({ profile: { ...p, portrait: await readImage(e.target.files[0], 320) } })} />
            </label>
            {p.portrait && (
              <Btn tone="ghost" className="min-h-9 text-xs" onClick={() => patch({ profile: { ...p, portrait: undefined } })}>
                Remove
              </Btn>
            )}
          </div>
        </div>
        <p className="text-xs text-zinc-500">The portrait is stored only on this device.</p>
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <Field label="Name">
            <Input value={p.name} onChange={(e) => patch({ profile: { ...p, name: e.target.value } })} />
          </Field>
          <Field label="Level">
            <IntInput value={p.level} onChange={(level) => patch({ profile: { ...p, level } })} max={100} />
          </Field>
        </div>
        <div className="label">Base statistics</div>
        <div className="grid grid-cols-3 gap-2">
          {STATS.map((t) => (
            <Field key={t} label={LABEL[t]}>
              <IntInput value={p.base[t]} onChange={(v) => patch({ profile: { ...p, base: { ...p.base, [t]: v } } })} className="text-center" />
            </Field>
          ))}
        </div>
        <HpEdit key={`${save.state.hp.baseMax}/${save.state.hp.current}`} save={save} />
      </Panel>

      <Panel title="Rules" icon={RotateCcw}>
        <p className="text-sm text-zinc-400">These are the class's provisional rules. Edits apply from the next operation; past history keeps its values.</p>
      </Panel>

      <Section title="Dial">
        <div className="label">Node arrangement (clockwise from the top)</div>
        {r.order.map((t, i) => (
          <Row key={i} label={<span className="font-mono text-sm text-zinc-400">{i === 0 ? 'Top' : `${i * 60}°`}</span>}>
            <select
              aria-label={`Node ${i + 1}`}
              value={t}
              onChange={(e) => {
                const o = [...r.order]
                const j = o.indexOf(e.target.value as Stat)
                ;[o[i], o[j]] = [o[j]!, o[i]!] // swap keeps every statistic exactly once
                setR({ order: o })
              }}
              className="field w-40 font-sans"
            >
              {STATS.map((x) => (
                <option key={x} value={x}>
                  {LABEL[x]}
                </option>
              ))}
            </select>
          </Row>
        ))}
        <p className="text-xs text-zinc-500">Opposites: {[0, 1, 2].map((i) => `${LABEL[r.order[i]!]} ↔ ${LABEL[r.order[i + 3]!]}`).join(' · ')}</p>
        <div className="label pt-2">Rotation increments</div>
        <Row label="Selected">{step(r.increments.selected, (v) => setR({ increments: { ...r.increments, selected: v } }))}</Row>
        <Row label="Both adjacent">{step(r.increments.adjacent, (v) => setR({ increments: { ...r.increments, adjacent: v } }))}</Row>
        <Row label="Both next to the opposite">{step(r.increments.nearOpposite, (v) => setR({ increments: { ...r.increments, nearOpposite: v } }))}</Row>
        <Row label="Opposite">{step(r.increments.opposite, (v) => setR({ increments: { ...r.increments, opposite: v } }))}</Row>
        <div className="label pt-2">Limits</div>
        <Row label="Positive limit (Combat Stage)" hint="At the limit, the Dial can't turn toward that statistic or its neighbours.">
          {step(r.maxDial, (maxDial) => setR({ maxDial }), 0)}
        </Row>
        <Toggle checked={r.minDial !== null} onChange={(on) => setR({ minDial: on ? -12 : null })} label="Negative limit" hint="Not defined by the class; off by default. Values stop at it." />
        {r.minDial !== null && <Row label="Lowest value">{step(r.minDial, (minDial) => setR({ minDial }), -99, 0)}</Row>}
      </Section>

      <Section title="Feature Tiers">
        {r.tiers.map((req, i) => (
          <Row key={i} label={`Tier ${ROMAN[i + 1]} needs Dial`}>
            {step(req, (v) => setR({ tiers: r.tiers.map((x, j) => (j === i ? v : x)) }))}
          </Row>
        ))}
        <p className="text-xs text-zinc-500">Features unlock cumulatively; their values keep scaling with the Dial past Tier V.</p>
      </Section>

      <Section title="Monster control">
        <p className="text-sm text-zinc-400">
          Compares the statistic values (base + Combat Stages) of the lower half of the Dial with the upper half. The monster's share is how far the lower total falls below the upper one. Any shortfall: the monster intervenes.
        </p>
        <Row label="Shared control from (%)">{step(r.control.shared, (v) => setR({ control: { ...r.control, shared: v } }), 1, 100)}</Row>
        <Row label="Monster in control from (%)">{step(r.control.monster, (v) => setR({ control: { ...r.control, monster: v } }), 1, 100)}</Row>
        <Row label="Jessica's control bonus (%)" hint="Taken off the monster's share. Above 0, full Monster control needs a lower Monster threshold or the Set control buttons.">
          {step(r.control.jessicaBonus, (v) => setR({ control: { ...r.control, jessicaBonus: v } }), 0, 100)}
        </Row>
      </Section>

      <Section title="HP">
        <Row label="Max HP per positive HP Dial point">{step(r.hpPerPoint, (hpPerPoint) => setR({ hpPerPoint }), 0, 999)}</Row>
        <Row label="Max HP lost per negative HP Dial point" hint="Max HP never drops below 25% of base Max HP.">
          {step(r.hpLossPerPoint, (hpLossPerPoint) => setR({ hpLossPerPoint }), 0, 999)}
        </Row>
        <Seg
          label="When Max HP drops below Current HP"
          value={r.hpOverflow}
          onChange={(hpOverflow) => setR({ hpOverflow })}
          options={[
            { value: 'clamp', label: 'Lower to max' },
            { value: 'keep', label: 'Keep it' },
          ]}
        />
      </Section>

      <Section title="Technology Grade costs">
        <Row label="Complex device">{step(r.tech.complex, (v) => setR({ tech: { ...r.tech, complex: v } }), 0)}</Row>
        <Row label="Unconventional technology">{step(r.tech.unconventional, (v) => setR({ tech: { ...r.tech, unconventional: v } }), 0)}</Row>
        <Row label="Each additional effect">{step(r.tech.extraEffect, (v) => setR({ tech: { ...r.tech, extraEffect: v } }), 0)}</Row>
        <Row label="Modifies a Statistic or ability">{step(r.tech.statMod, (v) => setR({ tech: { ...r.tech, statMod: v } }), 0)}</Row>
        <Row label="Standard construction">{step(r.speed.standard, (v) => setR({ speed: { ...r.speed, standard: v } }), 0)}</Row>
        <Row label="Rapid construction">{step(r.speed.rapid, (v) => setR({ speed: { ...r.speed, rapid: v } }), 0)}</Row>
        <Row label="Instant construction">{step(r.speed.instant, (v) => setR({ speed: { ...r.speed, instant: v } }), 0)}</Row>
      </Section>

      <Section title="Provisional formulas">
        <p className="text-sm text-zinc-400">
          Rabbit Leap jump = base + (per Dial × SPD Dial) + (per jump × consecutive jumps). The class does not fix the base yet; agree it with the GM.
        </p>
        <Row label="Base jump distance (m)">{step(r.leap.base, (v) => setR({ leap: { ...r.leap, base: v } }), 0, 999)}</Row>
        <Row label="Per SPD Dial point">{step(r.leap.perDial, (v) => setR({ leap: { ...r.leap, perDial: v } }))}</Row>
        <Row label="Per consecutive jump">{step(r.leap.perJump, (v) => setR({ leap: { ...r.leap, perJump: v } }))}</Row>
      </Section>

      <Resets save={save} />
      <SaveData />
    </>
  )
}

function HpEdit({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const [base, setBase] = useState(save.state.hp.baseMax)
  const [cur, setCur] = useState(save.state.hp.current)
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label="Base Max HP">
        <div className="flex gap-1">
          <IntInput value={base} onChange={setBase} min={1} />
          <Btn disabled={base === save.state.hp.baseMax} onClick={() => act(E.setBaseMax(base))}>
            Set
          </Btn>
        </div>
      </Field>
      <Field label={`Current HP (max ${E.maxHp(save.state, save.rules)})`}>
        <div className="flex gap-1">
          <IntInput value={cur} onChange={setCur} />
          <Btn disabled={cur === save.state.hp.current} onClick={() => act(E.setHp(cur))}>
            Set
          </Btn>
        </div>
      </Field>
    </div>
  )
}

function Resets({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const s = save.state
  const items: { label: string; cmd: E.Cmd; off: boolean }[] = [
    { label: 'Reset Dial to 0', cmd: E.resetDial(), off: STATS.every((t) => s.dial[t] === 0) },
    { label: 'Reset daily uses', cmd: E.resetDaily(), off: s.charmSpent === 0 },
    { label: 'Restore HP to max', cmd: E.resetHp(), off: s.hp.current >= E.maxHp(s, save.rules) },
    { label: 'Restore all Thresholds', cmd: E.restoreThresholds(), off: !s.thresholds.some(Boolean) },
    { label: 'Reset jump chain', cmd: E.resetJumps(), off: s.jumps === 0 },
    { label: 'Recharge Last Standing', cmd: E.rechargeLastStanding('Manual reset'), off: s.lastStanding },
    { label: 'Clear control override', cmd: E.setControl(null), off: s.controlOverride === null },
    { label: 'Remove all devices', cmd: E.resetDevices(), off: s.devices.length === 0 },
  ]
  return (
    <Panel title="Resets" icon={RotateCcw}>
      <p className="text-sm text-zinc-400">Each reset is independent and can be undone. Nothing resets on its own at the end of a scene or session.</p>
      <div className="grid grid-cols-2 gap-2">
        {items.map((it) => (
          <ConfirmBtn key={it.label} className="text-[13px]" disabled={it.off} onConfirm={() => act(it.cmd)}>
            {it.label}
          </ConfirmBtn>
        ))}
      </div>
    </Panel>
  )
}

function SaveData() {
  const save = useStore((s) => s.save)
  const replace = useStore((s) => s.replace)
  const patch = useStore((s) => s.patch)
  const [incoming, setIncoming] = useState<Save | null>(null)
  const [error, setError] = useState('')
  const summary = (s: Save) => `${s.profile.name || 'Unnamed'} Lv ${s.profile.level} · HP ${s.state.hp.current}/${E.maxHp(s.state, s.rules)} · Dial ${STATS.map((t) => `${LABEL[t]} ${signed(s.state.dial[t])}`).join(' ')} · ${s.state.inventions.length} inventions · ${s.history.length} operations`

  return (
    <Panel title="Save data" icon={Database}>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="acc" onClick={() => exportJson(`jessica-dial-${new Date().toISOString().slice(0, 10)}.json`, E.prune(save))}>
          Export JSON
        </Btn>
        <label className="btn btn-default grid place-items-center">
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
                setError(errorText(x))
              }
            }}
          />
        </label>
      </div>
      {error && <p className="text-loss text-sm">Import rejected: {error}</p>}
      {incoming && (
        <div className="space-y-2 rounded bg-black p-3 ring-1 ring-acc/60">
          <p className="font-bold">Replace the current save?</p>
          <p className="text-xs text-zinc-400">File: {summary(incoming)}</p>
          <p className="text-xs text-zinc-400">Current: {summary(save)}</p>
          <div className="grid grid-cols-2 gap-2">
            <Btn tone="ghost" onClick={() => setIncoming(null)}>
              Cancel
            </Btn>
            <Btn
              tone="danger"
              onClick={() => {
                replace(incoming)
                setIncoming(null)
              }}
            >
              Replace
            </Btn>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <ConfirmBtn className="text-[13px]" onConfirm={() => patch({ rules: defaultRules() })} confirm="Restore defaults?">
          Default rules
        </ConfirmBtn>
        <ConfirmBtn className="text-[13px]" onConfirm={() => replace(newSave(undefined, save.rules))} confirm="Erase EVERYTHING?">
          New character
        </ConfirmBtn>
      </div>
      <p className="text-xs text-zinc-500">Everything saves automatically on this device. Export now and then as a backup; the file also moves the character to another device.</p>
    </Panel>
  )
}
