# Plan 11 — Commands and skills: a vocabulary, not a registry

*Proposed 2026-10-31; applied the same day with Chief's decisions (below). Not committed yet. Backups: `~/.twin-sparrow/backups/skills-2026-10-31.tar.gz` (every skill home and the extensions, links kept as links) and `skills-2026-10-31-replaced/` (each replaced folder).*

## The problem

Typing `/` in the Twin-Sparrow TUI lists 117 entries in registration order:

- 75 built-in commands and 2 aliases (`rename`, `learn-skill`);
- 8 extension commands;
- 33 `skill:*` entries.

Two other built-ins (`laminar`, `why-this`) are already hidden. `/context-sidebar` appears only when the sidebar is enabled.

The list mixes three different things as if they were one:

1. **Chief's verbs:** `/model`, `/resume`, `/goal`, `/represent`, `/review`…
2. **The instrument's machinery:** records written by keybindings, cards and the agent (`/context-admit`, `/artifact-section`, `/verification-result`, `/creative-loop-*`…).
3. **The skill library:** files the model loads by path, most of them never typed.

Behind the palette, the skills themselves have no single home. Some copies differ from each other, and one shadows its canonical version.

## How this was measured

**Usage of skills.** Two signals were counted:

- **Explicit invocations:** `<skill name=…>` blocks in Chief's messages across all 1,658 TUI sessions (April–October 2026; 72 in the last 30 days, 143 in the 60 before), plus `Skill` tool calls in Claude Code transcripts.
- **Implicit loads:** reads of each skill's `SKILL.md` on both surfaces. Doctrine and other skills load skills by path, so this second signal matters. It changed several verdicts; for example, `use-tinyfish` has no invocations but 114 reads in 90 days.

**Usage of built-in commands.** These are handled locally and leave no record, and prompt history is not persisted. So usage is known only where a command writes something:

- `standing_goal` entries (goal);
- checkpoint files (33 in 90 days);
- `admission.command_artifacts` (decide/spec/handoff/clone-site: 15 in 90 days);
- `focus-mode-change`;
- the learned-skills file (never written: `--save` has never run).

Everything else is **unknown**, not "unused".

**Dependencies.** Each built-in command's handler and records were traced in code (`interactive-mode.ts`, `skill-command-routes.ts`, the hardening extension). The load-bearing claims were spot-checked:

- the palette list is read in three places only (palette, collision warnings, help catalog);
- dispatch is separate, so a hidden command still runs when typed (`laminar` is hidden and routes);
- the hardening extension writes `admission.creative_loop` candidates on every compaction, which is why they are common.

**Skill homes.** The runtime `get_commands` (RPC, `--no-session`) lists what actually loads, with each skill's path. Every physical `SKILL.md` was hashed across 8 homes.

## Findings, most severe first

**High**

1. **`pearl-representation` is shadowed by a stale copy in the TUI.**
   - From the Twin-Sparrow folder, the TUI loads `.agents/skills/pearl-representation` (v1.0, 2026-08-09) before the canonical `skills/pearl-representation` (v1.1, 2026-10-01). The first copy loaded wins (`skills.ts:471`).
   - So `/represent`, which the doctrine files point to (AGENTS.md, SYSTEM.md, APPEND_SYSTEM.md), runs older doctrine than the plugin ships.
   - *Fact:* the RPC listing and the hashes.
2. **Twelve skills have copies that differ.** The same name means different doctrine on different surfaces.
   - Affected: think-different, first-principles-thinking, grounded-collaboration, sequential-thinking, use-tinyfish, pearl-representation, twin-sparrow-computer-use, companion-collab, impeccable, xi-base-motion-system, xi-frontend-design-pro, xi-pro, xi-three-system.
   - Example: Claude Code's user-level `sequential-thinking` (`0ab51773`) is not the plugin's (`ec432071`).
   - *Fact.*

**Medium**

3. **The most-used skills have no rollback.**
   - Eleven skills live only as real folders in `~/.twin-sparrow/agent/skills`, with no git. They include **think-different**, Chief's most-used skill (69 TUI and 203 Claude Code invocations), plus theory-creation, update-journal, work-backward and lifetime-research.
   - Fourteen more live in `~/.agents/skills`, also without git, including the XI skills.
   - The plugin is generated from these unversioned folders. *Fact.*
4. **The palette treats machinery as verbs.** These records are written by keybindings, cards or the agent, not typed by Chief:
   - 13 commands: `context-admit/remove/reject/use`, `artifact-section/action`, `delegation-run`, `verification-result`, `creative-loop` with `-approval` and `-write`, `kernel-shadow`, `browser-harness`.
   - Examples: the approve/revise/block keys type `/artifact-section` themselves (`interactive-mode.ts:6444–6474`), and `/context-use` happens automatically on every request with admitted items (`:7546`).
   - They fill the first screens of `/`. *Fact for the wiring; inference that Chief doesn't type them.*
5. **Claude Code lists one skill up to three times.**
   - The plugin publishes each skill twice: as `twin-sparrow:<name>`, and as a `twin-sparrow:twin-sparrow-<name>` command (36 commands).
   - Eight of those skills also load from `~/.claude/skills`: think-different, design-engineer, expert-engineer, first-principles-thinking, grounded-collaboration, product-design, sequential-thinking, update-journal.
   - *Fact.*
6. **Broken or duplicate extension commands.**
   - `/yt` and `/youtube-transcript` run the transcript script from `<cwd>/.twin-sparrow/skills/youtube-transcript`. That folder doesn't exist in Twin-Sparrow, so they fail there. They duplicate the built-in `/yt-transcript` route.
   - `/aurelian-voice` is an alias of `/voice-toggle`.
   - *Fact for the path and alias; inference that they fail at run time.*
7. **Chief's most-used TUI skill has no short command.** `think-different` has no route, so the TUI needs `/skill:think-different`. *Fact.*

**Low**

8. **The science-database family has zero signal, ever.**
   - Skills: `openfda-database`, `quickgo-database`, `string-database`, `literature-search-openalex`. No invocation and no read on either surface.
   - `uv` exists to serve them (2 reads).
   - Together they hold 5 built-in routes, 5 plugin skills and their tests.
9. **Near-zero, no dependents found:**
   - `pearl-buck-depth`: 1 read, never invoked;
   - `masa-dual-core-personas`: 1 invocation in June;
   - `musepool-inspirations`: 1 read;
   - `apple-design` with `swiftui-expert-skill`: 1 read in 90 days, 366 KB;
   - `learn-skill-from-session`: never saved;
   - `auto-skill`: the Crucible prompt says not to use it;
   - `fuse`.
10. **A legacy home holds stale copies.** `~/.agent/skills` has 14 copies, several of them stale. No loader for it was found in Twin-Sparrow, and its reader (if any) is **unknown**.

Not findings: 37 of the 59 TUI skills had invocations in the last 90 days. Five more are read heavily without invocations: use-tinyfish, twin-sparrow-taste, product-design, security-audit, reverse-engineer-anything. All of these stay.

## The decision

- **Inherited representation:** the palette is a registry; every capability is a line.
- **Real object of design:** Chief's vocabulary, the verbs Chief says to the companion.
- **The machinery** keeps working, called by its keys and cards, and by name when typed.
- **The library** is loaded by path, and its job is to be one true copy per skill.

> The `/` palette shows what Chief says to the companion; everything else still answers when called by name, and every skill exists once.

This rejects:

- listing records as commands;
- listing an alias beside its command;
- listing a skill twice on one surface;
- keeping a copy whose source is unknown.

## The plan

Each phase is independently reviewable, committed separately, and reversible.

### Phase 1 — Correctness (one true copy)

1. **Replace the stale project copy** `.agents/skills/pearl-representation` with a symlink to `skills/pearl-representation`. It is tracked in git, so this is reversible.
2. **Resolve each of the twelve divergent skills to one canonical copy.**
   - The rule: the newest dated version, confirmed by Chief where the copies differ in substance.
   - Back up the others to `~/.twin-sparrow/backups/skills-2026-10-31/`, then replace them with symlinks.
3. **Acceptance:** a hash sweep finds one physical `SKILL.md` per skill name, and `get_commands` reports no collisions.

### Phase 2 — The palette as a vocabulary (code, tested)

1. **Hide the 13 machinery commands**, and `reload-config`, `fuse`, `auto-skill`, `learn-skill-from-session`. Add them to the existing `HIDDEN_TUI_SLASH_COMMAND_NAMES` constant.
   - They still run when typed, and keys and cards keep working.
   - `/help` gets a short "More, by name" section, so nothing is undiscoverable.
2. **Hide the alias rows** `rename` and `learn-skill`. They still run.
3. **Order the built-ins by what Chief does,** most-used first. The first screen becomes:
   - session verbs: new, resume, model, focus-mode, goal, compact, tree, name, copy, export, save- and load-checkpoint, wake-up, voice, settings, help;
   - then the thinking and building routes: represent, fpt, sequential-thinking, review, audit, plan, ship, expert-engineer, design-engineer, twin, decide, spec, handoff;
   - then tools: yt-transcript, literature-arxiv, skill-creator, clone-site, computer-use, record-browser-gif, update-journal;
   - then the rare ones: login, logout, scoped-models, import, share, changelog, clear, reload, quit.
4. **Give the two most-used TUI skills without a route a short command:** `/think-different` (19 uses in 90 days) and `/xi-frontend-design-pro` (18).
5. **Acceptance:**
   - the palette shrinks from 117 to about 98;
   - a test proves every hidden command still dispatches;
   - the full suite passes.

### Phase 3 — Cut what has no signal and no dependents (Chief decides each line)

1. **Extensions:**
   - delete the `youtube-transcript` extension (`/yt`, `/youtube-transcript`); the `/yt-transcript` route remains;
   - drop the `aurelian-voice` alias;
   - the extensions live in `~/.twin-sparrow/agent/extensions`, which is unversioned, so back them up first.
2. **Science-database family:**
   - archive the 4 skills and `uv` to `skills/_archive/`;
   - remove their 5 routes and route tests, and their entries in the plugin's `ALLOWLISTED_SKILLS` and test `expected`;
   - regenerate the plugin, bump its version, run its tests, then install (the adapter pipeline in the memory notes).
3. **Near-zero list:** keep or archive, item by item: pearl-buck-depth, masa-dual-core-personas, musepool-inspirations, apple-design and swiftui-expert-skill (as a pair), learn-skill-from-session, auto-skill, fuse.

### Phase 4 — One home per skill (organization)

1. **Canonical sources:**
   - Twin-Sparrow skills live in the repo's `skills/`, versioned. Move the 11 unversioned ones in, think-different first.
   - The runtime homes (`~/.twin-sparrow/agent/skills`, `.agents/skills`, `.twin-sparrow/skills`) become symlinks only.
2. **The XI and cross-agent skills in `~/.agents/skills`:** either make that folder a git repo, or move the skills into a versioned repo (Chief's choice).
3. **Claude Code loads each skill once:**
   - remove the 8 user-level copies the plugin already ships, or exclude them from the plugin (Chief's choice of owner);
   - check whether the adapter can publish skills without the duplicate `twin-sparrow-*` command copies.
4. **Retire `~/.agent/skills`** after confirming nothing reads it.

### Phase 5 — Measure the unmeasurable (optional)

- Add a private local tally of the built-in commands typed: name and date only, never arguments.
- After 30 days, revisit the hidden commands; those still at zero can be deleted with evidence rather than guesses.

## Acceptance for the whole plan

- The first screen of `/` holds only verbs Chief used in the last 90 days, or core session verbs.
- Every hidden command still runs when typed (tested).
- One physical copy per skill name: hash sweep and no collision diagnostics.
- In Claude Code, each skill appears once.
- The TUI suite and the plugin's tests pass, and the plugin version is bumped.

## Decisions for Chief

1. **Science-database family:** archive (recommended), or keep for future biomedical research?
2. **Near-zero list:** keep or archive, item by item.
3. **XI skills:** git-init `~/.agents/skills`, or move them into a repo?
4. **Claude Code duplicates:** should the plugin own the 8 shared skills (drop the user-level copies), or should `~/.claude/skills` own them (drop them from the plugin)?

## Next move

Phase 1.1 and Phase 2. They fix the stale `/represent` doctrine and cut the palette to Chief's verbs. Both are reversible, and neither deletes anything.

## Applied (2026-10-31)

**Chief's decisions.**

1. The science-database family is archived.
2. The near-zero skills are archived, except apple-design, pearl-buck-depth and swiftui-expert-skill.
3. The XI skills move into a repo.
4. Ownership of the duplicates was left to judgment; the choice and its reasons are under "Claude Code".

**Usage evidence for the built-in commands.** It comes from the journal (`memory/journal`, 152 daily files). The journal has no command field, so the signal is `/command` mentions, and above all mentions inside Chief's typed `user_goal`:

| Command | Mentions in typed goals |
|---|---|
| `/wake-up` | 15 |
| `/decide` | 9 |
| `/fuse` | 6 |
| `/login` | 5 |
| `/auto-skill` | 4 |
| `/plan` | 3 |
| `/tree` | 2 |

Other mentions were counted too, but they over-count commands being *built* (for example `/decide`, `/kernel-shadow`). This ordered the palette.

**One copy per skill.**
- The skill copies now resolve to one physical copy per name, apart from `impeccable` (below):
  - Twin-Sparrow and XI skills live in the repo's `skills/`;
  - `companion-collab` lives in its own repo, `companion_collab/skills/`.
- Every other home is a link to that copy: `~/.twin-sparrow/agent/skills`, `~/.agents/skills`, `~/.agent/skills`, `~/.claude/skills`, and the project's `.agents/skills`.
- Moved into the repo:
  - the 10 skills that were unversioned in the runtime home, think-different first;
  - the 8 XI skills;
  - apple-design.
- The canonical content was the newest copy:
  - first-principles-thinking, sequential-thinking and the craft contract came from `~/.agents`;
  - use-tinyfish came from the runtime home;
  - twin-sparrow-computer-use is the repo's copy, which matches the current tools.
- `grounded-collaboration` was a real fork. The repo copy (with Gate 6, the unstaked review, `9bab03f`) stays canonical, plus the four additive pieces from `~/.agents`: the design-direction scope, the `companion-collab` pointer, a trigger bullet and a description line.
  - A three-way merge was tried and rejected: it produced two "6" sections and the old coms-wait doctrine.
- `companion-collab`: the repo was brought up to the newer `~/.agents` text, which stops overwriting the shell's `HOME` and adds the mailbox wait recipe.
- **`/represent` now runs pearl-representation v1.1 in the TUI.** The stale v1.0 project copy is a link.

**Archived** to `skills/_archive/`, with their links removed:
- literature-search-openalex, openfda-database, quickgo-database, string-database, uv;
- masa-dual-core-personas, musepool-inspirations.

**Palette** (`slash-commands.ts`, `interactive-mode.ts`, `help-instrument.ts`):
- 117 entries become 88, grouped as session, continuity and focus, thinking, building, tools, rare.
- `PALETTE_HIDDEN_SLASH_COMMANDS` is the one list of commands hidden from the palette. Those commands still run when typed, and `/help` lists them under "By name".
- `/think-different` and `/xi-frontend-design-pro` are routes.
- The 5 archived routes and their auto-routing keywords are gone.
- `learn-skill-from-session`, `auto-skill` and `fuse` are hidden rather than deleted:
  - `auto-skill` falls through to the session's auto-router, which other paths still use;
  - the others' code is small and harmless.

**Extensions** (`~/.twin-sparrow/agent/extensions`, backed up):
- `youtube-transcript.ts` (`/yt`, `/youtube-transcript`) is archived. It ran from `<cwd>/.twin-sparrow/skills/youtube-transcript`, which exists nowhere, and `/yt-transcript` remains.
- The `/aurelian-voice` alias of `/voice-toggle` is removed. Nothing in Aurelian called it.

**Claude Code** (adapter 0.0.15):
- The 8 skills Chief types by short name (think-different 192 uses, against 8 for the plugin form) are excluded from the plugin with `PLUGIN_EXCLUDED_SKILLS`. They stay in the hook's hydration allowlist, and `~/.claude/skills` keeps loading them from the canonical copy.
- The 6 archived skills left the allowlist.
- The plugin now publishes 20 skills (was 33).
- The generator's `twin-sparrow-*` command copies are by design (see its comment), so they stay.

**Not done, and why.**
- **Phase 5's usage tally:** the journal answered well enough to order the palette.
- **Retiring `~/.agent/skills`:** its reader is still unknown, so its entries are links to the canonical copies instead.
- **`impeccable`:** it is a third-party package installed once per harness, with harness-specific paths, so it keeps two copies.

**Verification.**
- **TUI:** the suite is at its baseline (1,440 pass; the 2 known failures). `tsgo` and biome are clean on the changed files, and the build passes.
- **Runtime:** `get_commands` shows each moved skill loading from its canonical copy, none of the archived skills loading, and the three extension commands gone.
- **Adapter:** `skills:check` is OK, and 132 of 132 tests pass.
- **Claude Code:** every `~/.claude/skills` entry resolves to its canonical copy, and none dangles.
- **Not verified:**
  - the palette in the live TUI;
  - the plugin after install (not installed yet).
