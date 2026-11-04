import { mkdtemp, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AgentMessage } from "@twin-sparrow/agent";
import { fauxAssistantMessage, fauxToolCall } from "@twin-sparrow/ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR, getPackageDir } from "../src/config.js";
import { NativeArtifactStore } from "../src/core/native-artifacts/store.js";
import { DefaultResourceLoader } from "../src/core/resource-loader.js";
import { createAgentSession } from "../src/core/sdk.js";
import { SettingsManager } from "../src/core/settings-manager.js";
import {
	parseSkillCommandChain,
	resolveSkillCommand,
} from "../src/core/skill-command-resolver.js";
import { loadSkillsFromDir } from "../src/core/skills.js";
import {
	BUILTIN_SLASH_COMMANDS,
	isShownInSlashPalette,
} from "../src/core/slash-commands.js";
import { createArtifactTool } from "../src/core/tools/artifact.js";
import {
	createAllTools,
	createCodingTools,
	createReadOnlyTools,
	getDefaultActiveToolNames,
} from "../src/core/tools/index.js";
import { ContextAperture } from "../src/modes/interactive/components/context-aperture.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	createHarness,
	getMessageText,
	type Harness,
} from "./suite/harness.js";
import { createTestResourceLoader } from "./utilities.js";

let root: string;
const harnesses: Harness[] = [];
beforeEach(async () => {
	root = await realpath(
		await mkdtemp(path.join(os.tmpdir(), "native-runtime-")),
	);
	vi.stubEnv(ENV_AGENT_DIR, path.join(root, "agent"));
});
afterEach(async () => {
	for (const harness of harnesses.splice(0)) harness.cleanup();
	vi.unstubAllEnvs();
	await rm(root, { recursive: true, force: true });
});

describe("native artifact runtime and authored skill", () => {
	it("is registered in default/SDK factories and denies mutation in read-only factories", async () => {
		expect(getDefaultActiveToolNames({})).toContain("artifact");
		expect(createCodingTools(root).map((t) => t.name)).toContain("artifact");
		expect(createAllTools(root).artifact.name).toBe("artifact");
		const readonly = createReadOnlyTools(root).find(
			(tool) => tool.name === "artifact",
		);
		expect(readonly).toBeDefined();
		await expect(
			readonly?.execute("blocked", {
				action: "create",
				title: "No",
				source: "<h1>No</h1>",
			}),
		).rejects.toThrow("read-only");
	});
	it("preserves read-only native tools through SDK construction and reload", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		const { session } = await createAgentSession({
			cwd: harness.tempDir,
			agentDir: path.join(root, "sdk-agent"),
			resourceLoader: createTestResourceLoader(),
			settingsManager: harness.settingsManager,
			authStorage: harness.authStorage,
			model: harness.getModel(),
			sessionManager: harness.sessionManager,
			tools: createReadOnlyTools(harness.tempDir),
		});
		try {
			for (const reload of [false, true]) {
				if (reload) await session.reload();
				harness.setResponses([
					fauxAssistantMessage(
						fauxToolCall("artifact", {
							action: "create",
							title: "Must not save",
							source: "<p>denied</p>",
						}),
						{ stopReason: "toolUse" },
					),
					fauxAssistantMessage("Read-only response"),
				]);
				await session.prompt("Read-only request");
				expect(
					session.messages
						.filter((message) => message.role === "toolResult")
						.map(getMessageText)
						.join("\n"),
				).toContain("read-only");
				expect((await session.nativeArtifacts.list()).entries).toHaveLength(0);
			}
		} finally {
			session.dispose();
		}
	});
	it("binds an SDK-supplied native store while retaining actual session provenance", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		const store = new NativeArtifactStore(path.join(root, "sdk-custom-store"));
		const { session } = await createAgentSession({
			cwd: harness.tempDir,
			agentDir: path.join(root, "sdk-agent"),
			resourceLoader: createTestResourceLoader(),
			settingsManager: harness.settingsManager,
			authStorage: harness.authStorage,
			model: harness.getModel(),
			sessionManager: harness.sessionManager,
			tools: [
				createArtifactTool(harness.tempDir, {
					store,
					origin: () => ({ sessionId: "not-runtime", entryId: null }),
				}),
			],
		});
		try {
			harness.setResponses([
				fauxAssistantMessage(
					fauxToolCall("artifact", {
						action: "create",
						title: "Custom store",
						source: "<p>kept</p>",
					}),
					{ stopReason: "toolUse" },
				),
				fauxAssistantMessage("Saved"),
			]);
			await session.prompt("Create a native study");
			expect(session.nativeArtifacts).toBe(store);
			const listing = await store.list();
			expect(listing.entries).toHaveLength(1);
			expect(listing.entries[0].origin.sessionId).toBe(
				session.sessionManager.getSessionId(),
			);
		} finally {
			session.dispose();
		}
	});
	it("creates and revises through real AgentSession dispatch with synthetic provider responses", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		const accepted = vi.fn(() => {
			expect(harness.session.messages.at(-1)).toMatchObject({ role: "user" });
		});
		harness.setResponses([
			fauxAssistantMessage(
				fauxToolCall("artifact", {
					action: "create",
					title: "Runtime study",
					source: "<h1>Original</h1>",
				}),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage("Saved native source, not executed."),
		]);
		await harness.session.prompt("Create a native artifact", {
			onAccepted: accepted,
		});
		expect(accepted).toHaveBeenCalledOnce();
		const listing = await harness.session.nativeArtifacts.list();
		expect(listing.entries).toHaveLength(1);
		const artifact = listing.entries[0];
		expect(artifact.origin.sessionId).toBe(
			harness.sessionManager.getSessionId(),
		);
		expect(artifact.project).toBe(await realpath(harness.tempDir));
		const first = await harness.session.nativeArtifacts.read(artifact.id);
		harness.setResponses([
			fauxAssistantMessage(
				fauxToolCall("artifact", {
					action: "revise",
					artifactId: artifact.id,
					expectedRevision: first.revision.id,
					source: "<h1>Changed</h1>",
				}),
				{ stopReason: "toolUse" },
			),
			fauxAssistantMessage("Revised native source."),
		]);
		await harness.session.prompt("Revise that artifact");
		expect(
			(await harness.session.nativeArtifacts.read(artifact.id)).source,
		).toBe("<h1>Changed</h1>");
		expect(
			(
				await harness.session.nativeArtifacts.read(
					artifact.id,
					first.revision.id,
				)
			).source,
		).toBe("<h1>Original</h1>");
		expect(harness.session.getCurrentCodeArtifactState()).toBeUndefined();
		const aperture = new ContextAperture({
			cwd: () => harness.tempDir,
			nativeArtifactStore: harness.session.nativeArtifacts,
			invalidate: vi.fn(),
			shortcut: () => "F6",
			working: () => false,
			compacting: () => false,
			model: vi.fn(),
			reasoning: vi.fn(),
			send: vi.fn(),
		});
		await aperture.stageArtifact({
			artifactId: artifact.id,
			revisionId: first.revision.id,
			digest: first.revision.digest,
		});
		type Prepared = {
			text: string;
			contextMessages?: AgentMessage[];
			contextSubmission?: { accept(): void; reject(): void };
		};
		const mode = Object.assign(Object.create(InteractiveMode.prototype), {
			contextAperture: aperture,
			prepareSubmittedInput: async (text: string) => ({ text }),
			runtimeHost: { session: harness.session },
			editor: { getText: () => "", setText: vi.fn() },
		}) as {
			prepareComposerSubmittedInput(text: string): Promise<Prepared>;
			submitPreparedInput(input: Prepared): Promise<void>;
		};
		let checked = false;
		harness.setResponses([
			(context) => {
				const sourceMessage = context.messages
					.map(getMessageText)
					.find((text) =>
						text.includes("Explicitly admitted local source snapshots."),
					);
				expect(sourceMessage).toBeDefined();
				const line = sourceMessage
					?.split("\n")
					.find((value) => value.startsWith('[{"path"'));
				const admitted: unknown = JSON.parse(line ?? "null");
				expect(admitted).toMatchObject([
					{
						sourceType: "native-artifact",
						artifact: {
							artifactId: artifact.id,
							revisionId: first.revision.id,
						},
						sha256: first.revision.digest,
						content: "<h1>Original</h1>",
					},
				]);
				checked = true;
				return fauxAssistantMessage("I received the selected source revision.");
			},
		]);
		const prepared = await mode.prepareComposerSubmittedInput(
			"Compare the original",
		);
		await mode.submitPreparedInput(prepared);
		expect(harness.session.messages.at(-1)).toMatchObject({
			role: "assistant",
			stopReason: "stop",
		});
		expect(checked).toBe(true);
		expect(aperture.sourceCount).toBe(0);
	});
	it("accepts a sealed follow-up queue payload once, before the active provider finishes", async () => {
		const harness = await createHarness();
		harnesses.push(harness);
		let release = () => {};
		const barrier = new Promise<void>((resolve) => {
			release = resolve;
		});
		let waiting = false;
		let received = false;
		harness.setResponses([
			async () => {
				waiting = true;
				await barrier;
				return fauxAssistantMessage("First response");
			},
			(context) => {
				received = context.messages
					.map(getMessageText)
					.some((text) => text.includes("exact sealed source fixture"));
				return fauxAssistantMessage("Queued source received");
			},
		]);
		const active = harness.session.prompt("First prompt");
		try {
			await vi.waitFor(() => expect(waiting).toBe(true));
			const accepted = vi.fn();
			await harness.session.prompt("Use queued source", {
				streamingBehavior: "followUp",
				onAccepted: accepted,
				contextMessages: [
					{
						role: "custom",
						customType: "composer.context_sources",
						display: false,
						content: [{ type: "text", text: "exact sealed source fixture" }],
						timestamp: 0,
					},
				],
			});
			expect(accepted).toHaveBeenCalledOnce();
		} finally {
			release();
			await active;
		}
		expect(received).toBe(true);
	});
	it("does not signal acceptance when model authentication rejects the prompt", async () => {
		const harness = await createHarness({ withConfiguredAuth: false });
		harnesses.push(harness);
		const accepted = vi.fn();
		await expect(
			harness.session.prompt("Use an attached source", {
				onAccepted: accepted,
			}),
		).rejects.toThrow();
		expect(accepted).not.toHaveBeenCalled();
	});
	it("routes singular /artifact to the bundled skill and plural /artifacts to the shelf", async () => {
		const route = resolveSkillCommand("/artifact");
		expect(route.skillSequence).toEqual(["artifact"]);
		expect(parseSkillCommandChain("/artifact Make a study")?.subject).toBe(
			"Make a study",
		);
		expect(
			BUILTIN_SLASH_COMMANDS.find((c) => c.name === "artifacts"),
		).toBeDefined();
		expect(isShownInSlashPalette("artifacts")).toBe(true);
		const skill = loadSkillsFromDir({
			dir: path.join(getPackageDir(), "skills", "artifact"),
			source: "path",
		});
		expect(
			skill.skills.find((s) => s.name === "artifact")?.description,
		).toContain("native");
		const loader = new DefaultResourceLoader({
			cwd: root,
			agentDir: path.join(root, "agent"),
			settingsManager: SettingsManager.inMemory(),
			noExtensions: true,
		});
		await loader.reload();
		expect(
			loader.getSkills().skills.find((s) => s.name === "artifact")?.filePath,
		).toContain("skills/artifact/SKILL.md");
	});
});
