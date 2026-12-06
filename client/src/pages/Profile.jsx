import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Chip, Field, Input, Segmented } from '../components/ui.jsx';
import AvatarMaker from '../components/AvatarMaker.jsx';
import { randomAvatar } from '../components/AvatarFace.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { CUISINES, DIETARY, GENRES } from '../lib/constants.js';
import { useToast } from '../lib/toast.jsx';

const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState(user.name);
  const [prefs, setPrefs] = useState(user.preferences);
  const [avatar, setAvatar] = useState(() => user.avatar || randomAvatar());
  const [busy, setBusy] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/api/users/me/avatar', { method: 'PUT', body: { avatar } });
      const { user: u } = await api('/api/users/me/preferences', { method: 'PUT', body: { ...prefs, name } });
      setUser(u);
      toast('Profile saved');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-title">Your profile</h1>
        <p className="text-label-3">These preferences pre-fill the filters whenever you start a room.</p>
      </div>
      <Card className="space-y-4">
        <div>
          <h2 className="text-2xl">Your avatar</h2>
          <p className="text-sm text-label-3">Friends see it in the room while you swipe.</p>
        </div>
        <AvatarMaker avatar={avatar} onChange={setAvatar} name={name} />
      </Card>
      <Card className="space-y-6">
        <Field label="Name" id="name" hint={user.email}>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink/80">Dietary needs</legend>
          <div className="flex flex-wrap gap-2">
            {DIETARY.map((d) => (
              <Chip key={d.value} selected={prefs.dietary.includes(d.value)} onClick={() => setPrefs((p) => ({ ...p, dietary: toggle(p.dietary, d.value) }))}>
                {d.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-ink/80">Usual budget, up to</p>
          <Segmented
            label="Budget"
            value={prefs.budget}
            onChange={(v) => setPrefs((p) => ({ ...p, budget: v }))}
            options={[1, 2, 3, 4].map((n) => ({ value: n, label: '$'.repeat(n) }))}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink/80">Favorite cuisines</legend>
          <div className="flex flex-wrap gap-2">
            {CUISINES.map((c) => (
              <Chip key={c} selected={prefs.cuisines.includes(c)} onClick={() => setPrefs((p) => ({ ...p, cuisines: toggle(p.cuisines, c) }))}>
                {c}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink/80">Favorite genres</legend>
          <div className="flex flex-wrap gap-2">
            {GENRES.map((g) => (
              <Chip key={g} selected={prefs.genres.includes(g)} onClick={() => setPrefs((p) => ({ ...p, genres: toggle(p.genres, g) }))}>
                {g}
              </Chip>
            ))}
          </div>
        </fieldset>
      </Card>
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            navigate('/', { replace: true });
            logout();
          }}
        >
          Log out
        </Button>
        <Button type="submit" size="lg" loading={busy}>
          Save profile
        </Button>
      </div>
    </form>
  );
}
