import { forwardRef, useId } from 'react';
import { motion } from 'framer-motion';
import { initials } from '../lib/format.js';
import AvatarFace from './AvatarFace.jsx';

// Three button weights:
//   primary   = solid cream pill, the one main action on a screen
//   secondary = dark glass pill with a fine outline
//   ghost     = plain text (minor actions)
//   gold      = the lobby's call to action (I’m ready / Start swiping)
const VARIANTS = {
  primary: 'bg-paper text-canvas hover:bg-white',
  secondary: 'bg-white/6 text-ink ring-1 ring-line backdrop-blur-md hover:bg-white/12',
  ghost: 'text-ink hover:bg-white/8',
  danger: 'bg-red-500 text-white hover:bg-red-400',
  gold: 'bg-gradient-to-b from-[#ecd296] to-[#cfa75d] text-[#1a140c] shadow-[0_10px_28px_-12px_rgb(214_168_78/0.75)] hover:brightness-105',
};

// Every size keeps at least a 44pt tap target.
const SIZES = {
  sm: 'min-h-11 px-4 text-sm',
  md: 'min-h-11 px-5 text-base',
  lg: 'min-h-13 px-7 text-base',
};

export function buttonClass({ variant = 'primary', size = 'md', className = '' } = {}) {
  return `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[transform,background-color,opacity] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
}

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', className = '', loading = false, children, disabled, ...props },
  ref,
) {
  return (
    <button ref={ref} disabled={disabled || loading} className={buttonClass({ variant, size, className })} {...props}>
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
});

export function Spinner({ className = 'h-6 w-6', label }) {
  return (
    <span role={label ? 'status' : undefined} className="inline-flex items-center gap-2">
      <span className={`${className} animate-spin rounded-full border-2 border-current border-t-transparent`} aria-hidden="true" />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export function PageSpinner({ label = 'Loading' }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-pickle-600">
      <Spinner className="h-8 w-8" label={label} />
    </div>
  );
}

export function Chip({ selected, children, className = '', ...props }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition-[color,background-color,box-shadow,transform] duration-150 ease-out active:scale-[0.96] ${
        selected ? 'bg-paper text-canvas ring-paper' : 'bg-white/4 text-ink ring-line hover:ring-white/40'
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** Radio-group style segmented control. The selected pill slides between options. */
export function Segmented({ label, value, onChange, options }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-white/4 p-1 ring-1 ring-line">
      {options.map((o) => {
        const selected = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(o.value)}
            className={`relative rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150 ${
              selected ? 'text-canvas' : 'text-label-2 hover:text-ink'
            }`}
          >
            {selected && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-full bg-paper"
                transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
                aria-hidden="true"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Field({ label, hint, error, id, children }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-ink/80">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-label-3">{hint}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  );
}

export const Input = forwardRef(function Input({ className = '', ...props }, ref) {
  return (
    <input
      ref={ref}
      className={`w-full rounded-xl border-0 bg-white/4 px-4 py-3 text-base ring-1 ring-line transition-shadow duration-150 ease-out placeholder:text-ink/35 focus:ring-2 focus:ring-pickle-500 focus:outline-none ${className}`}
      {...props}
    />
  );
});

const AVATAR_SIZE = { sm: 'h-8 w-8 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-24 w-24 text-2xl', xl: 'h-36 w-36 text-4xl' };

/** A person's drawn avatar, or their initials if they haven't got one (guests). */
export function Avatar({ name, avatar, done, size = 'md' }) {
  const sz = AVATAR_SIZE[size] || AVATAR_SIZE.md;
  return (
    <span className={`relative inline-flex ${sz} shrink-0 items-center justify-center rounded-full bg-pickle-500 font-bold text-canvas ring-2 ring-canvas`}>
      {avatar ? <AvatarFace avatar={avatar} className="h-full w-full rounded-full" /> : initials(name)}
      {done && (
        <span className="absolute -right-1 -bottom-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-pickle-500 text-[10px] text-canvas ring-2 ring-canvas" aria-hidden="true">
          ✓
        </span>
      )}
    </span>
  );
}

export function Card({ className = '', children }) {
  return <div className={`rounded-[1.75rem] bg-surface/80 p-6 ring-1 ring-line backdrop-blur-xl ${className}`}>{children}</div>;
}

export function ErrorBox({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300 ring-1 ring-red-500/30">
      {children}
    </p>
  );
}
