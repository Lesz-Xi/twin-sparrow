import {
	type ActivityDot,
	type ActivityRect,
	type ActivityRGB,
	renderActivityPng,
} from "@twin-sparrow/tui";

/** Approved preparation study: original material gestures, one small reference
 * sparrow and a Cycling status mark. Own geometry; no upstream engine copied.
 * These motifs are illustration, never measured agent progress.
 */
export const PLANNING_SPEED = 0.9;
export const PLANNING_CYCLE_SECONDS: number = 24 / PLANNING_SPEED;
export const PLANNING_HANDOFF_MS = 250;
export const PLANNING_TICK_MS = 50;
export const PLANNING_CYCLING_SIZE = 24;
const COLS = 24,
	ROWS = 6,
	TRANSITION = 0.9,
	CYCLE = 24;
export type PlanningKind = "index" | "till" | "index-horizontal" | "weave";
const PHASES: readonly Readonly<{ kind: PlanningKind; hold: number }>[] = [
	{ kind: "index", hold: 2.7 },
	{ kind: "till", hold: 7.5 },
	{ kind: "index-horizontal", hold: 2.7 },
	{ kind: "weave", hold: 7.5 },
];
/** Pinned to Chief's approved reference, not the separately evolved startup art. */
export const PLANNING_SPARROW_GRID: readonly string[] = [
	"......BBBB....",
	".....BBBBBB...",
	"....BBB.BBBBSS",
	"...BBBBBBBBB..",
	"..BBWWWWBBBB..",
	".BBBWWWWWBBB..",
	"BBBBWWWWBBB...",
	"BB..BBBBBB....",
	"B.....B..B....",
	".....BB.BB....",
];
const SPRITE_PITCH = 2;
const WING: ActivityRGB = [139, 138, 131];
const BEAK: ActivityRGB = [132, 144, 116];
const STILL_SECONDS = (3.6 + 7.5 * ((2 + 0.395) / ROWS)) / PLANNING_SPEED;
const CYCLING_PERIOD = 3.6;
export interface PlanningDot {
	readonly id: string;
	readonly x: number;
	readonly y: number;
	readonly a: number;
	readonly r: number;
}
export interface PlanningMascot {
	readonly x: number;
	readonly y: number;
	readonly dir: number;
	readonly a: number;
}
export interface PlanningField {
	readonly index: number;
	readonly kind: PlanningKind;
	readonly dots: readonly PlanningDot[];
	readonly mascot: PlanningMascot;
}
interface Pose {
	readonly dots: readonly PlanningDot[];
	readonly mascot: PlanningMascot;
}
const clamp = (x: number): number => Math.max(0, Math.min(1, x));
const ease = (value: number): number => {
	const x = clamp(value);
	return x * x * x * (x * (x * 6 - 15) + 10);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
function toolAt(p: number): { x: number; y: number; dir: number } {
	const path = clamp(p) * ROWS,
		row = Math.min(ROWS - 1, Math.floor(path));
	const fraction = Math.min(1, path - row),
		direction = row % 2 === 0 ? 1 : -1;
	if (fraction <= 0.79 || row === ROWS - 1) {
		const u = ease(Math.min(1, fraction / (row === ROWS - 1 ? 1 : 0.79)));
		return {
			x: direction === 1 ? u : 1 - u,
			y: row / (ROWS - 1),
			dir: direction,
		};
	}
	const u = ease((fraction - 0.79) / 0.21);
	return {
		x: direction === 1 ? 1 : 0,
		y: (row + u) / (ROWS - 1),
		dir: mix(direction, -direction, u),
	};
}
function pose(kind: PlanningKind, p: number): Pose {
	const dots: PlanningDot[] = [],
		tool = toolAt(p),
		end = Math.sin(Math.PI * clamp(p));
	const laidAt = (row: number, u: number): number =>
		ease((p * ROWS - row - (row % 2 === 0 ? u : 1 - u) * 0.79) / 0.12);
	for (let row = 0; row < ROWS; row++)
		for (let col = 0; col < COLS; col++) {
			const u = col / (COLS - 1),
				v = row / (ROWS - 1);
			let x = u,
				y = v,
				a = 0.24,
				r = 0.85;
			if (kind === "index" || kind === "index-horizontal") {
				const axis = kind === "index-horizontal" ? u : v,
					d = axis - mix(-0.24, 1.24, p),
					sweep = Math.exp((-d * d) / 0.022);
				a = 0.23 + 0.66 * sweep;
				r = 0.82 + 0.65 * sweep;
			} else if (kind === "till") {
				const distance = u - tool.x,
					lane = Math.exp(-(((v - tool.y) * 7) ** 2));
				const lift = Math.exp((-distance * distance) / 0.0055) * lane * end,
					done = laidAt(row, u);
				y -= lift * (0.115 + 0.025 * Math.sin(col * 2.7));
				y -= done * 0.014 * Math.sin(col * 1.9 + row * 0.8) * end;
				a = Math.max(0.22 + 0.58 * lift + 0.16 * done, 0.89 * done);
				r = 0.82 + 0.5 * lift;
			} else {
				const laid = laidAt(row, u),
					wave =
						Math.exp(-(((u - tool.x) * 10) ** 2)) *
						Math.exp(-(((v - tool.y) * 7) ** 2));
				x +=
					0.003 * Math.sin(v * 8 + col * 0.6) * Math.sin(p * Math.PI * 4) * end;
				y += ((col + row) % 2 === 0 ? -0.019 : 0.019) * laid;
				a = Math.max(0.24 + 0.25 * laid + 0.38 * wave * end, 0.89 * laid);
				r = 0.82 + 0.24 * laid;
			}
			dots.push({ id: `g${row}-${col}`, x, y, a, r });
		}
	for (let row = 0; row < ROWS; row++)
		for (let col = 0; col < COLS - 1; col++) {
			const u = (col + 0.5) / (COLS - 1),
				v = row / (ROWS - 1),
				laid = laidAt(row, u),
				active = kind === "weave";
			dots.push({
				id: `w${row}-${col}`,
				x: u,
				y: v + (col % 2 === 0 ? 0.019 : -0.019) * (active ? laid : 0),
				a: active ? 0.89 * laid : 0,
				r: 0.65,
			});
		}
	return {
		dots,
		mascot: {
			...tool,
			a:
				kind === "till" || kind === "weave"
					? ease(p * 6) * ease((1 - p) * 6)
					: 0,
		},
	};
}
export function planningFieldAt(seconds: number): PlanningField {
	let time =
			((((Number.isFinite(seconds) ? seconds : 0) * PLANNING_SPEED) % CYCLE) +
				CYCLE) %
			CYCLE,
		index = 0;
	while (index < PHASES.length - 1 && time >= PHASES[index].hold + TRANSITION) {
		time -= PHASES[index].hold + TRANSITION;
		index++;
	}
	const phase = PHASES[index],
		next = PHASES[(index + 1) % PHASES.length];
	if (time <= phase.hold)
		return { index, kind: phase.kind, ...pose(phase.kind, time / phase.hold) };
	const blend = ease((time - phase.hold) / TRANSITION),
		from = pose(phase.kind, 1),
		to = pose(next.kind, 0);
	return {
		index,
		kind: phase.kind,
		dots: from.dots.map((d, i) => ({
			id: d.id,
			x: mix(d.x, to.dots[i].x, blend),
			y: mix(d.y, to.dots[i].y, blend),
			a: mix(d.a, to.dots[i].a, blend),
			r: mix(d.r, to.dots[i].r, blend),
		})),
		mascot: {
			x: mix(from.mascot.x, to.mascot.x, blend),
			y: mix(from.mascot.y, to.mascot.y, blend),
			dir: mix(from.mascot.dir, to.mascot.dir, blend),
			a: mix(from.mascot.a, to.mascot.a, blend),
		},
	};
}
/** Same open dotted arc as the approved SVG; native cell height constrains its extent.
 * Visual reference: XI Lab drawCycle, Lesz / Odyssxi (MIT), f966794.
 * Geometry reconstructed for this card; no upstream engine copied. */
export function planningCyclingDots(
	seconds: number,
	width: number,
	height: number,
): readonly ActivityDot[] {
	const angle =
		((Number.isFinite(seconds) ? seconds : 0) / CYCLING_PERIOD) * Math.PI * 2;
	const scale = Math.max(0.1, Math.min(1, (height - 2) / 16.7));
	const project = (
		x: number,
		y: number,
		r: number,
		a: number,
	): ActivityDot => ({
		x: width / 2 + (x * Math.cos(angle) - y * Math.sin(angle)) * scale,
		y: height / 2 + (x * Math.sin(angle) + y * Math.cos(angle)) * scale,
		r: r * scale,
		a,
		z: 0,
		white: 0,
	});
	const dots = Array.from({ length: 22 }, (_, i) => {
		const p = i / 21,
			tail = 1 - p,
			a = -Math.PI / 2 - p * Math.PI * 1.5;
		return project(
			Math.cos(a) * 7.25,
			Math.sin(a) * 7.25,
			0.35 + 0.4 * tail,
			0.08 + 0.78 * tail ** 1.75,
		);
	});
	dots.push(project(0, -7.25, 1.1, 0.95));
	return dots;
}
function validateDimensions(
	width: number,
	rowHeight: number,
	rows: number,
): void {
	if (
		!Number.isInteger(width) ||
		width < 1 ||
		width > 900 ||
		!Number.isInteger(rowHeight) ||
		rowHeight < 1 ||
		rowHeight > 64 ||
		!Number.isInteger(rows) ||
		rows < 1 ||
		rows > 16
	)
		throw new RangeError("Invalid planning image dimensions");
}
/** Clock-only state. The card owns the sole timer; draft inspection is separate
 * from Chief's manual pause, so returning to preparation does not undo a pause.
 */
export class PlanningMotion {
	private started: number | undefined;
	private elapsed = 0;
	private exitAt: number | undefined;
	private running = false;
	private paused = false;
	private suspended = false;
	private cacheKey = "";
	private cache: readonly string[] = [];
	private cyclingCacheKey = "";
	private cyclingCache: string | undefined;
	start(now: number): void {
		if (this.running) return;
		this.running = true;
		this.elapsed = 0;
		this.paused = false;
		this.suspended = false;
		this.started = now;
		this.exitAt = undefined;
	}
	private elapsedAt(now: number): number {
		return (
			this.elapsed +
			(this.started === undefined ? 0 : Math.max(0, now - this.started))
		);
	}
	private secondsAt(now: number, reduced: boolean): number {
		return reduced ? STILL_SECONDS : this.elapsedAt(now) / 1000;
	}
	phaseIndex(now: number, reduced: boolean): number {
		return planningFieldAt(this.secondsAt(now, reduced)).index;
	}
	complete(now: number, reduced: boolean): void {
		if (!this.running) return;
		this.elapsed = this.elapsedAt(now);
		this.started = undefined;
		this.running = false;
		this.exitAt = reduced || this.paused || this.suspended ? undefined : now;
	}
	stop(): void {
		this.running = false;
		this.started = undefined;
		this.exitAt = undefined;
		this.cache = [];
		this.cacheKey = "";
		this.cyclingCache = undefined;
		this.cyclingCacheKey = "";
	}
	togglePause(now: number): void {
		this.elapsed = this.elapsedAt(now);
		this.paused = !this.paused;
		this.started =
			this.running && !this.paused && !this.suspended ? now : undefined;
		if (this.paused) this.exitAt = undefined;
	}
	setSuspended(suspended: boolean, now: number): void {
		if (suspended === this.suspended) return;
		this.elapsed = this.elapsedAt(now);
		this.suspended = suspended;
		this.started = this.running && !this.paused && !suspended ? now : undefined;
	}
	get isPaused(): boolean {
		return this.paused;
	}
	isAnimating(now: number, reduced: boolean): boolean {
		return (
			!reduced &&
			!this.paused &&
			!this.suspended &&
			(this.running ||
				(this.exitAt !== undefined && now - this.exitAt < PLANNING_HANDOFF_MS))
		);
	}
	isVisible(now: number): boolean {
		return (
			this.running ||
			(this.exitAt !== undefined && now - this.exitAt < PLANNING_HANDOFF_MS)
		);
	}
	renderCycling(
		now: number,
		width: number,
		rowHeight: number,
		ink: ActivityRGB,
		reduced: boolean,
	): string | undefined {
		if (!this.running) return undefined;
		validateDimensions(width, rowHeight, 1);
		const elapsed = this.secondsAt(now, reduced),
			key = JSON.stringify([
				Math.floor((elapsed * 1000) / PLANNING_TICK_MS),
				width,
				rowHeight,
				ink,
			]);
		if (key !== this.cyclingCacheKey) {
			this.cyclingCache = renderActivityPng(
				planningCyclingDots(elapsed, width, rowHeight),
				{ x: 0, y: 0, width, height: rowHeight },
				ink,
				ink,
			).toString("base64");
			this.cyclingCacheKey = key;
		}
		return this.cyclingCache;
	}
	render(
		now: number,
		widthPx: number,
		rowHeight: number,
		rows: number,
		ink: ActivityRGB,
		reduced: boolean,
	): readonly string[] {
		if (!this.isVisible(now)) return [];
		validateDimensions(widthPx, rowHeight, rows);
		const elapsed = this.secondsAt(now, reduced),
			exit =
				this.exitAt === undefined
					? 0
					: clamp((now - this.exitAt) / PLANNING_HANDOFF_MS);
		const settle = 1 - (1 - exit) ** 3,
			opacity = (this.exitAt === undefined ? 1 : 0.25) * (1 - settle);
		const key = JSON.stringify([
			Math.floor((elapsed * 1000) / PLANNING_TICK_MS),
			this.exitAt !== undefined,
			Math.floor(exit * 10),
			widthPx,
			rowHeight,
			rows,
			ink,
			reduced,
		]);
		if (key === this.cacheKey) return this.cache;
		const height = rowHeight * rows,
			field = planningFieldAt(elapsed);
		const pad = Math.min(widthPx / 2, Math.max(32, widthPx * 0.055)),
			span = widthPx - 2 * pad;
		const yAt = (y: number): number =>
			height * (0.22 + 0.56 * (0.5 + (y - 0.5) * (1 - 0.04 * settle))) +
			3 * settle;
		const dots: readonly ActivityDot[] = field.dots.map((d) => ({
			x: pad + span * d.x,
			y: yAt(d.y),
			r: d.r * Math.max(0.95, Math.min(1.18, widthPx / 760)),
			a: d.a * 0.72 * opacity,
			z: 0,
			white: 0,
		}));
		const rectangles: ActivityRect[] = [];
		if (field.mascot.a > 0.001) {
			const m = field.mascot,
				facing = m.dir < 0 ? -1 : 1;
			const anchorX = Math.round((pad + span * m.x) * 2) / 2,
				anchorY = Math.round(yAt(m.y) * 2) / 2;
			PLANNING_SPARROW_GRID.forEach((line, row) => {
				[...line].forEach((pixel, col) => {
					if (pixel === ".") return;
					rectangles.push({
						x: anchorX + (facing === 1 ? col - 14 : 13 - col) * SPRITE_PITCH,
						y: anchorY + (row - 3) * SPRITE_PITCH,
						width: SPRITE_PITCH,
						height: SPRITE_PITCH,
						color: pixel === "W" ? WING : pixel === "S" ? BEAK : ink,
						a: m.a * opacity,
					});
				});
			});
		}
		this.cache = Array.from({ length: rows }, (_, row) =>
			renderActivityPng(
				dots,
				{ x: 0, y: row * rowHeight, width: widthPx, height: rowHeight },
				ink,
				ink,
				rectangles,
			).toString("base64"),
		);
		this.cacheKey = key;
		return this.cache;
	}
}
