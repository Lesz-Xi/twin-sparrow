import { describe, expect, it } from "vitest";
import {
	buildVoicePresencePlaygroundState,
	deriveVoicePresenceBars,
	toSessionId,
} from "../src/index.js";
import { createVoicePresenceFrame } from "../src/voice-runtime.js";

describe("voice presence playground", () => {
	it("builds a deterministic speaking state from the voice host adapter", async () => {
		const state = await buildVoicePresencePlaygroundState({
			barCount: 12,
			text: "adapter-driven visible playground",
		});

		expect(state.status).toBe("speaking");
		expect(state.inferenceId).toBe("voice-playground-inference");
		expect(state.outputText).toBe("adapter-driven visible playground");
		expect(state.audioFrameCount).toBe(3);
		expect(state.presenceFrameCount).toBe(3);
		expect(state.interruptCount).toBe(0);
		expect(state.runtimeErrorCount).toBe(0);
		expect(state.bars).toHaveLength(12);
		expect(state.bars.map((bar) => bar.intensity)).toContain("low");
		expect(state.bars.map((bar) => bar.intensity)).toContain("medium");
		expect(state.bars.map((bar) => bar.intensity)).toContain("high");
		expect(state.ledgerRows).toContainEqual({
			label: "provider",
			value: "none / deterministic",
		});
		expect(state.ledgerRows).toContainEqual({
			label: "intensity path",
			value: "low → medium → high",
		});
		expect(state.ledgerRows).toContainEqual({
			label: "presence source",
			value: "deterministic voice-host frames",
		});
	});

	it("builds an interrupted state without pretending the companion is still speaking", async () => {
		const state = await buildVoicePresencePlaygroundState({
			phase: "interrupted",
			barCount: 10,
		});

		expect(state.status).toBe("interrupted");
		expect(state.statusLabel).toBe(
			"Interrupted — host stopped output without mutating kernel truth.",
		);
		expect(state.audioFrameCount).toBe(3);
		expect(state.presenceFrameCount).toBe(3);
		expect(state.interruptCount).toBe(1);
		expect(state.bars).toHaveLength(10);
		expect(state.bars.every((bar) => bar.intensity === "low")).toBe(true);
	});

	it("builds an idle state with synthetic idle bars and no fake speech motion", async () => {
		const state = await buildVoicePresencePlaygroundState({
			phase: "idle",
			barCount: 8,
			companionId: "solaris",
		});

		expect(state.status).toBe("idle");
		expect(state.session.companionId).toBe("solaris");
		expect(state.statusLabel).toBe("Idle — no fake speech motion.");
		expect(state.audioFrameCount).toBe(3);
		expect(state.presenceFrameCount).toBe(3);
		expect(state.bars).toHaveLength(8);
		expect(state.bars.every((bar) => bar.intensity === "low")).toBe(true);
	});

	it("derives bounded vertical bars from supplied presence frames", () => {
		const sessionId = toSessionId("bar-derivation-session");
		const fallbackFrame = createVoicePresenceFrame({
			sessionId,
			frameIdx: 0,
			capturedAt: "2026-08-31T13:00:00.000Z",
			phase: "idle",
			companionId: "twin-sparrow-base",
			source: "idle-synthetic",
			features: {
				rms: 0.05,
				lowBand: 0.05,
				midBand: 0.05,
				highBand: 0.05,
			},
		});
		const speakingFrame = createVoicePresenceFrame({
			sessionId,
			frameIdx: 4,
			capturedAt: "2026-08-31T13:00:00.040Z",
			phase: "speaking",
			companionId: "atoman",
			source: "outgoing-audio",
			features: {
				rms: 0.9,
				lowBand: 0.8,
				midBand: 0.85,
				highBand: 0.8,
			},
		});

		const bars = deriveVoicePresenceBars({
			frames: [speakingFrame],
			fallbackFrame,
			barCount: 6,
		});

		expect(bars).toHaveLength(8);
		expect(bars.every((bar) => bar.heightPct >= 8)).toBe(true);
		expect(bars.every((bar) => bar.heightPct <= 100)).toBe(true);
		expect(bars.every((bar) => bar.opacity >= 0)).toBe(true);
		expect(bars.every((bar) => bar.opacity <= 100)).toBe(true);
		expect(bars.every((bar) => bar.intensity === "high")).toBe(true);
	});
});
