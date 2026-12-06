import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Button, Card, ErrorBox } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import { api, assetUrl, store } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { AREAS, CATEGORY, DIETARY } from '../lib/constants.js';
import DiscoveryCredits from '../components/DiscoveryCredits.jsx';
import GooglePlacesPreview from './create/GooglePlacesPreview.jsx';
import { MovieBasics, MovieFinal } from './create/MovieSteps.jsx';
import { RestaurantBasics, RestaurantFinal } from './create/RestaurantSteps.jsx';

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
    movies: { mode: 'in', services: [], genre: '', language: '', minRating: 0, era: 'any', area: 'champaign', from: [], lat: null, lng: null, radiusKm: 16 },
  };
}

/** Live count of options that fit the current filters (debounced, latest answer wins). */
function usePreview(category, filters, enabled) {
  const empty = { count: null, total: null, sample: [], theatres: [], theatresNear: null, notice: '' };
  const [preview, setPreview] = useState({ loading: false, ...empty });
  const ticket = useRef(0);
  const key = JSON.stringify(filters);
  useEffect(() => {
    if (!enabled) return undefined;
    const mine = ++ticket.current;
    setPreview((p) => ({ ...p, loading: true }));
    const t = setTimeout(() => {
      api('/api/discovery/preview', { method: 'POST', body: { category, filters } })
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
          : `${preview.total ?? preview.count} ${noun}${(preview.total ?? preview.count) === 1 ? '' : 's'} fit`}
    </p>
  );
}

/** Side-rail card: the live count over a strip of sample photos, then the choices made so far. */
function RoomSoFar({ step, category, f, preview, noun }) {
  if (step === 0) {
    return (
      <div className="rounded-[1.5rem] bg-white/4 p-5 ring-1 ring-line">
        <p className="font-serif text-[1.35rem] leading-tight">One room, everyone’s say.</p>
        <ul className="mt-3 space-y-1.5 text-[0.8125rem] text-label-2">
          <li>Private, up to 12 people</li>
          <li>Guests join without an account</li>
          <li>Everyone swipes on their own phone</li>
        </ul>
      </div>
    );
  }
  const mi = Math.round(f.radiusKm / KM_PER_MI) || 1;
  const area =
    f.area === 'near' ? 'Near you' : f.area === 'middle' ? 'Meet in the middle' : AREAS.find((a) => a.id === f.area)?.label;
  const rows = [
    ['Plan', CATEGORY[category].label],
    area && ['Where', area],
    category === 'restaurants' && ['Distance', `Within ${mi} mi`],
    category === 'restaurants' && ['Budget', `Up to ${'$'.repeat(f.priceMax)}`],
    step === 2 && f.dietary?.length > 0 && ['Dietary', f.dietary.map((d) => DIETARY.find((x) => x.value === d)?.label || d).join(', ')],
    step === 2 && f.openNow && ['Hours', 'Open now'],
  ].filter(Boolean);
  const none = preview.count === 0;
  const total = preview.total ?? preview.count;
  const thumbs = preview.sample.length ? preview.sample.slice(0, 3) : [{}, {}, {}];
  return (
    <section aria-label="Your room so far" className="overflow-hidden rounded-[1.5rem] bg-white/4 ring-1 ring-line">
      <div className="grid grid-cols-3 gap-1.5 p-2 pb-0" aria-hidden="true">
        {thumbs.map((o, i) => (
          <span key={o.id || i} className="grid aspect-[4/3] place-items-center overflow-hidden rounded-[1rem] bg-surface-2 text-2xl">
            {o.image ? <img src={assetUrl(o.image)} alt="" className="h-full w-full object-cover" /> : o.emoji}
          </span>
        ))}
      </div>
      <div className="px-5 pt-4 pb-5">
        <p className="flex items-baseline gap-2.5">
          <span className={`font-serif text-[2.75rem] leading-none tabular-nums [font-variant-numeric:lining-nums_tabular-nums] ${none ? 'text-red-300' : ''} ${preview.loading ? 'opacity-50' : ''} transition-opacity`}>
            {total ?? '–'}
          </span>
          <span className="text-[0.875rem] text-label-2">
            {none ? `${noun}s fit. Loosen a filter.` : `${noun}${total === 1 ? '' : 's'} fit your filters`}
          </span>
        </p>
        {total > preview.count && (
          <p className="mt-1.5 text-[0.8125rem] text-label-3">Your group swipes through {preview.count} of them.</p>
        )}
        <dl className="mt-3.5 space-y-1.5 border-t border-line pt-3.5 text-[0.8125rem]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4">
              <dt className="text-label-3">{k}</dt>
              <dd className="truncate text-right text-ink/90">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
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
  const needsPlaces = step >= 1 && f.area === 'middle' && f.from.length < 2 && (category === 'restaurants' || f.mode === 'out');
  const blocked = (step >= 1 && preview.count === 0) || needsPlaces;

  const cinema = category === 'movies' && step > 0;
  // Outside the movie screens the form has two rows (heading, then body) that line up with the side rail.
  // On the movie screens the wrappers drop out of the layout (display: contents).
  const row = (cls) => (cinema ? 'contents' : cls);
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
        What kind of night <i>are we having?</i>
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
    <div className={cinema ? 'cinema-wizard' : 'create-type mx-auto grid max-w-6xl gap-8 md:grid-cols-[17.5rem_1fr] md:grid-rows-[auto_1fr] md:gap-x-14 md:gap-y-6'}>
      {/* Side rail (larger screens): what you're doing, where you are, what you'll get. */}
      {!cinema && <aside className="hidden md:row-span-2 md:grid md:grid-rows-subgrid">
        {/* Row 1 sits beside the step heading; row 2 (steps, then the summary) starts level with the form card. */}
        <div className="self-end">
          <p className="eyebrow text-label-3">Create a room</p>
          <p className="mt-4 font-serif text-[2.35rem] leading-[1.04] tracking-[-0.015em] text-balance">
            A little taste,
            <br />
            <i className="text-pickle-700">before the&nbsp;choice.</i>
          </p>
        </div>
        <div className="flex flex-col gap-9">
        <ol className="pt-1" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className={`relative flex items-start gap-4 pb-6 last:pb-0 ${i > step ? 'opacity-45' : ''}`}
              aria-current={i === step ? 'step' : undefined}
            >
              {/* A fine line joins each step to the next. */}
              {i < STEPS.length - 1 && <span aria-hidden="true" className={`absolute top-9 bottom-1 left-4 w-px ${i < step ? 'bg-pickle-500/45' : 'bg-white/12'}`} />}
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[0.8125rem] font-medium tabular-nums ${
                  i < step ? 'bg-pickle-500/20 text-pickle-700' : i === step ? 'bg-paper text-canvas shadow-[0_0_0_4px_rgb(217_160_99/0.18)]' : 'ring-1 ring-current'
                }`}
              >
                {i < step ? '✓' : i + 1}
              </span>
              <span>
                <span className="block pt-1 text-[0.9375rem] font-medium leading-tight">{s.title}</span>
                <span className="mt-0.5 block text-[0.8125rem] text-label-3">{s.hint}</span>
              </span>
            </li>
          ))}
        </ol>
        <RoomSoFar step={step} category={category} f={f} preview={preview} noun={noun} />
        </div>
      </aside>}

      <form
        onSubmit={submit}
        className={cinema ? 'min-w-0 space-y-6' : 'min-w-0 space-y-6 md:row-span-2 md:grid md:grid-rows-subgrid md:space-y-0'}
        noValidate
      >
        <div className={row('space-y-6')}>
        {cinema ? (
          <ol className="cinema-progress" aria-label="Create a room">
            {STEPS.map(({title}, i) => (
              <li key={title} aria-current={i === step ? 'step' : undefined} className={i < step ? 'completed' : ''}>
                <span>{i < step ? <Icon name="check" /> : i + 1}</span>{title}
              </li>
            ))}
          </ol>
        ) : <div>
          <div className="flex gap-2" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s.title} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i <= step ? 'bg-paper' : 'bg-white/12'}`} />
            ))}
          </div>
          <p className="eyebrow mt-4 text-label-3">
            Step {step + 1} of 3 · {STEPS[step].title}
          </p>
        </div>}

        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.h1
            key={step}
            {...slide(dir)}
            ref={headingRef}
            tabIndex={-1}
            className="text-[2.2rem] leading-[1.05] outline-none sm:text-[2.6rem] md:text-[3.25rem]"
          >
            {headings[step]}
          </motion.h1>
        </AnimatePresence>
        </div>

        <div className={row('min-w-0 space-y-6')}>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={step} {...slide(dir)} className="space-y-6">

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
                          <span className="block font-serif text-[1.75rem] leading-none">{c.label}</span>
                          <span className="mt-1.5 block text-sm text-label-3">{CATEGORY_CARDS[key].blurb}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {step === 1 && (cinema ? (
              <MovieBasics f={f} set={set} onError={setError} />
            ) : (
              <Card className="space-y-8 md:p-8">
                <RestaurantBasics f={f} set={set} onError={setError} />
              </Card>
            ))}

            {step === 2 && (
              <Card className="space-y-8 md:p-8">
                {category === 'restaurants' ? (
                  <RestaurantFinal f={f} set={set} />
                ) : (
                  <MovieFinal f={f} set={set} preview={preview} />
                )}
              </Card>
            )}
          </motion.div>
        </AnimatePresence>

        {step >= 1 && !cinema && preview.notice && (
          <p className="rounded-xl bg-amber-400/10 px-4 py-3 text-sm text-amber-200 ring-1 ring-amber-400/25">{preview.notice}</p>
        )}
        {!cinema && step >= 1 && (preview.source && <DiscoveryCredits source={preview.source} theatres={Boolean(preview.theatres.length)} />)}
        {step >= 1 && category === 'restaurants' && health?.googlePlacesPreview && (
          <GooglePlacesPreview key={JSON.stringify(f)} filters={f} />
        )}
        <ErrorBox>{error}</ErrorBox>

        {/* Footer: live count (on phones too) + navigation. */}
        {cinema ? (
          <>
            <div className="cinema-actions">
              <Button type="button" variant="ghost" onClick={() => go(step - 1)}>
                <span aria-hidden="true">←</span> Back
              </Button>
              <PreviewLine preview={preview} noun={noun} />
              <Button type="submit" variant="gold" loading={busy} disabled={blocked}>
                {step === 1 ? 'Continue' : 'Create room'} <span aria-hidden="true">→</span>
              </Button>
            </div>
            {preview.notice && <p className="text-sm text-label-2">{preview.notice}</p>}
            <DiscoveryCredits source={preview.source} theatres={Boolean(preview.theatres.length)} />
          </>
        ) : <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          {/* Larger screens show the count in the side rail, so it appears here on phones only. */}
          <div className="min-w-0 md:invisible">{step >= 1 && <PreviewLine preview={preview} noun={noun} />}</div>
          <div className="ml-auto flex items-center gap-2">
            {step > 0 && (
              <Button type="button" variant="ghost" onClick={() => go(step - 1)}>
                <Icon name="back" strokeWidth={2.2} />
                Back
              </Button>
            )}
            <Button type="submit" size="lg" className="px-8" loading={busy} disabled={blocked}>
              {step < 2 ? 'Continue' : 'Create room'}
              {step < 2 && <Icon name="arrowUpRight" />}
            </Button>
          </div>
        </div>}
        </div>
      </form>
    </div>
  );
}
