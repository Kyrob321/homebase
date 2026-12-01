// Find that scene: search every video Homebase has seen (today's lists plus the history archive)
// by title and description. When a description has chapter times ("2:15 The Dundies"), a match on
// that line jumps straight to that second. Runs on the phone, free, works offline once loaded.
import { e, img, ago, icon, toast, endCard } from '../ui.js';
import { get, muted } from '../store.js';
import { state } from '../data.js';
import { STRICT } from './watch.js';

let query = '';
let archive = null;
async function loadArchive() {
  if (archive) return archive;
  archive = [];
  try {
    const idx = await (await fetch('data/archive/index.json')).json();
    for (const m of (idx.months || []).slice(0, 12)) {
      try { archive.push(...((await (await fetch(`data/archive/${m}.json`)).json()).videos || [])); } catch {}
    }
  } catch { /* offline and never loaded: today's lists still work */ }
  return archive;
}

function allVideos() {
  const yt = state.youtube || {};
  const byId = new Map();
  const add = (v, channel) => { if (v?.id && !byId.has(v.id)) byId.set(v.id, { ...v, channel: v.channel || channel }); };
  for (const c of yt.channels || []) for (const v of c.videos || []) add(v, c.name);
  for (const g of yt.suggested || []) for (const v of g.videos || []) add(v, v.channel);
  for (const v of archive || []) add(v, v.channel);
  return [...byId.values()];
}

const toSecs = (s) => s.split(':').reduce((a, p) => a * 60 + (+p || 0), 0);
const clockOf = (t) => (t >= 3600 ? `${Math.floor(t / 3600)}:${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}` : `${Math.floor(t / 60)}`) + `:${String(t % 60).padStart(2, '0')}`;

export function search(q) {
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const y = get().youtube;
  const limit = STRICT[y.strictness] ?? STRICT.normal;
  const clean = y.clean ? y.words.map((w) => w.toLowerCase()) : [];
  const out = [];
  for (const v of allVideos()) {
    const text = `${v.title} ${v.desc || ''}`.toLowerCase();
    if ((y.hideShorts && v.short) || (v.flag != null && v.flag > limit) || clean.some((w) => text.includes(w)) || muted(v.title, v.desc)) continue;
    // Chapter lines like "2:15 The Dundies" or "12:03 - Dwight's fire drill"
    let best = null;
    for (const line of (v.desc || '').split('\n')) {
      const m = line.match(/(?:^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–:]?\s*(.+)/);
      if (m && words.every((w) => m[2].toLowerCase().includes(w))) { best = { t: toSecs(m[1]), label: m[2].trim() }; break; }
    }
    const inTitle = words.every((w) => v.title.toLowerCase().includes(w));
    const inAll = words.every((w) => text.includes(w));
    if (!best && !inAll) continue;
    out.push({ v, at: best, score: (best ? 3 : 0) + (inTitle ? 2 : 0) + (inAll ? 1 : 0) });
  }
  return out.sort((a, b) => b.score - a.score || String(b.v.date).localeCompare(String(a.v.date))).slice(0, 40);
}

export async function renderFind() {
  await loadArchive();
  const hits = query ? search(query) : [];
  const prompt = `Look through my Homebase history in the GitHub repo Kyrob321/homebase (archive/*.json) and find the video moment: "${query}". Give me the YouTube link with the exact time if you can.`;
  return `<a class="back" href="#/watch">${icon('back')} Watch</a><h1 class="page-title">Find that scene</h1>
    <form id="findForm" class="find"><input class="input" id="findQ" type="search" placeholder="Try “Dundies” or “fire drill”" value="${e(query)}" autocomplete="off"></form>
    ${!query ? `<div class="card pad muted small">Searches every video Homebase has seen from your creators and picks: titles, descriptions, and chapter times when a creator lists them. ${archive.length ? `${allVideos().length.toLocaleString()} videos to search.` : ''}</div>`
      : hits.length ? `<div class="card list">${hits.map(({ v, at }) => `<a class="row video" href="#/watch/${e(v.id)}${at ? `/${at.t}` : ''}">
          <div class="vthumb">${img(v.thumb || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, '', v.title)}${at ? `<span class="new-dot at">${clockOf(at.t)}</span>` : ''}</div>
          <div class="grow"><div class="title two">${e(v.title)}</div>
          <div class="muted tiny">${at ? `<b class="resume">Jumps to ${e(at.label.slice(0, 40))}</b> · ` : ''}${e([v.channel, ago(v.date)].filter(Boolean).join(' · '))}</div></div></a>`).join('')}</div>${endCard('matches')}`
      : `<div class="card pad small">No match in titles or descriptions for “${e(query)}”.</div>`}
    ${query ? `<div class="card pad small"><b>Ask your feed</b><p class="muted">For vaguer asks (“the bit where Gus does the voice”), paste this into a Claude Code session; Claude can read your whole Homebase history.</p><button class="btn ghost sm" data-askcopy="${e(prompt)}">Copy the question</button></div>` : ''}`;
}

export function mountFind(root, rerender) {
  const input = root.querySelector('#findQ');
  let t;
  input?.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => { query = input.value.trim(); await rerender(); const i = document.getElementById('findQ'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300);
  });
  root.querySelector('#findForm')?.addEventListener('submit', (ev) => { ev.preventDefault(); input.blur(); });
  if (!query) input?.focus();
  root.querySelector('[data-askcopy]')?.addEventListener('click', async (ev) => {
    try { await navigator.clipboard.writeText(ev.currentTarget.dataset.askcopy); toast('Copied. Paste it into Claude Code.'); } catch { toast("Couldn't copy"); }
  });
}
