# Result-bundle pilot — source reading and representation test

Date: 2026-10-08. Author self-review; not independent mathematical verification or human usability measurement.

## Mathematical specimen and reading coverage

Pinned source: `Smooth-Nonquadratic-Affine-Maximal-Graph-in-Dimension-Ten-October-5-2026`, OpenAI Math commit `adc7f1241b42e322a6451854ab7e4b4c146bf78a`. Supplementary acquisition is recorded separately in `pilot-sources/manifest.json`; the original 57-file snapshot and its manifest remain unchanged.

The complete 482-line `build/source/main.tex`, citation README and six-entry bibliography were read. Selection was the shortest complete TeX manuscript in the already-pinned directory inventory, not a judgement of mathematical quality or importance. No referenced external papers, PDFs, formal dependency closure or proof tools were read/run. Bibliographic entries supplied by the source are not independently resolved here.

### Exact source claim and limits

The source's Theorem 1 asserts existence of a nonquadratic smooth function on R^10 with pointwise positive-definite Hessian satisfying the classical affine maximal equation with determinant exponent -11/12. The abstract/introduction explicitly do **not** assert a uniform positive lower Hessian bound or Berwald–Blaschke metric completeness. Those exclusions are task-relevant assumptions, not peripheral prose.

### Argument architecture, reported rather than validated

1. Reduction proposition: with positive smooth F,P and positive Hessian of F satisfying the two reduced equations, u(x,t)=sqrt(F(x)^2+t^2) satisfies the affine maximal equation.
2. Local lemma: a contraction/integral formulation in s=r^2/2 constructs smooth radial functions through the origin, with F(0)=P(0)=1 and explicit initial Hessians.
3. Autonomous-system lemma: logarithmic derivatives A,B and D=C/B obey a three-variable system for m=9, k=11, gamma=12/11.
4. Invariant-box lemma: a stationary upper corner and nonnegative cross derivatives establish an invariant box. Weak boundary inequalities are justified by a projected-distance/Gronwall argument.
5. Global proposition: logarithmic bounds keep the regular ODE state in a compact positive domain at any hypothetical finite endpoint, giving continuation.
6. Main theorem: combine reduction and continuation; nonquadratic behavior follows from u(0,t)=sqrt(1+t^2).

This map is a reading of the source's proof, not an endorsement of every step. A competent independent review would need to check the calculations, local construction, invariant-region argument, continuation and fidelity to prior results.

## Concrete representation comparison

| Operation | Legacy template-led outline | Claim/result-bundle view |
|---|---|---|
| Find the Hessian assumption | Reconstruct from source/prose | Main claim assumptions explicitly say pointwise, not uniform |
| Locate an unsupported stronger conclusion | Compare all prose with source | No completeness claim is permitted by the main claim record |
| Find supporting proof structure | Reread sections | Main claim links the six argument stages and exact source locators |
| Determine our actual checks | Infer from delivery wording | Reading/structural checks separate from proof/build/correspondence status |
| Revise a dependency | Manually search the draft | Content fingerprint includes source revisions and transitive claim dependencies |

The authored fixtures demonstrate that these addresses can be represented and checked. They do not measure human search time or prove that every agent will obey the new instructions.

### Attack fixture

Change 'pointwise positive-definite Hessian' into 'uniformly bounded below by a positive matrix', while retaining the old receipt. The fingerprint must change; the old receipt must be reported stale, and the manuscript cannot silently treat it as current verification. A separate semantic review must catch the unsupported stronger wording: a hash cannot decide the mathematics.

The source's constructed restriction gives an elementary attack: `u(0,t)=sqrt(1+t^2)` implies `partial_tt u(0,t)=(1+t^2)^(-3/2)`, which tends to zero. A fixed bound `D^2u >= c I` with `c>0` would force this diagonal component to be at least `c` for every t. Thus this construction cannot support the mutated uniform-positivity claim. This is a bounded author analytic check of the exclusion, not independent validation of the entire theorem or a result about every possible solution.

## Nonmathematical specimen

Use the approved plan itself as a **position/protocol proposal**, not an invented Chief research theory. Its claim is that this task should separate mathematical investigation from faithful manuscript construction over one small result contract. The position can be written with a lightweight claim/source brief and an explicit unmeasured user-benefit hypothesis. No formal verification branch is required; no fabricated efficiency measurements or experiments are permitted.

The comparison is stored as two small result fixtures and two uncompiled LaTeX specimens under `pilot/`. These are protocol tests, not research papers submitted for publication.

## Decision

Proceed with candidate skills because the mathematical dossier has a distinct operation: exposing proof obligations, counterexamples and statement correspondence before writing. Keep a lightweight nonmath path and share only the result contract. Cut a branded corpus-wrapper skill, full-library execution and universal proof machinery.

Tradeoff: more explicit records for technical claims. Still open: human traceability observation, independent source review and model-mediated adversarial evaluations. Candidate structural tests cannot close those gates.
