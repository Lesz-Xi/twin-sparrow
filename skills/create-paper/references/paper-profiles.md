# Argument profiles — optional, not a compulsory outline

Pick one primary profile. Borrow sections only when they clarify the actual argument. These are original structure guides, not author imitations. Not every paper needs every section.

## Edition and exhibits by profile

*Added 2026-10-28 for v3.0.* The edition is the HTML page and its printed PDF ([html-edition.md](html-edition.md)), unless the profile or the venue needs LaTeX. Exhibits follow [exhibit-doctrine.md](exhibit-doctrine.md); a profile suggests which ones, and never requires an exhibit that the evidence cannot support.

| Profile | Default edition | Exhibits it usually needs |
|---|---|---|
| Mathematical | LaTeX (`templates/article.tex`) | Few: exact TikZ figures; perhaps a schematic of the proof's structure |
| Empirical | HTML edition | One data exhibit per result. A table exhibit describing the data. Each exhibit has its own status. |
| Causal | HTML edition | The causal graph as a schematic, labelled a hypothesis. Estimates as `dot` or `dumbbell`. The grammar has no intervals yet, so uncertainty goes in the notes or a table. |
| Architecture | HTML edition | Schematics of the mechanism. Table exhibits for requirements and failure modes, `proposed`. Data exhibits only for what was measured. |
| Theory or framework | HTML edition | Schematics. Hypotheses and predictions as `proposed` table exhibits. `illustrative` only for made-up values. |
| Review or synthesis | HTML edition | Estimates by source and method (`dot`), and coverage tables. Mostly `claimed`. |
| Position or agenda | HTML edition | Few. Perhaps a `proposed` table exhibit of the agenda. Key findings only for results of the paper's own analysis. |

**The strip under the cover:** key findings suit empirical, causal and review papers. For theory or framework, architecture, and position papers, whose contribution is a method or a claim about one, write the `argument` instead ([exhibit-doctrine.md](exhibit-doctrine.md) §6).

**LaTeX instead** when the paper is mainly mathematics, or when a journal or the user requires it. The pipeline has no LaTeX export, so its exhibits are redrawn.

**Genre:**
- a **working paper** is the default for empirical and policy work;
- a **policy brief** opens with key points and carries a few small exhibits;
- a **technical report** keeps the working paper's frame.

See [genre-atlas.md](genre-atlas.md) §1–2.

## Mathematical result

Precise question → definitions/domain/quantifiers → main statement and exclusions → proof architecture → necessary lemmas/proof → examples/consequences → limits/open obligations. Separate an attributed source theorem, our candidate proof and an independently checked result. Preserve regularity/dimension/completeness assumptions. Never add 'uniform', 'all' or 'complete' merely to improve a headline. Use theorem environments only with honest proposed/conditional/incomplete status. A proof sketch is not automatically a complete proof.

## Empirical research

Question → related evidence → method → data/splits/setup → actual results → uncertainty/ablations/comparisons → limits/reproducibility. State whether data were supplied, observed or planned. No invented sample sizes, metrics, figures, benchmarks or significance. Missing data can yield a labeled protocol/plan draft, not a result section dressed as completed research.

## Causal research

Variables/units → estimand → graph/SCM → intervention and identification assumptions → available observations → sensitivity/validation plan → limits. A causal diagram is a hypothesis representation, not proof of identification. Avoid causal verbs if support is only associational. Distinguish observed distribution, intervention distribution and counterfactual quantities.

## Architecture

Need/requirements → mechanism/modules → interfaces/invariants → operating/failure model → evaluation plan or measured evidence → alternatives/tradeoffs. Explicitly separate proposed topology from implemented or tested behavior. A diagram, prototype or code-presence check is not production acceptance.

## Theory/framework

Question/observations → competing representations → proposed mechanism → constraints and implications → falsifiable empirical predictions where appropriate → underdetermination/limits. The user's current thesis determines the paper. Mathematical subclaims route to exact proof obligations, not forced measurement language. If theory generation is requested, honor theory-creation's mode gates before drafting candidates.

## Review/synthesis

Scope/search/reading coverage → evidence landscape → agreements/disagreements → source-backed synthesis → limitations/open questions. Do not manufacture consensus from a single source or preprint. Preserve author-reported versus independently reproduced results and corrected/withdrawn versions. Citations are support, not decoration.

## Position/research agenda

Position → reasons and bounded evidence → alternatives → necessary cuts/tradeoffs → proposed research/evaluation agenda → limitations. The paper may argue for an idea without pretending experiments or a proof have already occurred. A short position note needs a lightweight claim/source brief, not a full mathematical ledger.

## Hybrid compatibility

Legacy Ilya/Pearl/LeCun/hybrid requests select whichever of the above fits the user's supplied thesis. Read explicitly requested anchors; otherwise choose relevant sources only. Keep architectural proposals, empirical findings, causal assumptions and mathematical propositions separately labeled even when they share one document.
