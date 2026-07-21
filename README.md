<p align="center">
  <img src="docs/assets/cover.jpg" alt="Twin Sparrow" width="100%" />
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
- **Memory** — `mom` persists sessions, transcripts, and long-term notes under `.twin-sparrow/agent/memory/`.

Extension examples (installable providers, tool packs) live under `packages/coding-agent/examples/extensions/`.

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

See individual package `LICENSE` files. Repository is private during pre-1.0 development.
