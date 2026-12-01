// "Tune": everyday content controls. What shows up, in what order, and what gets filtered out.
import { e, icon, toast } from '../ui.js';
import { get, set, SOURCES } from '../store.js';
import { allTags } from './bee.js';
import { state } from '../data.js';

// Channel changes go through a GitHub request that only the repo owner can make; a GitHub job applies it.
const REPO = 'Kyrob321/homebase';
function channelRequest(verb, target) {
  const q = new URLSearchParams({ title: `${verb} channel: ${target}`, body: `Sent from Homebase. Tap Submit, and GitHub will ${verb.toLowerCase()} this channel and republish (about 3 minutes).` });
  window.open(`https://github.com/${REPO}/issues/new?${q}`, '_blank', 'noopener');
}

const toggle = (id, on, label, sub = '') => `<label class="row toggle"><div class="grow"><div>${label}</div>${sub ? `<div class="muted tiny">${sub}</div>` : ''}</div>
  <input type="checkbox" data-t="${id}" ${on ? 'checked' : ''}><i></i></label>`;

export function renderTune() {
  const s = get();
  const teamNames = Object.fromEntries((state.teams?.teams || []).map((t) => [t.key, t.name]));
  const tags = allTags();
  return `<a class="back" href="#/more">${icon('back')} More</a>
    <h1 class="page-title">Tune your feed</h1>

    <h2>Home feed</h2>
    <div class="card list">
      ${Object.entries(SOURCES).map(([k, label]) => toggle(`feed:${k}`, s.feed[k], e(label))).join('')}
      <label class="row"><div class="grow">News per team</div><select data-n="newsPerTeam">${[0, 1, 2, 3, 5, 8].map((n) => `<option value="${n}" ${s.newsPerTeam === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="row"><div class="grow">NFL news</div><select data-n="nflNews">${[0, 2, 4, 6, 10].map((n) => `<option value="${n}" ${s.nflNews === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="row"><div class="grow">Show the last</div><select data-n="feedDays">${[1, 2, 3, 5, 7].map((n) => `<option value="${n}" ${s.feedDays === n ? 'selected' : ''}>${n === 1 ? '1 day' : `${n} days`}</option>`).join('')}</select></label>
    </div>

    <h2>Teams</h2>
    <div class="card list">
      ${Object.keys(s.teams).map((k) => toggle(`team:${k}`, s.teams[k], e(teamNames[k] || k))).join('')}
      ${toggle('teamNews', s.teamNews, 'Team news stories')}
      ${toggle('spoilers', s.spoilers, 'Hide scores', 'Results stay hidden until you tap them. Good for games you recorded.')}
    </div>

    <h2>Your channels</h2>
    <div class="card list">
      ${(state.youtube?.channels || []).map((c) => `<div class="row toggle"><div class="grow">${e(c.name)}${c.stale ? '<div class="muted tiny">Couldn’t update last sync</div>' : ''}</div>
        <button class="link tiny danger-link" data-ytremove="${e(c.key)}" data-name="${e(c.name)}">Remove</button>
        <label class="sw"><input type="checkbox" data-yt-ch="${e(c.key)}" ${s.youtube.channelsOff.includes(c.key) ? '' : 'checked'}><i></i></label></div>`).join('')}
    </div>
    <div class="card pad">
      <p class="small"><b>Add a channel</b></p>
      <form class="inline" id="ytAddForm"><input class="input" id="ytAdd" placeholder="YouTube link or @handle" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn">Add</button></form>
      <p class="muted tiny">Paste a channel link, any video link from that channel, or its @handle. GitHub opens with the request ready: tap <b>Submit</b>. New videos appear in about 3 minutes.</p>
    </div>

    <h2>Video filters</h2>
    <div class="card list">
      ${toggle('yt:clean', s.youtube.clean, 'Clean mode', 'Hides videos whose title or description uses words on your clean list')}
      ${toggle('yt:hideShorts', s.youtube.hideShorts, 'Hide Shorts')}
      <label class="row"><div class="grow">Thumbnail check<div class="muted tiny">Hides videos whose thumbnail looks revealing or suggestive</div></div>
        <select data-yt-strict><option value="strict" ${s.youtube.strictness === 'strict' ? 'selected' : ''}>Strict</option><option value="normal" ${s.youtube.strictness === 'normal' ? 'selected' : ''}>Normal</option><option value="off" ${s.youtube.strictness === 'off' ? 'selected' : ''}>Off</option></select></label>
    </div>
    <div class="card pad">
      <p class="muted small">Clean list (tap a word to remove it):</p>
      <div class="chips">${s.youtube.words.map((w) => `<button class="chip" data-ytword="${e(w)}">${e(w)} ✕</button>`).join('')}</div>
      <form class="inline" id="ytWordForm"><input class="input" id="ytWord" placeholder="Add a word" autocomplete="off"><button class="btn">Add</button></form>
    </div>

    <h2>Muted words</h2>
    <div class="card pad">
      <p class="muted small">Anything containing these words is hidden everywhere: articles, sports news, podcasts and X.</p>
      <div class="chips">${s.muted.map((w) => `<button class="chip on" data-unmute="${e(w)}">${e(w)} ✕</button>`).join('') || '<span class="muted small">None yet</span>'}</div>
      <form class="inline" id="muteForm"><input class="input" id="muteWord" placeholder="Add a word or phrase" autocomplete="off"><button class="btn">Add</button></form>
    </div>

    ${tags.length ? `<h2>The Bee topics</h2><div class="card pad"><p class="muted small">Tap a topic to hide it.</p>
      <div class="chips">${tags.map((t) => `<button class="chip ${s.beeHiddenTags.includes(t) ? 'off' : 'on'}" data-tag="${e(t)}">${e(t)}</button>`).join('')}</div></div>` : ''}

    <h2>Layout</h2>
    <div class="card list">
      <label class="row"><div class="grow">Spacing</div><select data-n="density"><option value="comfy" ${s.density === 'comfy' ? 'selected' : ''}>Comfortable</option><option value="compact" ${s.density === 'compact' ? 'selected' : ''}>Compact</option></select></label>
    </div>
`;
}


export function mountTune(root, rerender) {
  root.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.dataset.t) {
      const [a, b] = t.dataset.t.split(':');
      set((s) => {
        if (a === 'feed') s.feed[b] = t.checked;
        else if (a === 'yt') s.youtube[b] = t.checked;
        else if (a === 'team') s.teams[b] = t.checked;
        else s[a] = t.checked;
      });
    } else if (t.dataset.ytStrict !== undefined) {
      set((s) => { s.youtube.strictness = t.value; });
    } else if (t.dataset.ytCh) {
      set((s) => { s.youtube.channelsOff = t.checked ? s.youtube.channelsOff.filter((k) => k !== t.dataset.ytCh) : [...s.youtube.channelsOff, t.dataset.ytCh]; });
    } else if (t.dataset.n) {
      set((s) => { s[t.dataset.n] = t.dataset.n === 'density' ? t.value : +t.value; });
    }
  });
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.unmute != null) {
      set((s) => { s.muted = s.muted.filter((w) => w !== b.dataset.unmute); });
      rerender();
    } else if (b.dataset.ytword != null) {
      set((s) => { s.youtube.words = s.youtube.words.filter((w) => w !== b.dataset.ytword); });
      rerender();
    } else if (b.dataset.tag) {
      const tag = b.dataset.tag;
      set((s) => { s.beeHiddenTags = s.beeHiddenTags.includes(tag) ? s.beeHiddenTags.filter((x) => x !== tag) : [...s.beeHiddenTags, tag]; });
      rerender();
    }
  });
  root.querySelector('#ytAddForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = root.querySelector('#ytAdd').value.trim();
    if (!/^(@[\w.-]{2,}|https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\/\S+)$/i.test(v)) return toast('Paste a YouTube link or an @handle');
    channelRequest('Add', v);
  });
  root.querySelectorAll('[data-ytremove]').forEach((b) => b.addEventListener('click', () => {
    if (confirm(`Remove ${b.dataset.name} from your channels?`)) channelRequest('Remove', b.dataset.ytremove);
  }));
  root.querySelector('#ytWordForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const w = root.querySelector('#ytWord').value.trim().toLowerCase();
    if (w) set((s) => { if (!s.youtube.words.includes(w)) s.youtube.words.push(w); });
    rerender();
  });
  root.querySelector('#muteForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const w = root.querySelector('#muteWord').value.trim();
    if (w) set((s) => { if (!s.muted.includes(w)) s.muted.push(w); });
    rerender();
  });
}
