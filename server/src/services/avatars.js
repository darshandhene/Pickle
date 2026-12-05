// Drawn avatars: each part is a choice number. Keep these counts in sync with
// client/src/components/AvatarFace.jsx (AVATAR_PARTS).
export const AVATAR_PARTS = { skin: 6, hair: 8, hairColor: 8, eyes: 4, mouth: 4, extra: 5, bg: 7, shirt: 6 };

export const randomAvatar = () =>
  Object.fromEntries(Object.entries(AVATAR_PARTS).map(([k, n]) => [k, Math.floor(Math.random() * n)]));

/** Keep only known parts with whole numbers in range; null if it isn't an avatar. */
export function cleanAvatar(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const [k, n] of Object.entries(AVATAR_PARTS)) {
    const v = Number(raw[k]);
    if (!Number.isInteger(v) || v < 0 || v >= n) return null;
    out[k] = v;
  }
  return out;
}
