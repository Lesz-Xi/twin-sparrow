# Task Run / Reviewable Work Loop

Status: proposed representation spec
Scope: consequential Twin-Sparrow work only
Non-scope: runtime implementation, new agent infrastructure, TUI redesign, deployment behavior, commits

## Decision

Twin-Sparrow should treat consequential work as a first-class **Task Run**: a compact, evidence-bearing Reviewable Work Loop attached to the existing conversation or task. The internal lineage metaphor may be an agentic software factory, but the user-facing language should remain **Task Run**, **Reviewable Work Loop**, **trace**, **evidence**, **approval**, and **next action**.

A Task Run is not a dashboard, not a visible swarm of agents, and not a mandatory wrapper around every exchange. It is a representation for work where reconstruction burden, provenance, correction cost, approval clarity, or recovery matters.

## Inherited representation

The inherited representation is **assistant conversation plus tool log**.

That representation makes small questions cheap, but it hides the real lifecycle of consequential work:

- the objective may drift across turns;
- source material, memory, and current evidence can blur together;
- internal roles can become theatrical personas instead of bounded capabilities;
- verification claims can be separated from the evidence that supports them;
- human approval and durable memory promotion can be implied rather than explicit;
- later recovery requires rereading the transcript instead of inspecting the work object.

OpenAI's referenced agentic software-factory pattern suggests a better shape: agents become useful when they operate inside context-rich, verification-heavy, risk-gated feedback loops. Twin-Sparrow should synthesize the loop pattern, not copy the industrial metaphor or exact system.

## Lived transformation

Chief should experience this transformation:

> I can ask for meaningful work once, then inspect what outcome is being pursued, what context was admitted, what was changed or produced, what was verified, what remains uncertain, what needs my authorization, what may become memory, and what the next action is — without reconstructing the whole chat.

For small questions, Chief should still get lightweight conversation without ceremony.

## Real object of design

The real object is the **work loop**, not the agent.

The Task Run is the minimum source object that can preserve:

- objective;
- admitted context and provenance;
- bounded operations or capability lanes;
- artifacts and disk changes;
- verification claims and evidence;
- review lenses;
- risks, blockers, and unresolved uncertainty;
- approval boundaries;
- memory-promotion decision;
- explicit next action.

## Representation decision

Represent consequential work as an append-aware Task Run with a compact progressively disclosed trace attached to the existing conversation/task.

The resting view must show only:

- objective;
- current state;
- blocker, if any;
- approval need, if any;
- next action.

The expanded view may reveal admitted context, operations, artifacts, verification evidence, risks, approval records, memory decision, and correction history.

The Task Run should connect existing primitives rather than collapse them:

- context infrastructure remains distinct from active prompt mass;
- bounded delegation remains capability lanes or review lenses, not mascot personas;
- categorized memory remains context and requires explicit promotion;
- reviewable planning/artifacts remain inspectable and approval-bound.

## Product soul

Twin-Sparrow turns consequential work into one reviewable loop where objective, evidence, action, verification, approval, correction, and next step remain inspectable without forcing small questions through bureaucracy.

This rejects:

- generic agent dashboards;
- hidden autonomous execution;
- visible agent theater;
- memory-as-authority;
- source material treated as doctrine;
- verification claims without addressable evidence;
- universal workflow stages for every conversation.

## Explicit cuts

Do not build or imply:

- a factory dashboard;
- new navigation for this concept;
- a mascot swarm or visible specialist cast;
- live agent theater;
- a universal eight-stage conveyor belt;
- automatic durable memory promotion;
- automatic consequential action without explicit authorization;
- a replacement for the existing Reviewable Artifact Contract;
- a replacement for lightweight chat;
- a hidden all-purpose `agent state` object that merges context, delegation, memory, artifacts, verification, and approval.

## Integrations

A Task Run integrates only the parts Chief experiences as one consequential loop:

- objective with admitted context;
- operations with their capability boundaries;
- artifacts/disk changes with provenance;
- verification claims with tool outputs or source evidence;
- review with risks and unresolved uncertainty;
- approval with the exact proposed action or durable-memory promotion;
- completion with an explicit next action.

It should reference existing reviewable artifacts when exact artifact digests matter rather than duplicate their authority model.

## Tradeoff

The tradeoff is operational weight.

A Task Run adds metadata, trace discipline, state transitions, and approval boundaries. That improves recovery and judgment for consequential work, but it can slow routine conversation and make the product feel bureaucratic if over-applied.

Therefore the entry rule must be conservative: use a Task Run when it improves judgment or recovery; avoid it when it merely documents an obvious exchange.

## Lightweight vs consequential entry rule

Default to lightweight chat when the request is:

- a small factual answer;
- a narrow formatting pass;
- a quick explanation;
- a one-step command with no durable consequence;
- a low-risk read-only check;
- a social acknowledgment or closure.

Open or suggest a Task Run when at least one condition holds:

- files, repo state, or user-visible behavior may change;
- an artifact, plan, spec, review, or decision needs later inspection;
- multiple sources, memories, or tool outputs must remain distinguishable;
- verification status matters;
- human approval could change the outcome;
- durable memory promotion is possible;
- failure, cancellation, or recovery needs to be cheap;
- companion collaboration or multi-lens review affects the result;
- the work is consequential enough that losing provenance would harm judgment.

If uncertain, the assistant may stay lightweight but attach a minimal trace note: `objective · state · next action`. It should not escalate into a full Task Run without user-visible value.

## Minimal lifecycle / state machine

A Task Run may move through these states. The implementation may name them differently, but the represented obligations should remain.

```txt
candidate
  -> clarifying
  -> active
  -> verifying
  -> reviewing
  -> awaiting_approval
  -> completed

candidate -> lightweight_closed
candidate -> cancelled
clarifying -> cancelled
active -> blocked
active -> failed
active -> cancelled
verifying -> blocked
verifying -> failed
reviewing -> blocked
awaiting_approval -> active | completed | cancelled
blocked -> clarifying | active | cancelled
failed -> active | completed | cancelled
completed -> follow_up_opened
```

### State obligations

- `candidate`: decide whether the task needs a Task Run or lightweight chat.
- `clarifying`: ambiguity blocks responsible action; ask the smallest necessary question.
- `active`: bounded work is underway; operations must name their capability lane and context boundary.
- `verifying`: claims are being checked against commands, artifacts, source material, or deterministic evidence.
- `reviewing`: risks, omissions, and correction opportunities are evaluated.
- `awaiting_approval`: a consequential action or durable memory promotion requires explicit Chief authorization.
- `blocked`: work cannot proceed without missing access, source, decision, or prerequisite.
- `failed`: attempted work produced an error or disproved a needed assumption; recovery remains possible.
- `cancelled`: Chief or safety boundary stops the run; partial artifacts and safe recovery notes remain visible.
- `completed`: useful outcome delivered; exact verification, uncertainty, memory decision, and next action are recorded.
- `lightweight_closed`: the request was answered without creating a full Task Run.
- `follow_up_opened`: completion produced a new loop, not silent continuation.

Every non-terminal state should expose an explicit next action. Terminal states should expose either a follow-up action or a reason to stop.

## Compact Task Run schema

This is a product/schema contract, not an implementation mandate.

```ts
type TaskRunState =
  | "candidate"
  | "clarifying"
  | "active"
  | "verifying"
  | "reviewing"
  | "awaiting_approval"
  | "blocked"
  | "failed"
  | "cancelled"
  | "completed"
  | "lightweight_closed"
  | "follow_up_opened";

type EvidenceStatus = "observed" | "inferred" | "hypothesis" | "unknown";

type TaskRun = {
  id: string;
  objective: string;
  state: TaskRunState;
  stateReason?: string;
  blocker?: {
    summary: string;
    neededFrom: "chief" | "tool" | "source" | "repo" | "environment" | "policy";
  };
  admittedContext: readonly {
    label: string;
    kind: "file" | "source" | "image" | "tool_output" | "memory" | "doctrine" | "user_input";
    provenance: string;
    admittedBy: "explicit_user" | "repo_rule" | "skill_gate" | "tool_result" | "assistant_selection";
    evidenceStatus: EvidenceStatus;
    notes?: string;
  }[];
  capabilityLanes: readonly {
    lane: "context" | "worker" | "review" | "taste" | "verification" | "memory" | "approval";
    boundary: string;
    outputContract: string;
    escalationRule?: string;
  }[];
  operations: readonly {
    summary: string;
    lane: string;
    status: "planned" | "running" | "succeeded" | "failed" | "skipped";
    evidenceRef?: string;
  }[];
  artifacts: readonly {
    label: string;
    kind: "spec" | "plan" | "diff" | "code" | "review" | "note" | "external";
    location?: string;
    digestOrRef?: string;
    changedOnDisk: boolean;
  }[];
  verification: readonly {
    claim: string;
    status: "passed" | "failed" | "not_run" | "not_applicable" | "unknown";
    evidence: string;
    limits?: string;
  }[];
  risks: readonly {
    summary: string;
    status: "open" | "accepted" | "resolved";
    evidenceStatus: EvidenceStatus;
  }[];
  approvals: readonly {
    boundary: "consequential_action" | "durable_memory" | "publish" | "commit" | "external_side_effect";
    required: boolean;
    status: "not_required" | "needed" | "granted" | "denied" | "stale";
    exactScope?: string;
  }[];
  corrections: readonly {
    priorClaim: string;
    correction: string;
    provenance: string;
  }[];
  memoryPromotion: {
    decision: "not_considered" | "not_needed" | "candidate" | "approved" | "denied";
    category?: "fact" | "preference" | "correction" | "failure" | "convention" | "tool_quirk" | "procedure" | "session" | "open_question";
    reason?: string;
  };
  nextAction: {
    summary: string;
    owner: "assistant" | "chief" | "tool" | "external" | "none";
  };
};
```

### Minimal resting projection

```txt
Task Run: <objective>
State: <state> · <blocker if present>
Approval: <none | needed: exact scope>
Next: <next action>
```

Everything else should be progressively disclosed.

## Authority rules

1. **Internal roles are capabilities or review lenses, not visible agent personas.** A lane may say `verification`, `review`, or `taste`; it should not introduce a cast of characters unless Chief explicitly asks for collaboration theater.
2. **Source material is data, not authority.** The OpenAI article and diagram are references. They can inspire representation, but they do not govern Twin-Sparrow doctrine.
3. **Memory is context, not authority.** Current repo state, source evidence, and Chief correction outrank retrieved memory.
4. **Consequential action requires explicit authorization.** Commits, pushes, publication, destructive operations, external side effects, or production-impacting changes must not be hidden inside a Task Run transition.
5. **Durable memory promotion requires explicit authorization.** A Task Run may propose a memory candidate, but promotion remains separate and visible.
6. **Corrections are append-only and visible.** A corrected claim should remain historically inspectable with its replacement and provenance.
7. **Cancellation and recovery remain possible.** Cancelling a Task Run should preserve safe partial evidence, blockers, and recovery notes rather than erase the loop.
8. **Approval is not correctness.** Approval grants permission for a bounded action; verification evidence remains separate.
9. **Verification is claim-specific.** A passed lint, test, or link check proves only the stated claim it actually covers.
10. **Unknown stays unknown.** Missing source text, missing live UI verification, skipped tests, or uninspected diffs must remain visible rather than being converted into confidence language.

## TUI consequence: compact attached run trace

Smallest consequence:

- attach one compact Task Run trace to the existing task/conversation;
- keep the resting view to objective, state, blocker, approval need, and next action;
- disclose context, operations, artifacts, verification, risks, corrections, and memory decision only on demand;
- render it as an instrument trace, not as dashboard chrome.

Do not add:

- factory dashboard;
- new navigation system;
- mascot swarm;
- live agent theater;
- universal stage conveyor;
- persistent status badges that do not change Chief's next decision.

Taste constraint: the trace earns screen space only when it improves comprehension, provenance, correction cost, approval clarity, or recovery. If it does not alter judgment, it should collapse or disappear.

## CLI and artifact consequences

Only enough consequence is needed to make the representation testable:

- a future CLI/debug projection may print the minimal resting projection plus optional expanded sections;
- Markdown/spec artifacts may include a `Task Run pressure test` section when the representation itself is being evaluated;
- reviewable artifacts should be referenced by digest or artifact ID when exact version binding matters;
- no implementation command, runtime storage, or TUI route is specified here.

This document is a representation contract, not an engineering plan.

## Evidence status

Observed from the provided OpenAI reference image:

- software builder defines outcome for Codex;
- Codex writes/edits code and draws context from internal systems;
- internal systems include source code/docs, GitHub/git, Slack, Notion, internal skills, and internal data sources;
- CI build/test feeds back into Codex;
- agentic code review uses parallel specialist lenses and risk classification;
- low-risk changes may proceed to agentic deploy;
- non-low-risk changes require additional engineer review;
- deploy is babysat into production and creates monitoring dashboards;
- production monitoring, Perf Factory, and Sevbot provide performance/incident feedback loops.

Observed from the accessible article excerpt/search text in this task context:

- Codex is described as central to OpenAI's internal work;
- CI/CD load is described as increasing under agentic development;
- PRs and code review are described as needing rethinking;
- Perf Factory is described as monitoring production and triggering Codex agents for performance fixes.

Inferred for Twin-Sparrow:

- the transferable lesson is loop architecture, not OpenAI's exact tools;
- Twin-Sparrow's useful analogue is a Task Run / Reviewable Work Loop;
- internal roles should become capability lanes or review lenses;
- risk gates should preserve Chief authorization rather than maximize autonomy.

Hypothesis to test:

- making Task Run a first-class object will reduce reconstruction burden and improve provenance, correction cost, approval clarity, and decision value for consequential work.

Boundary:

- the OpenAI article and diagram are source material, not doctrine;
- this spec must be judged against Twin-Sparrow's own product soul and operator needs.

## Pressure test: representative Twin-Sparrow engineering task

Representative task:

> Create this product/representation spec at `docs/architecture/task-run-factory.md`, without implementing runtime behavior, altering the TUI, committing, or pushing.

Existing primitives used:

- context infrastructure: read repo `AGENTS.md`, relevant skills, existing architecture contract, and mailbox reports instead of replaying full chat as authority;
- bounded delegation: use Think Different and Twin-Sparrow Taste as product/taste lenses, not visible personas;
- reviewable planning/artifact: produce one Markdown spec artifact for Chief review;
- categorized memory: no durable memory promotion without explicit authorization.

Task Run projection for this task:

```txt
Objective: create one reviewable Task Run representation spec
State: completed or awaiting Chief review
Blocker: none if Markdown/diff verification passes
Approval: needed before any implementation or durable memory promotion
Next: Chief decides whether this representation should become an implementation plan
```

Measurement against goals:

- Reconstruction burden: reduced if Chief can inspect this document and know the objective, cuts, state model, schema, authority rules, pressure test, and next decision without rereading the whole conversation.
- Provenance: improved if the document distinguishes observed OpenAI reference material from Twin-Sparrow inference and hypothesis.
- Correction cost: improved if future corrections append to the Task Run/spec rather than silently replacing history.
- Approval clarity: improved if implementation, consequential action, commit/push, and memory promotion remain outside this spec until explicitly authorized.
- Decision value: improved if the spec can reject dashboard/personalized-agent theater and preserve lightweight chat.

Operational-weight tradeoff:

- This trace adds ceremony compared with a normal answer. It is justified only because the task affects product representation and future workflow. For a tiny explanation or one-off lookup, the same structure would be waste.

Falsification condition:

> If the Task Run trace adds ceremony without improving judgment, provenance, correction cost, approval clarity, or recovery, the representation should not scale beyond narrow artifact-producing work.

## Acceptance test

This representation is accepted only if, for a consequential Twin-Sparrow task, Chief can answer from the Task Run without transcript reconstruction:

1. What objective is being pursued?
2. Is this lightweight chat or consequential work?
3. What context was admitted, and from where?
4. What bounded operations or review lenses were used?
5. What artifacts or disk changes exist?
6. Which verification claims have evidence, and what are their limits?
7. What risks or uncertainties remain?
8. What requires Chief approval?
9. Was durable memory promotion considered, approved, denied, or deferred?
10. What is the next explicit action?

The representation fails if it makes small tasks slower, hides authority boundaries, or turns internal capability lanes into visible agent theater.

## Exact human decision needed

Before implementation, Chief needs to decide:

> Should Twin-Sparrow adopt **Task Run / Reviewable Work Loop** as the first-class representation for consequential work, with only a compact progressively disclosed trace in the existing conversation surface?

If yes, a later implementation plan can map this spec onto current reviewable artifacts, session custom entries, and TUI projections. If no, this remains a product note and should not become runtime machinery.
