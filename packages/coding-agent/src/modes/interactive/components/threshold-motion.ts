/**
 * The start screen's two gestures, each a pure function of the time since
 * the click (ms). Each plays once per click, ends in the resting frame and
 * moves nothing but its own mark.
 */

/** The sparrow's pose, in its own whole pixels. */
export interface BirdPose {
	/** -1 while the bird is in the air, a pixel above its perch. */
	readonly dy: -1 | 0;
	/** Crouched before the hop: the body a pixel lower, the legs folded under. */
	readonly crouch: boolean;
	/** The eye closed. */
	readonly blink: boolean;
}

export const BIRD_AT_REST: BirdPose = { dy: 0, crouch: false, blink: false };

const BLINK: BirdPose = { ...BIRD_AT_REST, blink: true };
const CROUCH: BirdPose = { ...BIRD_AT_REST, crouch: true };
const AIR: BirdPose = { ...BIRD_AT_REST, dy: -1 };

/** [from, to) in ms, and the pose held in between. */
type Beat = readonly [number, number, BirdPose];

/** The sparrow's greeting: a blink, then a hop. */
const GREETING_BEATS: readonly Beat[] = [
	[0, 110, BLINK],
	[400, 490, CROUCH],
	[490, 630, AIR],
];
export const SPARROW_GREETING_MS = 660;

export function sparrowGreeting(t: number): BirdPose {
	if (!(t >= 0 && t < SPARROW_GREETING_MS)) return BIRD_AT_REST;
	return (
		GREETING_BEATS.find(([from, to]) => t >= from && t < to)?.[2] ??
		BIRD_AT_REST
	);
}

/** The flower is repainted fifteen times a second, as the terminal can afford its image strips. */
export const BREEZE_FRAME_MS = 1000 / 15;
export const BREEZE_MS = 1000;
/** The quote turns at the first lean's fullest, as the wind turns a page. */
export const BREEZE_TURN_MS = 110;

/**
 * The breeze: how far the bloom leans at time t, as a fraction of the
 * fullest lean its medium allows. Toward the greeting first (positive),
 * then back, damped to rest.
 */
export function breezeLean(t: number): number {
	if (!(t >= 0 && t < BREEZE_MS)) return 0;
	const frame = Math.floor(t / BREEZE_FRAME_MS) * BREEZE_FRAME_MS;
	return Math.exp(-frame / 300) * Math.sin((2 * Math.PI * frame) / 440);
}
