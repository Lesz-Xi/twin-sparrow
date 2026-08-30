import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { resolveSkillCommand } from "../src/core/skill-command-resolver.js";
import { SkillInvocationMessageComponent } from "../src/modes/interactive/components/skill-invocation-message.js";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.js";
import {
	getMarkdownTheme,
	initTheme,
} from "../src/modes/interactive/theme/theme.js";

beforeAll(() => {
	initTheme("dark", true);
});

describe("InteractiveMode skill command handling", () => {
	test("dispatches /plan:max through the resolved skill prompt", async () => {
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: false,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(() => "<expanded-plan-prompt>"),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/plan:max define the route registry",
		);

		expect(handled).toBe(true);
		expect(fakeThis.buildResolvedSkillPrompt).toHaveBeenCalled();
		expect(fakeThis.session.prompt).toHaveBeenCalledWith(
			"<expanded-plan-prompt>",
			{
				images: undefined,
				contextMessages: undefined,
			},
		);
		expect(fakeThis.renderSkillCommandExplanation).not.toHaveBeenCalled();
	});

	test("dispatches inline chained commands through the composed skill prompt", async () => {
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: false,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(() => "<expanded-chain-prompt>"),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/represent /fpt https://example.com/video",
		);

		expect(handled).toBe(true);
		expect(fakeThis.buildResolvedSkillPrompt).toHaveBeenCalled();
		expect(fakeThis.session.prompt).toHaveBeenCalledWith(
			"<expanded-chain-prompt>",
			{
				images: undefined,
				contextMessages: undefined,
			},
		);
		expect(fakeThis.renderSkillCommandExplanation).not.toHaveBeenCalled();
	});

	test("preserves pending composer image chips when dispatching a skill command", async () => {
		const pendingImages = [
			{ type: "image" as const, mimeType: "image/png", data: "abc" },
		];
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: false,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(() => "<expanded-plan-prompt>"),
			takeComposerImageSubmission: vi.fn(() => ({
				images: pendingImages,
				chipIndexes: [1],
			})),
			prepareSubmittedInput: vi.fn(
				async (
					text: string,
					images: typeof pendingImages | undefined,
					chipIndexes: readonly number[] | undefined,
				) => ({
					text,
					images,
					chipIndexes,
				}),
			),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/plan [Image #1] inspect this",
		);

		expect(handled).toBe(true);
		expect(fakeThis.takeComposerImageSubmission).toHaveBeenCalled();
		expect(fakeThis.prepareSubmittedInput).toHaveBeenCalledWith(
			"[Image #1] inspect this",
			pendingImages,
			[1],
		);
		expect(fakeThis.session.prompt).toHaveBeenCalledWith(
			"<expanded-plan-prompt>",
			{ images: pendingImages },
		);
	});

	test("renders /why-this without executing a prompt", async () => {
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: false,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/why-this ship",
		);

		expect(handled).toBe(true);
		expect(fakeThis.renderSkillCommandExplanation).toHaveBeenCalled();
		expect(fakeThis.session.prompt).not.toHaveBeenCalled();
	});

	test("routes /computer-use with no args to the extension diagnostic", async () => {
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: false,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/computer-use",
		);

		expect(handled).toBe(true);
		expect(fakeThis.showWarning).not.toHaveBeenCalled();
		expect(fakeThis.buildResolvedSkillPrompt).not.toHaveBeenCalled();
		expect(fakeThis.session.prompt).toHaveBeenCalledWith("/computer-use");
	});

	test("renders constructor-contract details in /why-this output", () => {
		type Renderable = { render: (width: number) => string[] };
		const isRenderable = (value: unknown): value is Renderable =>
			typeof value === "object" &&
			value !== null &&
			"render" in value &&
			typeof value.render === "function";
		const children: unknown[] = [];
		const fakeThis = {
			chatContainer: {
				addChild: (child: unknown) => children.push(child),
			},
			ui: {
				requestRender: vi.fn(),
			},
			getMarkdownThemeWithSettings: () => getMarkdownTheme(),
			formatMarkdownListItems: undefined as
				| ((items: readonly string[]) => string[])
				| undefined,
			formatConstructorContractMarkdown: undefined as
				| ((
						contract: ReturnType<
							typeof resolveSkillCommand
						>["constructorContract"],
				  ) => string[])
				| undefined,
		};
		fakeThis.formatMarkdownListItems = Reflect.get(
			InteractiveMode.prototype,
			"formatMarkdownListItems",
		) as typeof fakeThis.formatMarkdownListItems;
		fakeThis.formatConstructorContractMarkdown = Reflect.get(
			InteractiveMode.prototype,
			"formatConstructorContractMarkdown",
		) as typeof fakeThis.formatConstructorContractMarkdown;
		const renderSkillCommandExplanation = Reflect.get(
			InteractiveMode.prototype,
			"renderSkillCommandExplanation",
		) as (
			this: typeof fakeThis,
			rawInput: string,
			resolution: ReturnType<typeof resolveSkillCommand>,
		) => void;

		renderSkillCommandExplanation.call(
			fakeThis,
			"/why-this ship",
			resolveSkillCommand("/why-this ship"),
		);

		const rendered = children
			.filter(isRenderable)
			.flatMap((child) => child.render(120))
			.join("\n");
		expect(rendered).toContain("Expected transformations");
		expect(rendered).toContain(
			"move from known constraints to a concrete implementation path",
		);
		expect(rendered).toContain("Scale anchors");
		expect(rendered).toContain("runtime-output");
		expect(rendered).toContain("Verification signals");
		expect(rendered).toContain("focused verification is identified");
		expect(rendered).toContain("Refusal boundary");
		expect(rendered).toContain("ship changes without appropriate verification");
	});

	test("loads a user-only skill through explicit /plan and injects phase TODO ledger requirements", () => {
		const tempDir = mkdtempSync(join(tmpdir(), "plan-skill-"));
		const skillFile = join(tempDir, "SKILL.md");
		writeFileSync(
			skillFile,
			[
				"---",
				"name: oppus-reasoning-contract",
				"description: Plan with disciplined reasoning.",
				"---",
				"# Oppus Reasoning Contract",
				"Classify assumptions before planning.",
			].join("\n"),
		);

		try {
			const fakeThis = {
				buildCommandFamilyStepPrompt: undefined as
					| ((
							step: ReturnType<
								typeof resolveSkillCommand
							>["executionSteps"][number],
							subject: string,
					  ) => string)
					| undefined,
				buildPlanPhaseLedgerInstruction: undefined as
					| ((resolution: ReturnType<typeof resolveSkillCommand>) => string)
					| undefined,
				validateResolvedSkillCommandRoute: undefined as
					| ((
							resolution: ReturnType<typeof resolveSkillCommand>,
							availableSkills: ReadonlyMap<string, unknown>,
					  ) => void)
					| undefined,
				resolveTwinMode: undefined as
					| ((mode: string | undefined) => "default" | "explore" | "act")
					| undefined,
				session: {
					resourceLoader: {
						getSkills: () => ({
							skills: [
								{
									name: "oppus-reasoning-contract",
									description: "Plan with disciplined reasoning.",
									filePath: skillFile,
									baseDir: tempDir,
									sourceInfo: {
										source: "local",
										baseDir: tempDir,
										path: skillFile,
									},
									disableModelInvocation: true,
								},
							],
							diagnostics: [],
						}),
					},
				},
			};
			const buildCommandFamilyStepPrompt = Reflect.get(
				InteractiveMode.prototype,
				"buildCommandFamilyStepPrompt",
			) as typeof fakeThis.buildCommandFamilyStepPrompt;
			const buildPlanPhaseLedgerInstruction = Reflect.get(
				InteractiveMode.prototype,
				"buildPlanPhaseLedgerInstruction",
			) as typeof fakeThis.buildPlanPhaseLedgerInstruction;
			const resolveTwinMode = Reflect.get(
				InteractiveMode.prototype,
				"resolveTwinMode",
			) as typeof fakeThis.resolveTwinMode;
			const validateResolvedSkillCommandRoute = Reflect.get(
				InteractiveMode.prototype,
				"validateResolvedSkillCommandRoute",
			) as typeof fakeThis.validateResolvedSkillCommandRoute;
			const buildResolvedSkillPrompt = Reflect.get(
				InteractiveMode.prototype,
				"buildResolvedSkillPrompt",
			) as (
				this: typeof fakeThis,
				resolution: ReturnType<typeof resolveSkillCommand>,
				subject: string,
			) => string;
			fakeThis.buildCommandFamilyStepPrompt = buildCommandFamilyStepPrompt;
			fakeThis.buildPlanPhaseLedgerInstruction =
				buildPlanPhaseLedgerInstruction;
			fakeThis.validateResolvedSkillCommandRoute =
				validateResolvedSkillCommandRoute;
			fakeThis.resolveTwinMode = resolveTwinMode;

			const prompt = buildResolvedSkillPrompt.call(
				fakeThis,
				resolveSkillCommand("/plan"),
				"Build the bridge",
			);

			expect(prompt).toContain("## /plan phase ledger requirement");
			expect(prompt).toContain("## Phase TODO Ledger");
			expect(prompt).toContain("- `[x]` means the phase is done.");
			expect(prompt).toContain(
				"Place `## Phase TODO Ledger` near the top of the plan",
			);
			expect(prompt).toContain("Build the bridge");
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});

	test("renders fused skill and command-family execution steps into one prompt", () => {
		const tempDir = mkdtempSync(join(tmpdir(), "fuse-skill-"));
		const skillFile = join(tempDir, "SKILL.md");
		writeFileSync(
			skillFile,
			[
				"---",
				"name: youtube-transcript",
				"description: Fetch YouTube transcripts.",
				"---",
				"# YouTube Transcript",
				"Fetch the transcript before downstream analysis.",
			].join("\n"),
		);

		try {
			const fakeThis = {
				buildCommandFamilyStepPrompt: undefined as
					| ((
							step: ReturnType<
								typeof resolveSkillCommand
							>["executionSteps"][number],
							subject: string,
					  ) => string)
					| undefined,
				buildPlanPhaseLedgerInstruction: undefined as
					| ((resolution: ReturnType<typeof resolveSkillCommand>) => string)
					| undefined,
				validateResolvedSkillCommandRoute: undefined as
					| ((
							resolution: ReturnType<typeof resolveSkillCommand>,
							availableSkills: ReadonlyMap<string, unknown>,
					  ) => void)
					| undefined,
				resolveTwinMode: undefined as
					| ((mode: string | undefined) => "default" | "explore" | "act")
					| undefined,
				session: {
					resourceLoader: {
						getSkills: () => ({
							skills: [
								{
									name: "youtube-transcript",
									description: "Fetch YouTube transcripts.",
									filePath: skillFile,
									baseDir: tempDir,
									sourceInfo: {
										source: "local",
										baseDir: tempDir,
										path: skillFile,
									},
									disableModelInvocation: false,
								},
							],
							diagnostics: [],
						}),
					},
				},
			};
			const buildCommandFamilyStepPrompt = Reflect.get(
				InteractiveMode.prototype,
				"buildCommandFamilyStepPrompt",
			) as typeof fakeThis.buildCommandFamilyStepPrompt;
			const resolveTwinMode = Reflect.get(
				InteractiveMode.prototype,
				"resolveTwinMode",
			) as typeof fakeThis.resolveTwinMode;
			const validateResolvedSkillCommandRoute = Reflect.get(
				InteractiveMode.prototype,
				"validateResolvedSkillCommandRoute",
			) as typeof fakeThis.validateResolvedSkillCommandRoute;
			const buildPlanPhaseLedgerInstruction = Reflect.get(
				InteractiveMode.prototype,
				"buildPlanPhaseLedgerInstruction",
			) as typeof fakeThis.buildPlanPhaseLedgerInstruction;
			const buildResolvedSkillPrompt = Reflect.get(
				InteractiveMode.prototype,
				"buildResolvedSkillPrompt",
			) as (
				this: typeof fakeThis,
				resolution: ReturnType<typeof resolveSkillCommand>,
				subject: string,
			) => string;
			fakeThis.buildCommandFamilyStepPrompt = buildCommandFamilyStepPrompt;
			fakeThis.buildPlanPhaseLedgerInstruction =
				buildPlanPhaseLedgerInstruction;
			fakeThis.validateResolvedSkillCommandRoute =
				validateResolvedSkillCommandRoute;
			fakeThis.resolveTwinMode = resolveTwinMode;

			const prompt = buildResolvedSkillPrompt.call(
				fakeThis,
				resolveSkillCommand("/fuse yt-transcript+twin"),
				"https://youtu.be/example",
			);

			expect(prompt).toContain("# YouTube Transcript");
			expect(prompt).toContain('<command kind="twin">');
			expect(prompt).toContain("## Solaris");
			expect(prompt).toContain("Subject:\nhttps://youtu.be/example");
		} finally {
			rmSync(tempDir, { recursive: true, force: true });
		}
	});

	test("renders clone-site command-family route without requiring a loaded skill", () => {
		const fakeThis = {
			buildCommandFamilyStepPrompt: undefined as
				| ((
						step: ReturnType<
							typeof resolveSkillCommand
						>["executionSteps"][number],
						subject: string,
				  ) => string)
				| undefined,
			buildPlanPhaseLedgerInstruction: undefined as
				| ((resolution: ReturnType<typeof resolveSkillCommand>) => string)
				| undefined,
			validateResolvedSkillCommandRoute: undefined as
				| ((
						resolution: ReturnType<typeof resolveSkillCommand>,
						availableSkills: ReadonlyMap<string, unknown>,
				  ) => void)
				| undefined,
			resolveTwinMode: undefined as
				| ((mode: string | undefined) => "default" | "explore" | "act")
				| undefined,
			session: {
				resourceLoader: {
					getSkills: () => ({
						skills: [],
						diagnostics: [],
					}),
				},
			},
		};
		const buildCommandFamilyStepPrompt = Reflect.get(
			InteractiveMode.prototype,
			"buildCommandFamilyStepPrompt",
		) as typeof fakeThis.buildCommandFamilyStepPrompt;
		const resolveTwinMode = Reflect.get(
			InteractiveMode.prototype,
			"resolveTwinMode",
		) as typeof fakeThis.resolveTwinMode;
		const validateResolvedSkillCommandRoute = Reflect.get(
			InteractiveMode.prototype,
			"validateResolvedSkillCommandRoute",
		) as typeof fakeThis.validateResolvedSkillCommandRoute;
		const buildPlanPhaseLedgerInstruction = Reflect.get(
			InteractiveMode.prototype,
			"buildPlanPhaseLedgerInstruction",
		) as typeof fakeThis.buildPlanPhaseLedgerInstruction;
		const buildResolvedSkillPrompt = Reflect.get(
			InteractiveMode.prototype,
			"buildResolvedSkillPrompt",
		) as (
			this: typeof fakeThis,
			resolution: ReturnType<typeof resolveSkillCommand>,
			subject: string,
		) => string;
		fakeThis.buildCommandFamilyStepPrompt = buildCommandFamilyStepPrompt;
		fakeThis.buildPlanPhaseLedgerInstruction = buildPlanPhaseLedgerInstruction;
		fakeThis.validateResolvedSkillCommandRoute =
			validateResolvedSkillCommandRoute;
		fakeThis.resolveTwinMode = resolveTwinMode;

		const prompt = buildResolvedSkillPrompt.call(
			fakeThis,
			resolveSkillCommand("/clone-site"),
			"https://example.com",
		);

		expect(prompt).toContain('<command kind="clone-site">');
		expect(prompt).toContain(
			"External workspace: /Users/lesz/Documents/clone-site",
		);
		expect(prompt).toContain(
			"Do not claim the tool can clone any site perfectly.",
		);
		expect(prompt).toContain("Subject:\nhttps://example.com");
	});

	test("routes fused crucible commands through /crucible with the expanded task body", async () => {
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: false,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(() => "<expanded-task-body>"),
			buildResolvedCrucibleCommand: vi.fn(
				() => "/crucible <expanded-task-body>",
			),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/fuse ship-safe+crucible harden the pass",
		);

		expect(handled).toBe(true);
		expect(fakeThis.buildResolvedCrucibleCommand).toHaveBeenCalled();
		expect(fakeThis.session.prompt).toHaveBeenCalledWith(
			"/crucible <expanded-task-body>",
			{
				images: undefined,
				contextMessages: undefined,
			},
		);
	});

	test("preserves direct /crucible execution semantics", async () => {
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: false,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(),
			buildResolvedCrucibleCommand: vi.fn(),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/crucible verify the sandbox loop",
		);

		expect(handled).toBe(true);
		expect(fakeThis.session.prompt).toHaveBeenCalledWith(
			"/crucible verify the sandbox loop",
			{
				images: undefined,
				contextMessages: undefined,
			},
		);
		expect(fakeThis.buildResolvedCrucibleCommand).not.toHaveBeenCalled();
	});

	test("guards against compaction before running a skill command", async () => {
		const fakeThis = {
			session: {
				isStreaming: false,
				isCompacting: true,
				prompt: vi.fn().mockResolvedValue(undefined),
			},
			editor: {
				setText: vi.fn(),
				addToHistory: vi.fn(),
			},
			showWarning: vi.fn(),
			showError: vi.fn(),
			noteUserTurnText: vi.fn(),
			renderSkillCommandExplanation: vi.fn(),
			buildResolvedSkillPrompt: vi.fn(),
			buildResolvedCrucibleCommand: vi.fn(),
		};

		const tryHandleSkillCommandInput = Reflect.get(
			InteractiveMode.prototype,
			"tryHandleSkillCommandInput",
		) as (this: typeof fakeThis, text: string) => Promise<boolean>;

		const handled = await tryHandleSkillCommandInput.call(
			fakeThis,
			"/review audit the command routing",
		);

		expect(handled).toBe(true);
		expect(fakeThis.showWarning).toHaveBeenCalledWith(
			"Wait for compaction to finish before running /review.",
		);
		expect(fakeThis.session.prompt).not.toHaveBeenCalled();
	});

	test("renders skill invocation messages collapsed even when tool expansion is enabled", () => {
		const setExpandedSpy = vi.spyOn(
			SkillInvocationMessageComponent.prototype,
			"setExpanded",
		);
		const fakeThis = {
			chatContainer: {
				addChild: vi.fn(),
			},
			editor: {
				addToHistory: vi.fn(),
			},
			toolOutputExpanded: true,
			hideThinkingBlock: false,
			hiddenThinkingLabel: "Thinking...",
			session: {
				extensionRunner: undefined,
			},
			getUserMessageText: (message: {
				content: Array<{ type: string; text: string }>;
			}) => message.content.map((block) => block.text).join(""),
			getMarkdownThemeWithSettings: () => ({}),
		};

		const addMessageToChat = Reflect.get(
			InteractiveMode.prototype,
			"addMessageToChat",
		) as (
			this: typeof fakeThis,
			message: {
				role: "user";
				content: Array<{ type: "text"; text: string }>;
			},
		) => void;

		addMessageToChat.call(fakeThis, {
			role: "user",
			content: [
				{
					type: "text",
					text: '<skill name="oppus-reasoning-contract" location="/tmp/oppus">\nLong skill body\n</skill>',
				},
			],
		});

		expect(setExpandedSpy).not.toHaveBeenCalled();
		setExpandedSpy.mockRestore();
	});

	test("toggles skill invocation payloads from collapsed to full context", () => {
		const component = new SkillInvocationMessageComponent({
			name: "oppus-reasoning-contract",
			location: "/tmp/oppus",
			content: "Long skill body",
			userMessage: undefined,
		});

		// Current contract: craft-mark instrument row (✦ name · state) — the
		// [skill] debug tag was retired with the instrument redesign.
		const collapsed = component.render(120).join("\n");
		expect(collapsed).toContain("✦");
		expect(collapsed).toContain("oppus-reasoning-contract");
		expect(collapsed).toContain("collapsed");
		expect(collapsed).not.toContain("Long skill body");

		component.setExpanded(true);

		const expanded = component.render(120).join("\n");
		expect(expanded).toContain("✦");
		expect(expanded).toContain("oppus-reasoning-contract");
		expect(expanded).toContain("expanded");
		expect(expanded).toContain("location: /tmp/oppus");
		expect(expanded).toContain("Long skill body");
	});
});
