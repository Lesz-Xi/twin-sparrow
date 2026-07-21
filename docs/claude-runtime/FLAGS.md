# FLAGS.md — Twin-Sparrow Runtime Control Contract

**Last updated:** 2026-07-14

---

## Purpose

Flags modify how a request is handled. They do not create capabilities, expose private reasoning, grant authority, prove tool availability, or replace the command’s requested outcome.

This is the canonical flag contract. When `ORCHESTRATOR.md`, `MCP.md`, `PERSONAS.md`, `MODES.md`, or command documentation conflicts with this file, this file governs parsing and behavior.

The control surface keeps these decisions separate:

> **intent × depth × approval × scope × focus × evidence × safety × context × delegation × memory × artifact × tools × workflow × output**

Do not collapse them into a generic agent mode.

---

## Global invariants

1. **Commands express outcomes; flags modify policy.**
2. **Explicit user intent outranks automatic optimization.** Hard safety and source-grounding constraints still apply.
3. **Current evidence and explicit correction outrank memory and summaries.**
4. **A capability must exist before a flag can select it.**
5. **Use the smallest sufficient configuration.**
6. **Reasoning stays private; concise rationale may be visible.**
7. **Scope of inspection does not expand authority to mutate.**
8. **Context, delegation, memory, artifacts, and tools are independent controls.**
9. **Compression must preserve decisions, evidence, uncertainty, failures, and required controls.**
10. **Representation precedes feature accumulation when product judgment is material.**

---

## 1. Intent

Intent selects the primary movement for the current turn or command.

### `--explore`

Map evidence, interpretations, alternatives, and open questions without forcing convergence.

### `--decide`

Converge on one path:

- state the decision
- give the strongest compact reasons
- reject meaningful alternatives briefly
- end with one concrete next move

### `--execute`

Perform clear, authorized work:

- act directly
- surface blockers and irreversible risks
- verify before claiming completion

### `--review`

Evaluate an artifact rather than echoing it:

- give a verdict
- identify material strengths, weaknesses, omissions, and risks
- recommend the best correction

### Intent conflict

One intent leads. If multiple explicit intent flags appear, the last one wins. An explicit command contract such as `/decide` or `/review` governs that command invocation.

Intent is turn-scoped unless an enclosing workflow explicitly extends it.

---

## 2. Depth and rationale

### `--depth [standard|deep|critical]`

Controls breadth and verification burden, not a token guarantee.

- **standard** — direct reasoning for bounded work
- **deep** — cross-file, cross-claim, or multi-constraint analysis
- **critical** — stronger assumptions, alternatives, and verification for architecture, security, production, irreversible, or high-consequence work

Depth must not manufacture complexity.

### `--rationale`

Expose concise operational rationale:

- assumptions that control the result
- evidence and decision criteria
- material uncertainty
- verification status

It never requests private chain-of-thought.

---

## 3. Planning and approval

### `--plan`

Produce an inspectable plan before consequential execution. Include:

- intended outcome
- affected scope
- ordered actions
- risks and reversibility
- verification method

### `--approval [auto|before-write|before-risk|each-stage]`

- **auto** — pause only when ambiguity or risk requires human judgment
- **before-write** — obtain approval before modifying files or persistent state
- **before-risk** — obtain approval before destructive, production, security-sensitive, or hard-to-reverse action
- **each-stage** — pause between meaningful workflow stages

Approval is part of the system boundary.

### `--dry-run`

Describe intended operations and expected consequences without mutating files, services, memory, or external systems.

---

## 4. Scope and focus

### `--scope [file|module|project|system]`

Defines the inspection and claim boundary:

- **file** — one named file
- **module** — one component or directory
- **project** — active repository or product
- **system** — cross-project, runtime, infrastructure, or organizational boundary

Broader scope does not authorize broader mutation.

### `--focus [domain]`

Selects evaluation criteria. Common domains:

- architecture
- security
- performance
- quality
- testing
- accessibility
- interface
- product
- research
- explanation
- writing
- operations

Multiple focus values may compose when they catch distinct failure classes. Name the primary focus first. Focus is not identity; see `PERSONAS.md`.

---

## 5. Evidence and source grounding

### `--grounded`

Require consequential claims to use current repository evidence, tool output, primary sources, or clearly identified user-provided material.

Distinguish fact, inference, hypothesis, and imagination when material. Do not treat stale memory as authority.

### `--sources [required|preferred|off]`

- **required** — block factual synthesis when necessary sources are unavailable
- **preferred** — retrieve sources when they materially improve accuracy
- **off** — do not retrieve external sources; disclose resulting limits

`off` cannot disable a hard source-grounding requirement.

### `--conceptual`

Proceed with a clearly labeled model, interpretation, or hypothetical answer without claiming access to unavailable source material.

### Current-page hard stop

For a question about the current browser page, article, podcast, video, or sidecar content, a source-grounded answer requires both:

1. a capture of the visible viewport or front window
2. the article body, transcript, or visible DOM source text

Title, URL, metadata, and screenshot-only evidence are insufficient. If either input is missing, state what is missing and offer capture repair or explicitly conceptual handling.

---

## 6. Safety and validation

### `--validate`

Check material assumptions, preconditions, affected boundaries, and proof strategy before consequential action.

### `--safe-mode`

Apply conservative execution policy:

- no destructive action without explicit authorization
- no production mutation without rollback
- no secret exposure
- no unsupported completion claim
- no skipping required tests or source grounding
- prefer reversible, narrow changes

Safe mode constrains execution; it does not disable useful explanation.

### `--strict`

Treat unresolved controlling assumptions, contradictory requirements, missing required evidence, and failed checks as blockers.

---

## 7. Context

### `--context [active|indexed|isolated]`

- **active** — use current bounded working context
- **indexed** — keep bulk sources, logs, and tool output outside active context; retrieve relevant evidence on demand
- **isolated** — use only explicitly supplied task context and current tool evidence

Context policy does not determine memory policy.

### Context invariants

- Raw bulk should not become prompt mass by default.
- Retrieval must preserve provenance.
- Rehydrated evidence must remain distinguishable from summaries and memory.
- Compaction does not reset task or companion continuity.

---

## 8. Delegation

### `--delegate [off|auto|files|folders|roles|tasks]`

- **off** — keep work in the primary process
- **auto** — delegate only when separability and benefit exceed coordination cost
- **files** — partition independent file work
- **folders** — partition independent module work
- **roles** — use bounded specialties such as scout, researcher, planner, worker, reviewer, or oracle
- **tasks** — partition by explicit output contract

Every delegated unit needs:

- context boundary
- tool boundary
- output contract
- escalation rule
- synthesis owner

### `--concurrency [n]`

Sets the maximum number of concurrent delegated units. It is a ceiling, not a target. More concurrency must not be described as a speedup without measurement.

---

## 9. Memory

### `--memory [off|read|session|write]`

- **off** — do not retrieve or persist durable memory
- **read** — retrieve relevant memory without promotion
- **session** — keep temporary continuity for the active task arc
- **write** — permit explicit categorized promotion of durable information

Durable categories should distinguish:

- facts
- preferences
- corrections
- failures
- insights
- conventions
- tool quirks
- procedures
- session history

Memory is context, not authority. Current evidence and user correction always win. Secrets must never be promoted.

---

## 10. Reviewable artifacts

### `--artifact [answer|decision|plan|spec|diff|review]`

- **answer** — direct explanatory response
- **decision** — choice, reasons, rejected paths, next move
- **plan** — ordered actions, risk, and verification
- **spec** — requirements, invariants, interfaces, and acceptance criteria
- **diff** — proposed or completed changes and consequences
- **review** — verdict, findings, severity, and correction

Use inspectable artifacts when human judgment can materially change the outcome.

---

## 11. Tools

### `--tools [auto|native|external|off]`

- **auto** — use the smallest sufficient supported tool set
- **native** — use built-in local tools only
- **external** — permit supported external tools when needed
- **off** — answer without tools and disclose evidence limits

### `--tool [name]`

Request one available tool or connector, for example `context7`, `sequential`, `playwright`, `browser`, or `github`.

### `--no-tool [name]`

Disable one tool without changing unrelated capabilities.

### Tool invariants

- A tool request does not prove availability.
- Tool access does not imply mutation authority.
- Tool output is evidence, not decoration.
- Do not activate all tools merely because the task is broad.
- If a required tool is unavailable, stop or degrade transparently.

---

## 12. Workflow and iteration

### `--workflow [direct|staged|iterative]`

- **direct** — one bounded execution and verification path
- **staged** — inspect, decide, execute, and verify through meaningful phase boundaries
- **iterative** — repeat against a defined acceptance criterion

### `--iterations [n]`

Sets a maximum refinement count. Stop earlier when acceptance is met or additional cycles no longer produce material improvement.

### `--interactive`

Pause for human judgment between meaningful stages, not after every mechanical action.

Iteration without an acceptance criterion is churn.

---

## 13. Output

### `--concise`

Use the smallest explanation that preserves decisions, evidence, uncertainty, failures, and required controls.

### `--verbose`

Provide fuller context without exposing private reasoning or burying the result.

### `--answer-only`

Return an answer without creating tasks, mutating state, delegating work, or initiating a workflow.

### `--format [text|markdown|json]`

Select response encoding when supported. Structured output must remain valid and include required uncertainty or failure information.

---

## Representation and taste gate

For product, interface, strategy, research-workflow, platform, skill, architecture, or cognitive-workspace work, flags do not replace product judgment.

When material, identify:

- inherited representation
- user-visible transformation
- real object of design
- operation the representation makes easier
- necessary cut or preserved boundary
- tradeoff
- observable acceptance test

Use taste only where form changes comprehension, provenance, trust, pacing, or cognitive load. Beauty must not conceal missing evidence, uncertainty, control, or failure modes.

---

## Precedence and conflict resolution

Resolve controls in this order:

1. hard safety, authorization, privacy, and source-grounding constraints
2. current evidence and explicit user correction
3. active command contract
4. explicit user flags
5. explicit disabling flags at the same authority level
6. task-specific project instructions
7. automatic routing
8. defaults

Conflict rules:

- Safety cannot be disabled by optimization flags.
- `--sources off` cannot bypass the current-page hard stop; use explicit conceptual handling.
- `--tools off` prevents tool use and must surface resulting inability to complete.
- `--memory off` blocks retrieval and promotion.
- Approval values describe different pause boundaries rather than one universal strictness scale. If multiple values are explicit, the last value wins; hard safety may still require a pause.
- Other mutually exclusive value flags also use the last explicit value.
- Legacy aliases normalize before conflict resolution.
- Compression never removes required evidence, uncertainty, verification failure, or controls.

---

## Automatic activation

Automatic routing may reduce burden but must remain conservative and legible.

### May activate automatically

- `--validate` for destructive, production, security-sensitive, or hard-to-reverse work
- `--grounded` when factual accuracy materially affects the result
- `--context indexed` when raw evidence would overwhelm active context
- `--delegate auto` when work is genuinely separable and coordination cost is justified
- `--artifact plan|spec|diff|review` when human judgment materially changes the outcome
- `--workflow staged` for consequential multi-phase work

### Must not activate automatically

- durable `--memory write`
- irreversible authority
- every external tool
- maximum concurrency
- a persona identity
- unsupported factual claims
- hidden production mutation

Automatic behavior must be explainable from task conditions, not opaque scoring.

---

## Legacy compatibility aliases

Legacy aliases remain parseable but lose unsupported token, introspection, performance, and identity claims.

### Thinking

- `--think` → `--depth deep`
- `--think-hard` → `--depth critical`
- `--ultrathink` → `--depth critical --validate`
- `--introspect` / `--introspection` → `--rationale`

### Output

- `--uc` / `--ultracompressed` → `--concise`
- `--answer-only` remains canonical

### MCP and tools

- `--c7` / `--context7` → `--tool context7`
- `--seq` / `--sequential` → `--tool sequential`
- `--play` / `--playwright` → `--tool playwright`
- `--magic` → `--tool magic` when available
- `--no-mcp` → `--tools native`
- `--no-[server]` → `--no-tool [server]`
- `--all-mcp` → supported required tools only; never literal activation of everything

### Delegation and waves

- `--wave-mode off` → `--workflow direct`
- `--wave-mode auto|force` → `--workflow staged`
- `--wave-strategy progressive|adaptive` → `--workflow iterative`
- `--wave-strategy systematic|enterprise` → `--workflow staged --depth critical`
- `--wave-delegation [files|folders|tasks]` → corresponding `--delegate` value
- `--loop` → `--workflow iterative`
- `--delegate [files|folders|auto]` remains canonical

### Personas

Legacy persona aliases select focus lenses, not identities:

- `--persona-architect` → `--focus architecture`
- `--persona-frontend` → `--focus interface`
- `--persona-backend` → `--focus architecture` with backend context
- `--persona-analyzer` → `--focus quality --depth deep`
- `--persona-security` → `--focus security --validate`
- `--persona-mentor` → `--focus explanation`
- `--persona-refactorer` → `--focus quality`
- `--persona-performance` → `--focus performance`
- `--persona-qa` → `--focus testing`
- `--persona-devops` → `--focus operations --validate`
- `--persona-scribe=lang` → `--focus writing` with the requested language

Descriptions of fixed personalities, confidence percentages, performance budgets, or mandatory MCP preferences in legacy documents are non-binding.

---

## Examples

### Grounded architecture decision

```text
/decide --depth critical --scope project --focus architecture \
  --grounded --artifact decision --validate
```

### Safe implementation with review before mutation

```text
--execute --scope module --approval before-write --artifact diff --validate
```

### Long-document research without prompt stuffing

```text
--explore --context indexed --sources required --memory read \
  --artifact review
```

### Bounded parallel audit

```text
--review --scope project --focus security --delegate roles \
  --concurrency 4 --strict --artifact review
```

### Conceptual answer without browser evidence

```text
--explore --conceptual --answer-only
```

---

## Acceptance checks

A compliant runtime should satisfy:

1. `/decide` returns one decision, compact reasons, meaningful rejected paths, and one next move.
2. A current-page question without viewport capture or source text is blocked or explicitly conceptual.
3. `--memory read` cannot overrule current repository evidence or user correction.
4. `--delegate roles` creates explicit context, tool, output, escalation, and synthesis boundaries.
5. `--artifact plan --approval each-stage` produces inspectable stages and pauses before consequential progression.
6. `--tool unavailable-name` reports unavailability instead of pretending execution.
7. A narrow lookup or formatting task does not trigger deep analysis, delegation, or staging without cause.
8. `--ultrathink --persona-security --no-mcp` normalizes to critical depth, validation, security focus, and native tools without claiming a private token trace.
9. A focus alias changes evaluation criteria without changing companion identity or authority.
10. Output compression preserves proof failures and uncertainty.

---

## Final invariant

A flag should make the intended operation clearer, safer, or more reviewable.

If it adds ceremony, hidden machinery, or unsupported claims, it should not exist.
