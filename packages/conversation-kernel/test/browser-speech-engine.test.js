import { describe, expect, it } from "vitest";
import { createBrowserSpeechEngine } from "../playground/voice-presence/browser-speech-engine.js";

class FakeSpeechSynthesisUtterance {
	constructor(text) {
		this.text = text;
		this.lang = "";
		this.rate = 1;
		this.pitch = 1;
		this.volume = 1;
		this.voice = undefined;
		this.listeners = new Map();
	}

	addEventListener(type, listener) {
		this.listeners.set(type, listener);
	}

	emit(type, event = {}) {
		this.listeners.get(type)?.(event);
	}
}

const localEnglishVoice = {
	name: "Local English",
	lang: "en-US",
	localService: true,
	default: true,
};

const createScope = () => {
	let spokenUtterance;
	let cancelCount = 0;
	const speechSynthesis = {
		getVoices: () => [
			{
				name: "Remote English",
				lang: "en-US",
				localService: false,
				default: false,
			},
			localEnglishVoice,
		],
		speak(utterance) {
			spokenUtterance = utterance;
		},
		cancel() {
			cancelCount += 1;
		},
	};
	return {
		scope: {
			speechSynthesis,
			SpeechSynthesisUtterance: FakeSpeechSynthesisUtterance,
		},
		spokenUtterance: () => spokenUtterance,
		cancelCount: () => cancelCount,
	};
};

describe("browser speech engine", () => {
	it("reports unavailable without browser speech primitives", () => {
		const engine = createBrowserSpeechEngine({});

		expect(engine.available).toBe(false);
		expect(() =>
			engine.speak({
				text: "unavailable",
				onStart() {},
				onEnd() {},
				onError() {},
			}),
		).toThrow("Browser speech synthesis is unavailable.");
		expect(() => engine.cancel()).not.toThrow();
	});

	it("constructs local speech, selects a local language match, and relays lifecycle", () => {
		const harness = createScope();
		const engine = createBrowserSpeechEngine(harness.scope);
		const lifecycle = [];

		engine.speak({
			text: "The host speaks locally.",
			language: "en-US",
			rate: 0.9,
			pitch: 0.95,
			volume: 0.8,
			onStart: () => lifecycle.push("start"),
			onEnd: () => lifecycle.push("end"),
			onError: () => lifecycle.push("error"),
		});

		const utterance = harness.spokenUtterance();
		expect(utterance).toMatchObject({
			text: "The host speaks locally.",
			lang: "en-US",
			rate: 0.9,
			pitch: 0.95,
			volume: 0.8,
			voice: localEnglishVoice,
		});
		utterance.emit("start");
		utterance.emit("end");
		expect(lifecycle).toEqual(["start", "end"]);

		engine.cancel();
		expect(harness.cancelCount()).toBe(1);
	});

	it("preserves browser speech error provenance", () => {
		const harness = createScope();
		const engine = createBrowserSpeechEngine(harness.scope);
		let observedError;

		engine.speak({
			text: "policy-sensitive speech",
			onStart() {},
			onEnd() {},
			onError(error) {
				observedError = error;
			},
		});
		harness.spokenUtterance().emit("error", { error: "not-allowed" });

		expect(observedError).toMatchObject({
			name: "SpeechSynthesisError:not-allowed",
			message: "Browser speech synthesis error: not-allowed.",
		});
	});
});
