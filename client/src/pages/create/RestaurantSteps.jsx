import AreaPicker from '../../components/AreaPicker.jsx';
import { Chip, Segmented } from '../../components/ui.jsx';
import { CUISINES, DIETARY } from '../../lib/constants.js';

const KM_PER_MI = 1.609344;

export function RestaurantBasics({ f, set, onError }) {
  const radiusMi = Math.round(f.radiusKm / KM_PER_MI) || 1;
  return (
    <>
      <AreaPicker f={f} set={set} onError={onError} tuneRadius />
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
  );
}

export function RestaurantFinal({ f, set }) {
  const toggleDiet = (value) => {
    const dietary = f.dietary.includes(value) ? f.dietary.filter((item) => item !== value) : [...f.dietary, value];
    set({ dietary });
  };
  return (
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
  );
}
