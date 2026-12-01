// YouTube's free public channel feeds (no API key). Shared by the sync job and the app.
import { decode } from './rss.js';

export const channelFeed = (id) => `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(id)}`;
export const playlistFeed = (id) => `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(id)}`;

const get = (s, re) => { const m = s.match(re); return m ? decode(m[1].trim()) : ''; };

export function parseYouTube(xml) {
  xml = String(xml || '');
  const head = xml.split(/<entry[\s>]/i)[0];
  const entries = xml.split(/<entry[\s>]/i).slice(1).map((raw) => {
    const c = raw.split(/<\/entry>/i)[0];
    const id = get(c, /<yt:videoId>([^<]+)</i);
    const link = get(c, /<link[^>]+rel="alternate"[^>]+href="([^"]+)"/i) || get(c, /<link[^>]+href="([^"]+)"/i);
    return {
      id,
      title: get(c, /<title>([\s\S]*?)<\/title>/i),
      channelId: get(c, /<yt:channelId>([^<]+)</i),
      author: get(c, /<author>\s*<name>([\s\S]*?)<\/name>/i),
      date: get(c, /<published>([^<]+)</i),
      desc: get(c, /<media:description>([\s\S]*?)<\/media:description>/i).slice(0, 600),
      thumb: get(c, /<media:thumbnail[^>]+url="([^"]+)"/i) || (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : ''),
      views: +get(c, /<media:statistics[^>]+views="(\d+)"/i) || 0,
      short: /\/shorts\//.test(link),
    };
  }).filter((v) => v.id);
  return {
    title: get(head, /<title>([\s\S]*?)<\/title>/i),
    channelId: get(head, /<yt:channelId>([^<]+)</i),
    entries,
  };
}

// Words that hide a video in Clean mode. Editable on the phone in Tune.
export const CLEAN_WORDS = [
  'bikini', 'swimsuit', 'lingerie', 'twerk', 'thirst trap', 'hot girl', 'hottest', 'sexy', 'onlyfans', 'try-on haul',
  'try on haul', 'braless', 'cleavage', 'booty', 'see-through', 'see through', 'skimpy', 'strip club', 'stripper',
  'hooters', 'playboy', 'nsfw', '18+', 'thicc', 'baddie', 'gym girl', 'bodycount', 'body count',
];
