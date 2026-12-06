import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, ErrorBox, Field, Input } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import './auth.css';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

function GoogleButton({ onCredential }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;
    const render = () => {
      window.google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r) => onCredential(r.credential) });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'pill', width: 320 });
    };
    if (window.google?.accounts?.id) {
      render();
      return undefined;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = render;
    document.head.appendChild(s);
    return () => s.remove();
  }, [onCredential]);
  if (!GOOGLE_CLIENT_ID) return null;
  return (
    <>
      <div className="flex items-center gap-3 text-xs text-label-3">
        <span className="h-px flex-1 bg-white/10" /> or <span className="h-px flex-1 bg-white/10" />
      </div>
      <div ref={ref} className="flex justify-center" />
    </>
  );
}

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const { user, login, register, loginWithGoogle } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const rawNext = params.get('next') || '/';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (user) return <Navigate to={next} replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onGoogle = async (credential) => {
    try {
      await loginWithGoogle(credential);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    }
  };

  const other = `${isLogin ? '/register' : '/login'}${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`;

  return (
    <div className="auth-page">
      <section className="auth-intro" aria-labelledby="auth-story-title">
        <p className="auth-kicker">Plans everyone can agree on</p>
        <h1 id="auth-story-title">Good nights start with everyone <i>in.</i></h1>
        <p className="auth-copy">
          Create a private room, invite your friends, and swipe until the whole group finds the same plan.
        </p>
        <div className="auth-room" aria-hidden="true">
          <div className="auth-room-top">
            <span>Tonight’s room</span>
            <span className="auth-live"><i /> Live</span>
          </div>
          <div className="auth-room-choice">
            <span className="auth-room-icon">✦</span>
            <span><b>Dinner or a movie?</b><small>One room. One final plan.</small></span>
          </div>
          <div className="auth-room-bottom">
            <span className="auth-faces"><i>S</i><i>A</i><i>M</i></span>
            <span>Friends join free</span>
          </div>
        </div>
        <ul className="auth-features">
          <li><span>✓</span> Private group rooms</li>
          <li><span>✓</span> Individual swipes</li>
          <li><span>✓</span> A decision in minutes</li>
        </ul>
      </section>

      <section className="auth-panel" aria-labelledby="auth-form-title">
        <div className="auth-panel-head">
          <p>{isLogin ? 'Your rooms are waiting' : 'Start your first room'}</p>
          <h2 id="auth-form-title">{isLogin ? 'Welcome back' : 'Create your account'}</h2>
          <span>
            {isLogin ? 'Log in to host rooms and see your history.' : 'Hosts need an account. Friends can join as guests.'}
          </span>
        </div>
        <form onSubmit={submit} className="auth-form" noValidate>
          {!isLogin && (
            <Field label="Name" id="name">
              <Input id="name" value={form.name} onChange={set('name')} autoComplete="name" placeholder="Your name" required maxLength={40} />
            </Field>
          )}
          <Field label="Email" id="email">
            <Input id="email" type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" required />
          </Field>
          <Field label="Password" id="password" hint={isLogin ? undefined : 'Use at least 8 characters.'}>
            <div className="auth-password">
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={set('password')}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                placeholder={isLogin ? 'Enter your password' : 'Create a password'}
                required
                minLength={isLogin ? undefined : 8}
              />
              <button type="button" onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </Field>
          <ErrorBox>{error}</ErrorBox>
          <Button type="submit" className="auth-submit" size="lg" variant="gold" loading={busy}>
            {isLogin ? 'Log in' : 'Create account'}
            <span aria-hidden="true">→</span>
          </Button>
        </form>
        <GoogleButton onCredential={onGoogle} />
        <p className="auth-switch">
          {isLogin ? 'New to Pickle? ' : 'Already have an account? '}
          <Link to={other}>
            {isLogin ? 'Create an account' : 'Log in'}
          </Link>
        </p>
        <p className="auth-note"><span aria-hidden="true">◇</span> Your individual swipes stay private.</p>
      </section>
    </div>
  );
}
