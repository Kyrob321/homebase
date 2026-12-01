import { e, img, dayLabel, clock, ago, icon, endCard } from '../ui.js';
import { get, muted } from '../store.js';
import { team, teams, state } from '../data.js';
import { headline } from '../sources/espn.js';

const LEAGUE = { nfl: 'NFL', cfb: 'College Football', nba: 'NBA' };

function score(g, a, b) {
  if (get().spoilers && !revealed.has(g.id)) {
    return `<button class="reveal" data-reveal="${e(g.id)}">${icon('lock')} Score hidden · tap</button>`;
  }
  return `<span class="sc">${e(a ?? '-')}<i>–</i>${e(b ?? '-')}</span>`;
}

export const revealed = new Set();

function vs(g) {
  if (!g.opp) return e(g.title);
  return `${g.me?.home === false ? '@' : 'vs'} ${g.opp.rank ? `<small>#${g.opp.rank}</small> ` : ''}${e(g.opp.name)}`;
}

export function gameLine(g, { big = false } = {}) {
  if (!g) return '<div class="muted">No games scheduled</div>';
  if (g.state === 'in') {
    return `<div class="game live ${big ? 'big' : ''}">
      <span class="pill live-pill"><i></i>LIVE</span>
      <span class="opp">${vs(g)}</span>
      ${score(g, g.me?.score, g.opp?.score)}
      <span class="muted">${e(g.detail)}</span>
    </div>`;
  }
  if (g.state === 'post') {
    const res = get().spoilers && !revealed.has(g.id) ? '' : g.me?.winner ? '<b class="w">W</b>' : g.opp?.winner ? '<b class="l">L</b>' : '<b>T</b>';
    return `<div class="game ${big ? 'big' : ''}">
      ${res}<span class="opp">${vs(g)}</span>
      ${score(g, g.me?.score, g.opp?.score)}
      <span class="muted">${e(dayLabel(g.date))}</span>
    </div>`;
  }
  return `<div class="game ${big ? 'big' : ''}">
    <span class="opp">${vs(g)}</span>
    <span class="when">${e(dayLabel(g.date))}${g.tbd ? ' · TBD' : ` · ${e(clock(g.date))}`}</span>
    ${g.tv ? `<span class="tv">${e(g.tv)}</span>` : ''}
  </div>`;
}

export function teamCard(t) {
  const h = headline(t.games || []);
  const tint = get().theme.teamTint ? `style="--team:${e(t.color || '#333')}"` : '';
  const main = h.live || h.next || h.last;
  const second = h.live ? null : h.next && h.last ? h.last : null;
  return `<a class="card team-card ${get().theme.teamTint ? 'tinted' : ''}" href="#/sports/${e(t.key)}" ${tint}>
    <div class="team-top">
      ${img(t.logo, 'logo', t.name)}
      <div class="grow">
        <div class="team-name">${e(t.short || t.name)}</div>
        <div class="muted small">${e([LEAGUE[t.league], t.record, t.standing].filter(Boolean).join(' · '))}</div>
      </div>
      ${t.stale ? '<span class="pill">offline copy</span>' : ''}
    </div>
    ${gameLine(main, { big: true })}
    ${second ? `<div class="last">${gameLine(second)}</div>` : ''}
  </a>`;
}

export function renderSports() {
  const list = teams();
  if (!list.length) return empty();
  const nfl = (state.teams?.leagueNews?.nfl || []).filter((n) => !muted(n.title, n.desc));
  return `<h1 class="page-title">Sports</h1>${list.map(teamCard).join('')}
    ${nfl.length ? `<h2>NFL news</h2><div class="card list">${nfl.map(newsRow).join('')}</div>${endCard('NFL news')}` : ''}`;
}

function empty() {
  return `<h1 class="page-title">Sports</h1><div class="card empty">${icon('wifioff')}
    <p>No sports data on this phone yet.</p><p class="muted small">Open Homebase once with signal and it will save scores, schedules and news for offline.</p></div>`;
}

const newsRow = (n) => `
  <a class="row news" href="${e(n.url)}" target="_blank" rel="noopener">
    <div class="grow"><div class="title">${e(n.title)}</div><div class="muted small">${e(n.desc)}</div><div class="muted tiny">${e(ago(n.date))}</div></div>
    ${img(n.image, 'thumb')}
  </a>`;

export function renderTeam(key) {
  const t = team(key);
  if (!t) return empty();
  const now = Date.now();
  const games = t.games || [];
  const upcoming = games.filter((g) => g.state !== 'post' || Date.parse(g.date) > now);
  const past = games.filter((g) => g.state === 'post').reverse();
  const news = get().teamNews ? (t.news || []).filter((n) => !muted(n.title, n.desc)) : [];
  return `<a class="back" href="#/sports">${icon('back')} Sports</a>
    <div class="team-hero" style="--team:${e(t.color || '#333')}">
      ${img(t.logo, 'logo xl', t.name)}
      <div><h1>${e(t.name)}</h1><div class="muted">${e([LEAGUE[t.league], t.record, t.standing].filter(Boolean).join(' · '))}</div></div>
    </div>
    ${upcoming.length ? `<h2>Coming up</h2><div class="card list">${upcoming.slice(0, 6).map((g) => `<div class="row">${gameLine(g)}</div>`).join('')}</div>` : ''}
    ${past.length ? `<h2>Results</h2><div class="card list">${past.slice(0, 12).map((g) => `<div class="row">${gameLine(g)}</div>`).join('')}</div>` : ''}
    ${news.length ? `<h2>News</h2><div class="card list">${news.map((n) => `
      <a class="row news" href="${e(n.url)}" target="_blank" rel="noopener">
        <div class="grow"><div class="title">${e(n.title)}</div><div class="muted small">${e(n.desc)}</div><div class="muted tiny">${e(ago(n.date))}</div></div>
        ${img(n.image, 'thumb')}
      </a>`).join('')}</div>${endCard('news')}` : ''}
    <p class="muted tiny center">Updated ${e(ago(t.updated || state.teams?.updated))}${state.live[key] ? ' · live' : ''}</p>`;
}
