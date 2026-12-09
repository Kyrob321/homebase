// The Private lane page, and the macro ring card for Home.
import { e, icon, ago, toast, sheet } from '../ui.js';
import { get } from '../store.js';
import * as priv from '../private.js';

export async function renderPrivate() {
  const head = `<a class="back" href="#/more">${icon('back')} More</a><h1 class="page-title">Private lane</h1>`;
  if (!priv.supported()) return `${head}<div class="card pad">This browser can't make the keys the Private lane needs. Open Homebase from your Home Screen.</div>`;
  const st = await priv.status();
  const why = `<p class="muted small">Private things (like your macro ring) are locked before they're published, so only this phone can open them. This phone made its own key and never sends it anywhere; GitHub only gets the public half.</p>`;
  if (st.state === 'none') {
    return `${head}<div class="card pad">${why}<button class="btn" data-pv="pair">${icon('lock')} Pair this phone</button>
      <p class="muted tiny">GitHub opens with a ready request. Tap <b>Submit</b>. It's done about a minute later.</p></div>`;
  }
  if (st.state === 'waiting') {
    return `${head}<div class="card pad"><p><b>Waiting for GitHub</b> to add this phone (${e(st.kid)}).</p>
      <p class="muted small">If you haven't tapped Submit yet, open the request again. After submitting, check back in a minute.</p>
      <div class="btnrow"><button class="btn" data-pv="check">Check again</button><a class="btn ghost" href="${e(st.url)}" target="_blank" rel="noopener">Open the request</a></div></div>`;
  }
  return `${head}<div class="card pad"><p><b>${icon('check')} This phone is paired</b> <span class="muted small">(${e(st.kid)})</span></p>${why}</div>
    <h2>Passcode</h2>
    <div class="card pad">
      <p class="muted small">${priv.hasPasscode() ? 'Private cards stay hidden until you enter it, each time you open Homebase fresh.' : 'Optional. Hides private cards until you enter it.'}</p>
      <form class="inline" id="pvSet"><input class="input" id="pvCode" type="password" inputmode="numeric" autocomplete="new-password" placeholder="${priv.hasPasscode() ? 'New passcode' : '4 to 8 digits'}" pattern="[0-9]{4,8}"><button class="btn">${priv.hasPasscode() ? 'Change' : 'Set'}</button></form>
      ${priv.hasPasscode() ? '<div class="btnrow"><button class="btn ghost" data-pv="lock">Lock now</button><button class="btn ghost" data-pv="clear">Remove passcode</button></div>' : ''}
    </div>
    <h2>New phone?</h2>
    <div class="card pad"><p class="muted small">Pair the new phone from its own Homebase. Unpair this one if you're giving it away.</p><button class="btn ghost danger" data-pv="unpair">Unpair this phone</button></div>`;
}

export function mountPrivate(root, rerender) {
  root.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-pv]');
    if (!b) return;
    const a = b.dataset.pv;
    if (a === 'pair') { await priv.pair(); setTimeout(rerender, 800); }
    if (a === 'check') { await rerender(); toast((await priv.status()).state === 'paired' ? 'Paired' : 'Not added yet, try again in a minute'); }
    if (a === 'lock') { priv.lock(); toast('Locked'); rerender(); }
    if (a === 'clear') { priv.clearPasscode(); toast('Passcode removed'); rerender(); }
    if (a === 'unpair' && confirm('Unpair this phone? Private cards stop showing here.')) { await priv.unpair(); rerender(); }
  });
  root.querySelector('#pvSet')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const code = root.querySelector('#pvCode').value.trim();
    if (!/^\d{4,8}$/.test(code)) return toast('Use 4 to 8 digits');
    await priv.setPasscode(code);
    toast('Passcode set');
    rerender();
  });
}

// ---- macro ring on Home
const ROWS = [['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g'], ['sugar', 'Added sugar', 'g']];
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });

export async function macroCard() {
  if (!get().feed.macros || !priv.supported()) return '';
  const st = await priv.status();
  if (st.state === 'none') return `<a class="card pad macro-setup" href="#/private">${icon('lock')}<div class="grow"><b>Macro ring</b><div class="muted small">Pair this phone once to see today's macros here.</div></div>${icon('chevron')}</a>`;
  if (st.state === 'waiting') return '';
  if (priv.isLocked()) {
    return `<div class="card pad macro-lock"><b>${icon('lock')} Macro ring is locked</b>
      <form class="inline" id="macroUnlock"><input class="input" id="macroCode" type="password" inputmode="numeric" autocomplete="current-password" placeholder="Passcode"><button class="btn">Unlock</button></form></div>`;
  }
  const res = await priv.openSealed('private/macros.sealed.json');
  if (!res.data) return `<div class="card pad muted small">${icon('lock')} Macro ring: not synced yet. <button class="link small" data-macrosync>Sync now</button></div>`;
  const d = res.data;
  const fresh = d.date === today();
  const row = (k) => ({ target: d.rows?.[k]?.target || 0, eaten: fresh ? d.rows?.[k]?.eaten || 0 : 0 });
  const cal = row('calories');
  const pct = cal.target ? Math.min(1, cal.eaten / cal.target) : 0;
  const R = 44;
  const C = 2 * Math.PI * R;
  return `<div class="card pad macro">
    <div class="ring"><svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="${R}" class="ring-bg"/><circle cx="55" cy="55" r="${R}" class="ring-fg" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 55 55)"/></svg>
      <div class="ring-mid"><b>${Math.round(cal.eaten).toLocaleString()}</b><span>of ${Math.round(cal.target).toLocaleString()} cal</span></div></div>
    <div class="grow macro-bars">${ROWS.map(([k, label, u]) => {
      const r = row(k);
      const p = r.target ? Math.min(100, Math.round((r.eaten / r.target) * 100)) : 0;
      return `<div class="mb"><div class="mb-top"><span>${label}</span><span>${Math.round(r.eaten)}${u} <i>/ ${Math.round(r.target)}${u}</i></span></div><div class="mb-bar ${k === 'sugar' && p >= 100 ? 'over' : ''}"><i style="width:${p}%"></i></div></div>`;
    }).join('')}
      <div class="muted tiny">${fresh ? `Updated ${e(ago(d.updated))}` : 'Not synced yet today'}</div>
      <div class="macro-actions"><button class="btn sm" data-macrosync>${icon('refresh')} Sync</button><a class="link small" href="https://claude.ai/artifact/3AoZWmqkyRbCC8GvMLpWyy" target="_blank" rel="noopener">Tracker</a></div></div>
  </div>`;
}

// Sync is manual: a new Claude Code session reads your Food & Macro Tracker and locks the totals for this phone.
// The button opens it with the request typed and both repos picked; you tap Send.
const SYNC_PROMPT = 'Sync my macro ring: follow docs/tasks/macro-ring.md in Kyrob321/homebase (read-only on the Food & Macro Tracker), then reply with one line of totals.';
const SYNC_URL = `https://claude.ai/code?${new URLSearchParams({ prompt: SYNC_PROMPT, repositories: 'Kyrob321/homebase,Kyrob321/homebase-private', environment: 'Homebase' }).toString().replace(/\+/g, '%20')}`;
export function mountMacro(root, rerender) {
  root.querySelectorAll('[data-macrosync]').forEach((b) => b.addEventListener('click', async () => {
    localStorage.setItem('homebase.macro.asked', String(Date.now()));
    // The Claude app can grab claude.ai links and reopen the last chat, so offer Safari or a link to paste.
    sheet(`<h3 class="sheet-t">Sync the macro ring</h3>
      <p class="small">This opens a <b>new</b> Claude session with the sync request typed in. Tap Send there, then come back.</p>
      <a class="btn" href="x-safari-${e(SYNC_URL)}">Open in Safari</a>
      <button class="btn ghost" data-copysync>Copy link</button>
      <p class="muted small">If it opens your old chat instead: tap Copy link, open Safari, paste it in the address bar and go. Version ${e(document.querySelector('meta[name=build]')?.content || '')}</p>`, (body) => {
      body.querySelector('[data-copysync]').addEventListener('click', async (ev) => {
        try { await navigator.clipboard.writeText(SYNC_URL); ev.target.textContent = 'Copied'; toast('Link copied: paste it into Safari'); }
        catch { prompt('Copy this link:', SYNC_URL); }
      });
    });
  }));
  // Back from Claude: check for the new totals for a few minutes (publishing takes about 2).
  const asked = +localStorage.getItem('homebase.macro.asked') || 0;
  if (Date.now() - asked < 10 * 60e3 && !window.__macroPoll) {
    window.__macroPoll = setInterval(() => {
      if (Date.now() - asked > 10 * 60e3) { clearInterval(window.__macroPoll); window.__macroPoll = null; return; }
      if (document.visibilityState === 'visible' && (location.hash === '' || location.hash === '#/home' || location.hash === '#/private')) rerender();
    }, 30e3);
  }
  root.querySelector('#macroUnlock')?.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (await priv.unlock(root.querySelector('#macroCode').value.trim())) rerender();
    else toast('Wrong passcode');
  });
}
