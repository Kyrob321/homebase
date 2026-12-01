// New Life week: the Sunday brief, the five-day lead-up, the Monday recap, and every sermon by passage.
// Built from data/church.json (the church's own podcast feed). No AI: just dates, passages and your notes.
import { state } from '../data.js';
import { get } from '../store.js';
import { e, icon } from '../ui.js';
import * as B from '../bible.js';

const church = () => (state.church?.show ? state.church : null);
const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const fmtTime = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const mins = (d) => d.getHours() * 60 + d.getMinutes();
const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

// The most recent Sunday on or before `d` (local), as YYYY-MM-DD.
function lastSunday(d = new Date()) {
  const x = new Date(d); x.setDate(x.getDate() - x.getDay());
  return B.dayKey(x).slice(4);
}
const sameDay = (iso, ymd) => { const d = new Date(iso); return B.dayKey(d).slice(4) === ymd; };

// How many weeks in a row this series has run (newest first list).
function seriesWeek(list) {
  if (!list.length) return 0;
  let n = 0;
  for (const s of list) { if (s.series && s.series === list[0].series) n++; else break; }
  return n;
}

async function firstRef(passage) { return (await B.parsePassage(passage))[0] || null; }
const refLink = async (r, text) => `<a class="link" href="${B.refHash(r)}">${e(text || await B.refLabel(r))}</a>`;

// ---------- Home card: one at a time, depending on the day
export async function churchCard(now = new Date()) {
  const s = get().bible;
  const day = now.getDay();
  const c = church();
  const t = mins(now);
  // Sunday, before the service ends; or Saturday from 6 pm: the Sunday brief
  if ((day === s.day && t < hm(s.end)) || (day === (s.day + 6) % 7 && t >= 18 * 60)) return briefCard(c, s);
  if (!c) return '';
  // Monday: recap of Sunday
  if (day === (s.day + 1) % 7) return (await recapCard(c)) + (await leadupCard(c, now));
  // Tuesday to Saturday: the lead-up
  return leadupCard(c, now);
}

async function briefCard(c, s) {
  const list = c?.sermons || [];
  const last = list[0];
  const lastR = last ? await firstRef(last.passage) : null;
  const next = c?.next;
  const nextR = next ? await firstRef(next.passage) : null;
  const wk = seriesWeek(list);
  const open = nextR || lastR;
  return `<div class="card pad brief">
    <div class="brief-top"><span class="pill">Sunday</span><span class="muted small">New Life ${e(c?.campus || 'Gladstone')} · ${e(c?.service || 'Sunday 10:00').replace(/(\d+):(\d+)/, (m) => fmtTime(m))}</span></div>
    ${last?.series ? `<div class="brief-series">${e(last.series)}${wk > 1 ? ` <span class="muted">· week ${wk + 1}</span>` : ''}</div>` : ''}
    <div class="brief-rows">
      ${last ? `<div><span class="muted">Last week</span> ${lastR ? await refLink(lastR, last.passage) : e(last.passage)}</div>` : ''}
      ${next ? `<div><span class="muted">${next.guess ? 'Likely next' : 'This week'}</span> ${nextR ? await refLink(nextR, next.passage) : e(next.passage)} <span class="muted tiny">(from ${e(next.source)})</span></div>` : '<div class="muted small">This week\'s passage isn\'t posted yet.</div>'}
    </div>
    <div class="btnrow">${open ? `<a class="btn sm" href="${B.refHash(open)}">${icon('paper')} Open in church mode</a>` : `<a class="btn sm" href="#/bible">${icon('paper')} Open the Bible</a>`}<a class="btn ghost sm" href="#/bible/notes">Notes</a>${c?.live ? `<a class="btn ghost sm" href="${e(c.live)}" target="_blank" rel="noopener">Livestream</a>` : ''}</div>
  </div>`;
}

async function recapCard(c) {
  const sun = lastSunday();
  const sermon = c.sermons.find((x) => sameDay(x.date, sun));
  const notes = await B.notes();
  const dayNote = notes[`day:${sun}`]?.t || '';
  const carry = notes[`carry:${sun}`]?.t || '';
  const verseNotes = Object.entries(notes).filter(([k, v]) => /^\d+\.\d+\.\d+$/.test(k) && B.dayKey(new Date(v.created || v.at)).slice(4) === sun);
  if (!sermon && !dayNote && !verseNotes.length) return '';
  const r = sermon ? await firstRef(sermon.passage) : null;
  return `<div class="card pad brief">
    <div class="brief-top"><span class="pill">Monday</span><span class="muted small">From Sunday</span></div>
    ${sermon ? `<div class="brief-series">${r ? await refLink(r, sermon.passage) : e(sermon.passage)}</div><div class="muted small">${e(sermon.pastor)}${sermon.series ? ` · ${e(sermon.series)}` : ''}</div>` : ''}
    ${carry ? `<p class="carry">“${e(carry)}”</p>` : ''}
    ${dayNote ? `<p class="small recap-note">${e(dayNote.slice(0, 220))}${dayNote.length > 220 ? '…' : ''}</p>` : ''}
    <div class="btnrow"><a class="btn ghost sm" href="#/bible/notes">${verseNotes.length + (dayNote ? 1 : 0)} note${verseNotes.length + (dayNote ? 1 : 0) === 1 ? '' : 's'}</a>${sermon?.audio ? `<a class="btn ghost sm" href="${e(sermon.link || sermon.audio)}" target="_blank" rel="noopener">Listen again</a>` : ''}</div>
  </div>`;
}

// Five short readings that build to Sunday's passage.
export async function leadupPlan(c) {
  const next = c?.next;
  const r = next ? await firstRef(next.passage) : null;
  if (!r) return null;
  const list = await B.books();
  const bk = list[r.b - 1];
  const prev = r.c > 1 ? { b: r.b, c: r.c - 1 } : null;
  let xr = null;
  try { const x = (await B.xrefs(r.b))[`${r.c}.${r.v || 1}`]?.[0]; if (x) xr = { b: x[0], c: x[1], v: x[2] }; } catch { /* not saved */ }
  return { target: r, passage: next.passage, guess: !!next.guess, days: [
    { what: prev ? `The backstory: ${bk.n} ${prev.c}` : `Where ${bk.n} begins`, ref: prev || { b: r.b, c: 1 }, how: prev ? 'Read the chapter before Sunday\'s passage.' : 'Read the opening chapter.' },
    { what: `Read ${next.passage} once through`, ref: r, how: 'Slowly, start to finish. Note anything that puzzles you.' },
    { what: xr ? `How it connects: ${await B.refLabel(xr, true)}` : 'How it connects', ref: xr || r, how: 'Follow a cross-reference from the first verse (tap a verse number → Cross-refs).' },
    { what: 'Matthew Henry on it', ref: r, how: 'Tap Matthew Henry under the chapter.' },
    { what: 'The key words', ref: r, how: 'Read it again and tap the big words for their Greek or Hebrew.' },
  ] };
}
async function leadupCard(c, now) {
  const plan = await leadupPlan(c);
  if (!plan) return '';
  const s = get().bible;
  const idx = Math.min(4, Math.max(0, ((now.getDay() - s.day + 7) % 7) - 1)); // Mon=day 1 ... Fri/Sat=day 5
  const d = plan.days[idx];
  return `<a class="card row nav-row leadup" href="${B.refHash(d.ref)}"><span class="nav-ic">${icon('paper')}</span><div class="grow"><div class="muted tiny">Before Sunday · day ${idx + 1} of 5${plan.guess ? ` · likely ${e(plan.passage)}` : ` · ${e(plan.passage)}`}</div><div>${e(d.what)}</div><div class="muted tiny">${e(d.how)}</div></div>${icon('chevron')}</a>`;
}

// ---------- every sermon by passage
export function sermonsFor(b, c) {
  const list = church()?.sermons || [];
  return list.filter((s) => s._refs?.some((r) => r.b === b && c >= r.c && c <= (r.c2 || r.c)));
}
// parse every passage once (cheap) so the reader can say "New Life preached on this chapter"
export async function indexSermons() {
  const list = church()?.sermons || [];
  await Promise.all(list.map(async (s) => { if (!s._refs) s._refs = await B.parsePassage(s.passage).catch(() => []); }));
  return list;
}

let filter = '';
export async function renderSermons() {
  const c = church();
  if (!c) return `<a class="back" href="#/bible">${icon('back')} Bible</a><h1 class="page-title">New Life sermons</h1><div class="card pad"><p class="muted">The sermon list comes with the next sync. Open Homebase once with signal.</p></div>`;
  const list = await indexSermons();
  const booksList = await B.books().catch(() => []);
  const q = filter.trim().toLowerCase();
  const shown = q ? list.filter((s) => `${s.passage} ${s.series} ${s.pastor} ${s._refs.map((r) => booksList[r.b - 1]?.n).join(' ')}`.toLowerCase().includes(q)) : list;
  const row = (s) => {
    const r = s._refs[0];
    return `<div class="row sermon"><div class="grow"><a class="title" href="${r ? B.refHash(r) : '#/bible'}">${e(s.passage)}</a><div class="muted tiny">${e(fmtDate(s.date))}${s.pastor ? ` · ${e(s.pastor)}` : ''}${s.series ? ` · ${e(s.series)}` : ''}</div></div>${s.link ? `<a class="iconbtn" href="${e(s.link)}" target="_blank" rel="noopener" aria-label="Listen or open the talk sheet (uses data)">${icon('headphones')}</a>` : ''}</div>`;
  };
  return `<a class="back" href="#/bible">${icon('back')} Bible</a>
    <h1 class="page-title">New Life sermons</h1>
    <p class="muted small">${list.length} sermons at ${e(c.campus)}, newest first. Tap a passage to read it; the headphones open the church's page for audio and the talk sheet (uses data).</p>
    <form id="sermonF" class="jump" autocomplete="off"><span class="jump-ic">${icon('search')}</span><input class="input" id="sermonIn" value="${e(filter)}" placeholder="A book, series or pastor, like Romans"></form>
    ${shown.length ? `<div class="card list">${shown.map(row).join('')}</div>` : '<p class="muted">No sermons match.</p>'}`;
}
export function mountSermons(root, rerender) {
  const inp = root.querySelector('#sermonIn');
  let t = 0;
  inp?.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { filter = inp.value; const pos = inp.selectionStart; rerender().then?.(() => { const n = document.querySelector('#sermonIn'); n?.focus(); n?.setSelectionRange(pos, pos); }); }, 250); });
  root.querySelector('#sermonF')?.addEventListener('submit', (ev) => ev.preventDefault());
}
