import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createDefaultCognitiveCore } from "./cognitive/default-cognitive-core.js";
import type { CompanionOrientation } from "./companion/companion-context-packet.js";
import { retrieveRelevantRecords } from "./companion/companion-memory-engine.js";
import { detectAssistantCompanion } from "./companion/companion-routing.js";
import { CompanionStore } from "./companion/companion-store.js";
import type { CompanionRecord } from "./companion/companion-types.js";
import { buildCompanionWakeUpSectionFromRecords } from "./companion/companion-wake-up.js";
import {
	extractYamlBlocks,
	parseSimpleYaml,
} from "./hardening/journal-corpus.js";
import {
	doctrineAnchorToMemoryItem,
	type MemoryItem,
	type MemoryRetrievalResult,
	memoryItemsFromCompanionRecords,
	memoryItemsFromWorkingState,
	retrieveMemory,
} from "./memory/index.js";
import {
	buildTruncationNotice,
	countTextTokens,
	defaultExactEncoding,
	enforceTokenBudget,
} from "./token-budget.js";
import {
	resolveWakeUpBudgetPolicy,
	type WakeUpBudgetPolicy,
} from "./tools/runtime-budget-policy.js";
import { createWorkingState, type WorkingState } from "./working-state.js";

const DEFAULT_TWIN_SPARROW_HOME = path.join(os.homedir(), ".twin-sparrow");

export interface WakeUpOptions {
	cwd?: string;
	agentDir?: string;
	journalDir?: string;
	companionRootDir?: string;
	companionOrientation?: CompanionOrientation;
	codeWord?: string;
	wakeUpBudget?: Partial<WakeUpBudgetPolicy>;
}

type HardeningLogSummary = {
	fileName: string;
	entryCount: number;
	lastTimestamp: string | undefined;
	lastSessionId: string | undefined;
	lastStepType: string | undefined;
	lastSliceSection: string | undefined;
	openItemsDelta: number;
};

type CanonicalTaskCapsuleFieldSource =
	| "structured-artifact"
	| "journal-anchor"
	| "unknown";

type CanonicalTaskCapsule = {
	goal: string | undefined;
	nextStep: string | undefined;
	phase: string | undefined;
	files: string[];
	provenance: {
		goal: CanonicalTaskCapsuleFieldSource;
		nextStep: CanonicalTaskCapsuleFieldSource;
		phase: CanonicalTaskCapsuleFieldSource;
		files: CanonicalTaskCapsuleFieldSource;
	};
	ambiguity: string[];
};

type DoctrineSummaryEntry = {
	label: string;
	sourcePath: string;
	summaryLines: string[];
};

type WakeUpCodeWordAnchor = {
	codeWord: string;
	found: boolean;
	sourcePath: string | undefined;
	occurrenceLine: number | undefined;
	structuredArtifactStartLine: number | undefined;
	compactionStartLine: number | undefined;
	compactionHeading: string | undefined;
	ambiguity: string[];
};

type WakeUpJournalSelection = {
	sourcePath: string | undefined;
	structuredArtifactContent: string | undefined;
	journalContent: string | undefined;
	codeWordAnchor: WakeUpCodeWordAnchor | undefined;
};

type WakeUpContext = {
	cwd: string;
	workspaceName: string;
	codeWordAnchor: WakeUpCodeWordAnchor | undefined;
	chiefSoulPath: string | undefined;
	chiefSoulPriorities: string[];
	chiefContinuityPath: string | undefined;
	chiefContinuityPriorities: string[];
	canonicalSoulPath: string;
	canonicalSoulPriorities: string[];
	supplementalDoctrine: DoctrineSummaryEntry[];
	structuredArtifact: StructuredArtifactAnchor;
	journalAnchor: CanonicalJournalAnchor;
	canonicalTask: CanonicalTaskCapsule;
	journalSummaries: string[];
	sessionSummaries: string[];
	hardeningSummaries: HardeningLogSummary[];
	companionSummary: string[];
	candidateCognitiveRecords: CompanionRecord[];
	memoryPath: string | undefined;
	memorySummary: string;
	notebookContext: WakeUpNotebookContext;
	wakeUpBudget: WakeUpBudgetPolicy;
};

type StructuredArtifactCheckpoint = {
	id: string | undefined;
	createdAt: string | undefined;
	nextMove: string | undefined;
	activeFiles: string[];
	whatChanged: string[];
	whatLearned: string[];
	unresolved: string[];
};

type StructuredArtifactAnchor = {
	sourcePath: string | undefined;
	timestamp: string | undefined;
	recoveredTaskTimestamp: string | undefined;
	userGoal: string | undefined;
	companionOrientation: string | undefined;
	companionRationale: string | undefined;
	companionSignal: string | undefined;
	companionCertainty: string | undefined;
	companionPreservedContinuity: boolean | undefined;
	currentPhase: string | undefined;
	exactNextTask: string | undefined;
	filesNextAgentMustRead: string[];
	latestCheckpoint: StructuredArtifactCheckpoint | undefined;
	ambiguity: string[];
};

type CanonicalJournalAnchor = {
	sourcePath: string | undefined;
	entryDate: string | undefined;
	goal: string | undefined;
	done: string[];
	inProgress: string[];
	blocked: string[];
	nextSteps: string[];
	ambiguity: string[];
	supportingNotes: string[];
};

type WakeUpNotebookIndex = {
	label: string;
	sourcePath: string;
	summaryLines: string[];
};

type WakeUpNotebookContext = {
	shouldLoad: boolean;
	reasons: string[];
	indexes: WakeUpNotebookIndex[];
	missingIndexes: string[];
};

export function buildWakeUpSummary(options: WakeUpOptions = {}): string {
	const context = collectWakeUpContext(options);
	return enforceApproxTokenBudget(
		formatWakeUpSummary(context),
		context.wakeUpBudget.maxContextTokens,
		"continuity context",
	);
}

export function buildWakeUpDoctrinePacket(options: WakeUpOptions = {}): string {
	const context = collectWakeUpContext(options);
	return formatWakeUpDoctrinePacketFromContext(context);
}

export function buildWakeUpPayload(options: WakeUpOptions = {}): {
	doctrinePacket: string;
	prompt: string;
} {
	const context = collectWakeUpContext(options);
	return {
		doctrinePacket: formatWakeUpDoctrinePacketFromContext(context),
		prompt: formatWakeUpPromptFromContext(context),
	};
}

export function buildWakeUpPrompt(options: WakeUpOptions = {}): string {
	const context = collectWakeUpContext(options);
	return formatWakeUpPromptFromContext(context);
}

function formatWakeUpDoctrinePacketFromContext(context: WakeUpContext): string {
	return enforceApproxTokenBudget(
		formatWakeUpDoctrinePacket(context),
		context.wakeUpBudget.maxDoctrineTokens,
		"doctrine packet",
	);
}

function formatWakeUpPromptFromContext(context: WakeUpContext): string {
	const summary = enforceApproxTokenBudget(
		formatWakeUpSummary(context),
		context.wakeUpBudget.maxContextTokens,
		"continuity context",
	);
	const soulReadOrder = context.chiefSoulPath
		? [
				`- During /wake-up, the first required read is \`${context.chiefSoulPath}\`.`,
				`- Before reading any skill file or invoking auto-skill behavior, read these in order: \`${context.chiefSoulPath}\` → \`${context.canonicalSoulPath}\`${context.chiefContinuityPath ? ` → \`${context.chiefContinuityPath}\`` : ""}.`,
			]
		: [
				`- During /wake-up, the first required read is \`${context.canonicalSoulPath}\`.`,
				`- Before reading any skill file or invoking auto-skill behavior, read \`${context.canonicalSoulPath}\`${context.chiefContinuityPath ? ` and then \`${context.chiefContinuityPath}\`` : ""}.`,
			];
	const policyLines = [
		`- Keep the wake-up doctrine capsule within about ${context.wakeUpBudget.maxDoctrineTokens} tokens, with at most about ${context.wakeUpBudget.maxSupplementalDoctrineTokens} tokens reserved for broader doctrine summaries, and the continuity context within about ${context.wakeUpBudget.maxContextTokens} tokens.`,
		"- Carry forward the smallest authoritative task capsule that can recover the active thread.",
		"- Treat the canonical task capsule as the default continuity interface; narrative residue is supporting evidence only.",
		"- During `/wake-up`, Creative Loop Notebook and Twin Notebook are not loaded by default. Load their `INDEX.md` files only when the active task involves taste, design, aesthetic judgment, product soul, creative loops, remaining polish, or explicit notebook reference. Load full loop files only when the index or canonical journal anchor identifies a relevant artifact.",
	];
	if (context.codeWordAnchor) {
		policyLines.push(
			context.codeWordAnchor.found
				? `- /wake-up was invoked with code word \`${context.codeWordAnchor.codeWord}\`; use the code-word-selected journal segment before generic latest continuity, and treat the code-word checkpoint itself as routing metadata rather than the task payload.`
				: `- /wake-up was invoked with code word \`${context.codeWordAnchor.codeWord}\`, but no matching journal anchor was found; say this explicitly before falling back to latest continuity.`,
		);
	}
	if (!context.wakeUpBudget.includeJournalHistory) {
		policyLines.push(
			"- Do not include journal history by default; retrieve it only when canonical anchors are insufficient.",
		);
	}
	if (!context.wakeUpBudget.includeSessionResidue) {
		policyLines.push(
			"- Do not include compacted/session residue by default; retrieve it only when canonical anchors are insufficient.",
		);
	}
	if (!context.wakeUpBudget.includeHardeningSummaries) {
		policyLines.push(
			"- Do not include hardening summaries by default; retrieve them only when they are load-bearing.",
		);
	}
	return [
		"You are waking up into an active work session.",
		"",
		"Non-negotiable:",
		"- Treat SOUL.md as the highest-priority operating constraint.",
		context.supplementalDoctrine.length > 0
			? "- A hidden doctrine packet for the SOUL chain plus compact global doctrine summaries has already been injected for this wake-up turn; use it before any skill reasoning."
			: "- A hidden doctrine packet for the SOUL chain has already been injected for this wake-up turn; use it before any skill reasoning.",
		...soulReadOrder,
		context.supplementalDoctrine.length > 0
			? "- After the SOUL/continuity read chain, use the compact supplemental doctrine summaries (APPEND_SYSTEM, SYSTEM, WORLD_MODEL, SPIRITUAL, CREATIVITY, INSPIRATION when available) instead of replaying full global doctrine files unless escalation is truly needed."
			: "- Do not read any skill file before the SOUL/continuity read chain is complete.",
		"- Do not read any skill file before the SOUL/continuity read chain is complete.",
		`- The canonical operating file is \`${context.canonicalSoulPath}\`.`,
		context.chiefSoulPath
			? `- Chief's personal doctrine root is \`${context.chiefSoulPath}\`, and it must be remembered before the canonical companion SOUL.`
			: "- Chief's personal doctrine root is not present yet; preserve the canonical companion SOUL until it exists.",
		context.chiefContinuityPath
			? `- Chief's bonded continuity field is \`${context.chiefContinuityPath}\`, and it must be restored immediately after both SOUL roots.`
			: "- Chief's bonded continuity field is not present yet; preserve direct SOUL-to-SOUL continuity until it exists.",
		"- `SOULD.md` is a stale alias. Never read it, request it, or treat it as canonical.",
		`- The active workspace is \`${context.cwd}\` (${context.workspaceName}).`,
		"- Treat references to other repositories or legacy paths as historical context unless they explicitly match the active workspace.",
		"- Reconstruct current authoritative state from the latest structured session artifact embedded in the latest canonical journal entry before using narrative journal summaries or compacted/session context.",
		"- Use this precedence order: Chief SOUL.md, canonical SOUL.md, Chief continuity field, latest structured session artifact in the latest canonical journal entry, explicit spec/plan status markers, current repo state if available, compacted/session context, then anything else.",
		"- Treat compacted/session context as supporting residue only. If it conflicts with the canonical journal anchor or structured artifact, the canonical sources win.",
		"- Candidate-scoped cognitive companion-memory records may inform wake-up reconstruction only after canonical task/journal/artifact anchors are established; they never outrank those anchors and must not be silently canonized.",
		"- Do not flatten multiple compacted or session entries into one continuous narrative.",
		...policyLines,
		"- Use the wake-up context below as working memory, not as something to merely restate.",
		"- `/wake-up` is a reconstruction turn, not an execution command.",
		"- Do not continue implementation, run mutating shell commands, or use edit/write tools solely because a stored next step exists.",
		"- Reconstruct the current state, name the likely next move, and wait for Chief to authorize execution unless Chief's current message explicitly asks you to act.",
		"- If the canonical journal anchor or structured artifact is incomplete or ambiguous, say exactly what cannot be inferred confidently before using supplementary context.",
		"- If the context is ambiguous or blocked, say exactly what is blocked and propose the next concrete move instead of producing a passive summary.",
		"",
		"<wake_up_context>",
		summary,
		"</wake_up_context>",
	].join("\n");
}

function enforceApproxTokenBudget(
	text: string,
	maxTokens: number,
	label: string,
): string {
	if (maxTokens <= 0) {
		return text;
	}

	const tokenInfo = countTextTokens(text, { encoding: defaultExactEncoding() });
	if (tokenInfo.tokens <= maxTokens) {
		return text;
	}

	const notice = `${buildTruncationNotice(maxTokens, tokenInfo.exact).slice(0, -1)} Wake-up ${label}.]`;
	return enforceTokenBudget(text, maxTokens, {
		encoding: defaultExactEncoding(),
		truncationNotice: notice,
	});
}

function clipWakeUpValue(value: string, maxChars = 240): string {
	if (value.length <= maxChars) {
		return value;
	}

	const omittedChars = value.length - maxChars;
	return `${value.slice(0, maxChars).trimEnd()}… [${omittedChars} more chars omitted]`;
}

function collectWakeUpContext(options: WakeUpOptions): WakeUpContext {
	const cwd = path.resolve(options.cwd ?? process.cwd());
	const workspaceName = path.basename(cwd);
	const twinSparrowHome = path.dirname(
		options.agentDir ?? path.join(DEFAULT_TWIN_SPARROW_HOME, "agent"),
	);
	const agentDir =
		options.agentDir ?? path.join(os.homedir(), ".twin-sparrow", "agent");
	const canonicalSoulPath = path.join(agentDir, "SOUL.md");
	const chiefSoulPath = path.join(agentDir, "SOUL", "Chief", "SOUL.md");
	const chiefContinuityPath = path.join(
		agentDir,
		"SOUL",
		"Chief",
		"CONTINUITY.md",
	);
	const journalDir =
		options.journalDir ?? path.join(agentDir, "memory", "journal");
	const sessionDir = path.join(agentDir, "memory", "sessions");
	const wakeUpBudget = resolveWakeUpBudgetPolicy(options.wakeUpBudget);
	const memoryDocument = findMemoryDocument(
		twinSparrowHome,
		agentDir,
		cwd,
		workspaceName,
		wakeUpBudget,
	);
	const journalSelection = selectWakeUpJournal(journalDir, options.codeWord);
	const latestJournalPath = journalSelection.sourcePath;
	const companionRootDir =
		options.companionRootDir ?? path.join(agentDir, "companion", "memory");
	const journalAnchor = extractCanonicalJournalAnchor(
		latestJournalPath,
		journalSelection.journalContent,
	);
	const structuredArtifact = extractStructuredArtifactAnchor(
		latestJournalPath,
		journalSelection.structuredArtifactContent,
	);
	const canonicalTask = deriveCanonicalTaskCapsule(
		structuredArtifact,
		journalAnchor,
	);
	const notebookContext = collectWakeUpNotebookContext(
		agentDir,
		canonicalTask,
		structuredArtifact,
		journalAnchor,
	);
	const companionSignal = extractWakeUpCompanionSignal({
		cwd,
		workspaceName,
		journalAnchor,
		structuredArtifact,
	});
	const candidateCognitiveRecords = collectCandidateCognitiveRecords(
		cwd,
		companionRootDir,
		workspaceName,
	);

	return {
		cwd,
		workspaceName,
		codeWordAnchor: journalSelection.codeWordAnchor,
		chiefSoulPath: existsSync(chiefSoulPath) ? chiefSoulPath : undefined,
		chiefSoulPriorities: existsSync(chiefSoulPath)
			? summarizeSoul(readRequiredText(chiefSoulPath), chiefSoulPath)
			: [],
		chiefContinuityPath: existsSync(chiefContinuityPath)
			? chiefContinuityPath
			: undefined,
		chiefContinuityPriorities: existsSync(chiefContinuityPath)
			? summarizeSoul(
					readRequiredText(chiefContinuityPath),
					chiefContinuityPath,
				)
			: [],
		canonicalSoulPath,
		canonicalSoulPriorities: summarizeSoul(
			readRequiredText(canonicalSoulPath),
			canonicalSoulPath,
		),
		supplementalDoctrine: collectSupplementalDoctrine(agentDir, wakeUpBudget),
		structuredArtifact,
		journalAnchor,
		canonicalTask,
		journalSummaries: wakeUpBudget.includeJournalHistory
			? summarizeRecentEntries(journalDir, "journal")
			: [],
		sessionSummaries: wakeUpBudget.includeSessionResidue
			? summarizeRecentEntries(sessionDir, "session")
			: [],
		hardeningSummaries: wakeUpBudget.includeHardeningSummaries
			? summarizeHardeningLogs(agentDir)
			: [],
		companionSummary: wakeUpBudget.includeCompanionContinuity
			? summarizeCompanionContinuity(
					cwd,
					companionRootDir,
					options.companionOrientation,
					companionSignal,
				)
			: [
					"## Companion Continuity",
					"Companion continuity omitted by wake-up budget policy.",
				],
		candidateCognitiveRecords,
		memoryPath: memoryDocument,
		memorySummary: summarizeMemory(memoryDocument, twinSparrowHome, agentDir),
		notebookContext,
		wakeUpBudget,
	};
}

function collectSupplementalDoctrine(
	agentDir: string,
	wakeUpBudget: WakeUpBudgetPolicy,
): DoctrineSummaryEntry[] {
	if (!wakeUpBudget.includeGlobalDoctrineSummaries) {
		return [];
	}

	const doctrineFiles = [
		{ label: "Runtime Assembly", fileName: "APPEND_SYSTEM.md" },
		{ label: "Runtime Routing", fileName: "SYSTEM.md" },
		{ label: "World Model", fileName: "WORLD_MODEL.md" },
		{ label: "Spiritual Orientation", fileName: "SPIRITUAL.md" },
		{ label: "Creative Range", fileName: "CREATIVITY.md" },
		{ label: "Inspiration", fileName: "INSPIRATION.md" },
	];

	const entries: DoctrineSummaryEntry[] = [];
	for (const doctrineFile of doctrineFiles) {
		const sourcePath = path.join(agentDir, doctrineFile.fileName);
		if (!existsSync(sourcePath)) {
			continue;
		}
		entries.push({
			label: doctrineFile.label,
			sourcePath,
			summaryLines: summarizeSoul(
				readRequiredText(sourcePath),
				sourcePath,
			).slice(0, 4),
		});
	}

	if (entries.length === 0) {
		return [];
	}

	const sections = entries
		.map((entry) => formatSupplementalDoctrineEntry(entry).join("\n"))
		.join("\n\n");
	const budgeted = enforceApproxTokenBudget(
		sections,
		wakeUpBudget.maxSupplementalDoctrineTokens,
		"supplemental doctrine",
	);
	const visibleEntries: DoctrineSummaryEntry[] = [];
	for (const entry of entries) {
		if (budgeted.includes(entry.sourcePath)) {
			visibleEntries.push(entry);
		}
	}
	return visibleEntries;
}

function formatSupplementalDoctrineEntry(
	entry: DoctrineSummaryEntry,
): string[] {
	return [
		`## ${entry.label}`,
		`Source: \`${entry.sourcePath}\``,
		...entry.summaryLines.map((line) => `- ${line}`),
	];
}

const NOTEBOOK_RELEVANCE_PATTERNS: readonly {
	pattern: RegExp;
	reason: string;
}[] = [
	{ pattern: /\bcreative loop\b/i, reason: "creative loop signal" },
	{ pattern: /\bnotebook\b/i, reason: "explicit Notebook signal" },
	{ pattern: /\btwin notebook\b/i, reason: "Twin Notebook signal" },
	{ pattern: /\btwin taste\b/i, reason: "Twin taste signal" },
	{ pattern: /\bsynthesi[sz]ed taste\b/i, reason: "synthesized taste signal" },
	{ pattern: /\btaste\b/i, reason: "taste signal" },
	{
		pattern: /\baesthetic(?:s| judgment| continuity)?\b/i,
		reason: "aesthetic judgment signal",
	},
	{ pattern: /\bbeauty\b/i, reason: "beauty signal" },
	{ pattern: /\bproduct soul\b/i, reason: "product soul signal" },
	{
		pattern: /\bdesign(?: direction| system| polish| critique)?\b/i,
		reason: "design signal",
	},
	{ pattern: /\bvisual doctrine\b/i, reason: "Visual Doctrine signal" },
	{ pattern: /\bremaining 3%\b/i, reason: "remaining 3% polish signal" },
	{ pattern: /\bpolish\b/i, reason: "polish signal" },
	{ pattern: /\btypography\b/i, reason: "typography signal" },
	{ pattern: /\blogo\b/i, reason: "logo signal" },
	{ pattern: /\bAuralis\b/i, reason: "Auralis artifact signal" },
	{ pattern: /\bOravia\b/i, reason: "Oravia artifact signal" },
	{ pattern: /\bTUI observatory\b/i, reason: "TUI observatory design signal" },
];

function collectWakeUpNotebookContext(
	agentDir: string,
	canonicalTask: CanonicalTaskCapsule,
	structuredArtifact: StructuredArtifactAnchor,
	journalAnchor: CanonicalJournalAnchor,
): WakeUpNotebookContext {
	const texts = collectNotebookRelevanceTexts(
		canonicalTask,
		structuredArtifact,
		journalAnchor,
	);
	const reasons = dedupeList(
		NOTEBOOK_RELEVANCE_PATTERNS.flatMap(({ pattern, reason }) =>
			texts.some((text) => pattern.test(text)) ? [reason] : [],
		),
	);
	if (reasons.length === 0) {
		return { shouldLoad: false, reasons: [], indexes: [], missingIndexes: [] };
	}

	const indexTargets = [
		{
			label: "Creative Loop Notebook",
			sourcePath: path.join(
				agentDir,
				"memory",
				"Creative Loop Notebook",
				"INDEX.md",
			),
		},
		{
			label: "Twin Notebook",
			sourcePath: path.join(agentDir, "memory", "Twin Notebook", "INDEX.md"),
		},
	];
	const indexes: WakeUpNotebookIndex[] = [];
	const missingIndexes: string[] = [];
	for (const target of indexTargets) {
		if (!existsSync(target.sourcePath)) {
			missingIndexes.push(target.sourcePath);
			continue;
		}
		indexes.push({
			label: target.label,
			sourcePath: target.sourcePath,
			summaryLines: summarizeNotebookIndex(
				readRequiredText(target.sourcePath),
			).slice(0, 7),
		});
	}
	return { shouldLoad: true, reasons, indexes, missingIndexes };
}

function collectNotebookRelevanceTexts(
	canonicalTask: CanonicalTaskCapsule,
	structuredArtifact: StructuredArtifactAnchor,
	journalAnchor: CanonicalJournalAnchor,
): string[] {
	return [
		canonicalTask.goal,
		canonicalTask.nextStep,
		canonicalTask.phase,
		...canonicalTask.files,
		structuredArtifact.userGoal,
		structuredArtifact.exactNextTask,
		structuredArtifact.currentPhase,
		...structuredArtifact.filesNextAgentMustRead,
		journalAnchor.goal,
		...journalAnchor.done,
		...journalAnchor.inProgress,
		...journalAnchor.nextSteps,
		...journalAnchor.supportingNotes,
	]
		.filter(
			(text): text is string =>
				typeof text === "string" && text.trim().length > 0,
		)
		.map((text) => text.trim());
}

function summarizeNotebookIndex(content: string): string[] {
	const lines = normalizeSoulText(stripFrontmatter(content))
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
	const summary: string[] = [];
	for (const line of lines) {
		if (summary.length >= 8) {
			break;
		}
		if (line.startsWith("#")) {
			const heading = normalizeInlineMarkdown(line.replace(/^#+\s*/, ""));
			if (
				heading &&
				heading.toLowerCase() !== "twin notebook index" &&
				heading.toLowerCase() !== "creative loop notebook index"
			) {
				summary.push(`Focus: ${heading}`);
			}
			continue;
		}
		if (line.startsWith("- ") || line.startsWith("* ")) {
			const bullet = normalizeInlineMarkdown(line.slice(2));
			if (bullet) {
				summary.push(bullet);
			}
			continue;
		}
		if (/^\d+\.\s+/.test(line)) {
			const bullet = normalizeInlineMarkdown(line.replace(/^\d+\.\s+/, ""));
			if (bullet) {
				summary.push(bullet);
			}
		}
	}
	return summary.length > 0
		? dedupeList(summary)
		: ["Index exists but no compact retrieval lines were extracted."];
}

function formatWakeUpNotebookContext(context: WakeUpNotebookContext): string[] {
	if (!context.shouldLoad) {
		return [];
	}
	const lines = [
		"## Notebook Context",
		"- Conditional index-first loading is active because the canonical wake-up task is creative/taste/design relevant.",
		...context.reasons.map((reason) => `- Trigger: ${reason}.`),
		"- Load full Notebook loop files only if an index or canonical journal anchor identifies a relevant artifact.",
	];
	for (const index of context.indexes) {
		lines.push(
			"",
			`### ${index.label}`,
			`Source: \`${index.sourcePath}\``,
			...index.summaryLines.map((line) => `- ${line}`),
		);
	}
	if (context.missingIndexes.length > 0) {
		lines.push(
			"",
			"### Missing Notebook Indexes",
			...context.missingIndexes.map((sourcePath) => `- ${sourcePath}`),
		);
	}
	return lines;
}

function buildWakeUpMemoryItems(context: WakeUpContext): MemoryItem[] {
	const items: MemoryItem[] = [];
	const now = new Date().toISOString();
	const baseContext = {
		now,
		source: "system" as const,
		sessionId:
			context.structuredArtifact.timestamp ??
			context.journalAnchor.entryDate ??
			context.workspaceName,
		taskId:
			context.structuredArtifact.timestamp ??
			context.journalAnchor.entryDate ??
			context.workspaceName,
	};

	for (const entry of context.supplementalDoctrine) {
		for (const line of entry.summaryLines) {
			items.push(
				doctrineAnchorToMemoryItem({
					path: entry.sourcePath,
					summary: line,
					priority: "guidance",
					context: { ...baseContext, source: "doctrine" },
				}),
			);
		}
	}

	if (context.chiefSoulPath) {
		for (const line of context.chiefSoulPriorities) {
			items.push(
				doctrineAnchorToMemoryItem({
					path: context.chiefSoulPath,
					summary: line,
					priority: "identity",
					context: { ...baseContext, source: "doctrine" },
				}),
			);
		}
	}

	for (const line of context.canonicalSoulPriorities) {
		items.push(
			doctrineAnchorToMemoryItem({
				path: context.canonicalSoulPath,
				summary: line,
				priority: "hard-stop",
				context: { ...baseContext, source: "doctrine" },
			}),
		);
	}

	if (context.chiefContinuityPath) {
		for (const line of context.chiefContinuityPriorities) {
			items.push(
				doctrineAnchorToMemoryItem({
					path: context.chiefContinuityPath,
					summary: line,
					priority: "identity",
					context: { ...baseContext, source: "doctrine" },
				}),
			);
		}
	}

	items.push(
		...memoryItemsFromWorkingState({
			state: buildWakeUpCognitiveWorkingState(context),
			context: baseContext,
		}),
	);
	items.push(
		...memoryItemsFromCompanionRecords({
			records: context.candidateCognitiveRecords,
			context: baseContext,
		}),
	);

	return items;
}

function formatWakeUpMemoryRetrievalSummary(context: WakeUpContext): string[] {
	const retrieval = retrieveMemory(buildWakeUpMemoryItems(context), "wake-up", {
		query: [
			context.canonicalTask.goal,
			context.canonicalTask.nextStep,
			context.journalAnchor.goal,
		]
			.filter((value): value is string => Boolean(value?.trim()))
			.join("\n"),
		taskId:
			context.structuredArtifact.timestamp ??
			context.journalAnchor.entryDate ??
			context.workspaceName,
		sessionId:
			context.structuredArtifact.timestamp ??
			context.journalAnchor.entryDate ??
			context.workspaceName,
		activePaths: context.canonicalTask.files,
		maxItems: 10,
	});
	return renderWakeUpMemoryRetrievalSummary(retrieval);
}

function renderWakeUpMemoryRetrievalSummary(
	retrieval: MemoryRetrievalResult,
): string[] {
	const lines = [
		"## Retrieval-Backed Wake-Up Selection",
		`Status: ${retrieval.status}`,
		`Mode: ${retrieval.mode}`,
	];

	if (retrieval.query) {
		lines.push(`Query: ${clipWakeUpValue(retrieval.query, 180)}`);
	}
	if (retrieval.items.length === 0) {
		lines.push("No typed memory items were admitted by wake-up retrieval.");
		return lines;
	}

	lines.push("Selected memory items:");
	for (const candidate of retrieval.items.slice(0, 6)) {
		const label = candidate.item.kind.replaceAll("_", " ");
		const preview =
			candidate.item.kind === "goal"
				? candidate.item.summary
				: candidate.item.kind === "checkpoint"
					? (candidate.item.nextMove ??
						candidate.item.whatChanged[0] ??
						candidate.item.whatLearned[0] ??
						"checkpoint")
					: candidate.item.kind === "fact"
						? candidate.item.claim
						: candidate.item.kind === "question"
							? candidate.item.question
							: candidate.item.kind === "decision"
								? candidate.item.decision
								: candidate.item.kind === "file_evidence"
									? `${candidate.item.path}: ${candidate.item.excerpt}`
									: candidate.item.kind === "doctrine_anchor"
										? `${candidate.item.path}: ${candidate.item.summary}`
										: candidate.item.query;
		lines.push(
			`- ${label} [${candidate.score}]: ${clipWakeUpValue(preview, 160)}`,
		);
	}

	if (retrieval.conflictingItems.length > 0) {
		lines.push(
			`Conflicts: ${retrieval.conflictingItems.length} typed memory item(s) remain in tension.`,
		);
	}

	return lines;
}

function formatWakeUpSummary(context: WakeUpContext): string {
	const lines = [
		"# Wake-Up",
		"",
		"## Active Workspace",
		`Workspace: \`${context.cwd}\``,
		`Project: \`${context.workspaceName}\``,
		...(context.codeWordAnchor
			? [
					"",
					"## Code Word Anchor",
					...formatWakeUpCodeWordAnchor(context.codeWordAnchor),
				]
			: []),
		"",
		"## Canonical Task Capsule",
		...formatCanonicalTaskCapsule(context.canonicalTask),
		"",
		...formatWakeUpMemoryRetrievalSummary(context),
		"",
		...formatWakeUpCognitiveSummary(context),
		"",
		"## Top Priority: Chief SOUL.md",
		...formatSoulSection(
			context.chiefSoulPath,
			context.chiefSoulPriorities,
			"Chief SOUL.md is not present.",
		),
		"",
		"## Canonical Companion SOUL.md",
		...formatSoulSection(
			context.canonicalSoulPath,
			context.canonicalSoulPriorities,
		),
		"",
		"## Chief Continuity Field",
		...formatSoulSection(
			context.chiefContinuityPath,
			context.chiefContinuityPriorities,
			"Chief continuity field is not present.",
		),
		"",
		"## Structured Session Artifact Anchor",
		...formatStructuredArtifactAnchor(context.structuredArtifact),
		"",
		"## Canonical Journal Anchor",
		...formatCanonicalJournalAnchor(context.journalAnchor),
	];

	if (context.supplementalDoctrine.length > 0) {
		lines.push(
			"",
			"## Supplemental Global Doctrine",
			"- Compact doctrine summaries loaded for runtime assembly beyond the SOUL chain.",
			...context.supplementalDoctrine.flatMap((entry) =>
				formatSupplementalDoctrineEntry(entry),
			),
		);
	}
	if (context.wakeUpBudget.includeJournalHistory) {
		lines.push("", "## Journal History", ...context.journalSummaries);
	}
	if (context.wakeUpBudget.includeSessionResidue) {
		lines.push(
			"",
			"## Supplementary Session Context",
			"- Treat session/compacted context as supporting residue, not authoritative state.",
			"- If session/compacted context conflicts with the canonical journal anchor, the canonical journal anchor wins.",
			...context.sessionSummaries,
		);
	}
	if (context.wakeUpBudget.includeHardeningSummaries) {
		lines.push(
			"",
			"## Hardening",
			...formatHardeningSummaries(context.hardeningSummaries),
		);
	}

	if (context.notebookContext.shouldLoad) {
		lines.push("", ...formatWakeUpNotebookContext(context.notebookContext));
	}

	lines.push("", "## Memory", context.memorySummary);

	if (context.wakeUpBudget.includeCompanionContinuity) {
		lines.push("", ...context.companionSummary);
	}

	return lines.join("\n");
}

function isCandidateCognitiveSelectedOption(record: CompanionRecord): boolean {
	return (
		record.family === "observation" &&
		record.tags.includes("cognitive-option") &&
		record.tags.includes("selected") &&
		record.content.trim().length > 0
	);
}

function isCandidateCognitiveBlockingUncertainty(
	record: CompanionRecord,
): boolean {
	return (
		record.family === "observation" &&
		record.tags.includes("cognitive-uncertainty") &&
		record.tags.includes("blocking")
	);
}

function isCandidateCognitiveBelief(record: CompanionRecord): boolean {
	return (
		record.family === "observation" &&
		record.tags.includes("cognitive-belief") &&
		(record.claimLevel === "fact" || record.claimLevel === "inference")
	);
}

function candidateCognitivePriority(record: CompanionRecord): number {
	if (isCandidateCognitiveSelectedOption(record)) {
		return 0;
	}
	if (isCandidateCognitiveBlockingUncertainty(record)) {
		return 1;
	}
	if (isCandidateCognitiveBelief(record)) {
		return 2;
	}
	if (
		record.family === "observation" &&
		record.tags.includes("cognitive-option")
	) {
		return 3;
	}
	if (
		record.family === "observation" &&
		record.tags.includes("cognitive-uncertainty")
	) {
		return 4;
	}
	return 5;
}

function candidateCognitiveStalenessRank(record: CompanionRecord): number {
	if (
		record.supersededByIds.length > 0 ||
		record.promotionStage === "superseded"
	) {
		return 2;
	}
	if (record.supersedesIds.length > 0) {
		return 0;
	}
	return 1;
}

function compareCandidateCognitiveRecords(
	left: CompanionRecord,
	right: CompanionRecord,
): number {
	const staleDelta =
		candidateCognitiveStalenessRank(left) -
		candidateCognitiveStalenessRank(right);
	if (staleDelta !== 0) {
		return staleDelta;
	}

	const priorityDelta =
		candidateCognitivePriority(left) - candidateCognitivePriority(right);
	if (priorityDelta !== 0) {
		return priorityDelta;
	}

	if (
		isCandidateCognitiveBelief(left) &&
		isCandidateCognitiveBelief(right) &&
		left.confidence !== right.confidence
	) {
		return right.confidence - left.confidence;
	}

	if (left.updatedAt !== right.updatedAt) {
		return right.updatedAt.localeCompare(left.updatedAt);
	}

	if (left.confidence !== right.confidence) {
		return right.confidence - left.confidence;
	}

	return left.id.localeCompare(right.id);
}

function findSelectedCandidateCognitiveOption(
	records: CompanionRecord[],
): CompanionRecord | undefined {
	return records.find((record) => isCandidateCognitiveSelectedOption(record));
}

function collectCandidateCognitiveRecords(
	cwd: string,
	companionRootDir: string,
	workspaceName: string,
): CompanionRecord[] {
	if (!existsSync(companionRootDir)) {
		return [];
	}

	const store = CompanionStore.forWorkspace(companionRootDir, cwd);
	try {
		return retrieveRelevantRecords(store.readObjects(), {
			scopes: [{ type: "project", id: workspaceName }],
			includeSubjective: true,
			maxResults: 12,
			query: {
				family: "observation",
				promotionStage: "candidate",
				tags: ["cognitive"],
			},
		})
			.map(({ record }) => record)
			.sort(compareCandidateCognitiveRecords)
			.slice(0, 4);
	} catch {
		return [];
	}
}

function buildWakeUpCognitiveWorkingState(
	context: WakeUpContext,
): WorkingState {
	const goal =
		context.canonicalTask.goal ??
		context.journalAnchor.goal ??
		context.structuredArtifact.userGoal ??
		"";
	const workingState = createWorkingState(goal);
	if (context.canonicalTask.phase === "planning") {
		workingState.taskType = "analysis";
	} else if (context.canonicalTask.phase === "done") {
		workingState.taskType = "review";
	}

	if (context.canonicalTask.nextStep) {
		workingState.nextStep = context.canonicalTask.nextStep;
		if (!workingState.pendingActions.includes(context.canonicalTask.nextStep)) {
			workingState.pendingActions.push(context.canonicalTask.nextStep);
		}
	}

	for (const filePath of context.canonicalTask.files) {
		workingState.activeFiles.push({
			path: filePath,
			status: "reading",
			lastReadRegions: [],
		});
	}

	if (context.journalAnchor.goal) {
		workingState.establishedFacts.push(
			`Canonical journal objective: ${context.journalAnchor.goal}`,
		);
	}
	if (context.structuredArtifact.userGoal) {
		workingState.establishedFacts.push(
			`Structured artifact task anchor: ${context.structuredArtifact.userGoal}`,
		);
	}
	if (
		context.structuredArtifact.exactNextTask &&
		!isLowSignalTaskText(context.structuredArtifact.exactNextTask)
	) {
		workingState.establishedFacts.push(
			`Structured artifact next task: ${context.structuredArtifact.exactNextTask}`,
		);
	}
	for (const item of context.journalAnchor.inProgress.slice(0, 2)) {
		workingState.establishedFacts.push(`Journal in progress: ${item}`);
	}
	for (const item of context.journalAnchor.done.slice(0, 1)) {
		workingState.establishedFacts.push(`Journal done: ${item}`);
	}
	for (const item of context.journalAnchor.blocked.slice(0, 2)) {
		workingState.openQuestions.push(`Blocked: ${item}`);
	}
	for (const item of context.canonicalTask.ambiguity.slice(0, 3)) {
		workingState.openQuestions.push(`Ambiguity: ${item}`);
	}

	for (const record of context.candidateCognitiveRecords) {
		if (record.family !== "observation") {
			continue;
		}
		if (record.tags.includes("cognitive-belief")) {
			workingState.establishedFacts.push(
				`Candidate cognitive memory: ${record.content}`,
			);
			continue;
		}
		if (record.tags.includes("cognitive-uncertainty")) {
			workingState.openQuestions.push(
				`Candidate cognitive memory: ${record.content}`,
			);
			continue;
		}
		if (record.tags.includes("cognitive-option")) {
			workingState.establishedFacts.push(
				`Candidate cognitive option: ${record.content}`,
			);
		}
	}

	const selectedCandidateOption = findSelectedCandidateCognitiveOption(
		context.candidateCognitiveRecords,
	);
	if (
		!context.canonicalTask.nextStep &&
		selectedCandidateOption?.family === "observation"
	) {
		workingState.nextStep = selectedCandidateOption.content;
		if (
			!workingState.pendingActions.includes(selectedCandidateOption.content)
		) {
			workingState.pendingActions.push(selectedCandidateOption.content);
		}
		workingState.establishedFacts.push(
			`Candidate cognitive fallback next step: ${selectedCandidateOption.content}`,
		);
	}

	return workingState;
}

function formatWakeUpCognitiveSummary(context: WakeUpContext): string[] {
	const cognitiveCore = createDefaultCognitiveCore();
	const state = cognitiveCore.buildState({
		userPrompt:
			context.canonicalTask.nextStep ??
			context.canonicalTask.goal ??
			"Recover the canonical wake-up thread",
		workingState: buildWakeUpCognitiveWorkingState(context),
		taskMemory: null,
	});
	const rendered = cognitiveCore.renderResponse(state);
	const lines = [
		"## Cognitive / World-Model Summary",
		"- Derived from canonical task capsule, structured artifact, and journal anchor first.",
		context.candidateCognitiveRecords.length > 0
			? "- Candidate-scoped cognitive companion memory can inform reconstruction as lower-precedence support only."
			: "- No candidate-scoped cognitive companion memory was needed for this wake-up reconstruction.",
		`Summary: ${rendered.summary}`,
	];

	if (rendered.findings.length > 0) {
		lines.push("Findings:");
		for (const finding of rendered.findings.slice(0, 4)) {
			lines.push(`- ${clipWakeUpValue(finding, 180)}`);
		}
	}
	if (state.uncertainties.length > 0) {
		lines.push("Uncertainties:");
		for (const uncertainty of state.uncertainties.slice(0, 3)) {
			lines.push(
				`- ${uncertainty.blocking ? "Blocking" : "Non-blocking"}: ${clipWakeUpValue(uncertainty.statement, 180)}`,
			);
		}
	}
	if (state.options.length > 0) {
		lines.push("Options:");
		for (const option of state.options.slice(0, 3)) {
			lines.push(`- ${clipWakeUpValue(option.title, 140)} [${option.kind}]`);
		}
	}
	if (context.candidateCognitiveRecords.length > 0) {
		lines.push("Candidate cognitive support:");
		for (const record of context.candidateCognitiveRecords.slice(0, 3)) {
			if (record.family === "observation") {
				lines.push(`- ${clipWakeUpValue(record.content, 180)}`);
			}
		}
	}
	if (rendered.nextStep) {
		lines.push(`Next Step: ${clipWakeUpValue(rendered.nextStep, 180)}`);
	}

	return lines;
}

function formatWakeUpDoctrinePacket(context: WakeUpContext): string {
	const lines = [
		"━━━ PRELOADED WAKE-UP DOCTRINE (already read before any skill consideration) ━━━",
		"Use this doctrine packet before reading or invoking any skill.",
		"",
	];

	let requiredReadIndex = 1;
	const pushSection = (
		label: string,
		sourcePath: string | undefined,
		fallback: string,
	) => {
		lines.push(`## Required Read ${requiredReadIndex} — ${label}`);
		if (!sourcePath) {
			lines.push(fallback, "");
			requiredReadIndex += 1;
			return;
		}
		lines.push(
			`Source: \`${sourcePath}\``,
			"```md",
			readRequiredText(sourcePath).trim(),
			"```",
			"",
		);
		requiredReadIndex += 1;
	};

	pushSection(
		"Chief SOUL.md",
		context.chiefSoulPath,
		"Chief SOUL.md is not present.",
	);
	pushSection(
		"Canonical Companion SOUL.md",
		context.canonicalSoulPath,
		"Canonical SOUL.md is not present.",
	);
	pushSection(
		"Chief Continuity Field",
		context.chiefContinuityPath,
		"Chief continuity field is not present.",
	);
	if (context.supplementalDoctrine.length > 0) {
		lines.push(
			"## Supplemental Global Doctrine (compact summaries within wake-up budget)",
		);
		for (const entry of context.supplementalDoctrine) {
			lines.push(...formatSupplementalDoctrineEntry(entry), "");
		}
	}
	lines.push(
		"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━",
	);
	return lines.join("\n");
}

function readRequiredText(filePath: string): string {
	if (!existsSync(filePath)) {
		throw new Error(`Wake-up requires ${filePath}, but it was not found.`);
	}
	return readFileSync(filePath, "utf8");
}

function formatSoulSection(
	sourcePath: string | undefined,
	priorities: string[],
	fallback = "Source: unavailable",
): string[] {
	if (!sourcePath) {
		return [fallback];
	}

	return [
		`Source: \`${sourcePath}\``,
		...priorities.map((line) => `- ${line}`),
	];
}

function summarizeSoul(content: string, soulPath: string): string[] {
	const lines = normalizeSoulText(stripFrontmatter(content))
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);

	const priorities: string[] = [];
	const personaRules: string[] = [];
	const importantHeadings =
		/always active|pre-flight|ground rules|limitations|non-negotiable|priority/i;

	for (
		let index = 0;
		index < lines.length && priorities.length < 6;
		index += 1
	) {
		const line = lines[index];
		if (line.startsWith("#")) {
			const heading = line.replace(/^#+\s*/, "");
			if (
				importantHeadings.test(heading) &&
				!priorities.includes(`Focus: ${heading}`)
			) {
				priorities.push(`Focus: ${heading}`);
			}
			continue;
		}

		if (line.startsWith("- ") || line.startsWith("* ")) {
			const bullet = normalizeInlineMarkdown(line.slice(2));
			if (bullet && !priorities.includes(bullet)) {
				priorities.push(bullet);
			}
			continue;
		}

		if (/^\d+\.\s+/.test(line)) {
			const bullet = normalizeInlineMarkdown(line.replace(/^\d+\.\s+/, ""));
			if (bullet && personaRules.length < 3 && !personaRules.includes(bullet)) {
				personaRules.push(bullet);
			}
			if (bullet && !priorities.includes(bullet)) {
				priorities.push(bullet);
			}
			continue;
		}

		const prose = normalizeInlineMarkdown(line);
		if (prose && priorities.length < 6 && !priorities.includes(prose)) {
			priorities.push(prose);
		}
	}

	for (const rule of personaRules) {
		if (!priorities.includes(rule)) {
			priorities.push(rule);
		}
	}

	if (priorities.length === 0) {
		throw new Error(
			`Wake-up could not extract actionable priorities from ${soulPath}.`,
		);
	}

	return priorities;
}

type StructuredArtifactCandidate = {
	timestamp: string | undefined;
	userGoal: string | undefined;
	companionOrientation: string | undefined;
	companionRationale: string | undefined;
	companionSignal: string | undefined;
	companionCertainty: string | undefined;
	companionPreservedContinuity: boolean | undefined;
	currentPhase: string | undefined;
	exactNextTask: string | undefined;
	filesNextAgentMustRead: string[];
	latestCheckpoint: StructuredArtifactCheckpoint | undefined;
	ambiguity: string[];
	hasMeaningfulTaskAnchor: boolean;
};

function buildStructuredArtifactCandidate(
	yamlBlock: string,
): StructuredArtifactCandidate {
	const parsed = parseSimpleYaml(yamlBlock);
	const sessionHeader = getNestedObject(parsed, "session_header");
	const workstreamState = getNestedObject(parsed, "workstream_state");
	const handoffState = getNestedObject(parsed, "handoff_state");
	const humanSummary = getNestedObject(parsed, "human_summary");
	const ambiguity: string[] = [];
	const userGoal = getString(sessionHeader, "user_goal");
	const checkpointArtifacts = extractCheckpointArtifactsFromYaml(yamlBlock);
	const latestCheckpoint = checkpointArtifacts.at(-1);
	const handoffExactNextTask = getString(handoffState, "exact_next_task");
	const workstreamNextRequiredAction = getString(
		workstreamState,
		"next_required_action",
	);
	const humanSummaryNextStep = getString(
		humanSummary,
		"short_plain_english_next_step",
	);
	const exactNextTask =
		(handoffExactNextTask && !isLowSignalTaskText(handoffExactNextTask)
			? handoffExactNextTask
			: undefined) ||
		(latestCheckpoint?.nextMove &&
		!isLowSignalTaskText(latestCheckpoint.nextMove)
			? latestCheckpoint.nextMove
			: undefined) ||
		(workstreamNextRequiredAction &&
		!isLowSignalTaskText(workstreamNextRequiredAction)
			? workstreamNextRequiredAction
			: undefined) ||
		humanSummaryNextStep ||
		handoffExactNextTask ||
		workstreamNextRequiredAction;
	const filesNextAgentMustRead = getStringArray(
		handoffState,
		"files_next_agent_must_read",
	);
	const checkpointFiles = latestCheckpoint?.activeFiles ?? [];
	const hasMeaningfulTaskAnchor =
		!isLowSignalTaskText(userGoal) || !isLowSignalTaskText(exactNextTask);

	if (!userGoal) {
		ambiguity.push("Structured artifact is missing session_header.user_goal.");
	} else if (isLowSignalTaskText(userGoal)) {
		ambiguity.push(
			`Structured artifact user_goal is low-signal: ${JSON.stringify(userGoal)}.`,
		);
	}
	if (!exactNextTask) {
		ambiguity.push("Structured artifact is missing an exact next-task field.");
	} else if (isLowSignalTaskText(exactNextTask)) {
		ambiguity.push(
			`Structured artifact exact next task is low-signal: ${JSON.stringify(exactNextTask)}.`,
		);
	}
	if (checkpointArtifacts.length > 0 && !latestCheckpoint?.nextMove) {
		ambiguity.push(
			"Structured artifact checkpoint_artifacts are present but the latest checkpoint has no nextMove.",
		);
	}
	if (filesNextAgentMustRead.length === 0 && checkpointFiles.length === 0) {
		ambiguity.push(
			"Structured artifact does not name any files the next agent must read.",
		);
	}

	return {
		timestamp: getString(sessionHeader, "timestamp_end"),
		userGoal,
		companionOrientation: getString(sessionHeader, "companion_orientation"),
		companionRationale: getString(sessionHeader, "companion_rationale"),
		companionSignal: getString(sessionHeader, "companion_signal"),
		companionCertainty: getString(sessionHeader, "companion_certainty"),
		companionPreservedContinuity: getBoolean(
			sessionHeader,
			"companion_preserved_continuity",
		),
		currentPhase: getString(workstreamState, "current_phase"),
		exactNextTask,
		filesNextAgentMustRead:
			filesNextAgentMustRead.length > 0
				? filesNextAgentMustRead
				: checkpointFiles,
		latestCheckpoint,
		ambiguity,
		hasMeaningfulTaskAnchor,
	};
}

function isLowSignalTaskText(value: string | undefined): boolean {
	if (!value) {
		return true;
	}

	const normalized = value
		.toLowerCase()
		.replace(/[.!?,]/g, "")
		.replace(/\s+/g, " ")
		.trim();

	if (
		/\bcode[-\s]*word\b/.test(normalized) &&
		/\bcompact(?:ing)?\b/.test(normalized)
	) {
		return true;
	}

	return new Set([
		"yes",
		"yes chief",
		"ok",
		"ok chief",
		"okay",
		"okay chief",
		"got it",
		"got it chief",
		"thanks",
		"thanks chief",
		"thank you",
		"thank you chief",
		"perfect",
		"sounds good",
		"sounds good chief",
		"continue",
		"continue chief",
	]).has(normalized);
}

function formatStructuredArtifactTaskTexts(
	candidate: StructuredArtifactCandidate,
): string {
	const taskTexts = [candidate.userGoal, candidate.exactNextTask].filter(
		(value): value is string => Boolean(value?.trim()),
	);
	return taskTexts.length > 0
		? taskTexts.map((value) => JSON.stringify(value)).join(", ")
		: "none";
}

function extractStructuredArtifactAnchor(
	journalPath: string | undefined,
	contentOverride?: string,
): StructuredArtifactAnchor {
	if (!journalPath || (!contentOverride && !existsSync(journalPath))) {
		return {
			sourcePath: journalPath,
			timestamp: undefined,
			recoveredTaskTimestamp: undefined,
			userGoal: undefined,
			companionOrientation: undefined,
			companionRationale: undefined,
			companionSignal: undefined,
			companionCertainty: undefined,
			companionPreservedContinuity: undefined,
			currentPhase: undefined,
			exactNextTask: undefined,
			filesNextAgentMustRead: [],
			latestCheckpoint: undefined,
			ambiguity: [
				"No structured session artifact was found in the latest canonical journal entry.",
			],
		};
	}

	const content = contentOverride ?? readFileSync(journalPath, "utf8");
	const yamlBlocks = extractYamlBlocks(content);
	if (yamlBlocks.length === 0) {
		return {
			sourcePath: journalPath,
			timestamp: undefined,
			recoveredTaskTimestamp: undefined,
			userGoal: undefined,
			companionOrientation: undefined,
			companionRationale: undefined,
			companionSignal: undefined,
			companionCertainty: undefined,
			companionPreservedContinuity: undefined,
			currentPhase: undefined,
			exactNextTask: undefined,
			filesNextAgentMustRead: [],
			latestCheckpoint: undefined,
			ambiguity: [
				"The latest canonical journal entry has no structured session artifact.",
			],
		};
	}

	const candidates = yamlBlocks.map(buildStructuredArtifactCandidate);
	const latest = candidates.at(-1);
	if (!latest) {
		return {
			sourcePath: journalPath,
			timestamp: undefined,
			recoveredTaskTimestamp: undefined,
			userGoal: undefined,
			companionOrientation: undefined,
			companionRationale: undefined,
			companionSignal: undefined,
			companionCertainty: undefined,
			companionPreservedContinuity: undefined,
			currentPhase: undefined,
			exactNextTask: undefined,
			filesNextAgentMustRead: [],
			latestCheckpoint: undefined,
			ambiguity: [
				"The latest canonical journal entry has no structured session artifact.",
			],
		};
	}

	const ambiguity = [...latest.ambiguity];
	const recoveredTaskAnchor = latest.hasMeaningfulTaskAnchor
		? undefined
		: [...candidates]
				.reverse()
				.find((candidate) => candidate.hasMeaningfulTaskAnchor);
	const taskSource = recoveredTaskAnchor ?? latest;
	const filesNextAgentMustRead =
		latest.filesNextAgentMustRead.length > 0
			? latest.filesNextAgentMustRead
			: taskSource.filesNextAgentMustRead;

	if (!latest.hasMeaningfulTaskAnchor) {
		if (
			latest.latestCheckpoint?.nextMove &&
			!isLowSignalTaskText(latest.latestCheckpoint.nextMove)
		) {
			ambiguity.push(
				`Latest structured artifact task fields were low-signal (${formatStructuredArtifactTaskTexts(latest)}); recovered the continuation anchor from handoff_state.checkpoint_artifacts in artifact \`${latest.timestamp ?? "unknown"}\`.`,
			);
		} else if (recoveredTaskAnchor) {
			ambiguity.push(
				`Latest structured artifact task fields were low-signal (${formatStructuredArtifactTaskTexts(latest)}); recovered the task anchor from earlier artifact \`${recoveredTaskAnchor.timestamp ?? "unknown"}\` in the same journal file.`,
			);
		} else {
			ambiguity.push(
				`Latest structured artifact task fields were low-signal (${formatStructuredArtifactTaskTexts(latest)}), and no earlier structured artifact in the same journal file provided a stronger task anchor.`,
			);
		}
	}

	return {
		sourcePath: journalPath,
		timestamp: latest.timestamp,
		recoveredTaskTimestamp:
			recoveredTaskAnchor && recoveredTaskAnchor !== latest
				? recoveredTaskAnchor.timestamp
				: undefined,
		userGoal: taskSource.userGoal,
		companionOrientation: latest.companionOrientation,
		companionRationale: latest.companionRationale,
		companionSignal: latest.companionSignal,
		companionCertainty: latest.companionCertainty,
		companionPreservedContinuity: latest.companionPreservedContinuity,
		currentPhase: latest.currentPhase,
		exactNextTask: taskSource.exactNextTask,
		filesNextAgentMustRead,
		latestCheckpoint: latest.latestCheckpoint,
		ambiguity: dedupeList(ambiguity),
	};
}

function deriveCanonicalTaskCapsule(
	structuredArtifact: StructuredArtifactAnchor,
	journalAnchor: CanonicalJournalAnchor,
): CanonicalTaskCapsule {
	const structuredGoal =
		structuredArtifact.userGoal &&
		!isLowSignalTaskText(structuredArtifact.userGoal)
			? structuredArtifact.userGoal
			: undefined;
	const structuredNextStep =
		structuredArtifact.exactNextTask &&
		!isLowSignalTaskText(structuredArtifact.exactNextTask)
			? structuredArtifact.exactNextTask
			: undefined;
	const goal = structuredGoal ?? journalAnchor.goal;
	const nextStep = structuredNextStep ?? journalAnchor.nextSteps[0];
	const phase = structuredArtifact.currentPhase;
	const files = structuredArtifact.filesNextAgentMustRead;
	const ambiguity = dedupeList([
		...structuredArtifact.ambiguity,
		...journalAnchor.ambiguity,
	]);
	const provenance = {
		goal: structuredGoal
			? "structured-artifact"
			: journalAnchor.goal
				? "journal-anchor"
				: "unknown",
		nextStep: structuredNextStep
			? "structured-artifact"
			: journalAnchor.nextSteps[0]
				? "journal-anchor"
				: "unknown",
		phase: structuredArtifact.currentPhase ? "structured-artifact" : "unknown",
		files:
			structuredArtifact.filesNextAgentMustRead.length > 0
				? "structured-artifact"
				: "unknown",
	} satisfies CanonicalTaskCapsule["provenance"];

	return { goal, nextStep, phase, files, provenance, ambiguity };
}

function formatCanonicalTaskCapsule(capsule: CanonicalTaskCapsule): string[] {
	const lines = [
		"Carry forward only this scoped task capsule as the default continuity anchor.",
	];

	if (capsule.goal) {
		lines.push(`Goal: ${clipWakeUpValue(capsule.goal)}`);
	}
	if (capsule.nextStep) {
		lines.push(`Next Step: ${clipWakeUpValue(capsule.nextStep)}`);
	}
	if (capsule.phase) {
		lines.push(`Phase: ${capsule.phase}`);
	}
	if (capsule.files.length > 0) {
		lines.push(...capsule.files.map((filePath) => `File: ${filePath}`));
	}
	lines.push("Authority provenance:");
	lines.push(`- Goal: ${capsule.provenance.goal}`);
	lines.push(`- Next Step: ${capsule.provenance.nextStep}`);
	lines.push(`- Phase: ${capsule.provenance.phase}`);
	lines.push(`- Files: ${capsule.provenance.files}`);
	if (capsule.ambiguity.length > 0) {
		lines.push(...capsule.ambiguity.map((item) => `Ambiguity: ${item}`));
	}

	return lines;
}

function formatWakeUpCodeWordAnchor(anchor: WakeUpCodeWordAnchor): string[] {
	const lines = [`Code word: \`${anchor.codeWord}\``];
	if (!anchor.found) {
		lines.push(
			"Status: not found; falling back to latest canonical journal continuity.",
		);
	} else {
		lines.push("Status: found");
	}
	if (anchor.sourcePath) {
		lines.push(`Source: \`${anchor.sourcePath}\``);
	}
	if (anchor.occurrenceLine !== undefined) {
		lines.push(`Occurrence line: ${anchor.occurrenceLine}`);
	}
	if (anchor.structuredArtifactStartLine !== undefined) {
		lines.push(
			`Code-word artifact starts at line: ${anchor.structuredArtifactStartLine}`,
		);
	}
	if (anchor.compactionStartLine !== undefined) {
		lines.push(
			`Selected payload starts at line: ${anchor.compactionStartLine}`,
		);
	}
	if (anchor.compactionHeading) {
		lines.push(`Selected payload heading: ${anchor.compactionHeading}`);
	}
	lines.push(
		"Selection rule: the code-word checkpoint is routing metadata; the following compaction block is the task/doctrine payload.",
	);
	if (anchor.ambiguity.length > 0) {
		lines.push(
			...anchor.ambiguity.map((item) => `Code-word ambiguity: ${item}`),
		);
	}
	return lines;
}

function formatStructuredArtifactAnchor(
	anchor: StructuredArtifactAnchor,
): string[] {
	const lines = [
		anchor.sourcePath
			? `Source: \`${anchor.sourcePath}\``
			: "Source: unavailable",
		anchor.timestamp
			? `Artifact timestamp: \`${anchor.timestamp}\``
			: "Artifact timestamp: unknown",
		"Authoritative structured carry-forward: latest embedded session artifact in the canonical journal file.",
	];

	if (anchor.userGoal) {
		lines.push(`Previous task anchor: ${clipWakeUpValue(anchor.userGoal)}`);
	}
	if (anchor.recoveredTaskTimestamp) {
		lines.push(
			`Artifact task recovery source: \`${anchor.recoveredTaskTimestamp}\``,
		);
	}
	if (anchor.currentPhase) {
		lines.push(`Artifact phase: ${anchor.currentPhase}`);
	}
	if (anchor.companionOrientation) {
		lines.push(`Artifact companion: ${anchor.companionOrientation}`);
	}
	if (anchor.companionRationale) {
		lines.push(
			`Artifact rationale: ${clipWakeUpValue(anchor.companionRationale)}`,
		);
	}
	if (
		anchor.companionSignal ||
		anchor.companionCertainty ||
		anchor.companionPreservedContinuity !== undefined
	) {
		lines.push(
			`Artifact routing: signal=${anchor.companionSignal ?? "unknown"}, certainty=${anchor.companionCertainty ?? "unknown"}, preservedContinuity=${anchor.companionPreservedContinuity === undefined ? "unknown" : anchor.companionPreservedContinuity ? "yes" : "no"}`,
		);
	}
	if (anchor.exactNextTask) {
		lines.push(`Artifact next task: ${clipWakeUpValue(anchor.exactNextTask)}`);
	}
	if (anchor.latestCheckpoint) {
		if (anchor.latestCheckpoint.id) {
			lines.push(`Artifact checkpoint id: ${anchor.latestCheckpoint.id}`);
		}
		if (anchor.latestCheckpoint.nextMove) {
			lines.push(
				`Artifact checkpoint next move: ${clipWakeUpValue(anchor.latestCheckpoint.nextMove)}`,
			);
		}
		for (const item of anchor.latestCheckpoint.whatChanged.slice(0, 2)) {
			lines.push(`Artifact checkpoint changed: ${clipWakeUpValue(item)}`);
		}
	}
	if (anchor.filesNextAgentMustRead.length > 0) {
		lines.push(
			...anchor.filesNextAgentMustRead.map(
				(filePath) => `Artifact file: ${filePath}`,
			),
		);
	}
	if (anchor.ambiguity.length > 0) {
		lines.push(
			...anchor.ambiguity.map((item) => `Artifact ambiguity: ${item}`),
		);
	}

	return lines;
}

function extractCanonicalJournalAnchor(
	journalPath: string | undefined,
	contentOverride?: string,
): CanonicalJournalAnchor {
	if (!journalPath || (!contentOverride && !existsSync(journalPath))) {
		return {
			sourcePath: journalPath,
			entryDate: undefined,
			goal: undefined,
			done: [],
			inProgress: [],
			blocked: [],
			nextSteps: [],
			ambiguity: ["No canonical journal entry was found."],
			supportingNotes: [],
		};
	}

	const content = stripFrontmatter(
		contentOverride ?? readFileSync(journalPath, "utf8"),
	);
	const lines = content.split(/\r?\n/);
	const goalIndices = findHeadingIndices(
		lines,
		"### 🎯 What Chief 'Lesz' Was Building",
	);
	const goalIndex = goalIndices.at(-1) ?? -1;
	const anchorStart = goalIndex >= 0 ? goalIndex : 0;
	const goal =
		collectParagraphAfter(lines, goalIndex) ??
		collectLabeledValue(lines, anchorStart, /^\*\*Goal\*\*:\s*(.+)$/);
	const progressIndex = findNextLine(
		lines,
		anchorStart,
		(line) => line.trim() === "### 📊 Progress State",
	);
	const progress = parseProgressState(lines, progressIndex);
	const nextStepsIndex = findNextLine(lines, anchorStart, (line) =>
		/^\*\*Next Steps:\*\*:?\s*$/.test(line.trim()),
	);
	const nextSteps = collectListAfter(lines, nextStepsIndex);
	const ambiguity: string[] = [];
	const supportingNotes: string[] = [];

	if (!goal) {
		ambiguity.push(
			"Current objective could not be inferred confidently from the latest journal entry.",
		);
	}
	if (
		progress.done.length === 0 &&
		progress.inProgress.length === 0 &&
		progress.blocked.length === 0
	) {
		ambiguity.push(
			"Done/in-progress/blocked state is missing from the latest journal entry.",
		);
	}
	if (nextSteps.length === 0) {
		ambiguity.push("Next steps are not explicit in the latest journal entry.");
	}
	if (goalIndices.length > 1) {
		supportingNotes.push(
			`Latest journal file contains ${goalIndices.length} compaction blocks; anchored to the final block only.`,
		);
	}

	return {
		sourcePath: journalPath,
		entryDate: extractEntryDate(path.basename(journalPath)),
		goal,
		done: progress.done,
		inProgress: progress.inProgress,
		blocked: progress.blocked,
		nextSteps,
		ambiguity,
		supportingNotes,
	};
}

function formatCanonicalJournalAnchor(
	anchor: CanonicalJournalAnchor,
): string[] {
	const lines = [
		anchor.sourcePath
			? `Source: \`${anchor.sourcePath}\``
			: "Source: unavailable",
		anchor.entryDate
			? `Anchor date: \`${anchor.entryDate}\``
			: "Anchor date: unknown",
		"Authoritative precedence: latest canonical journal entry wins over compacted/session context.",
	];

	if (anchor.goal) {
		lines.push(`Current objective: ${clipWakeUpValue(anchor.goal)}`);
	}
	if (anchor.inProgress.length > 0) {
		lines.push(
			...anchor.inProgress.map(
				(item) => `In Progress: ${clipWakeUpValue(item)}`,
			),
		);
	}
	if (anchor.done.length > 0) {
		lines.push(...anchor.done.map((item) => `Done: ${clipWakeUpValue(item)}`));
	}
	if (anchor.blocked.length > 0) {
		lines.push(
			...anchor.blocked.map((item) => `Blocked: ${clipWakeUpValue(item)}`),
		);
	}
	if (anchor.nextSteps.length > 0) {
		lines.push(
			...anchor.nextSteps.map((item) => `Next Step: ${clipWakeUpValue(item)}`),
		);
	}
	if (anchor.supportingNotes.length > 0) {
		lines.push(
			...anchor.supportingNotes.map((item) => `Journal note: ${item}`),
		);
	}
	if (anchor.ambiguity.length > 0) {
		lines.push(...anchor.ambiguity.map((item) => `Ambiguity: ${item}`));
	}

	return lines;
}

function summarizeRecentEntries(
	rootDir: string,
	label: "journal" | "session",
): string[] {
	const latestEntries = findLatestMarkdownFiles(rootDir, 2);
	if (latestEntries.length === 0) {
		return [`No ${label} entries found in \`${rootDir}\`.`];
	}

	return latestEntries.map((entryPath, index) => {
		const prefix = index === 0 ? "Latest" : "Previous";
		const fallback = `${prefix} ${label} entry not found.`;
		const summary = summarizeOptionalDocument(entryPath, fallback);
		return `${prefix}: ${summary}`;
	});
}

function parseProgressState(
	lines: string[],
	startIndex: number,
): { done: string[]; inProgress: string[]; blocked: string[] } {
	if (startIndex < 0) {
		return { done: [], inProgress: [], blocked: [] };
	}

	const done: string[] = [];
	const inProgress: string[] = [];
	const blocked: string[] = [];
	let currentSection: "done" | "inProgress" | "blocked" | undefined;
	let insideCodeBlock = false;

	for (let index = startIndex + 1; index < lines.length; index += 1) {
		const rawLine = lines[index];
		const trimmed = rawLine.trim();

		if (trimmed.startsWith("```")) {
			insideCodeBlock = !insideCodeBlock;
			continue;
		}

		if (!insideCodeBlock && /^###\s+/.test(trimmed)) {
			break;
		}

		if (trimmed === "### Done") {
			currentSection = "done";
			continue;
		}
		if (trimmed === "### In Progress") {
			currentSection = "inProgress";
			continue;
		}
		if (trimmed === "### Blocked") {
			currentSection = "blocked";
			continue;
		}

		if (!currentSection || trimmed.length === 0) {
			continue;
		}

		const target =
			currentSection === "done"
				? done
				: currentSection === "inProgress"
					? inProgress
					: blocked;
		if (/^[-*]\s+/.test(trimmed)) {
			target.push(normalizeInlineMarkdown(trimmed.replace(/^[-*]\s+/, "")));
			continue;
		}

		if (/^\S/.test(rawLine) || target.length === 0) {
			continue;
		}

		target[target.length - 1] =
			`${target[target.length - 1]} ${normalizeInlineMarkdown(trimmed)}`.trim();
	}

	return { done, inProgress, blocked };
}

function summarizeHardeningLogs(agentDir: string): HardeningLogSummary[] {
	if (!existsSync(agentDir)) {
		return [];
	}

	return readdirSync(agentDir)
		.filter((entry) => /^hardening-log-.*\.jsonl$/i.test(entry))
		.sort((left, right) => right.localeCompare(left))
		.slice(0, 2)
		.map((fileName) =>
			summarizeHardeningLog(path.join(agentDir, fileName), fileName),
		);
}

function summarizeHardeningLog(
	filePath: string,
	fileName: string,
): HardeningLogSummary {
	const entries = readFileSync(filePath, "utf8")
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line) => {
			try {
				return JSON.parse(line) as Record<string, unknown>;
			} catch {
				return undefined;
			}
		})
		.filter((entry): entry is Record<string, unknown> => entry !== undefined);

	const lastEntry = entries.at(-1);
	let openItemsDelta = 0;
	for (const entry of entries) {
		const delta = getNestedNumber(entry, "memoryDelta", "openItemsDelta");
		if (delta !== undefined) {
			openItemsDelta += delta;
		}
	}

	return {
		fileName,
		entryCount: entries.length,
		lastTimestamp: getString(lastEntry, "timestamp"),
		lastSessionId: getString(lastEntry, "sessionId"),
		lastStepType: getString(lastEntry, "stepType"),
		lastSliceSection: getString(lastEntry, "sliceSection"),
		openItemsDelta,
	};
}

function summarizeOptionalDocument(filePath: string, fallback: string): string {
	if (!existsSync(filePath)) {
		return fallback;
	}

	const content = stripFrontmatter(readFileSync(filePath, "utf8"));
	const lines = content
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean)
		.filter((line) => !line.startsWith("```"));

	if (lines.length === 0) {
		return `Source: \`${filePath}\`\nNo content.`;
	}

	const preview = lines
		.filter((line) => !line.startsWith("#"))
		.slice(0, 4)
		.map(normalizeInlineMarkdown)
		.join(" ");

	if (!preview) {
		return `Source: \`${filePath}\`\nNo summaryable content.`;
	}

	return `Source: \`${filePath}\`\n${preview}`;
}

function summarizeMemory(
	memoryDocument: string | undefined,
	twinSparrowHome: string,
	agentDir: string,
): string {
	if (!memoryDocument) {
		return [
			`Memory vault not found. Checked \`${path.join(twinSparrowHome, "memory")}\` and \`${path.join(agentDir, "memory")}\`.`,
		].join("\n");
	}

	return summarizeOptionalDocument(
		memoryDocument,
		"Memory vault document not found.",
	);
}

function summarizeCompanionContinuity(
	cwd: string,
	companionRootDir: string,
	orientation: CompanionOrientation | undefined,
	signal: { orientation: CompanionOrientation; rationale: string },
): string[] {
	if (!existsSync(companionRootDir)) {
		return [
			"## Companion Continuity",
			`No companion continuity store found in \`${companionRootDir}\`.`,
		];
	}

	const store = CompanionStore.forWorkspace(companionRootDir, cwd);
	try {
		const records = store.readObjects();
		const authorizations = store.readAuthorizations();
		if (records.length === 0 && authorizations.length === 0) {
			return [
				"## Companion Continuity",
				`No companion continuity records found for workspace \`${path.basename(cwd)}\`.`,
			];
		}
		return buildCompanionWakeUpSectionFromRecords(records, authorizations, {
			orientation: orientation ?? signal.orientation,
			rationale: signal.rationale,
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return [
			"## Companion Continuity",
			`Companion continuity could not be loaded: ${message}`,
		];
	}
}

function extractWakeUpCompanionSignal(context: {
	cwd: string;
	workspaceName: string;
	journalAnchor: CanonicalJournalAnchor;
	structuredArtifact: StructuredArtifactAnchor;
}): { orientation: CompanionOrientation; rationale: string } {
	const signals = [
		context.structuredArtifact.userGoal,
		context.structuredArtifact.exactNextTask,
		context.structuredArtifact.companionRationale,
		context.journalAnchor.goal,
		...context.journalAnchor.inProgress,
		...context.journalAnchor.nextSteps,
		...context.journalAnchor.blocked,
	].filter((value): value is string => Boolean(value?.trim()));

	const text = signals.join("\n").trim();
	if (text.length === 0) {
		return {
			orientation: "blended",
			rationale: `Wake-up could not infer a live companion pole from the canonical journal anchor for workspace ${context.workspaceName}, so continuity remains blended.`,
		};
	}

	const orientation = detectAssistantCompanion(text);
	if (orientation === "blended") {
		return {
			orientation,
			rationale:
				"Wake-up inferred both companion poles from the canonical journal anchor, so Atoman & Solaris remain jointly active.",
		};
	}

	return {
		orientation,
		rationale: `Wake-up inferred ${orientation === "solaris" ? "Solaris" : "Atoman"} from the canonical journal anchor and foregrounded that pole for continuity.`,
	};
}

function formatHardeningSummaries(summaries: HardeningLogSummary[]): string[] {
	if (summaries.length === 0) {
		return ["No hardening logs found."];
	}

	return summaries.map((summary) => {
		const segments = [
			`\`${summary.fileName}\``,
			`${summary.entryCount} entries`,
			summary.lastStepType
				? `last step \`${summary.lastStepType}\``
				: "last step unknown",
			summary.lastSessionId
				? `session \`${summary.lastSessionId}\``
				: "session unknown",
			summary.lastSliceSection
				? `slice \`${summary.lastSliceSection}\``
				: "slice unknown",
			summary.lastTimestamp
				? `timestamp \`${summary.lastTimestamp}\``
				: "timestamp unknown",
			`open item delta ${summary.openItemsDelta}`,
		];
		return `- ${segments.join(", ")}`;
	});
}

function findHeadingIndices(lines: string[], heading: string): number[] {
	const indices: number[] = [];
	for (let index = 0; index < lines.length; index += 1) {
		if (lines[index].trim() === heading) {
			indices.push(index);
		}
	}
	return indices;
}

function findNextLine(
	lines: string[],
	startIndex: number,
	predicate: (line: string) => boolean,
): number {
	for (let index = Math.max(startIndex, 0); index < lines.length; index += 1) {
		if (predicate(lines[index])) {
			return index;
		}
	}
	return -1;
}

function collectParagraphAfter(
	lines: string[],
	startIndex: number,
): string | undefined {
	if (startIndex < 0 || startIndex >= lines.length - 1) {
		return undefined;
	}

	const paragraphLines: string[] = [];
	for (let index = startIndex + 1; index < lines.length; index += 1) {
		const trimmed = lines[index].trim();
		if (trimmed.length === 0) {
			if (paragraphLines.length > 0) {
				break;
			}
			continue;
		}
		if (/^###\s+/.test(trimmed)) {
			break;
		}
		paragraphLines.push(normalizeInlineMarkdown(trimmed));
	}

	if (paragraphLines.length === 0) {
		return undefined;
	}
	return paragraphLines.join(" ");
}

function collectLabeledValue(
	lines: string[],
	startIndex: number,
	pattern: RegExp,
): string | undefined {
	for (let index = Math.max(startIndex, 0); index < lines.length; index += 1) {
		const trimmed = lines[index].trim();
		if (/^###\s+/.test(trimmed) && index > startIndex) {
			break;
		}
		const match = trimmed.match(pattern);
		if (match?.[1]) {
			return normalizeInlineMarkdown(match[1]);
		}
	}
	return undefined;
}

function collectListAfter(lines: string[], startIndex: number): string[] {
	if (startIndex < 0) {
		return [];
	}

	const results: string[] = [];
	for (let index = startIndex + 1; index < lines.length; index += 1) {
		const rawLine = lines[index];
		const trimmed = rawLine.trim();
		if (trimmed.length === 0) {
			if (results.length > 0) {
				break;
			}
			continue;
		}
		if (/^###\s+/.test(trimmed) || /^\*\*[A-Z][^*]+:\*\*/.test(trimmed)) {
			break;
		}
		if (/^\d+\.\s+/.test(trimmed)) {
			results.push(normalizeInlineMarkdown(trimmed.replace(/^\d+\.\s+/, "")));
			continue;
		}
		if (/^[-*]\s+/.test(trimmed)) {
			results.push(normalizeInlineMarkdown(trimmed.replace(/^[-*]\s+/, "")));
			continue;
		}
		if (results.length > 0 && /^\s+/.test(rawLine)) {
			results[results.length - 1] =
				`${results[results.length - 1]} ${normalizeInlineMarkdown(trimmed)}`.trim();
			continue;
		}
		break;
	}
	return results;
}

function findLatestMarkdownFile(rootDir: string): string | undefined {
	return findLatestMarkdownFiles(rootDir, 1)[0];
}

function selectWakeUpJournal(
	journalDir: string,
	codeWord: string | undefined,
): WakeUpJournalSelection {
	const normalizedCodeWord = codeWord?.trim();
	if (!normalizedCodeWord) {
		return {
			sourcePath: findLatestMarkdownFile(journalDir),
			structuredArtifactContent: undefined,
			journalContent: undefined,
			codeWordAnchor: undefined,
		};
	}

	const codeWordPattern = buildCodeWordPattern(normalizedCodeWord);
	const journalFiles = findLatestMarkdownFiles(
		journalDir,
		Number.MAX_SAFE_INTEGER,
	);
	for (const journalPath of journalFiles) {
		const content = readFileSync(journalPath, "utf8");
		const lines = content.split(/\r?\n/);
		const occurrenceIndex = findLastIndex(lines, (line) =>
			codeWordPattern.test(line),
		);
		if (occurrenceIndex === -1) {
			continue;
		}

		const artifactStartIndex = findPreviousLineIndex(
			lines,
			occurrenceIndex,
			(line) => /^## Structured Session Artifact/.test(line.trim()),
		);
		const compactionStartIndex = findNextLineIndex(
			lines,
			occurrenceIndex + 1,
			(line) => /^##\s+.*Compaction/.test(line.trim()),
		);
		const compactionEndIndex =
			compactionStartIndex === -1
				? lines.length
				: findNextLineIndex(
						lines,
						compactionStartIndex + 1,
						(line) =>
							/^## Structured Session Artifact/.test(line.trim()) ||
							/^##\s+.*Compaction/.test(line.trim()),
					);
		const boundedCompactionEndIndex =
			compactionEndIndex === -1 ? lines.length : compactionEndIndex;
		const structuredArtifactContent =
			artifactStartIndex === -1
				? undefined
				: lines
						.slice(
							artifactStartIndex,
							compactionStartIndex === -1 ? lines.length : compactionStartIndex,
						)
						.join("\n");
		const journalContent =
			compactionStartIndex === -1
				? undefined
				: lines
						.slice(compactionStartIndex, boundedCompactionEndIndex)
						.join("\n");
		const ambiguity: string[] = [];
		if (artifactStartIndex === -1) {
			ambiguity.push(
				"No structured session artifact heading was found before the code-word occurrence.",
			);
		}
		if (compactionStartIndex === -1) {
			ambiguity.push(
				"No compaction payload heading was found after the code-word occurrence.",
			);
		}

		return {
			sourcePath: journalPath,
			structuredArtifactContent,
			journalContent,
			codeWordAnchor: {
				codeWord: normalizedCodeWord,
				found: true,
				sourcePath: journalPath,
				occurrenceLine: occurrenceIndex + 1,
				structuredArtifactStartLine:
					artifactStartIndex === -1 ? undefined : artifactStartIndex + 1,
				compactionStartLine:
					compactionStartIndex === -1 ? undefined : compactionStartIndex + 1,
				compactionHeading:
					compactionStartIndex === -1
						? undefined
						: lines[compactionStartIndex]?.trim(),
				ambiguity,
			},
		};
	}

	return {
		sourcePath: findLatestMarkdownFile(journalDir),
		structuredArtifactContent: undefined,
		journalContent: undefined,
		codeWordAnchor: {
			codeWord: normalizedCodeWord,
			found: false,
			sourcePath: undefined,
			occurrenceLine: undefined,
			structuredArtifactStartLine: undefined,
			compactionStartLine: undefined,
			compactionHeading: undefined,
			ambiguity: [
				`No journal entry contained code word ${JSON.stringify(normalizedCodeWord)}.`,
			],
		},
	};
}

function buildCodeWordPattern(codeWord: string): RegExp {
	return new RegExp(
		`\\bcode[-\\s]*word\\b\\s*[:=\\-]?\\s*['"\`]?${escapeRegExp(codeWord)}['"\`]?`,
		"i",
	);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findLastIndex<T>(
	items: readonly T[],
	predicate: (item: T, index: number) => boolean,
): number {
	for (let index = items.length - 1; index >= 0; index -= 1) {
		if (predicate(items[index], index)) {
			return index;
		}
	}
	return -1;
}

function findPreviousLineIndex(
	lines: readonly string[],
	startIndex: number,
	predicate: (line: string) => boolean,
): number {
	for (
		let index = Math.min(startIndex, lines.length - 1);
		index >= 0;
		index -= 1
	) {
		if (predicate(lines[index])) {
			return index;
		}
	}
	return -1;
}

function findNextLineIndex(
	lines: readonly string[],
	startIndex: number,
	predicate: (line: string) => boolean,
): number {
	for (let index = Math.max(startIndex, 0); index < lines.length; index += 1) {
		if (predicate(lines[index])) {
			return index;
		}
	}
	return -1;
}

function findLatestMarkdownFiles(rootDir: string, count: number): string[] {
	if (!existsSync(rootDir)) {
		return [];
	}

	const files = walkMarkdownFiles(rootDir);
	if (files.length === 0) {
		return [];
	}

	files.sort((left, right) => compareJournalFiles(right, left));
	return files.slice(0, count);
}

function findMemoryDocument(
	twinSparrowHome: string,
	agentDir: string,
	cwd: string,
	workspaceName: string,
	wakeUpBudget: WakeUpBudgetPolicy,
): string | undefined {
	const candidateFiles = [
		path.join(agentDir, "memory", workspaceName, "INDEX.md"),
		path.join(agentDir, "memory", workspaceName, "Mission Control.md"),
		path.join(agentDir, "memory", workspaceName, "Central Note.md"),
		path.join(twinSparrowHome, "memory", "MEMORY.md"),
		path.join(agentDir, "memory", "MEMORY.md"),
		path.join(agentDir, "memory", "Mission Control.md"),
		path.join(agentDir, "memory", "Central Note.md"),
		path.join(agentDir, "memory", "INDEX.md"),
		path.join(agentDir, "memory", "profile.md"),
	];

	for (const candidate of candidateFiles) {
		if (existsSync(candidate)) {
			return candidate;
		}
	}

	const workspaceSpecific = findWorkspaceSpecificMemoryDocument(
		path.join(agentDir, "memory"),
		cwd,
		workspaceName,
	);
	if (workspaceSpecific) {
		return workspaceSpecific;
	}

	if (wakeUpBudget.includeSessionResidue) {
		const sessionDir = path.join(agentDir, "memory", "sessions");
		const latestSession = findLatestMarkdownFile(sessionDir);
		if (latestSession) {
			return latestSession;
		}
	}

	if (wakeUpBudget.includeJournalHistory) {
		const journalDir = path.join(agentDir, "memory", "journal");
		return findLatestMarkdownFile(journalDir);
	}

	return undefined;
}

function findWorkspaceSpecificMemoryDocument(
	memoryRoot: string,
	cwd: string,
	workspaceName: string,
): string | undefined {
	if (!existsSync(memoryRoot)) {
		return undefined;
	}

	const markdownFiles = walkMarkdownFiles(memoryRoot).filter((filePath) => {
		const normalized = filePath.replaceAll(path.sep, "/");
		return !normalized.includes("/.obsidian/");
	});

	const matchingFiles = markdownFiles.filter((filePath) => {
		const content = readFileSync(filePath, "utf8");
		return referencesWorkspace(content, cwd, workspaceName);
	});

	if (matchingFiles.length === 0) {
		return undefined;
	}

	matchingFiles.sort((left, right) => compareJournalFiles(right, left));
	return matchingFiles[0];
}

function referencesWorkspace(
	content: string,
	cwd: string,
	workspaceName: string,
): boolean {
	const normalized = content.toLowerCase();
	const normalizedCwd = cwd.toLowerCase();
	const normalizedWorkspaceName = workspaceName.toLowerCase();
	return (
		normalized.includes(normalizedCwd) ||
		normalized.includes(normalizedWorkspaceName)
	);
}

function walkMarkdownFiles(rootDir: string): string[] {
	const results: string[] = [];
	for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
		const entryPath = path.join(rootDir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkMarkdownFiles(entryPath));
			continue;
		}
		if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
			results.push(entryPath);
		}
	}
	return results;
}

function compareJournalFiles(left: string, right: string): number {
	const leftDate = extractSortableDate(path.basename(left));
	const rightDate = extractSortableDate(path.basename(right));

	if (leftDate !== rightDate) {
		return leftDate.localeCompare(rightDate);
	}

	return statSync(left).mtimeMs - statSync(right).mtimeMs;
}

function extractSortableDate(fileName: string): string {
	const match = fileName.match(/(\d{4}-\d{2}-\d{2})|(\d{8})/);
	if (!match) {
		return "";
	}
	return match[1] ?? match[2] ?? "";
}

function extractEntryDate(fileName: string): string | undefined {
	const sortableDate = extractSortableDate(fileName);
	return sortableDate.length > 0 ? sortableDate : undefined;
}

function stripFrontmatter(content: string): string {
	if (!content.startsWith("---\n")) {
		return content;
	}

	const end = content.indexOf("\n---\n", 4);
	if (end === -1) {
		return content;
	}

	return content.slice(end + 5);
}

function normalizeInlineMarkdown(line: string): string {
	return line
		.replace(/[`*_>#]/g, "")
		.replace(/\s+/g, " ")
		.trim();
}

function normalizeSoulText(content: string): string {
	return content.replaceAll("SOULD.md", "SOUL.md");
}

function dedupeList(values: string[]): string[] {
	return Array.from(new Set(values.filter((value) => value.trim().length > 0)));
}

function getNestedObject(
	value: Record<string, unknown> | undefined,
	key: string,
): Record<string, unknown> | undefined {
	const raw = value?.[key];
	return raw && typeof raw === "object" && !Array.isArray(raw)
		? (raw as Record<string, unknown>)
		: undefined;
}

function getNestedNumber(
	value: Record<string, unknown> | undefined,
	parentKey: string,
	childKey: string,
): number | undefined {
	const parent = value?.[parentKey];
	if (!parent || typeof parent !== "object") {
		return undefined;
	}
	const nested = (parent as Record<string, unknown>)[childKey];
	return typeof nested === "number" ? nested : undefined;
}

function getStringArray(
	value: Record<string, unknown> | undefined,
	key: string,
): string[] {
	const raw = value?.[key];
	if (!Array.isArray(raw)) {
		return [];
	}
	return raw.filter(
		(item): item is string => typeof item === "string" && item.length > 0,
	);
}

function extractCheckpointArtifactsFromYaml(
	yamlBlock: string,
): StructuredArtifactCheckpoint[] {
	const lines = yamlBlock.split("\n");
	const startIndex = lines.findIndex(
		(line) => line.trim() === "checkpoint_artifacts:",
	);
	if (startIndex === -1) {
		return [];
	}

	const artifacts: StructuredArtifactCheckpoint[] = [];
	let current: StructuredArtifactCheckpoint | undefined;
	let currentListKey:
		| "activeFiles"
		| "whatChanged"
		| "whatLearned"
		| "unresolved"
		| undefined;

	for (let index = startIndex + 1; index < lines.length; index += 1) {
		const line = lines[index]?.replace(/\r$/, "") ?? "";
		const trimmed = line.trim();
		if (!trimmed) {
			continue;
		}
		const indent = line.search(/\S/);
		if (indent >= 0 && indent <= 1) {
			break;
		}
		if (indent === 4 && trimmed === "-") {
			if (current) {
				artifacts.push(current);
			}
			current = {
				id: undefined,
				createdAt: undefined,
				nextMove: undefined,
				activeFiles: [],
				whatChanged: [],
				whatLearned: [],
				unresolved: [],
			};
			currentListKey = undefined;
			continue;
		}
		if (!current) {
			continue;
		}
		if (indent === 6) {
			const scalarMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*):\s*(.+)$/);
			if (scalarMatch) {
				const [, rawKey, rawValue] = scalarMatch;
				const value = rawValue.replace(/^['"]|['"]$/g, "");
				switch (rawKey) {
					case "id":
						current.id = value;
						break;
					case "createdAt":
						current.createdAt = value;
						break;
					case "nextMove":
						current.nextMove = value;
						break;
				}
				currentListKey = undefined;
				continue;
			}
			const listMatch = trimmed.match(
				/^(activeFiles|whatChanged|whatLearned|unresolved):\s*$/,
			);
			if (listMatch) {
				currentListKey = listMatch[1] as
					| "activeFiles"
					| "whatChanged"
					| "whatLearned"
					| "unresolved";
				continue;
			}
		}
		if (indent >= 8 && currentListKey && /^-\s+/.test(trimmed)) {
			current[currentListKey].push(
				trimmed.replace(/^-\s+/, "").replace(/^['"]|['"]$/g, ""),
			);
		}
	}

	if (current) {
		artifacts.push(current);
	}

	return artifacts;
}

function getString(
	value: Record<string, unknown> | undefined,
	key: string,
): string | undefined {
	const raw = value?.[key];
	return typeof raw === "string" && raw.length > 0 ? raw : undefined;
}

function getBoolean(
	value: Record<string, unknown> | undefined,
	key: string,
): boolean | undefined {
	const raw = value?.[key];
	return typeof raw === "boolean" ? raw : undefined;
}
