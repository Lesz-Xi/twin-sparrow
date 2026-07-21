import type {
	GoalEvidence,
	GoalEvidenceKind,
	GoalJudgeResult,
	GoalJudgeVerdict,
	StandingGoalState,
} from "./goal-types.js";

const DEFAULT_MAX_ASSISTANT_CHARS = 6000;
const DEFAULT_MAX_EVIDENCE_ITEMS = 5;
const DEFAULT_MAX_EVIDENCE_SUMMARY_CHARS = 300;
const VALID_VERDICTS: readonly GoalJudgeVerdict[] = [
	"done",
	"continue",
	"blocked",
	"skipped",
];
const VALID_EVIDENCE_KINDS: readonly GoalEvidenceKind[] = [
	"assistant-response",
	"tool-output",
	"manual",
];

export interface GoalJudgePromptInput {
	state: StandingGoalState;
	latestAssistantText: string;
	latestToolSummaries?: readonly string[];
	maxAssistantChars?: number;
}

export interface GoalJudgeParseOptions {
	now?: () => number;
	maxEvidenceItems?: number;
}

function normalizeText(value: string | undefined, maxLength: number): string {
	if (!value) return "";
	const normalized = value.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength - 3)}...`;
}

function truncateBlock(value: string, maxLength: number): string {
	const normalized = value.trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength)}\n[truncated]`;
}

function formatList(values: readonly string[], emptyLabel: string): string {
	if (values.length === 0) return emptyLabel;
	return values.map((value, index) => `${index + 1}. ${value}`).join("\n");
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null;
}

function isGoalJudgeVerdict(value: unknown): value is GoalJudgeVerdict {
	return (
		typeof value === "string" &&
		VALID_VERDICTS.includes(value as GoalJudgeVerdict)
	);
}

function isGoalEvidenceKind(value: unknown): value is GoalEvidenceKind {
	return (
		typeof value === "string" &&
		VALID_EVIDENCE_KINDS.includes(value as GoalEvidenceKind)
	);
}

function extractJsonObject(text: string): string | undefined {
	const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
	const candidate = fenced?.[1] ?? text;
	const start = candidate.indexOf("{");
	const end = candidate.lastIndexOf("}");
	if (start < 0 || end <= start) return undefined;
	return candidate.slice(start, end + 1);
}

function parseEvidence(
	value: unknown,
	options: Required<GoalJudgeParseOptions>,
): readonly GoalEvidence[] {
	if (!Array.isArray(value)) return [];
	const evidence: GoalEvidence[] = [];
	for (const item of value) {
		if (evidence.length >= options.maxEvidenceItems) break;
		if (
			!isRecord(item) ||
			!isGoalEvidenceKind(item.kind) ||
			typeof item.summary !== "string"
		) {
			continue;
		}
		const summary = normalizeText(
			item.summary,
			DEFAULT_MAX_EVIDENCE_SUMMARY_CHARS,
		);
		if (!summary) continue;
		evidence.push({
			kind: item.kind,
			summary,
			location:
				typeof item.location === "string"
					? normalizeText(item.location, 160)
					: undefined,
			timestamp:
				typeof item.timestamp === "number" ? item.timestamp : options.now(),
		});
	}
	return evidence;
}

export function buildGoalJudgePrompt(input: GoalJudgePromptInput): string {
	const maxAssistantChars =
		input.maxAssistantChars ?? DEFAULT_MAX_ASSISTANT_CHARS;
	const latestAssistantText = truncateBlock(
		input.latestAssistantText,
		maxAssistantChars,
	);
	const latestToolSummaries = input.latestToolSummaries ?? [];
	return [
		"You are the standing-goal judge for Twin-Sparrow.",
		"Evaluate only whether the latest assistant turn advances or completes the active standing goal.",
		"Return JSON only. Do not include markdown or commentary.",
		"",
		"Verdict rules:",
		'- "done" only when the goal and listed criteria are actually satisfied by observable output.',
		'- "blocked" when progress requires Chief input, missing credentials, unavailable tools, or a real external dependency.',
		'- "continue" when the latest turn made progress but meaningful work remains.',
		'- "skipped" when the latest turn is unrelated, empty, aborted, or not enough evidence to judge.',
		"",
		"Required JSON schema:",
		'{"verdict":"done|continue|blocked|skipped","reason":"short causal reason","nextMove":"optional next concrete move","evidence":[{"kind":"assistant-response|tool-output|manual","summary":"observable evidence","location":"optional source"}]}',
		"",
		"Standing goal:",
		input.state.goal,
		"",
		"Status:",
		`${input.state.status}, turns ${input.state.turnsUsed}/${input.state.maxTurns}`,
		"",
		"Criteria:",
		formatList(input.state.criteria, "(none)"),
		"",
		"Constraints:",
		formatList(input.state.constraints, "(none)"),
		"",
		"Previous judge state:",
		`lastVerdict=${input.state.lastVerdict ?? "none"}; lastReason=${input.state.lastReason ?? "none"}; nextMove=${input.state.nextMove ?? "none"}`,
		"",
		"Latest tool summaries:",
		formatList(
			latestToolSummaries.map((summary) => truncateBlock(summary, 700)),
			"(none)",
		),
		"",
		"Latest assistant response:",
		latestAssistantText || "(empty)",
	].join("\n");
}

export function parseGoalJudgeResponse(
	text: string,
	options: GoalJudgeParseOptions = {},
): GoalJudgeResult {
	const resolvedOptions: Required<GoalJudgeParseOptions> = {
		now: options.now ?? Date.now,
		maxEvidenceItems: options.maxEvidenceItems ?? DEFAULT_MAX_EVIDENCE_ITEMS,
	};
	const json = extractJsonObject(text);
	if (!json) {
		return {
			verdict: "continue",
			reason: "judge returned no JSON object",
			parseFailed: true,
		};
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(json) as unknown;
	} catch {
		return {
			verdict: "continue",
			reason: "judge returned unparseable JSON",
			parseFailed: true,
		};
	}

	if (!isRecord(parsed) || !isGoalJudgeVerdict(parsed.verdict)) {
		return {
			verdict: "continue",
			reason: "judge returned an invalid verdict",
			parseFailed: true,
		};
	}

	const reason =
		normalizeText(
			typeof parsed.reason === "string" ? parsed.reason : undefined,
			300,
		) || "no reason provided";
	const nextMove =
		normalizeText(
			typeof parsed.nextMove === "string" ? parsed.nextMove : undefined,
			300,
		) || undefined;
	const evidence = parseEvidence(parsed.evidence, resolvedOptions);
	return {
		verdict: parsed.verdict,
		reason,
		nextMove,
		evidence,
	};
}
