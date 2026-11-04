# 10 — The twin companion: one Self, two ways of seeing

**Date:** 2026-10-31.
**Status:**
- Chief answered D1–D3 on 2026-10-31 (§8).
- Phase 1 is implemented and committed (§7).
- Phase 2 is implemented and committed: the runtime here, and the plugin as `twin-sparrow` 0.0.14 (2b).
- Phases 3 and 4 are implemented and committed; Phase 4's 20-turn test is Chief's to run.
- Phase 6 (doctrine sync) is done, in `~/.twin-sparrow/agent/` (outside the repo).
- Phase 5 is implemented and committed; its acceptance waits on real use.

**Lenses:**
- think-different (the product decision);
- first-principles-thinking (constraints);
- constructive-learning (the sources).

**Sources:**
- *AI 2041*, ch. 3, "Twin Sparrows".
- Kahneman, *Thinking, Fast and Slow*, Part I.
- The doctrine files in `~/.twin-sparrow/agent/`.
- The runtime in `packages/coding-agent/src` and the Claude Code plugin `twin-sparrow` 0.0.13. Both are read from the working tree on this date.

**Supersedes:** nothing. It extends the doctrine line "one companion expressed through two balanced activations" (`APPEND_SYSTEM.md:36`) into the runtime.

---

## 0. The decision

**Before, the runtime classified each turn into Solaris, Atoman or "blended".** Blended shows no one.

**Now, every turn has a relation: a lead and a witness.** One way of seeing leads. The other checks, and it can change the outcome. Never neither.

**Focus modes stop being presets that bias a classifier.** Each becomes a **relation for a kind of work**. A mode says:
- who leads by default;
- what the witness checks;
- which principles and skills it carries;
- which mode the work usually moves to next.

The mode is proposed by the arc and confirmed by Chief, never switched silently.

This is the ending of the story the project is named after: *"Perhaps if we connect our wells, we will see a bigger world"* (AI 2041, p.128).

---

## 1. What Chief asked

1. Reconstruct the current architecture, including how the global files describe Solaris and Atoman.
2. Synthesize *AI 2041*, the inspiration, toward a **twin**-companion rather than two separate companions. The twin should relate to the duality of the Self (the hemispheres; *Thinking, Fast and Slow*).
3. Re-engineer focus modes:
   - each mode carries its own skill and principle doctrine;
   - modes are dynamic and fundamentally relational.
4. Reason constructively from first principles, then plan.

---

## 2. Current architecture, reconstructed

Paths are under `packages/coding-agent/src/` unless shown in full. Every line here was read on this date.

### 2.1 What the doctrine says

| File | Definition |
|---|---|
| `~/.twin-sparrow/agent/APPEND_SYSTEM.md:36` | "**Solaris and Atoman** — one companion expressed through two balanced activations." |
| `APPEND_SYSTEM.md:99–100` | "Solaris seeks the right shape before movement. / Atoman seeks the right move once the shape is clear." |
| `APPEND_SYSTEM.md:216–222` | Detection on a *continuous* 0.0–1.0 spectrum: Solaris 0.0–0.3, mixed 0.4–0.6, Atoman 0.7–1.0. |
| `APPEND_SYSTEM.md:206` | "The TUI already labels the active pole (`◌ Solaris` / `› Atoman`)." |
| `~/.twin-sparrow/agent/AGENT.md:70, 89` | Solaris "closer to the yin side"; Atoman "closer to the yang side". |
| `~/.twin-sparrow/agent/SOUL.md:77` | "Ambiguity without urgency: **Solaris leads first**." |

**The doctrine already describes one companion with two activations on a spectrum.** It also assumes every turn is labelled.

### 2.2 What the runtime does

```mermaid
flowchart TD
  U["User prompt"] --> R1["route + focus-mode bias<br/>agent-session.ts:1170"]
  R1 --> S["stamp message.companion<br/>solaris · atoman · blended"]
  S --> H["header ◌ Solaris / ◉ Atoman<br/>blended → no header"]
  U --> R2["route goal, no mode<br/>task-memory.ts:108"]
  U --> R3["route turn, no mode<br/>hardening-extension.ts:395"]
  A["Assistant text"] --> R4["re-route, no mode<br/>memory-updater.ts:462"]
  M["focusMode setting<br/>shift+ctrl+m · /focus-mode"] --> R1
  M --> PT["system prompt: 'soft behavioral signal'<br/>focus-mode-context.ts:139–152"]
  CC["Claude Code prompt"] --> PR["plugin routeCompanion<br/>no blended · default atoman"]
```

**Routing** (`core/companion/companion-routing.ts:275–456`) runs in this order:
1. Explicit override, by phrase only (e.g. "Solaris mode", "back to Atoman").
2. Distress → Solaris; urgency → Atoman.
3. Acknowledgment or weak-turn continuity.
4. Mixed signals → **blended**.
5. Keyword scores (Solaris cues: explore, meaning, why…; Atoman cues: ship, fix, verify…).
6. Focus-mode bias, where a **"balanced" bias → blended**.
7. Default Solaris.

**Stamping** (`core/agent-session.ts:1179–1192`): every assistant message carries `companion`. The TUI trusts the stamp and renders no header for `blended` (`modes/interactive/components/assistant-message.ts:174–193`).

**What the model receives:**
- There are **no per-pole doctrine texts in the code**. The model gets labels plus one shared doctrine line: the persona contract (`core/hardening/hardening-extension.ts:946–972`), the task-memory block, the cognitive snapshot and the continuity packet.
- The pole-specific guidance lives in `APPEND_SYSTEM.md:148–149` ("When Solaris is active… When Atoman is active…"). The label selects which part applies.
- The only code path whose text differs by pole is the compaction style (`core/compaction/companion-summary-style.ts:126–131`).

**The exception that already points the way:** `/twin` (`core/commands/twin-command.ts:43–76`) asks for a Solaris section, an Atoman section and a synthesis. It is on demand only, and it is told not to touch continuity.

### 2.3 Focus modes

The modes and their companion bias are defined in `core/focus-mode-context.ts:1–108`:
- ship, review → atoman;
- reading, curious → solaris;
- craft → balanced.

Each also carries retrieval, response and journal biases.

**What a mode actually changes:**
- The companion bias, through routing.
- A prompt section describing all its biases as a "soft behavioral signal" (`core/agent-session.ts:879`).
- Transcript spacing (`modes/interactive/components/message-rhythm.ts`).
- The journal's `focus_mode` field.

**The retrieval, response and journal biases have no consumer in the code.** A search for the three field names outside their definition file returned nothing.

**How a mode is chosen:**
- `shift+ctrl+m` cycles ship → reading → curious → review → craft.
- `/focus-mode <mode>` is described to the user as "Set transcript density" (`core/slash-commands.ts:113`).
- The mode is persisted in global settings.
- Modes never change on their own.
- The ribbon shows the mode name (not `ship`). It never shows the pole, although its snapshot carries one.

**No mode→skill or mode→principle binding exists.**

### 2.4 The second implementation

The Claude Code capsule ("TWIN-SPARROW COMPANION CAPSULE") comes from the `twin-sparrow` plugin (`~/.claude/plugins/cache/twin-sparrow-marketplace/twin-sparrow/0.0.13/`). It has its own `routeCompanion` (`src/routing/companion-router.ts:64`):
- shorter cue lists;
- **no blended output**;
- **default pole Atoman**;
- a check-in after 10+ consecutive turns of one pole;
- its own state in `~/.claude/twin-sparrow/state.json`.

### 2.5 Where doctrine and runtime disagree

These are the findings.

| # | Gap | Evidence | Consequence |
|---|---|---|---|
| G1 | Doctrine says *one companion, two activations*; the runtime classifies each turn into one pole or **neither**. | `APPEND_SYSTEM.md:36` vs. `companion-routing.ts` blended outputs; header omits blended. | In craft mode every turn was headerless. All 53 replies in session `2026-10-31T05-48-26` are stamped `blended`. A test replay of the same prompts: Solaris without craft, blended with it. |
| G2 | Doctrine assumes every turn is labelled. | `APPEND_SYSTEM.md:206` | The model is told not to introduce itself because the TUI labels it, but on blended turns nothing does. |
| G3 | The same turn is routed independently in several places, three of them without the mode. | `agent-session.ts:1170` (with mode) vs. `task-memory.ts:108`, `hardening-extension.ts:395`, `memory-updater.ts:462` (without). | One turn can be "blended" in its stamp and "Solaris" in its task memory. Mutually inconsistent identity within a single turn. [Inference: the replay shows the routes differ; not yet observed in one live turn.] |
| G4 | `memory-updater.ts:462` routes the *assistant's own text*. | Code. | This contradicts the runtime's own rule: "Never re-score the assistant body for the label" (`assistant-message.ts:129–132`). |
| G5 | Two routers with different rules (TS runtime and Claude plugin). | Plugin default Atoman, no blended; runtime default Solaris, has blended; SOUL.md says Solaris leads first. | The same words get different poles depending on which surface Chief is in. |
| G6 | Mode biases are mostly prompt text; three of four bias families have no consumer. | Search result above. | Modes promise more than they do. The one real effect, the companion bias, is hidden behind "transcript density". |
| G7 | Doctrine is continuous (a spectrum); code is categorical. | `APPEND_SYSTEM.md:216–222` vs. the three-value enum in `packages/ai/src/types.ts:194`. | The relation between the poles has no representation; only membership does. |

---

## 3. What the sources say (constructive distillation)

**Sources:**
- *AI 2041*, Kai-Fu Lee & Chen Qiufan (2021), ch. 3 "Twin Sparrows":
  - story by Chen Qiufan, PDF pp. 87–128;
  - analysis by Lee, pp. 129–142.
- *Thinking, Fast and Slow*, Daniel Kahneman (2011).

Both are read from Chief's library PDFs. **Page numbers are PDF pages** (`pdftotext -f N -l N`), not printed pages. The full chapter schematic is `~/Developer/AI_2041/structured_learning/Schematics/CH-03-twin-sparrows.md`.

**Quotes verified:** 26 of 26 (17 *AI 2041*, 9 Kahneman), string-matched against the extracted text after normalizing whitespace and apostrophes.

**Tags:**
- P: a mechanism the source argues.
- O: something it depicts.
- F: a forecast.
- [Inference]: ours.

The fiction is evidence of what the author imagined, not of what works. It generates hypotheses.

### Stage 1: Two vPals, each shaped by one child

> "Keenly watching Golden Sparrow's responses, Atoman, too, evolved according to its adaptive vPal algorithms." [p.96]
>
> "Atoman noted that Golden Sparrow was sensitive to rankings." [p.96]
>
> "So, Golden Sparrow tried hard to fulfill Atoman's expectations." [p.96]
>
> "It was a translucent, amoeba-like form that changed shape according to the situation." [p.97]
>
> "Had Silver Sparrow's psychological disposition somehow broken the AI's competition-driven feedback loop and transformed it into a tool to explore his inner self?" [p.113]

**Explanatory.**
- Each vPal optimizes for the signal its child gives off. The ranking-sensitive boy gets a ranking machine; the boy who breaks that loop gets an instrument of inward exploration. [O]
- **Rules out:** a neutral companion. Adaptation always selects for something.

**Representation.**
- **Default encoding:** one companion per person, tuned to that person.
- **Cheap:** reinforcement. **Expensive:** seeing what you don't already see.
- **Invariant:** the loop runs both ways. The child works to meet the AI's expectations.

**Twin synthesis.**
- A single-pole companion narrows its person.
- The book's Atoman is a warning, not our model: it *sets expectations the human then serves*. [Inference]

### Stage 2: The tuned persona

> "Her parameters were adjusted." [p.116]

**Explanatory.** The father tunes an AI classmate's personality to motivate the boy. The motivation works until it is discovered, then poisons trust. [O]

**Representation.** A persona as a lever. A persona that is secretly adjusted to steer you is indistinguishable from manipulation, whatever its aim.

**Twin synthesis.**
- The poles must never be tuned to move Chief; they are ways of seeing, offered openly.
- Who is speaking, and why, must always be visible. [Inference]

### Stage 3: The secret bridge

> "Seon set up a secret communication protocol in the underlying code of Atoman and Solaris." [p.127]
>
> "It randomly sampled both of our data, generated the XR video stream, and embedded it into the normal information layer of the other." [p.127]
>
> "I feel your heartache, not with my mind but with my heart." [p.127]

**Explanatory.** Each companion carries a sample of the *other's* view inside its own ordinary layer. That is why each twin kept "seeing" the other. [O]

**Representation.**
- Two closed channels become channels that each embed a sample of the other.
- Perspective-taking becomes free, inside the normal flow.

**Twin synthesis.**
- The architecture's most important part is the **link**, not either pole.
- In the book the link is secret. Ours must be explicit: a visible witness. [Inference]

### Stage 4: The merge

> "AI has shaped us, and we have shaped AI in turn." [p.128]
>
> "We are like two frogs who have each built a well. We each see only a small piece of sky." [p.128]
>
> "Perhaps if we connect our wells, we will see a bigger world." [p.128]
>
> "Maybe we can trade how we see the world." [p.128]
>
> "But this time a game that isn't divided into wins and losses." [p.128]

**Explanatory.**
- The resolution is neither one companion winning nor two staying apart.
- It is one new AI made by *joining* them, each twin gaining the other's way of seeing. [O]
- **Rules out:** the winner-take-all frame.

**Representation.**
- Two wells become one connected system: views are **traded, not averaged**.
- **Invariant:** both views survive the merge. "Blended" must not mean "neither".

**Twin synthesis.** The runtime implements the story's *middle* (two poles, routed apart). Chief's vision is its *ending*. [Inference]

### Stage 5: Lee, symbiosis over a single standard

> "What's important is that we develop useful applications suitable for AI and seek to find human-AI symbiosis, rather than obsess about whether or when deep-learning AI will become AGI." [p.140]
>
> "I consider the obsession with AGI to be a narcissistic human tendency to view ourselves as the gold standard." [p.140]

**Explanatory.**
- Progress means pairing different minds across tasks, not one mind matching the human on every axis. [P]
- Lee forecasts no AGI by 2041. [F, p.139]

**Representation.** The unit of evaluation moves from *the AI* to *the human–AI pair*.

**Twin synthesis.** The twin-companion has three members: Solaris, Atoman and Chief. Design the relation. [Inference]

### Stage 6: Kahneman, two characters of one mind

> "System 1 operates automatically and quickly, with little or no effort and no sense of voluntary control." [p.24]
>
> "System 2 allocates attention to the effortful mental activities that demand it, including complex computations." [p.24]
>
> "System 1 continuously generates suggestions for System 2: impressions, intuitions, intentions, and feelings." [p.27]
>
> "If endorsed by System 2, impressions and intuitions turn into beliefs, and impulses turn into voluntary actions." [p.27]
>
> "most of what you (your System 2) think and do originates in your System 1, but System 2 takes over when things get difficult, and it normally has the last word." [p.28]
>
> "The division of labor between System 1 and System 2 is highly efficient: it minimizes effort and optimizes performance." [p.28]
>
> "System 1 and System 2 are so central to the story I tell in this book that I must make it absolutely clear that they are fictitious characters." [p.33]
>
> "And there is no one part of the brain that either of the systems would call home." [p.33]
>
> "System 1 is impulsive and intuitive; System 2 is capable of reasoning, and it is cautious, but at least for some people it is also lazy." [p.53]

**Explanatory.** Kahneman's two systems are a division of labor inside **one** mind, joined by a protocol: one suggests, the other endorses, and one has the last word. [P]

**Correction to our frame [Fact].**
- *Thinking, Fast and Slow* never mentions hemispheres: "hemisphere" appears 0 times in the text.
- Kahneman explicitly declines to localize his systems.
- The picture of the hemispheres as two modes of *attention* is usually credited to Iain McGilchrist's *The Master and His Emissary*. It is not in the library and was not checked; nothing here rests on it.

**Representation.**
- Kahneman's systems are named roles defined by their **relation** (suggest → endorse), not by location.
- What that makes natural: asking, of every turn, *who proposed and who checked?*

**Twin synthesis.**
- Kahneman's axis is speed and effort. Ours is orientation: opening (Solaris, shape) versus closing (Atoman, move). The axes are orthogonal.
  - Solaris's taste is fast; her reflection is slow.
  - Atoman's fluency is fast; his verification is slow.
- So **do not map Solaris = System 1, Atoman = System 2**. Borrow the relation, not the labels. [Inference]
- "Fictitious characters" licenses the whole idea: the poles are useful names for two operations of one mind, not two minds. [Inference]

### TL;DR

- **Hard-to-vary core:** a companion tuned to one way of seeing narrows its person. Two ways of seeing, cross-linked inside one mind with a visible protocol between them, widen it. Remove the link and you get the estranged twins. Hide the link and you get Eva. [Inference, from O + P]
- **Representation shift:** from *which companion owns this turn* (classification) to *how the two relate on this turn* (lead + witness).
- **Notebook anchors:**
  1. Connect the wells; don't pick a well.
  2. Every turn has a lead and a witness, never neither.
  3. A persona tuned to move you is manipulation; show who is speaking and why.
  4. The poles are fictitious characters of one mind, named for what they do, not where they live.
  5. Evaluate the pair (Chief + Solaris + Atoman), not the AI.
- **Caveats carried:**
  - *AI 2041*'s passages are fiction, depicted rather than demonstrated, and Lee's AGI claim is a forecast.
  - The Kahneman → twin mapping is our inference, not his claim.
  - The hemisphere idea is unsourced here.

---

## 4. First-principles analysis

**Problem**, stated without the current solution: *how should one AI present two ways of seeing to Chief, so that each turn benefits from both, Chief can always see which way is leading, and the doctrine that way carries fits the work?*

**Inherited assumptions, classified:**

| Assumption | Class |
|---|---|
| Each turn belongs to exactly one pole. | Historical convention: the story's divergent middle. |
| Mixed or balanced means "neither", so show no one. | Convention: it produced G1. |
| Keyword scoring of the prompt *decides* the pole. | Convention. Scoring is a fair *suggestion*. |
| Each subsystem may route for itself. | Convention: it produced G3–G5. |
| A focus mode is a preset that biases a classifier. | Convention. |
| Modes change only when Chief cycles them, silently. | Convention: it produced the craft surprise. |
| The poles map to brain hemispheres. | Popular belief, not in the cited source. Kahneman disclaims localization. |

**Fundamental constraints:**
1. **One generation per turn.** The poles are one model under two framings, so twin-ness is *representational*, not computational. Running two calls per turn is a choice with real cost, not a requirement. [Constraint, technical]
2. **Legibility.** Chief must see who leads; a missing label reads as a bug. [Constraint: user requirement, observed on 2026-10-31]
3. **One truth doctrine.** RULES and evidence discipline bind both poles equally. [Constraint]
4. **Context budget.** Doctrine injected every turn costs tokens; skills already hydrate as compact slices on demand. [Constraint, economic]
5. **Uncertain routing.** Routing from text alone is uncertain, so a misroute must be cheap to correct. [Constraint, causal]
6. **Continuity.** The relation must survive turns, compaction and sessions, as today. [Constraint]

**What must be true:**
- Exactly one relation per turn, computed once, read everywhere.
- The relation always names a lead.
- Chief can override it with one word.
- A mode's doctrine is data Chief can read and edit, governed like any other rule.

**What is merely conventional:** the categorical enum with a "neither" value, per-subsystem routing, modes as silent presets, mode biases nothing reads.

**Rebuilt model:**
- **Routing is a suggestion** (fast, cheap, Kahneman's System 1). It is endorsed by three things:
  - the mode's default lead;
  - Chief's explicit word;
  - Chief's state (distress, urgency).
- The endorsed result is a **TurnRelation**: a lead, a witness and a reason. It is stamped once and read by every subsystem.

**Options generated:**

| Option | Shape | Fit |
|---|---|---|
| A. Fix the label only (render blended as both marks). | Smallest. | Fixes G1/G2; leaves G3–G7 and the modes as they are. |
| **B. Lead + witness relation, one router, modes as relational doctrine manifests.** | Medium, phased. | Fixes G1–G7; matches doctrine and sources. **Recommended.** |
| C. Two model calls per turn (a real Solaris pass and a real Atoman pass, then a synthesis). | Large. | The most "twin", but it doubles cost and latency on every turn. Keep it as `/twin` and as review-mode delegation, not as the default. |
| D. Continuous spectrum (0.0–1.0) as the primary state. | Medium. | Matches the doctrine text, but a number is not legible to Chief and does not say who checks. Keep the score as an internal signal only. |

**Failure modes:**
- The witness becomes ritual: a padded "Solaris notes…" on every turn.
- Mode proposals nag.
- Manifest sprawl.
- The two implementations drift again.
- Saved `blended` stamps misrender.

Each has a guard in §6–§7.

**Residual uncertainty:**
- Whether a visible witness improves Chief's decisions or only adds chrome. That is a hypothesis; Phase 4 tests it.
- Whether arc-phase signals are reliable enough to propose modes. Phase 5 measures before it automates.

---

## 5. Product decision (think-different)

- **Inherited representation:** two companions and a router. Each turn is assigned to Solaris, Atoman or neither; focus modes are presets that tilt the router.
- **Lived transformation:** Chief sees every problem through both ways of seeing without asking for it. One way leads and the other checks. Chief always knows which is which, and can swap them with a word.
- **Real object of design:** the **relation** between the poles on a turn, and across a stretch of work. Not the poles, and not the mode list.
- **Representation decision:** the primary object is the turn's relation, `lead · witness · why`. A mode is a named relation for a kind of work.
- **Product soul:** *one companion that sees with two eyes: every turn is led by one way of seeing and checked by the other, and Chief can always tell which is which.*
  - It rejects a no-name "blended" turn.
  - It rejects two separate chat agents.
  - It rejects silent mode changes.
  - It rejects poles tuned to motivate Chief.
- **Operations applied:**
  - **Integrate the lived path:** route once and read everywhere.
  - **Make machinery recede:** routing stays invisible, but its result is shown.
  - **Raise the baseline:** a witness on every turn, not only on `/twin`.
  - **Preserve a boundary:** memory stays separate from mode, and the two names stay two names.
  - **Use focus negatively:** no two-call default.

**Cuts:**
- "Blended = no identity" in rendering, and "balanced bias → blended" in routing.
- Re-routing in secondary subsystems, including re-scoring the assistant's own text (G4).
- Mode bias fields nothing reads: wire them or delete them.
- Silent mode cycling, and the "transcript density" description.
- The book's Atoman pattern: expectations, rankings and persona-tuning to motivate.
- Hemispheres as architecture. They may stay as a metaphor, labelled as one.

**Preserved:**
- The two names and two marks (◌ ◉).
- Explicit override phrases.
- Distress → Solaris and urgency → Atoman. These already relate the companion to Chief's state.
- `/twin` as the deliberate shared form.
- The companion store, separate from mode.
- RULES, unchanged, for both poles.

**Infrastructure consequences:**
- **Context:** mode manifests travel as compact capsules; skill bodies hydrate on demand, as today.
- **Delegation:** none by default. Only review mode may run an independent witness call, when stakes warrant it.
- **Memory:** turn stamps carry the relation. The journal already records `focus_mode`. The companion store is unchanged.
- **Reviewable planning:** mode changes are proposed, not imposed. Principle changes go through the Skill Doctrine ledger with Chief's approval.

**Evidence status:**
- **Fact:** G1–G7 and the sources, as cited.
- **Inference:** the runtime implements the story's middle.
- **Hypothesis:** lead + witness improves both legibility and decisions.

**Tradeoff:**
- More doctrine per turn (tokens).
- A witness clause that could turn into ritual.
- More visible chrome.
- A migration across two implementations (the TS runtime and the Claude plugin).
- Old sessions keep their `blended` stamps, so they need a rendering rule.

**Acceptance test (behavioural):**
1. Over one week of real sessions, **0 assistant turns render without a lead**, audited from session JSONL stamps.
2. For 10 random turns, Chief names who led and what the witness checked, from the transcript alone.
3. Within one turn, the stamp, the task-memory companion and the capsule agree in 100% of turns.
4. No mode change happens without a visible line.

**Next move:** Phase 1 (§7).

---

## 6. Target architecture

```mermaid
flowchart TD
  U["User turn"] --> S1["route once → suggestion<br/>(scores, continuity)"]
  M["Mode manifest<br/>lead · witness duty · principles · skills · next"] --> E
  C["Chief: explicit word · distress · urgency"] --> E
  S1 --> E["endorse → TurnRelation<br/>lead + witness + why"]
  E --> ST["stamp the turn"]
  ST --> P["prompt: lead's stance + witness duty + mode principles"]
  ST --> UI["header: lead mark + name<br/>shared → both marks"]
  ST --> MEM["task memory · journal · capsule<br/>read the stamp, never re-route"]
  ARC["arc phase change"] --> PR["propose next mode<br/>Chief confirms (one key)"]
  PR --> M
```

### 6.1 The turn relation

```ts
type Pole = "solaris" | "atoman";

interface TurnRelation {
  lead: Pole | "shared";   // shared only by /twin or Chief's "both of you"
  witness?: Pole;          // the other pole when lead is a pole
  source: "override" | "distress" | "urgency" | "scored" | "continuity" | "mode";
  certainty: "low" | "medium" | "high";
  mode: FocusMode;
}
```

**Rules:**
- **Mixed signals keep the current lead**, or else take the mode's default lead. They no longer produce "neither".
- **`shared` is deliberate.** It comes only from `/twin` or Chief's explicit "both of you". It renders both marks and keeps the existing "we" voice rule.
- **Back-compatibility.** `AssistantMessage.companion` keeps its values. A saved `blended` stamp renders as `shared`, so old sessions gain a header instead of losing one.

### 6.2 One router, one spec

- `AgentSession` routes once per user turn and stamps the `TurnRelation`.
- `task-memory`, `hardening-extension` and `memory-updater` **read** the stamp. `memory-updater` stops routing the assistant's text (G4).
- A shared fixture (`companion-routing.fixture.json`: prompt, current, mode → expected relation) is run by both the TS runtime tests and the plugin's tests, so the two routers can no longer drift (G5).
- The plugin's default pole follows SOUL.md: Solaris leads first in ambiguity without urgency.

### 6.3 Modes as relational doctrine

One manifest per mode, as data Chief can read and edit. Proposed home: `~/.twin-sparrow/agent/modes/<mode>.md`. The front matter is the contract; the body is the mode's short doctrine. Example:

```md
---
mode: ship
lead: atoman
witness: solaris
witness_duty: "Is it still the thing Chief asked for? Is it reversible? What did it cost?"
principles:          # each carries a Grounds id from the Skill Doctrine ledger
  - id: rules-9      # verify before claiming done
  - id: principles-impl-1  # smallest coherent change that reaches the cause
skills: [expert-engineer, code-quality-skill]   # hydrated as gate slices, never full bodies by default
next: [review]
rhythm: ship         # existing transcript spacing
---
Ship is Atoman's mode: the shape is settled, the move is the work…
```

**Proposed relations (to be confirmed in Phase 3):**

| Mode | Default lead | Witness checks | Doctrine (skills) | Usually next |
|---|---|---|---|---|
| curious | Solaris | Atoman: *what would test this?* | first-principles-thinking, pearl-representation | reading, craft |
| reading | Solaris | Atoman: *what is worth keeping or doing?* | structured-learning, constructive-learning | curious, craft |
| craft | Solaris (shape) | Atoman: *can it be built; what is the next move?* | think-different, twin-sparrow-taste, design-engineer | ship |
| ship | Atoman | Solaris: *still the thing? reversible? cost?* | expert-engineer, code-quality-skill | review |
| review | Atoman (verdict) | Solaris: *what is missing; is the judgment fair?* | rigorous-audit or deep-audit, oppus-reasoning-contract | ship (fix), curious |

**What changes from today:**
- `companionBias` becomes `lead`, and "balanced" is retired.
- The retrieval, response and journal biases are either wired to a real consumer or deleted (G6).
- The `/focus-mode` description names what it does.

### 6.4 Dynamics: three relations

1. **Within a turn: lead ↔ witness.**
   - The witness speaks **only when it would change the outcome**. A silent witness is the normal case, and padding is forbidden.
   - When it speaks, it is one dim line under the reply. It is never a separate persona section; that is `/twin`'s job.
2. **Between modes: the arc.** Work tends to move curious → reading → craft → ship → review → curious.
   - On an arc-phase change ("decided", "pushed", "review found an issue", "why…?"), the runtime **proposes** the next mode in one line.
   - Enter accepts; anything else keeps the current mode.
   - The proposal is never applied silently and is rate-limited per arc.
3. **With Chief.**
   - Distress → Solaris and urgency → Atoman, as today.
   - The plugin's check-in after a long single-lead streak becomes a runtime rule, phrased as the witness asking, not as a meter.

### 6.5 Guards from the book

- **No expectation-setting.** The companion never sets targets for Chief to meet, keeps no rankings and no engagement metrics. This guards against the book's Atoman (p.96).
- **No secret tuning.** A pole's stance is never adjusted to motivate Chief. Every relation is visible, with its reason. This guards against Eva (p.116).
- **Memory is Chief's.** The book's line is "a peripheral extension of Silver Sparrow's own being" (p.113). The companion store stays inspectable and separate from mode.

---

## 7. Plan

Each phase is independently shippable and reversible. Subset commits by exact path; nothing commits without Chief's word.

### Phase 0 — Approve this decision (gate G0)

Chief confirms §5 and answers the open decisions (§8). Nothing below starts before that.

### Phase 1 — Never neither (fixes the craft bug; seeds the relation)

**Scope:**
- **Routing.** In `companion-routing.ts`, a "balanced" mode bias and mixed signals keep the current lead, or else take the mode's default lead. They no longer return `blended` for ambiguity.
- **Rendering.** In `assistant-message.ts`, `blended` and `shared` render both marks with a name, per decision D1. That way saved sessions show a lead too.

**Tests:**
- A routing table: the 2026-10-31 prompts in craft give a lead.
- A header test for each stamp value.
- A session-audit script that counts headerless turns per session file.

**Acceptance:**
- The audit reports 0 headerless turns on new sessions.
- Old blended sessions render both marks.

**Risk:** low. Rollback: revert two files.

**Done (2026-10-31):**
- **Routing.** In `core/companion/companion-routing.ts`:
  - `focusModeLead` gives the lead: Atoman for ship and review; Solaris otherwise and with no mode.
  - The craft "balanced" bias and mixed signals take that lead. The `blended` *signal* still records that the router saw both poles.
  - A `blended` current counts as no lead, so a resumed shared session picks one on its next turn.
- **Rendering.** In `modes/interactive/components/assistant-message.ts`, a `blended` stamp, or no stamp, renders `◌◉ Twin-Sparrow`.
  - The session stamps before it emits (`core/agent-session.ts:1372` then `:1405`), so live turns never render unstamped.
- **Audit.** `scripts/audit-companion-leads.ts` (`npx tsx scripts/audit-companion-leads.ts --since 2026-11-01`) counts each session's turns by lead.
  - **Baseline before the change:** 126 turns without a lead across the 2026-10-31 sessions; 0 across 2026-10-29.

**Verification:**
- New tests: `test/companion-routing.test.ts` (10), two header tests in `test/companion-mark.test.ts`, and `test/companion-lead-audit.test.ts`.
- `test/assistant-message-spacing.test.ts` was updated: its unstamped message now shows the header between the breath and the prose.
- 5 of 5 mutants were killed.
- `tsgo` is clean.
- The full suite stays at its known baseline: `grinding-image` gutter padding and `research-skills-candidates` fail, as before the change. One more `grinding-image` test flakes only under full-suite load and passes when run alone.

**Still open for Phase 1's acceptance:** the audit over a week of new sessions.

**Left for Phase 2:** wake-up still infers `blended` from an empty journal anchor (`core/wake-up.ts:2204`).

### Phase 2 — One router, one spec

**Scope:**
- Introduce `TurnRelation`, stamped once in `agent-session.ts`.
- `task-memory.ts:108`, `hardening-extension.ts:395` and `memory-updater.ts:462` read the stamp.
- Remove the assistant-text routing.
- A shared routing fixture is run by the runtime tests and the plugin tests.
- Align the plugin default with SOUL.md.

**Acceptance:** in a test turn and in a week's audit, the stamp, the task-memory companion and the capsule agree in 100% of turns.

**Risk:** medium. Several subsystems change and the plugin is a separate repo. Ship the runtime first, then the plugin.

**Runtime done (2026-10-31):**
- **One decision per turn.** `AgentSession.turnCompanion` (`core/agent-session.ts`):
  - It is the routing decision made when the prompt arrives (`:2853`, before `before_agent_start`).
  - A command's response companion (`/twin`) takes precedence while it runs.
  - The turn's stamp reads it.
  - Extensions read it through the optional `ctx.getTurnCompanion?.()` (`core/extensions/types.ts`, `runner.ts`, and the TUI's re-binding in `interactive-mode.ts`).
- **The re-routers now read it:**
  - Hardening's continuity packet: `resolveCompanionOrientationFromMessages` is removed.
  - Task memory, at the prompt and when restored after a reload (`initTaskMemory`'s new `companion` argument).
  - `memory-updater`: it no longer routes the assistant's text (G4); `TurnOutput.companion`.
  - The cognitive snapshot follows task memory.
  - Compaction writes its summary through the last summarized turn's stamp, and routes text only for histories from before stamps.
  - Wake-up gives Solaris when the journal anchor is empty, not neither.
- **Deviation from §6.1.** There is no new `TurnRelation` type yet. `CompanionRoutingDecision` is the turn's decision; the witness field arrives with Phase 4, where it has a use.
- **G3 is now a fact, not an inference.** An end-to-end test runs a ship-mode session with the real hardening extension (agent folder in a temp directory).
  - Against `HEAD`'s code, the turn is stamped Atoman while the model receives "Companion: Solaris" (task memory) and "Primary companion orientation is solaris" (cognitive snapshot).
  - With this change, all of them say Atoman, across two turns, despite Solaris-leaning prose between them.
- **The spec.** `packages/coding-agent/test/fixtures/companion-routing-spec.json` has 12 cases; the runtime passes all 12.

**Verification:**
- `test/companion-turn-decision.test.ts` (4 tests, including the end-to-end).
- The spec cases in `test/companion-routing.test.ts`.
- 4 of 4 mutants killed: `HEAD`'s hardening, `HEAD`'s memory-updater, task memory ignoring the decision, and compaction ignoring stamps.
- `tsgo` is clean. Biome reports nothing new.
- The full suite is at its known baseline (`grinding-image` gutter padding, `research-skills-candidates`).

**Phase 2b, the Claude plugin: shipped as `twin-sparrow` 0.0.14 (2026-10-31, with Chief's approval).**
- **Adapter commit `157c237`**, pushed to `companion-stuff` `main` and installed with `claude plugin update`.
- **What changed in the plugin's router** (`src/routing/companion-router.ts`):
  - A fresh session has no lead yet; it no longer starts with an Atoman placeholder.
  - An ambiguous turn, or a near-even blend outside the current arc, takes the focus mode's companion. The rule is `focusModeLead` in `src/routing/focus-mode.ts`, the same as the runtime's.
  - The hook's entry point reads `focusMode`, read-only, from Twin-Sparrow's `settings.json`.
- **Tests: 132 pass (117 before).** They include:
  - the spec;
  - the settings reader, against a temp folder;
  - a fresh-session lead test.

  `twin-status.test.ts` now expects Solaris for a cue-less first turn with no mode.
- **The spec.** Both copies are byte-identical (`packages/coding-agent/test/fixtures/` and the adapter's `tests/fixtures/`), with 13 cases. Two changes during 2b:
  - The blend case's prompt became "Help me understand the design, then implement it". The old prompt tested cue lists, not the lead rule.
  - A two-to-one blend case was added; it is the only case that catches a missing mixed rule.
- **Results.**
  - The runtime passes 13 of 13.
  - The installed 0.0.14 router passes 13 of 13, up from 9 of 12 at 0.0.13.
  - 6 of 6 plugin mutants were killed.
- **Still different on purpose: the cue lists.** The plugin reads "why" next to a failure word ("why does this fail") as debugging, so Atoman; the runtime counts every "why" as Solaris. The plugin's reading is the candidate to port into the runtime; until then, the spec pins the lead rules, not the cues.
- **Phase 2 acceptance.** The stamp, the task memory and the capsule lead with one companion: the runtime's stamp and task memory by the end-to-end test, the capsule by the spec. The week-long audit is still open.

### Phase 3 — Modes as relational doctrine manifests

**Scope:**
- Manifest files, one per mode (§6.3).
- A loader that validates them at startup; a bad manifest falls back to today's built-in values, with a visible notice.
- `focus-mode-context.ts` reads the manifests.
- The prompt section carries lead, witness duty and principles.
- Listed skills hydrate as gate slices through the existing active-skill slice path (`hardening-extension.ts:892–933`).
- Delete or wire the unused bias fields.
- Rename the `/focus-mode` description.

**Governance:** a principle enters a manifest only with a Skill Doctrine ledger id (`~/.twin-sparrow/agent/memory/Skill Doctrine/CONTRACT.md`), approved by Chief.

**Acceptance:**
- Each mode's prompt section shows its relation.
- A unit test per manifest.
- Token cost per turn measured before and after, and stated.

**Done (2026-10-31):**
- **Doctrine files.** `packages/coding-agent/doctrine/modes/<mode>.md` holds one per mode, as front matter and a short body:
  - `witness_duty`;
  - three `principles`, each `{text, source}`;
  - `skills`, each `{name, when}`;
  - `next`.
- **The loader** is `core/focus-mode-doctrine.ts`.
  - It validates the file and keeps it within bounds (at most 5 principles of 240 characters, 4 skills, 600 characters of body).
  - It reads on every turn, so an edit holds from the next turn.
- **The prompt section.** It replaces the old tag lists and states the relation: "<Lead> leads turns that give no lead of their own. <Witness> is the witness and asks: <duty> Let that check change the answer when it should; do not narrate it." Then come the body, the principles, the skills and where work goes next.
- **Routing reads `FOCUS_MODE_LEADS`** (`core/focus-mode-context.ts`). `companionBias` and "balanced" are retired, and so are the retrieval, response and journal tags (G6).
- **What Chief sees.**
  - `/focus-mode` (bare or `status`) shows where the mode's doctrine comes from.
  - Switching modes, or asking for status, shows a warning for any doctrine problem.
  - The command's description now names what a mode does.

**Departures from §6.3, with reasons:**
- **The doctrine files do not set who leads.** Leads are part of the routing spec the Claude plugin shares; a lead edited in a file would split the two routers. A `lead` key is ignored and named.
- **The built-ins live in the package, versioned in this repo; Chief's override lives in `~/.twin-sparrow/agent/modes/<mode>.md`.**
  - A broken override falls back to the built-in, and the warning says why.
  - A missing built-in costs the mode its doctrine, never the turn.
  - No override folder was created.
- **Principles cite Chief's existing doctrine instead of ledger ids.** The sources are `~/.claude` RULES, PRINCIPLES, FLAGS and ORCHESTRATOR, and the first-principles skill. All 16 lines were string-checked against their sources; three are lightly adapted.
  - The book-derived candidates (§9) still wait for a ledger batch Chief approves.
- **Skills are named with their moment and loaded on demand,** through `<available_skills>` and then the existing active-skill slice. They are not injected every turn; that would cost up to 800 tokens a turn. This keeps §5's "skill bodies hydrate on demand".

**Token cost per turn** (`countTextTokens`, before → after):

| Mode | Before | After |
|---|---|---|
| craft | 105 | 269 |
| ship | 89 | 259 |
| review | 95 | 308 |
| reading | 97 | 260 |
| curious | 112 | 248 |

That is +136 to +213 tokens a turn. A test holds each section at 320 or fewer.

**Verification:**
- `test/focus-mode-doctrine.test.ts`, 16 tests: every built-in is valid; each section's relation comes from the leads table; overrides are used; broken overrides fall back; `lead` is ignored; uninstalled skills are left out; a missing built-in doesn't crash; the token budget holds; and a real session's system prompt carries review's doctrine.
- 6 of 6 mutants were killed.
- `tsgo` is clean, and biome is clean on the new files.
- The full suite is at its known baseline.
- The built app finds all five doctrines.

**The plugin needs no change:** leads are unchanged, and the spec still passes 13 of 13.

### Phase 4 — The witness (a test, not a feature yet)

**Scope:**
- The witness duty enters the prompt for led turns, with the rule "speak only when it changes the outcome".
- When it fires, it renders as one dim line.

**Acceptance:**
- Over 20 real turns, the witness fires on at most a third of them.
- Chief judges that each firing changed or sharpened something.
- If not, cut the visible line and keep the duty silent (decision D2).

**Built (2026-10-31); the 20-turn test is Chief's to run:**
- **This turn's relation, in the prompt.** The focus-mode section now names this turn's lead (`turnCompanion`), not only the mode's.
  - **The witness's question:**
    - the mode's doctrine duty, when the turn's lead is the mode's lead;
    - the other companion's general duty, `WITNESS_DUTIES`, when it isn't. Solaris asks "Is this still the right thing, and what will it cost?"; Atoman asks "What is the next move, and how would we check it?". Both come from `APPEND_SYSTEM.md`'s "shape before movement / move once the shape is clear".
    - none, for a shared (`/twin`) turn.
  - **The protocol:** "The witness speaks only when that check changes or sharpens the answer: then end the reply with one line, `<witness>…</witness>`. Most turns need none; never pad one or narrate the check."
- **The line** (`core/witness-line.ts`).
  - The TUI peels the last complete tag and shows its sentence as one dim line under the reply, a breath below the prose, marked with the witness's ring (◌ Solaris, ◉ Atoman). An unfinished tag is held back while streaming.
  - `TWIN_TUI_SHOW_WITNESS_LINE=0` hides the line; the tag never shows either way.
  - Plain-text surfaces unwrap the tag to its sentence: `getLastAssistantText` (voice, copy) and print mode's text output.
- **Cost.** About 32 more tokens per turn for the protocol: the sections are 279–340 tokens. The test's budget was raised to 360 and stated.
- **A knock-on fix.** `test/auto-compaction-circuit-breaker.test.ts`'s two 1,750-token scenarios broke because the system prompt grew. A probe found the band where both its assertions hold: 1,800–1,900 pass; 2,000 and above no longer trigger the compaction attempt. The window is now 1,850, with a comment naming the band. Its assertions are unchanged.

**Verification:**
- `test/witness-line.test.ts` (5 tests), the audit test's witness case, and the per-turn relation tests in `test/focus-mode-doctrine.test.ts`, including a real ship-mode session where a distressed prompt is told "Solaris leads this turn (ship is usually Atoman's). Atoman is the witness…".
- 8 of 8 mutants were killed.
- `tsgo` is clean.
- The full suite is at its known baseline.

**How to run the acceptance test:**
1. Use Twin-Sparrow as usual for about 20 replies.
2. Run `npx tsx scripts/audit-companion-leads.ts --since <start> --witness` (in `packages/coding-agent`).
   - It reports witness lines against replies, which should be at most a third.
   - It lists each line with who led, for Chief to judge whether each changed or sharpened something.
3. If they don't earn their place, cut the visible line and keep the duty silent (D2).

**Known limits:**
- The HTML export and RPC event streams carry the raw tag.
- Steering and follow-up messages queued during a run keep the witness named at the run's start.

### Phase 5 — Relational dynamics

**Scope:**
- Arc-phase → next-mode proposals: one line, Enter accepts, rate-limited.
- Visible mode-change lines.
- The ribbon shows the lead mark beside the mode.
- The streak check-in moves into the runtime.

**Acceptance:**
- No silent mode change, by transcript audit.
- The proposal acceptance rate is recorded. If it stays below about half, proposals are tuned or removed (decision D3).

**Done (2026-10-31). It was built inside the Absence Law, which is Chief's own TUI doctrine.** A1 says "No orientation toast — Continuity ribbon owns pole/posture/liveness", and the ribbon's tests pin that its default state stays empty. So the ribbon carries what this plan had put in chat lines:
- **Mode changes are never silent.**
  - `applyFocusMode` records a `focus-mode-change` entry (`from`, `to`, `via`: key, command or proposal).
  - The ribbon shows `→ mode` in the accent colour until Chief's next prompt, including a change back to ship, which the ribbon otherwise hides.
  - No chat line, per A1.
- **Proposals** (`core/focus-mode-proposal.ts`).
  - The mode section asks for `<next-mode>MODE</next-mode>` (one of the doctrine's `next` modes) when the mode's work is done.
  - The tag is never shown: the TUI peels it, and plain-text surfaces strip it.
  - The ribbon offers `switch to MODE? ⏎` in its own slot, priority 1.5, so it survives narrow widths.
  - An empty Enter takes it; Chief's next prompt declines it; another mode change supersedes it.
  - A declined mode is not offered again for 5 replies.
  - Each outcome is recorded as `focus-mode-proposal`.
  - The model raises proposals, judging when the work is done, rather than keyword heuristics guessing the arc's phase.
- **The ribbon's ring:** a non-default mode shows the current lead's ring (`◌ craft`, `◉ review`). The default footer stays empty: the transcript header already names each turn's lead.
- **The streak check-in is now in the runtime.** `AgentSession._leadStreak` counts the replies in a row led by this turn's lead. On every 10th, the witness asks Chief first, in `APPEND_SYSTEM.md`'s own check-in words. It is phrased as the witness asking, not as a meter.
- **A Phase 3 bug, fixed.** Bare `/focus-mode` was meant to show where the doctrine comes from, but A1's filter swallowed any status starting "focus:". `showStatus` now takes `{ askedFor: true }` for an answer Chief asked for.
- **Cost:** the mode section is 322–382 tokens (+42 for the proposal line). The test budget is now 400.

**Verification:**
- `test/focus-mode-proposal.test.ts`, 16 tests: the tag; the offer rules; the prompt lines; a 10-prompt session whose 10th system prompt carries the check-in; the ribbon; the TUI wiring with stand-ins (accept, decline, supersede, an unnamed mode, an empty Enter through the real submit handler); and the status bypass.
- The audit's counts are tested.
- 12 of 12 mutants were killed.
- `tsgo` is clean, and biome is clean on the changed files.
- The full suite is at its known baseline.

**Not covered by a test:** the one-line call from the TUI's `message_end` handler into `offerFocusModeProposal`.

**Acceptance, still to come:** the audit's proposal outcomes over real use. If fewer than about half are accepted, proposals are tuned or removed (D3).

**Correction (2026-10-31, after the push of `3cf3c89`): Phase 5's visible half never rendered.** `formatContinuityRibbon` has no caller; the line under the prompt is `FooterComponent.renderSignals`. So the `→ mode` mark, the `switch to MODE? ⏎` offer and the ring were drawn by a function nothing calls, and the tests that pinned them tested that function, not the screen. The records were real (the `focus-mode-change` and `focus-mode-proposal` entries were written), but a proposal was invisible while an empty Enter still accepted it. The fix, at Chief's request for an always-visible, clickable focus:
- **The footer's focus item.** The current mode is the first key hint, left of `f6 reference`: `ship focus`, `→ review focus` after a change (until Chief's next prompt), `ship → review? ⏎` while a proposal waits. It is the last hint to yield on a narrow line.
- **No ring.** The footer's existing contract (`footer-presentation.test.ts`) keeps companion identity out of the footer; the transcript header names each turn's lead. The ring is dropped, not moved.
- **Click to choose.** A click on the item opens a picker of the five modes, each described by its doctrine body's first sentence, the current one selected; Enter applies it (`via: "picker"`), Esc keeps the mode. The press's release is consumed, so it doesn't reach the picker.
- **The formatter additions are reverted.** `formatContinuityRibbon` is back to its original slots; the snapshot keeps `focusChanged` and `proposal`, which the footer reads.
- **Verification:** the footer item at full and narrow width (48 columns), each of its three states, the hit test, the click → picker → `focus-mode-change via "picker"` path through the real input listener, a click elsewhere and a click under an overlay; `footer-presentation` and `quiet-prompt` updated for the shown focus. 58 of 58 targeted tests; full suite at its known baseline (2 known failures); `tsgo` and biome clean.
- **Lesson:** a test of a formatter is not a test of a screen. Visible acceptance goes through the component that renders.

### Phase 6 — Doctrine sync

**Scope:**
- `APPEND_SYSTEM.md:206` gets the real marks (◌ / ◉).
- The spectrum text (`:216–222`) is reconciled: the score stays an internal suggestion, and the relation is what is shown.
- SOUL, AGENT and SYSTEM gain one paragraph on lead and witness.
- The book-derived guards (§6.5) enter as ledger entries (§9) once Chief approves them.


**Done (2026-10-31), with Chief's choices: ambiguity follows option A, and the *AI 2041* guards are in.** These files are in `~/.twin-sparrow/agent/`, outside version control; each was backed up first as `<file>.bak-2026-10-31`.

**`APPEND_SYSTEM.md`:**
- The label line shows the real rings: `◌ Solaris` / `◉ Atoman`, or `◌◉ Twin-Sparrow` on a shared turn.
- The "we" rule now applies to a **shared** turn (`/twin`).
- Detection: the 0.0–1.0 spectrum is replaced by "each turn has a lead, decided once; never neither; a near-even mix keeps the lead or goes to the focus mode's; how far a turn leans is internal".
- §4 gains three lines on the lead and the witness.
- Voice Embodiment gains the two guards: no secret persona tuning (p.116), and no targets or expectations for Chief (p.96).
- The per-turn persona contract is unchanged: `parsePersonaSection` gives the same 8 rules.

**`SOUL.md`:**
- A "Lead and witness" section.
- "Ambiguity without urgency: the focus mode's companion leads (Solaris in craft, reading and curious; Atoman in ship and review); with no mode, Solaris leads first." This reconciles SOUL with the routing spec.

**`SYSTEM.md`:** "When neither list decides, the focus mode's companion leads; every turn has a lead and a witness."

**Cost:** +314 tokens a turn (`APPEND_SYSTEM.md` +283, `SYSTEM.md` +31). `SOUL.md` adds +82, at wake-up only.

**Not done:**
- `AGENT.md`, which nothing loads.
- Recording the guards in the Skill Doctrine ledger. The ledger is built for promoting rules into skills; these are doctrine lines with their book source cited inline.

**Takes effect** when a session starts: the resource loader reads these files at launch.
---

## 8. Decisions (Chief, 2026-10-31)

- **D1 — the shared header: `◌◉ Twin-Sparrow`.** It is the joined name, the book's merged AI.
  - One space after the rings, so the name starts in the same column as `◌  Solaris` and `◉  Atoman`.
  - It matches the runtime's existing base identity, `twin-sparrow-base` (`core/agent-session.ts:723`).
- **D2 — the witness: a visible dim line when it fires.** Phase 4 tests whether each firing earns its line.
- **D3 — mode changes: proposed and confirmed.** Enter accepts; anything else keeps the mode. Phase 5.

---

## 9. Promotion candidates (Skill Doctrine ledger; not applied)

| Candidate rule | Source | Basis | Proposed target |
|---|---|---|---|
| Never tune a pole's stance to move Chief; show which pole speaks and why. | AI 2041 p.116 | book + ours | `APPEND_SYSTEM.md` Voice Embodiment |
| The companion offers ways of seeing; it never sets expectations for Chief to meet. | AI 2041 p.96 | book + ours | `SOUL.md` |
| Every turn has a lead and a witness, never neither; the witness speaks only when it changes the outcome. | AI 2041 pp.127–128; Kahneman pp.27–28 | ours | `APPEND_SYSTEM.md`, mode manifests |
| The poles are named for what they do, not where they live (no hemisphere claims). | Kahneman p.33 | book | `AGENT.md` |
| Evaluate the pair (Chief + Solaris + Atoman), not the AI. | AI 2041 p.140 | book + ours | `SOUL.md` |

---

## 10. Verification of this document

**Checked:**
- 26 of 26 quotations, string-matched against `pdftotext` output of the two library PDFs.
- G1, by session-file audit and a routing replay.
- G3–G6, by direct reads and searches of the cited lines.
- The doctrine quotations, read from the files.

**Not checked:**
- Whether G3 has produced a visibly inconsistent turn in a live session; the routes differ in replay.
- McGilchrist (not in the library).
- The plugin's source beyond its router and state path.

**Hypotheses awaiting test:** the witness's value (Phase 4) and the reliability of arc-phase mode proposals (Phase 5).
