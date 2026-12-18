// Shared combat utilities: dice notation calculator/roller (or a hand-rolled total) and a Saving Throw checker.
import { useState } from 'react'
import { diceRange, parseDice, type Roll, rollDice, saveResult } from './dice'
import { errorText } from './journal'
import { Btn, cn, Field, Input, int, IntInput } from './ui'

export function DiceTool({ presets }: { presets: { label: string; expr: string }[] }) {
  const [expr, setExpr] = useState(presets[0]?.expr ?? '1d20')
  const [roll, setRoll] = useState<Roll | null>(null)
  const [manual, setManual] = useState('')
  const { dice, error } = (() => {
    try {
      return { dice: parseDice(expr), error: '' }
    } catch (e) {
      return { dice: null, error: errorText(e) }
    }
  })()
  const range = dice && diceRange(dice)
  const hand = int(manual)
  const pick = (e: string) => {
    setExpr(e)
    setRoll(null)
  }

  return (
    <>
      <Field label="Dice expression">
        <Input value={expr} onChange={(e) => pick(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="4d10 + 20" />
      </Field>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button type="button" key={p.label + p.expr} onClick={() => pick(p.expr)} className={cn('min-h-9 rounded px-2 text-[13px] font-bold ring-1', p.expr === expr ? 'bg-acc text-black ring-transparent' : 'bg-black text-zinc-300 ring-zinc-700')}>
            {p.label} <span className="font-mono font-normal">{p.expr}</span>
          </button>
        ))}
      </div>
      {error && <p className="text-loss text-sm">{error}</p>}
      {dice && range && (
        <>
          <div className="grid grid-cols-3 gap-2 text-center font-mono text-sm">
            {(['min', 'avg', 'max'] as const).map((k) => (
              <div key={k} className="rounded bg-black py-1.5">
                <div className="label">{k}</div>
                {range[k]}
              </div>
            ))}
          </div>
          <Btn tone="acc" className="w-full" onClick={() => setRoll(rollDice(dice))}>
            Roll {expr.trim()}
          </Btn>
          {roll && (
            <div className="rounded bg-black p-3 text-center" aria-live="polite">
              <div className="font-mono font-bold text-acc text-4xl">{roll.total}</div>
              <div className="mt-1 font-mono text-xs break-words text-zinc-400">
                {roll.groups.map((g) => `${g.sign < 0 ? '−' : ''}${g.count}d${g.sides}: ${g.values.join(' ')}`).join(' · ')}
                {dice.flat !== 0 && ` · ${dice.flat > 0 ? '+' : '−'}${Math.abs(dice.flat)}`}
              </div>
            </div>
          )}
          <Field label="Rolled by hand? Enter the dice total">
            <div className="flex items-center gap-2">
              <Input inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="dice only" />
              <span className="shrink-0 font-mono text-sm text-zinc-400">
                {dice.flat >= 0 ? '+' : '−'} {Math.abs(dice.flat)} =
              </span>
              <span className="font-mono font-bold text-acc w-16 shrink-0 text-right text-xl">{Number.isFinite(hand) ? hand + dice.flat : '—'}</span>
            </div>
          </Field>
        </>
      )}
    </>
  )
}

/** Saving Throw result: meets-or-beats, with how much it missed or passed by. */
export function SaveCheck({ dc: fixedDc, children }: { dc?: number; children?: (failedBy: number) => React.ReactNode }) {
  const [dc, setDc] = useState(fixedDc ?? 15)
  const [total, setTotal] = useState('')
  const t = int(total)
  const r = Number.isFinite(t) ? saveResult(fixedDc ?? dc, t) : null
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {fixedDc === undefined ? (
          <Field label="DC">
            <IntInput value={dc} onChange={setDc} min={0} />
          </Field>
        ) : (
          <div>
            <div className="label">DC</div>
            <div className="font-mono font-bold flex h-11 items-center text-xl">{fixedDc}</div>
          </div>
        )}
        <Field label="Save roll total">
          <Input inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="d20 + mod" />
        </Field>
      </div>
      {r && (
        <div className={cn('rounded p-2 text-center font-bold', r.success ? 'bg-zinc-800' : 'bg-acc/20 text-acc2')} aria-live="polite">
          {r.success ? `Success (by ${r.margin})` : `Failure by ${-r.margin}`}
          {!r.success && children?.(-r.margin)}
        </div>
      )}
    </div>
  )
}
