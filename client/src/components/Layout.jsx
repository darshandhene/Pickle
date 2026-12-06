import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import Icon from './Icon.jsx';
import { Avatar, buttonClass } from './ui.jsx';

const navClass = ({ isActive }) =>
  `inline-flex min-h-11 whitespace-nowrap items-center rounded-full px-3.5 text-sm font-medium transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] ${isActive ? 'bg-white/10 text-ink' : 'text-label-2 hover:text-ink'}`;

/** Logo: gold drink and clapperboard cards beside a serif "pickle." with a gold dot and a glint. */
export function Logo() {
  return (
    <Link
      to="/"
      className="inline-flex items-center gap-2 text-[#f1e6d0] sm:gap-3.5 [filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.7))_drop-shadow(0_0_10px_rgb(220_190_130/0.22))]"
      aria-label="Pickle home"
    >
      <img src="/logo-mark.svg" alt="" className="h-8 w-auto sm:h-11 md:h-14" />
      <span className="relative pr-2 font-serif text-[1.55rem] leading-none sm:text-[2.1rem] font-medium tracking-[-0.005em] md:text-[2.6rem]">
        pickle<span className="text-[#d6a84e]">.</span>
        <svg
          viewBox="-16 -16 32 32"
          aria-hidden="true"
          className="absolute -top-2.5 -right-1.5 h-4.5 w-4.5 sm:-top-3 sm:-right-2.5 sm:h-6 sm:w-6 md:-top-4 md:-right-3 md:h-8 md:w-8 [filter:drop-shadow(0_0_2px_rgb(246_225_170/0.9))]"
        >
          <path d="M0 -16 C0.4 -4 1 -1 16 0 C1 1 0.4 4 0 16 C-0.4 4 -1 1 -16 0 C-1 -1 -0.4 -4 0 -16 Z" fill="#f6e7bf" />
        </svg>
      </span>
    </Link>
  );
}

export default function Layout() {
  const { user } = useAuth();
  // The home page is a full-bleed photo hero: the bar floats over it instead of sitting above it.
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const isLogin = pathname === '/login';
  const isRegister = pathname === '/register';
  // Room screens use the lobby design's page width: 91.5% of the window, up to 1620px.
  const isRoom = pathname.startsWith('/room');
  const width = isRoom ? 'w-[min(91.5%,1620px)]' : 'max-w-6xl px-5';
  return (
    <div className="flex min-h-screen flex-col">
      <div className="noise" aria-hidden="true" />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-paper focus:px-3 focus:py-2 focus:text-canvas">
        Skip to content
      </a>
      <header className={isHome ? 'absolute inset-x-0 top-0 z-30 bg-gradient-to-b from-black/55 via-black/20 to-transparent' : 'material-bar sticky top-0 z-30'}>
        <div className={`mx-auto flex h-16 items-center justify-between md:h-20 ${isHome ? 'px-5 md:px-12' : width}`}>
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
                <Link to="/new" className={buttonClass({ variant: 'secondary', size: 'sm', className: 'ml-1 w-11 px-0 ring-1 ring-[#dcc28c]/55 hover:ring-[#dcc28c] sm:w-auto sm:px-4 sm:pl-3' })}>
                  <Icon name="plus" strokeWidth={2.2} />
                  <span className="sr-only sm:not-sr-only">New room</span>
                </Link>
              </>
            ) : (
              <Link to={isLogin ? '/register' : '/login'} className={buttonClass({ variant: 'secondary', size: 'sm' })}>
                {isLogin ? 'Create account' : isRegister ? 'Log in' : 'Sign in'}
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main id="main" className={isHome ? 'flex-1' : `mx-auto ${isRoom ? '' : 'w-full'} ${width} flex-1 pt-8 pb-16`}>
        {/* Pages settle in on navigation. Home has its own hero entrance, so it skips this. */}
        {isHome ? (
          <Outlet />
        ) : (
          <div key={pathname} className="view-enter">
            <Outlet />
          </div>
        )}
      </main>
    </div>
  );
}
