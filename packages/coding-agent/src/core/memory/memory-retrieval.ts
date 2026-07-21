import type {
	MemoryCandidate,
	MemoryItem,
	MemoryRetrievalOptions,
	MemoryRetrievalResult,
	MemorySource,
	RetrievalMode,
} from "./memory-types.js";

const MODE_KIND_WEIGHTS: Record<
	RetrievalMode,
	Partial<Record<MemoryItem["kind"], number>>
> = {
	"wake-up": {
		doctrine_anchor: 30,
		goal: 24,
		checkpoint: 18,
		question: 10,
		fact: 8,
		file_evidence: 4,
		retrieval_trace: -10,
	},
	"continue-task": {
		goal: 24,
		checkpoint: 22,
		file_evidence: 18,
		question: 12,
		fact: 10,
		decision: 8,
		doctrine_anchor: 2,
		retrieval_trace: -10,
	},
	"answer-from-memory": {
		fact: 24,
		decision: 18,
		checkpoint: 14,
		question: 10,
		goal: 8,
		doctrine_anchor: 6,
		file_evidence: 4,
		retrieval_trace: -10,
	},
	"search-workspace": {
		file_evidence: 28,
		checkpoint: 10,
		decision: 6,
		fact: 6,
		goal: 4,
		doctrine_anchor: -2,
		retrieval_trace: -10,
	},
	"deep-retrieve": {
		file_evidence: 18,
		fact: 16,
		checkpoint: 14,
		decision: 12,
		question: 10,
		goal: 8,
		doctrine_anchor: 4,
		retrieval_trace: -10,
	},
};

const SOURCE_WEIGHTS: Record<
	RetrievalMode,
	Partial<Record<MemorySource, number>>
> = {
	"wake-up": {
		doctrine: 18,
		journal: 12,
		system: 10,
		conversation: 6,
		workspace: 4,
		tool: 2,
	},
	"continue-task": {
		workspace: 16,
		system: 12,
		conversation: 8,
		tool: 6,
		journal: 4,
		doctrine: 2,
	},
	"answer-from-memory": {
		conversation: 12,
		system: 10,
		journal: 8,
		doctrine: 6,
		workspace: 4,
		tool: 2,
	},
	"search-workspace": {
		workspace: 20,
		tool: 12,
		system: 6,
		conversation: 2,
		journal: 0,
		doctrine: -2,
	},
	"deep-retrieve": {
		workspace: 12,
		tool: 10,
		system: 8,
		conversation: 6,
		journal: 6,
		doctrine: 2,
	},
};

function tokenize(text: string | undefined): string[] {
	if (!text) return [];
	return text
		.toLowerCase()
		.split(/[^a-z0-9_./-]+/)
		.map((token) => token.trim())
		.filter((token) => token.length >= 2);
}

function unique(values: readonly string[]): string[] {
	return Array.from(new Set(values));
}

function itemText(item: MemoryItem): string {
	switch (item.kind) {
		case "goal":
			return item.summary;
		case "checkpoint":
			return [
				...item.whatChanged,
				...item.whatLearned,
				...item.unresolved,
				item.nextMove ?? "",
			]
				.filter(Boolean)
				.join(" ");
		case "fact":
			return item.claim;
		case "question":
			return item.question;
		case "decision":
			return [
				item.decision,
				...item.rationale,
				...item.alternativesRejected,
			].join(" ");
		case "file_evidence":
			return `${item.path} ${item.excerpt}`;
		case "doctrine_anchor":
			return `${item.path} ${item.summary}`;
		case "retrieval_trace":
			return `${item.mode} ${item.query} ${item.rewrittenQuery ?? ""} ${item.notes.join(" ")}`;
		default:
			return "";
	}
}

function recencyScore(item: MemoryItem): number {
	const timestamp = Date.parse(item.updatedAt ?? item.createdAt);
	if (Number.isNaN(timestamp)) return 0;
	const ageMs = Date.now() - timestamp;
	const ageHours = ageMs / (1000 * 60 * 60);
	if (ageHours <= 1) return 10;
	if (ageHours <= 24) return 6;
	if (ageHours <= 24 * 7) return 3;
	return 0;
}

function confidenceScore(item: MemoryItem): number {
	switch (item.confidence) {
		case "high":
			return 8;
		case "medium":
			return 4;
		default:
			return 1;
	}
}

function statusPenalty(item: MemoryItem, includeStale: boolean): number {
	if (item.status === "conflicting") return -16;
	if (item.status === "superseded") return -20;
	if (item.status === "stale") return includeStale ? -6 : -100;
	return 0;
}

function taskAndSessionScore(
	item: MemoryItem,
	options: MemoryRetrievalOptions,
): number {
	let score = 0;
	if (options.taskId && item.taskId && item.taskId === options.taskId) {
		score += 12;
	}
	if (
		options.sessionId &&
		item.sessionId &&
		item.sessionId === options.sessionId
	) {
		score += 8;
	}
	return score;
}

function queryScore(
	item: MemoryItem,
	options: MemoryRetrievalOptions,
): { score: number; reasons: string[] } {
	const reasons: string[] = [];
	const queryTokens = unique(tokenize(options.query));
	if (queryTokens.length === 0) {
		return { score: 0, reasons };
	}
	const textTokens = new Set(tokenize(itemText(item)));
	const matches = queryTokens.filter((token) => textTokens.has(token));
	if (matches.length === 0) {
		return { score: 0, reasons };
	}
	reasons.push(`query match on ${matches.join(", ")}`);
	return { score: matches.length * 6, reasons };
}

function activePathScore(
	item: MemoryItem,
	options: MemoryRetrievalOptions,
): { score: number; reasons: string[] } {
	if (!options.activePaths || options.activePaths.length === 0) {
		return { score: 0, reasons: [] };
	}
	const normalizedPaths = options.activePaths.map((value) =>
		value.toLowerCase(),
	);
	if (item.kind === "file_evidence") {
		const path = item.path.toLowerCase();
		if (normalizedPaths.includes(path)) {
			return { score: 18, reasons: ["active path exact match"] };
		}
		if (
			normalizedPaths.some(
				(candidate) => path.includes(candidate) || candidate.includes(path),
			)
		) {
			return { score: 8, reasons: ["active path partial match"] };
		}
	}
	const text = itemText(item).toLowerCase();
	const matchedPath = normalizedPaths.find((candidate) =>
		text.includes(candidate),
	);
	if (matchedPath) {
		return { score: 4, reasons: ["references active path"] };
	}
	return { score: 0, reasons: [] };
}

function modeWeight(mode: RetrievalMode, item: MemoryItem): number {
	return MODE_KIND_WEIGHTS[mode][item.kind] ?? 0;
}

function sourceWeight(mode: RetrievalMode, item: MemoryItem): number {
	return SOURCE_WEIGHTS[mode][item.source] ?? 0;
}

function scoreItem(
	item: MemoryItem,
	mode: RetrievalMode,
	options: MemoryRetrievalOptions,
): MemoryCandidate {
	const reasons: string[] = [];
	let score = 0;

	const kindScore = modeWeight(mode, item);
	score += kindScore;
	if (kindScore !== 0) reasons.push(`mode kind weight ${kindScore}`);

	const sourceScore = sourceWeight(mode, item);
	score += sourceScore;
	if (sourceScore !== 0) reasons.push(`source weight ${sourceScore}`);

	const freshness = recencyScore(item);
	score += freshness;
	if (freshness !== 0) reasons.push(`recency ${freshness}`);

	const confidence = confidenceScore(item);
	score += confidence;
	reasons.push(`confidence ${confidence}`);

	const affinity = taskAndSessionScore(item, options);
	score += affinity;
	if (affinity !== 0) reasons.push(`task/session affinity ${affinity}`);

	const query = queryScore(item, options);
	score += query.score;
	reasons.push(...query.reasons);

	const activePath = activePathScore(item, options);
	score += activePath.score;
	reasons.push(...activePath.reasons);

	const penalty = statusPenalty(item, options.includeStale ?? false);
	score += penalty;
	if (penalty !== 0) reasons.push(`status penalty ${penalty}`);

	return { item, score, reasons };
}

export function retrieveMemory(
	items: readonly MemoryItem[],
	mode: RetrievalMode,
	options: MemoryRetrievalOptions = {},
): MemoryRetrievalResult {
	const filtered = items.filter((item) => {
		if (item.status === "superseded") return false;
		if (!(options.includeStale ?? false) && item.status === "stale")
			return false;
		return true;
	});

	const candidates = filtered.map((item) => scoreItem(item, mode, options));
	candidates.sort(
		(left, right) =>
			right.score - left.score ||
			Date.parse(right.item.updatedAt ?? right.item.createdAt) -
				Date.parse(left.item.updatedAt ?? left.item.createdAt),
	);

	const maxItems = options.maxItems ?? defaultMaxItems(mode);
	const selected = candidates
		.filter((candidate) => candidate.score > 0)
		.slice(0, maxItems);
	const conflictingItems = selected
		.filter((candidate) => candidate.item.status === "conflicting")
		.map((candidate) => candidate.item);

	return {
		mode,
		status:
			selected.length === 0
				? "empty"
				: conflictingItems.length > 0
					? "conflict"
					: selected.length <
							Math.min(
								maxItems,
								candidates.filter((candidate) => candidate.score > 0).length,
							)
						? "partial"
						: "ok",
		query: options.query,
		items: selected,
		conflictingItems,
	};
}

function defaultMaxItems(mode: RetrievalMode): number {
	switch (mode) {
		case "wake-up":
			return 12;
		case "continue-task":
			return 10;
		case "answer-from-memory":
			return 8;
		case "search-workspace":
			return 8;
		case "deep-retrieve":
			return 14;
		default:
			return 10;
	}
}
