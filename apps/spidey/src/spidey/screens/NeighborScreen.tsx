import { Panel } from '@shared/ui'
import { Bug } from 'lucide-react'
import { useState } from 'react'
import { FEATURES } from '../features'
import { FeatureCard, FilterBar, NO_FILTER } from '../FeatureCard'
import { useStore } from '../store'

export function NeighborScreen() {
  const save = useStore((s) => s.save)
  const [filter, setFilter] = useState(NO_FILTER)
  return (
    <>
      <Panel title="Friendly Neighbor" icon={Bug}>
        <p className="text-[15px] leading-snug text-zinc-300">Biological powers. Losing the suit never affects them. Tier = Power Stones assigned.</p>
        <FilterBar value={filter} onChange={setFilter} />
      </Panel>
      {FEATURES.filter((f) => f.group === 'neighbor').map((f) => (
        <FeatureCard key={f.id} f={f} save={save} filter={filter} />
      ))}
    </>
  )
}
