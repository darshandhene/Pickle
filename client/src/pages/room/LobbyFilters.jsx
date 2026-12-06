import { useState } from 'react';
import { Button, Card, ErrorBox } from '../../components/ui.jsx';
import { MovieBasics, MovieFinal, MovieGenreFilters } from '../create/MovieSteps.jsx';
import { RestaurantBasics, RestaurantFinal } from '../create/RestaurantSteps.jsx';

export default function LobbyFilters({ room, act, onClose }) {
  const [filters, setFilters] = useState(room.filters);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const restaurants = room.category === 'restaurants';
  const needsPlaces = (restaurants || filters.mode === 'out') && filters.area === 'middle' && filters.from.length < 2;
  const set = (patch) => setFilters((current) => ({ ...current, ...patch }));

  async function save(event) {
    event.preventDefault();
    if (needsPlaces || saving) return;
    setSaving(true);
    if (await act('/filters', { filters })) onClose();
    else setSaving(false);
  }

  return (
    <Card className="md:col-span-2">
      <h2 className="mb-4 text-heading">Edit room filters</h2>
      <form onSubmit={save} className="space-y-5">
        <fieldset disabled={saving} className="space-y-6">
          {restaurants ? (
            <>
              <RestaurantBasics f={filters} set={set} onError={setError} />
              <RestaurantFinal f={filters} set={set} />
            </>
          ) : (
            <>
              <MovieBasics f={filters} set={set} onError={setError} />
              {filters.mode === 'in' ? <MovieFinal f={filters} set={set} /> : <MovieGenreFilters f={filters} set={set} />}
            </>
          )}
        </fieldset>
        {error && <ErrorBox>{error}</ErrorBox>}
        {needsPlaces && <p className="text-sm text-label-3">Choose at least two places to meet in the middle.</p>}
        <p className="text-sm text-label-3">Saving a new deck resets everyone’s Ready status.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={saving} disabled={needsPlaces}>Save filters</Button>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}
