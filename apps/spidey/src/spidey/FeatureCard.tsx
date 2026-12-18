import { cn, DiceChip, Seg } from '@shared/ui'
import { Check, Lock, TrendingUp, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import * as E from './engine'
import { ACTIONS, type FeatureDef, roman, type Row, type Upgrade } from './features'
import type { Save } from './schema'

export type Availability = 'all' | 'available' | 'unavailable'
export interface Filter {
  availability: Availability
  action: 'all' | (typeof ACTIONS)[number]
}
export const NO_FILTER: Filter = { availability: 'all', action: 'all' }

const actionOf = (u: Upgrade) => u.action ?? 'Passive'
function matches(u: Upgrade, status: E.UpgradeStatus, f: Filter) {
  const a = actionOf(u)
  const okAction = f.action === 'all' || a === f.action || (a === 'Free / Movement' && (f.action === 'Free' || f.action === 'Movement'))
  const okAvail = f.availability === 'all' || (f.availability === 'available') === (status === 'unlocked')
  return okAction && okAvail
}

export function FilterBar({ value, onChange }: { value: Filter; onChange: (f: Filter) => void }) {
  return (
    <div className="space-y-2">
      <Seg label="Show upgrades" value={value.availability} onChange={(availability) => onChange({ ...value, availability })} options={[{ value: 'all', label: 'All' }, { value: 'available', label: 'Available' }, { value: 'unavailable', label: 'Not now' }]} />
      <Seg label="Action" value={value.action} onChange={(action) => onChange({ ...value, action })} options={[{ value: 'all', label: 'All' }, ...ACTIONS.map((a) => ({ value: a, label: a === 'Reaction' ? 'React.' : a === 'Movement' ? 'Move' : a }))]} />
    </div>
  )
}

export const TierBadge = ({ tier, className }: { tier: number; className?: string }) => <span className={cn('rounded-sm bg-black px-1.5 py-0.5 font-mono text-[13px] font-bold text-zinc-50 ring-1 ring-zinc-700', className)}>{roman(tier)}</span>

/** Expandable Feature: Tier, Stones, next upgrade, live numbers and the full Tier progression. Hidden when the filter leaves nothing. */
export function FeatureCard({ f, save, filter = NO_FILTER, children, open }: { f: FeatureDef; save: Save; filter?: Filter; children?: ReactNode; open?: boolean }) {
  const { state: s, profile: p, rules: r } = save
  const tier = E.tierOf(f, s)
  const ok = E.usable(f, s)
  const ups = f.upgrades.map((u) => ({ u, status: E.upgradeStatus(f, u, tier, E.suitOn(s)) }))
  const shown = ups.filter(({ u, status }) => matches(u, status, filter))
  if (!shown.length) return null
  const out = E.rows(f, s, p, r)
  const next = E.nextUpgrade(f, tier)
  const scales = out.some((o) => o.scaling)
  return (
    <details open={open} className={cn('group chamfer bg-zinc-900 [--c:12px]', !ok && 'opacity-80')}>
      <summary className="flex min-h-14 cursor-pointer list-none items-start gap-2.5 px-3 py-2.5">
        <span className="text-acc mt-0.5 text-lg leading-none transition-transform group-open:rotate-90">›</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[19px] leading-tight font-bold tracking-wide uppercase italic">{f.name}</span>
            {f.investable && <TierBadge tier={tier} />}
          </span>
          <span className="mt-0.5 line-clamp-2 text-[14px] leading-snug text-zinc-300 group-open:line-clamp-none">{f.summary}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-zinc-500">
            {!ok ? (
              <span className="text-loss font-semibold">Suit offline: unusable</span>
            ) : !f.investable ? (
              'No Power Stones needed'
            ) : next ? (
              <>
                Tier {roman(next.upgrade.tier)} in <b className="text-zinc-200">{next.stones}</b> Stone{next.stones > 1 ? 's' : ''}: {next.upgrade.name}
              </>
            ) : (
              <>All upgrades unlocked{scales && ', numbers keep scaling'}</>
            )}
          </span>
        </span>
        {out[0] && <span className="mt-0.5 max-w-[40%] shrink-0 truncate text-right font-mono text-[15px] font-bold text-zinc-100">{out[0].value}</span>}
      </summary>
      <div className="space-y-3 border-t border-zinc-800 p-3">
        {!ok && (
          <p className="flex items-start gap-2 rounded-sm bg-red-950/70 p-2 text-[14px] text-red-200 ring-1 ring-red-900">
            <WifiOff size={16} className="mt-0.5 shrink-0" aria-hidden /> The Stark Suit is unavailable. This Feature cannot be used; its Power Stones stay invested.
          </p>
        )}
        {out.length > 0 && <Numbers rows={out} />}
        {children}
        <ol className="space-y-1.5">
          {shown.map(({ u, status }) => (
            <UpgradeRow key={u.tier + u.name} u={u} status={status} replacedBy={f.upgrades.find((v) => v.replaces === u.tier && v.tier <= tier)?.tier} />
          ))}
        </ol>
      </div>
    </details>
  )
}

export function Numbers({ rows }: { rows: Row[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5">
      {rows.map((o) => (
        <div key={o.label} className={cn('min-w-0', o.value.length > 18 && 'col-span-2')}>
          <dt className="label flex items-center gap-1">
            {o.label}
            {o.scaling && <TrendingUp size={12} className="text-acc2" aria-label="keeps scaling with the Tier" />}
          </dt>
          <dd className="font-mono text-[16px] leading-snug font-bold break-words text-zinc-50">{o.value}</dd>
          {o.note && <dd className="text-[13px] leading-tight text-zinc-500">{o.note}</dd>}
          {o.dice && <DiceChip expr={o.dice} />}
        </div>
      ))}
    </dl>
  )
}

function UpgradeRow({ u, status, replacedBy }: { u: Upgrade; status: E.UpgradeStatus; replacedBy?: number }) {
  const on = status === 'unlocked'
  return (
    <li className={cn('rounded-sm p-2 ring-1', on ? 'bg-black ring-zinc-700' : 'bg-zinc-950 ring-zinc-800')}>
      <div className="flex items-center gap-2">
        <TierBadge tier={u.tier} className={cn(!on && 'text-zinc-500')} />
        <span className={cn('min-w-0 flex-1 font-bold uppercase', on ? 'text-zinc-50' : 'text-zinc-500', status === 'replaced' && 'line-through')}>{u.name}</span>
        {status === 'unlocked' && <Check size={17} className="text-gain shrink-0" aria-label="Unlocked" />}
        {status === 'locked' && <Lock size={15} className="shrink-0 text-zinc-500" aria-label="Locked" />}
        {status === 'offline' && <WifiOff size={15} className="text-loss shrink-0" aria-label="Suit offline" />}
      </div>
      <p className={cn('mt-1 text-[15px] leading-snug whitespace-pre-line', on ? 'text-zinc-300' : 'text-zinc-500')}>{u.text}</p>
      <div className="mt-1 flex flex-wrap gap-1 empty:hidden">
        {u.action && u.action !== 'Passive' && <Tag className="text-acc2 ring-acc2/40">{u.action}</Tag>}
        {status === 'replaced' && <Tag className="text-warn ring-warn/40">Replaced by Tier {roman(replacedBy ?? 0)}</Tag>}
        {u.replaces !== undefined && <Tag>Replaces Tier {roman(u.replaces)}</Tag>}
        {u.gm && <Tag className="text-warn ring-warn/40">GM interpretation</Tag>}
        {status === 'offline' && <Tag className="text-loss ring-loss/40">Needs the suit</Tag>}
      </div>
    </li>
  )
}

const Tag = ({ children, className }: { children: ReactNode; className?: string }) => <span className={cn('rounded-sm px-1.5 py-px text-[12px] font-bold tracking-wide text-zinc-400 uppercase ring-1 ring-zinc-700', className)}>{children}</span>
