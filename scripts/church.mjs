// New Life Church (Gladstone): every sermon by passage, plus a best guess at next Sunday's passage.
// Reads the church's own podcast feed and live-stream page. Links only: audio and talk sheets stay on their site.
import { readFile } from 'node:fs/promises';
import { parseFeed, isoDate } from '../js/sources/rss.js';

const log = (...a) => console.log('church:', ...a);

// "John 20 | One Story" -> { passage: 'John 20', series: 'One Story' }
function split(title) {
  const [passage, ...rest] = String(title || '').split('|').map((s) => s.trim());
  return { passage, series: rest.join(' | ') };
}
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function fromFeed(http, url) {
  const r = await http(url);
  if (!r.ok) throw new Error(`feed HTTP ${r.status}`);
  const xml = await r.text();
  const { items } = parseFeed(xml);
  // the speaker is in <itunes:author> per episode
  const authors = xml.split(/<item[\s>]/i).slice(1).map((c) => clean((c.match(/<itunes:author>([\s\S]*?)<\/itunes:author>/i) || [])[1]).replace(/<!\[CDATA\[|\]\]>/g, ''));
  return items.map((it, i) => ({ ...split(it.title), date: isoDate(it.date), pastor: authors[i] || '', link: it.link, audio: it.audio || '' }));
}

// Squarespace lists older episodes as JSON pages; used once to fill the archive back to 2021.
async function backfill(http, base) {
  const out = [];
  let url = `${base}?format=json`;
  for (let page = 0; url && page < 30; page++) {
    const r = await http(url, { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error(`json HTTP ${r.status}`);
    const j = await r.json();
    for (const it of j.items || []) {
      const sc = it.structuredContent || {};
      out.push({ ...split(it.title), date: it.publishOn ? new Date(it.publishOn).toISOString() : '', pastor: clean(sc.itunesAuthor || sc.author || ''), link: it.fullUrl ? new URL(it.fullUrl, base).href : '', audio: sc.audioAssetUrl || '' });
    }
    const next = j.pagination?.nextPageUrl;
    url = j.pagination?.nextPage && next ? new URL(next, base).href + (next.includes('format=json') ? '' : `${next.includes('?') ? '&' : '?'}format=json`) : '';
  }
  return out;
}

// The live-stream page links each campus to its stream; a scheduled stream's title often names the passage.
async function nextFromLivestream(http, cfg, lastDate) {
  const r = await http(cfg.livePage);
  if (!r.ok) throw new Error(`live page HTTP ${r.status}`);
  const html = await r.text();
  // the campus's own block on the page (the nav menu mentions every campus first)
  const m0 = new RegExp(`${cfg.campus}(?:(?!${cfg.campus})[\\s\\S]){0,600}?Live on`, 'i').exec(html);
  const at = m0 ? m0.index : html.search(new RegExp(cfg.campus, 'i'));
  const near = at >= 0 ? html.slice(Math.max(0, at - 2500), at + 2500) : '';
  const link = (near.match(/href="(https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|vimeo\.com|[\w.-]*boxcast\.[a-z]+)[^"]*)"/i) || [])[1] || '';
  log(`live link for ${cfg.campus}: ${link || 'none found'}`);
  log(`links near ${cfg.campus} (heading at ${at}, found ${!!m0}): ${[...near.matchAll(/href="([^"]+)"/g)].map((m) => `${m.index - 2500}:${m[1]}`).filter((x) => !x.includes('/assets/')).slice(0, 12).join(' ')} | iframes: ${[...html.matchAll(/(?:src|data-url|data-html)="([^"]*(?:youtube|vimeo|boxcast|live)[^"]*)"/gi)].map((m) => m[1].slice(0, 120)).slice(0, 6).join(' ')}`);
  const out = { liveUrl: link.replace(/&amp;/g, '&') };
  const ch = link.match(/youtube\.com\/(?:channel\/(UC[\w-]{22})|(@[\w.-]+))/);
  if (!ch) return out;
  let id = ch[1];
  if (!id) {
    const p = await http(`https://www.youtube.com/${ch[2]}`, { headers: { 'accept-language': 'en-US,en' } });
    id = ((await p.text()).match(/"externalId":"(UC[\w-]{22})"/) || [])[1];
  }
  if (!id) return out;
  const f = await http(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
  const xml = await f.text();
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => ({ title: clean((m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1]), date: (m[1].match(/<published>([^<]+)/) || [])[1] }));
  log(`youtube newest titles: ${entries.slice(0, 4).map((x) => `${x.date?.slice(0, 10)} ${x.title}`).join(' / ')}`);
  // a title published after the last sermon that looks like "Book 12" or "Book 12:1-9"
  const hit = entries.find((x) => Date.parse(x.date) > Date.parse(lastDate || 0) && /\b[1-3]?\s?[A-Z][a-z]+\.?\s\d+/.test(x.title));
  if (hit) out.next = { passage: split(hit.title).passage.replace(/\s*[-–]\s*(Gladstone|New Life).*$/i, ''), source: 'the livestream title', title: hit.title };
  return out;
}

// No posted title: if the last two sermons walked through one book a chapter at a time, guess the next chapter.
function nextFromPattern(sermons, books) {
  const ref = (p) => { const m = String(p).match(/^([1-3]?\s?[A-Za-z ]+?)\s+(\d+)$/); return m && { book: m[1].trim(), c: +m[2] }; };
  const [a, b] = [ref(sermons[0]?.passage), ref(sermons[1]?.passage)];
  if (!a || !b || a.book !== b.book || a.c !== b.c + 1) return null;
  const bk = books.find((x) => x.n.toLowerCase() === a.book.toLowerCase() || x.a.toLowerCase() === a.book.toLowerCase());
  if (bk && a.c >= bk.c) return null;
  return { passage: `${a.book} ${a.c + 1}`, source: 'the pattern of the last two weeks', guess: true };
}

export async function syncChurch({ http, previous, root }) {
  const cfg = JSON.parse(await readFile(new URL('config/church.json', root), 'utf8'));
  const books = JSON.parse(await readFile(new URL('bible/books.json', root), 'utf8'));
  const old = (await previous('church.json')) || {};
  let sermons = await fromFeed(http, `${cfg.podcast}?format=rss`);
  log(`feed: ${sermons.length} sermons, newest ${sermons[0]?.date?.slice(0, 10)} ${sermons[0]?.passage}`);
  let archive = old.sermons || [];
  if (archive.length < 100) {
    try { const back = await backfill(http, cfg.podcast); log(`backfill: ${back.length} sermons`); archive = [...archive, ...back]; } catch (e) { log(`backfill failed: ${e.message}`); }
  }
  // merge, newest first, one entry per link (or date+passage)
  const seen = new Set();
  sermons = [...sermons, ...archive].filter((s) => s.passage && s.date).filter((s) => { const k = s.link || s.date.slice(0, 10) + s.passage; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((x, y) => y.date.localeCompare(x.date));
  let live = {};
  try { live = await nextFromLivestream(http, cfg, sermons[0]?.date); } catch (e) { log(`live page: ${e.message}`); }
  const next = live.next || nextFromPattern(sermons, books);
  log(`next passage: ${next ? `${next.passage} (from ${next.source})` : 'unknown'}`);
  return {
    updated: new Date().toISOString(),
    campus: cfg.campus, service: cfg.service, show: cfg.show !== false,
    live: live.liveUrl || cfg.livePage, page: cfg.page,
    next: next || null,
    sermons,
  };
}
