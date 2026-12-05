import { assetUrl } from '../lib/api.js';
import { distanceLabel, gradientFor, priceLabel } from '../lib/format.js';
import Icon from './Icon.jsx';
import { ServiceBadge } from './Services.jsx';

/** Visual + facts for one option. Used in the swipe deck, results and history. */
export function OptionArt({ option, className = '', emojiClassName = '' }) {
  const img = assetUrl(option.image);
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: gradientFor(option.id) }}>
      {img ? (
        <img src={img} alt="" className="h-full w-full object-cover" draggable={false} loading="lazy" />
      ) : (
        <div className={`flex h-full w-full items-center justify-center text-[clamp(3rem,12vw,6rem)] ${emojiClassName}`} aria-hidden="true">
          {option.emoji || '🍽️'}
        </div>
      )}
    </div>
  );
}

export function OptionFacts({ option, category }) {
  const facts =
    category === 'movies'
      ? [option.year, option.runtime && `${Math.floor(option.runtime / 60)}h ${option.runtime % 60}m`]
      : [priceLabel(option.price), distanceLabel(option.distanceKm)];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-label-2">
      {option.rating != null && (
        <span className="font-semibold text-ink">
          <span className="text-pickle-500" aria-hidden="true">
            ★
          </span>{' '}
          {option.rating}
          <span className="sr-only"> out of {category === 'movies' ? 10 : 5}</span>
          {option.ratingCount ? <span className="font-normal text-label-3"> ({option.ratingCount.toLocaleString()})</span> : null}
        </span>
      )}
      {facts.filter(Boolean).map((f) => (
        <span key={f}>{f}</span>
      ))}
      {category === 'restaurants' && option.openNow != null && (
        <span className={option.openNow ? 'font-semibold text-pickle-700' : 'text-red-400'}>{option.openNow ? 'Open now' : 'Closed'}</span>
      )}
    </div>
  );
}

function Tags({ option, category }) {
  if (!option.hours && !(category === 'restaurants' && option.tags?.length)) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {option.hours && (
        <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ring-1 ring-white/30">
          <Icon name="clock" />
          {option.hours}
        </span>
      )}
      {category === 'restaurants' &&
        option.tags?.map((t) => (
          <span key={t} className="rounded-full px-2.5 py-1 text-xs capitalize ring-1 ring-white/30">
            {t}
          </span>
        ))}
    </div>
  );
}

/**
 * Full card: the picture fills the whole card and the details sit over a dark fade at the bottom,
 * the name set large in the serif (like the prototype's swipe screen).
 * Compact card: picture on top, details below (used in lists).
 */
export default function OptionCard({ option, category, compact = false }) {
  if (compact) {
    return (
      <article className="flex h-full flex-col overflow-hidden rounded-[1.5rem] bg-surface ring-1 ring-line">
        <OptionArt option={option} className="h-40" />
        <div className="space-y-2 p-5">
          <div>
            <h3 className="font-serif text-3xl leading-none font-normal">{option.title}</h3>
            <p className="mt-1 text-sm text-label-3">{option.subtitle}</p>
          </div>
          <OptionFacts option={option} category={category} />
        </div>
      </article>
    );
  }
  return (
    <article className="relative h-full overflow-hidden rounded-[1.75rem] bg-surface text-white shadow-2xl shadow-black/50 ring-1 ring-line">
      <OptionArt option={option} className="absolute! inset-0" emojiClassName="pb-40" />
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgb(0_0_0/0.85)_0%,rgb(0_0_0/0.55)_38%,transparent_68%)]"
        aria-hidden="true"
      />
      {option.services?.length > 0 && (
        <div className="absolute top-4 left-4 flex max-w-[70%] flex-wrap gap-1.5">
          {option.services.slice(0, 2).map((s) => (
            <ServiceBadge key={s} id={s} />
          ))}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 space-y-3 p-6">
        <div>
          <p className="eyebrow opacity-75">
            {option.closeMatch && <span className="mr-2 rounded-full bg-white/15 px-2 py-0.5 tracking-normal normal-case">Close match</span>}
            {option.subtitle}
          </p>
          <h3
            className={`mt-1.5 font-serif leading-[0.9] font-normal tracking-[-0.03em] ${
              option.title.length > 24 ? 'text-3xl' : option.title.length > 14 ? 'text-4xl' : 'text-5xl'
            }`}
          >
            {option.title}
          </h3>
        </div>
        <OptionFacts option={option} category={category} />
        {option.overview && <p className="line-clamp-2 text-sm text-white/80">{option.overview}</p>}
        <Tags option={option} category={category} />
      </div>
    </article>
  );
}
