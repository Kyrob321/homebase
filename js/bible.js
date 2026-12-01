// The Bible side of Homebase: offline text and study data, references, search, notes, church mode and the Sunday lock.
// No AI and no network once the Bible is saved: everything below reads files from this phone's cache.
import { get, set, idb } from './store.js';

const BASE = 'bible/';
export const CACHE = 'bible-v1';
const VER_KEY = 'homebase.bible.version';

// ---------- data files
const mem = new Map();
async function load(path) {
  if (mem.has(path)) return mem.get(path);
  const p = (async () => {
    const url = new URL(BASE + path, location.href).href;
    const hit = await caches.match(url).catch(() => null);
    const res = hit || await fetch(url);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    if (!hit) caches.open(CACHE).then((c) => c.put(url, res.clone())).catch(() => {});
    return res.json();
  })();
  mem.set(path, p);
  p.catch(() => mem.delete(path));
  return p;
}
export const books = () => load('books.json');
export const chapter = async (tr, b, c) => (await load(`${tr}/${b}.json`))[c - 1] || [];
export const bookText = (tr, b) => load(`${tr}/${b}.json`);
export const lex = (lang) => load(`lex/${lang}.json`);
export const xrefs = (b) => load(`xref/${b}.json`);
export const commentary = (b) => load(`mhc/${b}.json`);
export const credits = () => load('credits.json');

// ---------- saving the whole Bible for offline
export function savedVersion() { return localStorage.getItem(VER_KEY); }
export async function manifest() {
  const r = await fetch(BASE + 'manifest.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('manifest ' + r.status);
  return r.json();
}
export async function downloadAll(onProgress) {
  const m = await manifest();
  const c = await caches.open(CACHE);
  let done = 0;
  const queue = [...m.files];
  async function worker() {
    while (queue.length) {
      const f = queue.shift();
      const url = new URL(BASE + f, location.href).href;
      for (let tries = 0; ; tries++) {
        try {
          const res = await fetch(`${url}?dl=${m.version}`, { cache: tries ? 'reload' : 'default' }); // ?dl skips the offline copy
          if (!res.ok) throw new Error(res.status);
          await c.put(url, res);
          break;
        } catch (err) { if (tries >= 2) throw err; }
      }
      onProgress?.(++done / m.files.length);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  mem.clear();
  localStorage.setItem(VER_KEY, m.version);
  return m;
}
export async function savedBytes() {
  try { const e = await navigator.storage?.estimate?.(); return e?.usage || 0; } catch { return 0; }
}

// ---------- references
const ALIAS = {
  gen: 1, gn: 1, ge: 1, ex: 2, exo: 2, exod: 2, lev: 3, lv: 3, num: 4, nm: 4, nu: 4, deut: 5, dt: 5, deu: 5, josh: 6, jos: 6, jsh: 6,
  judg: 7, jdg: 7, jg: 7, ru: 8, rth: 8, sam: 9, sa: 9, kgs: 11, ki: 11, kg: 11, chr: 13, ch: 13, chron: 13, ezr: 15, neh: 16, ne: 16,
  est: 17, esth: 17, jb: 18, ps: 19, psa: 19, psalm: 19, pss: 19, psm: 19, pr: 20, prov: 20, prv: 20, pro: 20, ecc: 21, eccl: 21, ec: 21, qoh: 21,
  song: 22, sos: 22, ss: 22, sng: 22, cant: 22, songofsongs: 22, songsongs: 22, isa: 23, is: 23, jer: 24, jr: 24, lam: 25, la: 25, ezek: 26, eze: 26, ezk: 26,
  dan: 27, dn: 27, da: 27, hos: 28, ho: 28, jl: 29, joe: 29, am: 30, amo: 30, ob: 31, obad: 31, jon: 32, jnh: 32, mic: 33, mi: 33, nah: 34, na: 34,
  hab: 35, hb: 35, zeph: 36, zep: 36, zp: 36, hag: 37, hg: 37, zech: 38, zec: 38, zc: 38, mal: 39, ml: 39,
  mt: 40, mat: 40, matt: 40, mk: 41, mr: 41, mrk: 41, lk: 42, luk: 42, jn: 43, jhn: 43, joh: 43, ac: 44, act: 44, ro: 45, rom: 45, rm: 45,
  cor: 46, co: 46, gal: 48, ga: 48, eph: 49, ephes: 49, phil: 50, php: 50, pp: 50, col: 51, thess: 52, th: 52, thes: 52, tim: 54, ti: 54, tm: 54,
  tit: 56, phlm: 57, phm: 57, philem: 57, heb: 58, jas: 59, jm: 59, jam: 59, pet: 60, pe: 60, pt: 60, jud: 65, jd: 65, rev: 66, re: 66, rv: 66, revelations: 66,
};
const NUMBERED = { 9: 2, 11: 2, 13: 2, 46: 2, 52: 2, 54: 2, 60: 2, 62: 3 }; // first book of a numbered set -> how many
const JOHN_LETTERS = 62;

function findBook(numPrefix, word, list) {
  const w = word.replace(/[^a-z]/g, '');
  if (!w) return null;
  let id = null;
  if (numPrefix) {
    // "1 john" is a letter, not the gospel; "1 sam", "2 kgs", "1 cor"...
    if (/^(j|jn|jo|joh|john|jhn)$/.test(w)) id = JOHN_LETTERS;
    else {
      const named = list.findIndex((b, i) => /^\d/.test(b.n) && b.n.slice(2).toLowerCase().replace(/[^a-z]/g, '').startsWith(w)) + 1;
      id = named || ALIAS[w] || null;
    }
    if (!id || !NUMBERED[id] || numPrefix > NUMBERED[id]) return null;
    return id + numPrefix - 1;
  }
  if (ALIAS[w]) return ALIAS[w];
  const i = list.findIndex((b) => !/^\d/.test(b.n) && b.n.toLowerCase().replace(/[^a-z]/g, '').startsWith(w));
  return i >= 0 ? i + 1 : null;
}

// "jn316", "rom 8 28", "1 cor 13", "Ps 23:1-3", "song of solomon 2" -> { b, c, v, v2 } or null
export async function parseRef(input) {
  const list = await books();
  let s = String(input || '').toLowerCase().trim().replace(/[–—]/g, '-');
  let num = 0;
  const pre = s.match(/^(1|2|3|i{1,3}|first|second|third)\s*(?=[a-z])/);
  if (pre) { num = { 1: 1, 2: 2, 3: 3, i: 1, ii: 2, iii: 3, first: 1, second: 2, third: 3 }[pre[1]]; s = s.slice(pre[0].length); }
  const m = s.match(/^([a-z][a-z .]*?)\s*(\d+)?(?:\s*[:.\s]\s*(\d+))?(?:\s*-\s*(\d+))?\s*$/);
  if (!m) return null;
  const b = findBook(num, m[1].replace(/\bof\b/g, ''), list);
  if (!b) return null;
  const book = list[b - 1];
  let c = m[2] ? +m[2] : 1, v = m[3] ? +m[3] : 0;
  const v2 = m[4] ? +m[4] : 0;
  // one-chapter books (Jude, Philemon, Obadiah...): "jude 3" means verse 3
  if (book.c === 1 && m[2] && !m[3] && c > 1) { v = c; c = 1; }
  // "jn316": no separator, too big for a chapter -> split into chapter + verse
  else if (m[2] && !m[3] && c > book.c) {
    const d = m[2];
    let ok = null;
    for (let k = d.length - 1; k >= 1; k--) {
      const cc = +d.slice(0, k), vv = +d.slice(k);
      if (cc >= 1 && cc <= book.c && vv >= 1 && vv <= book.v[cc - 1]) { ok = [cc, vv]; break; }
    }
    if (!ok) return null;
    [c, v] = ok;
  }
  if (c < 1 || c > book.c) return null;
  if (v && v > book.v[c - 1]) v = book.v[c - 1];
  // "Matthew 5-7" is a range of chapters
  if (!v && v2 > c) return { b, c, v: 0, v2: 0, c2: Math.min(v2, book.c) };
  return { b, c, v, v2: v2 > v ? Math.min(v2, book.v[c - 1]) : 0 };
}
export async function refLabel(r, short = false) {
  const list = await books();
  const bk = list[r.b - 1];
  return `${short ? bk.a : bk.n} ${r.c}${r.c2 ? '-' + r.c2 : r.v ? ':' + r.v + (r.v2 ? '-' + r.v2 : '') : ''}`;
}
export const refHash = (r) => `#/bible/${r.b}/${r.c}${r.v ? '/' + r.v : ''}`;
export const plain = (t) => String(t || '').replace(/\{[HG]\d+\}/g, '');

// ---------- search (whole KJV, on the phone)
export async function search(q, limit = 300) {
  const raw = String(q || '').trim().toLowerCase();
  if (raw.length < 2) return { total: 0, hits: [] };
  const phrase = raw.match(/^"(.+)"$/)?.[1];
  const terms = phrase ? [] : raw.split(/\s+/).filter(Boolean);
  const list = await books();
  const all = await Promise.all(list.map((_, i) => bookText('kjv', i + 1)));
  const hits = [];
  let total = 0;
  const wordRe = terms.map((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'));
  all.forEach((chs, bi) => chs.forEach((vs, ci) => vs.forEach((t, vi) => {
    const p = plain(t);
    const l = p.toLowerCase();
    const ok = phrase ? l.includes(phrase) : wordRe.every((re) => re.test(l));
    if (!ok) return;
    total++;
    if (hits.length < limit) hits.push({ b: bi + 1, c: ci + 1, v: vi + 1, t: p });
  })));
  return { total, hits, terms: phrase ? [phrase] : terms };
}

// ---------- notes (on this phone only; Export makes a backup file)
const NOTES = 'bible.notes';
let notesCache = null;
export async function notes() {
  if (!notesCache) notesCache = (await idb.get('kv', NOTES).catch(() => null)) || {};
  return notesCache;
}
export async function setNote(key, text) {
  const n = await notes();
  const t = String(text || '').trim();
  if (t) n[key] = { t, at: Date.now(), ...(n[key]?.created ? { created: n[key].created } : { created: Date.now() }) };
  else delete n[key];
  await idb.put('kv', NOTES, n);
}
export const verseKey = (b, c, v) => `${b}.${c}.${v}`;
export const dayKey = (d = new Date()) => `day:${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export async function exportNotes() {
  const n = await notes();
  const list = await books();
  const lines = ['Homebase Bible notes', `Exported ${new Date().toLocaleString()}`, ''];
  const entries = Object.entries(n).sort((a, b) => (b[1].created || b[1].at) - (a[1].created || a[1].at));
  for (const [k, v] of entries) {
    if (k.startsWith('day:')) lines.push(`== Notes for ${k.slice(4)} ==`);
    else if (k.startsWith('carry:')) lines.push(`== To carry from ${k.slice(6)} ==`);
    else { const [b, c, vv] = k.split('.').map(Number); lines.push(`== ${list[b - 1]?.n} ${c}:${vv} ==`); }
    lines.push(v.t, '');
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
  const file = new File([blob], `homebase-bible-notes-${new Date().toISOString().slice(0, 10)}.txt`, { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Bible notes' }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- recent references (chips at the top)
const RECENT = 'homebase.bible.recent';
export const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) || []; } catch { return []; } };
export function addRecent(r) {
  const k = `${r.b}/${r.c}/${r.v || 0}`;
  const list = recent().filter((x) => `${x.b}/${x.c}/${x.v || 0}` !== k);
  list.unshift({ b: r.b, c: r.c, v: r.v || 0, at: Date.now() });
  localStorage.setItem(RECENT, JSON.stringify(list.slice(0, 8)));
}
const LAST = 'homebase.bible.last';
export const lastRead = () => { try { return JSON.parse(localStorage.getItem(LAST)); } catch { return null; } };
export const setLastRead = (r) => localStorage.setItem(LAST, JSON.stringify(r));

// ---------- church mode and the Sunday lock
const mins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
const today = () => dayKey().slice(4);
export function inServiceWindow(now = new Date()) {
  const b = get().bible;
  if (!b.lock || now.getDay() !== b.day) return false;
  const t = now.getHours() * 60 + now.getMinutes();
  return t >= mins(b.start) && t < mins(b.end);
}
export function lockActive(now = new Date()) {
  return inServiceWindow(now) && sessionStorage.getItem('homebase.bible.unlocked') !== today() && localStorage.getItem('homebase.bible.unlocked') !== today();
}
export function endLockEarly() {
  localStorage.setItem('homebase.bible.unlocked', today());
  set((s) => { s.bible.church = false; });
}
export function churchOn() { return get().bible.church || lockActive(); }
export function setChurch(on) {
  set((s) => { s.bible.church = on; });
  if (!on && lockActive()) endLockEarly();
}

let wake = null;
async function keepAwake(on) {
  try {
    if (on && !wake && document.visibilityState === 'visible' && 'wakeLock' in navigator) {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
    } else if (!on && wake) { await wake.release(); wake = null; }
  } catch { wake = null; }
}
// Applies church mode to the page (called on every render and settings change).
export function applyChurch() {
  const on = churchOn() && location.hash.startsWith('#/bible');
  const root = document.documentElement;
  root.classList.toggle('church', on);
  root.classList.toggle('locked', lockActive());
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta && on) meta.content = '#000000';
  keepAwake(on);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') applyChurch(); });

// "Lam 1:1-8; Psalm 137:1-4; Zech 1" -> list of refs (pieces that aren't references are skipped)
export async function parsePassage(text) {
  const out = [];
  let lastBook = null;
  for (let piece of String(text || '').split(/[;,]/).map((x) => x.trim()).filter(Boolean)) {
    if (/^\d+(:\d+)?(-\d+)?$/.test(piece) && lastBook) piece = `${lastBook} ${piece}`; // "John 3; 4" style
    const r = await parseRef(piece).catch(() => null);
    if (r) { out.push(r); lastBook = (await books())[r.b - 1].n; }
  }
  return out;
}
