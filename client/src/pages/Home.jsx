import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button, Input, buttonClass } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';
import WordRotate from '../components/WordRotate.jsx';
import { useAuth } from '../lib/auth.jsx';

const PANELS = [
  {
    to: '/new?category=restaurants',
    number: '01 · Dine out',
    word: 'Eat.',
    cta: 'Find your table',
    image: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1600&q=80',
  },
  {
    to: '/new?category=movies',
    number: '02 · Stream or screen',
    word: 'Watch.',
    cta: 'Pick tonight’s film',
    image: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1600&q=80',
  },
];

const STEPS = [
  { title: 'Set the mood', text: 'Restaurants or movies, then distance, price, cuisine, diet or genre.' },
  { title: 'Share a code', text: 'Friends join from any browser by link, code or QR. No download needed.' },
  { title: 'Swipe in private', text: 'Everyone swipes at once. Nobody sees who said no.' },
  { title: 'Get your plan', text: 'When everyone agrees, it’s a match. If not, Top Picks and a quick tie-breaker settle it.' },
];

const rise = (delay) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', bounce: 0, duration: 0.8, delay },
});

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');

  const join = (e) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c) navigate(`/join/${c}`);
  };

  return (
    <div>
      {/* Split hero: one half to go out, one half to stay in. */}
      <section className="relative grid min-h-[100svh] md:grid-cols-2" aria-labelledby="hero-title">
        <motion.div
          {...rise(0.1)}
          className="relative z-[3] px-6 pt-28 pb-12 text-center text-white md:pointer-events-none md:absolute md:top-[22%] md:left-1/2 md:w-[80%] md:-translate-x-1/2 md:p-0"
        >
          <p className="eyebrow opacity-85">No more “I don’t know, you pick”</p>
          <h1 id="hero-title" className="mt-3 text-[clamp(2.5rem,5vw,5rem)] leading-[0.9] [text-shadow:0_2px_24px_rgb(0_0_0/0.45)]">
            One room. One mood.
            <br />
            {/* This line alone uses Cormorant Garamond italic, finer and more calligraphic than Playfair. */}
            <i className="font-serif! text-[1.04em]! font-medium! tracking-[-0.01em]!">
              One perfect <WordRotate words={['table.', 'film.', 'night.', 'plan.']} />
            </i>
          </h1>
        </motion.div>
        {PANELS.map((p, i) => (
          <Link
            key={p.word}
            to={p.to}
            className={`photo-panel ${i === 0 ? 'photo-panel--left' : 'photo-panel--right'} group relative min-h-[62svh] overflow-hidden text-white after:opacity-85 md:min-h-[100svh]`}
            style={{ '--bg': `url('${p.image}')` }}
          >
            <motion.div {...rise(0.25 + i * 0.08)} className="absolute bottom-[clamp(2rem,9vh,7rem)] left-[clamp(1.5rem,6vw,6rem)] z-[2]">
              <span className="eyebrow border-b border-current pb-1.5 opacity-75">{p.number}</span>
              <span className="mt-3 mb-6 block font-serif text-[clamp(3rem,5.5vw,5.75rem)] leading-[0.9] tracking-[-0.03em]">{p.word}</span>
              <span className="flex items-center gap-4 text-sm">
                <span className="grid h-13 w-13 place-items-center rounded-full ring-1 ring-white/60 transition-colors duration-300 group-hover:bg-white group-hover:text-canvas">
                  <Icon name="arrowUpRight" />
                </span>
                {p.cta}
              </span>
            </motion.div>
          </Link>
        ))}
      </section>

      <div className="mx-auto max-w-6xl space-y-24 px-5 py-20">
        <section className="grid items-end gap-10 md:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="eyebrow text-label-3">Already invited?</p>
            <h2 className="mt-3 text-5xl md:text-6xl">
              Join your crew, <i className="text-pickle-700">in a tap.</i>
            </h2>
            <p className="mt-4 max-w-md text-label-2">
              Pickle turns a 30-minute group chat into a quick, fair swipe session for where to eat or what to watch.
            </p>
          </div>
          <div className="space-y-4">
            <form onSubmit={join} className="flex items-center gap-2" aria-label="Join a room">
              <label htmlFor="home-code" className="sr-only">
                Room code
              </label>
              <Input
                id="home-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Room code, e.g. K7QPX"
                maxLength={8}
                autoCapitalize="characters"
                autoComplete="off"
                className="min-h-13 rounded-full px-5 font-mono tracking-widest uppercase placeholder:font-sans placeholder:tracking-normal placeholder:normal-case"
              />
              <Button type="submit" size="lg" disabled={!code.trim()}>
                Join
              </Button>
            </form>
            {!user && (
              <p className="text-sm text-label-3">
                Hosting?{' '}
                <Link to="/register" className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink">
                  Create a free account
                </Link>{' '}
                to start rooms and keep your history.
              </p>
            )}
          </div>
        </section>

        <section aria-labelledby="how" className="space-y-10">
          <div>
            <p className="eyebrow text-label-3">How it works</p>
            <h2 id="how" className="mt-3 text-5xl">
              Four steps, <i>two minutes.</i>
            </h2>
          </div>
          <ol className="grid gap-px overflow-hidden rounded-[1.75rem] bg-line ring-1 ring-line sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="bg-canvas p-7">
                <span className="font-serif text-5xl text-pickle-500">0{i + 1}</span>
                <h3 className="mt-6 mb-2 text-lg font-semibold">{s.title}</h3>
                <p className="text-sm text-label-2">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="relative overflow-hidden rounded-[2rem] px-6 py-16 text-center ring-1 ring-line md:py-24 [background:radial-gradient(circle_at_75%_15%,#5b4837_0,transparent_45%),radial-gradient(circle_at_15%_90%,#6d2924_0,transparent_45%),#1a1613]">
          <p className="eyebrow text-label-3">One Super Like · One Veto</p>
          <h2 className="mx-auto mt-4 max-w-2xl text-5xl md:text-6xl">
            Super Like it. Veto it. <i className="text-pickle-700">Never deadlock.</i>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-label-2">
            A Super Like counts double. A Veto removes an option for everyone, so allergies and hard no’s get handled without an
            argument.
          </p>
          <Link to="/new" className={buttonClass({ size: 'lg', className: 'mt-8' })}>
            Start deciding
            <Icon name="arrowUpRight" />
          </Link>
        </section>
      </div>
    </div>
  );
}
