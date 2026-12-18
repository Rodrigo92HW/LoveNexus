import { type ReactNode, useState } from 'react'
import { FEATURE_INFO } from '../engine/defaults'
import * as E from '../engine/engine'
import type { Bet, Effect, FeatureId, Nft, PumpKind } from '../engine/schema'
import { NftArt, newSeed, seedOf, TIER_COLOR, TIERS, traits, traitText } from '../nftArt'
import { useStore } from '../store'
import { AssetSelect, Btn, cn, Exec, Field, fmt, Input, num, NumInput, readImage, Seg, Section, signed, Stepper, tone } from '../ui'

const int = (s: string) => {
  const n = num(s)
  return Number.isInteger(n) ? n : NaN
}
const qty = (s: string) => Math.max(0, int(s) || 0)
const finalCost = (auto: number, override: string) => (override.trim() === '' ? auto : num(override))
const rounds = (n: number) => `${n} round${n === 1 ? '' : 's'}`
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const compact = (xs: (string | false)[]) => xs.filter((x): x is string => !!x)
const useSave = () => useStore((s) => s.save)
const useActiveAssets = () => useSave().state.assets.filter((a) => !a.archived)

function Feature({ id, desc, children }: { id: FeatureId; desc: string; children: ReactNode }) {
  const info = FEATURE_INFO[id]
  return (
    <Section
      title={
        <div className="flex items-start gap-2.5">
          <span className="font-display pt-0.5 text-[13px] text-amber-400">{info.n}</span>
          <div className="min-w-0">
            <div className="leading-tight">{info.name}</div>
            <div className="text-sm leading-tight font-medium text-zinc-400">{info.tagline}</div>
          </div>
        </div>
      }
      right={<span className="label shrink-0 self-start rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">{info.action}</span>}
    >
      <p className="text-sm text-zinc-400">{desc}</p>
      {children}
    </Section>
  )
}

function CostField({ auto, value, onChange }: { auto: number; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={`Capital cost · auto ${fmt(auto)} C (type to override)`}>
      <NumInput value={value} onChange={onChange} placeholder={`${fmt(auto)}`} />
    </Field>
  )
}

function Qty({ label, unit, value, onChange }: { label: string; unit: number; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 text-sm">
        {label}
        <div className="text-xs text-zinc-500">{fmt(unit)} C each</div>
      </div>
      <div className="w-40">
        <Stepper value={value} onChange={onChange} />
      </div>
    </div>
  )
}

// ---------- 01 Market Manipulation ----------
function Manipulation() {
  const costs = useSave().config.costs
  const assets = useActiveAssets()
  const [target, setTarget] = useState('')
  const [eff, setEff] = useState<'stage' | 'proficiency' | 'power'>('stage')
  const [detail, setDetail] = useState('')
  const [count, setCount] = useState('1')
  const [dur, setDur] = useState('1')
  const [ov, setOv] = useState('')
  const a = assets.find((x) => x.id === target) ?? assets[0]
  const q = qty(count)
  const r = qty(dur)
  const auto = E.r2(costs[eff] * q * r)
  const name = { stage: 'Combat Stage', proficiency: 'Proficiency', power: 'Power use' }[eff]
  const cmd =
    a && q && r
      ? E.featureSpend({ feature: 'manipulation', title: `Market Manipulation → ${a.name}`, lines: [`+${plural(q, name)}${detail.trim() ? ` · ${detail.trim()}` : ''} for ${rounds(r)}`], cost: finalCost(auto, ov), assetId: a.id })
      : null
  return (
    <Feature id="manipulation" desc="Spend Capital to temporarily improve a Market creature: Combat Stages, a Proficiency or extra Power uses. Cost is per round of duration. Its Market Value does not change.">
      <Field label="Target">
        <AssetSelect value={a?.id ?? ''} onChange={setTarget} assets={assets} />
      </Field>
      <Seg value={eff} onChange={setEff} options={[{ value: 'stage', label: 'Stages' }, { value: 'proficiency', label: 'Proficiency' }, { value: 'power', label: 'Power uses' }]} />
      <Field label={{ stage: 'Statistic', proficiency: 'Proficiency', power: 'Power' }[eff]}>
        <Input value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="optional" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={`Quantity (${fmt(costs[eff])} C)`}>
          <Stepper value={count} onChange={setCount} min={1} />
        </Field>
        <Field label="Duration (rounds)">
          <Stepper value={dur} onChange={setDur} min={1} />
        </Field>
      </div>
      <CostField auto={auto} value={ov} onChange={setOv} />
      <Exec
        cmd={cmd}
        label="Execute Market Manipulation"
        onDone={() => {
          setOv('')
          setDetail('')
        }}
      />
    </Feature>
  )
}

// ---------- 02 Buy the Dip ----------
function BuyTheDip() {
  const costs = useSave().config.costs
  const assets = useActiveAssets()
  const [target, setTarget] = useState('')
  const [lots, setLots] = useState('0')
  const [margin, setMargin] = useState('')
  const [hp, setHp] = useState('0')
  const [dr, setDr] = useState('0')
  const [res, setRes] = useState('')
  const [thr, setThr] = useState('0')
  const [dur, setDur] = useState('1')
  const [ov, setOv] = useState('')
  const a = assets.find((x) => x.id === target) ?? assets[0]
  const L = qty(lots)
  const H = qty(hp)
  const D = qty(dr)
  const T = qty(thr)
  const R = qty(dur) || 1
  const auto = E.r2(H * costs.hp + D * costs.dr * R + (res.trim() ? costs.resistance * R : 0) + T * costs.threshold)
  const lines = compact([H > 0 && `Restore ${H} HP`, D > 0 && `+${D} Damage Reduction for ${rounds(R)}`, !!res.trim() && `Resistance to ${res.trim()} for ${rounds(R)}`, T > 0 && `Restore ${plural(T, 'Threshold')} (no Market effect)`])
  const cmd = a && (L > 0 || auto > 0 || ov.trim()) ? E.buyTheDip({ assetId: a.id, lots: L, margin: L ? num(margin) : 0, lines, cost: finalCost(auto, ov) }) : null
  const reset = () => {
    ;[setLots, setHp, setDr, setThr].forEach((f) => f('0'))
    ;[setRes, setMargin, setOv].forEach((f) => f(''))
  }
  return (
    <Feature id="dip" desc="When a creature loses a Threshold: open a Long at its updated Market Value and/or buy it HP, Damage Reduction, a Resistance or a Threshold. Persistent effects last 1 round; each extra round costs again. Restored Thresholds do not raise Market Value.">
      <Field label="Creature that just lost a Threshold">
        <AssetSelect value={a?.id ?? ''} onChange={setTarget} assets={assets} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label={`Long lots @ ${a ? fmt(a.value) : '–'}`}>
          <Stepper value={lots} onChange={setLots} />
        </Field>
        <Field label="Margin">
          <NumInput value={margin} onChange={setMargin} placeholder={L ? 'required' : '—'} disabled={!L} />
        </Field>
      </div>
      <Qty label="Restore HP" unit={costs.hp} value={hp} onChange={setHp} />
      <Qty label="Damage Reduction" unit={costs.dr} value={dr} onChange={setDr} />
      <Qty label="Restore Threshold" unit={costs.threshold} value={thr} onChange={setThr} />
      <Field label={`Resistance to type (${fmt(costs.resistance)} C/round)`}>
        <Input value={res} onChange={(e) => setRes(e.target.value)} placeholder="e.g. Fire — leave empty for none" />
      </Field>
      <Field label="Rounds for DR / Resistance">
        <Stepper value={dur} onChange={setDur} min={1} />
      </Field>
      <CostField auto={auto} value={ov} onChange={setOv} />
      <Exec cmd={cmd} label="Buy the Dip" tone="green" onDone={reset} />
    </Feature>
  )
}

// ---------- 03 Dividend Yield ----------
const DIVIDEND_EFFECTS = [
  ['hp', 'Restore HP'],
  ['movement', 'Movement Action'],
  ['free', 'Free Action'],
  ['reaction', 'Reaction'],
  ['complex', 'Complex Action'],
  ['power', 'Power use'],
] as const

function Dividend() {
  const save = useSave()
  const costs = save.config.costs
  const profitable = save.state.positions.filter((p) => E.pnl(p, E.valueOf(save.state, p.assetId)) > 0)
  const [pid, setPid] = useState('')
  const [lots, setLots] = useState('')
  const [target, setTarget] = useState('')
  const [q, setQ] = useState<Record<string, string>>({})
  const [ov, setOv] = useState('')
  const p = profitable.find((x) => x.id === pid) ?? profitable[0]
  if (!p)
    return (
      <Feature id="dividend" desc="Close part of a profitable position and turn the realized Capital into resources for another creature.">
        <p className="text-sm text-zinc-500">No profitable position right now.</p>
      </Feature>
    )
  const k = lots === '' ? p.lots : int(lots)
  const auto = E.r2(DIVIDEND_EFFECTS.reduce((t, [key]) => t + qty(q[key] ?? '0') * costs[key], 0))
  const lines = compact(DIVIDEND_EFFECTS.map(([key, label]) => qty(q[key] ?? '0') > 0 && (key === 'hp' ? `Restore ${qty(q[key]!)} HP` : `Restore ${plural(qty(q[key]!), label)}`)))
  const closing = E.preview(save, E.closePosition(p.id, k))
  const available = closing.tx ? E.r2(closing.tx.after.capital - closing.tx.before.capital) : 0
  const ticker = (id: string) => save.state.assets.find((a) => a.id === id)?.ticker
  return (
    <Feature id="dividend" desc="Close part of a profitable position and turn the realized Capital into resources for another creature. Debt is repaid first; this cannot be financed with Debt.">
      <Field label="Profitable position">
        <select
          value={p.id}
          onChange={(e) => {
            setPid(e.target.value)
            setLots('')
          }}
          className="h-11 w-full rounded-lg bg-zinc-950 px-3 ring-1 ring-zinc-700"
        >
          {profitable.map((x) => (
            <option key={x.id} value={x.id}>
              {ticker(x.assetId)} {x.dir} {x.lots} lots · {signed(E.pnl(x, E.valueOf(save.state, x.assetId)))} C
            </option>
          ))}
        </select>
      </Field>
      <Field label={`Lots to close (of ${p.lots})`}>
        <Stepper value={lots === '' ? String(p.lots) : lots} onChange={setLots} min={1} />
      </Field>
      <div className="rounded-lg bg-black/40 p-2 text-sm">
        {closing.tx ? (
          <>
            Realized {fmt(E.r2(closing.tx.after.capital - closing.tx.before.capital + closing.tx.before.debt - closing.tx.after.debt))} C · Debt repaid {fmt(E.r2(closing.tx.before.debt - closing.tx.after.debt))} C ·{' '}
            <b className="text-amber-400">Available {fmt(available)} C</b>
          </>
        ) : (
          <span className="text-red-400">{closing.error}</span>
        )}
      </div>
      <Field label="Creature receiving the dividend">
        <Input list="creatures" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Ally name" />
      </Field>
      {DIVIDEND_EFFECTS.map(([key, label]) => (
        <Qty key={key} label={label} unit={costs[key]} value={q[key] ?? '0'} onChange={(v) => setQ({ ...q, [key]: v })} />
      ))}
      <CostField auto={auto} value={ov} onChange={setOv} />
      <Exec
        cmd={E.dividendYield({ positionId: p.id, lots: k, target: target.trim(), lines, cost: finalCost(auto, ov) })}
        label="Pay Dividend"
        onDone={() => {
          setQ({})
          setOv('')
          setLots('')
        }}
      />
    </Feature>
  )
}

// ---------- 04 Margin Call ----------
function MarginCall() {
  const save = useSave()
  const assets = useActiveAssets()
  const [target, setTarget] = useState('')
  const [spent, setSpent] = useState('')
  const [quality, setQuality] = useState('')
  const [roll, setRoll] = useState('')
  const a = assets.find((x) => x.id === target) ?? assets[0]
  const S = num(spent)
  const dc = Number.isFinite(S) ? E.marginCallDC(S) : null
  const R = num(roll)
  const last = a && a.history.length > 1 ? E.r2(a.value - a.history.at(-2)!) : 0
  const cmd = a && spent.trim() ? E.marginCall({ assetId: a.id, cost: S, quality: quality.trim(), roll: roll.trim() === '' ? null : R }) : null
  return (
    <Feature id="marginCall" desc="Spend Capital to make a creature whose Market Value is declining lose a resource or temporarily lose access to a quality. It saves against DC = 10 + Capital spent / 10.">
      <Field label="Target">
        <AssetSelect value={a?.id ?? ''} onChange={setTarget} assets={assets} />
      </Field>
      {a && (
        <p className={cn('text-xs', last < 0 ? 'text-red-400' : 'text-amber-300')}>
          Last move {signed(last)} · vs initial {signed(E.r2(a.value - a.initial))}
          {last >= 0 && ' — not currently declining'}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Capital spent">
          <NumInput value={spent} onChange={setSpent} />
        </Field>
        <Field label="Saving Throw result">
          <NumInput value={roll} onChange={setRoll} placeholder="optional" />
        </Field>
      </div>
      <Field label="Resource or quality to lose">
        <Input value={quality} onChange={(e) => setQuality(e.target.value)} placeholder="e.g. 1 Threshold, Flying" />
      </Field>
      <div className="flex items-center justify-between rounded-lg bg-black/40 p-3">
        <div>
          <div className="text-xs text-zinc-500">DC</div>
          <div className="text-2xl font-bold text-amber-400">{dc === null ? '–' : fmt(E.r2(dc))}</div>
        </div>
        {dc !== null && Number.isFinite(R) && (
          <div className="text-right">
            <div className={cn('text-lg font-bold', R >= dc ? 'text-emerald-400' : 'text-red-400')}>{R >= dc ? 'SAVED' : 'FAILED'}</div>
            <div className="text-xs text-zinc-400">{signed(E.r2(R - dc))} vs DC</div>
          </div>
        )}
      </div>
      {save.config.marginCallMarketRule && <p className="text-xs text-amber-300">Optional rule ON: a successful save raises the target's Market Value by (result − DC).</p>}
      <Exec
        cmd={cmd}
        label="Execute Margin Call"
        tone="red"
        onDone={() => {
          setRoll('')
          setSpent('')
        }}
      />
    </Feature>
  )
}

// ---------- 05 Pump and Dump ----------
function PumpDump() {
  const save = useSave()
  const [target, setTarget] = useState('')
  const [kind, setKind] = useState<PumpKind>('stages')
  const [detail, setDetail] = useState('')
  const [amount, setAmount] = useState('')
  const [start, setStart] = useState('1')
  const [ov, setOv] = useState('')
  const auto = kind === 'hp' ? E.r2(qty(amount) * save.config.costs.hp) : save.config.pump[kind]
  const amt = kind === 'hp' ? num(amount) : 0
  const cmd = target.trim() ? E.startPump({ target, kind, detail: detail.trim(), amount: amt, cost: finalCost(auto, ov), startRound: int(start) }) : null
  return (
    <Feature id="pump" desc="An extraordinary boost for one round that turns into the equal penalty during the following round. Track it under Registers.">
      <Field label="Target">
        <Input list="creatures" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Creature name" />
      </Field>
      <Seg
        value={kind}
        onChange={setKind}
        options={[
          { value: 'stages', label: '+6 CS' },
          { value: 'dice', label: 'Dice ×2' },
          { value: 'advantage', label: 'Adv.' },
          { value: 'hp', label: 'Full HP' },
        ]}
      />
      <div className="rounded-lg bg-black/40 p-2 text-sm">
        <span className="text-emerald-400">Pump: {E.pumpLabel(kind, detail.trim(), qty(amount))}</span>
        <br />
        <span className="text-red-400">Dump next round: {E.dumpLabel(kind, detail.trim(), qty(amount))}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {kind === 'stages' && (
          <Field label="Statistic">
            <Input value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="e.g. Attack" />
          </Field>
        )}
        {kind === 'hp' && (
          <Field label="Missing HP restored">
            <NumInput value={amount} onChange={setAmount} />
          </Field>
        )}
        <Field label="Starting round">
          <NumInput inputMode="numeric" value={start} onChange={setStart} />
        </Field>
      </div>
      <CostField auto={auto} value={ov} onChange={setOv} />
      <Exec
        cmd={cmd}
        label="Pump it"
        tone="green"
        onDone={() => {
          setOv('')
          setAmount('')
        }}
      />
    </Feature>
  )
}

// ---------- 06 NFT ----------
function Mint() {
  const assets = useActiveAssets()
  const [creator, setCreator] = useState('')
  const [power, setPower] = useState('')
  const [desc, setDesc] = useState('')
  const [owner, setOwner] = useState('')
  const [image, setImage] = useState<string | undefined>()
  const [seed, setSeed] = useState(newSeed)
  const [ov, setOv] = useState('')
  const a = assets.find((x) => x.id === creator) ?? assets[0]
  const auto = a ? E.nftBaseCost(a.value) : 0
  const tier = traits(seed).tier
  const cmd = a && power.trim() ? E.createNft({ power, creatorId: a.id, description: desc.trim(), owner, image, seed, cost: finalCost(auto, ov) }) : null
  return (
    <Feature id="nft" desc="Record one manifestation of a Power as a unique NFT. Its owner may reproduce it once. Base cost = creator's Market Value / 2; the GM may override it.">
      <Field label="Power">
        <Input value={power} onChange={(e) => setPower(e.target.value)} placeholder="e.g. Thunderbolt (the crit that ended Rex)" />
      </Field>
      <Field label="Original creator">
        <AssetSelect value={a?.id ?? ''} onChange={setCreator} assets={assets} />
      </Field>
      <Field label="Description">
        <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What exactly was recorded" />
      </Field>
      <Field label="Owner">
        <Input list="creatures" value={owner} onChange={(e) => setOwner(e.target.value)} placeholder={E.GAMBLER} />
      </Field>
      <div className="flex gap-3">
        {image ? <img src={image} alt="" className="size-28 shrink-0 rounded-md object-cover" /> : <NftArt seed={seed} size={112} className="shrink-0 rounded-md" />}
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
          <div>
            <div className={cn('label', image ? 'text-zinc-400' : TIER_COLOR[tier])}>✦ {image ? 'Custom art' : TIERS[tier]}</div>
            <div className="text-xs leading-tight text-zinc-400">{image ? 'Your own image' : traitText(seed)}</div>
          </div>
          <Btn
            className="min-h-9 text-xs"
            onClick={() => {
              setImage(undefined)
              setSeed(newSeed())
            }}
          >
            ✦ Reroll art
          </Btn>
          <label className="btn btn-ghost grid min-h-9 place-items-center text-xs">
            Use own image
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => e.target.files?.[0] && setImage(await readImage(e.target.files[0], 256))} />
          </label>
        </div>
      </div>
      <CostField auto={auto} value={ov} onChange={setOv} />
      <Exec
        cmd={cmd}
        label="Mint NFT"
        onDone={() => {
          setPower('')
          setDesc('')
          setOv('')
          setImage(undefined)
          setSeed(newSeed())
        }}
      />
    </Feature>
  )
}

// ---------- 07 All In ----------
const ODDS = [
  [80, 1.25],
  [50, 2],
  [25, 4],
  [10, 10],
  [5, 20],
  [1, 100],
] as const

function AllIn() {
  const [desc, setDesc] = useState('')
  const [success, setSuccess] = useState('')
  const [failure, setFailure] = useState('')
  const [wager, setWager] = useState('')
  const [qualities, setQualities] = useState('')
  const [reward, setReward] = useState('')
  const [mult, setMult] = useState('')
  const W = wager.trim() === '' ? 0 : num(wager)
  const X = mult.trim() === '' ? null : num(mult)
  const cmd = desc.trim() ? E.openBet({ description: desc, success, failure, wager: W, qualities, reward, multiplier: X }) : null
  return (
    <Feature id="allIn" desc="Wager Capital or personal qualities on an uncertain future event. The GM sets the reward. A multiplier is the total payout, wager included.">
      <Field label="Bet">
        <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. Jessica wins the duel" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Wins if">
          <Input value={success} onChange={(e) => setSuccess(e.target.value)} />
        </Field>
        <Field label="Loses if">
          <Input value={failure} onChange={(e) => setFailure(e.target.value)} />
        </Field>
        <Field label="Capital wagered">
          <NumInput value={wager} onChange={setWager} placeholder="0" />
        </Field>
        <Field label="Payout ×">
          <NumInput value={mult} onChange={setMult} placeholder="none" />
        </Field>
      </div>
      <div className="grid grid-cols-6 gap-1">
        {ODDS.map(([p, x]) => (
          <button type="button" key={p} onClick={() => setMult(String(x))} className={cn('rounded-md py-1.5 text-center text-[11px] leading-tight ring-1', X === x ? 'bg-amber-400 text-black ring-amber-400' : 'bg-zinc-950 text-zinc-300 ring-zinc-700')}>
            {p}%
            <br />
            <b>×{x}</b>
          </button>
        ))}
      </div>
      <Field label="Personal qualities wagered">
        <Input value={qualities} onChange={(e) => setQualities(e.target.value)} placeholder="e.g. 1 Max Threshold, her memories of home" />
      </Field>
      <Field label="Agreed reward (non-monetary)">
        <Input value={reward} onChange={(e) => setReward(e.target.value)} placeholder="optional" />
      </Field>
      {X !== null && W > 0 && Number.isFinite(X) && (
        <p className="text-sm text-zinc-300">
          A win returns <b className="text-emerald-400">{fmt(E.r2(W * X))} C</b> (net {signed(E.r2(W * X - W))} C).
        </p>
      )}
      <Exec
        cmd={cmd}
        label="Go All In"
        tone="red"
        onDone={() => [setDesc, setSuccess, setFailure, setWager, setQualities, setReward, setMult].forEach((f) => f(''))}
      />
    </Feature>
  )
}

// ---------- Registers ----------
const badge = (text: string, cls: string) => <span className={cn('shrink-0 self-start rounded px-1.5 py-0.5 text-[11px] font-bold', cls)}>{text}</span>

function NftRow({ n }: { n: Nft }) {
  const act = useStore((s) => s.act)
  const [mode, setMode] = useState<'transfer' | 'sell' | null>(null)
  const [val, setVal] = useState('')
  const live = n.status === 'AVAILABLE' || n.status === 'TRANSFERRED'
  const done = () => {
    setMode(null)
    setVal('')
  }
  const seed = seedOf(n)
  const tier = traits(seed).tier
  const spent = n.status === 'CONSUMED' || n.status === 'SOLD'
  return (
    <div className="space-y-2 rounded-lg bg-black/30 p-2">
      <div className="flex gap-3">
        {n.image ? (
          <img src={n.image} alt="" className={cn('size-20 shrink-0 rounded-md object-cover', spent && 'opacity-40 grayscale')} />
        ) : (
          <NftArt seed={seed} size={80} label={`#${n.number}`} className={cn('shrink-0 rounded-md', spent && 'opacity-40 grayscale')} />
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex gap-2">
            <div className="flex-1 leading-tight font-bold">
              #{n.number} {n.power}
            </div>
            {badge(n.status, { AVAILABLE: 'bg-emerald-500/20 text-emerald-300', TRANSFERRED: 'bg-sky-500/20 text-sky-300', SOLD: 'bg-amber-500/20 text-amber-300', CONSUMED: 'bg-zinc-700 text-zinc-400' }[n.status])}
          </div>
          {!n.image && (
            <div className={cn('label', TIER_COLOR[tier])}>
              ✦ {TIERS[tier]} <span className="font-medium tracking-normal text-zinc-500 normal-case">{traitText(seed)}</span>
            </div>
          )}
          <div className="text-xs text-zinc-400">
            by {n.creator} · owner {n.owner} · {fmt(n.cost)} C{n.price !== undefined && ` · sold ${fmt(n.price)} C`}
          </div>
          {n.description && <div className="text-xs text-zinc-500">{n.description}</div>}
        </div>
      </div>
      {live && (
        <div className="grid grid-cols-3 gap-1">
          <Btn className="min-h-9 text-xs" onClick={() => act(E.consumeNft(n.id))}>
            Consume
          </Btn>
          <Btn className="min-h-9 text-xs" onClick={() => setMode(mode === 'transfer' ? null : 'transfer')}>
            Transfer
          </Btn>
          <Btn className="min-h-9 text-xs" disabled={n.status !== 'AVAILABLE'} onClick={() => setMode(mode === 'sell' ? null : 'sell')}>
            Sell
          </Btn>
        </div>
      )}
      {mode === 'transfer' && (
        <div className="flex gap-1">
          <Input list="creatures" value={val} onChange={(e) => setVal(e.target.value)} placeholder="New owner" />
          <Btn tone="gold" className="shrink-0" onClick={() => act(E.transferNft(n.id, val)) && done()}>
            OK
          </Btn>
        </div>
      )}
      {mode === 'sell' && (
        <>
          <NumInput value={val} onChange={setVal} placeholder="Sale price (C)" />
          <Exec cmd={val.trim() ? E.sellNft(n.id, num(val)) : null} label="Sell NFT" onDone={done} />
        </>
      )}
    </div>
  )
}

function BetRow({ b }: { b: Bet }) {
  const [outcome, setOutcome] = useState<'won' | 'lost' | null>(null)
  const [payout, setPayout] = useState(b.multiplier ? String(E.r2(b.wager * b.multiplier)) : '')
  const info = (
    <>
      <div className="flex gap-2">
        <div className="flex-1 font-semibold">{b.description}</div>
        {badge(b.status, { PENDING: 'bg-amber-500/20 text-amber-300', WON: 'bg-emerald-500/20 text-emerald-300', LOST: 'bg-red-500/20 text-red-300' }[b.status])}
      </div>
      <div className="text-xs text-zinc-400">
        Wager {fmt(b.wager)} C{b.multiplier && ` · ×${fmt(b.multiplier)}`}
        {b.qualities && ` · + ${b.qualities}`}
        {b.payout !== undefined && ` · paid ${fmt(b.payout)} C`}
      </div>
      {(b.success || b.failure || b.reward) && (
        <div className="text-xs text-zinc-500">
          {b.success && `Win: ${b.success}. `}
          {b.failure && `Lose: ${b.failure}. `}
          {b.reward && `Reward: ${b.reward}`}
        </div>
      )}
    </>
  )
  return (
    <div className="space-y-2 rounded-lg bg-black/30 p-2">
      {info}
      {b.status === 'PENDING' && (
        <>
          <div className="grid grid-cols-2 gap-1">
            <Btn tone={outcome === 'won' ? 'green' : 'default'} className="min-h-9" onClick={() => setOutcome('won')}>
              Won
            </Btn>
            <Btn tone={outcome === 'lost' ? 'red' : 'default'} className="min-h-9" onClick={() => setOutcome('lost')}>
              Lost
            </Btn>
          </div>
          {outcome === 'won' && (
            <>
              <Field label="Total Capital payout (wager included)">
                <NumInput value={payout} onChange={setPayout} placeholder="0 for a non-monetary reward" />
              </Field>
              <Exec cmd={E.resolveBet(b.id, true, payout.trim() === '' ? 0 : num(payout))} label="Confirm WIN" tone="green" />
            </>
          )}
          {outcome === 'lost' && <Exec cmd={E.resolveBet(b.id, false)} label="Confirm LOSS" tone="red" />}
        </>
      )}
    </div>
  )
}

function EffectRow({ e }: { e: Effect }) {
  const act = useStore((s) => s.act)
  return (
    <div className="space-y-2 rounded-lg bg-black/30 p-2">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{e.target}</div>
          <div className="text-xs text-zinc-400">
            <span className="text-emerald-400">{E.pumpLabel(e.kind, e.detail, e.amount)}</span> → <span className="text-red-400">{E.dumpLabel(e.kind, e.detail, e.amount)}</span>
          </div>
          <div className="text-xs text-zinc-500">
            From round {e.startRound} · {fmt(e.cost)} C
          </div>
        </div>
        {badge(e.phase, { PUMP: 'bg-emerald-500/20 text-emerald-300', DUMP: 'bg-red-500/20 text-red-300', DONE: 'bg-zinc-700 text-zinc-400' }[e.phase])}
      </div>
      {e.phase !== 'DONE' && (
        <div className="grid grid-cols-2 gap-1">
          <Btn tone={e.phase === 'PUMP' ? 'red' : 'default'} className="min-h-9 text-xs" onClick={() => act(E.advanceEffect(e.id))}>
            {e.phase === 'PUMP' ? 'Next round: Dump' : 'Complete'}
          </Btn>
          <Btn className="min-h-9 text-xs" onClick={() => act(E.advanceEffect(e.id, true))}>
            End now
          </Btn>
        </div>
      )}
    </div>
  )
}

function Collateral() {
  const save = useSave()
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [desc, setDesc] = useState('')
  const [perm, setPerm] = useState<'perm' | 'temp'>('perm')
  const { debt, losses } = save.state
  return (
    <>
      <p className="text-sm">
        Outstanding Debt: <b className={tone(-debt)}>{fmt(debt)} C</b>
        <span className="text-zinc-500"> · excess value is never paid out as Capital</span>
      </p>
      <div className="flex flex-wrap gap-1">
        {save.config.collateral.map((c) => (
          <button
            type="button"
            key={c.label}
            onClick={() => {
              setName(c.label)
              setValue(c.value === null ? '' : String(c.value))
            }}
            className="rounded-md bg-zinc-950 px-2 py-1.5 text-left text-xs ring-1 ring-zinc-700"
          >
            {c.label} <b className="text-amber-400">{c.value === null ? 'GM' : `${fmt(c.value)} C`}</b>
          </button>
        ))}
      </div>
      <Field label="Sacrificed quality">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Memory of her mother's face" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Assigned value (C)">
          <NumInput value={value} onChange={setValue} placeholder="GM decides" />
        </Field>
        <Field label="Loss">
          <Seg value={perm} onChange={setPerm} options={[{ value: 'perm', label: 'Permanent' }, { value: 'temp', label: 'Temp.' }]} />
        </Field>
      </div>
      <Field label="Description / consequences">
        <Input value={desc} onChange={(e) => setDesc(e.target.value)} />
      </Field>
      <Exec
        cmd={name.trim() ? E.sacrifice({ name, value: value.trim() === '' ? 0 : num(value), description: desc.trim(), permanent: perm === 'perm' }) : null}
        label="Sacrifice"
        tone="red"
        onDone={() => [setName, setValue, setDesc].forEach((f) => f(''))}
      />
      {losses.length > 0 && <h3 className="pt-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Loss history</h3>}
      {[...losses].reverse().map((l) => (
        <div key={l.id} className="rounded-lg bg-black/30 p-2 text-sm">
          <div className="flex gap-2">
            <b className="flex-1">{l.name}</b>
            {badge(l.permanent ? 'PERMANENT' : 'TEMPORARY', l.permanent ? 'bg-red-500/20 text-red-300' : 'bg-zinc-700 text-zinc-300')}
          </div>
          <div className="text-xs text-zinc-400">
            Valued {fmt(l.value)} C · repaid {fmt(l.applied)} C · {l.source} · tx #{l.txSeq} · {new Date(l.at).toLocaleDateString()}
          </div>
          {l.description && <div className="text-xs text-zinc-500">{l.description}</div>}
        </div>
      ))}
    </>
  )
}

/** Always-open heading for one Tracker list. */
function Group({ title, count, alert, children }: { title: string; count: string; alert?: boolean; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className={cn('font-display flex items-baseline gap-2 border-b pb-1.5 text-[12px] tracking-[0.15em] uppercase', alert ? 'border-red-500/60 text-red-400' : 'border-zinc-700 text-amber-400')}>
        <span className="flex-1">
          <span className={alert ? 'text-red-400' : 'text-pink-400'}>✦</span> {title}
        </span>
        <span className="font-mono text-[12px] tracking-normal text-zinc-400 normal-case">{count}</span>
      </h2>
      {children}
    </section>
  )
}

const empty = (text: string) => <p className="text-sm text-zinc-500">{text}</p>

function Tracker() {
  const state = useSave().state
  const pending = state.bets.filter((b) => b.status === 'PENDING')
  const resolved = state.bets.filter((b) => b.status !== 'PENDING').reverse()
  const active = state.effects.filter((e) => e.phase !== 'DONE')
  const done = state.effects.length - active.length
  const held = state.nfts.filter((n) => n.status === 'AVAILABLE').length
  const collateral = (
    <Group title="Collateral & losses" count={state.bankrupt ? `${fmt(state.debt)} C due` : `${state.losses.length} recorded`} alert={state.bankrupt}>
      <Collateral />
    </Group>
  )
  return (
    <div className="space-y-6">
      {state.bankrupt && collateral}
      <Group title="Pump & Dump" count={`${active.length} active${done ? ` · ${done} done` : ''}`}>
        {active.length ? active.map((e) => <EffectRow key={e.id} e={e} />) : empty('No active effects.')}
      </Group>
      <Group title="All In bets" count={`${pending.length} pending`}>
        {state.bets.length ? [...pending, ...resolved].map((b) => <BetRow key={b.id} b={b} />) : empty('No bets yet.')}
      </Group>
      <Group title="NFT inventory" count={`${held} held · ${state.nfts.length} minted`}>
        {state.nfts.length ? [...state.nfts].reverse().map((n) => <NftRow key={n.id} n={n} />) : empty('No NFTs minted yet.')}
      </Group>
      {!state.bankrupt && collateral}
    </div>
  )
}

export function Features() {
  const state = useSave().state
  // things that still need the GM's attention
  const open = state.bets.filter((b) => b.status === 'PENDING').length + state.effects.filter((e) => e.phase !== 'DONE').length + (state.bankrupt ? 1 : 0)
  const [view, setView] = useState<'use' | 'track'>(state.bankrupt ? 'track' : 'use')
  return (
    <>
      <Seg
        value={view}
        onChange={setView}
        options={[
          { value: 'use', label: 'Use a Feature', active: 'bg-amber-400 text-black' },
          { value: 'track', label: open ? `Tracker · ${open}` : 'Tracker', active: state.bankrupt ? 'bg-red-500 text-white' : 'bg-amber-400 text-black' },
        ]}
      />
      {view === 'use' ? (
        <>
          <Manipulation />
          <BuyTheDip />
          <Dividend />
          <MarginCall />
          <PumpDump />
          <Mint />
          <AllIn />
        </>
      ) : (
        <Tracker />
      )}
    </>
  )
}
