import { Chip } from '../../components/ui.jsx';
import AreaPicker from '../../components/AreaPicker.jsx';
import { SERVICES, ServiceTile } from '../../components/Services.jsx';
import { assetUrl } from '../../lib/api.js';
import { GENRES } from '../../lib/constants.js';

const KM_PER_MI = 1.609344;
const THEATRE_PHOTO = 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=900&q=75';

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
  const tile = (selected) =>
    `group relative flex h-44 flex-col justify-end overflow-hidden rounded-[1.5rem] p-5 text-left transition-[box-shadow,transform] duration-150 ease-out active:scale-[0.98] sm:h-52 ${
      selected ? 'ring-2 ring-pickle-500 ring-offset-2 ring-offset-canvas' : 'ring-1 ring-line hover:ring-white/40'
    }`;
  const check = (
    <span className="absolute top-3 right-3 z-[2] grid h-8 w-8 place-items-center rounded-full bg-pickle-500 text-canvas" aria-hidden="true">
      ✓
    </span>
  );
  return (
    <fieldset>
      <legend className="sr-only">Watch at home or at a theatre?</legend>
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {/* Stay in: a glowing screen in a dark room, drawn in CSS. */}
        <button type="button" aria-pressed={mode === 'in'} onClick={() => onChange('in')} className={tile(mode === 'in')}>
          <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_0%,#3a2a6e_0%,#16121f_55%,#0d0b10_100%)]" />
          <span
            aria-hidden="true"
            className="absolute top-[18%] left-1/2 h-[38%] w-[62%] -translate-x-1/2 rounded-md bg-[linear-gradient(135deg,#e50914_0%,#7b2ff7_45%,#00a8e1_100%)] opacity-90 shadow-[0_0_60px_18px_rgba(123,47,247,0.45)] transition-transform duration-300 ease-out group-hover:scale-[1.04]"
          />
          <span aria-hidden="true" className="absolute top-[57%] left-1/2 h-1.5 w-[18%] -translate-x-1/2 rounded-b bg-white/20" />
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/85 to-transparent" />
          {mode === 'in' && check}
          <span className="relative">
            <span className="eyebrow block text-white/65">Streaming</span>
            <span className="mt-1 block font-serif text-3xl leading-none sm:text-4xl">
              Stay <i className="text-pickle-700">in</i>
            </span>
          </span>
        </button>

        {/* Go out: the theatre. */}
        <button
          type="button"
          aria-pressed={mode === 'out'}
          onClick={() => onChange('out')}
          className={`photo-panel ${tile(mode === 'out')}`}
          style={{ '--bg': `url('${THEATRE_PHOTO}')` }}
        >
          {mode === 'out' && check}
          <span className="relative z-[2]">
            <span className="eyebrow block text-white/65">In theatres</span>
            <span className="mt-1 block font-serif text-3xl leading-none sm:text-4xl">
              Go <i className="text-pickle-700">out</i>
            </span>
          </span>
        </button>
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
    <div className="space-y-8">
      <ModeTiles mode={f.mode} onChange={(mode) => set({ mode })} />
      {f.mode === 'in' ? (
        <fieldset className="space-y-3">
          <legend className="flex w-full items-baseline justify-between gap-3 text-sm font-semibold text-ink/80">
            <span>Which services does the group have?</span>
            <span className="font-normal text-label-3">{f.services.length ? `${f.services.length} picked` : 'None picked = all'}</span>
          </legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-ink/80">Genre</legend>
          <div className="flex flex-wrap gap-2">
            <Chip selected={!f.genre} onClick={() => set({ genre: '' })}>
              Surprise us
            </Chip>
            {GENRES.map((g) => (
              <Chip key={g} selected={f.genre === g} onClick={() => set({ genre: g })}>
                {g}
              </Chip>
            ))}
          </div>
        </fieldset>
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
