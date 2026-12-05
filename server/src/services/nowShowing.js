// "Watch out": films released in US theatres this month, read from Wikipedia's
// "List of American films of <year>" (free, no key). Posters come from each
// film's Wikipedia page. Everything is fetched in two or three requests and
// cached, because Wikipedia rate-limits clients that ask too often.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { youtubeSearch } from './sampleData.js';

const UA = 'PickleClassDemo/1.0 (university class project)';
const API = 'https://en.wikipedia.org/w/api.php';
const TTL_OK = 12 * 60 * 60 * 1000; // 12 hours
const TTL_FAIL = 10 * 60 * 1000; // try again after 10 minutes
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const QUARTERS = ['January–March', 'April–June', 'July–September', 'October–December'];
const STREAMING_ONLY = /Netflix|Apple TV|Apple Original|Hulu|Peacock|Paramount\+|Disney\+|Prime Video|HBO Max|Max Original|Tubi|Roku/i;

const cache = new Map();
const DATA_DIR = new URL('../../data/', import.meta.url);
const FILE = new URL('now-showing.json', DATA_DIR);

function loadDisk() {
  try {
    return JSON.parse(readFileSync(FILE, 'utf8'));
  } catch {
    return null;
  }
}

function saveDisk(key, films) {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(FILE, JSON.stringify({ key, at: Date.now(), films }, null, 1));
  } catch (err) {
    console.warn('[now-showing] Could not save the list:', err.message);
  }
}

async function wiki(params) {
  const url = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', ...params })) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Wikipedia responded ${res.status}`);
  return res.json();
}

/** Pull [title, page, day] rows for one month out of a quarter's release table (wikitext). */
export function parseReleaseTable(wikitext, monthName) {
  const rows = [];
  let month = null;
  let day = null;
  for (const line of wikitext.split('\n')) {
    // Month header: read its number (data-sort-value="12"), since the visible label is sometimes misspelled.
    const m = line.match(/data-sort-value="(\d{1,2})"[^|]*\|\s*<span aria-label/);
    if (m) {
      month = MONTHS[Number(m[1]) - 1] || null;
      day = null;
    }
    const d = line.match(/'''(\d{1,2})'''/);
    if (d) day = Number(d[1]);
    if (month !== monthName) continue;
    // A film row starts with its italic, linked title: | ''[[Page|Shown title]]'' || studio || ...
    const t = line.match(/^\|\s*''\[\[([^\]|]+)(?:\|([^\]]+))?\]\]''\s*\|\|([^|]*)/);
    if (!t) continue;
    // Skip streaming-only premieres: this list mixes them in, but "Watch out" means a theatre.
    if (STREAMING_ONLY.test(t[3])) continue;
    rows.push({ page: t[1].trim(), title: (t[2] || t[1]).trim(), day });
  }
  return rows;
}

async function fetchMonth(year, monthIndex) {
  const page = `List_of_American_films_of_${year}`;
  const { parse } = await wiki({ action: 'parse', page, prop: 'sections' });
  const section = parse.sections.find((s) => s.line === QUARTERS[Math.floor(monthIndex / 3)]);
  if (!section) throw new Error('Release table not found');
  const { parse: p2 } = await wiki({ action: 'parse', page, prop: 'wikitext', section: section.index });
  const rows = parseReleaseTable(p2.wikitext, MONTHS[monthIndex]).slice(0, 40);
  if (!rows.length) return [];

  // One request for every poster and summary.
  const { query } = await wiki({
    action: 'query',
    titles: rows.map((r) => r.page).join('|'),
    prop: 'pageimages|description|extracts',
    piprop: 'thumbnail',
    pilicense: 'any', // film posters are non-free images; without this Wikipedia leaves them out
    pithumbsize: '600',
    exintro: '1',
    explaintext: '1',
    exsentences: '2',
    exlimit: 'max',
    redirects: '1',
  });
  // Map the page names we asked for to the pages Wikipedia answered with (after normalizing and redirects).
  const alias = new Map();
  for (const n of query.normalized || []) alias.set(n.from, n.to);
  for (const r of query.redirects || []) alias.set(r.from, r.to);
  const resolve = (name) => {
    let n = name;
    for (let i = 0; i < 3 && alias.has(n); i += 1) n = alias.get(n);
    return n;
  };
  const byTitle = new Map((query.pages || []).map((pg) => [pg.title, pg]));

  const monthShort = MONTHS[monthIndex].slice(0, 3);
  return rows
    .map((r) => {
      const pg = byTitle.get(resolve(r.page)) || byTitle.get(resolve(r.page.replace(/_/g, ' ')));
      if (!pg || pg.missing) return null;
      const date = r.day ? `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(r.day).padStart(2, '0')}` : null;
      return {
        id: `wiki_${pg.pageid}`,
        title: r.title,
        subtitle: r.day ? `In theatres · ${monthShort} ${r.day}` : `In theatres · ${MONTHS[monthIndex]}`,
        emoji: '🎟️',
        image: pg.thumbnail?.source || '',
        year,
        releaseDate: date,
        overview: (pg.extract || pg.description || '').replace(/\s+/g, ' ').trim(),
        detailsUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, '_'))}`,
        trailerUrl: youtubeSearch(`${r.title} ${year} official trailer`),
        showtimesUrl: `https://www.google.com/search?q=${encodeURIComponent(`${r.title} showtimes near me`)}`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => Boolean(b.image) - Boolean(a.image));
}

/** Films opening in US theatres this month (cached). Throws if Wikipedia can't be reached and nothing is cached. */
export async function nowShowing(now = new Date()) {
  const key = `${now.getFullYear()}-${now.getMonth()}`;
  if (!cache.has(key)) {
    // After a restart, start from the last list saved to disk instead of asking Wikipedia again.
    const disk = loadDisk();
    if (disk?.key === key && Array.isArray(disk.films)) cache.set(key, { at: disk.at, films: disk.films });
  }
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.films ? TTL_OK : TTL_FAIL)) {
    if (hit.films) return hit.films;
    throw hit.error;
  }
  try {
    const films = await fetchMonth(now.getFullYear(), now.getMonth());
    cache.set(key, { at: Date.now(), films });
    if (films.length) saveDisk(key, films);
    return films;
  } catch (error) {
    // Keep serving yesterday's list if we have one.
    if (hit?.films) return hit.films;
    cache.set(key, { at: Date.now(), error });
    throw error;
  }
}
