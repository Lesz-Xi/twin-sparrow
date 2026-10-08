# Authored traceability exercise — not a usability result

Author self-review, 2026-10-08. Fixtures: [math](../pilot/math/bundle.json), [position](../pilot/position/bundle.json). Manuscript specimens: [math TeX](../pilot/math/specimen.tex), [position TeX](../pilot/position/specimen.tex). Neither TeX specimen was compiled.

## Mathematical path

Select the strongest claim in the mathematical specimen: `M-main`.

- Exact statement/assumptions: `claims[id=M-main]`; pointwise Hessian positivity, no uniform lower bound or completeness claim.
- Original source: `sources[id=S-M-main]`; pinned file and SHA-256, lines 27–66, `thm:main` and explicit exclusions.
- Argument: `M-main → M-final → M-reduction + M-global`; `M-global → M-local + M-box`; `M-box → M-autonomous → M-local`.
- Actual check: `R-reading`, source identity/main locator only, scoped author-self-check log and hash. It is not an argument review.
- Remaining obligation: independent mathematical review, including reduction, local construction, invariant-region and continuation calculations. Formal availability/reproduction, correspondence and novelty are unresolved.

A reviewer can inspect these addresses without reconstructing the conversation. That demonstrates representability, not measured search-time improvement.

## Correction pressure

[Uniform-reported negative fixture](../pilot/math/negative-uniform-reported.json): unsupported stronger wording plus an old receipt. Structural validator exit 0 **with a stale warning**. The semantic interpretation is deliberately wrong. This is an explicit counterexample to treating a structural pass as source fidelity. The constructed restriction `u(0,t)=sqrt(1+t^2)` has `partial_tt u(0,t)=(1+t^2)^(-3/2) → 0`, contradicting a fixed positive Hessian lower bound for this construction. This bounded author analytic check does not validate the global source theorem or exclude other possible constructions.

[Uniform-proved negative fixture](../pilot/math/negative-uniform-proved.json): same mutation upgraded to proved. Exit 2, missing current passing argument review, with the old reading receipt stale. Record-level promotion is rejected, but mathematics still requires review.

## Nonmathematical path

Select `P-separation`: the approved plan's protocol position, not an empirical result. Source is the plan's local address and SHA-256. `P-benefit` is a hypothesis dependent on that position. Checks are absent and the user-benefit measurement is explicitly open. The specimen contains no formal machinery, invented Chief theory or efficiency measurement.

## Observation still needed

A human/model-mediated reviewer must perform the actual recovery task and record mistakes, interpretation and burden. No independent reviewer, controlled comparison or general agent behavior result is claimed by this authored exercise.
