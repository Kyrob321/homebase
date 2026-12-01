// Bible pages: home (jump, books, church mode), the chapter reader, search, notes.
import { get, set } from '../store.js';
import { e, icon, toast } from '../ui.js';
import * as B from '../bible.js';
import { sermonsFor, indexSermons } from './church.js';

const sizeVar = () => `--bsize:${get().bible.size}px`;
const NT = 40;

// ---------- small bottom sheet
function sheet(html, mount) {
  closeSheet();
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="sheet-grab"></div><button class="iconbtn sheet-x" aria-label="Close">${icon('bird')}</button><div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(bg);
  requestAnimationFrame(() => bg.classList.add('in'));
  bg.addEventListener('click', (ev) => { if (ev.target === bg || ev.target.closest('.sheet-x')) closeSheet(); });
  mount?.(bg.querySelector('.sheet-body'));
  return bg;
}
export function closeSheet() { document.querySelectorAll('.sheet-bg').forEach((x) => x.remove()); }
addEventListener('hashchange', closeSheet);

const lockBanner = () => (B.lockActive() ? `<div class="lockbar">${icon('lock')}<span>Sunday lock until ${e(fmtTime(get().bible.end))}. Only the Bible and notes open.</span><button class="link" data-endlock>End now</button></div>` : '');
const fmtTime = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };

function wireCommon(root, rerender) {
  root.querySelector('[data-endlock]')?.addEventListener('click', () => { B.endLockEarly(); toast('Sunday lock off for today'); rerender(); });
  root.querySelectorAll('[data-church]').forEach((b) => b.addEventListener('click', () => { B.setChurch(!B.churchOn()); B.applyChurch(); rerender(); }));
}

// ---------- home
export async function renderBible() {
  let list;
  try { list = await B.books(); } catch { return downloadOnly(); }
  const saved = B.savedVersion();
  const last = B.lastRead();
  const recent = B.recent();
  const labels = await Promise.all(recent.map((r) => B.refLabel(r, true)));
  const s = get().bible;
  const bookBtn = (b, i) => `<button class="bk" data-book="${i + 1}">${e(b.a)}</button>`;
  return `${lockBanner()}
    <div class="bib-head"><h1 class="page-title">Bible</h1><button class="btn ${B.churchOn() ? '' : 'ghost'} sm" data-church>${B.churchOn() ? 'Leave church mode' : 'Church mode'}</button></div>
    <form id="jump" class="jump" autocomplete="off"><span class="jump-ic">${icon('search')}</span><input class="input" id="jumpIn" enterkeyhint="go" autocapitalize="off" spellcheck="false" placeholder="jn316, rom 8 28, or search words"></form>
    ${recent.length ? `<div class="chips">${recent.map((r, i) => `<a class="chip" href="${B.refHash(r)}">${e(labels[i])}</a>`).join('')}</div>` : ''}
    ${saved ? '' : `<div class="card pad dl-card" id="dlCard"><b>Save the Bible to this phone</b><p class="muted small">KJV with Strong's Greek and Hebrew, BSB and WEB to compare, cross-references and Matthew Henry. About 7 MB, once. Do it on Wi-Fi; after that it never uses data.</p><button class="btn" id="dlBtn">${icon('download')} Save for offline</button><div class="bar" hidden><i></i></div></div>`}
    ${last ? `<a class="card row nav-row" href="${B.refHash(last)}"><span class="nav-ic">${icon('paper')}</span><div class="grow"><div>Continue reading</div><div class="muted tiny">${e(await B.refLabel(last))}</div></div>${icon('chevron')}</a>` : ''}
    <div class="card list">
      <a class="row nav-row" href="#/bible/notes"><span class="nav-ic">${icon('bookmark')}</span><div class="grow"><div>Notes</div><div class="muted tiny">Today's sermon notes and notes on verses</div></div>${icon('chevron')}</a>
      <a class="row nav-row" href="#/bible/sermons"><span class="nav-ic">${icon('headphones')}</span><div class="grow"><div>New Life sermons</div><div class="muted tiny">Every Gladstone sermon by passage</div></div>${icon('chevron')}</a>
      <a class="row nav-row" href="#/bible/search"><span class="nav-ic">${icon('search')}</span><div class="grow"><div>Search the Bible</div><div class="muted tiny">Words, "a phrase", or a Strong's number like G25</div></div>${icon('chevron')}</a>
    </div>
    <h2 class="bk-h">Old Testament</h2><div class="books">${list.slice(0, NT - 1).map(bookBtn).join('')}</div>
    <h2 class="bk-h">New Testament</h2><div class="books">${list.slice(NT - 1).map((b, i) => bookBtn(b, i + NT - 1)).join('')}</div>
    <h2>Sunday</h2>
    <div class="card list">
      <label class="row"><div class="grow"><div>Sunday lock</div><div class="muted tiny">Church mode turns on by itself, and the feed, videos and games stay hidden</div></div><span class="sw"><input type="checkbox" id="lockOn" ${s.lock ? 'checked' : ''}><i></i></span></label>
      <div class="row"><div class="grow">From</div><input type="time" class="input sm" id="lockStart" value="${e(s.start)}"></div>
      <div class="row"><div class="grow">Until</div><input type="time" class="input sm" id="lockEnd" value="${e(s.end)}"></div>
      <div class="row"><div class="grow">Text size</div><div class="seg" id="sizeSeg">${[17, 20, 23, 26].map((n) => `<button data-size="${n}" class="${s.size === n ? 'on' : ''}" style="font-size:${n - 4}px">A</button>`).join('')}</div></div>
    </div>
    <p class="muted tiny">To silence the rest of your iPhone too: Settings → Focus → + → Custom, name it Church, then Add Schedule for Sunday ${e(fmtTime(s.start))}–${e(fmtTime(s.end))}.</p>
    ${saved ? `<p class="muted tiny">Saved on this phone for offline (version ${e(saved)}). <button class="link tiny" id="dlBtn">Check for an update</button></p><div class="bar" hidden><i></i></div>` : ''}
    <p class="muted tiny" id="credits"></p>`;
}

function downloadOnly() {
  return `<h1 class="page-title">Bible</h1><div class="card pad"><b>The Bible isn't on this phone yet</b><p class="muted small">Connect once (Wi-Fi is best) and open this page again to save it for offline.</p></div>`;
}

export function mountBible(root, rerender) {
  wireCommon(root, rerender);
  const form = root.querySelector('#jump');
  form?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const q = root.querySelector('#jumpIn').value.trim();
    if (!q) return;
    const r = await B.parseRef(q).catch(() => null);
    if (r) { B.addRecent(r); location.hash = B.refHash(r); } else location.hash = `#/bible/search/${encodeURIComponent(q)}`;
  });
  root.querySelectorAll('[data-book]').forEach((b) => b.addEventListener('click', async () => {
    const id = +b.dataset.book;
    const bk = (await B.books())[id - 1];
    if (bk.c === 1) { location.hash = `#/bible/${id}/1`; return; }
    sheet(`<h3 class="sheet-t">${e(bk.n)}</h3><div class="chgrid">${Array.from({ length: bk.c }, (_, i) => `<a class="ch" href="#/bible/${id}/${i + 1}">${i + 1}</a>`).join('')}</div>`);
  }));
  const dl = root.querySelector('#dlBtn');
  dl?.addEventListener('click', async () => {
    if (!navigator.onLine) return toast("You're offline. Try again on Wi-Fi.");
    const bar = root.querySelector('.bar');
    bar.hidden = false; dl.disabled = true;
    try {
      if (B.savedVersion()) {
        const m = await B.manifest();
        if (m.version === B.savedVersion()) { toast('Already up to date'); bar.hidden = true; dl.disabled = false; return; }
      }
      await B.downloadAll((p) => { bar.firstElementChild.style.width = `${Math.round(p * 100)}%`; });
      toast('The Bible is saved on this phone');
      rerender();
    } catch (err) { toast(`Couldn't finish: ${err.message}. Try again.`); dl.disabled = false; }
  });
  const lockOn = root.querySelector('#lockOn');
  lockOn?.addEventListener('change', () => { set((s) => { s.bible.lock = lockOn.checked; }); B.applyChurch(); });
  for (const [id, k] of [['#lockStart', 'start'], ['#lockEnd', 'end']]) {
    const el = root.querySelector(id);
    el?.addEventListener('change', () => { if (/^\d\d:\d\d$/.test(el.value)) set((s) => { s.bible[k] = el.value; }); });
  }
  root.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => { set((s) => { s.bible.size = +b.dataset.size; }); rerender(); }));
  B.credits().then((c) => { const el = root.querySelector('#credits'); if (el) el.textContent = Object.values(c).join(' '); }).catch(() => {});
}

// ---------- reader
function verseHtml(text, v, hasNote) {
  // "In the beginning{H7225} God{H430}" -> tappable words carrying their Strong's numbers
  const parts = [];
  const re = /((?:\{[HG]\d+\})+)/g;
  let lastIdx = 0, m;
  while ((m = re.exec(text))) {
    const seg = text.slice(lastIdx, m.index);
    const nums = m[1].match(/[HG]\d+/g).join(' ');
    const lead = seg.match(/^\s*/)[0];
    const words = seg.slice(lead.length);
    parts.push(e(lead) + (words ? `<span class="w" data-s="${nums}">${e(words)}</span>` : ''));
    lastIdx = m.index + m[0].length;
  }
  parts.push(e(text.slice(lastIdx)));
  return `<p class="vs${hasNote ? ' noted' : ''}" id="v${v}" data-v="${v}"><button class="vn" aria-label="Verse ${v}">${v}</button> ${parts.join('')}</p>`;
}

export async function renderChapter(b, c, v) {
  let list, verses, mhc;
  try { [list, verses] = await Promise.all([B.books(), B.chapter('kjv', b, c)]); } catch { return downloadOnly(); }
  const bk = list[b - 1];
  if (!bk || !verses.length) return `<p class="muted">That chapter isn't here.</p><a class="back" href="#/bible">${icon('back')} Bible</a>`;
  try { mhc = (await B.commentary(b)).ch[c - 1]; } catch { mhc = null; }
  const notes = await B.notes();
  B.setLastRead({ b, c, v: 0 });
  await indexSermons().catch(() => []);
  const preached = sermonsFor(b, c);
  const prev = c > 1 ? `#/bible/${b}/${c - 1}` : b > 1 ? `#/bible/${b - 1}/${list[b - 2].c}` : '';
  const next = c < bk.c ? `#/bible/${b}/${c + 1}` : b < 66 ? `#/bible/${b + 1}/1` : '';
  return `${lockBanner()}
    <div class="rd-top"><a class="back" href="#/bible">${icon('back')} Bible</a><button class="rd-title" id="pick">${e(bk.n)} ${c} ${icon('down')}</button><button class="iconbtn" data-church aria-label="${B.churchOn() ? 'Leave church mode' : 'Church mode'}">${icon(B.churchOn() ? 'sun' : 'moon')}</button></div>
    ${mhc?.outline?.length ? `<p class="outline">${mhc.outline.map(e).join(' · ')}</p>` : ''}
    ${preached.length ? `<p class="preached">${icon('headphones')} New Life preached on this: ${preached.slice(0, 3).map((x) => `<a href="${e(x.link)}" target="_blank" rel="noopener">${e(x.passage)}, ${e(new Date(x.date).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }))}</a>`).join(' · ')}</p>` : ''}
    <article class="reader" style="${sizeVar()}" data-b="${b}" data-c="${c}" data-target="${v || ''}">
      ${verses.map((t, i) => verseHtml(t, i + 1, !!notes[B.verseKey(b, c, i + 1)])).join('')}
    </article>
    <div class="rd-nav">${prev ? `<a class="btn ghost" href="${prev}">${icon('back')} Previous</a>` : '<span></span>'}<button class="btn ghost" id="mhcBtn">Matthew Henry</button>${next ? `<a class="btn ghost" href="${next}">Next ${icon('chevron')}</a>` : '<span></span>'}</div>
    <p class="muted tiny center rd-help">Tap a word for its Greek or Hebrew. Tap a verse number for notes, cross-references and commentary. Press and hold a verse to compare translations.</p>`;
}

export function mountChapter(root, rerender) {
  wireCommon(root, rerender);
  const art = root.querySelector('.reader');
  if (!art) return;
  const b = +art.dataset.b, c = +art.dataset.c;
  const target = +art.dataset.target;
  if (target) {
    const el = art.querySelector(`#v${target}`);
    if (el) { el.classList.add('hl'); requestAnimationFrame(() => el.scrollIntoView({ block: 'center' })); B.addRecent({ b, c, v: target }); }
  }
  root.querySelector('#pick')?.addEventListener('click', async () => {
    const bk = (await B.books())[b - 1];
    sheet(`<h3 class="sheet-t">${e(bk.n)}</h3><div class="chgrid">${Array.from({ length: bk.c }, (_, i) => `<a class="ch${i + 1 === c ? ' on' : ''}" href="#/bible/${b}/${i + 1}">${i + 1}</a>`).join('')}</div><a class="link" href="#/bible">All books</a>`);
  });
  root.querySelector('#mhcBtn')?.addEventListener('click', () => chapterCommentary(b, c));

  let pressT = 0, pressXY = null, pressed = false;
  art.addEventListener('pointerdown', (ev) => {
    const p = ev.target.closest('.vs'); if (!p) return;
    pressed = false; pressXY = [ev.clientX, ev.clientY];
    clearTimeout(pressT);
    pressT = setTimeout(() => { pressed = true; navigator.vibrate?.(10); verseSheet(b, c, +p.dataset.v, 'compare', rerender); }, 500);
  });
  const cancel = () => clearTimeout(pressT);
  art.addEventListener('pointerup', cancel);
  art.addEventListener('pointercancel', cancel);
  art.addEventListener('pointermove', (ev) => { if (pressXY && Math.hypot(ev.clientX - pressXY[0], ev.clientY - pressXY[1]) > 10) cancel(); });
  art.addEventListener('contextmenu', (ev) => ev.preventDefault());
  art.addEventListener('click', (ev) => {
    if (pressed) { pressed = false; ev.preventDefault(); return; }
    const vn = ev.target.closest('.vn');
    if (vn) return verseSheet(b, c, +vn.closest('.vs').dataset.v, 'note', rerender);
    const w = ev.target.closest('.w');
    if (w) return wordSheet(w.dataset.s.split(' '), w.textContent);
  });
}

// ---------- word study (Strong's)
async function wordSheet(nums, word) {
  const out = [];
  for (const n of nums) {
    const lang = n[0] === 'G' ? 'g' : 'h';
    let d = null;
    try { d = (await B.lex(lang))[+n.slice(1)]; } catch { /* not saved */ }
    if (!d) { out.push(`<div class="lexe"><b>${e(n)}</b><p class="muted small">Not in the dictionary on this phone.</p></div>`); continue; }
    const [lemma, translit, def, kjv, deriv] = d;
    out.push(`<div class="lexe">
      <div class="lemma" lang="${lang === 'g' ? 'el' : 'he'}">${e(lemma)}</div>
      <div class="xlit">${e(translit)} <span class="muted">· ${e(n)} · ${lang === 'g' ? 'Greek' : 'Hebrew'}</span></div>
      ${def ? `<p><b>Meaning:</b> ${e(def)}</p>` : ''}
      ${kjv ? `<p class="muted small"><b>KJV translates it:</b> ${e(kjv)}</p>` : ''}
      ${deriv ? `<p class="muted small"><b>Origin:</b> ${e(deriv)}</p>` : ''}
      <a class="link" href="#/bible/search/${n}">Every verse with ${e(n)}</a>
    </div>`);
  }
  sheet(`<h3 class="sheet-t">“${e(word.trim())}”</h3>${out.join('')}<p class="muted tiny">Strong's dictionary from Open Scriptures (CC BY-SA).</p>`);
}

// ---------- one verse: note, compare, cross-references, commentary
const TABS = [['note', 'Note'], ['compare', 'Compare'], ['xref', 'Cross-refs'], ['mhc', 'Commentary']];
async function verseSheet(b, c, v, tab, rerender) {
  const label = await B.refLabel({ b, c, v });
  const bg = sheet(`<h3 class="sheet-t">${e(label)}</h3><div class="seg vtabs">${TABS.map(([k, l]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div class="vpane"></div>`);
  const body = bg.querySelector('.sheet-body');
  const pane = body.querySelector('.vpane');
  const show = async (k) => {
    body.querySelectorAll('.vtabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === k));
    pane.innerHTML = '<p class="muted small">…</p>';
    pane.innerHTML = await PANES[k](b, c, v, label);
    if (k === 'note') {
      const ta = pane.querySelector('textarea');
      let t = 0;
      ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => { await B.setNote(B.verseKey(b, c, v), ta.value); document.getElementById(`v${v}`)?.classList.toggle('noted', !!ta.value.trim()); }, 400); });
      ta.addEventListener('blur', async () => { await B.setNote(B.verseKey(b, c, v), ta.value); document.getElementById(`v${v}`)?.classList.toggle('noted', !!ta.value.trim()); });
    }
  };
  body.querySelectorAll('.vtabs button').forEach((x) => x.addEventListener('click', () => show(x.dataset.tab)));
  show(tab);
}

const PANES = {
  async note(b, c, v) {
    const n = (await B.notes())[B.verseKey(b, c, v)];
    return `<textarea class="input note-ta" rows="5" placeholder="What stood out? It saves as you type.">${e(n?.t || '')}</textarea><p class="muted tiny">Saved on this phone only. Back it up from Notes → Export.</p>`;
  },
  async compare(b, c, v, label) {
    const [k, bs, w] = await Promise.all(['kjv', 'bsb', 'web'].map((t) => B.chapter(t, b, c).then((x) => x[v - 1] || '').catch(() => '')));
    const row = (n, t) => `<div class="cmp"><b>${n}</b><p>${t ? e(B.plain(t)) : '<span class="muted">Not in this translation.</span>'}</p></div>`;
    const q = encodeURIComponent(label);
    return `${row('KJV', k)}${row('BSB', bs)}${row('WEB', w)}
      <p class="muted tiny">Pastor reading from another version? These open the web and use data: <a class="link tiny" target="_blank" rel="noopener" href="https://www.biblegateway.com/passage/?search=${q}&version=NIV">NIV</a> · <a class="link tiny" target="_blank" rel="noopener" href="https://www.biblegateway.com/passage/?search=${q}&version=ESV">ESV</a> · <a class="link tiny" target="_blank" rel="noopener" href="https://www.biblegateway.com/passage/?search=${q}&version=NLT">NLT</a></p>`;
  },
  async xref(b, c, v) {
    let refs = [];
    try { refs = (await B.xrefs(b))[`${c}.${v}`] || []; } catch { return '<p class="muted small">Cross-references aren\'t saved on this phone yet.</p>'; }
    if (!refs.length) return '<p class="muted small">No cross-references for this verse.</p>';
    const rows = await Promise.all(refs.map(async ([rb, rc, rv, rv2]) => {
      const lbl = await B.refLabel({ b: rb, c: rc, v: rv, v2: rv2 !== rv ? rv2 : 0 }, true);
      const t = await B.chapter('kjv', rb, rc).then((x) => B.plain(x[rv - 1])).catch(() => '');
      return `<a class="xr" href="#/bible/${rb}/${rc}/${rv}"><b>${e(lbl)}</b><span>${e(t)}</span></a>`;
    }));
    return rows.join('') + '<p class="muted tiny">Cross-references from OpenBible.info (CC BY), most helpful first.</p>';
  },
  async mhc(b, c, v) {
    let ch;
    try { ch = (await B.commentary(b)).ch[c - 1]; } catch { return '<p class="muted small">Commentary isn\'t saved on this phone yet.</p>'; }
    if (!ch?.s?.length) return '<p class="muted small">No commentary for this chapter.</p>';
    const sec = ch.s.find(([lbl]) => covers(lbl, v)) || ch.s[0];
    return mhcSection(sec) + `<button class="link" data-allmhc>The whole chapter</button>`;
  },
};
// "Verses 1–8", "Verse 3", "Verses 1, 2" -> does it include v?
function covers(lbl, v) {
  const nums = (lbl.match(/\d+/g) || []).map(Number);
  if (!nums.length) return false;
  if (/[–-]/.test(lbl) && nums.length >= 2) return v >= nums[0] && v <= nums[nums.length - 1];
  return nums.includes(v);
}
const mhcSection = ([lbl, text]) => `<div class="mhc">${lbl ? `<b>${e(lbl)}</b>` : ''}${text.split('\n\n').map((p) => `<p>${e(p)}</p>`).join('')}</div>`;
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-allmhc]');
  if (!a) return;
  const art = document.querySelector('.reader');
  if (art) chapterCommentary(+art.dataset.b, +art.dataset.c);
});
async function chapterCommentary(b, c) {
  let ch, label;
  try { ch = (await B.commentary(b)).ch[c - 1]; label = await B.refLabel({ b, c }); } catch { return toast('Commentary isn\'t saved on this phone yet'); }
  sheet(`<h3 class="sheet-t">Matthew Henry on ${e(label)}</h3>${ch?.outline?.length ? `<ul class="mhc-out">${ch.outline.map((o) => `<li>${e(o)}</li>`).join('')}</ul>` : ''}${(ch?.s || []).map(mhcSection).join('') || '<p class="muted">No commentary for this chapter.</p>'}<p class="muted tiny">Matthew Henry's Concise Commentary (public domain).</p>`);
}

// ---------- search
let lastQuery = '';
export async function renderSearch(q) {
  q = q ?? lastQuery;
  lastQuery = q;
  let res = null;
  const strongs = /^[GH]\d+$/i.test(q.trim()) ? q.trim().toUpperCase() : '';
  try { res = q ? (strongs ? await searchStrongs(strongs) : await B.search(q)) : null; } catch { return downloadOnly(); }
  const mark = (t) => {
    let h = e(t);
    for (const term of res?.terms || []) if (term.length > 1) h = h.replace(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>');
    return h;
  };
  const list = res ? await Promise.all(res.hits.map(async (h) => `<a class="row xr" href="#/bible/${h.b}/${h.c}/${h.v}"><b>${e(await B.refLabel(h, true))}</b><span>${mark(h.t)}</span></a>`)) : [];
  return `${lockBanner()}<a class="back" href="#/bible">${icon('back')} Bible</a>
    <h1 class="page-title">Search</h1>
    <form id="sform" class="jump" autocomplete="off"><span class="jump-ic">${icon('search')}</span><input class="input" id="sIn" enterkeyhint="search" autocapitalize="off" spellcheck="false" value="${e(q)}" placeholder='Words, "a phrase", or G25'></form>
    ${res ? `<p class="muted small">${res.total ? `${res.total.toLocaleString()} verse${res.total === 1 ? '' : 's'}${strongs ? ` with ${strongs}` : ''}${res.total > res.hits.length ? `, showing the first ${res.hits.length}` : ''}` : 'Nothing found.'}</p>` : '<p class="muted small">Searches the whole KJV on this phone. Type a reference like "jn 3 16" to jump there.</p>'}
    ${list.length ? `<div class="card list">${list.join('')}</div>` : ''}`;
}
async function searchStrongs(num) {
  const list = await B.books();
  const all = await Promise.all(list.map((_, i) => B.bookText('kjv', i + 1)));
  const tag = `{${num}}`;
  const hits = [];
  let total = 0;
  const words = new Set();
  all.forEach((chs, bi) => chs.forEach((vs, ci) => vs.forEach((t, vi) => {
    if (!t.includes(tag)) return;
    total++;
    const re = new RegExp(`([^{}]*?)\\{${num}\\}`, 'g'); let m;
    while ((m = re.exec(t))) { const w = m[1].replace(/\{[^}]*\}/g, '').trim().split(/\s+/).slice(-2).join(' ').replace(/[^\w' -]/g, ''); if (w) words.add(w.toLowerCase()); }
    if (hits.length < 300) hits.push({ b: bi + 1, c: ci + 1, v: vi + 1, t: B.plain(t) });
  })));
  return { total, hits, terms: [...words].sort((a, b) => b.length - a.length).slice(0, 12) };
}
export function mountSearch(root) {
  wireCommon(root, () => {});
  const f = root.querySelector('#sform');
  f?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const q = root.querySelector('#sIn').value.trim();
    if (!q) return;
    if (!/^[GH]\d+$/i.test(q)) {
      const r = await B.parseRef(q).catch(() => null);
      if (r && /\d/.test(q)) { B.addRecent(r); location.hash = B.refHash(r); return; }
    }
    location.hash = `#/bible/search/${encodeURIComponent(q)}`;
  });
  if (!lastQuery) root.querySelector('#sIn')?.focus();
}

// ---------- notes
export async function renderNotes() {
  const n = await B.notes();
  const todayK = B.dayKey();
  let list = [];
  try { list = await B.books(); } catch { /* not saved yet */ }
  const verseNotes = Object.entries(n).filter(([k]) => /^\d+\.\d+\.\d+$/.test(k)).sort((a, b) => b[1].at - a[1].at);
  const days = Object.entries(n).filter(([k]) => k.startsWith('day:') && k !== todayK).sort((a, b) => b[0].localeCompare(a[0]));
  const vRow = ([k, v]) => { const [b, c, vv] = k.split('.').map(Number); return `<a class="row xr" href="#/bible/${b}/${c}/${vv}"><b>${e(list[b - 1]?.a || '')} ${c}:${vv}</b><span>${e(v.t)}</span></a>`; };
  const dRow = ([k, v]) => `<details class="row dnote"><summary><b>${e(new Date(k.slice(4) + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}</b> <span class="muted">${e(v.t.slice(0, 60))}</span></summary><p>${e(v.t)}</p></details>`;
  return `${lockBanner()}<a class="back" href="#/bible">${icon('back')} Bible</a>
    <h1 class="page-title">Notes</h1>
    <div class="card pad"><b>Today</b><textarea class="input note-ta" id="dayNote" rows="7" placeholder="Sermon notes. Saves as you type.">${e(n[todayK]?.t || '')}</textarea>
      <input class="input" id="carryIn" maxlength="140" value="${e(n['carry:' + todayK.slice(4)]?.t || '')}" placeholder="One line to carry into the week (shows on Monday)"></div>
    ${verseNotes.length ? `<h2>On verses</h2><div class="card list">${verseNotes.map(vRow).join('')}</div>` : ''}
    ${days.length ? `<h2>Earlier days</h2><div class="card list">${days.map(dRow).join('')}</div>` : ''}
    <button class="btn ghost" id="exportBtn">${icon('download')} Export notes</button>
    <p class="muted tiny">Notes stay on this phone. Export saves a copy to Files or iCloud Drive.</p>`;
}
export function mountNotes(root) {
  wireCommon(root, () => {});
  const ta = root.querySelector('#dayNote');
  let t = 0;
  ta?.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => B.setNote(B.dayKey(), ta.value), 400); });
  ta?.addEventListener('blur', () => B.setNote(B.dayKey(), ta.value));
  const carry = root.querySelector('#carryIn');
  let t2 = 0;
  carry?.addEventListener('input', () => { clearTimeout(t2); t2 = setTimeout(() => B.setNote('carry:' + B.dayKey().slice(4), carry.value), 400); });
  root.querySelector('#exportBtn')?.addEventListener('click', () => B.exportNotes());
}
