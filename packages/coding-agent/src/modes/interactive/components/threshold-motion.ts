/**
 * The start screen's two gestures, each a pure function of the time since
 * the click (ms). Each plays once per click, ends in the resting frame and
 * moves nothing but its own mark.
 */

/** One sparrow's pose, in whole pixels: a pixel is half a terminal row. */
export interface BirdPose {
	/** -1 while the bird is in the air, a pixel above its perch. */
	readonly dy: -1 | 0;
	/** Crouched before the hop: the body a pixel lower, the legs folded under. */
	readonly crouch: boolean;
	/** The eye closed. */
	readonly blink: boolean;
}

export interface TwinsPose {
	readonly left: BirdPose;
	readonly right: BirdPose;
}

export const BIRD_AT_REST: BirdPose = { dy: 0, crouch: false, blink: false };
export const TWINS_AT_REST: TwinsPose = {
	left: BIRD_AT_REST,
	right: BIRD_AT_REST,
};

const BLINK: BirdPose = { ...BIRD_AT_REST, blink: true };
const CROUCH: BirdPose = { ...BIRD_AT_REST, crouch: true };
const AIR: BirdPose = { ...BIRD_AT_REST, dy: -1 };

/** [from, to) in ms, and the pose held in between. */
type Beat = readonly [number, number, BirdPose];

/**
 * The twins' greeting: each blinks, the left then the right, and then the
 * call and the answer, a hop each, the left first.
 */
const LEFT_BEATS: readonly Beat[] = [
	[0, 110, BLINK],
	[400, 490, CROUCH],
	[490, 630, AIR],
];
const RIGHT_BEATS: readonly Beat[] = [
	[170, 280, BLINK],
	[700, 790, CROUCH],
	[790, 930, AIR],
];
export const TWINS_GREETING_MS = 960;

function poseAt(beats: readonly Beat[], t: number): BirdPose {
	return beats.find(([from, to]) => t >= from && t < to)?.[2] ?? BIRD_AT_REST;
}

export function twinsGreeting(t: number): TwinsPose {
	if (!(t >= 0 && t < TWINS_GREETING_MS)) return TWINS_AT_REST;
	return { left: poseAt(LEFT_BEATS, t), right: poseAt(RIGHT_BEATS, t) };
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
