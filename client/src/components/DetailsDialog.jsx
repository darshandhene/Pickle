import { useEffect, useRef } from 'react';
import { OptionArt, OptionFacts } from './OptionCard.jsx';
import Icon from './Icon.jsx';
import { Button, buttonClass } from './ui.jsx';

/**
 * Full details for one card, opened from the swipe deck ("Details" button or the I key).
 * You can vote straight from here, so looking closer never costs an extra step.
 */
export default function DetailsDialog({ option, category, onClose, onVote }) {
  const ref = useRef(null);
  const open = Boolean(option);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const links =
    category === 'movies'
      ? [
          { href: option?.showtimesUrl, icon: 'clock', label: 'Showtimes' },
          { href: option?.trailerUrl, icon: 'play', label: option?.trailerUrl?.startsWith('https://www.youtube.com/results?') ? 'Search trailers' : 'Trailer', filled: true },
          { href: option?.detailsUrl, icon: 'info', label: 'Full details' },
        ]
      : [
          { href: option?.mapsUrl, icon: 'directions', label: 'Map' },
          { href: option?.menuUrl, icon: 'menu', label: 'Menu & website' },
        ];

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="details-title"
      className="sheet m-auto max-h-[92dvh] w-[min(94vw,30rem)] overflow-hidden rounded-[1.75rem] bg-surface-2 p-0 text-ink shadow-2xl shadow-black/50 ring-1 ring-line"
    >
      {option && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="relative shrink-0">
            <OptionArt option={option} className="h-52" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="absolute top-3 right-3 grid h-11 w-11 place-items-center rounded-full bg-canvas/60 text-white ring-1 ring-white/30 backdrop-blur-md transition-transform duration-150 ease-out active:scale-95"
            >
              <Icon name="close" strokeWidth={2.4} />
            </button>
          </div>
          <div className="space-y-4 overflow-y-auto p-6">
            <div>
              <p className="eyebrow text-label-3">{option.subtitle}</p>
              <h2 id="details-title" className="mt-2 text-title">
                {option.title}
              </h2>
            </div>
            <OptionFacts option={option} category={category} />
            {option.overview && <p className="text-label-2">{option.overview}</p>}
            {(option.hours || option.tags?.length > 0) && (
              <div className="flex flex-wrap gap-1.5">
                {option.hours && (
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ring-1 ring-line">
                    <Icon name="clock" />
                    {option.hours}
                  </span>
                )}
                {category === 'restaurants' &&
                  option.tags?.map((t) => (
                    <span key={t} className="rounded-full px-2.5 py-1 text-xs capitalize ring-1 ring-line">
                      {t}
                    </span>
                  ))}
              </div>
            )}
            {links.some((l) => l.href) && (
              <div className="flex flex-wrap gap-2">
                {links
                  .filter((l) => l.href)
                  .map((l) => (
                    <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
                      <Icon name={l.icon} filled={l.filled} />
                      {l.label}
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  ))}
              </div>
            )}
          </div>
          <div className="flex shrink-0 gap-2 border-t border-line p-4">
            <Button variant="secondary" className="flex-1" onClick={() => onVote('dislike')}>
              <Icon name="close" strokeWidth={2.4} />
              Pass
            </Button>
            <Button className="flex-1" onClick={() => onVote('like')}>
              <Icon name="heart" filled />
              Yes
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}
