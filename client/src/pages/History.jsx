import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { OptionArt } from '../components/OptionCard.jsx';
import { Button, Card, ErrorBox, PageSpinner, Segmented, buttonClass } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { CATEGORY } from '../lib/constants.js';
import { formatDate } from '../lib/format.js';
import { useToast } from '../lib/toast.jsx';
import Icon from '../components/Icon.jsx';

const REASON = { unanimous: 'Match', majority: 'Majority', tiebreak: 'Revote', 'top-pick': 'Top pick', pickle: 'Pickle picked' };

function Empty({ emoji, title, children }) {
  return (
    <Card className="space-y-2 py-12 text-center">
      <p className="text-5xl" aria-hidden="true">
        {emoji}
      </p>
      <p className="text-lg font-bold">{title}</p>
      <div className="text-label-3">{children}</div>
    </Card>
  );
}

export default function History() {
  const toast = useToast();
  const [tab, setTab] = useState('sessions');
  const [sessions, setSessions] = useState(null);
  const [favorites, setFavorites] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/api/history'), api('/api/favorites')])
      .then(([h, f]) => {
        setSessions(h.sessions);
        setFavorites(f.favorites);
      })
      .catch((err) => setError(err.message));
  }, []);

  const remove = async (optionId) => {
    try {
      const { favorites: f } = await api(`/api/favorites/${encodeURIComponent(optionId)}`, { method: 'DELETE' });
      setFavorites(f);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!sessions) return <PageSpinner />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-title">History</h1>
        <Segmented
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'sessions', label: `Sessions (${sessions.length})` },
            { value: 'favorites', label: `Favorites (${favorites.length})` },
          ]}
        />
      </div>

      {tab === 'sessions' &&
        (sessions.length === 0 ? (
          <Empty emoji="🗓️" title="No sessions yet">
            <Link to="/new" className="font-semibold text-pickle-700 hover:underline">
              Start your first room
            </Link>
          </Empty>
        ) : (
          <ul className="space-y-3">
            {sessions.map((s) => (
              <li key={s.code} className="flex items-center gap-4 rounded-3xl bg-surface p-3 pr-4 shadow-sm ring-1 ring-line">
                {s.pick ? <OptionArt option={s.pick} className="h-16 w-16 shrink-0 rounded-2xl" /> : <div className="h-16 w-16 rounded-2xl bg-white/8" />}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-label-3">
                    {CATEGORY[s.category].emoji} {formatDate(s.createdAt)} · {s.reason ? REASON[s.reason] : 'Top Picks'}
                  </p>
                  <p className="truncate font-bold">{s.pick?.title || 'No pick'}</p>
                  <p className="truncate text-sm text-label-3">with {s.members.join(', ')}</p>
                </div>
                <Link
                  to={`/new?from=${s.code}`}
                  className={buttonClass({ variant: 'ghost', size: 'sm', className: 'shrink-0' })}
                  aria-label={`Start a new room with the same filters as ${formatDate(s.createdAt)}`}
                >
                  <Icon name="repeat" />
                  Again
                </Link>
              </li>
            ))}
          </ul>
        ))}

      {tab === 'favorites' &&
        (favorites.length === 0 ? (
          <Empty emoji="💚" title="No favorites yet">
            Save a winning pick from the match screen and it shows up here.
          </Empty>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {favorites.map((f) => (
              <li key={f.optionId} className="overflow-hidden rounded-3xl bg-surface shadow-sm ring-1 ring-line">
                <OptionArt option={{ id: f.optionId, image: f.image, emoji: f.emoji }} className="h-32" />
                <div className="flex items-start gap-2 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{f.title}</p>
                    <p className="truncate text-sm text-label-3">
                      {CATEGORY[f.category].emoji} {f.subtitle}
                    </p>
                    {f.url && (
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-pickle-700 hover:underline">
                        Open ↗
                      </a>
                    )}
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => remove(f.optionId)} aria-label={`Remove ${f.title} from favorites`}>
                    Remove
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
