export default function DiscoveryCredits({ source, theatres = false }) {
  if (!theatres && !['openstreetmap', 'tmdb', 'wikipedia'].includes(source)) return null;
  return (
    <div className="space-y-2 text-xs text-label-3">
      {(source === 'openstreetmap' || theatres) && (
        <p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a> · ODbL</p>
      )}
      {source === 'tmdb' && (
        <section aria-label="Credits" className="flex flex-wrap items-center gap-2">
          <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">
            <img className="h-3 w-auto" alt="TMDB" src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" />
          </a>
          <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
        </section>
      )}
      {source === 'wikipedia' && <p>Release data from <a href="https://en.wikipedia.org" target="_blank" rel="noreferrer" className="underline">Wikipedia</a>. Film cards link to their source articles.</p>}
    </div>
  );
}
