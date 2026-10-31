# Material response: choosing the operation

Conditional companion to XI Three T3/T3b/T6. This is a mechanics decision guide, not another direction layer or a catalog of liquid effects.

## The useful distinction

| Representation | What changes | What stays invariant | Appropriate when |
|---|---|---|---|
| Optical displacement field | Image sampling and, if declared, the image mask | Underlying source image and editorial information | A responsive image surface is the subject; hidden geometry is irrelevant |
| Constrained sheet | Vertices, normals, silhouette and texture projection | Declared attachments and material constraints | Hanging, bending or parting is the operation |
| Fluid volume | Particle/field state and reconstructed surface | Declared model, boundaries and state limits | Flow or fluid form must be understood from multiple views |

Shared softness does not make these substitutes. A CPU field with one modest shader may be the more precise choice for a media passage than a 3D fluid simulation. Conversely a distorted photograph cannot stand in for inspecting a real volume.

## Response score, written before implementation

Record six things in plain language: **rest; contact; travel; dwell; release; interruption.** State what causes an impulse (entry, distance, measured speed, pressure or explicit action), what persists, and how much is allowed. Stationary hovering may hold pressure or maintain declared wind in a sheet; it must not accidentally inject a new splash every frame. Name it when release is a crossfade, rather than implying physical settling.

Declare an image's boundary separately from its interior. A rigid crop can contain optical motion; a yielding contour needs an expanded rendering region, correct alpha and reserved surrounding space. Test interior, all edges and corners. Offsets must not sample unrelated cards or paint over controls by accident. The undeformed DOM image remains the fallback and can be the exact resting presentation.

For a shared field, identify the coordinate system (element-local, section-local or screen-local) and its sampling scale. Card movement from scroll is layout motion, not pointer velocity. On resize, visibility return, route change or reduced-motion change, either remap existing state deliberately or clear it; never turn stale positions into a first-frame shock. One scheduler is an ownership rule, not proof that a hidden simulation has stopped.

## Separate the clocks and costs

Pointer sampling seeds bounded input. Simulation advances by elapsed time or bounded fixed substeps. Rendering samples that state at the available cadence. Express decay as a time constant or rate, not an unexplained per-frame number. Limit a resumed time delta and drop excess catch-up where necessary. Check behavior under a dense pointer stream and a sparse one; neither may exceed the declared displacement bound.

Budget field resolution, particle buffers, neighbour capacity, reconstruction grid, texture precision and final render DPR individually. 'Only one canvas' says nothing about GPU memory or pass count. Use actual error/capability paths, not a technology label, to select enhancement. Record software-rasterized verification separately from a hardware performance claim.

## Taste carried into mechanics

**House hypothesis:** a small interval between action and recovery makes an image feel materially present. Stable functional targets and negative space let that interval remain perceptible without large amplitude. Reading type may participate when the chosen direction makes the entire composition an optical surface; it requires its own legibility and selection proof. This hypothesis is falsified when visitors cannot locate the cause, lose the composition, or see an unrelated overlay rather than the surface answering.

Do not transfer page palettes, cultural claims, particle counts, magic damping constants, autonomous wind or a specific solver as universal law. The parent direction selects the voice and the visible-motion budget. A shared implementation does not erase a second gesture's perceptual cost.

## Evidence map — 2026-09-27

Portable primary locators are below. Exact snapshots, hashes and observation limits live in the project evidence root `/Users/lesz/Developer/xi_pro_lab/twin-three-skill/water-material-round/`. If absent elsewhere, inspect the primary source again; do not pretend to have the frozen snapshot.

**Izanami:** [live site](https://izanami-official.com/) and [captured public bundle](https://izanami-official.com/assets/js/index.PhJuwueo.js). The formatted inspection copy `izanami/index.PhJuwueo.readable.js:16997–17200` shows pointer splats, velocity/output fields, divergence, pressure, gradient subtraction and advection. `:17219–17243` displaces the rendered scene, explaining why contours and even rendered title text can yield; `:15617–15738` separately controls image entrance/mask/parallax. User videos show the contour deformation and forest-to-dark section cadence (`izanami/observation.md`). Mechanism observed; physical fidelity not established. No original-code reuse grant established; implement independently.

**Hello John / Mac:** local `hello_john/cinematic/src/cloth-engine.ts`, `src/app.ts`, `styles.css`, with the detailed source/visual report under `water-material-round/cloth/`. The source adapts [Canvas UI Cloth](https://canvasui.dev/docs/components/cloth); check the project's existing third-party notices before any further reuse. A top-pinned height field, neighbourhood wave coupling, pointer imprint, wind, normal lighting and projection create a constrained sheet. Visual return also uses opacity/scale and delayed destruction, so a perfect-looking still after exit is not proof of solver equilibrium. The implementation's debug `energy` is a deformation statistic, not physical energy.

**TSL Splish Splash:** [source](https://github.com/prinzipiell/tsl/tree/main/splish-splash), [live study](https://dasprinzip.com/tinker/day46/), local clone commit `19576c9ad60bad9088d0e4d7cb2e2ef8d1516d9b`. SPH-like particle neighbourhoods combine with authored torus-knot confinement, drive and recovery; volume reconstruction and refraction make the subject materially convincing. It is not an unconstrained basin or proof of conservation. A uniform physically consistent IOR must not be inferred from one parameter: the inspected optical paths use different entry/exit values. Neighbour and reconstruction storage alone are substantial; see the separate source-bound splash report. No project-code reuse grant established; vendor notices do not license the author's implementation. Its served WebGPU example does not override XI's standalone-first contract.

## Minimum falsification cases

- Same-y input, different x: response centers differ rather than moving the whole row.
- Scroll under a motionless cursor: geometry follows layout without inventing a pointer stroke.
- Exit then re-enter elsewhere: no jump from a stale coordinate; the recovery policy is visible.
- Reduced motion switched on mid-stroke: essential content immediately returns and no wake continues.
- Renderer fails after being ready: original images, captions, link targets and focus still work.
- Hidden tab/offscreen return: no simulation backlog or spontaneous large splash.
- Stop touching: the authored rest state is recovered within the declared bound, and nonambient work stops.

These are behavioral probes. A screenshot, a shader-compilation success or a nominal frame-rate counter cannot replace them.

Exact local evidence packets under the project evidence root: `cloth/REPORT.md`, `cloth/live-evidence.json`, `splash/source-study.md`, and `splash/evidence-manifest.json`. Splash source snapshot: commit `19576c9ad60bad9088d0e4d7cb2e2ef8d1516d9b`; see its manifest for repository URL and per-file hashes.

## Additional Izanami mechanism — expanding lens handoff

The subsequently supplied `izanamic_page_transition.MP4` confirms a second optical mechanism beyond the pointer wake. The captured bundle `izanami/index.PhJuwueo.readable.js:16152–16339` samples three images, applies a radial lens warp, and reveals them through softened expanding circular masks; `:16491–16615` triggers timed 1.3s recovery at section-scroll thresholds and handles reverse compositing. The incoming image finishes undistorted. This is a specific image-handoff response, not evidence that every section transition is driven by fluid simulation.

Keep cursor-field state, section progress and timed transition recovery conceptually separate. The inspected handoff shader remaps existing image colors rather than generating glitter or physical caustics. Apparent sparkle from compressed image highlights is an inference. If this branch is chosen, declare interruption/reversal, sampling bounds and reduced-motion parity under the existing direction and lifecycle contracts; it is not a default extra effect. Updated observations, recording timing and the correction to the earlier broad transition claim: `followup-transition/OBSERVATION.md` under the evidence root.


## Composed-page optical response — chosen Ma application

The operator subsequently chose the broader Izanami behavior explicitly: the cursor path should refract reading text as well as photographs throughout Ma. That choice supersedes Ma’s earlier section-only application; it does not make page-wide distortion a default for other builds.

The transferable unit is **pointer history → bounded local field → shared optical response → exact still**. PixelTrail is a useful event-history analogy, but squares or decorative rings painted over unchanged content do not meet this brief. A full fluid volume is unnecessary when no fluid geometry is being inspected.

Ma’s independently authored branch uses a modest screen-space vector field and native SVG displacement on visible chapter content. Original DOM text remains accessible/selectable; links, controls, form editing and the inspector are protected. Only the visible filter region is allocated, and all temporary filters are removed at rest or interruption. This is a bounded advected optical field with authored decay, not the pressure-projected Izanami solver. Scope resource claims separately: measured JS update time excludes browser compositing and GPU presentation. Canvas readback should use a CPU-backed context when repeated serialization is unavoidable; choose against measured cost rather than copying that tactic universally.

The three authored approach studies share an independent expanding-lens handoff. Section progress selects a target; a timed optical reveal resolves to that target’s exact DOM image. Reversal snapshots the current composed result, with an identity transform at the new transition’s zero. Preserve the native figure sequence when enhanced compositing is unavailable. Do not call a timed reveal a physical splash or add invented sparkle as evidence of water.

Application proof is under `page-water/` in the project evidence root: `BRIEF.md`, `proof.json`, `edge-proof.json`, `pixel-proof.json` and `DELIVERY.md`. Those artifacts bind their specific standalone hash. The browser suite establishes local pixel deformation, content parity, input/fallback behavior and bounded state. It does not establish hardware frame rate, physical accuracy, or every browser’s SVG compositor behavior.


### Refinement: rounded recovery without harder distortion

A later Ma polish request made the perceptual target more specific: silky, circular recovery and the feeling of a wet shared surface. The initial directional pull did not establish that quality. The chosen refinement combines a gentler transported wake with signed annular refraction seeded at spatial intervals along the pointer path. The rings bend existing grain, edges and lettering; they are not painted outlines, lighting, or caustics. A smooth displacement limit reduces pinching. This remains an authored optical approximation rather than Izanami’s pressure-projected implementation.

Transfer the reasoning, not the tuning constants: separate the direction of travel from the shape of recovery; seed by distance to avoid device-dependent beading; ease the onset and tail; verify radial components and outward recovery after input stops; test the unchanged DOM rest. Ma-specific settings, before-state and browser evidence live under `silk-water/` in the same project evidence root. The effect’s perceptual improvement is an art-direction judgment, with bounded-state and image-pixel tests supporting its mechanics.
