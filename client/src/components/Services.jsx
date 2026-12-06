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
      className={`cinema-service cinema-service--${id}`}
    >
      <span aria-hidden="true" style={s.style}>
        {id === 'appletv' ? 'Apple TV+' : s.word}
        {id === 'prime' && (
          <svg className="cinema-smile" viewBox="0 0 64 12" fill="currentColor">
            <path d="M1 1Q28 14 58 2Q31 22 1 1M51 2Q60 -2 63 1Q64 6 58 11L60 3Z" />
          </svg>
        )}
      </span>
      <span className="sr-only">{s.label}</span>
      {selected && (
        <span className="cinema-check" aria-hidden="true">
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
