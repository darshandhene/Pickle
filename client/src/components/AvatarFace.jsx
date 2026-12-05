import { useId } from 'react';

// Pickle's own avatars: a little face drawn in SVG from a few choices.
// The number of choices for each part must match AVATAR_PARTS in
// server/src/services/avatars.js.

export const SKIN = ['#f6d7bf', '#eac0a0', '#d9a47c', '#b97d57', '#8d5a3b', '#5e3b27'];
export const HAIR_COLOR = ['#1f1a17', '#4a2f22', '#8a5a36', '#a8452b', '#e2bf6c', '#bfbab3', '#d77a9c', '#4f9a94'];
export const BG = ['#d9a063', '#8fae7e', '#8a6aa8', '#5d8fa8', '#c8746a', '#6f6a63', '#e3c36b'];
export const SHIRT = ['#f2ead8', '#2c2724', '#c8746a', '#5d8fa8', '#8fae7e', '#e3c36b'];

export const HAIR = ['Short', 'Buzz', 'Curly', 'Long', 'Bun', 'Bob', 'Spiky', 'None'];
export const EYES = ['Dots', 'Happy', 'Wink', 'Sleepy'];
export const MOUTH = ['Smile', 'Grin', 'Calm', 'Wow'];
export const EXTRA = ['None', 'Glasses', 'Shades', 'Freckles', 'Blush'];

export const AVATAR_PARTS = {
  skin: SKIN.length,
  hair: HAIR.length,
  hairColor: HAIR_COLOR.length,
  eyes: EYES.length,
  mouth: MOUTH.length,
  extra: EXTRA.length,
  bg: BG.length,
  shirt: SHIRT.length,
};

export const randomAvatar = () =>
  Object.fromEntries(Object.entries(AVATAR_PARTS).map(([k, n]) => [k, Math.floor(Math.random() * n)]));

const pick = (list, i) => list[((Number(i) || 0) % list.length + list.length) % list.length];

function HairBack({ style, color }) {
  if (style === 3) return <path d="M17 30c0-12 7-19 15-19s15 7 15 19v20H17z" fill={color} />; // long
  if (style === 5) return <path d="M18 30c0-11 6-18 14-18s14 7 14 18v10H18z" fill={color} />; // bob
  return null;
}

function HairFront({ style, color }) {
  switch (style) {
    case 0: // short
      return <path d="M19 27c0-9 6-14 13-14s13 5 13 14c-3-4-7-6-13-6s-10 2-13 6z" fill={color} />;
    case 1: // buzz
      return <path d="M19.5 25c1-7 6-11 12.5-11s11.5 4 12.5 11c-4-3-8-4-12.5-4s-8.5 1-12.5 4z" fill={color} opacity="0.85" />;
    case 2: // curly
      return (
        <g fill={color}>
          {[[21, 22], [25, 17], [31, 15], [37, 16], [42, 20], [44, 26], [19, 27]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="5" />
          ))}
        </g>
      );
    case 3: // long
    case 5: // bob
      return <path d="M19 28c0-9 6-15 13-15s13 6 13 15c-2-5-7-8-13-8s-11 3-13 8z" fill={color} />;
    case 4: // bun
      return (
        <g fill={color}>
          <circle cx="32" cy="11" r="5.5" />
          <path d="M19 27c0-9 6-14 13-14s13 5 13 14c-3-4-7-6-13-6s-10 2-13 6z" />
        </g>
      );
    case 6: // spiky
      return <path d="M19 27l1-9 4 3 2-7 4 4 3-6 3 6 4-4 2 7 4-3 1 9c-3-4-8-6-13-6s-10 2-13 6z" fill={color} />;
    default: // none
      return null;
  }
}

function Eyes({ style }) {
  const ink = '#2a211c';
  switch (style) {
    case 1: // happy
      return <path d="M24.5 31q2.5-3 5 0M34.5 31q2.5-3 5 0" stroke={ink} strokeWidth="1.6" fill="none" strokeLinecap="round" />;
    case 2: // wink
      return (
        <g>
          <circle cx="27" cy="31" r="1.7" fill={ink} />
          <path d="M34.5 31.5q2.5-2.5 5 0" stroke={ink} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      );
    case 3: // sleepy
      return <path d="M24.5 31.5h5M34.5 31.5h5" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />;
    default:
      return (
        <g fill={ink}>
          <circle cx="27" cy="31" r="1.7" />
          <circle cx="37" cy="31" r="1.7" />
        </g>
      );
  }
}

function Mouth({ style }) {
  const ink = '#2a211c';
  switch (style) {
    case 1: // grin
      return <path d="M27.5 37.5h9q-.5 5-4.5 5t-4.5-5z" fill={ink} />;
    case 2: // calm
      return <path d="M29 39h6" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />;
    case 3: // wow
      return <ellipse cx="32" cy="39.5" rx="2" ry="2.5" fill={ink} />;
    default: // smile
      return <path d="M28 37.5q4 4 8 0" stroke={ink} strokeWidth="1.6" fill="none" strokeLinecap="round" />;
  }
}

function Extra({ style }) {
  switch (style) {
    case 1: // glasses
      return (
        <g stroke="#2a211c" strokeWidth="1.3" fill="none">
          <circle cx="27" cy="31" r="4" />
          <circle cx="37" cy="31" r="4" />
          <path d="M31 31h2" />
        </g>
      );
    case 2: // shades
      return (
        <g fill="#1d1916">
          <rect x="22.5" y="28" width="8.5" height="5.5" rx="2.2" />
          <rect x="33" y="28" width="8.5" height="5.5" rx="2.2" />
          <path d="M31 30h2" stroke="#1d1916" strokeWidth="1.3" />
        </g>
      );
    case 3: // freckles
      return (
        <g fill="#8a5a36" opacity="0.6">
          {[[24, 35], [26, 36.5], [28, 35], [36, 35], [38, 36.5], [40, 35]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="0.7" />
          ))}
        </g>
      );
    case 4: // blush
      return (
        <g fill="#e2766c" opacity="0.45">
          <ellipse cx="24.5" cy="36" rx="2.6" ry="1.6" />
          <ellipse cx="39.5" cy="36" rx="2.6" ry="1.6" />
        </g>
      );
    default:
      return null;
  }
}

/** The drawn face. `avatar` is { skin, hair, hairColor, eyes, mouth, extra, bg, shirt }. */
export default function AvatarFace({ avatar, className = '', title }) {
  const a = avatar || {};
  const hair = ((Number(a.hair) || 0) % HAIR.length + HAIR.length) % HAIR.length;
  const hairColor = pick(HAIR_COLOR, a.hairColor);
  const skin = pick(SKIN, a.skin);
  const clip = `avatar-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <circle cx="32" cy="32" r="32" fill={pick(BG, a.bg)} />
      <clipPath id={clip}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <HairBack style={hair} color={hairColor} />
        <path d="M12 64c1-11 9-16 20-16s19 5 20 16z" fill={pick(SHIRT, a.shirt)} />
        <rect x="28" y="40" width="8" height="9" rx="3" fill={skin} />
        <circle cx="19.5" cy="32" r="2.8" fill={skin} />
        <circle cx="44.5" cy="32" r="2.8" fill={skin} />
        <ellipse cx="32" cy="30" rx="12.5" ry="14" fill={skin} />
        <HairFront style={hair} color={hairColor} />
        <Eyes style={Number(a.eyes) || 0} />
        <Mouth style={Number(a.mouth) || 0} />
        <Extra style={Number(a.extra) || 0} />
      </g>
    </svg>
  );
}
