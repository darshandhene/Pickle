import './cinema.css';
import Icon from '../../components/Icon.jsx';
import { Chip } from '../../components/ui.jsx';
import AreaPicker from '../../components/AreaPicker.jsx';
import { SERVICES, ServiceTile } from '../../components/Services.jsx';
import { assetUrl } from '../../lib/api.js';

const KM_PER_MI = 1.609344;

const LANGUAGES = [
  ['', 'Any language'], ['en', 'English'], ['hi', 'Hindi'], ['es', 'Spanish'],
  ['fr', 'French'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'],
];

function OriginalLanguage({ value, onChange }) {
  return (
    <label className="block space-y-1 text-sm font-semibold">
      <span className="block">Original language</span>
      <select value={value || ''} onChange={(event) => onChange(event.target.value)} className="rounded-xl bg-surface-2 px-3 py-2">
        {LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select>
    </label>
  );
}

const YEARS = [
  { value: 'any', label: 'Any year' },
  { value: '2020s', label: '2020s' },
  { value: '2010s', label: '2010s' },
  { value: '2000s', label: '2000s' },
  { value: 'classic', label: 'Before 2000' },
];

/** The two big "Stay in / Go out" tiles. */
function ModeTiles({ mode, onChange }) {
  return (
    <fieldset>
      <legend className="sr-only">Watch at home or at a theatre?</legend>
      <div className="cinema-modes">
        {[
          ['in', 'Streaming', 'Stay in'],
          ['out', 'In theatres', 'Go out'],
        ].map(([id, caption, title]) => (
          <button key={id} type="button" className={`cinema-scene cinema-scene--${id}`}
            aria-pressed={mode === id} onClick={() => onChange(id)}>
            {mode === id && <span className="cinema-check" aria-hidden="true"><Icon name="check" /></span>}
            <span className="cinema-caption">{caption}</span>
            <span className="cinema-title">{title}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Where for "Go out": an area, Near me or Meet in the middle, plus how far to look for theatres. */
function WhereField({ f, set, onError }) {
  const radiusMi = Math.round(f.radiusKm / KM_PER_MI) || 1;
  return (
    <div className="space-y-5">
      <AreaPicker f={f} set={set} onError={onError} />
      <div className="space-y-2">
        <label htmlFor="radius" className="flex items-baseline justify-between text-sm font-semibold text-ink/80">
          <span>How far will you go?</span>
          <span className="font-normal text-label-2">
            Within {radiusMi} mile{radiusMi === 1 ? '' : 's'}
          </span>
        </label>
        <input
          id="radius"
          type="range"
          min={2}
          max={30}
          value={radiusMi}
          onChange={(e) => set({ radiusKm: Number(e.target.value) * KM_PER_MI })}
          className="w-full accent-pickle-600"
        />
      </div>
    </div>
  );
}

/** Step 2 for movies: in or out, then services (in) or place (out). */
export function MovieBasics({ f, set, onError }) {
  const toggle = (id) => set({ services: f.services.includes(id) ? f.services.filter((s) => s !== id) : [...f.services, id] });
  return (
    <div className="cinema-basics">
      <ModeTiles mode={f.mode} onChange={(mode) => set({ mode })} />
      {f.mode === 'in' ? (
        <fieldset className="cinema-providers">
          <legend>
            <span>Where can you stream?</span>
            <small aria-live="polite">{f.services.length ? `${f.services.length} selected` : 'Leave blank to include all services'}</small>
          </legend>
          <div className="cinema-grid">
            {Object.keys(SERVICES).map((id) => (
              <ServiceTile key={id} id={id} selected={f.services.includes(id)} onClick={() => toggle(id)} />
            ))}
          </div>
        </fieldset>
      ) : (
        <WhereField f={f} set={set} onError={onError} />
      )}
    </div>
  );
}

export function MovieGenreFilters({ f, set }) {
  return (
    <>
        <OriginalLanguage value={f.language} onChange={(language) => set({ language })} />
        <p className="rounded-2xl bg-white/4 px-4 py-3 text-sm text-label-2 ring-1 ring-line">
          Genre is decided together: everyone in the room, you included, votes on it in the lobby.
        </p>
    </>
  );
}

/** Step 3 for movies: genre and year (in), or a look at what's showing nearby (out). */
export function MovieFinal({ f, set, preview }) {
  if (f.mode === 'in') {
    return (
      <div className="space-y-7">
        <MovieGenreFilters f={f} set={set} />
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-ink/80">Released</legend>
          <div className="flex flex-wrap gap-2">
            {YEARS.map((y) => (
              <Chip key={y.value} selected={f.era === y.value} onClick={() => set({ era: y.value })}>
                {y.label}
              </Chip>
            ))}
          </div>
        </fieldset>
      </div>
    );
  }

  const month = new Date().toLocaleString('en-US', { month: 'long' });
  const theatres = preview.theatres || [];
  return (
    <div className="space-y-7">
      <MovieGenreFilters f={f} set={set} />
      <section className="space-y-3">
        <h2 className="eyebrow text-label-3">New in theatres · {month}</h2>
        <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
          {(preview.sample.length ? preview.sample : [{}, {}, {}]).map((o, i) => (
            <figure key={o.id || i} className="w-28 shrink-0 snap-start sm:w-32">
              <span className="grid aspect-[2/3] place-items-center overflow-hidden rounded-xl bg-surface-2 text-3xl ring-1 ring-line">
                {o.image ? <img src={assetUrl(o.image)} alt="" className="h-full w-full object-cover" /> : (o.emoji || '')}
              </span>
              {o.title && <figcaption className="mt-2 line-clamp-2 text-xs text-label-2">{o.title}</figcaption>}
            </figure>
          ))}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="eyebrow text-label-3">Theatres near {preview.theatresNear || 'you'}</h2>
        {preview.loading && !theatres.length ? (
          <p className="text-sm text-label-3">Looking for theatres…</p>
        ) : theatres.length ? (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-white/4 ring-1 ring-line">
            {theatres.map((t) => (
              <li key={t.name} className="flex items-center gap-4 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t.name}</span>
                  <span className="block truncate text-sm text-label-3">{t.address || 'Address on the map'}</span>
                </span>
                <span className="shrink-0 text-sm text-label-2">{(t.distanceKm / KM_PER_MI).toFixed(1)} mi</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-label-3">No theatres found that close. Try a bigger distance or another city.</p>
        )}
        <p className="text-xs text-label-3">Showtimes open on each film’s card once you match.</p>
      </section>
    </div>
  );
}
