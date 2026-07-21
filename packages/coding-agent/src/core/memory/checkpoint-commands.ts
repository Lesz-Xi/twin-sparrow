import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import type { WorkingState } from "../working-state.js";
import { checkpointArtifactFromWorkingState } from "./memory-checkpoints.js";

export type SavedCheckpointSource = "manual-save-checkpoint";
export type SavedCheckpointCompanion = "solaris" | "atoman" | "blended";

export interface SavedCheckpoint {
	id: string;
	title: string;
	createdAt: string;
	projectRoot: string;
	sessionId?: string;
	taskId?: string;
	tags: string[];
	summary: string;
	goal: string;
	whatChanged: string[];
	whatLearned: string[];
	unresolved: string[];
	nextMove?: string;
	activeFiles: string[];
	verification: string[];
	decisions: string[];
	facts: string[];
	companionOrientation?: SavedCheckpointCompanion;
	source: SavedCheckpointSource;
}

export interface SaveCheckpointInput {
	agentDir: string;
	cwd: string;
	sessionId?: string;
	taskId?: string;
	title?: string;
	workingState: WorkingState;
	companionOrientation?: SavedCheckpointCompanion;
}

export interface LoadCheckpointInput {
	agentDir: string;
	cwd: string;
	query?: string;
	limit?: number;
}

function normalizeText(value: string | undefined, maxLength = 280): string {
	if (!value) return "";
	const normalized = value.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	return `${normalized.slice(0, maxLength - 3)}...`;
}

function unique(values: readonly string[], maxLength = 280): string[] {
	return Array.from(
		new Set(
			values.map((value) => normalizeText(value, maxLength)).filter(Boolean),
		),
	);
}

function slugify(value: string, fallback: string): string {
	const slug = value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 72);
	return slug || fallback;
}

function checkpointRoot(agentDir: string): string {
	return join(agentDir, "memory", "checkpoints");
}

function projectKey(cwd: string): string {
	const root = resolve(cwd);
	const hash = createHash("sha256").update(root).digest("hex").slice(0, 10);
	return `${slugify(basename(root), "workspace")}-${hash}`;
}

function projectCheckpointDir(input: {
	agentDir: string;
	cwd: string;
}): string {
	return join(checkpointRoot(input.agentDir), projectKey(input.cwd));
}

function checkpointPath(input: {
	agentDir: string;
	cwd: string;
	id: string;
}): string {
	return join(projectCheckpointDir(input), `${input.id}.json`);
}

function createCheckpointId(createdAt: string, title: string): string {
	const timestamp = createdAt.replace(/[^0-9]/g, "").slice(0, 17);
	return `checkpoint-${timestamp}-${slugify(title, "manual")}`;
}

function summarizeCheckpoint(input: {
	goal: string;
	title: string;
	nextMove?: string;
	whatChanged: readonly string[];
}): string {
	if (input.nextMove) {
		return `Checkpoint for ${input.goal || input.title}. Next move: ${input.nextMove}`;
	}
	const firstChange = input.whatChanged[0];
	if (firstChange) {
		return `Checkpoint for ${input.goal || input.title}. Latest change: ${firstChange}`;
	}
	return `Checkpoint for ${input.goal || input.title}.`;
}

function verificationFromWorkingState(state: WorkingState): string[] {
	return unique([
		...state.verification.completed.map((item) => `completed: ${item}`),
		...state.verification.required.map((item) => `required: ${item}`),
	]);
}

function titleFromInput(input: SaveCheckpointInput): string {
	return (
		normalizeText(
			input.title ||
				input.workingState.nextStep ||
				input.workingState.goal ||
				input.workingState.pendingActions[0],
			120,
		) || "manual checkpoint"
	);
}

function isSavedCheckpoint(value: unknown): value is SavedCheckpoint {
	if (!value || typeof value !== "object") return false;
	const record = value as Record<string, unknown>;
	return (
		typeof record.id === "string" &&
		typeof record.title === "string" &&
		typeof record.createdAt === "string" &&
		typeof record.projectRoot === "string" &&
		typeof record.summary === "string" &&
		typeof record.goal === "string" &&
		Array.isArray(record.whatChanged) &&
		Array.isArray(record.whatLearned) &&
		Array.isArray(record.unresolved) &&
		Array.isArray(record.activeFiles) &&
		Array.isArray(record.verification) &&
		Array.isArray(record.decisions) &&
		Array.isArray(record.facts) &&
		record.source === "manual-save-checkpoint"
	);
}

function readSavedCheckpoint(filePath: string): SavedCheckpoint | null {
	try {
		const parsed = JSON.parse(readFileSync(filePath, "utf8")) as unknown;
		return isSavedCheckpoint(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

function checkpointSearchText(checkpoint: SavedCheckpoint): string {
	return [
		checkpoint.id,
		checkpoint.title,
		checkpoint.summary,
		checkpoint.goal,
		checkpoint.nextMove ?? "",
		...checkpoint.tags,
		...checkpoint.whatChanged,
		...checkpoint.whatLearned,
		...checkpoint.unresolved,
		...checkpoint.activeFiles,
		...checkpoint.verification,
		...checkpoint.decisions,
		...checkpoint.facts,
	]
		.join(" ")
		.toLowerCase();
}

function queryScore(checkpoint: SavedCheckpoint, query: string): number {
	const normalizedQuery = query.toLowerCase().trim();
	if (!normalizedQuery) return 0;
	if (
		checkpoint.id === normalizedQuery ||
		checkpoint.id.startsWith(normalizedQuery)
	)
		return 1_000;
	const searchText = checkpointSearchText(checkpoint);
	const tokens = normalizedQuery
		.split(/[^a-z0-9_./-]+/)
		.filter((token) => token.length >= 2);
	return tokens.reduce(
		(score, token) => score + (searchText.includes(token) ? 1 : 0),
		0,
	);
}

export function saveCheckpoint(input: SaveCheckpointInput): SavedCheckpoint {
	const createdAt = new Date().toISOString();
	const title = titleFromInput(input);
	const artifact = checkpointArtifactFromWorkingState({
		state: input.workingState,
		context: {
			now: createdAt,
			sessionId: input.sessionId,
			taskId: input.taskId,
			source: "system",
		},
	});
	const goal = normalizeText(input.workingState.goal || title, 280);
	const facts = unique(input.workingState.establishedFacts, 280);
	const checkpoint: SavedCheckpoint = {
		id: createCheckpointId(createdAt, title),
		title,
		createdAt,
		projectRoot: resolve(input.cwd),
		sessionId: input.sessionId,
		taskId: input.taskId,
		tags: unique(["manual", "checkpoint", input.workingState.taskType], 80),
		summary: summarizeCheckpoint({
			goal,
			title,
			nextMove: artifact.nextMove,
			whatChanged: artifact.whatChanged,
		}),
		goal,
		whatChanged: artifact.whatChanged,
		whatLearned: artifact.whatLearned,
		unresolved: artifact.unresolved,
		nextMove: artifact.nextMove,
		activeFiles: artifact.activeFiles,
		verification: verificationFromWorkingState(input.workingState),
		decisions: [],
		facts,
		companionOrientation: input.companionOrientation,
		source: "manual-save-checkpoint",
	};

	const dir = projectCheckpointDir(input);
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		checkpointPath({ ...input, id: checkpoint.id }),
		`${JSON.stringify(checkpoint, null, 2)}\n`,
		"utf8",
	);
	return checkpoint;
}

export function listCheckpoints(input: LoadCheckpointInput): SavedCheckpoint[] {
	const dir = projectCheckpointDir(input);
	if (!existsSync(dir)) return [];
	const checkpoints = readdirSync(dir)
		.filter((fileName) => fileName.endsWith(".json"))
		.map((fileName) => readSavedCheckpoint(join(dir, fileName)))
		.filter((checkpoint): checkpoint is SavedCheckpoint => checkpoint !== null)
		.filter((checkpoint) => checkpoint.projectRoot === resolve(input.cwd));
	const query = normalizeText(input.query, 160);
	const ranked = query
		? checkpoints
				.map((checkpoint) => ({
					checkpoint,
					score: queryScore(checkpoint, query),
				}))
				.filter((candidate) => candidate.score > 0)
				.sort(
					(left, right) =>
						right.score - left.score ||
						Date.parse(right.checkpoint.createdAt) -
							Date.parse(left.checkpoint.createdAt),
				)
				.map((candidate) => candidate.checkpoint)
		: checkpoints.sort(
				(left, right) =>
					Date.parse(right.createdAt) - Date.parse(left.createdAt),
			);
	return ranked.slice(0, input.limit ?? 12);
}

export function loadCheckpoint(
	input: LoadCheckpointInput,
): SavedCheckpoint | null {
	const query = normalizeText(input.query, 160);
	if (!query) return null;
	return listCheckpoints({ ...input, query, limit: 1 })[0] ?? null;
}

export function formatCheckpointResumePrompt(
	checkpoint: SavedCheckpoint,
): string {
	const lines = [
		`Resume from checkpoint ${checkpoint.id}.`,
		"",
		"Checkpoint capsule:",
		`- Title: ${checkpoint.title}`,
		`- Created: ${checkpoint.createdAt}`,
		`- Goal: ${checkpoint.goal || "(not captured)"}`,
		`- Summary: ${checkpoint.summary}`,
	];
	if (checkpoint.nextMove) lines.push(`- Next move: ${checkpoint.nextMove}`);
	if (checkpoint.activeFiles.length > 0) {
		lines.push(
			"",
			"Active files:",
			...checkpoint.activeFiles.map((file) => `- ${file}`),
		);
	}
	if (checkpoint.whatChanged.length > 0) {
		lines.push(
			"",
			"What changed:",
			...checkpoint.whatChanged.map((item) => `- ${item}`),
		);
	}
	if (checkpoint.whatLearned.length > 0) {
		lines.push(
			"",
			"What learned:",
			...checkpoint.whatLearned.map((item) => `- ${item}`),
		);
	}
	if (checkpoint.unresolved.length > 0) {
		lines.push(
			"",
			"Unresolved:",
			...checkpoint.unresolved.map((item) => `- ${item}`),
		);
	}
	if (checkpoint.verification.length > 0) {
		lines.push(
			"",
			"Verification:",
			...checkpoint.verification.map((item) => `- ${item}`),
		);
	}
	return lines.join("\n");
}

export function formatCheckpointPreview(checkpoint: SavedCheckpoint): string {
	const lines = [
		"## Checkpoint preview",
		"",
		`- Title: ${checkpoint.title}`,
		`- ID: \`${checkpoint.id}\``,
		`- Created: ${checkpoint.createdAt}`,
		`- Goal: ${checkpoint.goal || "(not captured)"}`,
		`- Summary: ${checkpoint.summary}`,
	];
	if (checkpoint.nextMove) lines.push(`- Next move: ${checkpoint.nextMove}`);
	if (checkpoint.activeFiles.length > 0) {
		lines.push(
			"",
			"### Active files",
			...checkpoint.activeFiles.map((file) => `- \`${file}\``),
		);
	}
	if (checkpoint.whatChanged.length > 0) {
		lines.push(
			"",
			"### What changed",
			...checkpoint.whatChanged.map((item) => `- ${item}`),
		);
	}
	if (checkpoint.whatLearned.length > 0) {
		lines.push(
			"",
			"### What learned",
			...checkpoint.whatLearned.map((item) => `- ${item}`),
		);
	}
	if (checkpoint.unresolved.length > 0) {
		lines.push(
			"",
			"### Unresolved",
			...checkpoint.unresolved.map((item) => `- ${item}`),
		);
	}
	if (checkpoint.verification.length > 0) {
		lines.push(
			"",
			"### Verification",
			...checkpoint.verification.map((item) => `- ${item}`),
		);
	}
	lines.push(
		"",
		"### Load behavior",
		"- Preview only. This does not overwrite live working-state.",
	);
	lines.push(
		`- To resume manually, send: \`Resume from checkpoint ${checkpoint.id}\``,
	);
	lines.push(
		"- To resume from a selector, run `/load-checkpoint` with no arguments and choose a checkpoint.",
	);
	return lines.join("\n");
}

export function formatCheckpointList(
	checkpoints: readonly SavedCheckpoint[],
	query?: string,
): string {
	const header = query
		? `## Checkpoints matching \`${query}\``
		: "## Recent checkpoints";
	if (checkpoints.length === 0) {
		return [header, "", "No project-scoped checkpoints found."].join("\n");
	}
	const lines = [header, ""];
	for (const checkpoint of checkpoints) {
		lines.push(`- \`${checkpoint.id}\` — ${checkpoint.title}`);
		lines.push(`  - ${checkpoint.summary}`);
		if (checkpoint.nextMove) lines.push(`  - next: ${checkpoint.nextMove}`);
	}
	lines.push(
		"",
		"Run `/load-checkpoint` to pick a checkpoint interactively, or `/load-checkpoint <id-or-query>` to preview one match.",
	);
	return lines.join("\n");
}
