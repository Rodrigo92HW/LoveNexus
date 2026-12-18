import { Atom, BicepsFlexed, Contrast, FlaskConical, Heart, type LucideIcon, Rabbit, Shield, Zap } from 'lucide-react'
import { useRef } from 'react'
import { signed } from '@shared/journal'
import { Bunny } from './Bunny'
import { CONTROL_TEXT, tierOf } from './engine'
import { ROMAN } from './features'
import { type ControlState, type Dial, LABEL, type Rules, type Stat } from './schema'

export const STAT_ICON: Record<Stat, LucideIcon> = { hp: Heart, atk: BicepsFlexed, def: Shield, spatk: Atom, spdef: Rabbit, spd: Zap }

const R = 128 // node ring radius
const NODE = 44
const INK = '#0b090c'

interface Props {
  dial: Dial
  rules: Rules
  pointer: Stat // where the bezel needle points
  blocked: Stat[] // turning toward these is refused (a statistic at the limit is them or their neighbour)
  control: ControlState
  monsterPct: number
  onSelect: (s: Stat) => void
}

export function DialWheel({ dial, rules, pointer, blocked, control, monsterPct, onSelect }: Props) {
  const order = rules.order
  const angle = (s: Stat) => order.indexOf(s) * 60 // clockwise from the top
  const pos = (s: Stat, r = R): [number, number] => {
    const a = ((angle(s) - 90) * Math.PI) / 180
    return [r * Math.cos(a), r * Math.sin(a)]
  }
  // the needle turns the short way round
  const last = useRef(angle(pointer))
  let needle = angle(pointer)
  while (needle - last.current > 180) needle -= 360
  while (needle - last.current < -180) needle += 360
  last.current = needle

  return (
    <svg viewBox="-200 -200 400 400" className="mx-auto block w-full max-w-[400px] select-none" role="group" aria-label="The Dial: tap a statistic">
      {/* bezel */}
      <circle r="196" fill={INK} stroke="#2f2835" strokeWidth="2" />
      <circle r="178" fill="none" stroke="#1f1a23" />
      {Array.from({ length: 72 }, (_, i) => {
        const major = i % 12 === 0
        const a = ((i * 5 - 90) * Math.PI) / 180
        const r0 = major ? 180 : 184
        return <line key={i} x1={r0 * Math.cos(a)} y1={r0 * Math.sin(a)} x2={192 * Math.cos(a)} y2={192 * Math.sin(a)} stroke={major ? 'var(--acc)' : '#4b4252'} strokeWidth={major ? 3 : 1} />
      })}
      <g style={{ transform: `rotate(${needle}deg)`, transition: 'transform .45s cubic-bezier(.3,1.4,.5,1)' }}>
        <path d="M0 -175 L-10 -197 L10 -197 Z" fill="var(--acc)" stroke={INK} strokeWidth="2" />
      </g>

      {/* hexagon, and the line between the upper and lower halves that monster control compares */}
      <polygon points={order.map((s) => pos(s).join(',')).join(' ')} fill="none" stroke="#2f2835" strokeWidth="1.5" />
      <line x1="-176" x2="176" stroke="var(--acc)" strokeWidth="1.5" strokeDasharray="3 6" opacity=".55" />

      {/* hub: how much of the body the monster holds */}
      <circle r="60" fill="#000" stroke="var(--acc)" strokeWidth="2.5" />
      <circle r="51" fill="none" stroke="#2f2835" strokeDasharray="2 4" />
      <HubIcon control={control} />
      <text y="9" textAnchor="middle" className="font-mono" fontSize="24" fontWeight="700" fill={monsterPct > 0 ? 'var(--acc2)' : '#f2ecf3'}>
        {Math.floor(monsterPct)}%
      </text>
      <text y="30" textAnchor="middle" fontSize="11" fontWeight="700" letterSpacing="1.5" fill="var(--acc2)">
        {CONTROL_TEXT[control].short}
      </text>

      {order.map((s) => {
        const v = dial[s]
        const [x, y] = pos(s)
        const Icon = STAT_ICON[s]
        const off = blocked.includes(s)
        const tone = v > 0 ? 'var(--acc)' : v < 0 ? 'var(--color-neg)' : '#71677a'
        return (
          <g
            key={s}
            transform={`translate(${x} ${y})`}
            role="button"
            tabIndex={0}
            aria-disabled={off}
            aria-label={`${LABEL[s]} ${signed(v)}${off ? ', blocked by the limit' : ''}`}
            onClick={() => onSelect(s)} // a blocked tap still goes through, so the toast explains why
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(s))}
            opacity={off ? 0.4 : 1}
            className="cursor-pointer outline-none focus-visible:[&>circle]:stroke-white"
          >
            <circle r={NODE} fill={v > 0 ? 'color-mix(in srgb, var(--acc) 22%, #0b090c)' : '#151217'} stroke={tone} strokeWidth={v >= rules.maxDial ? 4 : 2} strokeDasharray={v < 0 ? '6 3' : undefined} />
            <Icon x={-9} y={-36} size={18} color={v > 0 ? 'var(--acc2)' : '#9d93a3'} aria-hidden />
            <text y="-5" textAnchor="middle" fontSize="13" fontWeight="700" letterSpacing="1" fill="#cbc2cf">
              {LABEL[s]}
            </text>
            <text key={v} y="20" textAnchor="middle" className="animate-pop font-mono [transform-box:fill-box] [transform-origin:center]" fontSize="23" fontWeight="700" fill={v > 0 ? 'var(--acc2)' : v < 0 ? 'var(--color-neg)' : '#f2ecf3'}>
              {signed(v)}
            </text>
            <text y="36" textAnchor="middle" fontSize="10.5" fontWeight="700" letterSpacing="1" fill="#9d93a3">
              {v >= rules.maxDial ? 'MAX' : s === 'spatk' ? `GRADE ${Math.max(0, v)}` : `TIER ${ROMAN[tierOf(v, rules)]}`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function HubIcon({ control }: { control: ControlState }) {
  if (control === 'monster')
    return (
      <g transform="translate(-14 -46)" color="var(--acc)">
        <Bunny size={28} />
      </g>
    )
  const Icon = control === 'jessica' ? FlaskConical : control === 'intervening' ? Rabbit : Contrast
  return <Icon x={-12} y={-44} size={24} color="var(--acc)" aria-hidden />
}
