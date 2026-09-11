import { createVoicePlaybackController } from "../../dist/voice-playback.js";
import { buildVoicePresencePlaygroundState } from "../../dist/voice-presence-playground.js";
import { createBrowserSpeechEngine } from "./browser-speech-engine.js";

const barField = document.querySelector("#bar-field");
const outputText = document.querySelector("#output-text");
const ledgerList = document.querySelector("#ledger-list");
const statusLine = document.querySelector("#status-line");
const runtimePill = document.querySelector("#runtime-pill");
const runButton = document.querySelector("#run-button");
const interruptButton = document.querySelector("#interrupt-button");
const idleButton = document.querySelector("#idle-button");
const audioEnabled = document.querySelector("#audio-enabled");
const audioAvailability = document.querySelector("#audio-availability");

const requireElement = (element, name) => {
	if (element === null) {
		throw new Error(`Missing playground element: ${name}`);
	}
	return element;
};

const elements = {
	barField: requireElement(barField, "bar-field"),
	outputText: requireElement(outputText, "output-text"),
	ledgerList: requireElement(ledgerList, "ledger-list"),
	statusLine: requireElement(statusLine, "status-line"),
	runtimePill: requireElement(runtimePill, "runtime-pill"),
	runButton: requireElement(runButton, "run-button"),
	interruptButton: requireElement(interruptButton, "interrupt-button"),
	idleButton: requireElement(idleButton, "idle-button"),
	audioEnabled: requireElement(audioEnabled, "audio-enabled"),
	audioAvailability: requireElement(audioAvailability, "audio-availability"),
};

const playbackController = createVoicePlaybackController(
	createBrowserSpeechEngine(window),
);
let playbackSnapshot = playbackController.snapshot();
let previousPlaybackPhase = playbackSnapshot.phase;
let presenceState;
let loadGeneration = 0;
let playbackSequence = 0;

const renderBars = (bars) => {
	elements.barField.replaceChildren();
	for (const bar of bars) {
		const node = document.createElement("span");
		node.className = `presence-bar ${bar.intensity}`;
		node.style.setProperty("--i", String(bar.index));
		node.style.setProperty("--h", String(bar.heightPct));
		node.style.setProperty("--o", String(bar.opacity));
		node.title = `frame ${bar.frameIdx} · ${bar.intensity} · low ${bar.lowBand.toFixed(2)} · mid ${bar.midBand.toFixed(2)} · high ${bar.highBand.toFixed(2)}`;
		elements.barField.append(node);
	}
};

const playbackLedgerRows = () => {
	const rows = [
		{ label: "local playback", value: playbackSnapshot.engineId },
		{ label: "playback status", value: playbackSnapshot.phase },
		{
			label: "audible output",
			value: playbackSnapshot.available
				? elements.audioEnabled.checked
					? "enabled / local browser"
					: "disabled by Chief"
				: "unavailable",
		},
		{
			label: "presence provenance",
			value: "deterministic fallback / browser speech exposes no PCM",
		},
	];
	if (playbackSnapshot.inferenceId !== undefined) {
		rows.push({
			label: "playback inference",
			value: playbackSnapshot.inferenceId,
		});
	}
	if (playbackSnapshot.error !== undefined) {
		rows.push({
			label: "playback error",
			value: `${playbackSnapshot.error.code}: ${playbackSnapshot.error.message}`,
		});
	}
	return rows;
};

const renderLedger = (rows) => {
	elements.ledgerList.replaceChildren();
	for (const row of rows) {
		const term = document.createElement("dt");
		const value = document.createElement("dd");
		term.textContent = row.label;
		value.textContent = row.value;
		elements.ledgerList.append(term, value);
	}
};

const playbackStatusText = () => {
	if (!elements.audioEnabled.checked) {
		return "Local speech is disabled; the adapter-driven visual proof remains available.";
	}
	switch (playbackSnapshot.phase) {
		case "unavailable":
			return "Local speech is unavailable in this browser; deterministic presence remains active.";
		case "starting":
			return "Starting local browser speech; bars use deterministic presence because SpeechSynthesis exposes no PCM.";
		case "speaking":
			return "Local browser speech is audible; bars use the typed deterministic presence fallback.";
		case "interrupted":
			return "Local speech was cancelled through the interruption boundary.";
		case "failed":
			return playbackSnapshot.error?.message ?? "Local speech playback failed.";
		case "idle":
			return "Local speech is ready and remains silent until Chief runs the voice host.";
	}
};

const renderApp = () => {
	if (presenceState === undefined) {
		return;
	}
	document.body.dataset.status = presenceState.status;
	document.body.dataset.playbackStatus = playbackSnapshot.phase;
	elements.outputText.textContent = presenceState.outputText;
	elements.statusLine.textContent = `${presenceState.statusLabel} ${playbackStatusText()}`;
	elements.runtimePill.textContent = `${presenceState.status} · local ${playbackSnapshot.phase} · ${presenceState.audioFrameCount} typed frames`;
	renderBars(presenceState.bars);
	renderLedger([...presenceState.ledgerRows, ...playbackLedgerRows()]);
};

const loadState = async (phase) => {
	const activeGeneration = ++loadGeneration;
	elements.statusLine.textContent =
		"Deriving deterministic voice presence frames…";
	const state = await buildVoicePresencePlaygroundState({
		phase,
		barCount: 48,
		text: "I am here, Chief. This voice host is only the body; the kernel still carries the truth.",
	});
	if (activeGeneration !== loadGeneration) {
		return;
	}
	presenceState = state;
	elements.runButton.disabled = false;
	elements.interruptButton.disabled = false;
	elements.idleButton.disabled = false;
	renderApp();
};

const playCurrentOutput = () => {
	if (presenceState === undefined || !elements.audioEnabled.checked) {
		return;
	}
	playbackSequence += 1;
	playbackController.play({
		playbackId: `browser-playback-${playbackSequence}`,
		sessionId: presenceState.session.id,
		inferenceId: presenceState.inferenceId,
		text: presenceState.outputText,
		language: "en-US",
		rate: 0.92,
		pitch: 0.96,
		volume: 1,
	});
};

playbackController.subscribe((snapshot) => {
	const playbackCompleted =
		(previousPlaybackPhase === "starting" ||
			previousPlaybackPhase === "speaking") &&
		snapshot.phase === "idle";
	previousPlaybackPhase = snapshot.phase;
	playbackSnapshot = snapshot;
	if (playbackCompleted && presenceState?.status === "speaking") {
		void loadState("idle");
		return;
	}
	renderApp();
});

elements.runButton.addEventListener("click", () => {
	playCurrentOutput();
	void loadState("speaking");
});

elements.interruptButton.addEventListener("click", () => {
	if (presenceState !== undefined) {
		playbackSequence += 1;
		playbackController.interrupt({
			sessionId: presenceState.session.id,
			interruptId: `browser-interrupt-${playbackSequence}`,
			targetInferenceId: presenceState.inferenceId,
			occurredAt: new Date().toISOString(),
			reason: "stop-button",
		});
	}
	void loadState("interrupted");
});

elements.idleButton.addEventListener("click", () => {
	playbackController.reset();
	void loadState("idle");
});

elements.audioEnabled.addEventListener("change", () => {
	if (!elements.audioEnabled.checked) {
		playbackController.reset();
	}
	renderApp();
});

window.addEventListener("pagehide", () => {
	playbackController.reset();
});

elements.runButton.disabled = true;
elements.interruptButton.disabled = true;
elements.idleButton.disabled = true;
elements.audioEnabled.disabled = !playbackSnapshot.available;
elements.audioAvailability.textContent = playbackSnapshot.available
	? "available locally"
	: "not available in this browser";

void loadState("idle");
