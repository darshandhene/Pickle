import { useState } from 'react';
import { Button, Card, ErrorBox, Field, Input } from '../../components/ui.jsx';
import { api, assetUrl } from '../../lib/api.js';

function Credit({ credit }) {
  const label = (
    <>
      {credit.photoUri && <img className="h-5 w-5 rounded-full" src={credit.photoUri} alt="" loading="lazy" />}
      {credit.name}
    </>
  );
  return credit.uri
    ? <a className="inline-flex items-center gap-1 underline" href={credit.uri} target="_blank" rel="noreferrer">{label}</a>
    : <span className="inline-flex items-center gap-1">{label}</span>;
}

export default function GooglePlacesPreview({ filters }) {
  const [location, setLocation] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function search() {
    if (busy) return;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      setResult(await api('/api/discovery/places', { method: 'POST', body: { filters, location } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3">
      <div className="space-y-3">
        <Field label="Optional location for live Google Maps preview" id="google-place">
          <Input
            id="google-place"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              void search();
            }}
            maxLength={120}
            placeholder="Use your picked area"
          />
        </Field>
        <Button type="button" variant="secondary" loading={busy} onClick={search}>Check Google Maps</Button>
      </div>
      <ErrorBox>{error}</ErrorBox>
      {result && (
        <div className="space-y-3 rounded-xl bg-surface-2 p-3">
          <span translate="no" className="whitespace-nowrap font-sans text-sm font-normal text-ink">Google Maps</span>
          <p className="text-sm text-label-3" role="status">{result.count} nearby matches. {result.notice}</p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {result.options.map((place) => (
              <li key={place.id} className="min-w-0 space-y-1">
                {place.image && <img src={assetUrl(place.image)} alt="" loading="lazy" className="aspect-video w-full rounded-lg object-cover" />}
                <p className="font-semibold">{place.title}</p>
                <p className="text-sm text-label-3">{place.address} · {place.distanceKm} km</p>
                <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs">
                  {place.mapsUrl && <a href={place.mapsUrl} target="_blank" rel="noreferrer" className="underline">Open in Maps</a>}
                  {place.menuUrl && <a href={place.menuUrl} target="_blank" rel="noreferrer" className="underline">Website</a>}
                  {place.photoMapsUrl && <a href={place.photoMapsUrl} target="_blank" rel="noreferrer" className="underline">Photo on Maps</a>}
                  {[...(place.attributions || []), ...(place.photoCredits || [])].map((credit, index) => (
                    <Credit key={index} credit={credit} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
