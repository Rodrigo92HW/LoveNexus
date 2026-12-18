import { errorText } from '@shared/journal'
import { exportJson, readImage } from '@shared/persist'
import { Btn, ConfirmBtn, Field, Input, int, IntInput, Panel, Section, Seg, Stepper, Toggle } from '@shared/ui'
import { Database, History, RotateCcw, UserRound } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Emblem } from '../Emblem'
import * as E from '../engine'
import { defaultRules, LABEL, newSave, type Profile, type Rules, type Save, STATS } from '../schema'
import * as S from '../stones'
import { useStore } from '../store'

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

/** A whole number that may be left empty (not on the sheet yet). */
function OptionalInt({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  const [s, setS] = useState(value === null ? '' : String(value))
  return (
    <Field label={label}>
      <Input
        inputMode="text"
        value={s}
        placeholder="not set"
        onChange={(e) => {
          setS(e.target.value)
          const n = int(e.target.value)
          if (e.target.value.trim() === '') onChange(null)
          else if (Number.isFinite(n)) onChange(n)
        }}
      />
    </Field>
  )
}

export function SettingsScreen() {
  const save = useStore((s) => s.save)
  const patch = useStore((s) => s.patch)
  const { rules: r, profile: p } = save
  const setR = (x: Partial<Rules>) => patch({ rules: { ...r, ...x } })
  const setP = (x: Partial<Profile>) => patch({ profile: { ...p, ...x } })
  const step = (value: number, onChange: (v: number) => void, min = -99, max = 99) => <Stepper value={value} onChange={onChange} min={min} max={max} />
  const res = S.reserves(p, r)

  return (
    <>
      <Panel title="Character" icon={UserRound}>
        <div className="flex items-center gap-3">
          {p.portrait ? <img src={p.portrait} alt="" className="ring-acc/60 size-16 shrink-0 rounded-sm object-cover ring-2" style={{ objectPosition: '50% 22%' }} /> : <Emblem size={64} className="text-acc shrink-0" />}
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="btn btn-default grid min-h-9 place-items-center text-xs">
              {p.portrait ? 'Change portrait' : 'Upload portrait'}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => e.target.files?.[0] && setP({ portrait: await readImage(e.target.files[0], 320) })} />
            </label>
            {p.portrait && (
              <Btn tone="ghost" className="min-h-9 text-xs" onClick={() => setP({ portrait: undefined })}>
                Remove
              </Btn>
            )}
          </div>
        </div>
        <p className="text-xs text-zinc-500">The portrait is stored only on this device.</p>
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <Field label="Name">
            <Input value={p.name} onChange={(e) => setP({ name: e.target.value })} />
          </Field>
          <Field label="Level">
            <IntInput value={p.level} onChange={(level) => setP({ level })} min={1} max={r.progression.length} />
          </Field>
        </div>
        <div className="label">Base statistics</div>
        <div className="grid grid-cols-3 gap-2">
          {STATS.map((t) => (
            <Field key={t} label={LABEL[t]}>
              <IntInput value={p.base[t]} onChange={(v) => setP({ base: { ...p.base, [t]: v } })} className="text-center" />
            </Field>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <OptionalInt label="Acrobatics" value={p.acrobatics} onChange={(acrobatics) => setP({ acrobatics })} />
          <OptionalInt label="Movement (m)" value={p.movement} onChange={(movement) => setP({ movement: movement === null ? null : Math.max(0, movement) })} />
        </div>
        <p className="text-xs text-zinc-500">Acrobatics as on the sheet, double proficiency included (Acrobacias Arácnidas adds its own bonus). Movement is for Trepa Paredes.</p>
      </Panel>

      <Section title="Stones and Mobility" open>
        <p className="text-sm text-zinc-400">
          Level {p.level}: {res.stat} Stat Stones, {res.power} Power Stones, Mobility {res.mobility}.
        </p>
        <Row label="Extra Stat Stones" hint="Narrative rewards or GM decisions">
          {step(p.bonus.stat, (stat) => setP({ bonus: { ...p.bonus, stat } }))}
        </Row>
        <Row label="Extra Power Stones">{step(p.bonus.power, (power) => setP({ bonus: { ...p.bonus, power } }))}</Row>
        <Row label="Extra Mobility">{step(p.bonus.mobility, (mobility) => setP({ bonus: { ...p.bonus, mobility } }))}</Row>
      </Section>

      <Section title="Redistribution rules">
        <Row label="Out-of-combat limit: Mobility ×">{step(r.outOfCombatFactor, (outOfCombatFactor) => setR({ outOfCombatFactor }), 0, 10)}</Row>
        <Seg label="Out-of-combat redistribution recharges on" value={r.recovery} onChange={(recovery) => setR({ recovery })} options={[{ value: 'scene', label: 'Scene or Rest' }, { value: 'rest', label: 'Rest only' }]} />
        <Seg label="Placing unassigned Stones in a redistribution" value={r.freshStones} onChange={(freshStones) => setR({ freshStones })} options={[{ value: 'count', label: 'Counts' }, { value: 'free', label: 'Free' }]} />
        <p className="text-xs text-zinc-500">New Stones and setup normally go through Allocate mode, which never counts. “Free” also lets a redistribution place unassigned Stones without spending Mobility.</p>
      </Section>

      <Section title="HP and Features">
        <Row label="Max HP per HP Stat Stone">{step(r.hpPerStone, (hpPerStone) => setR({ hpPerStone }), 0, 999)}</Row>
        <Seg label="When Max HP drops below Current HP" value={r.hpOverflow} onChange={(hpOverflow) => setR({ hpOverflow })} options={[{ value: 'clamp', label: 'Lower to max' }, { value: 'keep', label: 'Keep it' }]} />
        <Row label="Carrying capacity per point of ATK (kg)" hint="0 = not set: Fuerza Arácnida shows only its multipliers">
          {step(r.carryPerAtk, (carryPerAtk) => setR({ carryPerAtk }), 0, 9999)}
        </Row>
        <Toggle checked={r.trackWebs} onChange={(trackWebs) => setR({ trackWebs })} label="Record persistent webs in the Web Lab" hint="Optional. Recorded webs keep the strength they had when created." />
      </Section>

      <Section title="Progression table">
        <p className="text-xs text-zinc-500">Stat Stones, Power Stones and Mobility per level. Levels past the table are never extrapolated: add a row to configure one.</p>
        {r.progression.map((row, i) => (
          <div key={i} className="grid grid-cols-[2.5rem_1fr_1fr_1fr] items-center gap-1.5">
            <span className="font-mono font-bold">{i + 1}</span>
            {(['stat', 'power', 'mobility'] as const).map((k) => (
              <IntInput key={k} aria-label={`Level ${i + 1} ${k}`} value={row[k]} onChange={(v) => setR({ progression: r.progression.map((x, j) => (j === i ? { ...x, [k]: v } : x)) })} className="text-center" />
            ))}
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <Btn onClick={() => setR({ progression: [...r.progression, { ...r.progression.at(-1)! }] })}>Add level</Btn>
          <Btn tone="ghost" disabled={r.progression.length <= Math.max(1, p.level)} onClick={() => setR({ progression: r.progression.slice(0, -1) })}>
            Remove last
          </Btn>
        </div>
      </Section>

      <Resets save={save} />
      <SaveData />
      <Recent save={save} />
    </>
  )
}

function Resets({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const s = save.state
  const items = [
    { label: 'Restore HP to max', cmd: E.restoreHp(), off: s.hp.current >= E.maxHp(s, save.rules) },
    { label: 'Restore all Thresholds', cmd: E.restoreThresholds(), off: !s.thresholds.some(Boolean) },
    { label: 'Clear Combat Stages', cmd: E.clearCs(), off: Object.values(s.cs).every((v) => v === 0) },
    { label: 'Rest: recharge redistribution', cmd: E.recharge('rest'), off: !s.outOfCombatUsed },
    { label: 'Remove all recorded webs', cmd: E.clearWebs(), off: s.webs.length === 0 },
  ]
  return (
    <Panel title="Resets" icon={RotateCcw}>
      <div className="grid grid-cols-2 gap-2">
        {items.map((x) => (
          <ConfirmBtn key={x.label} className="text-[13px]" disabled={x.off} onConfirm={() => act(x.cmd)}>
            {x.label}
          </ConfirmBtn>
        ))}
      </div>
      <p className="text-xs text-zinc-500">Every reset can be undone.</p>
    </Panel>
  )
}

function SaveData() {
  const save = useStore((s) => s.save)
  const replace = useStore((s) => s.replace)
  const patch = useStore((s) => s.patch)
  const [incoming, setIncoming] = useState<Save | null>(null)
  const [error, setError] = useState('')
  const summary = (s: Save) => {
    const a = S.assigned(s.state.alloc)
    return `${s.profile.name || 'Unnamed'} Lv ${s.profile.level} · HP ${s.state.hp.current}/${E.maxHp(s.state, s.rules)} · ${a.stat} Stat and ${a.power} Power Stones · ${s.state.presets.length} presets · ${s.history.length} operations`
  }

  return (
    <Panel title="Save data" icon={Database}>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="acc" onClick={() => exportJson(`spider-man-${new Date().toISOString().slice(0, 10)}.json`, save)}>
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
        <div className="ring-acc/60 space-y-2 rounded-sm bg-black p-3 ring-1">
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
        <ConfirmBtn className="text-[13px]" disabled={save.profile.level > defaultRules().progression.length} onConfirm={() => patch({ rules: defaultRules() })} confirm="Restore defaults?">
          Default rules
        </ConfirmBtn>
        <ConfirmBtn className="text-[13px]" onConfirm={() => replace({ ...newSave(), rules: save.rules })} confirm="Erase EVERYTHING?">
          New character
        </ConfirmBtn>
      </div>
      <p className="text-xs text-zinc-500">Everything saves automatically on this device. Export now and then as a backup; the file also moves the character to another device. Each character app keeps its own save.</p>
    </Panel>
  )
}

function Recent({ save }: { save: Save }) {
  const recent = save.history.slice(-12).reverse()
  if (!recent.length) return null
  return (
    <Section title={<span className="flex items-center gap-2"><History size={16} aria-hidden /> Recent operations</span>}>
      {recent.map((t) => (
        <div key={t.seq} className="border-b border-zinc-800 pb-1.5">
          <div className="flex justify-between gap-2 text-[15px] font-bold">
            <span>{t.title}</span>
            <span className="shrink-0 font-mono text-[12px] font-normal text-zinc-500">{new Date(t.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          {t.lines.map((l, i) => (
            <div key={i} className="text-[13px] text-zinc-400">
              {l}
            </div>
          ))}
        </div>
      ))}
    </Section>
  )
}
