/** The mark is the product's picture: a man's square and a woman's circle inside one even band. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect x="8" y="1" width="16" height="30" fill="#cfe5d6" />
      <line x1="0" y1="16" x2="32" y2="16" stroke="#16211e" strokeWidth="2" />
      <circle cx="13.5" cy="9" r="4.5" fill="#8a4700" />
      <rect x="15.5" y="20.5" width="7.5" height="7.5" fill="#fff" stroke="#0b5e8a" strokeWidth="2.4" />
    </svg>
  );
}
