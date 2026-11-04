# Verification — Plan lifecycle audit and horizontal motion study

2026-11-01. Solo author verification. No independent reviewer or production deployment.

## Lifecycle evidence

Existing targeted source suite: **8 files, 84 tests passed**. See `baseline-tests.log`.

```sh
./node_modules/.bin/vitest run --config packages/coding-agent/vitest.source.config.ts \
 packages/coding-agent/test/plan-aperture-folio.test.ts \
 packages/coding-agent/test/plan-aperture-wrap.test.ts \
 packages/coding-agent/test/plan-intent.test.ts \
 packages/coding-agent/test/reviewable-artifact-contract.test.ts \
 packages/coding-agent/test/reviewable-artifact-ledger.test.ts \
 packages/coding-agent/test/reviewable-artifact-persistence.test.ts \
 packages/coding-agent/test/reviewable-artifact-gate.test.ts \
 packages/coding-agent/test/reviewable-artifact-agent-session.test.ts
```

New characterization: **10 tests passed**. See `lifecycle-tests.log`. These assert current behavior and are NOT desired acceptance tests or a repaired-state gate.

```sh
./node_modules/.bin/vitest run --config packages/coding-agent/vitest.source.config.ts --root . \
 docs/architecture/plan-mode-audit-2026-11-01-evidence/lifecycle.test.ts
```

Real InteractiveMode and AgentSession methods and the real PlanApertureComponent are used with mocked terminal/session dependencies. No real model request. Source-resolution config avoids treating adjacent emitted JS/TUI dist as the TypeScript under audit. The baseline and later probe are separate runs; the final source manifest is a snapshot, not proof those bytes stayed unchanged during the whole audit. Core source was edited outside this task during the audit.

Fixture corrections: initial probe construction attempted to assign a getter-only session; changed to the real runtimeHost lookup. An edit-buffer expectation needed the visible caret (`X▌# Plan`). Neither initial fixture failure was counted as a product defect.

## Browser study evidence

`verify-motion.mjs` connects to the local managed Chrome CDP endpoint, selecting only the exact offline study URL. It can be rerun with the current port:

```sh
node docs/architecture/plan-mode-audit-2026-11-01-evidence/verify-motion.mjs 54445
```

See `motion-verification.json` for the current horizontal version:
- Planning advances while visible, retaining speed 1.2.
- Order: Indexing, Tilling, Indexing, Weaving; 15-second cycle.
- First scan varies across rows, not columns; second scan varies across columns, not rows.
- 290 stable point identities; finite coordinates/radius and opacity in [0,1] across two sampled cycles.
- Normalized delta across phase/handoff boundary windows <0.001; exact endpoint loop delta 0.
- Completion and interruption stop scheduling without relying on manual pause.
- At 390px: no horizontal overflow; horizontal field below body, 350×122 CSS px.
- Reduced motion: no scheduled animation, still first Indexing.
- No captured runtime exceptions.

`study-desktop-planning.png`, `study-desktop-ready.png`, `study-mobile-planning.png`, `study-mobile-reduced.png` are current captures. `horizontal-contact-sheet.png` shows the four phases top-to-bottom. Older `blend-*` captures are superseded orb evidence, not current-design evidence.

The browser prototype's hidden-page and offscreen guards were inspected in source. During an earlier rerun, background-page suspension prevented the advancement check; the verifier now explicitly foregrounds the study and asserts visibility. That failure was not treated as broken animation. One horizontal-pass check found Tilling opacity above 1; its coefficient was bounded and the complete motion check rerun. No dependency was installed to perform these checks.

The mechanical design detector ran in **degraded regex mode**, because htmlparser2/css-select/css-tree/domutils were unavailable. It returned no findings, but did NOT evaluate computed contrast, selectors, or custom properties. Screenshots and runtime checks are distinct from that limited scan.

## Completion handoff — approved follow-up

The current preview now freezes the last painted field and runs a finite 250 ms settle/recede on successful simulated completion. The label and depicted review actions change synchronously before that animation begins. The four-part loop and both scan axes remain unchanged.

The expanded verifier passed in a separate headless Chrome process with a temporary profile; the owned browser was terminated afterward. A shared interactive-preview run did not observe an active handoff, so it was not counted as passing. The isolated run checks:
- immediate `Ready for review` and action-row text while the exit is active;
- 250 ms animation duration, frozen canvas paint count, then no retained exit or loop frame;
- replay during exit cancels the stale animation and keeps the new field visible;
- interruption cancels the success exit and does not advertise approval;
- reduced-motion completion hides the field immediately without a handoff;
- existing geometry/axis/seam and narrow-layout checks still pass.

`study-desktop-handoff-125ms.png` is a deterministic midpoint capture (animation paused at 125 ms for the screenshot, then resumed); `study-desktop-ready.png` is the naturally settled result. This is not a native runtime proof or a real approval control.

## Boundaries

No production lifecycle fix, terminal animation port, full repository test suite, full typecheck, build/install, runtime publication, restart, commit or push. Native terminal image ownership, input latency, redraw cost and visual fidelity remain unqualified. The offline preview has synthetic controls; it is not connected to a real Plan run. Numerical continuity is not a guarantee of perceptual perfection.
