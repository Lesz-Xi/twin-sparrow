<p align="center">
  <img src="docs/assets/cover.png" alt="Twin Sparrow" width="100%" />
</p>

# Twin Sparrow

An AI coding agent CLI and its surrounding runtime — a TypeScript monorepo for building, running, and extending long-lived coding agents across terminal, web, and mobile surfaces.

Twin Sparrow is opinionated about three things: **agents are processes, not chats**; **context is a first-class artifact, not a prompt**; and **the runtime should be inspectable end-to-end**. Everything below flows from that.

---

## What's in the box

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

## Requirements

- Node.js **≥ 20**
- npm workspaces (bundled with Node 20)
- macOS or Linux. Windows via WSL2.
- An Anthropic API key, Bedrock credentials, or a compatible custom provider.

---

## Quick start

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

## Configuration

Config lives under `.twin-sparrow/` in the working directory (project scope) and `~/.twin-sparrow/` (user scope). Project settings win.

Common surfaces:

- **Providers** — API key, model, base URL. See `packages/ai/README.md` for provider adapters.
- **Tools** — enable, disable, or scope built-in tools; register custom ones via the extension API.
- **Hooks** — pre/post-turn callbacks. Exported from `@twin-sparrow/coding-agent/hooks`.
- **Memory** — sessions, journal, and vault notes persist under `.twin-sparrow/agent/memory/`. See [Continuity](#continuity) below.

Extension examples (installable providers, tool packs) live under `packages/coding-agent/examples/extensions/`.

---

## Continuity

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

### Using Obsidian

1. Install Obsidian.
2. **Open folder as vault** → `~/.twin-sparrow/agent/memory/`.
3. Edit notes freely. The agent reads what you write on next wake-up.
4. Anything you place under `.obsidian/` (plugins, hotkeys, graph settings) is ignored by the agent — safe to customize.

Conventions worth keeping: `Central Note.md` as the entrypoint, `INDEX.md` and `MAP-OF-CONTENT.md` as navigation, `DASHBOARD.md` for active state. The agent doesn't require these names, but its default prompts and templates lean on them.

---

## Development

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

## Architecture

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

## Release

```bash
npm run release:patch   # or :minor / :major
```

`release.mjs` bumps every workspace version, syncs cross-package deps, reinstalls, runs `prepublishOnly` (clean + build + check), and publishes with `--access public`. Dry-run with `npm run publish:dry`.

---

## Status

Pre-1.0. Public APIs across `@twin-sparrow/*` may shift between minor versions until the surface stabilizes. Package versions in this monorepo are kept in lockstep by `scripts/sync-versions.js`.

---

## License

[MIT](LICENSE) © Rhine Lesther Tague
