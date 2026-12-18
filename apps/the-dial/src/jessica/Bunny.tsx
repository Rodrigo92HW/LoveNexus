/** The X-eyed rabbit from her sheet. */
export function Bunny({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden>
      <path fill="currentColor" d="M23 32C15 21 13 5 19.5 3S29 15 29.5 28zM41 32c8-11 10-27 3.5-29S35 15 34.5 28z" />
      <ellipse cx="32" cy="41" rx="18.5" ry="15.5" fill="currentColor" />
      <path stroke="#0b090c" strokeWidth="3.4" strokeLinecap="round" d="M20.5 34.5l6.5 6.5m0-6.5l-6.5 6.5M37 34.5l6.5 6.5m0-6.5L37 41" />
      <path fill="#0b090c" d="M27.5 48h9l-2 4.5-1.6-2-1.4 2.6-1.4-2.6-1.6 2z" />
    </svg>
  )
}
