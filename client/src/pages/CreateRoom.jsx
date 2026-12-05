import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button, Card, Chip, ErrorBox, Segmented } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { api, assetUrl, store } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import AreaPicker from '../components/AreaPicker.jsx';
import { CATEGORY, CUISINES, DIETARY } from '../lib/constants.js';
import { MovieBasics, MovieFinal } from './create/MovieSteps.jsx';

const KM_PER_MI = 1.609344;

const STEPS = [
  { title: 'The plan', hint: 'Food or film' },
  { title: 'The basics', hint: 'The big filters first' },
  { title: 'Final touches', hint: 'Narrow it down' },
];

const CATEGORY_CARDS = {
  restaurants: {
    blurb: 'Tables, takeout, hidden gems.',
    image: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=900&q=75',
  },
  movies: {
    blurb: 'Something everyone will actually watch.',
    image: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=900&q=75',
  },
};

function defaultsFrom(prefs = {}) {
  return {
    restaurants: {
      area: 'champaign',
      from: [],
      lat: null,
      lng: null,
      radiusKm: 3 * KM_PER_MI,
      priceMax: prefs.budget || 4,
      cuisine: '',
      dietary: prefs.dietary || [],
      openNow: false,
    },
    movies: { mode: 'in', services: [], genre: '', minRating: 0, era: 'any', area: 'champaign', from: [], lat: null, lng: null, radiusKm: 16 },
  };
}

/** Live count of options that fit the current filters (debounced, latest answer wins). */
function usePreview(category, filters, enabled) {
  const empty = { count: null, sample: [], theatres: [], theatresNear: null, notice: '' };
  const [preview, setPreview] = useState({ loading: false, ...empty });
  const ticket = useRef(0);
  const key = JSON.stringify(filters);
  useEffect(() => {
    if (!enabled) return undefined;
    const mine = ++ticket.current;
    setPreview((p) => ({ ...p, loading: true }));
    const t = setTimeout(() => {
      api('/api/rooms/preview', { method: 'POST', body: { category, filters } })
        .then((r) => mine === ticket.current && setPreview({ loading: false, ...empty, ...r }))
        .catch(() => mine === ticket.current && setPreview({ loading: false, ...empty }));
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, key, enabled]);
  return preview;
}

function PreviewLine({ preview, noun, live = true }) {
  const none = preview.count === 0;
  return (
    <p role={live ? 'status' : undefined} aria-live={live ? 'polite' : undefined} className={`flex items-center gap-2.5 text-sm ${none ? 'text-red-300' : 'text-label-2'}`}>
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${none ? 'bg-red-400' : 'bg-[#9ed18a] shadow-[0_0_12px_#9ed18a]'} ${preview.loading ? 'animate-pulse' : ''}`}
      />
      {preview.count == null
        ? 'Checking what fits…'
        : none
          ? `No ${noun}s fit. Loosen a filter.`
          : `${preview.count} ${noun}${preview.count === 1 ? '' : 's'} fit`}
    </p>
  );
}

const slide = (dir) => ({
  initial: { opacity: 0, x: dir * 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: dir * -24 },
  transition: { type: 'spring', bounce: 0, duration: 0.35 },
});

export default function CreateRoom() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preset = CATEGORY[params.get('category')] ? params.get('category') : null;
  const [category, setCategory] = useState(preset || 'restaurants');
  // Arriving from the home page's Eat / Watch panels already answers step 1.
  const [step, setStep] = useState(preset ? 1 : 0);
  const [dir, setDir] = useState(1);
  const [filters, setFilters] = useState(() => defaultsFrom(user.preferences));
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const headingRef = useRef(null);
  const firstRender = useRef(true);

  useEffect(() => {
    api('/api/health').then(setHealth).catch(() => {});
  }, []);

  // "Play again" from History: reuse that room's category and filters, and go straight to the review step.
  useEffect(() => {
    const from = params.get('from');
    if (!from) return;
    api(`/api/rooms/${from}`)
      .then(({ room }) => {
        setCategory(room.category);
        setFilters((f) => ({ ...f, [room.category]: { ...f[room.category], ...room.filters } }));
        setStep(2);
      })
      .catch(() => {});
  }, [params]);

  // Move focus to the new step's heading so keyboard and screen-reader users land in the right place.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const f = filters[category];
  const set = (patch) => setFilters((all) => ({ ...all, [category]: { ...all[category], ...patch } }));
  const preview = usePreview(category, f, step >= 1);
  const noun = CATEGORY[category].noun;

  const go = (to) => {
    setError('');
    setDir(to > step ? 1 : -1);
    setStep(to);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (step < 2) return go(step + 1);
    setError('');
    setBusy(true);
    try {
      const { room, roomToken } = await api('/api/rooms', { method: 'POST', body: { category, filters: f } });
      store.setRoomToken(room.code, roomToken);
      navigate(`/room/${room.code}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const usingSample = health && health.data[category] === 'sample';
  const radiusMi = Math.round(f.radiusKm / KM_PER_MI) || 1;
  const toggleDiet = (v) => set({ dietary: f.dietary.includes(v) ? f.dietary.filter((x) => x !== v) : [...f.dietary, v] });
  const needsPlaces = step >= 1 && f.area === 'middle' && f.from.length < 2 && (category === 'restaurants' || f.mode === 'out');
  const blocked = (step >= 1 && preview.count === 0) || needsPlaces;

  const headings = [
    <>
      What are we <i className="text-pickle-700">choosing?</i>
    </>,
    category === 'restaurants' ? (
      <>
        Where are we <i className="text-pickle-700">heading?</i>
      </>
    ) : (
      <>
        Stay in, or <i className="text-pickle-700">go out?</i>
      </>
    ),
    category === 'movies' && f.mode === 'out' ? (
      <>
        Showing <i className="text-pickle-700">near you.</i>
      </>
    ) : category === 'movies' ? (
      <>
        What’s the <i className="text-pickle-700">mood?</i>
      </>
    ) : (
      <>
        Add your <i className="text-pickle-700">favorites.</i>
      </>
    ),
  ];

  return (
    <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-[17rem_1fr] md:gap-12">
      {/* Side rail (larger screens): what you're doing, where you are, what you'll get. */}
      <aside className="hidden flex-col justify-between gap-10 py-2 md:flex">
        <div>
          <p className="eyebrow text-label-3">Create a room</p>
          <p className="mt-3 font-serif text-5xl leading-[0.95] tracking-[-0.02em]">
            A little taste, <i className="text-pickle-700">before the choice.</i>
          </p>
        </div>
        <ol className="space-y-5" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className={`flex items-center gap-4 ${i > step ? 'opacity-45' : ''}`} aria-current={i === step ? 'step' : undefined}>
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm ${
                  i < step ? 'bg-pickle-500/20 text-pickle-700' : i === step ? 'bg-paper text-canvas' : 'ring-1 ring-current'
                }`}
              >
                {i < step ? '✓' : i + 1}
              </span>
              <span>
                <span className="block text-sm font-semibold">{s.title}</span>
                <span className="block text-xs text-label-3">{s.hint}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className="rounded-2xl bg-white/4 p-3 ring-1 ring-line">
          {step >= 1 ? (
            <>
              <div className="mb-3 flex gap-1.5" aria-hidden="true">
                {(preview.sample.length ? preview.sample : [{}, {}, {}]).map((o, i) => (
                  <span key={o.id || i} className="grid h-14 flex-1 place-items-center overflow-hidden rounded-xl bg-surface-2 text-2xl">
                    {o.image ? <img src={assetUrl(o.image)} alt="" className="h-full w-full object-cover" /> : o.emoji}
                  </span>
                ))}
              </div>
              <PreviewLine preview={preview} noun={noun} live={false} />
            </>
          ) : (
            <p className="text-sm text-label-3">Private room · up to 12 people · no download for guests</p>
          )}
        </div>
      </aside>

      <form onSubmit={submit} className="min-w-0 space-y-6" noValidate>
        {/* Progress (always visible, including on phones). */}
        <div>
          <div className="flex gap-2" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s.title} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-paper' : 'bg-white/12'}`} />
            ))}
          </div>
          <p className="eyebrow mt-3 text-right text-label-3">
            Step {step + 1} of 3 · {STEPS[step].title}
          </p>
        </div>

        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={step} {...slide(dir)} className="space-y-6">
            <h1 ref={headingRef} tabIndex={-1} className="text-5xl outline-none md:text-6xl">
              {headings[step]}
            </h1>

            {step === 0 && (
              <fieldset>
                <legend className="sr-only">What are you deciding?</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {Object.entries(CATEGORY).map(([key, c]) => {
                    const selected = category === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setCategory(key)}
                        className={`group overflow-hidden rounded-[1.75rem] bg-white/4 p-2 text-left ring-1 transition-[box-shadow,transform,background-color] duration-150 ease-out active:scale-[0.98] ${
                          selected ? 'bg-pickle-500/10 ring-2 ring-pickle-500' : 'ring-line hover:ring-white/40'
                        }`}
                      >
                        <span
                          className="photo-panel relative block h-40 overflow-hidden rounded-[1.3rem] sm:h-52"
                          style={{ '--bg': `url('${CATEGORY_CARDS[key].image}')` }}
                        >
                          {selected && (
                            <span className="absolute top-3 right-3 z-[2] grid h-8 w-8 place-items-center rounded-full bg-pickle-500 text-canvas">
                              ✓
                            </span>
                          )}
                        </span>
                        <span className="block px-3 pt-4 pb-2">
                          <span className="block font-serif text-3xl leading-none">{c.label}</span>
                          <span className="mt-1.5 block text-sm text-label-3">{CATEGORY_CARDS[key].blurb}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {step === 1 && (
              <Card className="space-y-6">
                {category === 'restaurants' ? (
                  <>
                    <AreaPicker f={f} set={set} onError={setError} tuneRadius />
                    <div className="space-y-2">
                      <label htmlFor="radius" className="flex items-baseline justify-between text-sm font-semibold text-ink/80">
                        <span>Distance</span>
                        <span className="font-normal text-label-2">
                          Within {radiusMi} mile{radiusMi === 1 ? '' : 's'}
                        </span>
                      </label>
                      <input
                        id="radius"
                        type="range"
                        min={1}
                        max={10}
                        value={radiusMi}
                        onChange={(e) => set({ radiusKm: Number(e.target.value) * KM_PER_MI })}
                        className="w-full accent-pickle-600"
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-ink/80">Budget per person, up to</p>
                      <Segmented
                        label="Maximum price"
                        value={f.priceMax}
                        onChange={(v) => set({ priceMax: v })}
                        options={[1, 2, 3, 4].map((n) => ({ value: n, label: '$'.repeat(n) }))}
                      />
                    </div>
                  </>
                ) : (
                  <MovieBasics f={f} set={set} onError={setError} />
                )}
              </Card>
            )}

            {step === 2 && (
              <Card className="space-y-6">
                {category === 'restaurants' ? (
                  <>
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold text-ink/80">Cuisine</legend>
                      <div className="flex flex-wrap gap-2">
                        <Chip selected={!f.cuisine} onClick={() => set({ cuisine: '' })}>
                          Anything
                        </Chip>
                        {CUISINES.map((c) => (
                          <Chip key={c} selected={f.cuisine === c} onClick={() => set({ cuisine: c })}>
                            {c}
                          </Chip>
                        ))}
                      </div>
                    </fieldset>
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold text-ink/80">Dietary needs (everyone’s)</legend>
                      <div className="flex flex-wrap gap-2">
                        {DIETARY.map((d) => (
                          <Chip key={d.value} selected={f.dietary.includes(d.value)} onClick={() => toggleDiet(d.value)}>
                            {d.label}
                          </Chip>
                        ))}
                      </div>
                    </fieldset>
                    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
                      <span>
                        <span className="block text-sm font-semibold text-ink/80">Open now</span>
                        <span className="block text-xs text-label-3">Only places serving right now</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={f.openNow}
                        onChange={(e) => set({ openNow: e.target.checked })}
                        className="h-5 w-5 accent-pickle-600"
                      />
                    </label>
                  </>
                ) : (
                  <MovieFinal f={f} set={set} preview={preview} />
                )}
              </Card>
            )}
          </motion.div>
        </AnimatePresence>

        {step >= 1 && preview.notice && (
          <p className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200 ring-1 ring-amber-400/25">{preview.notice}</p>
        )}
        {step >= 1 && category === 'restaurants' && preview.source === 'google' && (
          <p className="text-xs text-label-3">Places, ratings and photos from Google Maps.</p>
        )}
        {step >= 1 && category === 'restaurants' && preview.source === 'openstreetmap' && (
          <p className="text-xs text-label-3">
            Real places from{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
              © OpenStreetMap contributors
            </a>
            . Photos come from each restaurant’s own website; places without one show their cuisine.
          </p>
        )}
        <ErrorBox>{error}</ErrorBox>

        {/* Footer: live count (on phones too) + navigation. */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <div className="min-w-0">{step >= 1 && <PreviewLine preview={preview} noun={noun} />}</div>
          <div className="ml-auto flex items-center gap-2">
            {step > 0 && (
              <Button type="button" variant="ghost" onClick={() => go(step - 1)}>
                <Icon name="back" strokeWidth={2.2} />
                Back
              </Button>
            )}
            <Button type="submit" size="lg" loading={busy} disabled={blocked}>
              {step < 2 ? 'Continue' : 'Create room'}
              {step < 2 && <Icon name="arrowUpRight" />}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
