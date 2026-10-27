#!/usr/bin/env node
// youtube-transcript CLI. Usage and exit codes: run with --help, or see SKILL.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getTranscript, parseVideoId, toJson, toSrt, toText, trackList } from './lib.js';

const USAGE = `Usage: transcript.js <video-id-or-url> [options]

Options:
  --lang <code>      caption language: an exact match, else the same base language
                     (en matches en-US); manual captions before automatic ones.
                     Default: the video's main audio language, manual captions first.
  --list             list the caption tracks and exit
  --format <f>       text (default) | json | srt
  --json             same as --format json
  --no-timestamps    text without timestamps (one paragraph)
  --no-header        text without the "# …" provenance header
  --out <file>       write to a file instead of standard output
  -h, --help         show this help

Exit codes: 0 ok · 1 usage or unrecognized video · 2 no captions, or the video is unavailable
            3 language not available (the available languages are listed) · 4 rate-limited by YouTube
            5 any other failure`;

function parseArgs(argv) {
  const opts = { format: 'text', timestamps: true, header: true };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--lang') opts.lang = value();
    else if (a === '--list') opts.list = true;
    else if (a === '--format') opts.format = value();
    else if (a === '--json') opts.format = 'json';
    else if (a === '--no-timestamps') opts.timestamps = false;
    else if (a === '--no-header') opts.header = false;
    else if (a === '--out') opts.out = value();
    else if (a.startsWith('-')) throw new Error(`unknown option ${a}`);
    else rest.push(a);
  }
  if (!opts.help && rest.length !== 1) throw new Error('give exactly one video ID or URL');
  if (!['text', 'json', 'srt'].includes(opts.format)) throw new Error(`unknown format "${opts.format}"`);
  opts.input = rest[0];
  return opts;
}

// Test-only: route every request to fixture files instead of the network.
// YT_TRANSCRIPT_FIXTURES=<dir> holding page.html, player.json and timedtext.xml.
function fixtureFetch(dir) {
  const file = (name) => readFileSync(join(dir, name), 'utf8');
  return async (url) => {
    if (url.includes('/youtubei/v1/player')) return new Response(file('player.json'), { status: 200 });
    if (url.includes('/watch?v=')) return new Response(file('page.html'), { status: 200 });
    return new Response(file('timedtext.xml'), { status: 200 });
  };
}

function emit(text, out) {
  if (out) {
    writeFileSync(out, text, 'utf8');
    process.stderr.write(`wrote ${out}\n`);
  } else {
    process.stdout.write(text);
  }
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n\n${USAGE}\n`);
    return 1;
  }
  if (opts.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const id = parseVideoId(opts.input);
  if (!id) {
    process.stderr.write(`Not a YouTube video ID or URL: ${opts.input}\n`);
    return 1;
  }
  const fetchImpl = process.env.YT_TRANSCRIPT_FIXTURES ? fixtureFetch(process.env.YT_TRANSCRIPT_FIXTURES) : undefined;

  try {
    const result = await getTranscript(id, { lang: opts.lang, listOnly: opts.list, fetchImpl });
    if (!result.entries.length) {
      process.stderr.write(`The caption track for ${id} is empty.\n`);
      return 2;
    }
    const text = opts.format === 'json' ? toJson(result)
      : opts.format === 'srt' ? toSrt(result)
        : toText(result, { timestamps: opts.timestamps, withHeader: opts.header });
    emit(text, opts.out);
    return 0;
  } catch (err) {
    switch (err.name) {
      case 'StopAfterTracks':
        emit(trackList(err.info), opts.out);
        return 0;
      case 'LanguageNotAvailable':
        process.stderr.write(`${err.message}. Available:\n${trackList(err.info)}`);
        return 3;
      case 'YoutubeTranscriptDisabledError':
      case 'YoutubeTranscriptNotAvailableError':
        process.stderr.write(`No captions available for ${id} (${err.message}).\n`);
        return 2;
      case 'YoutubeTranscriptVideoUnavailableError':
        process.stderr.write(`Video ${id} is unavailable (private, removed, age- or region-restricted).\n`);
        return 2;
      case 'YoutubeTranscriptTooManyRequestError':
        process.stderr.write('YouTube is rate-limiting these requests. Wait before trying again; do not retry in a loop.\n');
        return 4;
      case 'YoutubeTranscriptInvalidVideoIdError':
        process.stderr.write(`Not a YouTube video ID or URL: ${opts.input}\n`);
        return 1;
      default:
        process.stderr.write(`Failed to fetch the transcript for ${id}: ${err.name}: ${err.message}\n`);
        return 5;
    }
  }
}

process.exitCode = await main();
