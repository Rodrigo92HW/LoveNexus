import { Panel } from '@shared/ui'
import { Cpu } from 'lucide-react'
import { useState } from 'react'
import * as E from '../engine'
import { FEATURES, FORMULATIONS, roman } from '../features'
import { FeatureCard, FilterBar, NO_FILTER, Numbers } from '../FeatureCard'
import type { Save } from '../schema'
import { useStore } from '../store'
import { ElasticCalculator } from './WebLabScreen'

export function SuitScreen() {
  const save = useStore((s) => s.save)
  const [filter, setFilter] = useState(NO_FILTER)
  return (
    <>
      <Panel title="Stark Suit · Mark I" icon={Cpu}>
        <p className="text-[15px] leading-snug text-zinc-300">El traje incorpora herramientas de información, drones, comunicaciones y formulaciones de telaraña. Sus módulos utilizan Power Stones. Perder el traje no elimina tus poderes biológicos.</p>
        <FilterBar value={filter} onChange={setFilter} />
      </Panel>
      {FEATURES.filter((f) => f.group === 'suit').map((f) => (
        <FeatureCard key={f.id} f={f} save={save} filter={filter}>
          {f.id === 'versatile' && <Formulations save={save} />}
        </FeatureCard>
      ))}
    </>
  )
}

/** The unlocked formulations with their live numbers. */
function Formulations({ save }: { save: Save }) {
  const { state: s, profile: p, rules: r } = save
  const e = E.env(s, p, r)
  const vt = s.alloc.power.versatile
  const ready = FORMULATIONS.filter((f) => f.tier <= vt)
  if (!ready.length) return <p className="text-[14px] text-zinc-500">No formulation yet: the first unlocks at Tier I.</p>
  return (
    <div className="space-y-2">
      {(['combat', 'utility'] as const).map((k) => {
        const group = ready.filter((f) => f.kind === k)
        if (!group.length) return null
        return (
          <div key={k} className="space-y-1.5">
            <div className="label">{k === 'combat' ? 'Control y Combate' : 'Movilidad, Sigilo y Utilidad'}</div>
            {group.map((f) => (
              <div key={f.id} className="space-y-1.5 rounded-sm bg-black p-2 ring-1 ring-zinc-800">
                <div className="flex items-center gap-2">
                  <span className="flex-1 font-bold uppercase">{f.name}</span>
                  <span className="font-mono text-[13px] text-zinc-500">{roman(f.tier)}</span>
                  {f.gm && <span className="text-warn text-[12px] font-bold uppercase">GM</span>}
                </div>
                {f.calc && <Numbers rows={f.calc(e)} />}
                {f.id === 'elastic' && <ElasticCalculator versatileTier={vt} />}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
