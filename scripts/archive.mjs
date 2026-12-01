// History archive: everything that came through Homebase, one file per month, so Claude can
// answer "Ask your feed" questions later. Public content only (headlines, titles, links).
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const month = (d) => (Number.isFinite(Date.parse(d)) ? new Date(d).toISOString().slice(0, 7) : new Date().toISOString().slice(0, 7));
const KINDS = ['videos', 'bee', 'news', 'podcasts'];

export async function syncArchive({ root, out, previous }) {
  const read = async (f) => JSON.parse(await readFile(new URL(f, out), 'utf8'));
  const fresh = { videos: [], bee: [], news: [], podcasts: [] };
  try {
    const yt = await read('youtube.json');
    for (const c of [...(yt.channels || []), ...(yt.suggested || []).map((g) => ({ name: g.topic, videos: g.videos }))]) {
      for (const v of c.videos || []) fresh.videos.push({ id: v.id, title: v.title, channel: v.channel || c.name, date: v.date, desc: (v.desc || '').slice(0, 400), short: !!v.short });
    }
  } catch {}
  try {
    for (const f of (await read('feeds.json')).feeds || []) {
      for (const s of f.items || []) fresh.bee.push({ id: s.id, title: s.title, url: s.url, date: s.date, summary: (s.summary || '').slice(0, 300), tags: s.tags });
    }
  } catch {}
  try {
    const t = await read('teams.json');
    for (const team of t.teams || []) for (const n of team.news || []) fresh.news.push({ id: n.url || n.id, title: n.title, url: n.url, date: n.date, desc: n.desc, who: team.short || team.name });
    for (const n of t.leagueNews?.nfl || []) fresh.news.push({ id: n.url || n.id, title: n.title, url: n.url, date: n.date, desc: n.desc, who: 'NFL' });
  } catch {}
  try {
    for (const s of (await read('podcasts.json')).shows || []) {
      for (const e of s.episodes || []) fresh.podcasts.push({ id: e.id, title: e.title, show: s.title, date: e.date, summary: (e.summary || '').slice(0, 300) });
    }
  } catch {}

  const months = new Set(KINDS.flatMap((k) => fresh[k].map((x) => month(x.date))));
  months.add(month(new Date().toISOString()));
  await mkdir(new URL('archive/', root), { recursive: true });
  await mkdir(new URL('archive/', out), { recursive: true });
  for (const m of months) {
    const repoCopy = await readFile(new URL(`archive/${m}.json`, root), 'utf8').then(JSON.parse).catch(() => null);
    const liveCopy = await previous(`archive/${m}.json`);
    const merged = {};
    for (const k of KINDS) {
      const byId = new Map();
      for (const src of [repoCopy?.[k], liveCopy?.[k], fresh[k].filter((x) => month(x.date) === m)]) for (const x of src || []) if (x?.id) byId.set(x.id, { ...byId.get(x.id), ...x });
      merged[k] = [...byId.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    }
    const text = JSON.stringify({ month: m, ...merged }, null, 1);
    await writeFile(new URL(`archive/${m}.json`, root), text);
    await writeFile(new URL(`archive/${m}.json`, out), text);
    console.log(`archive ${m}: ${KINDS.map((k) => `${merged[k].length} ${k}`).join(', ')}`);
  }
  const index = [...new Set([...months, ...(((await previous('archive/index.json'))?.months) || [])])].sort().reverse();
  await writeFile(new URL('archive/index.json', out), JSON.stringify({ months: index }));
}
