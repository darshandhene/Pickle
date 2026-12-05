import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, store } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children, backendReady }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!store.userToken());

  useEffect(() => {
    if (!backendReady || !store.userToken()) return;
    api('/api/users/me')
      .then(({ user: u }) => setUser(u))
      .catch((err) => {
        if (err.status === 401) store.setUserToken(null);
      })
      .finally(() => setReady(true));
  }, [backendReady]);

  const startSession = useCallback(({ token, user: u }) => {
    store.setUserToken(token);
    setUser(u);
    return u;
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      setUser,
      login: (email, password) => api('/api/auth/login', { method: 'POST', body: { email, password } }).then(startSession),
      register: (name, email, password) => api('/api/auth/register', { method: 'POST', body: { name, email, password } }).then(startSession),
      loginWithGoogle: (credential) => api('/api/auth/google', { method: 'POST', body: { credential } }).then(startSession),
      logout: () => {
        store.setUserToken(null);
        setUser(null);
      },
    }),
    [user, ready, startSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
