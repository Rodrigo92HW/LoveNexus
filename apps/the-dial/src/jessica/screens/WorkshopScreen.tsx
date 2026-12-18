import { FlaskConical, Hammer, ImagePlus, Library } from 'lucide-react'
import { useState } from 'react'
import { signed, uid } from '@shared/journal'
import { readImage } from '@shared/persist'
import { Btn, cn, ConfirmBtn, Field, Input, int, Panel, Seg, Stepper, TextArea, Toggle } from '@shared/ui'
import * as E from '../engine'
import { DEVICE_STATUS, type DeviceStatus, type Invention, type Save, SPEEDS } from '../schema'
import { useStore } from '../store'

const blank = (): Invention => ({ id: uid(), name: '', description: '', effect: '', complex: false, unconventional: false, extraEffects: 0, statMod: false, speed: 'standard', time: '', notes: '' })

export const DEVICE_LABEL: Record<DeviceStatus, string> = { planned: 'Planned', construction: 'Under Construction', ready: 'Ready', active: 'Active', inactive: 'Inactive', destroyed: 'Destroyed' }

export function WorkshopScreen() {
  const save = useStore((s) => s.save)
  const [draft, setDraft] = useState<Invention>(blank)
  const edit = (inv: Invention) => {
    setDraft(inv)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  return (
    <>
      <Builder save={save} draft={draft} setDraft={setDraft} />
      <Inventions save={save} onEdit={edit} />
      <Devices save={save} />
    </>
  )
}

function GradeVsAvailable({ grade, save }: { grade: number; save: Save }) {
  const avail = E.availableGrade(save.state)
  const over = grade - avail
  return (
    <span className={cn('font-bold', over > 0 ? 'text-loss' : 'text-gain')}>
      {over > 0 ? `Exceeds S.ATK Dial ${signed(avail)} by ${over}` : `Within S.ATK Dial ${signed(avail)}`}
    </span>
  )
}

function Builder({ save, draft, setDraft }: { save: Save; draft: Invention; setDraft: (i: Invention) => void }) {
  const act = useStore((s) => s.act)
  const editing = save.state.inventions.some((i) => i.id === draft.id)
  const g = E.techGrade(draft, save.rules)
  const set = (p: Partial<Invention>) => setDraft({ ...draft, ...p })
  const cost = (n: number) => <span className="font-mono text-zinc-400">+{n}</span>
  return (
    <Panel title={editing ? 'Edit invention' : 'Invention builder'} icon={FlaskConical}>
      <Field label="Device name">
        <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Experimental Gravity Manipulator" />
      </Field>
      <Field label="Primary effect">
        <TextArea value={draft.effect} onChange={(e) => set({ effect: e.target.value })} />
      </Field>
      <Field label="Description">
        <TextArea value={draft.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <div>
        <Toggle checked={draft.complex} onChange={(complex) => set({ complex })} label={<>Complex: autonomous or multipurpose {cost(save.rules.tech.complex)}</>} />
        <Toggle checked={draft.unconventional} onChange={(unconventional) => set({ unconventional })} label={<>Unconventional: beyond current science {cost(save.rules.tech.unconventional)}</>} />
        <Toggle checked={draft.statMod} onChange={(statMod) => set({ statMod })} label={<>Directly modifies a Statistic or ability {cost(save.rules.tech.statMod)}</>} />
        <div className="flex min-h-11 items-center gap-3">
          <span className="flex-1 leading-tight">Additional effects beyond the first {cost(save.rules.tech.extraEffect)} each</span>
          <Stepper value={draft.extraEffects} onChange={(extraEffects) => set({ extraEffects })} min={0} max={20} />
        </div>
      </div>
      <Seg label="Construction speed" value={draft.speed} onChange={(speed) => set({ speed })} options={SPEEDS.map((k) => ({ value: k, label: `${E.SPEED_NAME[k]} +${save.rules.speed[k]}` }))} />
      {draft.speed === 'standard' && (
        <Field label="Normal construction time for this device">
          <Input value={draft.time} onChange={(e) => set({ time: e.target.value })} placeholder="e.g. 2 hours of lab work" />
        </Field>
      )}

      <div className="chamfer bg-black p-3 [--c:10px]">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="label">Required Technology Grade</div>
            <div className="font-mono font-bold text-acc text-4xl" aria-live="polite">
              {g.total}
            </div>
          </div>
          <div className="text-right text-sm">
            <GradeVsAvailable grade={g.total} save={save} />
            <div className="text-zinc-400">{E.buildTime(draft.speed, draft.time)}</div>
          </div>
        </div>
        <ul className="mt-2 space-y-0.5 font-mono text-[12px] text-zinc-400">
          {g.parts.map(([label, v]) => (
            <li key={label} className="flex justify-between">
              <span>{label}</span>
              <span>+{v}</span>
            </li>
          ))}
        </ul>
      </div>

      <Field label="GM notes">
        <TextArea value={draft.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Btn tone="ghost" onClick={() => setDraft(blank())}>
          {editing ? 'Cancel' : 'Clear'}
        </Btn>
        <Btn tone="acc" disabled={!draft.name.trim()} onClick={() => act(E.saveInvention({ ...draft, name: draft.name.trim() })) && setDraft(blank())}>
          {editing ? 'Save changes' : 'Save invention'}
        </Btn>
      </div>
    </Panel>
  )
}

function Inventions({ save, onEdit }: { save: Save; onEdit: (i: Invention) => void }) {
  const act = useStore((s) => s.act)
  const patch = useStore((s) => s.patch)
  const list = save.state.inventions
  const setImage = (id: string, url: string | null) => {
    const images = { ...useStore.getState().save.images }
    if (url) images[id] = url
    else delete images[id]
    patch({ images })
  }
  return (
    <Panel title={`Saved inventions (${list.length})`} icon={Library}>
      {list.length === 0 && <p className="text-sm text-zinc-500">Saved inventions become reusable templates you can build again.</p>}
      {list.map((inv) => {
        const grade = E.techGrade(inv, save.rules).total
        const over = grade > E.availableGrade(save.state)
        const img = save.images[inv.id]
        return (
          <article key={inv.id} className="space-y-2 border-t border-zinc-800 pt-3 first:border-0 first:pt-0">
            <div className="flex gap-3">
              {img && <img src={img} alt="" className="size-16 shrink-0 rounded object-cover ring-1 ring-zinc-700" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <h3 className="flex-1 text-lg leading-tight font-bold">{inv.name}</h3>
                  <span className="font-mono font-bold text-acc shrink-0 text-sm">G{grade}</span>
                </div>
                <div className="text-sm text-zinc-400">
                  {E.SPEED_NAME[inv.speed]} · {E.buildTime(inv.speed, inv.time)}
                </div>
                <div className="text-sm">
                  <GradeVsAvailable grade={grade} save={save} />
                </div>
              </div>
            </div>
            {inv.effect && <p className="text-[15px] leading-snug">{inv.effect}</p>}
            {inv.description && <p className="text-sm leading-snug text-zinc-400">{inv.description}</p>}
            {inv.notes && <p className="text-sm text-amber-300/90">GM: {inv.notes}</p>}
            <div className="grid grid-cols-4 gap-1.5">
              {over ? (
                <ConfirmBtn className="col-span-2 text-[13px]" onConfirm={() => act(E.buildDevice(inv, uid(), true))} confirm="GM approved? Build">
                  Override & build
                </ConfirmBtn>
              ) : (
                <Btn tone="acc" className="col-span-2" onClick={() => act(E.buildDevice(inv, uid(), false))}>
                  Build
                </Btn>
              )}
              <Btn className="px-1 text-[13px]" onClick={() => onEdit(inv)}>
                Edit
              </Btn>
              <Btn
                className="px-1 text-[13px]"
                onClick={() => {
                  const copy = { ...inv, id: uid(), name: `${inv.name} (copy)` }
                  if (act(E.saveInvention(copy)) && img) setImage(copy.id, img)
                }}
              >
                Copy
              </Btn>
              <label className="btn btn-default col-span-2 flex items-center justify-center gap-1.5 text-[13px]">
                <ImagePlus size={16} aria-hidden /> {img ? 'Change image' : 'Add image'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) setImage(inv.id, await readImage(f, 480))
                  }}
                />
              </label>
              {img ? (
                <Btn tone="ghost" className="px-1 text-[13px]" onClick={() => setImage(inv.id, null)}>
                  No image
                </Btn>
              ) : (
                <span />
              )}
              <ConfirmBtn className="px-1 text-[13px]" onConfirm={() => act(E.deleteInvention(inv.id))} confirm="Delete?">
                Delete
              </ConfirmBtn>
            </div>
          </article>
        )
      })}
    </Panel>
  )
}

/** Rapid construction: roll or enter the 1d4 Complex Actions it takes. */
function RapidTime({ id }: { id: string }) {
  const act = useStore((s) => s.act)
  const [d4, setD4] = useState('')
  const n = int(d4)
  return (
    <div className="flex gap-2">
      <Btn tone="acc" className="shrink-0" onClick={() => act(E.setDeviceRequired(id, 1 + Math.floor(Math.random() * 4)))}>
        Roll 1d4
      </Btn>
      <Input inputMode="numeric" value={d4} onChange={(e) => setD4(e.target.value)} placeholder="or enter 1–4" />
      <Btn disabled={!(n >= 1 && n <= 4)} onClick={() => act(E.setDeviceRequired(id, n))}>
        Set
      </Btn>
    </div>
  )
}

function Devices({ save }: { save: Save }) {
  const act = useStore((s) => s.act)
  const list = save.state.devices
  return (
    <Panel title={`Devices (${list.length})`} icon={Hammer}>
      {list.length === 0 && <p className="text-sm text-zinc-500">Build a saved invention to track its construction and use here.</p>}
      {list.map((d) => {
        const building = d.status === 'planned' || d.status === 'construction'
        const needsRoll = d.speed === 'rapid' && d.required === null
        return (
          <article key={d.id} className="space-y-2 border-t border-zinc-800 pt-3 first:border-0 first:pt-0">
            <div className="flex items-baseline gap-2">
              <h3 className={cn('flex-1 text-lg leading-tight font-bold', d.status === 'destroyed' && 'text-zinc-500 line-through')}>{d.name}</h3>
              <span className="font-mono text-[12px] text-zinc-400">
                G{d.grade}
                {d.override && ' · GM override'}
              </span>
            </div>
            <select aria-label="Device status" value={d.status} onChange={(e) => act(E.setDeviceStatus(d.id, e.target.value as DeviceStatus))} className="field font-sans">
              {DEVICE_STATUS.map((k) => (
                <option key={k} value={k}>
                  {DEVICE_LABEL[k]}
                </option>
              ))}
            </select>
            {building && needsRoll && <RapidTime id={d.id} />}
            <div className="flex items-center gap-2">
              <span className="flex-1 font-mono text-sm">
                Progress {d.progress}
                {d.required !== null ? ` / ${d.required} Complex Action${d.required > 1 ? 's' : ''}` : d.speed === 'standard' ? ' steps (normal construction time)' : ''}
              </span>
              {building && (
                <Btn tone="acc" disabled={needsRoll} onClick={() => act(E.advanceDevice(d.id))}>
                  {d.speed === 'standard' ? '+1 step' : '+1 Complex'}
                </Btn>
              )}
            </div>
            <ConfirmBtn className="w-full" onConfirm={() => act(E.removeDevice(d.id))} confirm="Remove from the tracker?">
              Remove
            </ConfirmBtn>
          </article>
        )
      })}
      <p className="text-xs text-zinc-500">Lowering S.ATK never changes a device. Apply any consequence by hand when the GM rules one.</p>
    </Panel>
  )
}
