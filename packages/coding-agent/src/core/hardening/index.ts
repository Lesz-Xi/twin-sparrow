/**
 * Pi-Agent Hardening subsystem — public API.
 *
 * Phase 1: Skill Slicer + Step Classifier (standalone)
 * Phase 2: Hierarchy Header (standalone)
 * Phase 3: Task Memory + Memory Updater (standalone)
 * Phase 4: Hardening Extension (wires all subsystems into Pi-Agent lifecycle)
 * Phase 5: Hardening Logger (structured per-turn instrumentation)
 */

export {
	buildDecisionTraces,
	filterAttentionNeeded,
	filterPromotedToTruth,
} from "./decision-delta.js";
// ── Phase 4: Hardening Extension ─────────────────────────────────────────────
export {
	createHardeningExtension,
	DEFAULT_HARDENING_CONFIG,
	detectActiveSkillFromMessages,
	parseSkillsFromSystemPrompt,
	resolveActiveSkillSlice,
	resolveConfig,
} from "./hardening-extension.js";
// ── Phase 5: Logger ───────────────────────────────────────────────────────────
export { HardeningLogger, NullLogger } from "./hardening-logger.js";

// ── Phase 2: Hierarchy Header ────────────────────────────────────────────────
export {
	buildHierarchyHeader,
	buildMinimalHeader,
	headerTokenCount,
	MAX_HEADER_TOKENS,
	validateHeaderBudget,
} from "./hierarchy-header.js";
export {
	extractSessionDate,
	extractYamlBlock,
	filterByDateSince,
	filterByWorkstream,
	filterRecent,
	scanJournalDir,
} from "./journal-corpus.js";
export type {
	JournalArtifactState,
	JournalBlockersAndRisks,
	JournalDecisionRegister,
	JournalEntryV1,
	JournalHandoffState,
	JournalHumanSummary,
	JournalNonNegotiableTruths,
	JournalRuntimeFindings,
	JournalSessionHeader,
	JournalWorkstreamState,
} from "./journal-schema.js";
// ── Phase 8: Journal Schema v1 ────────────────────────────────────────────────
export {
	CurrentStatus,
	formatValidationErrors,
	JOURNAL_TOP_LEVEL_KEYS,
	RecommendedMode,
	SessionOutcome,
	Severity,
	validateJournalEntry,
} from "./journal-schema.js";

// ── Phase 3: Memory Updater ───────────────────────────────────────────────────
export { computeMemoryDelta, updateMemory } from "./memory-updater.js";
export type { HeaderContext, PersonaRule } from "./persona-header.js";
// ── Phase 2: Persona Header (Persona Persistence) ────────────────────────────
export { PersonaHeader, parsePersonaSection } from "./persona-header.js";
export {
	estimatePriorTokens,
	generateReasoningPriorBlock,
	isWithinBudget,
} from "./premise-injector.js";
// ── Phase 1: Skill Slicer ────────────────────────────────────────────────────
export { estimateTokens, parseSections, SkillSlicer } from "./skill-slicer.js";
// ── Phase 1: Step Classifier ─────────────────────────────────────────────────
export {
	applySkillOverride,
	classifyStep,
	classifyStepForSkill,
} from "./step-classifier.js";
// ── Phase 3: Task Memory ─────────────────────────────────────────────────────
export {
	checkMemoryBudget,
	evict,
	initTaskMemory,
	MAX_COMPLETED_STEPS,
	MAX_FACTS,
	MAX_GOAL_CHARS,
	MAX_HYPOTHESES,
	MAX_ITEM_CHARS,
	MAX_MEMORY_TOKENS,
	MAX_OBJECTIVE_CHARS,
	MAX_OPEN_ITEMS,
	MAX_STEP_SUMMARY_CHARS,
	MAX_TOUCHED_FILES,
	serializeMemory,
	truncateField,
	validateMemory,
} from "./task-memory.js";

export { extractReasoningPremises } from "./truth-engine.js";
// ── Shared types ─────────────────────────────────────────────────────────────
// ── Phase 9: Journal Synthesis Engine ─────────────────────────────────────────
export type {
	ClassifierContext,
	CompletedStep,
	DecisionTrace,
	HardeningConfig,
	HierarchyHeaderOptions,
	JournalCorpus,
	JournalCorpusEntry,
	MemoryDelta,
	ReasoningPrior,
	ReasonPremise,
	SkillSection,
	SkillSlice,
	StepType,
	TaskMemory,
	TaskPhase,
	TurnLogEntry,
	TurnOutput,
	TurnToolResult,
} from "./types.js";
