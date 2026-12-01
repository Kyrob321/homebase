// YouTube part of the hourly sync: new videos from followed creators, a thumbnail check,
// Shorts detection, and (optional) push alerts to your phone. No API keys, no AI service:
// the thumbnail check is a small image model that runs right here on GitHub's computer.
import { readFile } from 'node:fs/promises';
import { channelFeed, playlistFeed, parseYouTube } from '../js/sources/youtube.js';
import { decode } from '../js/sources/rss.js';

const log = (...a) => console.log(...a);

async function resolveHandle(http, handle) {
  const h = handle.startsWith('@') ? handle : `@${handle}`;
  if (!/^@[\w.-]+$/.test(h)) throw new Error(`"${handle}" doesn't look like a YouTube handle`);
  const r = await http(`https://www.youtube.com/${h}`, { headers: { 'accept-language': 'en-US,en' } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${h}`);
  const html = await r.text();
  const m = html.match(/"externalId":"(UC[\w-]{22})"/) || html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) || html.match(/"channelId":"(UC[\w-]{22})"/);
  if (!m) throw new Error(`couldn't find channel id for ${h}`);
  return m[1];
}

// Feeds don't always mark Shorts; youtube.com/shorts/<id> answers 200 for a Short and redirects otherwise.
async function isShort(http, id) {
  try {
    const r = await http(`https://www.youtube.com/shorts/${id}`, { method: 'HEAD', redirect: 'manual' });
    return r.status === 200;
  } catch { return false; }
}

let model;
let tf;
async function classifier() {
  if (model !== undefined) return model;
  try {
    tf = (await import('@tensorflow/tfjs-node')).default;
    const nsfw = await import('nsfwjs');
    model = await (nsfw.load || nsfw.default.load)('MobileNetV2Mid');
    log('thumbnail check ready');
  } catch (e) {
    log(`thumbnail check unavailable: ${e.message}`);
    model = null;
  }
  return model;
}

// 0..1: how revealing/suggestive the thumbnail looks. null if it couldn't be checked.
export async function thumbScore(http, v, url) {
  const m = await classifier();
  if (!m) return null;
  try {
    const r = await http(url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`);
    if (!r.ok) return null;
    const img = tf.node.decodeImage(new Uint8Array(await r.arrayBuffer()), 3);
    const preds = await m.classify(img);
    img.dispose();
    const p = Object.fromEntries(preds.map((x) => [x.className, x.probability]));
    return Math.round(((p.Sexy || 0) + (p.Porn || 0) + (p.Hentai || 0)) * 1000) / 1000;
  } catch {
    return null;
  }
}

// One channel or playlist: newest videos, each checked once (Shorts + thumbnail) and remembered after that.
async function fetchChannel(http, ch, old, known, keep) {
  const key = ch.handle || ch.channel || ch.playlist;
  let channelId = ch.channel || old?.channelId;
  if (!channelId && ch.handle) channelId = await resolveHandle(http, ch.handle);
  const r = await http(ch.playlist ? playlistFeed(ch.playlist) : channelFeed(channelId));
  if (!r.ok) throw new Error(`feed HTTP ${r.status}`);
  const feed = parseYouTube(await r.text());
  const include = (ch.include || []).map((w) => w.toLowerCase());
  const videos = [];
  const added = [];
  for (const v of feed.entries.slice(0, keep)) {
    if (include.length && !include.some((w) => `${v.title} ${v.desc}`.toLowerCase().includes(w))) continue;
    const seen = known.get(v.id);
    if (seen) { videos.push({ ...seen, title: v.title, views: v.views }); continue; }
    const nv = { ...v, short: v.short || (await isShort(http, v.id)), channel: ch.name || feed.title || v.author };
    nv.flag = await thumbScore(http, nv);
    videos.push(nv);
    added.push(nv);
  }
  const name = ch.name || feed.title;
  log(`youtube ${key} (${feed.title}): ${videos.length} videos (${videos.filter((v) => v.flag > 0.35).length} flagged, ${videos.filter((v) => v.short).length} shorts)`);
  return { key, name, channelId: channelId || feed.channelId, videos, added, updated: new Date().toISOString() };
}

export async function syncYouTube({ http, previous, root }) {
  const cfg = JSON.parse(await readFile(new URL('config/youtube.json', root), 'utf8'));
  const prevData = await previous('youtube.json');
  const prev = prevData?.channels || [];
  const known = new Map();
  for (const c of [...prev, ...(prevData?.suggestedChannels || [])]) for (const v of c.videos || []) known.set(v.id, v);
  for (const g of prevData?.suggested || []) for (const v of g.videos || []) if (!known.has(v.id)) known.set(v.id, v);
  const keep = cfg.keepPerChannel || 12;
  const out = [];
  const fresh = [];
  for (const ch of cfg.channels || []) {
    const key = ch.handle || ch.channel || ch.playlist;
    const old = prev.find((p) => p.key === key);
    try {
      const { added, ...c } = await fetchChannel(http, ch, old, known, keep);
      out.push(c);
      if (prevData) fresh.push(...added); // nothing is "new" on the very first run
    } catch (e) {
      log(`youtube ${key} FAILED: ${e.message}`);
      out.push(old ? { ...old, stale: true } : { key, name: ch.name || key, videos: [], stale: true });
    }
  }
  await sendAlerts(fresh, cfg.alerts || {});
  const { suggested, suggestedChannels } = await suggestions(http, cfg, prevData, known);
  return { updated: new Date().toISOString(), channels: out, suggested, suggestedChannels };
}

// "For you": only the topics YOU gave, each made of a few hand-picked channels (no API key needed).
// A topic can instead use "query" with a YOUTUBE_API_KEY secret (YouTube search, SafeSearch strict).
async function suggestions(http, cfg, prevData, known) {
  const prevChannels = prevData?.suggestedChannels || [];
  const suggested = [];
  const suggestedChannels = [];
  for (const t of cfg.topics || []) {
    const name = t.name || t.query;
    if (t.channels?.length) {
      const vids = [];
      for (const ch of t.channels) {
        const key = ch.handle || ch.channel || ch.playlist;
        const old = prevChannels.find((p) => p.key === key);
        try {
          const { added, ...c } = await fetchChannel(http, ch, old, known, t.perChannel || 6);
          suggestedChannels.push({ key: c.key, channelId: c.channelId, videos: c.videos });
          vids.push(...c.videos);
        } catch (e) {
          log(`for you "${name}" ${key} FAILED: ${e.message}`);
          if (old) { suggestedChannels.push(old); vids.push(...old.videos); }
        }
      }
      vids.sort((x, y) => y.date.localeCompare(x.date));
      suggested.push({ topic: name, videos: vids.slice(0, t.count || 12) });
      log(`for you "${name}": ${Math.min(vids.length, t.count || 12)} videos`);
    } else if (t.query) {
      const got = await searchTopic(http, cfg, t, prevData?.suggested, known);
      if (got) suggested.push(got);
    }
  }
  return { suggested, suggestedChannels };
}

async function searchTopic(http, cfg, t, prev, known) {
  const name = t.name || t.query;
  const old = (prev || []).find((p) => p.topic === name);
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) { log(`for you "${name}": needs a YOUTUBE_API_KEY secret`); return old || null; }
  const due = !old || new Date().getUTCHours() % (cfg.suggestEveryHours || 6) === 0 || process.env.GITHUB_EVENT_NAME !== 'schedule';
  if (!due) return old;
  const q = new URLSearchParams({
    part: 'snippet', type: 'video', safeSearch: 'strict', maxResults: String(t.count || 12), q: t.query,
    relevanceLanguage: 'en', regionCode: 'US', key,
    ...(t.maxAgeDays ? { publishedAfter: new Date(Date.now() - t.maxAgeDays * 86400e3).toISOString() } : {}),
  });
  try {
    const r = await http(`https://www.googleapis.com/youtube/v3/search?${q}`);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || `HTTP ${r.status}`);
    const videos = [];
    for (const it of j.items || []) {
      const id = it.id?.videoId;
      if (!id) continue;
      const sn = it.snippet || {};
      const seen = known.get(id);
      const v = {
        id, title: decode(sn.title || ''), desc: decode(sn.description || ''), date: sn.publishedAt || '',
        channel: decode(sn.channelTitle || ''), thumb: sn.thumbnails?.high?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      };
      v.short = seen ? seen.short : await isShort(http, id);
      v.flag = seen ? seen.flag : await thumbScore(http, v);
      videos.push(v);
    }
    log(`for you "${name}" (search): ${videos.length} videos`);
    return { topic: name, videos };
  } catch (e) {
    log(`for you "${name}" FAILED: ${e.message}`);
    return old || null;
  }
}

async function sendAlerts(videos, rules) {
  const key = process.env.VAPID_PRIVATE_KEY;
  const subsRaw = process.env.PUSH_SUBSCRIPTIONS;
  if (!key || !subsRaw || !videos.length) return;
  const words = (rules.blockWords || []).map((w) => w.toLowerCase());
  const pick = videos.filter((v) => !(rules.skipShorts && v.short) && !(v.flag != null && v.flag > (rules.maxFlag ?? 0.35)) &&
    !words.some((w) => v.title.toLowerCase().includes(w))).slice(0, 5);
  if (!pick.length) return;
  let subs;
  try {
    const t = subsRaw.trim();
    subs = t.startsWith('[') ? JSON.parse(t) : t.split(/\n(?=\s*\{)/).map((s) => JSON.parse(s));
  } catch (e) { log(`alerts: PUSH_SUBSCRIPTIONS isn't valid JSON (${e.message})`); return; }
  const { default: webpush } = await import('web-push');
  const pub = JSON.parse(await readFile(new URL('../config/push.json', import.meta.url), 'utf8')).publicKey;
  webpush.setVapidDetails(process.env.PAGES_URL || 'https://github.com', pub, key);
  for (const v of pick) {
    const body = JSON.stringify({ title: `New from ${v.channel}`, body: v.title, url: `./#/watch/${v.id}`, tag: v.id, image: v.thumb });
    for (const s of subs) {
      try { await webpush.sendNotification(s, body, { TTL: 6 * 3600 }); log(`alert sent: ${v.id}`); }
      catch (e) { log(`alert failed (${e.statusCode || ''}): ${e.body || e.message}`); }
    }
  }
}
