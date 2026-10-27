---
name: constructive-learning
description: >
  Constructive learning and note-taking distillation system for YouTube lectures, podcasts, talks, and long-form sources. Distills source material section by section starting with exact <particular statements from the sources>, followed by paired <key takeaways> through David Deutsch (explanatory / hard-to-vary causal mechanisms) and Judea Pearl (representation / operations / invariants / search reduction) frameworks, ending with a hard-to-vary TL:DR. Use when Chief asks to distill, transcribe and synthesize, take constructive notes from video/audio sources, or invokes /constructive-learning or /skill:constructive-learning.
---

# Constructive Learning — Dual Explanatory & Representation Distillation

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

---

### Stage / Section 1: [Context / Stage Name]

#### <particular statements from the sources>
> "[Exact verbatim or timestamped quote 1 from the source capturing the core premise]"
>
> "[Exact verbatim quote 2 explaining the mechanism or problem]"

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
* **Unified Thesis:** One concise, integrated takeaway that joins the Deutsch explanation and Pearl representation. This must not be split into separate Solaris and Atoman statements.
* **For Chief and Our Work:** A concise, explanatory note on what this stage means for Chief's life, learning, creative work, or Twin-Sparrow's design. Keep it personal enough to matter and grounded enough not to overclaim.

---

### Stage / Section 2: [Context / Stage Name]
...

*(Repeat for all major sections / thematic shifts)*

---

## <TL:DR>

* **The Hard-to-Vary Core:** The essential generative explanation compressed to its smallest transmissible form.
* **The Representation Shift:** The foundational before-and-after transformation in how the domain is encoded.
* **Actionable Notes for Chief's Notebook:** 3–5 durable, handwritten-ready conceptual anchors to record in permanent memory.
```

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

---

## Output Location Convention

When processing YouTube sources, output reports belong under:
`/Users/lesz/.twin-sparrow/agent/memory/Yt Transcribe Synthesize/<Speaker-or-Topic>/`
