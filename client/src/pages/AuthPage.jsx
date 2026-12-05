import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Card, ErrorBox, Field, Input } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';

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
    <div className="mx-auto max-w-md pt-6">
      <Card className="space-y-5 p-8">
        <div>
          <h1 className="text-5xl">{isLogin ? 'Welcome back' : 'Create your account'}</h1>
          <p className="mt-1 text-label-3">
            {isLogin ? 'Log in to host rooms and see your history.' : 'Hosts need an account. Friends can join as guests.'}
          </p>
        </div>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {!isLogin && (
            <Field label="Name" id="name">
              <Input id="name" value={form.name} onChange={set('name')} autoComplete="given-name" required maxLength={40} />
            </Field>
          )}
          <Field label="Email" id="email">
            <Input id="email" type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
          </Field>
          <Field label="Password" id="password" hint={isLogin ? undefined : 'At least 8 characters.'}>
            <Input
              id="password"
              type="password"
              value={form.password}
              onChange={set('password')}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              minLength={isLogin ? undefined : 8}
            />
          </Field>
          <ErrorBox>{error}</ErrorBox>
          <Button type="submit" className="w-full" size="lg" loading={busy}>
            {isLogin ? 'Log in' : 'Create account'}
          </Button>
        </form>
        <GoogleButton onCredential={onGoogle} />
        <p className="text-center text-sm text-label-3">
          {isLogin ? 'New to Pickle? ' : 'Already have an account? '}
          <Link to={other} className="font-semibold text-pickle-700 underline-offset-2 hover:underline">
            {isLogin ? 'Create an account' : 'Log in'}
          </Link>
        </p>
      </Card>
    </div>
  );
}
