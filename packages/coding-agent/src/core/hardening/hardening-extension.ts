/**
 * HardeningExtension — Pi-Agent extension that wires the hardening subsystems.
 *
 * Registers three lifecycle hooks:
 *   before_agent_start → initialise TaskMemory, load SkillSlicers
 *   context            → inject HierarchyHeader + TaskMemory + SkillSlice
 *   turn_end           → update TaskMemory, write log entry
 *
 * Also registers a tool_result collector so file-path args are available
 * to the memory updater (ToolResultMessage at turn_end has no args field).
 *
 * Usage (as a Pi-Agent extension file):
 *   import { createHardeningExtension } from "./hardening-extension.js";
 *   export default createHardeningExtension();
 *
 * Usage with custom config:
 *   export default createHardeningExtension({ logLevel: "debug", maxSliceTokens: 600 });
 */

import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { getAgentDir } from "../../config.js";
import {
	ADMISSION_CREATIVE_LOOP_CUSTOM_TYPE,
	createAdmissionCreativeLoopSnapshot,
	createCreativeLoopSummaryFromNotebookCandidate,
	restoreAdmissionCreativeLoopSnapshot,
} from "../admission/index.js";
import { promoteCognitiveStateToCompanionMemory } from "../cognitive/cognitive-companion-promotion.js";
import type { CognitiveCore } from "../cognitive/cognitive-core.js";
import { createDefaultCognitiveCore } from "../cognitive/default-cognitive-core.js";
import type { CompanionOrientation } from "../companion/companion-context-packet.js";
import { routeAssistantCompanion } from "../companion/companion-routing.js";
import {
	CompanionStore,
	createCompanionContextPacketFromStore,
	formatCompanionContextPacket,
} from "../companion/index.js";
import type {
	BeforeAgentStartEvent,
	ContextEvent,
	ContextEventResult,
	ExtensionAPI,
	ExtensionContext,
	ExtensionFactory,
	SessionCompactEvent,
	ToolResultEvent,
	TurnEndEvent,
} from "../extensions/types.js";
import { KinshipContextProvider } from "../kinship-context-provider.js";
import {
	isProofObligationEvaluationDetails,
	PROOF_OBLIGATION_EVALUATION_CUSTOM_TYPE,
	type ProofObligationEvaluationDetails,
} from "../proof-obligations/index.js";
import { countTextTokens, enforceTokenBudget } from "./../token-budget.js";
import { looksLikeResearchSearch } from "../tools/research-search.js";
import { DEFAULT_RUNTIME_BUDGET_POLICY } from "./../tools/runtime-budget-policy.js";
import { findLastUserGoal, shouldPromoteTaskSignal } from "../working-state.js";
import {
	buildDecisionTraces,
	filterAttentionNeeded,
} from "./decision-delta.js";
import { HardeningLogger, NullLogger } from "./hardening-logger.js";
import {
	buildHierarchyHeader,
	buildMinimalHeader,
	validateHeaderBudget,
} from "./hierarchy-header.js";
import { scanJournalDir } from "./journal-corpus.js";
import {
	appendStructuredJournalEntry,
	type StructuredJournalNotebookCandidate,
} from "./journal-writer.js";
import { computeMemoryDelta, updateMemory } from "./memory-updater.js";
import { PersonaHeader } from "./persona-header.js";
import { generateReasoningPriorBlock } from "./premise-injector.js";
import { estimateTokens, SkillSlicer } from "./skill-slicer.js";
import { classifyStepForSkill } from "./step-classifier.js";
import {
	checkMemoryBudget,
	initTaskMemory,
	MAX_FACTS,
	MAX_ITEM_CHARS,
	MAX_OPEN_ITEMS,
	serializeMemory,
	truncateField,
	validateMemory,
} from "./task-memory.js";
import { extractReasoningPremises } from "./truth-engine.js";
import type {
	ClassifierContext,
	HardeningConfig,
	StepType,
	TaskMemory,
	TurnToolResult,
} from "./types.js";

// ============================================================================
// Default config
// ============================================================================

const DEFAULT_OVERLAY_BUDGETS = DEFAULT_RUNTIME_BUDGET_POLICY.overlays;

export const DEFAULT_HARDENING_CONFIG: HardeningConfig = {
	enabled: true,
	hierarchyHeader: true,
	skillSlice: true,
	memoryInjection: true,
	kinshipInjection: true,
	companionInjection: true,
	personaHeader: true,
	maxSliceTokens: 800,
	maxMemoryTokens: 500,
	memoryUpdateMode: "heuristic",
	logLevel: "info",
};

/**
 * Merge a partial config over the defaults.
 * Per-model overrides (modelOverrides) are applied at runtime, not here.
 */
export function resolveConfig(
	partial?: Partial<HardeningConfig>,
): HardeningConfig {
	return { ...DEFAULT_HARDENING_CONFIG, ...partial };
}

// ============================================================================
// Skill detection helpers
// ============================================================================

/**
 * Extract skill name+location pairs from the system prompt.
 * Skills appear in the format:
 *   <name>skill-name</name>
 *   <location>/path/to/SKILL.md</location>
 */
export function parseSkillsFromSystemPrompt(
	systemPrompt: string,
): Array<{ name: string; location: string }> {
	const skills: Array<{ name: string; location: string }> = [];

	// Match <skill> blocks containing <name> and <location>
	const skillBlockRe = /<skill>([\s\S]*?)<\/skill>/g;
	let blockMatch = skillBlockRe.exec(systemPrompt);

	while (blockMatch !== null) {
		const block = blockMatch[1];
		const nameMatch = block.match(/<name>([^<]+)<\/name>/);
		const locationMatch = block.match(/<location>([^<]+)<\/location>/);
		if (nameMatch && locationMatch) {
			skills.push({
				name: nameMatch[1].trim(),
				location: locationMatch[1].trim(),
			});
		}
		blockMatch = skillBlockRe.exec(systemPrompt);
	}

	return skills;
}

/**
 * Scan messages for a loaded skill block to determine which skill is active.
 * Returns the skill name of the most recently loaded skill, or null.
 *
 * Skill content is injected into messages via parseSkillBlock() in agent-session.ts:
 *   <skill name="expert-engineer" location="...">...</skill>
 */
export function detectActiveSkillFromMessages(
	messages: { role: string; content: unknown }[],
): string | null {
	const skillRe = /<skill name="([^"]+)"/;
	// Walk messages from newest to oldest to find the most recent skill load
	for (let i = messages.length - 1; i >= 0; i--) {
		const msg = messages[i];
		const text = contentToText(msg.content);
		const m = skillRe.exec(text);
		if (m) return m[1];
	}
	return null;
}

/**
 * Resolve the currently active skill slice for a step.
 * Centralises slice selection so persona/header/slice injection stay aligned
 * instead of each re-deriving the role independently like caffeinated raccoons.
 */
export function resolveActiveSkillSlice(
	slicer: SkillSlicer | undefined,
	stepType: StepType,
	maxSliceTokens: number,
	modelId?: string,
) {
	return slicer?.getSlice(stepType, maxSliceTokens, { modelId }) ?? null;
}

/**
 * Flatten a message content value to plain text for regex scanning.
 * Handles string content, TextContent arrays, and fallback JSON stringify.
 * Does NOT use JSON.stringify on arrays — that escapes quotes inside strings,
 * breaking <skill name="..."> regex patterns.
 */
function contentToText(content: unknown): string {
	if (typeof content === "string") return content;
	if (Array.isArray(content)) {
		return content
			.map((item) => {
				if (typeof item === "object" && item !== null && "text" in item) {
					return String((item as { text: unknown }).text);
				}
				return "";
			})
			.join("\n");
	}
	return "";
}

// ============================================================================
// Message builder
// ============================================================================

/**
 * Build a synthetic user message for injection.
 * Pi-Agent's ContextEvent accepts AgentMessage[] which includes UserMessage.
 */
function makeUserMessage(text: string): {
	role: "user";
	content: string;
	timestamp: number;
} {
	return { role: "user", content: text, timestamp: Date.now() };
}

export function preferredTaskMemoryPrompt(
	memory: Pick<
		TaskMemory,
		"currentObjective" | "originalGoal" | "recentCheckpoints"
	>,
): string {
	return (
		memory.recentCheckpoints.at(-1)?.nextMove ||
		memory.currentObjective ||
		memory.originalGoal
	);
}

function buildCognitiveInjection(
	cognitiveCore: CognitiveCore,
	userPrompt: string,
	workingState: ExtensionContext["getWorkingState"] extends () => infer T
		? T
		: never,
	taskMemory: TaskMemory,
): string | null {
	const state = cognitiveCore.buildState({
		userPrompt,
		workingState,
		taskMemory,
	});
	const rendered = cognitiveCore.renderResponse(state);
	const lines: string[] = [
		"━━━ COGNITIVE STATE SNAPSHOT (internal reasoning scaffold) ━━━",
		`Summary: ${rendered.summary}`,
	];

	if (rendered.findings.length > 0) {
		lines.push("Findings:");
		for (const finding of rendered.findings.slice(0, 4)) {
			lines.push(`- ${finding}`);
		}
	}

	if (state.uncertainties.length > 0) {
		lines.push("Uncertainties:");
		for (const uncertainty of state.uncertainties.slice(0, 3)) {
			const qualifier = uncertainty.blocking ? "blocking" : "non-blocking";
			lines.push(`- (${qualifier}) ${uncertainty.statement}`);
		}
	}

	if (state.options.length > 0) {
		lines.push("Options:");
		for (const option of state.options.slice(0, 3)) {
			const blocked =
				option.blockedBy.length > 0
					? ` | blocked by: ${option.blockedBy.join(", ")}`
					: "";
			lines.push(`- ${option.title} [${option.kind}]${blocked}`);
		}
	}

	if (rendered.nextStep) {
		lines.push(`Next Step: ${rendered.nextStep}`);
	}

	lines.push("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
	return lines.join("\n");
}

function findLatestUserPrompt(
	messages: readonly { role: string; content?: unknown }[],
	fallback: string,
): string {
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message.role !== "user") {
			continue;
		}
		const text = contentToText(message.content).trim();
		if (text) {
			return text;
		}
	}
	return fallback;
}

// ============================================================================
// Text extraction from assistant message
// ============================================================================

/**
 * Resolve the default journal directory path from the single vault resolver
 * (env-overridable via TWIN_SPARROW_CODING_AGENT_DIR).
 */
function defaultJournalDir(): string {
	return join(getAgentDir(), "memory", "journal");
}

function defaultCompanionRootDir(): string {
	return join(getAgentDir(), "companion", "memory");
}

export function enforceOverlayTokenBudget(
	text: string,
	maxTokens: number,
	label: string,
	modelId?: string,
): string {
	return enforceTokenBudget(text, maxTokens, {
		modelId,
		truncationNotice: `\n[${label} clipped to stay within ${maxTokens} tokens]`,
	});
}

export function buildCompanionInjection(
	cwd: string,
	config: Pick<HardeningConfig, "companionRootDir">,
	options: { orientation?: CompanionOrientation; rationale?: string } = {},
): string | null {
	const store = CompanionStore.forWorkspace(
		config.companionRootDir ?? defaultCompanionRootDir(),
		cwd,
	);
	const records = store.readObjects();
	const authorizations = store.readAuthorizations();
	if (records.length === 0 && authorizations.length === 0) {
		return null;
	}

	const packet = createCompanionContextPacketFromStore(store, {
		orientation: options.orientation ?? "blended",
		rationale: options.rationale,
		maxRetrieved: 5,
		includeSubjective: true,
	});

	return [
		"━━━ COMPANION CONTINUITY PACKET (read before responding) ━━━",
		...formatCompanionContextPacket(packet),
		'Voice: embody the orientation above — never "Solaris means…", "Atoman means…", or third-person self-branding.',
		"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
	].join("\n");
}

function resolveCompanionOrientationFromMessages(
	messages: readonly { role: string; content?: unknown }[],
	currentOrientation: CompanionOrientation = "blended",
): {
	orientation: CompanionOrientation;
	rationale: string;
} {
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message.role !== "user") {
			continue;
		}

		const text = contentToText(message.content).trim();
		if (!text) {
			continue;
		}

		const decision = routeAssistantCompanion(text, currentOrientation);
		const companionLabel =
			decision.orientation === "solaris"
				? "Solaris"
				: decision.orientation === "atoman"
					? "Atoman"
					: "Atoman & Solaris";
		const rationale = decision.preservedContinuity
			? decision.orientation === "blended"
				? "The latest Chief turn is low-signal within the current arc, so Atoman & Solaris remain jointly active by continuity."
				: `The latest Chief turn is low-signal within the current arc, so primary continuity stays with ${companionLabel}.`
			: decision.orientation === "blended"
				? "The latest Chief turn carries both companion poles, so Atoman & Solaris stay jointly active."
				: `The latest Chief turn routes primary continuity through ${companionLabel}.`;
		return { orientation: decision.orientation, rationale };
	}

	return {
		orientation: currentOrientation,
		rationale:
			currentOrientation === "blended"
				? "No recent Chief turn exposed a clear active pole, so wake-up continuity remains blended."
				: `No recent Chief turn exposed a new routing signal, so primary continuity remains with ${currentOrientation === "solaris" ? "Solaris" : "Atoman"}.`,
	};
}

function extractAssistantText(message: unknown): string {
	if (!message || typeof message !== "object") return "";
	const msg = message as Record<string, unknown>;
	if (msg.role !== "assistant") return "";

	const content = msg.content;
	if (!Array.isArray(content)) return "";

	return content
		.filter((c): c is { type: string; text: string } => {
			return (
				typeof c === "object" &&
				c !== null &&
				(c as { type: string }).type === "text"
			);
		})
		.map((c) => c.text)
		.join("\n");
}

function normalizeClaimText(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9\s]/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function memoryItemReferencesClaim(item: string, claimText: string): boolean {
	const normalizedItem = normalizeClaimText(item);
	const normalizedClaim = normalizeClaimText(claimText);
	if (normalizedItem.length < 12 || normalizedClaim.length < 12) {
		return false;
	}
	return (
		normalizedClaim.includes(normalizedItem) ||
		normalizedItem.includes(normalizedClaim)
	);
}

function buildClaimFactSummary(
	claim: ProofObligationEvaluationDetails,
): string {
	return truncateField(
		`Claim[${claim.status}/${claim.memoryScope}]: ${claim.text}`,
		MAX_ITEM_CHARS,
	);
}

function buildClaimOpenItemSummary(
	claim: ProofObligationEvaluationDetails,
): string {
	const qualifier =
		claim.blockedBy.length > 0
			? `blocked:${claim.blockedBy.join(",")}`
			: claim.unresolvedBy.length > 0
				? `unresolved:${claim.unresolvedBy.join(",")}`
				: "memory-gated";
	return truncateField(
		`Claim[${claim.status}] ${qualifier}: ${claim.text}`,
		MAX_ITEM_CHARS,
	);
}

export function collectProofObligationEvaluations(
	entries: ReadonlyArray<{
		type: string;
		customType?: string;
		details?: unknown;
	}>,
): ProofObligationEvaluationDetails[] {
	return entries.flatMap((entry) => {
		if (
			entry.type !== "custom_message" ||
			entry.customType !== PROOF_OBLIGATION_EVALUATION_CUSTOM_TYPE
		) {
			return [];
		}
		return isProofObligationEvaluationDetails(entry.details)
			? [entry.details]
			: [];
	});
}

export function reconcileMemoryWithProofObligationClaims(
	memory: TaskMemory,
	claims: readonly ProofObligationEvaluationDetails[],
): TaskMemory {
	if (claims.length === 0) {
		return memory;
	}

	const unresolvedClaims = claims.filter(
		(claim) =>
			claim.blockedBy.length > 0 ||
			claim.unresolvedBy.length > 0 ||
			!claim.memoryEligible,
	);
	const promotableClaims = claims.filter((claim) => claim.memoryEligible);
	const establishedFacts = memory.establishedFacts.filter(
		(fact) =>
			!unresolvedClaims.some((claim) =>
				memoryItemReferencesClaim(fact, claim.text),
			),
	);
	const openItems = memory.openItems.filter(
		(item) => !item.startsWith("Claim["),
	);

	for (const claim of promotableClaims) {
		const summary = buildClaimFactSummary(claim);
		if (!establishedFacts.includes(summary)) {
			establishedFacts.push(summary);
		}
	}
	for (const claim of unresolvedClaims) {
		const summary = buildClaimOpenItemSummary(claim);
		if (!openItems.includes(summary)) {
			openItems.push(summary);
		}
	}

	return {
		...memory,
		establishedFacts: establishedFacts.slice(-MAX_FACTS),
		openItems: openItems.slice(-MAX_OPEN_ITEMS),
	};
}

// ============================================================================
// Extension factory
// ============================================================================

/**
 * Create a Pi-Agent hardening extension with the given config.
 *
 * @param config - Partial config merged over DEFAULT_HARDENING_CONFIG.
 * @returns ExtensionFactory function for pi.registerExtension() or direct use.
 */
export function createHardeningExtension(
	config?: Partial<HardeningConfig>,
): ExtensionFactory {
	return (pi: ExtensionAPI): void => {
		const cfg = resolveConfig(config);

		if (!cfg.enabled) return;

		// ── Per-session state ─────────────────────────────────────────────
		let memory: TaskMemory | null = null;
		let slicers = new Map<string, SkillSlicer>(); // skill name → slicer
		let activeSkillName: string | null = null;
		let currentStepType: StepType = "unknown";
		let logger: HardeningLogger = new NullLogger();
		let persona: PersonaHeader | null = null;
		let kinshipProvider: KinshipContextProvider | null = null;
		let compactionJustRan = false;
		let lastToolErrored = false;
		let sessionStartedAt = new Date().toISOString();
		const cognitiveCore = createDefaultCognitiveCore();
		let toolUsage = {
			fileReads: 0,
			fileWrites: 0,
			fileEdits: 0,
			bashCommands: 0,
			webQueries: 0,
			other: new Set<string>(),
		};

		// Collected tool results for the current turn (reset at context event)
		const pendingToolResults: TurnToolResult[] = [];
		let lastToolExitCode: number | undefined;
		let lastInjectedTokens = 0;
		let lastPreflightMs: number | undefined;

		// ── Phase 9: Journal Synthesis Engine ─────────────────────────────
		// Lazy-scanned, memoized journal reasoning priors
		let journalPriorBlock: string | null = null;

		function getReasoningPriorBlock(): string {
			if (journalPriorBlock !== null) return journalPriorBlock;

			try {
				const journalDir = defaultJournalDir();
				const corpus = scanJournalDir(journalDir, { maxFiles: 15 });

				if (corpus.entries.length === 0) {
					journalPriorBlock = "";
					return "";
				}

				const premises = extractReasoningPremises(corpus);
				const decisions = buildDecisionTraces(corpus);
				const attentionDecisions = filterAttentionNeeded(decisions);

				const block = generateReasoningPriorBlock(premises, attentionDecisions);

				const hasRealContent = block
					.split("\n")
					.some((l) => l.startsWith("• "));
				if (!hasRealContent) {
					journalPriorBlock = "";
					return "";
				}

				journalPriorBlock = block;
				if (cfg.logLevel === "debug") {
					const wordCount = block.split(/\s+/).filter(Boolean).length;
					console.error(
						`[hardening] reasoning priors injected: ${wordCount} words from ${corpus.entries.length} journal entries`,
					);
				}
				return block;
			} catch (err) {
				journalPriorBlock = "";
				if (cfg.logLevel === "debug") {
					console.error(`[hardening] journal synthesis failed: ${err}`);
				}
				return "";
			}
		}

		function appendCreativeLoopAdmissionCandidate(
			ctx: ExtensionContext,
			candidate: StructuredJournalNotebookCandidate,
		): void {
			if (!ctx.appendEntry) {
				return;
			}
			const existingSnapshot = restoreAdmissionCreativeLoopSnapshot(
				ctx.sessionManager.getBranch(),
			);
			const loop = createCreativeLoopSummaryFromNotebookCandidate(
				candidate,
				Date.now(),
			);
			const loops = [
				loop,
				...(existingSnapshot?.loops.filter((item) => item.id !== loop.id) ??
					[]),
			].slice(0, 6);
			ctx.appendEntry(
				ADMISSION_CREATIVE_LOOP_CUSTOM_TYPE,
				createAdmissionCreativeLoopSnapshot(loops),
			);
		}

		function writeStructuredJournal(
			ctx: ExtensionContext,
			options: { persistNotebookCandidateToAdmission?: boolean } = {},
		): void {
			if (!memory) return;

			appendStructuredJournalEntry({
				journalDir: defaultJournalDir(),
				sessionId: ctx.sessionManager.getSessionId(),
				startedAt: sessionStartedAt,
				endedAt: new Date().toISOString(),
				cwd: ctx.cwd,
				workspaceName: basename(ctx.cwd),
				memory,
				workingState: ctx.getWorkingState(),
				focusMode: ctx.getFocusMode(),
				activeSkillName,
				currentStepType,
				modelId: ctx.model?.id,
				toolUsage: {
					fileReads: toolUsage.fileReads,
					fileWrites: toolUsage.fileWrites,
					fileEdits: toolUsage.fileEdits,
					bashCommands: toolUsage.bashCommands,
					webQueries: toolUsage.webQueries,
					other: [...toolUsage.other],
				},
				onNotebookCandidate: options.persistNotebookCandidateToAdmission
					? (candidate) => appendCreativeLoopAdmissionCandidate(ctx, candidate)
					: undefined,
			});
		}

		// ── Hook 1b: session_compact (detect compaction for persona variant)
		pi.on("session_compact", (_event: SessionCompactEvent, ctx): void => {
			compactionJustRan = true;
			try {
				writeStructuredJournal(ctx, {
					persistNotebookCandidateToAdmission: true,
				});
			} catch (error) {
				if (cfg.logLevel !== "off") {
					console.error(
						`[hardening] structured journal write failed during compaction: ${error}`,
					);
				}
			}
			if (cfg.logLevel === "debug") {
				console.error(
					"[hardening] compaction detected — persona re-anchor on next turn",
				);
			}
		});

		// ── Hook 1: before_agent_start ────────────────────────────────────
		pi.on(
			"before_agent_start",
			async (event: BeforeAgentStartEvent): Promise<void> => {
				// 1a. Set up logger
				const sessionId = crypto.randomUUID();
				logger =
					cfg.logLevel !== "off"
						? new HardeningLogger(sessionId, true)
						: new NullLogger();
				sessionStartedAt = new Date().toISOString();
				toolUsage = {
					fileReads: 0,
					fileWrites: 0,
					fileEdits: 0,
					bashCommands: 0,
					webQueries: 0,
					other: new Set<string>(),
				};

				// 1b. Parse skills from system prompt and pre-load slicers
				slicers = new Map();
				const skillDefs = parseSkillsFromSystemPrompt(event.systemPrompt);
				for (const { name, location } of skillDefs) {
					try {
						const raw = readFileSync(location, "utf-8");
						slicers.set(name, new SkillSlicer(name, raw));
						if (cfg.logLevel === "debug") {
							console.error(
								`[hardening] loaded slicer for "${name}" (${slicers.get(name)!.sectionCount} sections)`,
							);
						}
					} catch (err) {
						// Skill file unreadable — skip gracefully
						if (cfg.logLevel !== "off") {
							console.error(
								`[hardening] could not load skill "${name}" from ${location}: ${err}`,
							);
						}
					}
				}

				// 1c. Detect which skill is already active (from loaded messages, if any)
				activeSkillName = null; // will be determined per-turn from messages

				// 1d. Initialise task memory only if it's a real new task signal.
				// Meta-questions and low-signal continuations preserve current memory.
				if (shouldPromoteTaskSignal(event.prompt)) {
					memory = initTaskMemory(event.prompt, null, null);
				}

				// 1e. Initialise kinship provider
				kinshipProvider = new KinshipContextProvider({
					projectRoot:
						event.systemPrompt.match(/Current working directory: (.*)/)?.[1] ??
						process.cwd(),
					maxTotalKin: 5,
					maxTokens: 200,
				});

				// 1f. Parse persona file and cache rules (fail-safe)
				const personaPath = join(getAgentDir(), "APPEND_SYSTEM.md");
				try {
					const raw = readFileSync(personaPath, "utf-8");
					persona = PersonaHeader.fromString(raw);
					if (cfg.logLevel === "debug") {
						console.error(
							`[hardening] loaded persona: ${persona.ruleCount} rules, hash=${persona.fileHash}`,
						);
					}
				} catch {
					persona = PersonaHeader.createFallback();
					if (cfg.logLevel !== "off") {
						console.error(
							`[hardening] could not load persona from ${personaPath}, using fallback`,
						);
					}
				}

				// 1g. Warm up reasoning priors & companion store caches for instant turn 1 preflight
				try {
					getReasoningPriorBlock();
					const cwd =
						event.systemPrompt.match(/Current working directory: (.*)/)?.[1] ??
						process.cwd();
					const store = CompanionStore.forWorkspace(
						cfg.companionRootDir ?? defaultCompanionRootDir(),
						cwd,
					);
					store.readObjects();
				} catch {}

				if (cfg.logLevel === "debug") {
					console.error(
						`[hardening] initialised — ${slicers.size} slicer(s), task ${memory?.taskId.slice(0, 8) ?? "(none)"}`,
					);
				}
			},
		);

		// ── Hook 2: tool_result (collect args for memory updater) ─────────
		pi.on("tool_result", (event: ToolResultEvent): void => {
			switch (event.toolName) {
				case "read":
					toolUsage.fileReads += 1;
					break;
				case "write":
					toolUsage.fileWrites += 1;
					break;
				case "edit":
					toolUsage.fileEdits += 1;
					break;
				case "bash":
					toolUsage.bashCommands += 1;
					break;
				default:
					if (looksLikeResearchSearch(event.toolName)) {
						toolUsage.webQueries += 1;
					} else {
						toolUsage.other.add(event.toolName);
					}
					break;
			}

			const content = (event.content ?? [])
				.filter((c): c is { type: "text"; text: string } => c.type === "text")
				.map((c) => c.text)
				.join("\n");

			pendingToolResults.push({
				toolName: event.toolName,
				args: event.input,
				isError: event.isError,
				content,
			});

			// Track bash exit codes for step classification
			if (event.toolName === "bash" && event.isError) {
				lastToolExitCode = 1;
				lastToolErrored = true;
			} else if (event.toolName === "bash" && !event.isError) {
				lastToolExitCode = 0;
			}
			// Track any tool error for persona error variant
			if (event.isError) {
				lastToolErrored = true;
			}
		});

		// ── Hook 3: context (inject hardening context before each LLM call)
		pi.on(
			"context",
			async (
				event: ContextEvent,
				ctx: ExtensionContext,
			): Promise<ContextEventResult> => {
				const preflightStart = Date.now();
				// 3-pre. Restore memory from history if null (e.g. after reload)
				if (!memory) {
					const historicalGoal = findLastUserGoal(
						event.messages as Array<{ role: string; content?: unknown }>,
					);
					if (historicalGoal) {
						memory = initTaskMemory(historicalGoal, null, null);
					}
				}

				if (!memory) return {};

				const originalMessages = event.messages;

				// 3a. Detect active skill from message history
				const detectedSkill = detectActiveSkillFromMessages(
					originalMessages as { role: string; content: unknown }[],
				);
				if (detectedSkill !== activeSkillName) {
					activeSkillName = detectedSkill;
					// Update memory's activeRole when skill changes
					if (memory && detectedSkill !== memory.activeSkill) {
						// Rebuild memory with new skill (immutable fields update only at task start,
						// so we track active skill separately and use it for slice/header only)
					}
				}

				// 3b. Classify current step type
				const recentText = originalMessages.slice(-3).map((m) => {
					const c = (m as { content: unknown }).content;
					return typeof c === "string" ? c : JSON.stringify(c);
				});

				const classifierCtx: ClassifierContext = {
					recentMessages: recentText,
					lastToolExitCode,
					activeSkillName: activeSkillName ?? undefined,
				};
				currentStepType = classifyStepForSkill(classifierCtx);

				// 3c. Build injections
				const injected: Array<{
					role: "user";
					content: string;
					timestamp: number;
				}> = [];
				let injectedTokens = 0;
				const slicer = activeSkillName
					? slicers.get(activeSkillName)
					: undefined;
				const activeSlice = resolveActiveSkillSlice(
					slicer,
					currentStepType,
					cfg.maxSliceTokens,
					ctx.model?.id,
				);

				// Injection order: [reasoning priors] [persona] [header] [memory] [slice]

				// 3c-0. Reasoning Priors — journal synthesis engine (Phase 9)
				// Injected FIRST to shape all downstream reasoning
				const priorBlock = getReasoningPriorBlock();
				if (priorBlock) {
					injected.push(makeUserMessage(priorBlock));
					injectedTokens += estimateTokens(priorBlock);
				}

				// 3c-i. Persona contract — highest attention weight after priors
				if (cfg.personaHeader && persona) {
					const personaText = persona.generate({
						turnIndex: memory.turnIndex,
						compactionJustRan,
						lastToolErrored,
						activeSkill: activeSkillName,
						activeRole: activeSlice?.sectionHeading ?? null,
					});
					const personaBudgetError = PersonaHeader.validateBudget(personaText);
					const personaTokenCount = countTextTokens(personaText, {
						modelId: ctx.model?.id,
					}).tokens;
					const boundedPersonaText =
						personaBudgetError ||
						personaTokenCount > DEFAULT_OVERLAY_BUDGETS.maxPersonaTokens
							? enforceOverlayTokenBudget(
									personaText,
									DEFAULT_OVERLAY_BUDGETS.maxPersonaTokens,
									"Persona overlay",
									ctx.model?.id,
								)
							: personaText;
					injected.push(
						makeUserMessage(
							PersonaHeader.formatForInjection(boundedPersonaText),
						),
					);
					injectedTokens += countTextTokens(boundedPersonaText, {
						modelId: ctx.model?.id,
					}).tokens;
					if (personaBudgetError && cfg.logLevel === "debug") {
						console.error(
							`[hardening] ${personaBudgetError}; clipped persona overlay before injection`,
						);
					}
					// Reset transient flags
					compactionJustRan = false;
					lastToolErrored = false;
				}

				if (cfg.hierarchyHeader) {
					const headerOptions = {
						skillName: activeSkillName,
						roleName: activeSlice?.sectionHeading ?? null,
						turnIndex: memory.turnIndex,
					};
					const headerText = activeSkillName
						? buildHierarchyHeader(headerOptions)
						: buildMinimalHeader(memory.turnIndex);
					const headerBudgetError = activeSkillName
						? validateHeaderBudget(headerOptions)
						: null;
					const headerTokenCount = countTextTokens(headerText, {
						modelId: ctx.model?.id,
					}).tokens;
					const boundedHeaderText =
						headerBudgetError ||
						headerTokenCount > DEFAULT_OVERLAY_BUDGETS.maxHierarchyTokens
							? enforceOverlayTokenBudget(
									headerText,
									DEFAULT_OVERLAY_BUDGETS.maxHierarchyTokens,
									"Hierarchy header",
									ctx.model?.id,
								)
							: headerText;

					injected.push(makeUserMessage(boundedHeaderText));
					injectedTokens += countTextTokens(boundedHeaderText, {
						modelId: ctx.model?.id,
					}).tokens;
					if (headerBudgetError && cfg.logLevel === "debug") {
						console.error(
							`[hardening] ${headerBudgetError}; clipped hierarchy header before injection`,
						);
					}
				}

				if (cfg.memoryInjection) {
					const memText = serializeMemory(memory);
					const memoryBudgetError = checkMemoryBudget(memory);
					const memoryTokenCount = countTextTokens(memText, {
						modelId: ctx.model?.id,
					}).tokens;
					const boundedMemoryText =
						memoryBudgetError || memoryTokenCount > cfg.maxMemoryTokens
							? enforceOverlayTokenBudget(
									memText,
									cfg.maxMemoryTokens,
									"Task memory",
									ctx.model?.id,
								)
							: memText;
					injected.push(makeUserMessage(boundedMemoryText));
					injectedTokens += countTextTokens(boundedMemoryText, {
						modelId: ctx.model?.id,
					}).tokens;
					if (memoryBudgetError && cfg.logLevel === "debug") {
						console.error(
							`[hardening] ${memoryBudgetError}; clipped task memory before injection`,
						);
					}

					const cognitiveText = buildCognitiveInjection(
						cognitiveCore,
						findLatestUserPrompt(
							originalMessages as Array<{ role: string; content?: unknown }>,
							preferredTaskMemoryPrompt(memory),
						),
						ctx.getWorkingState(),
						memory,
					);
					if (cognitiveText) {
						const maxCognitiveTokens = Math.max(
							180,
							Math.min(320, Math.floor(cfg.maxMemoryTokens * 0.65)),
						);
						const cognitiveTokenCount = countTextTokens(cognitiveText, {
							modelId: ctx.model?.id,
						}).tokens;
						const boundedCognitiveText =
							cognitiveTokenCount > maxCognitiveTokens
								? enforceOverlayTokenBudget(
										cognitiveText,
										maxCognitiveTokens,
										"Cognitive snapshot",
										ctx.model?.id,
									)
								: cognitiveText;
						injected.push(makeUserMessage(boundedCognitiveText));
						injectedTokens += countTextTokens(boundedCognitiveText, {
							modelId: ctx.model?.id,
						}).tokens;
						if (
							boundedCognitiveText !== cognitiveText &&
							cfg.logLevel === "debug"
						) {
							console.error(
								"[hardening] clipped cognitive snapshot before injection",
							);
						}
					}
				}

				if (cfg.companionInjection) {
					try {
						const companionOrientation =
							resolveCompanionOrientationFromMessages(
								originalMessages as Array<{ role: string; content?: unknown }>,
								memory.companionOrientation,
							);
						const companionText = buildCompanionInjection(
							ctx.cwd,
							cfg,
							companionOrientation,
						);
						if (companionText) {
							const companionTokenCount = countTextTokens(companionText, {
								modelId: ctx.model?.id,
							}).tokens;
							const boundedCompanionText =
								companionTokenCount > DEFAULT_OVERLAY_BUDGETS.maxCompanionTokens
									? enforceOverlayTokenBudget(
											companionText,
											DEFAULT_OVERLAY_BUDGETS.maxCompanionTokens,
											"Companion overlay",
											ctx.model?.id,
										)
									: companionText;
							injected.push(makeUserMessage(boundedCompanionText));
							injectedTokens += countTextTokens(boundedCompanionText, {
								modelId: ctx.model?.id,
							}).tokens;
							if (
								boundedCompanionText !== companionText &&
								cfg.logLevel === "debug"
							) {
								console.error(
									"[hardening] clipped companion overlay before injection",
								);
							}
						}
					} catch (error) {
						if (cfg.logLevel === "debug") {
							console.error(`[hardening] companion injection failed: ${error}`);
						}
					}
				}

				if (cfg.kinshipInjection && kinshipProvider) {
					try {
						const kinshipText = await kinshipProvider.buildContext(
							ctx.getWorkingState(),
						);
						if (kinshipText) {
							injected.push(makeUserMessage(kinshipText));
							injectedTokens += countTextTokens(kinshipText, {
								modelId: ctx.model?.id,
							}).tokens;
						}
					} catch (error) {
						if (cfg.logLevel === "debug") {
							console.error(`[hardening] kinship injection failed: ${error}`);
						}
					}
				}

				if (cfg.skillSlice && activeSkillName && activeSlice) {
					const sliceText = SkillSlicer.formatSliceForInjection(activeSlice);
					injected.push(makeUserMessage(sliceText));
					injectedTokens += countTextTokens(sliceText, {
						modelId: ctx.model?.id,
					}).tokens;
				}

				const preflightMs = Date.now() - preflightStart;
				lastPreflightMs = preflightMs;
				lastInjectedTokens = injectedTokens;

				const maxPreflightBudgetMs =
					DEFAULT_OVERLAY_BUDGETS.maxPreflightMs ?? 100;
				if (preflightMs > maxPreflightBudgetMs && cfg.logLevel !== "off") {
					console.error(
						`[hardening] turn ${memory.turnIndex} preflight took ${preflightMs}ms (> ${maxPreflightBudgetMs}ms budget)`,
					);
				}

				if (cfg.logLevel === "debug") {
					console.error(
						`[hardening] turn ${memory.turnIndex} — skill="${activeSkillName ?? "none"}" ` +
							`step="${currentStepType}" slice="${activeSlice?.sectionHeading ?? "none"}" ` +
							`+${injectedTokens}tok in ${preflightMs}ms`,
					);
				}

				if (injected.length === 0) return {};

				return {
					messages: [
						...(injected as unknown as typeof originalMessages),
						...originalMessages,
					],
				};
			},
		);

		// ── Hook 4: turn_end (update memory, write log) ───────────────────
		pi.on("turn_end", (event: TurnEndEvent, ctx): void => {
			if (!memory) return;

			const assistantText = extractAssistantText(event.message);
			const runtimeClaimDetails: ProofObligationEvaluationDetails[] = ctx
				.getRuntimeClaims()
				.map((claim) => ({
					claimId: claim.claimId,
					text: claim.text,
					kind: claim.kind,
					domain: claim.domain,
					status: claim.status,
					statusReason: claim.statusReason,
					blockedBy: claim.blockedBy,
					unresolvedBy: claim.unresolvedBy,
					memoryEligible: claim.memoryEligible,
					memoryScope: claim.memoryScope,
					createdAt: claim.createdAt,
					updatedAt: claim.updatedAt,
				}));

			// 4a. Update memory (if enabled)
			if (cfg.memoryUpdateMode === "heuristic") {
				const turnOutput = {
					assistantText,
					toolResults: [...pendingToolResults],
					turnIndex: event.turnIndex,
				};

				const candidate = reconcileMemoryWithProofObligationClaims(
					updateMemory(memory, turnOutput),
					runtimeClaimDetails,
				);
				const errors = validateMemory(candidate);

				if (errors.length === 0) {
					const delta = computeMemoryDelta(memory, candidate);
					logger.logTurn({
						turn: event.turnIndex,
						stepType: currentStepType,
						sliceSection: (() => {
							const slicer = activeSkillName
								? slicers.get(activeSkillName)
								: undefined;
							return (
								slicer?.getSlice(currentStepType, cfg.maxSliceTokens)
									?.sectionHeading ?? null
							);
						})(),
						injectedTokens: lastInjectedTokens,
						preflightMs: lastPreflightMs,
						memoryDelta: delta,
						hierarchyHeaderEnabled: cfg.hierarchyHeader,
						sliceEnabled: cfg.skillSlice,
						memoryEnabled: cfg.memoryInjection,
					});
					memory = candidate;
				} else {
					if (cfg.logLevel !== "off") {
						console.error(
							`[hardening] memory update rejected (turn ${event.turnIndex}): ${errors.join(", ")}`,
						);
					}
					// Preserve existing memory — just bump turnIndex
					memory = { ...memory, turnIndex: event.turnIndex + 1 };
				}
			} else {
				// "off" mode — only advance the turn counter
				memory = { ...memory, turnIndex: event.turnIndex + 1 };
				logger.logTurn({
					turn: event.turnIndex,
					stepType: currentStepType,
					sliceSection: null,
					injectedTokens: lastInjectedTokens,
					preflightMs: lastPreflightMs,
					memoryDelta: null,
					hierarchyHeaderEnabled: cfg.hierarchyHeader,
					sliceEnabled: cfg.skillSlice,
					memoryEnabled: cfg.memoryInjection,
				});
			}

			if (cfg.memoryUpdateMode === "heuristic" && memory) {
				try {
					const cognitiveState = cognitiveCore.buildState({
						userPrompt: preferredTaskMemoryPrompt(memory),
						workingState: ctx.getWorkingState(),
						taskMemory: memory,
					});
					promoteCognitiveStateToCompanionMemory({
						store: CompanionStore.forWorkspace(
							cfg.companionRootDir ?? defaultCompanionRootDir(),
							ctx.cwd,
						),
						state: cognitiveState,
						workspaceName: basename(ctx.cwd),
						sessionId: ctx.sessionManager?.getSessionId() ?? "session",
						companionOrientation: memory.companionOrientation,
					});
				} catch (error) {
					if (cfg.logLevel === "debug") {
						console.error(`[hardening] cognitive promotion failed: ${error}`);
					}
				}
			}

			// 4b. Reset per-turn state
			pendingToolResults.length = 0;
			lastToolExitCode = undefined;
		});

		pi.on("session_shutdown", (_event, ctx): void => {
			try {
				writeStructuredJournal(ctx);
			} catch (error) {
				if (cfg.logLevel !== "off") {
					console.error(
						`[hardening] structured journal write failed: ${error}`,
					);
				}
			}
		});
	};
}

// ============================================================================
// Default export — extension with default config
// ============================================================================

/**
 * Default extension factory using DEFAULT_HARDENING_CONFIG.
 * Load this directly as a Pi-Agent extension:
 *
 *   // ~/.twin-sparrow/agent/extensions/hardening.ts
 *   export { default } from "@twin-sparrow/coding-agent/core/hardening/hardening-extension.js";
 */
export default createHardeningExtension();
