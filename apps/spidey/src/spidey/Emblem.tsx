// Original line art: a geometric spider emblem and a corner web, drawn in currentColor.

const LEGS = [
  [29, 21, 20, 12, 17, 2],
  [28, 24, 14, 18, 6, 10],
  [28, 28, 14, 32, 6, 42],
  [29, 32, 20, 44, 17, 60],
]

export function Emblem({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="miter" strokeLinecap="round">
        {LEGS.flatMap(([a, b, c, d, e, f], i) => [
          <polyline key={`l${i}`} points={`${a},${b} ${c},${d} ${e},${f}`} />,
          <polyline key={`r${i}`} points={`${64 - a!},${b} ${64 - c!},${d} ${64 - e!},${f}`} />,
        ])}
      </g>
      <g fill="currentColor">
        <circle cx="32" cy="15.5" r="3.2" />
        <path d="M32 19l4.6 3.4L35 30h-6l-1.6-7.6z" />
        <path d="M32 29.5c4.4 0 6.6 4.2 6.6 9.2 0 6-3.6 13.3-6.6 17.3-3-4-6.6-11.3-6.6-17.3 0-5 2.2-9.2 6.6-9.2z" />
      </g>
    </svg>
  )
}

/** A web anchored in a corner: straight spokes and slightly sagging rings. */
export function WebPattern({ size = 320, className }: { size?: number; className?: string }) {
  const spokes = 9
  const rings = [34, 70, 112, 160, 214, 272]
  const at = (r: number, i: number) => {
    const a = (i / (spokes - 1)) * (Math.PI / 2)
    return [r * Math.cos(a), r * Math.sin(a)] as const
  }
  return (
    <svg viewBox="0 0 300 300" width={size} height={size} className={className} aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        {Array.from({ length: spokes }, (_, i) => {
          const [x, y] = at(300, i)
          return <line key={i} x1="0" y1="0" x2={x} y2={y} />
        })}
        {rings.map((r) => (
          <path
            key={r}
            d={Array.from({ length: spokes }, (_, i) => {
              const [x, y] = at(r, i)
              if (i === 0) return `M${x} ${y}`
              const [mx, my] = at(r * 0.9, i - 0.5) // sag toward the centre between spokes
              return `Q${mx} ${my} ${x} ${y}`
            }).join(' ')}
          />
        ))}
      </g>
    </svg>
  )
}
