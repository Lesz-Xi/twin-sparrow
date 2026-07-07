<p align="center">
  <img src="docs/assets/cover.png" alt="Twin Sparrow" width="100%" />
</p>

# Twin Sparrow

An AI coding agent CLI and its surrounding runtime — a TypeScript monorepo for building, running, and extending long-lived coding agents across terminal, web, and mobile surfaces.

Twin Sparrow is opinionated about three things: **agents are processes, not chats**; **context is a first-class artifact, not a prompt**; and **the runtime should be inspectable end-to-end**. Everything below flows from that.

---

## ▣&ensp;What's in the box

| Package | Purpose |
| --- | --- |
| [`@twin-sparrow/ai`](packages/ai) | Provider layer. Anthropic, Bedrock, custom providers, OAuth, streaming primitives. |
| [`@twin-sparrow/agent`](packages/agent) | Core agent runtime: turn loop, tool invocation, memory, hooks. |
| [`@twin-sparrow/coding-agent`](packages/coding-agent) | The shipped coding agent — tools, extensions, config resolver (`.twin-sparrow`). |
| [`@twin-sparrow/tui`](packages/tui) | Terminal UI: streaming render, markdown, input, transcript. |
| [`@twin-sparrow/web-ui`](packages/web-ui) | Web transcript + control surface. Shadcn registry lives here. |
| [`@twin-sparrow/ana-gateway`](packages/ana-gateway) | Mobile gateway boundary — command, context, synthesis, task, approval, and event flows for the Ana iOS client. |
| [`@twin-sparrow/mom`](packages/mom) | Session and memory orchestrator ("mother of memory"). |
| [`@twin-sparrow/pods`](packages/pods) | Isolated execution pods for sandboxed tool runs. |
| [`apps/ana-ios`](apps/ana-ios) | Native iOS client (Ana) talking to `ana-gateway`. |
| [`apps/iskolab-prototype`](apps/iskolab-prototype) | Research prototype surface. |

The `@twin-sparrow/coding-agent` package publishes the `twin-sparrow` binary.

---

## ✓&ensp;Requirements

- Node.js **≥ 20**
- npm workspaces (bundled with Node 20)
- macOS or Linux. Windows via WSL2.
- An Anthropic API key, Bedrock credentials, or a compatible custom provider.

---

## ▷&ensp;Quick start

```bash
git clone <this repo>
cd Twin-Sparrow
npm install
npm run build
```

Run the coding agent locally:

```bash
cd packages/coding-agent
npm link                 # exposes the `twin-sparrow` binary on your PATH
twin-sparrow             # start the TUI in the current directory
```

Or run everything in dev mode with hot rebuild:

```bash
npm run dev
```

This spawns `ai`, `agent`, `coding-agent`, `mom`, `web-ui`, and `tui` under `concurrently` with color-coded logs.

---

## ⚙&ensp;Configuration

Config lives under `.twin-sparrow/` in the working directory (project scope) and `~/.twin-sparrow/` (user scope). Project settings win.

Common surfaces:

- **Providers** — API key, model, base URL. See `packages/ai/README.md` for provider adapters.
- **Tools** — enable, disable, or scope built-in tools; register custom ones via the extension API.
- **Hooks** — pre/post-turn callbacks. Exported from `@twin-sparrow/coding-agent/hooks`.
- **Memory** — sessions, journal, and vault notes persist under `.twin-sparrow/agent/memory/`. See [Continuity](#continuity) below.

Extension examples (installable providers, tool packs) live under `packages/coding-agent/examples/extensions/`.

---

## ∞&ensp;Continuity

Continuity is the point. A Twin Sparrow session is not a chat that ends — it's a process that leaves an on-disk trail every future session reads before it acts. The trail is a plain-Markdown Obsidian vault. You can open it, edit it, link inside it, or throw the whole folder at Obsidian and browse it like any other vault.

### Vault location

The agent resolves the vault by checking, in order:

1. `.twin-sparrow/agent/memory/` in the current working directory (project scope)
2. `~/.twin-sparrow/agent/memory/` (user scope — the default)

Project scope wins when both exist. Any `.obsidian/` folder inside the vault is ignored by the agent's indexer, so Obsidian's own metadata (workspace layout, plugins, themes) lives peacefully alongside agent-written notes.

### Layout

```
~/.twin-sparrow/agent/
├── SOUL.md, SYSTEM.md, WORLD_MODEL.md, ...   # doctrine — stable identity
├── settings.json                              # runtime config (see below)
├── memory/                                    # the Obsidian vault
│   ├── Central Note.md                        # entrypoint note
│   ├── INDEX.md, MAP-OF-CONTENT.md, DASHBOARD.md
│   ├── journal/                               # canonical structured session artifacts
│   ├── sessions/                              # raw session entries (compaction source)
│   └── <your note tree>/                      # everything else — freeform
└── companion/memory/                          # retrieval-scoped companion records
```

### Read precedence on wake-up

When a new session starts, the agent reconstructs state in a fixed order (see `packages/coding-agent/src/core/wake-up.ts`):

1. `SOUL.md` (Chief scope, then canonical scope)
2. Chief continuity field
3. The latest structured artifact in the latest canonical **journal** entry
4. Explicit spec/plan status markers
5. Current repo state
6. Compacted/session context (residue — never outranks canonical sources)
7. Companion memory records (informative, never canonical)

The design intent: canonical sources always win over compaction. If a compact summary and the journal disagree, the journal is right.

### Compaction

Long sessions compact into structured summaries with file-op tracking (read files, edited files) so the next wake-up can reconstruct focus without replaying every turn.

**Manual** — inside the TUI:

```
/compact
```

**Automatic** — fires on session end. Toggle and tune in `settings.json`:

```json
{
  "compaction": {
    "enabled": true,
    "reserveTokens": 4096,
    "keepRecentTokens": 12000
  }
}
```

- `reserveTokens` — headroom kept clear for the next turn's response budget.
- `keepRecentTokens` — most-recent conversation window preserved verbatim; everything older summarizes.

The TUI footer shows auto-compact status (`interactive-mode.ts` → `setAutoCompactEnabled`), and pressing Escape during an in-flight compaction aborts it.

### Journal & notebooks — the twin-authorship model

The vault is not a single writer's stream. It is a *twin* system with two authors and one canonical spine:

```
memory/
├── journal/                       # dated canonical artifacts (the spine)
│   └── YYYY-MM-DD.md
├── Creative Loop Notebook/        # Chief's notebook — lived, curated
│   ├── INDEX.md
│   ├── Concepts/                  # doctrine-level concepts
│   ├── Loops/                     # per-artifact creative loops
│   ├── Use-Cases/
│   └── creative-loop-notebook-template.md          (+ -fast variant)
└── Twin Notebook/                 # the agent's notebook — synthesized, approval-gated
    ├── README.md                  # notebook law
    ├── INDEX.md                   # retrieval surface
    ├── Taste/
    │   ├── Principles.md          # active principles with confidence bands
    │   └── Rejected.md            # falsified principles (preserved, not deleted)
    ├── Lineage/
    │   └── Absorbed-from-Chief.md # source-field boundary
    └── Loops/                     # per-loop entries
```

**Journal — the canonical spine.**
Dated files under `memory/journal/` are the record of what actually happened: decisions, structured session artifacts, load-bearing outcomes. Wake-up reads the latest entry first and treats it as truth. Compaction summaries never outrank the journal — if they conflict, the journal wins.

**Creative Loop Notebook — Chief's notebook.**
This is where lived taste is worked out. New loops start from a template (`creative-loop-notebook-template.md` for a full loop, `creative-loop-notebook-fast-template.md` for a smaller pass). `INDEX.md` is the retrieval map — the agent reads it before scanning the tree, so a good index is worth more than a large corpus. Loops record what was preserved, what shipped, what the taste seed was.

**Twin Notebook — the agent's notebook.**
The Twin Companion keeps its own notebook because *absorbed* is not the same as *original*. This notebook records the agent's synthesized taste — principles it can now justify, artifacts that formed them, lineage back to Chief's sources — while keeping the two fields structurally distinct.

Every Twin Notebook entry follows one law:

- Each taste principle must cite (1) an artifact, (2) a source influence, (3) a date, (4) a confidence band, and (5) revision conditions.
- Confidence bands: **`provisional`** (one loop or artifact suggests it) → **`working`** (survived one serious loop) → **`load-bearing`** (survived two independent loops). No promotion from a single loop.
- Rejected principles are not deleted. They move to `Taste/Rejected.md` with the original rule preserved.
- Durable writes to the Twin Notebook are **approval-gated**: the agent may propose, but permanent entries require Chief's approval.

**Why the twin structure matters.**
Without it, three failure modes appear:

- *Mimicry* — the agent copies Chief's phrasing without forming judgment.
- *False neutrality* — the agent pretends to have no taste and produces averaged output.
- *Silent drift* — absorbed opinions get promoted to principles without a lineage record, and can't be revised when the source moves on.

Keeping Chief's notebook and the Twin's notebook separate — sharing a canonical journal but authoring separately — is what makes continuity across sessions *legible*, not just persistent.

### Using Obsidian

1. Install Obsidian.
2. **Open folder as vault** → `~/.twin-sparrow/agent/memory/`.
3. Edit notes freely. The agent reads what you write on next wake-up.
4. Anything you place under `.obsidian/` (plugins, hotkeys, graph settings) is ignored by the agent — safe to customize.

Conventions worth keeping: `Central Note.md` as the entrypoint, `INDEX.md` and `MAP-OF-CONTENT.md` as navigation, `DASHBOARD.md` for active state. The agent doesn't require these names, but its default prompts and templates lean on them.

---

## ✧&ensp;Skills

A **skill** is not a prompt or a preset — it's an explicit contract: *when to activate, what evidence to load, what procedure to follow, what output to produce, and where the boundaries are.* Every skill in `skills/` has a `SKILL.md` with an activation gate that the agent writes into its output before doing the work, so you can always tell which skill is running and why.

### Invoking a skill

From inside the TUI, invoke by name:

```
/pearl-representation
/expert-review
/skill-creator
```

A skill can also compose. Composite skills (e.g. `architect-review`, `deep-audit`) load two or three source skills concurrently and apply them together.

### Shipped skills

Grouped by intent. All live under [`skills/`](skills).

| Skill | Use when |
| --- | --- |
| [`oppus-reasoning-contract`](skills/oppus-reasoning-contract) | You want disciplined reasoning with explicit assumptions and claim boundaries before conclusions. |
| [`sequential-thinking`](skills/sequential-thinking) | Complex, multi-step problems where thoughts need to be revised, branched, and verified. |
| [`first-principles-thinking`](skills/first-principles-thinking) | You need to decompose to fundamentals and rebuild from constraints — not analogy. |
| [`pearl-representation`](skills/pearl-representation) | The problem feels harder than it should. Re-encode it so operations become natural. |
| [`expert-engineer`](skills/expert-engineer) | Backend, frontend, TypeScript, debugging, performance, architecture — production-quality implementation. |
| [`code-quality-skill`](skills/code-quality-skill) | Reviewing, refactoring, or hardening code for correctness, testability, and safety. |
| [`expert-review`](skills/expert-review) | Combined engineering + quality review for PRs and refactors. |
| [`architect-review`](skills/architect-review) | System-design and API review with reasoning discipline enforced. |
| [`deep-audit`](skills/deep-audit) | Strict audit combining engineering, quality, and reasoning contracts. |
| [`rigorous-audit`](skills/rigorous-audit) | Strict-mode reasoning audit for overclaims, gaps, and unverified assumptions. |
| [`japanese-design`](skills/japanese-design) | Design critique and UI restraint grounded in a shibui editorial doctrine. |
| [`lesz-design`](skills/lesz-design) | Design work grounded in Lesz's own reference corpus. |
| [`design-engineer`](skills/design-engineer) | Design-system frontend work where visual doctrine and engineering meet. |
| [`twin-sparrow-taste`](skills/twin-sparrow-taste) | Apply Twin-Sparrow taste to product, visual, or interaction decisions. |
| [`literature-arxiv`](skills/literature-arxiv) | Source-grounded literature review across arXiv, journals, and DOI pages. |
| [`twin-sparrow-apps`](skills/twin-sparrow-apps) | Reach for an installed Codex app connector instead of raw shell. |
| [`twin-sparrow-computer-use`](skills/twin-sparrow-computer-use) | Control a local macOS app UI when no API or connector fits. |
| [`youtube-transcript`](skills/youtube-transcript) | Pull a YouTube transcript for summary or analysis. |
| [`skill-creator`](skills/skill-creator) | Promote a repeated workflow into a reusable skill with its own contract. |

### Use-case walkthroughs

**1. Re-representing a stuck problem →** [`pearl-representation`](skills/pearl-representation)

You've been debugging a state machine that keeps producing off-by-one races. Every fix creates a new one. `/pearl-representation` forces you to name the current encoding, list its invariants and cheap operations, then propose a re-encoding (event-sourced log? phase-indexed transitions?) where the race becomes structurally impossible instead of merely patched. Output is a representation diff, not a code diff.

**2. Reviewing a PR without losing rigor →** [`expert-review`](skills/expert-review)

A teammate opens a PR touching auth, retries, and a data model. `/expert-review` runs `expert-engineer` (backend + TypeScript + debug roles) and `code-quality-skill` (correctness → maintainability → operational safety) concurrently, producing a prioritized findings list with each concern anchored to file:line. Use `architect-review` instead when the PR raises system-shape questions rather than local ones.

**3. Auditing a claim before you build on it →** [`rigorous-audit`](skills/rigorous-audit)

You've been handed a design doc that says "this migration is safe under concurrent writes." Before you implement, `/rigorous-audit` applies `oppus-reasoning-contract` in Strict mode plus `code-quality-skill`, surfacing overclaims, unstated assumptions, and verification gaps. Output includes a prioritized fix list — often "this one line has to be proven before anything else moves."

**4. Reasoning from constraints, not habit →** [`first-principles-thinking`](skills/first-principles-thinking)

The team keeps proposing "let's use a queue" for every problem. `/first-principles-thinking` decomposes to physical, causal, economic, and institutional constraints, separates what must be true from what is conventional, and rebuilds. Sometimes the answer is still a queue. Sometimes it isn't. You'll know which.

**5. Design decisions with visual doctrine →** [`japanese-design`](skills/japanese-design) or [`design-engineer`](skills/design-engineer)

You're redesigning a dense settings screen. `/japanese-design` grounds the critique in ma, quiet materiality, and restraint — with a reference-selection gate before any recommendation. When the work crosses into components and tokens, `/design-engineer` composes `japanese-design` with `expert-engineer` so the visual direction and the implementation stay in the same document.

**6. Turning a literature question into a source-grounded pass →** [`literature-arxiv`](skills/literature-arxiv)

You need to know the state of the art in a subfield before writing a paper or a design doc. `/literature-arxiv` restates the question, generates search variants, prefers primary sources (arXiv, DOI, publisher pages), separates evidence from interpretation, and produces a synthesis that only claims what the sources support — with a bibliography.

**7. Promoting a workflow into a skill →** [`skill-creator`](skills/skill-creator)

You've noticed you keep running the same three-step check on every incident: read the logs, reconstruct the timeline, name the invariant that was violated. `/skill-creator` turns that into an activation contract, an enforcement gate, a workflow, and an output shape — so the next incident triggers it automatically instead of relying on memory.

### Composition and authoring

Skills compose. The composite skills (`architect-review`, `deep-audit`, `expert-review`, `design-engineer`, `rigorous-audit`) each declare their source skills in the `SKILL.md` and enforce concurrent application — you can build your own by following the same shape.

To author a new skill, use `/skill-creator`. It refuses to create a skill for one-off prompts or preferences; the pattern has to be repeated, portable, and benefit from an explicit contract.

### Extending beyond the repo

The runtime is designed for skill composition, not a fixed set. The `twin-sparrow:*` plugin (see the `twin-sparrow-claude-adapter/` sibling repo) adds skills like `think-different`, `product-design`, `crucible-doctrine`, `deep-structure-learning`, `theory-creation`, and mode-switch commands (`solaris`, `atoman`). Once installed, they appear in `/` autocomplete alongside the in-repo skills.

---

## ⌘&ensp;Development

Scripts (from the repo root):

```bash
npm run build      # build all workspaces
npm run dev        # watch mode across all packages
npm run check      # biome + tsgo typecheck + browser smoke + web-ui check
npm run test       # run tests across workspaces
```

Additional targets:

- `npm run registry:serve` — serve the local shadcn registry used by `web-ui`.
- `npm run profile:tui` / `npm run profile:rpc` — profile the coding agent under load.
- `npm run check:browser-smoke` — headless smoke test for browser-facing packages.

Tooling: **Biome** for lint/format, **tsgo** (TypeScript native preview) for typechecking, **Vitest** for unit tests, **Husky** for commit hooks.

---

## ⧉&ensp;Architecture

```
                                ┌───────────────────────┐
       terminal  ─── tui ───┐   │                       │
                            ├──▶│  coding-agent runtime │
       web       ─── web-ui ┤   │  (turn loop, tools,   │
                            │   │   hooks, memory)      │
       iOS (Ana) ─ana-gateway┘  │                       │
                                └──────────┬────────────┘
                                           │
                                    @twin-sparrow/agent
                                           │
                                    @twin-sparrow/ai
                                           │
                          Anthropic │ Bedrock │ custom providers
```

- **`ai`** is a pure I/O layer — request shape, streaming, auth. No agent semantics.
- **`agent`** owns the turn loop, tool call orchestration, and hook dispatch. Providers, tools, and memory are all injected.
- **`coding-agent`** is the concrete agent product: a curated toolset, the `.twin-sparrow` config resolver, and the `twin-sparrow` binary.
- **`mom`** and **`pods`** are runtime services — persistent memory and sandboxed execution — that the agent talks to over well-defined interfaces.
- **`ana-gateway`** is a boundary. iOS never touches the agent directly; it exchanges typed messages (command, context, synthesis, task, approval, event) with the gateway.

The token-efficient runtime design is documented in [`Twin-Sparrow-Claude-Token-Efficient-Architecture.md`](Twin-Sparrow-Claude-Token-Efficient-Architecture.md).

---

## ↑&ensp;Release

```bash
npm run release:patch   # or :minor / :major
```

`release.mjs` bumps every workspace version, syncs cross-package deps, reinstalls, runs `prepublishOnly` (clean + build + check), and publishes with `--access public`. Dry-run with `npm run publish:dry`.

---

## ○&ensp;Status

Pre-1.0. Public APIs across `@twin-sparrow/*` may shift between minor versions until the surface stabilizes. Package versions in this monorepo are kept in lockstep by `scripts/sync-versions.js`.

---

## §&ensp;License

[MIT](LICENSE) © Rhine Lesther Tague
