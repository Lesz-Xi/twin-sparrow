---
name: youtube-transcript
description: Fetch a YouTube video's captions as a timestamped transcript, with its provenance (title, channel, length, the caption track used and whether it is manual or automatic, the retrieval time, the chapters), for summaries, constructive-learning reports and quotation checks. Use when given a YouTube URL or video ID and its transcript is needed, to list a video's caption languages, or to save a transcript beside a report. Formats are text, JSON and SRT.
metadata:
  version: 2.0.0
---

# YouTube Transcript (v2.0)

*v2.0 (2026-10-28) is a rebuild. It fixes three defects of v1:*
- *it took the first caption track YouTube listed, which can be an automatic track of a dubbed audio language;*
- *its timestamps were 1,000 times too small;*
- *it left HTML entities such as `&gt;` in the text.*

*It adds track selection, provenance, chapters and output formats, plus offline tests. The v1 files are archived in `~/.agents/skills/_archive/youtube-transcript-2026-10-28/`.*

## Where it runs

The runnable copy, with the script and its installed dependency, is:

```
~/.twin-sparrow/agent/skills/youtube-transcript/
```

That folder is a link to the versioned source, `skills/youtube-transcript/` in the Twin-Sparrow repo (`~/Developer/Twin-Sparrow`). Edit it there.

Copies of this skill loaded from the Twin-Sparrow plugin carry this file only, so always run the script by that path:

```bash
node ~/.twin-sparrow/agent/skills/youtube-transcript/transcript.js <video-id-or-url>
```

- **First run on a new machine:** `cd ~/.twin-sparrow/agent/skills/youtube-transcript && npm install`.
- **Node:** 18 or later.
- **Cost and access:** free. No API key; it reads YouTube's public caption data through `youtube-transcript-plus`, pinned to 1.2.0.

## Usage

```bash
T=~/.twin-sparrow/agent/skills/youtube-transcript/transcript.js
node $T https://youtu.be/gkCgBMoDHrA                    # header + "[timestamp] text" lines
node $T gkCgBMoDHrA --list                              # every caption track, and which one is the default
node $T gkCgBMoDHrA --lang fr                           # a language: exact, else closest (fr → fr-FR)
node $T gkCgBMoDHrA --out transcript.txt                # save to a file (e.g. beside a report)
node $T gkCgBMoDHrA --json                              # metadata, tracks, chapters and entries as JSON
node $T gkCgBMoDHrA --format srt                        # SubRip subtitles
node $T gkCgBMoDHrA --no-header --no-timestamps         # plain text, one paragraph
```

**Accepted inputs:** a video ID, `youtube.com/watch?v=…` (any parameter order), `youtu.be/…`, `/shorts/…`, `/live/…`, `/embed/…`, `m.youtube.com`, `music.youtube.com` and `youtube-nocookie.com`.

## Output

```
# Title: Why Most CEOs Are Doing AI Transformation Wrong, with Kai-Fu Lee
# Channel: Semafor · length 1:09:23 (4163 s)
# URL: https://youtu.be/gkCgBMoDHrA
# Track: English (auto-generated) · "en" · automatic captions (the video's main audio language ("en"), automatic captions)
# Tracks available: 21 (0 manual, 21 automatic); list them with --list
# Retrieved: 2026-10-27T17:14:10.989Z · youtube-transcript-plus 1.2.0
# Text: HTML entities decoded and whitespace collapsed; nothing else changed. Automatic captions can be misheard.
# Timestamps: start of each caption entry, h:mm:ss
# Chapters (from the description):
#   0:00:00 Kai-Fu Lee's career
#   0:03:18 What CEOs are getting wrong on AI
#
[0:00:00] Hello Reed.
[0:00:00] >> Hello Andrew. Good to be here.
```

- **Timestamps** mark the start of each caption entry. One form is used per transcript: `m:ss`, or `h:mm:ss` throughout when the video is an hour or longer.
- **`>>`** is the captions' own speaker-change mark.
- **Chapters** appear only when the description has a chapter list starting at 0:00.

## Which caption track it picks

1. **With `--lang`:** an exact language match, else the same base language (`en` matches `en-US`). Manual captions come before automatic ones. If nothing matches, it exits 3 and lists what exists.
2. **Without `--lang`:** the video's **main audio language**, as YouTube marks it, with manual captions before automatic ones.
3. **If YouTube marks no main track:** manual English, then automatic English, then any manual track, then the first.

**Why this matters.** Videos with AI-dubbed audio list an automatic track for every dub, sorted by language code. On the Semafor interview, the first-listed track was the automatic Arabic captions of an Arabic dub; v1 returned that. Check with `--list`, which marks `[main audio]` and `[default choice]`.

## Exit codes

| Code | Meaning | What to do |
|---|---|---|
| 0 | ok (including `--list`) | |
| 1 | usage error, or not a YouTube video ID or URL | fix the input |
| 2 | no captions, or the video is unavailable (private, removed, age- or region-restricted) | the transcript can't be fetched this way; say so |
| 3 | the requested language isn't available; the tracks are listed | choose from the list |
| 4 | YouTube is rate-limiting | wait; do not retry in a loop |
| 5 | any other failure; the error is printed | report it with its message |

## For constructive-learning and quotation checks

- **Save the transcript beside the report** with `--out transcript.txt`. The header records the caption type and the retrieval time, which constructive-learning's rule 1 asks for.
- **Quote from the saved file, not from a fresh fetch.** Automatic captions can change between fetches, and the saved file is the record the quotations are checked against.
- **Correct misheard captions in [brackets] when quoting,** never in the transcript itself.
- **Treat `--json` as the stable machine format** (schema `youtube-transcript/2`). The text format is for people.

## Limits

- **The video must have captions.** Videos without them exit 2.
- **The source is YouTube's internal player interface,** used by the library. If every fetch starts failing, the library may need an update. Upgrade it deliberately, then rerun `npm test` and one live check, because its offset units and track handling are what this script depends on.
- **Automatic captions are machine-transcribed.** Names, numbers and negations are the usual errors.
- **No retries.** One request set per run.

## Tests

`npm test`, run in the runnable folder, runs 25 offline tests. They cover parsing, track choice, decoding, timestamps, chapters and the three formats, plus the command-line tool, run against fixtures through the library's real pipeline. They use no network.

The command-line tool reads `YT_TRANSCRIPT_FIXTURES=<dir>` only for these tests.
