import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fauxAssistantMessage } from "@twin-sparrow/ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthStorage } from "../src/core/auth-storage.js";
import { shouldCompact } from "../src/core/compaction/compaction.js";
import { getContextPressureLevel } from "../src/core/context-pressure.js";
import { ModelRegistry } from "../src/core/model-registry.js";
import { createHarness, type Harness } from "./suite/harness.js";

const fixture = readFileSync(
	new URL("./fixtures/codex-sol-500k-models.json", import.meta.url),
	"utf8",
);
const settings = {
	enabled: true,
	reserveTokens: 4096,
	keepRecentTokens: 12000,
};
const temporaryDirectories: string[] = [];
const harnesses: Harness[] = [];

function createRegistry(config = fixture) {
	const directory = mkdtempSync(join(tmpdir(), "codex-sol-context-test-"));
	temporaryDirectories.push(directory);
	const path = join(directory, "models.json");
	writeFileSync(path, config);
	return { registry: ModelRegistry.create(AuthStorage.inMemory(), path), path };
}

function findSol(registry: ModelRegistry, provider = "openai-codex") {
	const model = registry.find(provider, "gpt-6.1-sol");
	if (!model) throw new Error(`Missing ${provider}/gpt-6.1-sol test model`);
	return model;
}

afterEach(() => {
	while (harnesses.length > 0) harnesses.pop()?.cleanup();
	for (const directory of temporaryDirectories.splice(0)) {
		rmSync(directory, { recursive: true, force: true });
	}
	vi.useRealTimers();
});

describe("scoped Codex Sol 500k context override", () => {
	it("changes only the selected model's context metadata", () => {
		const baseline = ModelRegistry.inMemory(AuthStorage.inMemory());
		const { registry } = createRegistry();
		expect(registry.getError()).toBeUndefined();
		expect(findSol(registry)).toEqual({
			...findSol(baseline),
			contextWindow: 500000,
		});
		expect(findSol(registry, "openai")).toEqual(findSol(baseline, "openai"));
		expect(registry.getAll()).toEqual(
			baseline
				.getAll()
				.map((model) =>
					model.provider === "openai-codex" && model.id === "gpt-6.1-sol"
						? { ...model, contextWindow: 500000 }
						: model,
				),
		);
	});

	it("does not grant authentication or modify the built-in catalog", () => {
		const { registry } = createRegistry();
		expect(registry.hasConfiguredAuth(findSol(registry))).toBe(false);
		expect(
			findSol(ModelRegistry.inMemory(AuthStorage.inMemory())).contextWindow,
		).not.toBe(500000);
	});

	it("refreshes the registry and reverses only the local override", () => {
		const baseline = ModelRegistry.inMemory(AuthStorage.inMemory());
		const { registry, path } = createRegistry();
		const oldModel = findSol(registry);
		writeFileSync(path, '{"providers":{}}');
		registry.refresh();
		expect(findSol(registry)).toEqual(findSol(baseline));
		// A registry refresh does not mutate a model already held by a session.
		expect(oldModel.contextWindow).toBe(500000);
		writeFileSync(path, fixture);
		registry.refresh();
		expect(findSol(registry).contextWindow).toBe(500000);
	});

	it("reports malformed configuration instead of silently asserting 500k", () => {
		const { registry } = createRegistry("{");
		expect(registry.getError()).toBeDefined();
		expect(findSol(registry)).toEqual(
			findSol(ModelRegistry.inMemory(AuthStorage.inMemory())),
		);
	});

	it.each([
		[350000, "normal", false],
		[350001, "warning", false],
		[450000, "warning", false],
		[450001, "critical", true],
	] as const)(
		"uses shared pressure policy at %i tokens",
		(tokens, pressure, compact) => {
			const { registry } = createRegistry();
			const window = findSol(registry).contextWindow;
			expect(getContextPressureLevel((tokens / window) * 100)).toBe(pressure);
			expect(shouldCompact(tokens, window, settings)).toBe(compact);
		},
	);

	it("keeps reserve-token and disabled-compaction safeguards", () => {
		const { registry } = createRegistry();
		const window = findSol(registry).contextWindow;
		const largerReserve = { ...settings, reserveTokens: 100000 };
		expect(shouldCompact(400000, window, largerReserve)).toBe(false);
		expect(shouldCompact(400001, window, largerReserve)).toBe(true);
		expect(shouldCompact(499999, window, { ...settings, enabled: false })).toBe(
			false,
		);
	});

	it("feeds selected metadata into session context reporting without a provider request", async () => {
		const { registry } = createRegistry();
		const harness = await createHarness();
		harnesses.push(harness);
		harness.authStorage.setRuntimeApiKey("openai-codex", "offline-test-key");
		const assistant = fauxAssistantMessage("Retained source evidence.");
		harness.session.agent.state.messages = [
			{
				...assistant,
				usage: { ...assistant.usage, input: 375000, totalTokens: 375000 },
			},
		];
		await harness.session.setModel(findSol(registry));
		expect(harness.session.model?.contextWindow).toBe(500000);
		expect(harness.session.getContextUsage()).toEqual({
			tokens: 375000,
			contextWindow: 500000,
			percent: 75,
			source: "usage-plus-estimate",
		});
		expect(harness.getPendingResponseCount()).toBe(0);
		expect(harness.eventsOfType("compaction_start")).toHaveLength(0);
	});

	it("uses refreshed same-model metadata immediately within the usage-cache interval", async () => {
		const { registry } = createRegistry();
		const harness = await createHarness();
		harnesses.push(harness);
		harness.authStorage.setRuntimeApiKey("openai-codex", "offline-test-key");
		vi.useFakeTimers();
		vi.setSystemTime(1000000);
		await harness.session.setModel(
			findSol(ModelRegistry.inMemory(AuthStorage.inMemory())),
		);
		const before = harness.session.getContextUsage();
		await harness.session.setModel(findSol(registry));
		vi.setSystemTime(1000001);
		const after = harness.session.getContextUsage();
		expect(after?.contextWindow).toBe(500000);
		expect(after).not.toBe(before);
		expect(harness.session.model?.maxTokens).toBe(128000);
	});
});
