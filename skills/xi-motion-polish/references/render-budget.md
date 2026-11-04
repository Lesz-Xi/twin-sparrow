# Render budget: why it is slow, and proof that it isn't

Read this when motion stutters, a GPU surface costs too much, or a load is slow. Start-and-stop correctness for WebGL (dispose, context loss, async mounts, shader compile errors) is owned by `xi-three-system` T1. Lab numbers are marked [Lab]; they are evidence, not budgets.

## 1. Find the limiting factor first

A frame can be bound by:
- **Main thread:** long tasks, layout or style recalculation, GC, too many listeners.
- **GPU fill:** pixels × work per pixel × passes.
- **Multisampling.**
- **Frame count:** rendering when nothing changed.
- **Network or parse:** at load.

Name which one before touching code. A new engine, Rust or Wasm, or a worker fixes main-thread work; none of them fix fill. Changing technology is justified only by a measured bottleneck that the new technology addresses.

## 2. The four levers, in order

1. **Multisampling.** A full-screen shader that antialiases its own edges (`fwidth`, SDF smoothstep) gets `antialias: false`. MSAA is for real geometry: plates, meshes, lines drawn as triangles. [Lab: Viscose went from 3.8 to 1.9 ms per frame and from 9.6 to 0.9 ms per draw under load, with output within 3/255 of the MSAA render; `MOTION-LAB-RENDERING-DIRECTION.md`.]
2. **Pixels.** GPU cost grows with DPR². Cap at 2 or lower, as measured; shader-heavy surfaces on touch devices often want 1–1.5. Report the backing size, not just CSS size.
3. **Frames.** Render on demand.
   - `kick()` arms one rAF, and the frame re-arms only while it reports work left.
   - A spring under threshold snaps to target and stops.
   - Ambient motion is throttled (the Lab uses 24fps) and runs only while an `IntersectionObserver` reports the surface visible and the page isn't hidden.
4. **Work per pixel.** Fewer octaves, samples or passes; a half-resolution offscreen buffer upscaled; cheaper noise. Change this last, because it is what people see.

```js
// Render on demand: one frame authority, re-armed only while busy.
let raf = 0, visible = true;
const kick = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };
function frame(now) {
  raf = 0;
  const busy = step(now);          // advance springs or tweens; true while anything is still moving
  draw();
  if (busy) kick();
}
const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); });
io.observe(canvas);
// pointer, resize, theme and scroll handlers call kick(); dispose cancels raf and disconnects io
```

## 3. Measuring

- **Frame meter** (the Lab's `&frames`, `xi-lab-model.js`):
  - over the last 120 rAF intervals it shows median fps, p95 interval, and late frames (more than 1.5× the median);
  - it also shows the largest canvas's backing size and effective DPR;
  - it resets on `visibilitychange`, is `aria-hidden` and takes no input.

  Read it *during* the interaction. rAF cadence shows dropped frames; it doesn't show draw cost.
- **GPU time.** Use `EXT_disjoint_timer_query_webgl2` (desktop Chrome) and compare under *sustained* load. At light load the GPU clocks down (DVFS), so a light scene can look as expensive as a heavy one.
- **iOS.** There is no GPU timer, and Low Power Mode caps at 30fps, so read fps against that cap. The operator's phone is the final instrument; say when you haven't had it.
- **Headless.** SwiftShader is a CPU rasteriser that loses context on heavy shaders, so judge visuals with `--use-angle=metal` (macOS). three's `render()` counters are per instance; count draws by wrapping `gl.drawElements`/`gl.drawArrays`.
- **Main thread.** Use the Performance panel: long tasks, forced layouts (a read after a write in the same frame), and listener counts.

## 4. DOM motion cost

- Animate `transform` and `opacity`. Animating `filter`, `clip-path`, masks or a backdrop is allowed only when declared and bounded in extent.
- Set `will-change` just in time and clear it on complete.
- Never read layout inside a scroll or pointer handler that also writes; batch reads, then writes, in one rAF.
- `autoRound: false` on px properties that need sub-pixel travel.
- Containment (`contain: layout paint`) on heavy, self-contained units.

## 5. Load

- **Measure resource hints; don't assume them.** [Lab: preconnect and a React preload measured *slower* on Lighthouse mobile and were removed; commit 8e19836.]
- **Lazy groups.** Heavy demos are inert tags, fetched on first use. A generated stub manifest keeps the catalogue complete at boot, with content hashes for cache-busting, and each group stands alone. [Lab: first paint went from 18.2s to 4.3s on Slow 4G with 4× CPU, and the manifest from 560 KB to 140 KB.]
- **The deploy build strips dev-only tags** (live reload, local session tokens) and refuses to ship if one remains.

## 6. Reporting

```
surface · device / browser · exposure · load
before: median fps · p95 ms · late frames · backing px · DPR · GPU ms (sustained)
change: lever (1–4) and the one-line reason
after:  same columns, same load
pixel parity: identical / within n/255 / intentionally different
not verified: e.g. the operator's phone, Low Power Mode
```
