// Developer mode: look and feel, sync, Spotify setup, storage, backups and raw data.
import { e, icon, toast, ago } from '../ui.js';
import { get, set, replaceAll, resetAll, idb } from '../store.js';
import { state, refresh, lastSync } from '../data.js';
import { redirectUri } from '../spotify.js';

const ACCENTS = ['#4f7cff', '#69be28', '#fee123', '#e03a3e', '#ff7a00', '#a259ff', '#00b3a4', '#ff4f8b', '#8a8f98'];
const FONTS = { system: 'System', rounded: 'Rounded', serif: 'Serif', mono: 'Mono' };

async function storage() {
  try {
    const est = await navigator.storage?.estimate?.();
    const persisted = await navigator.storage?.persisted?.();
    return est ? `${(est.usage / 1048576).toFixed(1)} MB used${persisted ? ' · protected from cleanup' : ''}` : 'unknown';
  } catch { return 'unknown'; }
}

export async function renderDev() {
  const s = get();
  const t = s.theme;
  return `<a class="back" href="#/more">${icon('back')} More</a>
    <h1 class="page-title">Developer</h1>

    <h2>Look</h2>
    <div class="card list">
      <div class="row"><div class="grow">Mode</div><div class="seg">${['auto', 'light', 'dark', 'black'].map((m) => `<button class="${t.mode === m ? 'on' : ''}" data-theme="mode" data-v="${m}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div></div>
      <div class="row"><div class="grow">Accent</div><div class="swatches">${ACCENTS.map((c) => `<button class="sw-dot ${t.accent === c ? 'on' : ''}" style="background:${c}" data-theme="accent" data-v="${c}" aria-label="${c}"></button>`).join('')}
        <label class="sw-dot custom" aria-label="Custom color"><input type="color" value="${e(t.accent)}" data-color></label></div></div>
      <div class="row"><div class="grow">Font</div><div class="seg">${Object.entries(FONTS).map(([k, v]) => `<button class="${t.font === k ? 'on' : ''}" data-theme="font" data-v="${k}">${v}</button>`).join('')}</div></div>
      <label class="row"><div class="grow">Corner roundness</div><input type="range" min="4" max="28" value="${t.radius}" data-range="radius"></label>
      <label class="row toggle"><div class="grow">Team colors on cards</div><input type="checkbox" data-theme-bool="teamTint" ${t.teamTint ? 'checked' : ''}><i></i></label>
    </div>

    <h2>Sync</h2>
    <div class="card list">
      <div class="row"><div class="grow">Last sync<div class="muted tiny">${lastSync() ? e(ago(lastSync())) : 'never'} · GitHub refreshes the data about every hour</div></div><button class="btn sm" data-dev="sync">Sync now</button></div>
      <label class="row toggle"><div class="grow">Live scores from ESPN<div class="muted tiny">On game days, also check ESPN directly when online</div></div><input type="checkbox" data-dev-bool="liveEspn" ${s.dev.liveEspn ? 'checked' : ''}><i></i></label>
      <label class="row"><div class="grow">Data folder<div class="muted tiny">Where synced files come from</div></div><input class="input sm" data-dev-text="dataUrl" value="${e(s.dev.dataUrl)}"></label>
    </div>

    <h2>Video alerts</h2>
    <div class="card pad">
      <p class="small">Get a notification when a creator you follow posts a new video (filters apply).</p>
      <ol class="small steps">
        <li>Homebase must be added to your Home Screen, opened from there.</li>
        <li>Tap <b>Turn on alerts</b> and allow notifications.</li>
        <li>Tap <b>Copy code</b>, then on GitHub: homebase repo → Settings → Secrets and variables → Actions → New repository secret. Name it <code>PUSH_SUBSCRIPTIONS</code> and paste.</li>
      </ol>
      <div class="btnrow"><button class="btn" data-dev="push">Turn on alerts</button><button class="btn ghost" data-dev="pushcopy" ${localStorage.getItem('homebase.push') ? '' : 'hidden'}>Copy code</button></div>
      <p class="muted tiny" id="pushState">${'Notification' in window ? `Notifications: ${Notification.permission}` : 'This browser can’t show notifications. Open Homebase from your Home Screen.'}</p>
    </div>

    <h2>Spotify</h2>
    <div class="card pad">
      <ol class="small steps">
        <li>Go to <b>developer.spotify.com/dashboard</b>, sign in, and create an app (any name, "Web API").</li>
        <li>Add this exact Redirect URI: <code class="sel">${e(redirectUri())}</code></li>
        <li>In the app's <b>User Management</b>, add the email of your Spotify account.</li>
        <li>Paste the app's Client ID here (or on the Listen tab), then tap Connect Spotify on the Listen tab.</li>
      </ol>
      <input class="input" data-sp-id placeholder="Spotify Client ID" value="${e(s.spotify.clientId)}" autocomplete="off" autocapitalize="off" spellcheck="false">
    </div>

    <h2>Storage</h2>
    <div class="card list">
      <div class="row"><div class="grow">On this phone<div class="muted tiny" id="storageInfo">${e(await storage())}</div></div></div>
      <div class="row"><div class="grow">Downloaded episodes</div><button class="btn sm ghost" data-dev="clearAudio">Delete all</button></div>
      <div class="row"><div class="grow">Offline cache (pages, images, games)</div><button class="btn sm ghost" data-dev="clearCache">Clear</button></div>
    </div>

    <h2>Backup</h2>
    <div class="card list">
      <div class="row"><div class="grow">Settings<div class="muted tiny">Theme, filters, feed, teams</div></div>
        <button class="btn sm" data-dev="export">Export</button>
        <label class="btn sm ghost">Import<input type="file" accept=".json,application/json" data-import hidden></label></div>
      <div class="row"><div class="grow">Reset all settings</div><button class="btn sm ghost danger" data-dev="reset">Reset</button></div>
      <div class="row"><div class="grow">Hide developer mode</div><button class="btn sm ghost" data-dev="lock">Hide</button></div>
    </div>

    <h2>Diagnostics</h2>
    <div class="card pad">
      <div class="muted tiny">${e(state.online ? 'Online' : 'Offline')} · ${(state.teams?.teams || []).length} teams · ${(state.youtube?.channels || []).length} creators · ${(state.feeds?.feeds?.[0]?.items || []).length} stories · ${(state.podcasts?.shows || []).length} shows</div>
      <details><summary class="small">Sync log</summary><pre class="log">${e(state.log.join('\n') || 'empty')}</pre></details>
      <details><summary class="small">Raw data</summary><pre class="log">${e(JSON.stringify({ meta: state.meta, teams: state.teams?.teams?.map((t) => ({ key: t.key, record: t.record, games: t.games?.length, news: t.news?.length, errors: t.errors, stale: t.stale })) }, null, 2))}</pre></details>
    </div>
    <p class="muted tiny center">Homebase · runs on your phone, no AI or accounts needed</p>`;
}

export function mountDev(root, rerender) {
  root.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.theme) {
      set((s) => { s.theme[b.dataset.theme] = b.dataset.v; });
      rerender();
      return;
    }
    switch (b.dataset.dev) {
      case 'sync': await refresh(); toast(state.online ? 'Synced' : 'Offline: using saved data'); rerender(); break;
      case 'clearAudio': if (confirm('Delete all downloaded episodes?')) { await idb.clear('audio'); toast('Downloads deleted'); rerender(); } break;
      case 'clearCache':
        if (confirm('Clear the offline cache? Homebase re-downloads it next time you are online.')) {
          for (const k of await caches.keys()) await caches.delete(k);
          toast('Cache cleared');
          rerender();
        }
        break;
      case 'export': {
        const blob = new Blob([JSON.stringify(get(), null, 2)], { type: 'application/json' });
        const file = new File([blob], 'homebase-settings.json', { type: 'application/json' });
        if (navigator.canShare?.({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); }
        break;
      }
      case 'push': {
        try {
          if (!('PushManager' in window)) throw new Error('Open Homebase from your Home Screen first');
          if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications were not allowed');
          const reg = await navigator.serviceWorker.ready;
          const { publicKey } = await (await fetch('config/push.json')).json();
          const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (publicKey.length % 4)) % 4));
          const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
          localStorage.setItem('homebase.push', JSON.stringify(sub));
          toast('Alerts on. Now copy the code to GitHub.');
          rerender();
        } catch (err) { toast(err.message || String(err)); }
        break;
      }
      case 'pushcopy':
        await navigator.clipboard.writeText(localStorage.getItem('homebase.push') || '').then(() => toast('Copied'), () => toast("Couldn't copy"));
        break;
      case 'reset': if (confirm('Reset every setting to default?')) { resetAll(); rerender(); } break;
      case 'lock': set((s) => { s.dev.unlocked = false; }); location.hash = '#/more'; break;
    }
  });
  root.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.dataset.themeBool) set((s) => { s.theme[t.dataset.themeBool] = t.checked; });
    if (t.dataset.devBool) set((s) => { s.dev[t.dataset.devBool] = t.checked; });
    if (t.dataset.devText) set((s) => { s.dev[t.dataset.devText] = t.value.trim() || 'data/'; });
    if (t.dataset.spId !== undefined) set((s) => { s.spotify.clientId = t.value.trim(); });
    if (t.dataset.color !== undefined) { set((s) => { s.theme.accent = t.value; }); rerender(); }
    if (t.dataset.import !== undefined && t.files[0]) {
      try { replaceAll(JSON.parse(await t.files[0].text())); toast('Settings imported'); rerender(); }
      catch { toast("That file isn't a Homebase settings file"); }
    }
  });
  root.addEventListener('input', (ev) => {
    if (ev.target.dataset.range) set((s) => { s.theme[ev.target.dataset.range] = +ev.target.value; });
  });
}
