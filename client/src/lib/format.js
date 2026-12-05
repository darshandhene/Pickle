export const priceLabel = (p) => (p ? '$'.repeat(p) : '');

export const distanceLabel = (km) => {
  if (km == null) return '';
  const mi = km * 0.621371;
  return mi < 0.1 ? 'Nearby' : `${mi.toFixed(mi < 10 ? 1 : 0)} mi`;
};

// Moody, low-light gradients that sit well on the dark theme.
const GRADIENTS = [
  ['#3b2a1e', '#a86b3c'],
  ['#2a1716', '#8c3b31'],
  ['#1b2224', '#4f6b6e'],
  ['#2a2419', '#9a8150'],
  ['#231a24', '#6e4a6b'],
  ['#1d231b', '#5f7150'],
  ['#2b1f14', '#c08a52'],
];

export function gradientFor(id = '') {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = GRADIENTS[h % GRADIENTS.length];
  return `linear-gradient(145deg, ${a}, ${b})`;
}

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

export const formatDate = (d) =>
  new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export const joinUrl = (code) => `${window.location.origin}/join/${code}`;
