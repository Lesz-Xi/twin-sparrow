export interface ReadBudgetPolicy {
	probeLines: number;
	targetedLines: number;
	expandLines: number;
	requireJustificationForFullRead: boolean;
	rereadChangedRegionsOnly: boolean;
}

export interface BashBudgetPolicy {
	maxInlineCharsInspect: number;
	maxInlineCharsVerify: number;
	summarizeLargeOutput: boolean;
	storeLargeOutputOutOfBand: boolean;
	requireIntent: boolean;
}

export type MutationMode = "edit" | "write";

export interface MutationBudgetPolicy {
	defaultMode: MutationMode;
	requireJustificationForWrite: boolean;
	rereadScopeAfterEdit: "local" | "full-if-needed";
}

export interface StateCarryForwardPolicy {
	carryForwardFactsLimit: number;
	carryForwardQuestionsLimit: number;
	alwaysStoreRawOutputByReference: boolean;
	requireSingleNextStep: boolean;
}

export interface WakeUpBudgetPolicy {
	maxDoctrineTokens: number;
	maxSupplementalDoctrineTokens: number;
	maxContextTokens: number;
	includeJournalHistory: boolean;
	includeSessionResidue: boolean;
	includeHardeningSummaries: boolean;
	includeCompanionContinuity: boolean;
	includeGlobalDoctrineSummaries: boolean;
}

export interface SkillBudgetPolicy {
	maxManifestTokens: number;
	maxSliceTokens: number;
	allowFullSkillReplayOnEscalation: boolean;
	requireActiveRoleOnly: boolean;
}

export interface PromptOverlayBudgetPolicy {
	maxPersonaTokens: number;
	maxHierarchyTokens: number;
	maxMemoryTokens: number;
	maxCompanionTokens: number;
	maxPreflightMs?: number;
}

export interface McpBudgetPolicy {
	exaDefaultResults: number;
	exaUseHighlightsFirst: boolean;
	exaIncludeSummaryByDefault: boolean;
	exaTextMaxChars: number;
	firecrawlDefaultResults: number;
	firecrawlSearchTextMaxBytes: number;
	masaAbstractOnlyFirst: boolean;
	masaRequireVerificationTier: boolean;
}

export interface RuntimeBudgetPolicy {
	read: ReadBudgetPolicy;
	bash: BashBudgetPolicy;
	mutation: MutationBudgetPolicy;
	state: StateCarryForwardPolicy;
	wakeUp: WakeUpBudgetPolicy;
	skills: SkillBudgetPolicy;
	overlays: PromptOverlayBudgetPolicy;
	mcp: McpBudgetPolicy;
}

export const DEFAULT_RUNTIME_BUDGET_POLICY: RuntimeBudgetPolicy = {
	read: {
		probeLines: 80,
		targetedLines: 160,
		expandLines: 120,
		requireJustificationForFullRead: true,
		rereadChangedRegionsOnly: true,
	},
	bash: {
		maxInlineCharsInspect: 1200,
		maxInlineCharsVerify: 4000,
		summarizeLargeOutput: true,
		storeLargeOutputOutOfBand: true,
		requireIntent: true,
	},
	mutation: {
		defaultMode: "edit",
		requireJustificationForWrite: true,
		rereadScopeAfterEdit: "local",
	},
	state: {
		carryForwardFactsLimit: 12,
		carryForwardQuestionsLimit: 5,
		alwaysStoreRawOutputByReference: true,
		requireSingleNextStep: true,
	},
	wakeUp: {
		maxDoctrineTokens: 2000,
		maxSupplementalDoctrineTokens: 700,
		maxContextTokens: 2200,
		includeJournalHistory: false,
		includeSessionResidue: false,
		includeHardeningSummaries: false,
		includeCompanionContinuity: true,
		includeGlobalDoctrineSummaries: true,
	},
	skills: {
		maxManifestTokens: 200,
		maxSliceTokens: 800,
		allowFullSkillReplayOnEscalation: true,
		requireActiveRoleOnly: true,
	},
	overlays: {
		maxPersonaTokens: 165,
		maxHierarchyTokens: 160,
		maxMemoryTokens: 500,
		maxCompanionTokens: 350,
		maxPreflightMs: 100,
	},
	mcp: {
		exaDefaultResults: 3,
		exaUseHighlightsFirst: true,
		exaIncludeSummaryByDefault: false,
		exaTextMaxChars: 2000,
		firecrawlDefaultResults: 3,
		firecrawlSearchTextMaxBytes: 2000,
		masaAbstractOnlyFirst: true,
		masaRequireVerificationTier: true,
	},
};

export function resolveReadBudgetPolicy(
	overrides?: Partial<ReadBudgetPolicy>,
): ReadBudgetPolicy {
	return { ...DEFAULT_RUNTIME_BUDGET_POLICY.read, ...overrides };
}

export function resolveBashBudgetPolicy(
	overrides?: Partial<BashBudgetPolicy>,
): BashBudgetPolicy {
	return { ...DEFAULT_RUNTIME_BUDGET_POLICY.bash, ...overrides };
}

export function resolveWakeUpBudgetPolicy(
	overrides?: Partial<WakeUpBudgetPolicy>,
): WakeUpBudgetPolicy {
	return { ...DEFAULT_RUNTIME_BUDGET_POLICY.wakeUp, ...overrides };
}

export function resolveSkillBudgetPolicy(
	overrides?: Partial<SkillBudgetPolicy>,
): SkillBudgetPolicy {
	return { ...DEFAULT_RUNTIME_BUDGET_POLICY.skills, ...overrides };
}

export function resolvePromptOverlayBudgetPolicy(
	overrides?: Partial<PromptOverlayBudgetPolicy>,
): PromptOverlayBudgetPolicy {
	return { ...DEFAULT_RUNTIME_BUDGET_POLICY.overlays, ...overrides };
}

export function resolveMcpBudgetPolicy(
	overrides?: Partial<McpBudgetPolicy>,
): McpBudgetPolicy {
	return { ...DEFAULT_RUNTIME_BUDGET_POLICY.mcp, ...overrides };
}

export function formatReadBudgetGuidelines(policy: ReadBudgetPolicy): string[] {
	const guidelines = [
		`Start with a narrow probe (${policy.probeLines} lines) or targeted read (${policy.targetedLines} lines) before expanding further.`,
		`If you need more context, continue incrementally in windows of about ${policy.expandLines} lines instead of rereading the whole file.`,
	];

	if (policy.requireJustificationForFullRead) {
		guidelines.push(
			"Do not read an entire large file unless the task truly requires full-file context.",
		);
	}

	if (policy.rereadChangedRegionsOnly) {
		guidelines.push(
			"After edits, reread only the changed region unless full-file verification is necessary.",
		);
	}

	return guidelines;
}

export function formatBashBudgetGuidelines(policy: BashBudgetPolicy): string[] {
	const guidelines = [
		`Run bash with a clear intent. Keep inspect/list/search output within about ${policy.maxInlineCharsInspect} inline characters when possible.`,
		`For verification commands, prefer summary-friendly output and keep inline payloads within about ${policy.maxInlineCharsVerify} characters when possible.`,
	];

	if (policy.requireIntent) {
		guidelines.push(
			"Prefer purpose-built commands with bounded output over open-ended logs or full transcripts.",
		);
	}

	if (policy.summarizeLargeOutput) {
		guidelines.push(
			"When command output is large, summarize the useful portion instead of replaying the full transcript in context.",
		);
	}

	if (policy.storeLargeOutputOutOfBand) {
		guidelines.push(
			"If the full command output matters, keep it in a file reference and carry only the summary forward.",
		);
	}

	return guidelines;
}

export function formatWakeUpBudgetGuidelines(
	policy: WakeUpBudgetPolicy,
): string[] {
	const guidelines = [
		`Keep the wake-up doctrine capsule within about ${policy.maxDoctrineTokens} tokens, with at most about ${policy.maxSupplementalDoctrineTokens} tokens reserved for broader doctrine summaries, and the continuity context within about ${policy.maxContextTokens} tokens.`,
		"Carry forward the smallest structured state that can recover the active thread.",
	];

	if (!policy.includeJournalHistory) {
		guidelines.push(
			"Do not include journal history in the default wake-up payload.",
		);
	}
	if (!policy.includeSessionResidue) {
		guidelines.push(
			"Do not include compacted/session residue by default; retrieve it only when canonical sources are insufficient.",
		);
	}
	if (!policy.includeHardeningSummaries) {
		guidelines.push(
			"Do not include hardening-log summaries in the default wake-up payload.",
		);
	}
	if (policy.includeCompanionContinuity) {
		guidelines.push(
			"Keep companion continuity available, but prefer a compact structured anchor over narrative replay.",
		);
	}
	if (policy.includeGlobalDoctrineSummaries) {
		guidelines.push(
			"Keep broader doctrine available as compact summaries rather than replaying full global prompt files during wake-up.",
		);
	}

	return guidelines;
}

export function formatSkillBudgetGuidelines(
	policy: SkillBudgetPolicy,
): string[] {
	const guidelines = [
		`Keep the skill manifest within about ${policy.maxManifestTokens} tokens and the active skill slice within about ${policy.maxSliceTokens} tokens.`,
	];

	if (policy.requireActiveRoleOnly) {
		guidelines.push(
			"Inject only the active role and enforcement gate by default instead of replaying broad skill prose.",
		);
	}
	if (policy.allowFullSkillReplayOnEscalation) {
		guidelines.push(
			"Escalate to a fuller skill replay only when the task genuinely requires the wider protocol context.",
		);
	}

	return guidelines;
}

export function formatPromptOverlayBudgetGuidelines(
	policy: PromptOverlayBudgetPolicy,
): string[] {
	return [
		`Keep the persona overlay within about ${policy.maxPersonaTokens} tokens, hierarchy header within about ${policy.maxHierarchyTokens} tokens, memory injection within about ${policy.maxMemoryTokens} tokens, and companion overlay within about ${policy.maxCompanionTokens} tokens.`,
		"Treat overlays as activation capsules, not doctrine replay.",
		"Ground the persona layer in the minimal live identity truth required for the turn — the universal explainer stance plus the active activation — instead of replaying broad persona prose.",
		"Prefer compact, task-relevant overlay state over repeated ritual wording or duplicated doctrine.",
	];
}

export function formatFirecrawlSearchGuidelines(
	policy: McpBudgetPolicy,
): string[] {
	return [
		`For Firecrawl Search, start with about ${policy.firecrawlDefaultResults} results and avoid scrapeOptions with full-page content by default. Search output is capped at ${policy.firecrawlSearchTextMaxBytes} bytes.`,
		"Use Firecrawl Scrape separately for a selected URL when the source text is needed. Preserve the URL and disclose truncated content; a search hit is not evidence that its page was read.",
	];
}

export function formatMcpBudgetGuidelines(policy: McpBudgetPolicy): string[] {
	const guidelines = [
		`Use Exa as a discovery layer first: default to about ${policy.exaDefaultResults} results and keep extracted text within about ${policy.exaTextMaxChars} characters when text is needed.`,
	];

	if (policy.exaUseHighlightsFirst) {
		guidelines.push(
			"Prefer highlights-first Exa retrieval before requesting full extracted text.",
		);
	}
	if (!policy.exaIncludeSummaryByDefault) {
		guidelines.push(
			"Do not request Exa summaries by default; enable them only when synthesis is worth the extra payload.",
		);
	}
	if (policy.masaAbstractOnlyFirst) {
		guidelines.push(
			"For MASA/Semantic Scholar, fetch abstracts or metadata first before escalating to richer paper detail.",
		);
	}
	if (policy.masaRequireVerificationTier) {
		guidelines.push(
			"Treat MASA as a verification-tier source rather than a default hot-path preload.",
		);
	}

	return guidelines;
}
