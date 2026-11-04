# Frame proof

**Rule.** No visual change to the Twin-Sparrow TUI counts as done until someone has seen its frame. The frame comes from a real session at Chief's width. Nothing private leaves Chief's machine to make that true.

**Why the rule exists (2026-10-31).** Four changes passed their tests and were still wrong on Chief's screen:

- plan 10's mode proposal was drawn by a function nothing called;
- thought rows opened onto nothing on Codex data;
- the prompt mark took four tries;
- every wrap-up said "restart and look".

Tests checked the parts. Only Chief's screen showed the whole. The frame proof moves that check to the screen.

The harness is `packages/coding-agent/scripts/frame-proof.ts`.

## The four layers

### 1. See: replay a session and paint its frame

```sh
cd packages/coding-agent
npx tsx scripts/frame-proof.ts see <session.jsonl> [--width 160] [--thinking shown|hidden] [--focus MODE] [--theme NAME] [--rows N] [--label NAME] [--tail N]
```

**What it paints.**
- The session's messages go through the real `renderSessionContext`, the same path a resume takes, and into a real `TUI`.
- The real composer and footer are included.
- Output goes to a headless xterm terminal.

**What it writes.**
- `<label>-w<width>.txt`: the rows as the terminal shows them.
- `<label>-w<width>.ansi`: the painted lines with their colours.
- It exits with 1 if any line is wider than the terminal.

**Defaults.**
- Display settings come from Chief's `settings.json`: theme, thinking shown or hidden, focus mode.
- The terminal grows to fit the whole transcript, so every line can be clicked.

**Safety.** Sessions are read with `loadEntriesFromFile`, never opened for writing.

### 2. Click: the real handler on the painted frame

```sh
npx tsx scripts/frame-proof.ts click <session.jsonl> --on "<text on the line>" [--nth N]
```

- It registers InteractiveMode's own `setupToolRowClickHandler` on the stage.
- It sends an SGR mouse press and release into the `TUI`'s input path.
- Parsing, the hit test against the painted frame, the accordion and the repaint are therefore all the real code.
- It writes the frame after the click and prints the diff.

### 3. Compare: before and after, and golden frames

**Before and after a change.** Save the frame under two labels, then diff them.

```sh
npx tsx scripts/frame-proof.ts see <session.jsonl> --label before
# … make the change, rebuild …
npx tsx scripts/frame-proof.ts see <session.jsonl> --label after
npx tsx scripts/frame-proof.ts diff --label before --label after --out <frame dir>
```

**Golden frames.** They live in `packages/coding-agent/test/frame-proof.test.ts`.
- The transcript is a synthetic two-turn conversation with no private words:
  - a Codex turn whose thinking is headings only, with a tool call;
  - a Claude turn with real reasoning and a witness line.
- It is painted at 60, 100 and 160 columns, with thinking shown and hidden.
- The frames are stored in `test/__frames__/`.
- Invariants are checked first, because they say what is wrong where a golden only says "changed":
  - no line wider than the terminal;
  - Chief's prompts start with `⏵`;
  - one blank row under a prompt.
- The same file covers the painted footer (the focus item, the change mark, a waiting proposal) and four clicks through the real handler.

**A changed golden is a visual change.** Read its diff in the test output. If the change is intended, accept it:

```sh
npx vitest run test/frame-proof.test.ts -u
```

Then commit the new frames with the change and show them in the message that describes it.

### 4. Real look: Chief's own font

The headless terminal is not Aurelian. Fonts, borrowed glyphs (such as `⏵`), inline images and the ambiguous-width setting can differ. When appearance matters:

1. `cat` the `.ansi` file in an Aurelian tab. The frame shows in Chief's real font, with no restart.
2. If that is not enough, resume the session in Twin-Sparrow and take one screenshot. An agent with screen access, such as computer-use, can take it.
3. Attach the screenshot to the change.

## Where frames go

| Frames of… | Go to | Committed? |
|---|---|---|
| Real sessions (they hold Chief's words) | `~/.twin-sparrow/agent/frame-proof/<session>/` | Never |
| Synthetic sessions | `packages/coding-agent/test/__frames__/` | Yes |

## The witness asks for it

In craft and review (plan 10), the witness's question for a visual change asks for the frames:

- **craft:** "where are its before and after frames?"
- **review:** "what do its frames show?"

## Limits

- **Stand-ins.** The stage is InteractiveMode's real methods over a stand-in with just the fields replay and clicks read. A refactor that adds fields to those paths needs the stand-in updated: the harness fails loudly with the missing name.
- **Footer.** The footer shows the session's model with a stub context reading (0%).
- **Overlays.** Pickers and selectors are not staged yet.
- **Concurrency.** Golden frames follow the code they test. A session changing transcript rendering will see them fail until it accepts the new frames, which is the point, so read the diff rather than accepting it blind.
