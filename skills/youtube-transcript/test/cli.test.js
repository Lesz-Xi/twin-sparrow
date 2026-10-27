// Offline tests for transcript.js: the real CLI, with requests routed to fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../transcript.js', import.meta.url));
const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));

function run(args, { fixtures = true } = {}) {
  const env = { ...process.env };
  if (fixtures) env.YT_TRANSCRIPT_FIXTURES = FIXTURES;
  else delete env.YT_TRANSCRIPT_FIXTURES;
  return spawnSync(process.execPath, [CLI, ...args], { env, encoding: 'utf8', timeout: 20_000 });
}

test('--help prints usage and exits 0', () => {
  const r = run(['--help'], { fixtures: false });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Usage: transcript\.js <video-id-or-url>/);
  assert.match(r.stdout, /Exit codes:/);
});

test('usage errors exit 1 without touching the network', () => {
  for (const args of [[], ['a', 'b'], ['--format', 'xml', 'AAAAAAAAAAA'], ['--bogus', 'AAAAAAAAAAA'], ['--lang']]) {
    const r = run(args, { fixtures: false });
    assert.equal(r.status, 1, args.join(' '));
    assert.match(r.stderr, /Usage:/);
  }
  const bad = run(['https://example.com/x'], { fixtures: false });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Not a YouTube video ID or URL/);
});

test('default run: header and transcript on stdout', () => {
  const r = run(['https://youtu.be/AAAAAAAAAAA?si=x']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^# Title: Fixture talk\n/);
  assert.match(r.stdout, /# Track: English · "en" · manual captions/);
  assert.match(r.stdout, /\n\[0:00\] >> Hello there\.\n/);
});

test('--list shows every track and marks the main audio and the default choice', () => {
  const r = run(['AAAAAAAAAAA', '--list']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /4 \(2 manual, 2 automatic\) caption tracks/);
  assert.match(r.stdout, /en +automatic +English \(auto-generated\) +\[main audio\]/);
  assert.match(r.stdout, /en +manual +English +\[default choice\]/);
});

test('a missing language exits 3 and lists the tracks', () => {
  const r = run(['AAAAAAAAAAA', '--lang', 'de']);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /no caption track in "de"\. Available:/);
  assert.match(r.stderr, /fr-FR/);
});

test('--format srt, --json and --no-header --no-timestamps', () => {
  const srt = run(['AAAAAAAAAAA', '--format', 'srt']);
  assert.equal(srt.status, 0, srt.stderr);
  assert.match(srt.stdout, /^1\n00:00:00,500 --> /);
  const json = run(['AAAAAAAAAAA', '--json']);
  assert.equal(JSON.parse(json.stdout).video.title, 'Fixture talk');
  const plain = run(['AAAAAAAAAAA', '--no-header', '--no-timestamps']);
  assert.equal(plain.stdout, ">> Hello there. It's a test & more. Line one line two The end.\n");
});

test('--out writes the file and reports it on stderr', () => {
  const dir = mkdtempSync(join(tmpdir(), 'yt-transcript-test-'));
  try {
    const out = join(dir, 'transcript.txt');
    const r = run(['AAAAAAAAAAA', '--out', out]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^wrote /);
    assert.match(readFileSync(out, 'utf8'), /^# Title: Fixture talk/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
