import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { ENV_AGENT_DIR } from "../src/config.js";
import {
	formatComputerUseDiagnostic,
	getComputerUseSkillDir,
	loadComputerUseConfig,
} from "../src/core/computer-use/config.js";
import { AGENT_TOOL_NAMES } from "../src/core/computer-use/contract.js";
import computerUseExtension from "../src/core/computer-use/extension.js";
import { parseLookResponse } from "../src/core/computer-use/outline.js";
import {
	ResourceScheduler,
	StateStore,
	StaleResourceStateError,
} from "../src/core/computer-use/runtime.js";
import { changesBetween, stabilizeRefs } from "../src/core/computer-use/view.js";
import { createEventBus } from "../src/core/event-bus.js";
import {
	createExtensionRuntime,
	discoverAndLoadExtensions,
	loadExtensionFromFactory,
} from "../src/core/extensions/loader.js";
import { DefaultResourceLoader } from "../src/core/resource-loader.js";

const tempDirs: string[] = [];

afterEach(() => {
	for (const dir of tempDirs.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
	delete process.env.TWIN_SPARROW_COMPUTER_USE_HEADLESS;
	delete process.env.PI_COMPUTER_USE_HEADLESS;
});

function rawLook(lookId: string, children: unknown[]) {
	return parseLookResponse({
		lookId,
		capturedAt: Date.now() / 1000,
		window: {
			windowId: 1,
			framePoints: { x: 0, y: 0, w: 800, h: 600 },
			scaleFactor: 1,
			isModal: false,
			role: "AXWindow",
			subrole: "AXStandardWindow",
		},
		outline: { ref: "window", role: "AXWindow", children },
		timings: {},
	});
}

describe("computer-use runtime", () => {
	test("evicts oldest immutable states and serializes same-resource live work", async () => {
		const states = new StateStore<{ label: string }>(2);
		const first = states.create("pid:1", 0, { label: "first" });
		states.create("pid:2", 0, { label: "second" });
		states.create("pid:3", 0, { label: "third" });
		expect(states.get(first.stateId)).toBeUndefined();

		const scheduler = new ResourceScheduler();
		let active = 0;
		let peak = 0;
		const work = async () => {
			active += 1;
			peak = Math.max(peak, active);
			await new Promise((resolve) => setTimeout(resolve, 25));
			active -= 1;
		};

		await Promise.all([
			scheduler.read("pid:1", work),
			scheduler.read("pid:2", work),
		]);
		expect(peak).toBe(2);

		active = 0;
		peak = 0;
		await Promise.all([
			scheduler.read("pid:3", work),
			scheduler.read("pid:3", work),
		]);
		expect(peak).toBe(1);

		await scheduler.write("pid:4", 0, async () => undefined);
		await expect(
			scheduler.readAt("pid:4", 0, async () => undefined),
		).rejects.toBeInstanceOf(StaleResourceStateError);
		await expect(
			scheduler.write("pid:4", 0, async () => undefined),
		).rejects.toBeInstanceOf(StaleResourceStateError);
		await scheduler.close();
	});

	test("preserves matched outline refs across successor states", () => {
		const baseLook = rawLook("look-1", [
			{ ref: "toolbar", role: "AXToolbar", title: "Toolbar" },
			{
				ref: "editor",
				role: "AXTextArea",
				value: "",
				canSetValue: true,
				isTextInput: true,
			},
		]);
		const nextLook = rawLook("look-2", [
			{ ref: "inserted", role: "AXStaticText", value: "Status" },
			{ ref: "toolbar", role: "AXToolbar", title: "Toolbar" },
			{
				ref: "editor",
				role: "AXTextArea",
				value: "hello",
				canSetValue: true,
				isTextInput: true,
			},
		]);
		stabilizeRefs(baseLook.parsedOutline, nextLook.parsedOutline);
		expect(nextLook.parsedOutline?.wireRefToRef.get("editor")).toBe(
			baseLook.parsedOutline?.wireRefToRef.get("editor"),
		);
		const successorDiff = changesBetween(
			baseLook.parsedOutline!,
			nextLook.parsedOutline!,
		);
		expect(successorDiff.useFullView).toBe(false);
		expect(
			successorDiff.changes.some(
				(change) =>
					change.type === "updated" &&
					change.ref === baseLook.parsedOutline?.wireRefToRef.get("editor") &&
					change.fields?.value === "hello",
			),
		).toBe(true);
	});
});

describe("computer-use host seam", () => {
	test("reads Twin-Sparrow config paths and env aliases", () => {
		const root = mkdtempSync(join(tmpdir(), "cu-config-"));
		tempDirs.push(root);
		const previousAgentDir = process.env[ENV_AGENT_DIR];
		process.env[ENV_AGENT_DIR] = root;
		try {
			mkdirSync(join(root, "extensions"));
			writeFileSync(
				join(root, "extensions", "computer-use.json"),
				JSON.stringify({ browser_use: false }),
			);
			mkdirSync(join(root, ".twin-sparrow"));
			writeFileSync(
				join(root, ".twin-sparrow", "computer-use.json"),
				JSON.stringify({ cursor_overlay: false }),
			);
			process.env.TWIN_SPARROW_COMPUTER_USE_HEADLESS = "1";
			process.env.PI_COMPUTER_USE_HEADLESS = "0";
			const loaded = loadComputerUseConfig(root);
			expect(loaded.config.browser_use).toBe(false);
			expect(loaded.config.cursor_overlay).toBe(false);
			expect(loaded.config.headless).toBe(true);
			expect(
				loaded.sources.some((source) =>
					source.path.endsWith("extensions/computer-use.json"),
				),
			).toBe(true);
			expect(
				loaded.sources.some((source) =>
					source.path.endsWith(".twin-sparrow/computer-use.json"),
				),
			).toBe(true);
			expect(formatComputerUseDiagnostic()).toContain("headless: enabled");
		} finally {
			if (previousAgentDir === undefined) delete process.env[ENV_AGENT_DIR];
			else process.env[ENV_AGENT_DIR] = previousAgentDir;
		}
	});

	test("registers computer-use tools and ships the in-package skill", async () => {
		const root = mkdtempSync(join(tmpdir(), "cu-ext-"));
		tempDirs.push(root);
		const loader = new DefaultResourceLoader({
			cwd: root,
			agentDir: root,
			noExtensions: true,
			noPromptTemplates: true,
			noThemes: true,
			noSkills: true,
		});
		await loader.reload();
		const toolNames = loader
			.getExtensions()
			.extensions.flatMap((extension) => [...extension.tools.keys()]);
		expect(toolNames).toEqual(expect.arrayContaining([...AGENT_TOOL_NAMES]));
		expect(loader.getExtensions().extensions.some((extension) =>
			extension.commands.has("computer-use"),
		)).toBe(true);

		const skillDir = getComputerUseSkillDir();
		expect(existsSync(join(skillDir, "SKILL.md"))).toBe(true);
		loader.extendResources({
			skillPaths: [
				{
					path: skillDir,
					metadata: {
						source: "test",
						scope: "temporary",
						origin: "top-level",
					},
				},
			],
		});
		expect(
			loader.getSkills().skills.map((skill) => skill.name),
		).toContain("twin-sparrow-computer-use");
	});

	test("discovers project extensions from .twin-sparrow/extensions", async () => {
		const root = mkdtempSync(join(tmpdir(), "cu-discover-"));
		tempDirs.push(root);
		const extDir = join(root, ".twin-sparrow", "extensions");
		mkdirSync(extDir, { recursive: true });
		writeFileSync(
			join(extDir, "probe.ts"),
			`export default function probe(pi) { pi.registerCommand("probe-ext", { description: "probe", handler: async () => {} }); }\n`,
		);
		const result = await discoverAndLoadExtensions([], root, root);
		expect(
			result.extensions.some((extension) => extension.commands.has("probe-ext")),
		).toBe(true);
	});

	test("resources_discover points at the packaged skill", async () => {
		const runtime = createExtensionRuntime();
		const extension = await loadExtensionFromFactory(
			computerUseExtension,
			process.cwd(),
			createEventBus(),
			runtime,
			"<inline:computer-use>",
		);
		const handlers = extension.handlers.get("resources_discover") ?? [];
		expect(handlers.length).toBeGreaterThan(0);
		const result = await handlers[0]!({}, {} as never);
		expect(result).toEqual({
			skillPaths: [getComputerUseSkillDir()],
		});
	});
});
