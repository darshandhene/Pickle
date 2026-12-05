// Download one photo per Champaign–Urbana restaurant from the restaurant's own
// website (the "share picture" a site sets for link previews) into
// server/restaurant-photos. Existing files are never overwritten, so photos you
// add or swap by hand stay put. Delete a file to let the script try again.
//
// Run from the server folder:  node scripts/fetch-restaurant-photos.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { photoSlug } from '../src/services/restaurants.js';

const DIR = new URL('../restaurant-photos/', import.meta.url);
const SNAPSHOT = JSON.parse(readFileSync(new URL('../src/data/champaign-urbana-restaurants.json', import.meta.url), 'utf8'));
const CREDITS = new URL('credits.json', DIR);
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const MIN_BYTES = 30_000;
const MIN_WIDTH = 500;

const credits = existsSync(CREDITS) ? JSON.parse(readFileSync(CREDITS, 'utf8')) : {};
const have = new Set(readdirSync(DIR).map((f) => f.replace(/\.[^.]+$/, '').toLowerCase()));

// One entry per restaurant name: local places with a website, no national chains.
const seen = new Set();
const todo = SNAPSHOT.elements
  .map((e) => ({ name: e.tags.name, site: e.tags.website || e.tags['contact:website'], chain: e.tags.brand || e.tags['brand:wikidata'] }))
  .filter((p) => p.site && /^https?:\/\//.test(p.site) && !p.chain)
  .filter((p) => {
    const slug = photoSlug(p.name);
    if (!slug || seen.has(slug) || have.has(slug) || credits[slug]?.rejectedAll) return false; // checked by hand, nothing usable
    p.skipShare = Boolean(credits[slug]?.rejected); // its share picture was a logo: look at the page's other pictures
    seen.add(slug);
    p.slug = slug;
    return true;
  });

console.log(`Looking for photos for ${todo.length} restaurants…`);

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&#0?38;/g, '&').replace(/&quot;/g, '"');

function shareImage(html, base) {
  const metas = html.match(/<meta\b[^>]*>/gi) || [];
  for (const want of ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']) {
    for (const m of metas) {
      const key = m.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
      const content = m.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];
      if (key === want && content) {
        try {
          return new URL(decode(content.trim()), base).href;
        } catch {
          /* bad URL, keep looking */
        }
      }
    }
  }
  return null;
}

/** Width of a JPEG, PNG or WebP from its header bytes (null if unknown). */
function widthOf(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return buf.readUInt32BE(16); // PNG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return buf.readUInt16BE(i + 7);
      i += 2 + buf.readUInt16BE(i + 2);
    }
    return null;
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8 ') return buf.readUInt16LE(26) & 0x3fff;
    if (kind === 'VP8L') return 1 + (((buf[22] & 0x3f) << 8) | buf[21]);
    if (kind === 'VP8X') return 1 + buf.readUIntLE(24, 3);
  }
  return null;
}

/** Pictures in the page itself, biggest-looking first (src, data-src, srcset). */
function pageImages(html, base) {
  const urls = [];
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    const srcset = tag.match(/\b(?:data-)?srcset\s*=\s*["']([^"']+)["']/i)?.[1];
    const fromSet = srcset?.split(',').map((x) => x.trim().split(/\s+/)[0]).filter(Boolean).at(-1);
    const src = fromSet || tag.match(/\b(?:data-src|data-lazy-src|src)\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!src || src.startsWith('data:')) continue;
    try {
      urls.push(new URL(decode(src.trim()), base).href);
    } catch {
      /* skip */
    }
  }
  return [...new Set(urls)];
}

const NOT_A_PHOTO = /logo|favicon|icon|placeholder|preview-background|screenshot|badge|award|banner-text|sprite|button|map|qr|doordash|grubhub|ubereats|yelp|facebook|instagram|twitter|tripadvisor|google|apple|android|\.svg|\.gif/i;
const EXT = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

async function tryImage(url, referer) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: referer }, signal: AbortSignal.timeout(15000) });
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!res.ok || !EXT[type]) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < MIN_BYTES) return null;
  const width = widthOf(buf);
  if (width != null && width < MIN_WIDTH) return null;
  return { buf, width, ext: EXT[type] };
}

async function grab(p) {
  const page = await fetch(p.site, { headers: { 'User-Agent': UA, Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(12000) });
  if (!page.ok) return `website answered ${page.status}`;
  const html = (await page.text()).slice(0, 800_000);
  const share = p.skipShare ? null : shareImage(html, page.url);
  // The share picture first, then up to 6 other pictures from the page.
  const candidates = [...(share && !NOT_A_PHOTO.test(share) ? [share] : []), ...pageImages(html, page.url).filter((u) => !NOT_A_PHOTO.test(u) && u !== share).slice(0, 6)];
  if (!candidates.length) return 'no usable pictures on the website';
  for (const img of candidates) {
    let got;
    try {
      got = await tryImage(img, page.url);
    } catch {
      continue;
    }
    if (!got) continue;
    const file = `${p.slug}.${got.ext}`;
    const out = new URL(file, DIR);
    writeFileSync(out, got.buf);
    // Shrink big pictures so cards load fast (macOS has `sips` built in).
    if (process.platform === 'darwin' && (got.buf.length > 500_000 || (got.width || 0) > 1400)) {
      try {
        execFileSync('sips', ['-Z', '1400', out.pathname], { stdio: 'ignore' });
      } catch {
        /* keep the original */
      }
    }
    credits[p.slug] = { name: p.name, website: p.site, image: img, saved: file };
    return null;
  }
  return 'no picture on the website was big enough';
}

let saved = 0;
const skipped = [];
const queue = [...todo];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const p = queue.shift();
      try {
        const why = await grab(p);
        if (why) skipped.push(`${p.name}: ${why}`);
        else {
          saved += 1;
          console.log(`  ✓ ${p.name}`);
        }
      } catch (err) {
        skipped.push(`${p.name}: ${err.cause?.code || err.name || 'failed'}`);
      }
    }
  }),
);

writeFileSync(CREDITS, `${JSON.stringify(credits, null, 2)}\n`);
console.log(`\nSaved ${saved} new photos. Skipped ${skipped.length}:`);
for (const s of skipped) console.log(`  · ${s}`);
