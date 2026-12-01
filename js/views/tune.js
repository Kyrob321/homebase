// "Tune": everyday content controls. What shows up, in what order, and what gets filtered out.
import { e, icon } from '../ui.js';
import { get, set, SECTIONS } from '../store.js';
import { allTags } from './bee.js';
import { state } from '../data.js';

const toggle = (id, on, label, sub = '') => `<label class="row toggle"><div class="grow"><div>${label}</div>${sub ? `<div class="muted tiny">${sub}</div>` : ''}</div>
  <input type="checkbox" data-t="${id}" ${on ? 'checked' : ''}><i></i></label>`;

export function renderTune() {
  const s = get();
  const teamNames = Object.fromEntries((state.teams?.teams || []).map((t) => [t.key, t.name]));
  const tags = allTags();
  return `<a class="back" href="#/more">${icon('back')} More</a>
    <h1 class="page-title">Tune your feed</h1>

    <h2>Home sections</h2>
    <div class="card list">${s.sections.order.map((k, i) => `<div class="row toggle">
      <div class="reorder"><button class="iconbtn sm" data-mv="${k}" data-dir="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">${icon('up')}</button>
      <button class="iconbtn sm" data-mv="${k}" data-dir="1" ${i === s.sections.order.length - 1 ? 'disabled' : ''} aria-label="Move down">${icon('down')}</button></div>
      <div class="grow">${e(SECTIONS[k] || k)}</div>
      <label class="sw"><input type="checkbox" data-t="sec:${k}" ${s.sections.on[k] ? 'checked' : ''}><i></i></label></div>`).join('')}</div>

    <h2>Teams</h2>
    <div class="card list">
      ${Object.keys(s.teams).map((k) => toggle(`team:${k}`, s.teams[k], e(teamNames[k] || k))).join('')}
      ${toggle('teamNews', s.teamNews, 'Team news stories')}
      ${toggle('spoilers', s.spoilers, 'Hide scores', 'Results stay hidden until you tap them. Good for games you recorded.')}
    </div>

    <h2>Muted words</h2>
    <div class="card pad">
      <p class="muted small">Anything containing these words is hidden everywhere: articles, sports news, podcasts and X.</p>
      <div class="chips">${s.muted.map((w) => `<button class="chip on" data-unmute="${e(w)}">${e(w)} ✕</button>`).join('') || '<span class="muted small">None yet</span>'}</div>
      <form class="inline" id="muteForm"><input class="input" id="muteWord" placeholder="Add a word or phrase" autocomplete="off"><button class="btn">Add</button></form>
    </div>

    ${tags.length ? `<h2>The Bee topics</h2><div class="card pad"><p class="muted small">Tap a topic to hide it.</p>
      <div class="chips">${tags.map((t) => `<button class="chip ${s.beeHiddenTags.includes(t) ? 'off' : 'on'}" data-tag="${e(t)}">${e(t)}</button>`).join('')}</div></div>` : ''}

    <h2>How much to show on Home</h2>
    <div class="card list">
      <label class="row"><div class="grow">Bee headlines</div><select data-n="beeCount">${[2, 3, 4, 5, 6, 8, 10].map((n) => `<option ${s.beeCount === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="row"><div class="grow">Podcast episodes</div><select data-n="episodeCount">${[2, 3, 4, 5, 6, 8].map((n) => `<option ${s.episodeCount === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="row"><div class="grow">Layout</div><select data-n="density"><option value="comfy" ${s.density === 'comfy' ? 'selected' : ''}>Comfortable</option><option value="compact" ${s.density === 'compact' ? 'selected' : ''}>Compact</option></select></label>
    </div>

    <h2>Daily snap window</h2>
    <div class="card list">
      <label class="row"><div class="grow">Earliest</div><select data-snap="from">${hours(s.snapWindow.from)}</select></label>
      <label class="row"><div class="grow">Latest</div><select data-snap="to">${hours(s.snapWindow.to)}</select></label>
    </div>`;
}

const hours = (sel) => Array.from({ length: 24 }, (_, h) =>
  `<option value="${h}" ${h === sel ? 'selected' : ''}>${new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })}</option>`).join('');

export function mountTune(root, rerender) {
  root.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.dataset.t) {
      const [a, b] = t.dataset.t.split(':');
      set((s) => {
        if (a === 'sec') s.sections.on[b] = t.checked;
        else if (a === 'team') s.teams[b] = t.checked;
        else s[a] = t.checked;
      });
    } else if (t.dataset.n) {
      set((s) => { s[t.dataset.n] = t.dataset.n === 'density' ? t.value : +t.value; });
    } else if (t.dataset.snap) {
      set((s) => {
        s.snapWindow[t.dataset.snap] = +t.value;
        if (s.snapWindow.to <= s.snapWindow.from) s.snapWindow.to = Math.min(23, s.snapWindow.from + 1);
      });
      rerender();
    }
  });
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.mv) {
      set((s) => {
        const o = s.sections.order;
        const i = o.indexOf(b.dataset.mv);
        const j = i + +b.dataset.dir;
        if (j >= 0 && j < o.length) [o[i], o[j]] = [o[j], o[i]];
      });
      rerender();
    } else if (b.dataset.unmute != null) {
      set((s) => { s.muted = s.muted.filter((w) => w !== b.dataset.unmute); });
      rerender();
    } else if (b.dataset.tag) {
      const tag = b.dataset.tag;
      set((s) => { s.beeHiddenTags = s.beeHiddenTags.includes(tag) ? s.beeHiddenTags.filter((x) => x !== tag) : [...s.beeHiddenTags, tag]; });
      rerender();
    }
  });
  root.querySelector('#muteForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const w = root.querySelector('#muteWord').value.trim();
    if (w) set((s) => { if (!s.muted.includes(w)) s.muted.push(w); });
    rerender();
  });
}
