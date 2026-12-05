import { useState } from 'react';
import { Chip } from './ui.jsx';
import Icon from './Icon.jsx';
import { AREAS } from '../lib/constants.js';

const KM_PER_MI = 1.609344;
// Champaign–Urbana–Savoy, roughly: within ~15 km of the Main Quad.
const inTown = (lat, lng) => Math.hypot(lat - 40.1075, (lng + 88.2272) * 0.77) < 0.135;

/**
 * "Where?" for restaurants and theatres: pick an area, "Near me", or
 * "Meet in the middle" of where everyone is coming from.
 * tuneRadius: also set a sensible distance when the area changes (restaurants).
 */
export default function AreaPicker({ f, set, onError, tuneRadius = false }) {
  const [locating, setLocating] = useState(false);

  const locate = (then) => {
    onError('');
    if (!navigator.geolocation) return onError('Your browser can’t share location. Pick an area instead.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (!inTown(coords.latitude, coords.longitude)) {
          onError('You seem to be outside Champaign–Urbana, so pick an area instead.');
          return;
        }
        then({ lat: coords.latitude, lng: coords.longitude });
      },
      () => {
        setLocating(false);
        onError('Couldn’t get your location. Pick an area instead.');
      },
      { timeout: 10000 },
    );
  };

  const radius = (mi) => (tuneRadius ? { radiusKm: mi * KM_PER_MI } : {});
  const pickArea = (a) => set({ area: a.id, from: [], ...radius(a.radiusMi) });
  const nearMe = () => locate((here) => set({ area: 'near', from: [], ...here, ...radius(2) }));
  const middle = () => set({ area: 'middle', from: f.area === 'middle' ? f.from : [], ...radius(2) });
  const toggleFrom = (id) => {
    if (id === 'me' && !f.from.includes('me') && f.lat == null) {
      locate((here) => set({ ...here, from: [...f.from, 'me'] }));
      return;
    }
    set({ from: f.from.includes(id) ? f.from.filter((x) => x !== id) : [...f.from, id] });
  };

  const picked = AREAS.find((a) => a.id === f.area);
  const hint =
    f.area === 'near'
      ? 'Places around where you are right now.'
      : f.area === 'middle'
        ? f.from.length >= 2
          ? 'We’ll look around the halfway point.'
          : 'Pick two or more places people are coming from.'
        : picked?.hint;

  return (
    <div className="space-y-4">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink/80">Where?</legend>
        <div className="flex flex-wrap gap-2">
          {AREAS.map((a) => (
            <Chip key={a.id} selected={f.area === a.id} onClick={() => pickArea(a)}>
              {a.label}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip selected={f.area === 'near'} onClick={nearMe} disabled={locating} aria-busy={locating || undefined} className="inline-flex items-center gap-1.5">
            <Icon name="location" />
            {locating && f.area !== 'middle' ? 'Finding you…' : 'Near me'}
          </Chip>
          <Chip selected={f.area === 'middle'} onClick={middle}>
            Meet in the middle
          </Chip>
        </div>
        <p className="text-sm text-label-3" aria-live="polite">
          {hint}
        </p>
      </fieldset>

      {f.area === 'middle' && (
        <fieldset className="space-y-3 rounded-2xl bg-white/4 p-4 ring-1 ring-line">
          <legend className="sr-only">Where is everyone coming from?</legend>
          <p className="text-sm font-semibold text-ink/80" aria-hidden="true">
            Where is everyone coming from?
          </p>
          <div className="flex flex-wrap gap-2">
            <Chip selected={f.from.includes('me')} onClick={() => toggleFrom('me')} disabled={locating} className="inline-flex items-center gap-1.5">
              <Icon name="location" />
              {locating ? 'Finding you…' : 'My location'}
            </Chip>
            {AREAS.map((a) => (
              <Chip key={a.id} selected={f.from.includes(a.id)} onClick={() => toggleFrom(a.id)}>
                {a.label}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
