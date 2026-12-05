// Streaming services for "Watch in". Brand colors with the name set in type
// (no logo files), so the tiles read instantly without copying anyone's artwork.

export const SERVICES = {
  netflix: { label: 'Netflix', bg: '#000000', fg: '#e50914', word: 'NETFLIX', style: { fontWeight: 800, letterSpacing: '-0.02em', transform: 'scaleY(1.15)' } },
  prime: { label: 'Prime Video', bg: '#0f171e', fg: '#00a8e1', word: 'prime video', style: { fontWeight: 700, letterSpacing: '-0.02em' } },
  disney: { label: 'Disney+', bg: 'linear-gradient(135deg,#0a1650,#1440c8)', fg: '#ffffff', word: 'Disney+', style: { fontFamily: 'var(--font-accent)', fontStyle: 'italic', fontWeight: 500 } },
  max: { label: 'Max', bg: '#002be7', fg: '#ffffff', word: 'max', style: { fontWeight: 800, letterSpacing: '-0.04em' } },
  hulu: { label: 'Hulu', bg: '#0b0c0f', fg: '#1ce783', word: 'hulu', style: { fontWeight: 800, letterSpacing: '-0.03em' } },
  appletv: { label: 'Apple TV+', bg: '#111111', fg: '#f5f5f7', word: 'tv+', style: { fontWeight: 600, letterSpacing: '-0.02em' } },
};

/** Big selectable tile used in the wizard. */
export function ServiceTile({ id, selected, onClick }) {
  const s = SERVICES[id];
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`relative grid h-24 place-items-center overflow-hidden rounded-2xl transition-[transform,box-shadow,opacity] duration-150 ease-out active:scale-[0.97] sm:h-28 ${
        selected ? 'ring-2 ring-pickle-500 ring-offset-2 ring-offset-canvas' : 'opacity-80 ring-1 ring-white/10 hover:opacity-100'
      }`}
      style={{ background: s.bg }}
    >
      <span aria-hidden="true" className="text-2xl sm:text-3xl" style={{ color: s.fg, fontFamily: 'var(--font-sans)', ...s.style }}>
        {s.word}
      </span>
      <span className="sr-only">{s.label}</span>
      {selected && (
        <span className="absolute top-2 right-2 grid h-6 w-6 place-items-center rounded-full bg-pickle-500 text-xs text-canvas" aria-hidden="true">
          ✓
        </span>
      )}
    </button>
  );
}

/** Small "On Netflix" badge for cards. */
export function ServiceBadge({ id, className = '' }) {
  const s = SERVICES[id];
  if (!s) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold shadow-lg shadow-black/30 ${className}`} style={{ background: s.bg, color: s.fg }}>
      <span className="font-normal opacity-80" style={{ color: '#fff' }}>
        On
      </span>
      {s.label}
    </span>
  );
}
