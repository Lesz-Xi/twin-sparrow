// Offline tests for lib.js. The end-to-end cases run youtube-transcript-plus's real pipeline
// against fixtures through an injected fetch; nothing here touches the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  chooseTrack, cleanText, decodeEntities, describeTracks, formatTimestamp, getTranscript,
  needsHours, offsetScale, parseChapters, parseVideoId, toJson, toSrt, toText,
} from '../lib.js';

const FIX = new URL('./fixtures/', import.meta.url);
const read = (name) => readFileSync(new URL(name, FIX), 'utf8');
const player = () => JSON.parse(read('player.json'));

// Each track's URL gets different captions, so a test can tell which track was downloaded.
const xml = (text) => `<transcript><text start="1" dur="1">${text}</text></transcript>`;
function fakeFetch({ playerJson = player(), calls = [] } = {}) {
  return async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET' });
    if (url.includes('/watch?v=')) return new Response(read('page.html'), { status: 200 });
    if (url.includes('/youtubei/v1/player')) return new Response(JSON.stringify(playerJson), { status: 200 });
    if (url.includes('kind=asr') && url.includes('lang=en')) return new Response(xml('WRONG: automatic English'), { status: 200 });
    if (url.includes('lang=ar')) return new Response(xml('WRONG: Arabic dub'), { status: 200 });
    if (url.includes('lang=fr-FR')) return new Response(xml('Bonjour.'), { status: 200 });
    if (url.includes('lang=en')) return new Response(read('timedtext.xml'), { status: 200 });
    return new Response('not found', { status: 404 });
  };
}

test('parseVideoId accepts IDs and the common URL forms', () => {
  const id = 'gkCgBMoDHrA';
  for (const input of [
    id,
    `https://youtu.be/${id}`,
    `https://youtu.be/${id}?si=abc&t=42`,
    `https://www.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/watch?feature=share&v=${id}&t=1m2s`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://music.youtube.com/watch?v=${id}`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/live/${id}?si=x`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `youtube.com/watch?v=${id}`,
    `  ${id}  `,
  ]) assert.equal(parseVideoId(input), id, input);
});

test('parseVideoId rejects what is not a video', () => {
  for (const input of ['', 'short', 'https://example.com/watch?v=gkCgBMoDHrA', 'https://www.youtube.com/@semafor',
    'https://youtu.be/', 'https://www.youtube.com/watch?v=tooShort', null, undefined]) {
    assert.equal(parseVideoId(input), null, String(input));
  }
});

test('decodeEntities undoes the second encoding the library leaves behind', () => {
  assert.equal(decodeEntities('&gt;&gt; Hello'), '>> Hello');
  assert.equal(decodeEntities('&amp;gt;'), '>');
  assert.equal(decodeEntities('It&#39;s'), "It's");
  assert.equal(decodeEntities('It&#x27;s &quot;so&quot;'), 'It\'s "so"');
  assert.equal(decodeEntities('AT&amp;T'), 'AT&T');
  assert.equal(decodeEntities('&unknown; stays'), '&unknown; stays');
  assert.equal(decodeEntities('plain text'), 'plain text');
  assert.equal(cleanText('Line one\nline  two&nbsp;'), 'Line one line two');
});

test('formatTimestamp keeps one form per transcript', () => {
  assert.equal(formatTimestamp(0, false), '0:00');
  assert.equal(formatTimestamp(75.9, false), '1:15');
  assert.equal(formatTimestamp(59, true), '0:00:59');
  assert.equal(formatTimestamp(3725.4, true), '1:02:05');
  assert.equal(formatTimestamp(-3, false), '0:00');
});

test('offsetScale tells seconds from milliseconds', () => {
  const secs = [{ offset: 0.5, duration: 2 }, { offset: 4160, duration: 3 }];
  const ms = [{ offset: 500, duration: 2000 }, { offset: 4_160_000, duration: 3000 }];
  assert.equal(offsetScale(secs, 4163), 1);
  assert.equal(offsetScale(ms, 4163), 0.001);
  assert.equal(offsetScale(secs, null), 1);
  assert.equal(offsetScale(ms, null), 0.001);
});

test('parseChapters reads YouTube chapters and nothing else', () => {
  assert.deepEqual(parseChapters('Intro\n0:00 Opening\n3:18 What CEOs get wrong\n1:01:50 Interview Takeaways'), [
    { start: 0, title: 'Opening' }, { start: 198, title: 'What CEOs get wrong' }, { start: 3710, title: 'Interview Takeaways' },
  ]);
  assert.deepEqual(parseChapters('0:00 - Start\n1:05 — Next'), [{ start: 0, title: 'Start' }, { start: 65, title: 'Next' }]);
  assert.deepEqual(parseChapters('2:00 Highlight\n5:00 Another'), [], 'chapters must start at 0:00');
  assert.deepEqual(parseChapters('0:00 Only one'), [], 'one timestamp is not a chapter list');
  assert.deepEqual(parseChapters(''), []);
});

test('describeTracks marks the main audio track and the kind', () => {
  const tracks = describeTracks(player().captions.playerCaptionsTracklistRenderer);
  assert.deepEqual(tracks.map((t) => [t.lang, t.kind, t.main]), [
    ['ar', 'automatic', false], ['en', 'automatic', true], ['fr-FR', 'manual', false], ['en', 'manual', false],
  ]);
  assert.equal(tracks[0].name, 'Arabic (auto-generated)');
  assert.equal(tracks[2].name, 'French (France)');
});

test('chooseTrack: by default, the main audio language, manual captions first', () => {
  const tracks = describeTracks(player().captions.playerCaptionsTracklistRenderer);
  const { track, reason } = chooseTrack(tracks);
  assert.equal(track.index, 3);
  assert.match(reason, /main audio language/);
});

test('chooseTrack: never the first-listed dub when the main track is automatic', () => {
  const tl = player().captions.playerCaptionsTracklistRenderer;
  tl.captionTracks.splice(3, 1); // drop manual English
  const { track } = chooseTrack(describeTracks(tl));
  assert.equal(track.lang, 'en');
  assert.equal(track.kind, 'automatic');
});

test('chooseTrack: a requested language, exact or by base, manual first', () => {
  const tracks = describeTracks(player().captions.playerCaptionsTracklistRenderer);
  assert.equal(chooseTrack(tracks, { lang: 'en' }).track.index, 3);
  assert.equal(chooseTrack(tracks, { lang: 'EN' }).track.index, 3);
  const fr = chooseTrack(tracks, { lang: 'fr' });
  assert.equal(fr.track.lang, 'fr-FR');
  assert.match(fr.reason, /closest track is "fr-FR"/);
  assert.equal(chooseTrack(tracks, { lang: 'en-GB' }).track.index, 3);
  const de = chooseTrack(tracks, { lang: 'de' });
  assert.equal(de.track, null);
  assert.match(de.reason, /no caption track in "de"/);
});

test('chooseTrack: without a main track, manual English, then automatic English, then the rest', () => {
  const t = (lang, kind) => ({ lang, kind, name: lang, main: false });
  const pick = (list) => chooseTrack(list.map((x, index) => ({ ...x, index }))).track;
  assert.equal(pick([t('ar', 'automatic'), t('en', 'automatic'), t('en', 'manual')]).index, 2);
  assert.equal(pick([t('ar', 'automatic'), t('en', 'automatic')]).index, 1);
  assert.equal(pick([t('ar', 'automatic'), t('ja', 'manual')]).index, 1);
  assert.equal(pick([t('ar', 'automatic')]).index, 0);
  assert.equal(chooseTrack([]).track, null);
});

test('getTranscript downloads the chosen track, in seconds, decoded', async () => {
  const calls = [];
  const r = await getTranscript('AAAAAAAAAAA', { fetchImpl: fakeFetch({ calls }) });
  assert.equal(r.chosen.track.lang, 'en');
  assert.equal(r.chosen.track.kind, 'manual');
  assert.deepEqual(r.entries.map((e) => e.start), [0.5, 3, 44.9, 80.25]);
  assert.deepEqual(r.entries.map((e) => e.text), ['>> Hello there.', "It's a test & more.", 'Line one line two', 'The end.']);
  assert.equal(r.video.title, 'Fixture talk');
  assert.equal(r.video.lengthSeconds, 95);
  const transcriptCall = calls.find((c) => c.url.includes('/api/timedtext'));
  assert.ok(transcriptCall.url.includes('lang=en') && !transcriptCall.url.includes('kind=asr'), transcriptCall.url);
});

test('getTranscript honours --lang and reports a missing language with the list', async () => {
  const fr = await getTranscript('AAAAAAAAAAA', { lang: 'fr', fetchImpl: fakeFetch() });
  assert.deepEqual(fr.entries.map((e) => e.text), ['Bonjour.']);
  await assert.rejects(getTranscript('AAAAAAAAAAA', { lang: 'de', fetchImpl: fakeFetch() }), (err) => {
    assert.equal(err.name, 'LanguageNotAvailable');
    assert.equal(err.info.tracks.length, 4);
    return true;
  });
});

test('getTranscript listOnly stops before any transcript download', async () => {
  const calls = [];
  await assert.rejects(getTranscript('AAAAAAAAAAA', { listOnly: true, fetchImpl: fakeFetch({ calls }) }), (err) => {
    assert.equal(err.name, 'StopAfterTracks');
    assert.equal(err.info.chosen.track.index, 3);
    return true;
  });
  assert.ok(!calls.some((c) => c.url.includes('/api/timedtext')));
});

test('getTranscript surfaces the library error when captions are disabled', async () => {
  const p = player();
  delete p.captions;
  await assert.rejects(getTranscript('AAAAAAAAAAA', { fetchImpl: fakeFetch({ playerJson: p }) }),
    (err) => err.name === 'YoutubeTranscriptDisabledError');
});

test('text output: provenance header, chapters and one timestamp form', async () => {
  const r = await getTranscript('AAAAAAAAAAA', { fetchImpl: fakeFetch() });
  const out = toText(r);
  assert.match(out, /^# Title: Fixture talk\n/);
  assert.match(out, /# Track: English · "en" · manual captions \(the video's main audio language \("en"\), manual captions\)/);
  assert.match(out, /# Tracks available: 4 \(2 manual, 2 automatic\)/);
  assert.match(out, /# Chapters \(from the description\):\n#   0:00 Opening\n#   0:45 Middle\n#   1:20 End/);
  assert.match(out, /\n\[0:00\] >> Hello there\.\n\[0:03\] It's a test & more\.\n\[0:44\] Line one line two\n\[1:20\] The end\.\n$/);
  assert.equal(toText(r, { withHeader: false, timestamps: false }), ">> Hello there. It's a test & more. Line one line two The end.\n");
});

test('hour-long transcripts use h:mm:ss throughout', async () => {
  const p = player();
  p.videoDetails.lengthSeconds = '4163';
  const r = await getTranscript('AAAAAAAAAAA', { fetchImpl: fakeFetch({ playerJson: p }) });
  assert.equal(needsHours(r), true);
  assert.match(toText(r, { withHeader: false }), /^\[0:00:00\] >> Hello there\.\n\[0:00:03\]/);
});

test('json and srt outputs', async () => {
  const r = await getTranscript('AAAAAAAAAAA', { fetchImpl: fakeFetch() });
  const j = JSON.parse(toJson(r));
  assert.equal(j.schema, 'youtube-transcript/2');
  assert.equal(j.track.kind, 'manual');
  assert.equal(j.chapters.length, 3);
  assert.equal(j.entries.length, 4);
  const srt = toSrt(r);
  assert.match(srt, /^1\n00:00:00,500 --> 00:00:02,600\n>> Hello there\.\n/);
  assert.match(srt, /\n4\n00:01:20,250 --> 00:01:24,250\nThe end\.\n$/);
});
