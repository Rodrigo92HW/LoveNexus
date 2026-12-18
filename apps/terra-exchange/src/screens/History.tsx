import { useState } from 'react'
import { FEATURE_INFO } from '../engine/defaults'
import { FEATURES, type Tx } from '../engine/schema'
import { useStore } from '../store'
import { Btn, Card, cn, TxDelta } from '../ui'

const TYPES: [string, string][] = [
  ['market', 'Market changes'],
  ['open', 'Positions opened'],
  ['close', 'Positions closed'],
  ['liquidation', 'Automatic liquidations'],
  ['feature', 'Feature expenses'],
  ['debt+', 'Debt acquired'],
  ['debt-', 'Debt repaid'],
  ['collateral', 'Collateral'],
  ['bankruptcy', 'Bankruptcy'],
  ['bet', 'Bets'],
  ['nft', 'NFTs'],
  ['effect', 'Effects'],
  ['scene', 'Scene endings'],
  ['session', 'Sessions'],
  ['asset', 'Asset edits'],
]

const selCls = 'h-11 w-full min-w-0 rounded-lg bg-zinc-950 px-2 text-sm ring-1 ring-zinc-800'

export function History() {
  const save = useStore((s) => s.save)
  const undo = useStore((s) => s.undo)
  const [type, setType] = useState('')
  const [asset, setAsset] = useState('')
  const [feature, setFeature] = useState('')
  const [scene, setScene] = useState('')
  const [session, setSession] = useState('')
  const [limit, setLimit] = useState(50)
  const undoable = new Set(save.undo.map((u) => u.seq))
  const scenes = [...new Set(save.history.map((t) => t.scene))]
  const sessions = [...new Set(save.history.map((t) => t.session))]
  const match = (t: Tx) =>
    (!type || (type === 'debt+' ? t.after.debt > t.before.debt : type === 'debt-' ? t.after.debt < t.before.debt : t.tags.includes(type))) &&
    (!asset || t.assetIds.includes(asset)) &&
    (!feature || t.feature === feature) &&
    (!scene || t.scene === Number(scene)) &&
    (!session || t.session === Number(session))
  const list = save.history.filter(match).reverse()
  const last = save.history.at(-1)

  return (
    <>
      <Btn tone="gold" className="w-full" disabled={!save.undo.length} onClick={undo}>
        {save.undo.length && last ? `Undo #${last.seq}: ${last.title}` : 'Nothing to undo'}
      </Btn>
      <div className="grid grid-cols-2 gap-2">
        <select value={type} onChange={(e) => setType(e.target.value)} className={selCls}>
          <option value="">All types</option>
          {TYPES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select value={asset} onChange={(e) => setAsset(e.target.value)} className={selCls}>
          <option value="">All assets</option>
          {save.state.assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.ticker}
            </option>
          ))}
        </select>
        <select value={feature} onChange={(e) => setFeature(e.target.value)} className={cn(selCls, 'col-span-2')}>
          <option value="">All Features</option>
          {FEATURES.map((f) => (
            <option key={f} value={f}>
              {FEATURE_INFO[f].name}
            </option>
          ))}
        </select>
        <select value={scene} onChange={(e) => setScene(e.target.value)} className={selCls}>
          <option value="">All scenes</option>
          {scenes.map((s) => (
            <option key={s} value={s}>
              Scene {s}
            </option>
          ))}
        </select>
        <select value={session} onChange={(e) => setSession(e.target.value)} className={selCls}>
          <option value="">All sessions</option>
          {sessions.map((s) => (
            <option key={s} value={s}>
              Session {s}
            </option>
          ))}
        </select>
      </div>
      {list.length === 0 && <p className="text-center text-sm text-zinc-500">No transactions.</p>}
      {list.slice(0, limit).map((t) => (
        <Card key={t.seq} className={cn('space-y-1 py-2', t.tags.includes('liquidation') || t.tags.includes('bankruptcy') ? 'border-l-4 border-red-500' : '')}>
          <div className="flex items-center gap-2 text-[11px] text-zinc-500">
            <span>#{t.seq}</span>
            <span>{new Date(t.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
            <span>
              Sc {t.scene} · Ss {t.session}
            </span>
            {undoable.has(t.seq) && <span className="ml-auto text-amber-500/80">undoable</span>}
          </div>
          <div className="font-semibold">{t.title}</div>
          <TxDelta tx={t} />
        </Card>
      ))}
      {list.length > limit && (
        <Btn className="w-full" onClick={() => setLimit(limit + 50)}>
          Show more ({list.length - limit})
        </Btn>
      )}
    </>
  )
}
