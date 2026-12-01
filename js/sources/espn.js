// ESPN's public (unofficial) site API. Shared by the phone app and the GitHub sync job,
// so it must not touch the DOM. Every field is read defensively: ESPN changes shapes often.

const PATHS = {
  nfl: 'football/nfl',
  cfb: 'football/college-football',
  nba: 'basketball/nba',
};

export const espnBase = (league) => `https://site.api.espn.com/apis/site/v2/sports/${PATHS[league]}`;

const str = (v) => (v == null ? '' : String(v));

function scoreOf(c) {
  const s = c?.score;
  if (s == null) return null;
  if (typeof s === 'object') return str(s.displayValue ?? s.value) || null;
  return str(s) || null;
}

function logoOf(team) {
  return team?.logos?.[0]?.href || team?.logo || '';
}

function side(c) {
  if (!c) return null;
  return {
    id: str(c.team?.id ?? c.id),
    abbr: c.team?.abbreviation || '',
    name: c.team?.shortDisplayName || c.team?.displayName || c.team?.name || '',
    logo: logoOf(c.team),
    home: c.homeAway === 'home',
    score: scoreOf(c),
    winner: c.winner === true,
    rank: c.curatedRank?.current && c.curatedRank.current < 99 ? c.curatedRank.current : null,
  };
}

export function normEvent(ev, teamId) {
  const comp = ev?.competitions?.[0];
  if (!comp) return null;
  const st = comp.status?.type || ev.status?.type || {};
  const sides = (comp.competitors || []).map(side);
  const me = sides.find((s) => s.id === str(teamId)) || null;
  const opp = sides.find((s) => s.id !== str(teamId)) || null;
  const tv = comp.broadcasts?.[0]?.media?.shortName || comp.broadcasts?.[0]?.names?.[0] ||
    comp.geoBroadcasts?.[0]?.media?.shortName || '';
  return {
    id: str(ev.id),
    date: ev.date || comp.date || '',
    title: ev.shortName || ev.name || '',
    note: comp.notes?.[0]?.headline || '',
    state: st.state || 'pre', // pre | in | post
    detail: st.shortDetail || st.detail || '',
    completed: st.completed === true,
    tbd: ev.timeValid === false || comp.timeValid === false,
    me,
    opp,
    tv,
    venue: comp.venue?.fullName || '',
    link: ev.links?.find?.((l) => l.rel?.includes('summary'))?.href || ev.links?.[0]?.href || '',
  };
}

function normArticle(a) {
  const img = a.images?.find((i) => i.type !== 'Media') || a.images?.[0];
  return {
    id: str(a.id || a.dataSourceIdentifier || a.headline),
    title: a.headline || a.title || '',
    desc: a.description || '',
    date: a.published || a.lastModified || '',
    image: img?.url || '',
    url: a.links?.web?.href || a.links?.mobile?.href || '',
    teams: (a.categories || []).filter((c) => c.type === 'team').map((c) => str(c.teamId ?? c.team?.id)),
  };
}

async function getJson(fetchFn, url) {
  const r = await fetchFn(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

// Season types: 2 = regular season, 3 = postseason (bowls / playoffs).
async function schedule(fetchFn, league, id) {
  const all = new Map();
  for (const t of [2, 3]) {
    try {
      const j = await getJson(fetchFn, `${espnBase(league)}/teams/${id}/schedule?seasontype=${t}`);
      for (const ev of j.events || []) {
        const n = normEvent(ev, id);
        if (n) all.set(n.id, n);
      }
    } catch { /* postseason often 404s or is empty */ }
  }
  return [...all.values()].sort((a, b) => a.date.localeCompare(b.date));
}

async function news(fetchFn, league, id) {
  const out = new Map();
  const add = (list, filter) => {
    for (const a of list || []) {
      const n = normArticle(a);
      if (!n.title) continue;
      if (filter && !n.teams.includes(str(id))) continue;
      out.set(n.id, n);
    }
  };
  try { add((await getJson(fetchFn, `${espnBase(league)}/news?team=${id}&limit=20`)).articles, false); } catch {}
  if (out.size < 3) {
    try { add((await getJson(fetchFn, `${espnBase(league)}/news?limit=50`)).articles, true); } catch {}
  }
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
}

// Pick out the game to headline: live > today/next > most recent.
export function headline(games) {
  const live = games.find((g) => g.state === 'in');
  const next = games.find((g) => g.state === 'pre');
  const last = [...games].reverse().find((g) => g.state === 'post');
  return { live: live || null, next: next || null, last: last || null };
}

export async function fetchTeam(fetchFn, t) {
  const errors = [];
  let info = {};
  try { info = (await getJson(fetchFn, `${espnBase(t.league)}/teams/${t.id}`)).team || {}; }
  catch (e) { errors.push(String(e.message || e)); }
  const games = await schedule(fetchFn, t.league, t.id);
  // The team endpoint's nextEvent carries live scores between schedule refreshes.
  for (const ev of info.nextEvent || []) {
    const n = normEvent(ev, t.id);
    if (!n) continue;
    const i = games.findIndex((g) => g.id === n.id);
    if (i >= 0) games[i] = n; else games.push(n);
  }
  games.sort((a, b) => a.date.localeCompare(b.date));
  const rec = info.record?.items?.find((r) => r.type === 'total') || info.record?.items?.[0];
  return {
    key: t.key,
    league: t.league,
    id: str(t.id),
    name: info.displayName || t.name,
    short: info.shortDisplayName || info.name || t.name,
    abbr: info.abbreviation || '',
    color: info.color ? `#${info.color}` : t.color,
    alt: info.alternateColor ? `#${info.alternateColor}` : '',
    logo: logoOf(info) || t.logo || '',
    record: rec?.summary || '',
    standing: info.standingSummary || '',
    games,
    news: await news(fetchFn, t.league, t.id),
    errors,
    updated: new Date().toISOString(),
  };
}

export async function fetchLeagueNews(fetchFn, league, limit = 25) {
  const j = await getJson(fetchFn, `${espnBase(league)}/news?limit=${limit}`);
  return (j.articles || []).map(normArticle).filter((a) => a.title);
}
