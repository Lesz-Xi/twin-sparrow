// Core of the youtube-transcript skill: video-ID parsing, caption-track choice, entity decoding,
// timestamp formatting, chapters and output formats. Network access goes through
// youtube-transcript-plus; every request is routed through an injectable fetch, so the whole
// pipeline can be tested offline against fixtures.
import { readFileSync } from 'node:fs';
import { YoutubeTranscript } from 'youtube-transcript-plus';

const LIBRARY_PKG = new URL('./node_modules/youtube-transcript-plus/package.json', import.meta.url);
export const LIBRARY = (() => {
  try {
    return `youtube-transcript-plus ${JSON.parse(readFileSync(LIBRARY_PKG, 'utf8')).version}`;
  } catch {
    return 'youtube-transcript-plus (version unknown)';
  }
})();

// The library's own default; used when a hook is called without one.
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** A YouTube video ID from an ID or any common YouTube URL form; null if none. */
export function parseVideoId(input) {
  if (typeof input !== 'string') return null;
  const s = input.trim();
  if (VIDEO_ID.test(s)) return s;
  let url;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/')[1] ?? '';
    return VIDEO_ID.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    if (v && VIDEO_ID.test(v)) return v;
    const m = url.pathname.match(/^\/(?:shorts|live|embed|v|e)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/);
    if (m) return m[1];
  }
  return null;
}

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * Decode HTML entities left in caption text. YouTube's caption XML is often encoded twice
 * ("&amp;gt;"); the library decodes once, so up to two more passes are applied here.
 */
export function decodeEntities(text) {
  let out = String(text ?? '');
  for (let pass = 0; pass < 2; pass++) {
    const next = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body) => {
      if (body[0] === '#') {
        const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
      }
      const named = NAMED_ENTITIES[body.toLowerCase()];
      return named ?? match;
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

/** Caption text on one line: entities decoded, internal line breaks and runs of space collapsed. */
export function cleanText(text) {
  return decodeEntities(text).replace(/\s+/g, ' ').trim();
}

/** "m:ss", or "h:mm:ss" when withHours (chosen once per transcript, so a file never mixes forms). */
export function formatTimestamp(seconds, withHours) {
  const t = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return withHours ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * Factor that turns the library's offsets into seconds. youtube-transcript-plus 1.2 parses
 * <text start="…"> and returns seconds; releases that parsed the srv3 format returned
 * milliseconds. Detect it against the video's length rather than assume either.
 */
export function offsetScale(rawEntries, lengthSeconds) {
  const end = rawEntries.reduce((mx, e) => Math.max(mx, (Number(e.offset) || 0) + (Number(e.duration) || 0)), 0);
  const length = Number(lengthSeconds) || 0;
  if (length > 0) return end > length * 3 ? 0.001 : 1;
  return end > 24 * 3600 ? 0.001 : 1; // without a length, an "end" past one day can only be milliseconds
}

/** Chapters from a description: lines starting with a timestamp, only when the first is 0:00. */
export function parseChapters(description) {
  const chapters = [];
  for (const line of String(description ?? '').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s*[-–—:|]?\s+(\S.*?)\s*$/);
    if (!m) continue;
    const start = (Number(m[1] ?? 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
    chapters.push({ start, title: m[4] });
  }
  if (chapters.length < 2 || chapters[0].start !== 0) return [];
  return chapters;
}

const baseLang = (code) => String(code ?? '').toLowerCase().split('-')[0];

/** Normalized caption tracks, marking the one YouTube pairs with the video's main audio. */
export function describeTracks(tracklist) {
  const raw = tracklist?.captionTracks ?? [];
  const audio = tracklist?.audioTracks?.[tracklist?.defaultAudioTrackIndex ?? 0];
  const mainIndex = audio?.defaultCaptionTrackIndex ?? audio?.captionTrackIndices?.[0] ?? null;
  return raw.map((t, index) => ({
    index,
    lang: t.languageCode ?? '',
    kind: t.kind === 'asr' ? 'automatic' : 'manual',
    name: t.name?.simpleText ?? (t.name?.runs ?? []).map((r) => r.text).join('') ?? '',
    main: index === mainIndex,
  }));
}

/**
 * Choose a caption track.
 * - With lang: an exact language match, else the same base language (en matches en-US);
 *   manual captions before automatic ones.
 * - Without lang: the main audio's own language, manual captions first. Videos with dubbed
 *   audio list one automatic track per dub; those are not translations of the original.
 *   If YouTube marks no main track: manual English, automatic English, any manual, the first.
 * Returns { track, reason } or { track: null, reason } when nothing matches.
 */
export function chooseTrack(tracks, { lang } = {}) {
  const manualFirst = (list) => list.find((t) => t.kind === 'manual') ?? list.find((t) => t.main) ?? list[0];
  if (lang) {
    const want = lang.toLowerCase();
    const exact = tracks.filter((t) => t.lang.toLowerCase() === want);
    const close = exact.length ? exact : tracks.filter((t) => baseLang(t.lang) === baseLang(want));
    if (!close.length) return { track: null, reason: `no caption track in "${lang}"` };
    const track = manualFirst(close);
    const how = exact.length ? `requested "${lang}"` : `requested "${lang}"; closest track is "${track.lang}"`;
    return { track, reason: `${how}, ${track.kind} captions` };
  }
  const main = tracks.find((t) => t.main);
  if (main) {
    const same = tracks.filter((t) => baseLang(t.lang) === baseLang(main.lang));
    const track = same.find((t) => t.kind === 'manual') ?? main;
    return { track, reason: `the video's main audio language ("${track.lang}"), ${track.kind} captions` };
  }
  const english = tracks.filter((t) => baseLang(t.lang) === 'en');
  const track = english.find((t) => t.kind === 'manual') ?? english[0]
    ?? tracks.find((t) => t.kind === 'manual') ?? tracks[0] ?? null;
  return track
    ? { track, reason: `no main track marked by YouTube; chose "${track.lang}", ${track.kind} captions` }
    : { track: null, reason: 'the video has no caption tracks' };
}

/** Raised from inside the player hook to stop before the transcript download. */
export class StopAfterTracks extends Error {
  constructor(kind, info) {
    super(kind === 'list' ? 'tracks listed' : info.reason);
    this.name = kind === 'list' ? 'StopAfterTracks' : 'LanguageNotAvailable';
    this.info = info;
  }
}

/**
 * Fetch a transcript.
 * options: lang (language code), listOnly (stop after reading the tracks), fetchImpl (for tests).
 * Returns { video, tracks, chosen: {track, reason}, entries: [{start, duration, text}], retrieved, library }.
 * Errors: the library's named errors, or StopAfterTracks (name "LanguageNotAvailable" or, with
 * listOnly, "StopAfterTracks" carrying { video, tracks }).
 */
export async function getTranscript(videoId, { lang, listOnly = false, fetchImpl = globalThis.fetch } = {}) {
  let video = null;
  let tracks = [];
  let chosen = null;

  const call = (p) => fetchImpl(p.url, {
    method: p.method || 'GET',
    headers: {
      'User-Agent': p.userAgent || DEFAULT_USER_AGENT,
      ...(p.lang ? { 'Accept-Language': p.lang } : {}),
      ...(p.headers || {}),
    },
    body: p.body,
  });

  const playerFetch = async (p) => {
    const res = await call(p);
    if (!res.ok) return res;
    let json;
    try {
      json = await res.clone().json();
    } catch {
      return res;
    }
    const d = json?.videoDetails ?? {};
    video = {
      id: d.videoId ?? videoId,
      title: d.title ?? null,
      author: d.author ?? null,
      channelId: d.channelId ?? null,
      lengthSeconds: Number(d.lengthSeconds) || null,
      description: d.shortDescription ?? '',
    };
    const tracklist = json?.captions?.playerCaptionsTracklistRenderer ?? json?.playerCaptionsTracklistRenderer;
    if (!tracklist?.captionTracks?.length) return res; // let the library report "disabled" or "not available"
    tracks = describeTracks(tracklist);
    chosen = chooseTrack(tracks, { lang });
    if (listOnly) throw new StopAfterTracks('list', { video, tracks, chosen });
    if (!chosen.track) throw new StopAfterTracks('lang', { video, tracks, chosen, reason: chosen.reason });
    // The library downloads tracks[0] when no lang is given: put the chosen track first.
    const list = tracklist.captionTracks;
    list.unshift(...list.splice(chosen.track.index, 1));
    return new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  const raw = await YoutubeTranscript.fetchTranscript(videoId, {
    videoFetch: call,
    playerFetch,
    transcriptFetch: call,
  });

  const scale = offsetScale(raw, video?.lengthSeconds);
  const entries = raw
    .map((e) => ({
      start: Math.round((Number(e.offset) || 0) * scale * 1000) / 1000,
      duration: Math.round((Number(e.duration) || 0) * scale * 1000) / 1000,
      text: cleanText(e.text),
    }))
    .filter((e) => e.text);

  return { video, tracks, chosen, entries, retrieved: new Date().toISOString(), library: LIBRARY };
}

const kindCounts = (tracks) => {
  const manual = tracks.filter((t) => t.kind === 'manual').length;
  return `${tracks.length} (${manual} manual, ${tracks.length - manual} automatic)`;
};

/** Whether timestamps need an hour field, decided once for the whole transcript. */
export function needsHours(result) {
  const last = result.entries.at(-1);
  const end = Math.max(Number(result.video?.lengthSeconds) || 0, last ? last.start + last.duration : 0);
  return end >= 3600;
}

/** The "# …" provenance header for text output. */
export function header(result) {
  const v = result.video ?? {};
  const t = result.chosen?.track;
  const hours = needsHours(result);
  const lines = [
    `Title: ${v.title ?? '(unknown)'}`,
    `Channel: ${v.author ?? '(unknown)'}${v.lengthSeconds ? ` · length ${formatTimestamp(v.lengthSeconds, hours)} (${v.lengthSeconds} s)` : ''}`,
    `URL: https://youtu.be/${v.id ?? ''}`,
    t ? `Track: ${t.name || t.lang} · "${t.lang}" · ${t.kind} captions (${result.chosen.reason})` : 'Track: (unknown)',
    `Tracks available: ${kindCounts(result.tracks)}; list them with --list`,
    `Retrieved: ${result.retrieved} · ${result.library}`,
    'Text: HTML entities decoded and whitespace collapsed; nothing else changed. Automatic captions can be misheard.',
    `Timestamps: start of each caption entry, ${hours ? 'h:mm:ss' : 'm:ss'}`,
  ];
  const chapters = parseChapters(v.description);
  if (chapters.length) {
    lines.push('Chapters (from the description):');
    for (const c of chapters) lines.push(`  ${formatTimestamp(c.start, hours)} ${c.title}`);
  }
  return lines.map((l) => `# ${l}`).join('\n') + '\n#\n';
}

/** Text output: optional header, then "[timestamp] text" lines, or one paragraph without timestamps. */
export function toText(result, { timestamps = true, withHeader = true } = {}) {
  const hours = needsHours(result);
  const body = timestamps
    ? result.entries.map((e) => `[${formatTimestamp(e.start, hours)}] ${e.text}`).join('\n')
    : result.entries.map((e) => e.text).join(' ');
  return (withHeader ? header(result) : '') + body + '\n';
}

/** JSON output, stable field names (schema "youtube-transcript/2"). */
export function toJson(result) {
  const v = result.video ?? {};
  return JSON.stringify({
    schema: 'youtube-transcript/2',
    video: { id: v.id, url: `https://youtu.be/${v.id}`, title: v.title, author: v.author, channelId: v.channelId, lengthSeconds: v.lengthSeconds },
    track: result.chosen?.track ? { ...result.chosen.track, reason: result.chosen.reason } : null,
    tracks: result.tracks,
    chapters: parseChapters(v.description),
    retrieved: result.retrieved,
    library: result.library,
    entries: result.entries,
  }, null, 2) + '\n';
}

const srtTime = (seconds) => {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(r).padStart(3, '0')}`;
};

/** SubRip output. A cue ends at its own end, or at the next cue's start if that comes first. */
export function toSrt(result) {
  return result.entries.map((e, i) => {
    const next = result.entries[i + 1];
    const end = next ? Math.min(e.start + e.duration, next.start) : e.start + e.duration;
    return `${i + 1}\n${srtTime(e.start)} --> ${srtTime(Math.max(end, e.start))}\n${e.text}\n`;
  }).join('\n');
}

/** The track list for --list. */
export function trackList(info) {
  const v = info.video ?? {};
  const rows = info.tracks.map((t) => {
    const marks = [t.main ? 'main audio' : '', info.chosen?.track?.index === t.index ? 'default choice' : '']
      .filter(Boolean).join(', ');
    return `${String(t.index).padStart(3)}  ${t.lang.padEnd(8)} ${t.kind.padEnd(9)} ${t.name}${marks ? `  [${marks}]` : ''}`;
  });
  return [
    `# ${v.title ?? '(unknown)'} · ${v.author ?? '(unknown)'} · https://youtu.be/${v.id ?? ''}`,
    `# ${kindCounts(info.tracks)} caption tracks. Use --lang <code> to choose one.`,
    '  #  lang     kind      name',
    ...rows,
  ].join('\n') + '\n';
}
