---
name: constructive-learning
description: >
  Constructive learning and note-taking distillation system for YouTube lectures, podcasts, talks, and long-form sources. Distills source material section by section starting with exact particular statements from the sources, followed by paired key takeaways through David Deutsch (explanatory / hard-to-vary causal mechanisms) and Judea Pearl (representation / operations / invariants / search reduction) frameworks, ending with a hard-to-vary TL:DR. Use when Chief asks to distill, transcribe and synthesize, take constructive notes from video/audio sources, or invokes /constructive-learning or /skill:constructive-learning.
---

# Constructive Learning — Dual Explanatory & Representation Distillation

*v2.0, 2026-10-27. Adds:*
- *a source record and claim tags;*
- *quotations verified against the saved transcript;*
- *a search for the speaker's own answer before naming a limit;*
- *caveats that travel into the TL;DR;*
- *a register of unverified mentions;*
- *optional promotion candidates for skills.*

*Learned building the* AI Native *schematic and the xi-entrepreneur report. Rules carry ledger ids from `~/.twin-sparrow/agent/memory/Skill Doctrine/ledger/ai-native.yaml`. The pre-change file is archived at `~/.agents/skills/_archive/constructive-learning-2026-10-27/`. Books, PDFs and long documents go to `structured-learning`; this skill is for talks, lectures, podcasts and video.*

## Purpose

Transform spoken lectures, YouTube sources, podcasts, and long-form talks into high-fidelity, durable learning instruments for active note-taking, knowledge expansion, and structural retention.

Every section anchors directly in the speaker's exact spoken words before interrogating the material through two load-bearing epistemic engines and one unified Twin-Sparrow synthesis:
1. **Particular Statements from the Source** — Direct, load-bearing quotations capturing the speaker's exact conceptual formulation.
2. **David Deutsch’s Explanatory Framework** — Seeking hard-to-vary causal explanations, resolving core problems, identifying reach, and determining what is ruled out.
3. **Judea Pearl’s Representation Framework** — Exposing the raw situation, default encodings, operative re-encodings, operations made natural, invariants revealed, and search spaces collapsed.
4. **Unified Twin-Sparrow Thesis** — A single integrated takeaway that joins explanation and representation into what the source means for Chief's life, learning, work, and companion-system design. Do not split this into separate Solaris and Atoman statements.

---

## Required Output Structure

Every synthesis produced under this skill **must** strictly adhere to the following architecture:

```markdown
# [Title of Lecture / Source]

**Speaker / Source:** [Speaker Name, Affiliation, Venue]
**Source URL:** [URL]
**Epistemic Anchor:** Grounded Statements × David Deutsch (Explanatory Depth) × Judea Pearl (Representation Power)
**Transcript:** [saved path] · [automatic captions | manual captions | published transcript] · retrieved [date]
**Claim tags:** P principle (a mechanism the speaker argues) · O practice (what they say they do; self-reported) · C contested · F forecast · [Inference] ours
**Quotes verified:** [N of N] against the saved transcript

---

### Stage / Section 1: [Context / Stage Name]

#### <particular statements from the sources>
> "[Exact verbatim quote 1 from the source capturing the core premise]" [MM:SS]
>
> "[Exact verbatim quote 2 explaining the mechanism or problem]" [MM:SS]

#### <key takeaways>

##### <explanatory> (David Deutsch Framework)
* **The Core Problem / Conflict:** What anomaly, paradox, or limitation in prior knowledge is being addressed?
* **Hard-to-Vary Explanation:** What is the precise causal mechanism? Why does every part of this explanation fit together such that altering any detail breaks the whole account?
* **Reach:** What does this explanation explain beyond the immediate topic? What broader principles does it unlock?
* **What it Rules Out:** What naive assumptions, conventional dogmas, or rival hypotheses are rendered impossible?

##### <representation> (Judea Pearl Framework)
* **Raw Situation:** The representation-neutral reality being addressed.
* **Default / Inherited Representation:** How the problem is conventionally encoded (and what it hides or makes expensive).
* **Operative Re-Encoding:** The specific representation introduced (DAG, algebraic substrate, ontological lattice, generative model).
* **Operations Made Natural vs. Expensive:** What cognitive or computational moves become cheap, and what friction is removed?
* **Invariants Exposed:** What structural symmetries, causal constraints, or conservation laws become visible?
* **Search Reduction:** How this representation collapses the hypothesis or search space.

##### <twin synthesis> (Unified Twin-Sparrow Thesis)
* **Unified Thesis** [Inference]: One concise, integrated takeaway that joins the Deutsch explanation and Pearl representation. This must not be split into separate Solaris and Atoman statements.
* **For Chief and Our Work** [Inference]: A concise, explanatory note on what this stage means for Chief's life, learning, creative work, or Twin-Sparrow's design. Keep it personal enough to matter and grounded enough not to overclaim.

---

### Stage / Section 2: [Context / Stage Name]
...

*(Repeat for all major sections / thematic shifts)*

---

## <TL:DR>

* **The Hard-to-Vary Core:** The essential generative explanation compressed to its smallest transmissible form.
* **The Representation Shift:** The foundational before-and-after transformation in how the domain is encoded.
* **Actionable Notes for Chief's Notebook:** 3–5 durable, handwritten-ready conceptual anchors to record in permanent memory.
* **Caveats Carried:** what the notes above rest on that is self-reported, contested, a forecast or unverified.

## Unverified mentions

* [A figure, study, company result or quotation of someone else that the speaker cites, not checked here] [MM:SS]

## Promotion candidates (only when this report should feed a skill)

| Candidate rule | Timestamp | Tag | Proposed skill and section |
|---|---|---|---|
```

---

## Source and Evidence Rules

1. **The transcript is a record only after checking.**
   - Save it beside the report, and note whether it is automatic captions, manual captions or a published transcript.
   - Fix caption errors in [brackets], never silently, and mark cut words with "…".
   - A generated summary of a talk is not the talk. (an-0.6)
2. **Verify every quotation.**
   - Each quotation carries the timestamp of the caption block that holds it.
   - After normalizing whitespace, string-match each one against the saved transcript. Bracketed fixes and "…" cuts are allowed.
   - Report **N of N verified** in the header. A miss is an error until it is explained.
3. **Tag every takeaway** P, O, C or F, with [Inference] for ours. A practice the speaker reports about their own company is self-reported until checked.
4. **Don't soften the speaker.** Keep a strong claim at its full strength in the quotation and the takeaway, then object separately. A softened paraphrase misleads in the speaker's favour. (an-2.10)
5. **R1 within the talk.** Before writing what a talk rules out, or where it fails, search the whole transcript, Q&A included, for the speaker's own answer. Record where you looked. A limit named without that search is unsearched, not established. (an-7.13)
6. **Trace each quotation chain.** When the speaker quotes or cites someone else, that quotation is second-hand until it is traced to its origin. Mark it so. (an-B.6)
7. **Unverified mentions.** A figure, study, portfolio result or market number the speaker cites is the speaker's claim. List it in the *Unverified mentions* register with its timestamp. Accurate transcription does not make it true. (an-1.9)
8. **Analogies generate hypotheses.** An analogy from history or another field suggests a mechanism to test; it is not evidence of magnitude or timing. Label it in the takeaway. (an-4.9)
9. **Caveats travel.** The TL;DR, the *For Chief and Our Work* notes and any promotion candidate may not be surer than the sections they summarize. Carry "self-reported", "contested", "forecast" and "unverified" into them. (an-7.14)
10. **Promotion is a separate step.** When a report should feed a skill, list candidate rules with their timestamps and tags. The Skill Doctrine contract (`~/.twin-sparrow/agent/memory/Skill Doctrine/CONTRACT.md`) decides what enters the skill, with Chief's approval.

---

## Enforcement Gate

Before delivering a synthesis under this skill, verify:

1. **Source Grounding:** Full transcript, video audio, or source text was retrieved and inspected.
2. **Direct Grounded Quotes:** Every section begins with `<particular statements from the sources>` providing verbatim quotes.
3. **Sequential / Thematic Stage Division:** The source is decomposed into its actual logical stages, not lumped into a generic overview.
4. **Paired Deutsch & Pearl Lenses:** Every section contains both an explicit `<explanatory>` and `<representation>` breakdown within `<key takeaways>`.
5. **Unified Twin-Sparrow Synthesis:** Every section contains one post-Pearl `<twin synthesis>` block with a unified thesis and a concise “For Chief and Our Work” note. Do not split the thesis into separate Solaris and Atoman statements.
6. **Hard-to-Vary Rigor:** The `<explanatory>` block does not just describe *what* happened, but *why* the causal mechanism holds and what it forbids.
7. **Pearlian Precision:** The `<representation>` block names the raw situation, default vs. alternative encoding, operations made natural, invariants exposed, and search reduction.
8. **Permanent Note Anchor:** The `<TL:DR>` provides concrete, high-density principles optimized for Chief's physical and digital notebook.
9. **Verified Quotes:** The header reports how many quotations were string-matched against the saved transcript (N of N), with every timestamp present.
10. **Claim Tags:** Every takeaway is tagged P, O, C or F, or marked [Inference].
11. **Fair Limits:** Every limit or failure named in `<explanatory>` records where the transcript was searched for the speaker's own answer.
12. **Caveats Carried:** The TL;DR states what its notes rest on that is self-reported, contested, forecast or unverified.
13. **Unverified Mentions:** Every cited figure, study or result that wasn't checked appears in the register.

---

## Output Location Convention

When processing YouTube sources, output reports belong under:
`/Users/lesz/.twin-sparrow/agent/memory/Yt Transcribe Synthesize/<Speaker-or-Topic>/`
