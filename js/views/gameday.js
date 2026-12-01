// Game-day mode: on a day one of your teams plays, Home leads with that game in the team's
// colors, with a kickoff countdown, the TV channel and the live score. Plain code, no AI.
import { e, img, icon, clock } from '../ui.js';
import { get } from '../store.js';
import { teams } from '../data.js';
import { revealed } from './sports.js';

const LEAGUE = { nfl: 'NFL', cfb: 'College football', nba: 'NBA' };

// The one game that matters most right now: live, then today's upcoming, then just finished.
export function gameDay() {
  const now = Date.now();
  const today = new Date().toDateString();
  let best = null;
  for (const t of teams()) {
    for (const g of t.games || []) {
      const at = Date.parse(g.date);
      const rank = g.state === 'in' ? 0
        : g.state === 'pre' && new Date(at).toDateString() === today && at > now - 4 * 3600e3 ? 1
        : g.state === 'post' && now - at < 7 * 3600e3 ? 2 : null;
      if (rank != null && (!best || rank < best.rank || (rank === best.rank && at < best.at))) best = { t, g, rank, at };
    }
  }
  return best;
}

function countdown(at) {
  const m = Math.max(0, Math.round((at - Date.now()) / 60e3));
  if (m < 1) return 'Starting now';
  return m < 60 ? `Starts in ${m} min` : `Starts in ${Math.floor(m / 60)}h ${m % 60}m`;
}

export function gameDayCard() {
  const gd = gameDay();
  const root = document.documentElement;
  if (!gd || !get().feed.games) { root.classList.remove('gameday'); return ''; }
  const { t, g } = gd;
  root.classList.add('gameday');
  // Use the team's brighter color for small marks, so navy doesn't vanish on a dark screen.
  const lum = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return 0; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  root.style.setProperty('--gameday', lum(t.color) < 0.3 && lum(t.alt) > lum(t.color) ? t.alt : t.color || '#4f7cff');
  const hide = get().spoilers && !revealed.has(g.id);
  const score = g.me?.score != null && g.opp?.score != null
    ? (hide ? `<button class="reveal" data-reveal="${e(g.id)}">${icon('lock')} Score hidden · tap</button>` : `<div class="gd-score">${e(g.me.score)}<i>–</i>${e(g.opp.score)}</div>`) : '';
  const status = g.state === 'in' ? `<span class="pill live-pill"><i></i>LIVE</span> ${e(g.detail)}`
    : g.state === 'pre' ? `${e(countdown(Date.parse(g.date)))} · ${e(clock(g.date))}`
    : hide ? 'Final' : `Final${g.me?.winner ? ' · Win' : g.opp?.winner ? ' · Loss' : ''}`;
  return `<a class="card gd" href="#/sports/${e(t.key)}" style="--team:${e(t.color || '#333')};--team2:${e(t.alt || t.color || '#333')}">
    <div class="gd-top"><span class="gd-tag">Game day · ${e(LEAGUE[t.league] || '')}</span>${g.tv ? `<span class="gd-tv">${e(g.tv)}</span>` : ''}</div>
    <div class="gd-row">
      <div class="gd-team">${img(t.logo, 'logo lg', t.name)}<b>${e(t.short || t.name)}</b></div>
      <div class="gd-mid">${score || `<div class="gd-vs">${g.me?.home === false ? '@' : 'vs'}</div>`}</div>
      <div class="gd-team">${img(g.opp?.logo, 'logo lg', g.opp?.name)}<b>${e(g.opp?.name || '')}</b></div>
    </div>
    <div class="gd-status">${status}</div>
    ${g.venue ? `<div class="gd-venue">${e(g.venue)}</div>` : ''}
  </a>`;
}
