import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import { NftArt, seedOf, traits } from './nftArt'

it('same seed, same art; every tier reachable; every seed renders', () => {
  expect(traits(1234)).toEqual(traits(1234))
  expect(renderToString(<NftArt seed={1234} />)).toBe(renderToString(<NftArt seed={1234} />))
  const tiers = new Set<number>()
  for (let s = 0; s < 2000; s++) {
    tiers.add(traits(s).tier)
    if (s < 300) expect(renderToString(<NftArt seed={s} label="#1" />)).toContain('<svg')
  }
  expect([...tiers].sort()).toEqual([0, 1, 2, 3, 4])
})

it('NFTs without a seed get a stable one from their id', () => {
  expect(seedOf({ id: 'abc' })).toBe(seedOf({ id: 'abc' }))
  expect(seedOf({ id: 'abc', seed: 7 })).toBe(7)
})
