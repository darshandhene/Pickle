import Icon from './Icon.jsx';

const KM_PER_MI = 1.609344;

/** Cinemas near the group, for "Go out" movie rooms. Each row opens directions. */
export default function Theatres({ room, className = '' }) {
  const list = room.theatres || [];
  if (room.category !== 'movies' || !list.length) return null;
  return (
    <section className={`space-y-3 text-left ${className}`}>
      <h2 className="eyebrow text-label-3">Theatres near {room.theatresNear || 'you'}</h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white/4 ring-1 ring-line">
        {list.slice(0, 5).map((t) => (
          <li key={t.name}>
            <a
              href={t.mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-14 items-center gap-4 px-4 py-3 transition-colors duration-150 hover:bg-white/6"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{t.name}</span>
                <span className="block truncate text-sm text-label-3">{t.address || 'Open in Maps'}</span>
              </span>
              <span className="shrink-0 text-sm text-label-2">{(t.distanceKm / KM_PER_MI).toFixed(1)} mi</span>
              <Icon name="directions" />
              <span className="sr-only">(directions, opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
