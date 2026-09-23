<p align="center">
  <img src="docs/assets/pasted-image.png" alt="Twin Sparrow" width="80%" />
</p>

# Twin Sparrow

**Twin Sparrow** is a sovereign AI coding agent runtime and multi-surface execution framework written in TypeScript. It provides a modular, inspectable architecture that spans high-performance terminal environments, web surfaces, and mobile gateway boundaries.

Twin Sparrow treats **agents as long-lived processes rather than disposable chats**, **context as indexed infrastructure rather than prompt stuffing**, and **the terminal interface as an ergonomic instrument with sub-frame responsiveness**.

---

## Architectural Pillars

### 1. Pi-Harness Inspired Terminal UI (`@twin-sparrow/tui`)
The terminal interface is modeled on **Pi-Harness design principles**—focusing on deterministic layout composition, low-latency stream rendering, and fine-grained state inspection:
- **Low-Jank Event Loop:** Decoupled input capture, differential buffer re-rendering, and ANSI sequence optimization ensure zero interface freeze during high-throughput tool execution.
- **Slice & Thought Apertures:** Collapsible thinking traces, live tool operation rails, and slice inspectors provide complete visibility into model reasoning without cluttering the active scrollback.
- **Interactive Command & Attachment Pipeline:** Native support for multi-image clipboard attachments, interactive slash commands, modal selections, and custom theme overrides.

### 2. Tri-Layer Decoupled Execution
Twin Sparrow enforces a strict boundary between transport, domain policy, and state persistence:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      Client Surfaces & Gateways                         │
│   Terminal TUI (Pi-Harness) │ Web Control UI │ Ana iOS Gateway          │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
┌────────────────────────────────────▼────────────────────────────────────┐
│                    @twin-sparrow/coding-agent                           │
│  • Preflight Context Pipeline (transformContext)                        │
│  • Memory & Premise Injector (TaskMemory, CognitiveCore)                │
│  • Companion Continuity (Solaris / Atoman routing)                      │
│  • Companion-Preserving Auto-Compaction & Proof Obligations             │
│  • Tool Ecosystem & Reviewable Artifact Ledger                          │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
┌────────────────────────────────────▼────────────────────────────────────┐
│                      @twin-sparrow/agent                                │
│  • State Machine Loop (runAgentLoop)                                    │
│  • Asynchronous Queue Pipelines (steeringQueue, followUpQueue)          │
│  • Tool Call Dispatch & Abort Controller Boundaries                     │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │
┌────────────────────────────────────▼────────────────────────────────────┐
│                       @twin-sparrow/ai                                  │
│  • Provider Abstraction (Anthropic, Bedrock, OpenAI, Gemini, Codex)     │
│  • Realtime Streaming Protocols & Thinking Token Budget Allocators      │
└─────────────────────────────────────────────────────────────────────────┘
```

### 3. State Ledger & Ghost State (`@twin-sparrow/conversation-kernel`)
- **Immutable State Witnesses:** State transitions are recorded to an append-only event ledger with cryptographic ghost-state verification.
- **Surface-Agnostic Replay:** Conversation branches, checkpoints, and summaries reconstruct faithfully across terminal, web, and voice gateway targets.

---

## Workspace Package Topology

| Package | Path | Purpose |
| --- | --- | --- |
| **`@twin-sparrow/tui`** | `packages/tui` | **Pi-Harness inspired** terminal UI framework: component trees, autocomplete, slice inspection, and markdown layout. |
| **`@twin-sparrow/coding-agent`** | `packages/coding-agent` | Concrete agent implementation: CLI binary (`twin-sparrow`), extensions, runtime hardening, and cognitive state engines. |
| **`@twin-sparrow/agent`** | `packages/agent` | Pure execution engine: stateful agent loop, context transforms, tool dispatch, and dual-queue steering. |
| **`@twin-sparrow/ai`** | `packages/ai` | Multi-provider LLM transport layer: streaming parsers, model registries, OAuth helpers, and reasoning budget management. |
| **`@twin-sparrow/conversation-kernel`** | `packages/conversation-kernel` | Core conversational ledger: immutable events, ghost state witnesses, branch summarization, and presence protocols. |
| **`@twin-sparrow/ana-gateway`** | `packages/ana-gateway` | Gateway protocol boundary bridging the Ana iOS client with agent sessions. |
| **`@twin-sparrow/voice-host-gateway`** | `packages/voice-host-gateway` | Authenticated WebSocket and transport server for real-time low-latency voice hosts. |
| **`@twin-sparrow/web-ui`** | `packages/web-ui` | Web-based inspector and control surface with embedded component registry. |
| **`@twin-sparrow/mom`** | `packages/mom` | Memory orchestrator managing long-term knowledge extraction and session indexing. |
| **`@twin-sparrow/pods`** | `packages/pods` | Sandboxed execution primitives for isolated tool runs. |
| **`apps/ana-ios`** | `apps/ana-ios` | Native SwiftUI companion client targeting iOS and iPadOS. |

---

## Mid-Conversation Context & Hardening Pipeline

Twin Sparrow features an optimized preflight pipeline that shapes, bounds, and injects structured context capsules immediately before every model invocation:

```
Context Event ──▶ [Reasoning Priors] ──▶ [Persona Contract] ──▶ [Hierarchy Header] ──▶ [Task Memory] ──▶ [Cognitive Snapshot] ──▶ [Companion Packet] ──▶ LLM Stream
```

### Preflight Guarantees & Runtime Budgeting
* **Strict Latency Budget (`maxPreflightMs: 100`):** Context preparation is constrained by runtime budget policies. In-memory stat/mtime caching and append-propagation in `CompanionStore` ensure per-turn context assembly executes in **< 10ms** (averaging ~4–6ms).
* **Token Budget Bounding:** Persona headers (≤165 tokens), hierarchy headers (≤160 tokens), task memory (≤500 tokens), and companion overlays (≤350 tokens) are dynamically clipped and budgeted before wire transmission.
* **Cognitive State Snapshots:** Real-time extraction of grounded beliefs, active constraints, blocking uncertainties, and prioritized action candidates.
* **Companion Continuity:** The dyadic companion model (**Solaris** for conceptual/inward reasoning and **Atoman** for pragmatic execution) maintains conversational orientation across turns and auto-compaction boundaries.

---

## Requirements

* **Node.js:** `≥ 20.0.0`
* **Package Manager:** `npm` workspaces (bundled with Node 20+)
* **Platform:** macOS (arm64 / x64), Linux, or Windows via WSL2
* **API Credentials:** Anthropic, OpenAI, Azure OpenAI, Google Vertex/Gemini, Bedrock, or local providers (Ollama, Mistral)

---

## Quick Start

### 1. Installation

Clone the repository and install workspace dependencies:

```bash
git clone https://github.com/Lesz-Xi/twin-sparrow.git
cd twin-sparrow
npm install
npm run build
```

### 2. Linking the CLI

To expose the `twin-sparrow` executable on your local `PATH`:

```bash
cd packages/coding-agent
npm link
```

Launch the interactive Pi-Harness TUI in any project directory:

```bash
twin-sparrow
```

### 3. Development Mode

Run watch compilation across all packages concurrently:

```bash
npm run dev
```

---

## Verification & Testing

Twin Sparrow maintains strict verification and zero-regression standards across all workspaces.

```bash
# Build all workspaces
npm run build

# Run unit and integration test suites (600+ tests across workspaces)
npm test

# Run the 20-turn preflight latency benchmark
npx tsx packages/coding-agent/scripts/benchmark-preflight-session.ts
```

---

## Configuration Surface

Configuration is resolved hierarchically across project scope (`./.twin-sparrow/`) and user scope (`~/.twin-sparrow/`):

* **`settings.json`:** Model selections, thinking budget policies, retry caps, and keybindings.
* **`AGENTS.md` / `SOUL.md`:** Agent behavioral laws, companion orientation, and operational guardrails.
* **`memory/`:** Durable SQLite / JSONL episodic memories, cognitive promotions, and journal entries.
* **`skills/`:** Dynamic reasoning protocols and domain capabilities with structured enforcement gates. The [security-audit protocol](skills/security-audit/SKILL.md) is available as `/skill:security-audit` (including from the HOEGS workspace through the user-scope skill link); it defaults to source-grounded guidance and requires explicit scope, sandbox controls, and independent review for a complete audit claim.

---

## License

See individual package `LICENSE` files. Repository is private during active development.
