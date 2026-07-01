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
import { homedir } from "node:os";
import { join } from "node:path";
import type {
	BeforeAgentStartEvent,
	ContextEvent,
	ContextEventResult,
	ExtensionAPI,
	ExtensionFactory,
	SessionCompactEvent,
	ToolResultEvent,
	TurnEndEvent,
} from "../extensions/types.js";
import { buildDecisionTraces, filterAttentionNeeded } from "./decision-delta.js";
import { HardeningLogger, NullLogger } from "./hardening-logger.js";
import { buildHierarchyHeader, buildMinimalHeader } from "./hierarchy-header.js";
import { scanJournalDir } from "./journal-corpus.js";
import { computeMemoryDelta, updateMemory } from "./memory-updater.js";
import { PersonaHeader } from "./persona-header.js";
import { generateReasoningPriorBlock } from "./premise-injector.js";
import { estimateTokens, SkillSlicer } from "./skill-slicer.js";
import { classifyStepForSkill } from "./step-classifier.js";
import { initTaskMemory, serializeMemory, validateMemory } from "./task-memory.js";
import { extractReasoningPremises } from "./truth-engine.js";
import type { ClassifierContext, HardeningConfig, StepType, TaskMemory, TurnToolResult } from "./types.js";

// ============================================================================
// Default config
// ============================================================================

export const DEFAULT_HARDENING_CONFIG: HardeningConfig = {
	enabled: true,
	hierarchyHeader: true,
	skillSlice: true,
	memoryInjection: true,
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
export function resolveConfig(partial?: Partial<HardeningConfig>): HardeningConfig {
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
export function parseSkillsFromSystemPrompt(systemPrompt: string): Array<{ name: string; location: string }> {
	const skills: Array<{ name: string; location: string }> = [];

	// Match <skill> blocks containing <name> and <location>
	const skillBlockRe = /<skill>([\s\S]*?)<\/skill>/g;
	let blockMatch: RegExpExecArray | null;

	while ((blockMatch = skillBlockRe.exec(systemPrompt)) !== null) {
		const block = blockMatch[1];
		const nameMatch = block.match(/<name>([^<]+)<\/name>/);
		const locationMatch = block.match(/<location>([^<]+)<\/location>/);
		if (nameMatch && locationMatch) {
			skills.push({
				name: nameMatch[1].trim(),
				location: locationMatch[1].trim(),
			});
		}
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
export function detectActiveSkillFromMessages(messages: { role: string; content: unknown }[]): string | null {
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

// ============================================================================
// Text extraction from assistant message
// ============================================================================

/**
 * Resolve the default journal directory path.
 */
function defaultJournalDir(): string {
	return join(homedir(), ".pi", "agent", "memory", "journal");
}

function extractAssistantText(message: unknown): string {
	if (!message || typeof message !== "object") return "";
	const msg = message as Record<string, unknown>;
	if (msg["role"] !== "assistant") return "";

	const content = msg["content"];
	if (!Array.isArray(content)) return "";

	return content
		.filter((c): c is { type: string; text: string } => {
			return typeof c === "object" && c !== null && (c as { type: string }).type === "text";
		})
		.map((c) => c.text)
		.join("\n");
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
export function createHardeningExtension(config?: Partial<HardeningConfig>): ExtensionFactory {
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
		let compactionJustRan = false;
		let lastToolErrored = false;

		// Collected tool results for the current turn (reset at context event)
		const pendingToolResults: TurnToolResult[] = [];
		let lastToolExitCode: number | undefined;

		// ── Phase 9: Journal Synthesis Engine ─────────────────────────────
		// Lazy-scanned, memoized journal reasoning priors
		let journalPriorBlock: string | null = null;

		function getReasoningPriorBlock(): string {
			if (journalPriorBlock !== null) return journalPriorBlock;

			try {
				const journalDir = defaultJournalDir();
				const corpus = scanJournalDir(journalDir);

				if (corpus.entries.length === 0) {
					journalPriorBlock = "";
					return "";
				}

				const premises = extractReasoningPremises(corpus);
				const decisions = buildDecisionTraces(corpus);
				const attentionDecisions = filterAttentionNeeded(decisions);

				const block = generateReasoningPriorBlock(premises, attentionDecisions);

				const hasRealContent = block.split("\n").some((l) => l.startsWith("• "));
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

		// ── Hook 1b: session_compact (detect compaction for persona variant)
		pi.on("session_compact", (_event: SessionCompactEvent): void => {
			compactionJustRan = true;
			if (cfg.logLevel === "debug") {
				console.error("[hardening] compaction detected — persona re-anchor on next turn");
			}
		});

		// ── Hook 1: before_agent_start ────────────────────────────────────
		pi.on("before_agent_start", async (event: BeforeAgentStartEvent): Promise<void> => {
			// 1a. Set up logger
			const sessionId = crypto.randomUUID();
			logger = cfg.logLevel !== "off" ? new HardeningLogger(sessionId, true) : new NullLogger();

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
						console.error(`[hardening] could not load skill "${name}" from ${location}: ${err}`);
					}
				}
			}

			// 1c. Detect which skill is already active (from loaded messages, if any)
			activeSkillName = null; // will be determined per-turn from messages

			// 1d. Initialise task memory
			memory = initTaskMemory(event.prompt, null, null);

			// 1e. Parse persona file and cache rules (fail-safe)
			const personaPath = join(homedir(), ".pi", "agent", "APPEND_SYSTEM.md");
			try {
				const raw = readFileSync(personaPath, "utf-8");
				persona = PersonaHeader.fromString(raw);
				if (cfg.logLevel === "debug") {
					console.error(`[hardening] loaded persona: ${persona.ruleCount} rules, hash=${persona.fileHash}`);
				}
			} catch {
				persona = PersonaHeader.createFallback();
				if (cfg.logLevel !== "off") {
					console.error(`[hardening] could not load persona from ${personaPath}, using fallback`);
				}
			}

			if (cfg.logLevel === "debug") {
				console.error(`[hardening] initialised — ${slicers.size} slicer(s), task ${memory.taskId.slice(0, 8)}`);
			}
		});

		// ── Hook 2: tool_result (collect args for memory updater) ─────────
		pi.on("tool_result", (event: ToolResultEvent): void => {
			const content = event.content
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
		pi.on("context", (event: ContextEvent): ContextEventResult => {
			if (!memory) return {};

			const originalMessages = event.messages;

			// 3a. Detect active skill from message history
			const detectedSkill = detectActiveSkillFromMessages(originalMessages as { role: string; content: unknown }[]);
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
			const injected: Array<{ role: "user"; content: string; timestamp: number }> = [];
			let injectedTokens = 0;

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
					activeRole: null,
				});
				injected.push(makeUserMessage(PersonaHeader.formatForInjection(personaText)));
				injectedTokens += estimateTokens(personaText);
				// Reset transient flags
				compactionJustRan = false;
				lastToolErrored = false;
			}

			if (cfg.hierarchyHeader) {
				const slicer = activeSkillName ? slicers.get(activeSkillName) : undefined;
				const slice = slicer?.getSlice(currentStepType, cfg.maxSliceTokens) ?? null;

				const headerText = activeSkillName
					? buildHierarchyHeader({
							skillName: activeSkillName,
							roleName: slice?.sectionHeading ?? null,
							turnIndex: memory.turnIndex,
						})
					: buildMinimalHeader(memory.turnIndex);

				injected.push(makeUserMessage(headerText));
				injectedTokens += estimateTokens(headerText);
			}

			if (cfg.memoryInjection) {
				const memText = serializeMemory(memory);
				injected.push(makeUserMessage(memText));
				injectedTokens += estimateTokens(memText);
			}

			if (cfg.skillSlice && activeSkillName) {
				const slicer = slicers.get(activeSkillName);
				if (slicer) {
					const slice = slicer.getSlice(currentStepType, cfg.maxSliceTokens);
					if (slice) {
						const sliceText = SkillSlicer.formatSliceForInjection(slice);
						injected.push(makeUserMessage(sliceText));
						injectedTokens += estimateTokens(sliceText);
					}
				}
			}

			if (cfg.logLevel === "debug") {
				const slicer = activeSkillName ? slicers.get(activeSkillName) : undefined;
				const slice = slicer?.getSlice(currentStepType, cfg.maxSliceTokens) ?? null;
				console.error(
					`[hardening] turn ${memory.turnIndex} — skill="${activeSkillName ?? "none"}" ` +
						`step="${currentStepType}" slice="${slice?.sectionHeading ?? "none"}" ` +
						`+${injectedTokens}tok`,
				);
			}

			if (injected.length === 0) return {};

			return {
				messages: [...(injected as unknown as typeof originalMessages), ...originalMessages],
			};
		});

		// ── Hook 4: turn_end (update memory, write log) ───────────────────
		pi.on("turn_end", (event: TurnEndEvent): void => {
			if (!memory) return;

			const assistantText = extractAssistantText(event.message);

			// 4a. Update memory (if enabled)
			if (cfg.memoryUpdateMode === "heuristic") {
				const turnOutput = {
					assistantText,
					toolResults: [...pendingToolResults],
					turnIndex: event.turnIndex,
				};

				const candidate = updateMemory(memory, turnOutput);
				const errors = validateMemory(candidate);

				if (errors.length === 0) {
					const delta = computeMemoryDelta(memory, candidate);
					logger.logTurn({
						turn: event.turnIndex,
						stepType: currentStepType,
						sliceSection: (() => {
							const slicer = activeSkillName ? slicers.get(activeSkillName) : undefined;
							return slicer?.getSlice(currentStepType, cfg.maxSliceTokens)?.sectionHeading ?? null;
						})(),
						injectedTokens: 0, // set at context time; we log 0 here as delta only
						memoryDelta: delta,
						hierarchyHeaderEnabled: cfg.hierarchyHeader,
						sliceEnabled: cfg.skillSlice,
						memoryEnabled: cfg.memoryInjection,
					});
					memory = candidate;
				} else {
					if (cfg.logLevel !== "off") {
						console.error(`[hardening] memory update rejected (turn ${event.turnIndex}): ${errors.join(", ")}`);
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
					injectedTokens: 0,
					memoryDelta: null,
					hierarchyHeaderEnabled: cfg.hierarchyHeader,
					sliceEnabled: cfg.skillSlice,
					memoryEnabled: cfg.memoryInjection,
				});
			}

			// 4b. Reset per-turn state
			pendingToolResults.length = 0;
			lastToolExitCode = undefined;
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
 *   // ~/.pi/agent/extensions/hardening.ts
 *   export { default } from "@mariozechner/pi-coding-agent/core/hardening/hardening-extension.js";
 */
export default createHardeningExtension();
