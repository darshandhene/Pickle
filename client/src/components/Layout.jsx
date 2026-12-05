import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import Icon from './Icon.jsx';
import { Avatar, buttonClass } from './ui.jsx';

const navClass = ({ isActive }) =>
  `inline-flex min-h-11 whitespace-nowrap items-center rounded-full px-3.5 text-sm font-medium transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] ${isActive ? 'bg-white/10 text-ink' : 'text-label-2 hover:text-ink'}`;

/** Wordmark from the prototype: lowercase "pickle." with an amber k. */
export function Logo() {
  return (
    <Link to="/" className="text-2xl font-medium tracking-[-0.04em] text-ink" aria-label="Pickle home">
      pic<span className="text-pickle-500">k</span>le.
    </Link>
  );
}

export default function Layout() {
  const { user } = useAuth();
  // The home page is a full-bleed photo hero: the bar floats over it instead of sitting above it.
  const isHome = useLocation().pathname === '/';
  return (
    <div className="flex min-h-screen flex-col">
      <div className="noise" aria-hidden="true" />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-paper focus:px-3 focus:py-2 focus:text-canvas">
        Skip to content
      </a>
      <header className={isHome ? 'absolute inset-x-0 top-0 z-30' : 'material-bar sticky top-0 z-30'}>
        <div className={`mx-auto flex h-16 items-center justify-between px-5 md:h-20 ${isHome ? 'md:px-12' : 'max-w-6xl'}`}>
          <Logo />
          <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
            {user ? (
              <>
                <NavLink to="/history" className={navClass}>
                  History
                </NavLink>
                <NavLink to="/profile" className={(state) => `${navClass(state)} inline-flex items-center gap-2`}>
                  <Avatar name={user.name} avatar={user.avatar} size="sm" />
                  <span className="sr-only sm:not-sr-only">Profile</span>
                </NavLink>
                <Link to="/new" className={buttonClass({ variant: 'secondary', size: 'sm', className: 'ml-1 w-11 px-0 sm:w-auto sm:px-4 sm:pl-3' })}>
                  <Icon name="plus" strokeWidth={2.2} />
                  <span className="sr-only sm:not-sr-only">New room</span>
                </Link>
              </>
            ) : (
              <Link to="/login" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main id="main" className={isHome ? 'flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-5 pt-8 pb-16'}>
        <Outlet />
      </main>
    </div>
  );
}
