import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type { EvidenceSlice, OperationVerificationSummary } from "./types.js";

export type AdmissionContextSourceKind =
	| "file"
	| "browser"
	| "artifact"
	| "tool_output"
	| "manual";

export type AdmissionContextFreshnessState = "fresh" | "stale" | "unknown";

export type AdmissionContextLedgerEventType =
	| "context_visible"
	| "context_admitted"
	| "context_rejected"
	| "context_removed"
	| "context_bundle_revised"
	| "context_bundle_used";

export interface AdmissionContextBundleItem {
	readonly id: string;
	readonly path: string;
	readonly displayName: string;
	readonly sourceKind: AdmissionContextSourceKind;
	readonly text: string;
	readonly byteLength: number;
	readonly contentHash: string;
	readonly contentRevisionID: string;
	readonly freshnessState: AdmissionContextFreshnessState;
	readonly admittedAt: number;
	readonly truncated: boolean;
}

export interface AdmissionContextRejectedPath {
	readonly path: string;
	readonly displayName: string;
	readonly reason: string;
	readonly rejectedAt: number;
}

export interface AdmissionContextLedgerEvent {
	readonly id: string;
	readonly type: AdmissionContextLedgerEventType;
	readonly bundleID: string;
	readonly bundleRevisionID: string;
	readonly path?: string;
	readonly detail?: string;
	readonly createdAt: number;
}

export interface AdmissionContextBundle {
	readonly bundleID: string;
	readonly revisionID: string;
	readonly revisionNumber: number;
	readonly items: readonly AdmissionContextBundleItem[];
	readonly rejectedPaths: readonly AdmissionContextRejectedPath[];
	readonly ledger: readonly AdmissionContextLedgerEvent[];
}

export interface CreateAdmissionContextBundleOptions {
	readonly bundleID?: string;
}

export interface AdmitContextBundleItemInput {
	readonly path: string;
	readonly displayName?: string;
	readonly sourceKind?: AdmissionContextSourceKind;
	readonly text: string;
	readonly admittedAt?: number;
	readonly maxBytes?: number;
	readonly freshnessState?: AdmissionContextFreshnessState;
}

export interface RejectContextBundlePathInput {
	readonly path: string;
	readonly displayName?: string;
	readonly reason: string;
	readonly rejectedAt?: number;
}

export interface RemoveContextBundleItemInput {
	readonly path: string;
	readonly removedAt?: number;
}

export interface UseContextBundleInput {
	readonly usedAt?: number;
	readonly detail?: string;
}

export interface VisibleContextSourceInput {
	readonly path: string;
	readonly displayName?: string;
	readonly sourceKind?: AdmissionContextSourceKind;
	readonly detail?: string;
}

export interface ReadAdmissionContextFileSnapshotInput {
	readonly cwd: string;
	readonly inputPath: string;
	readonly maxBytes?: number;
}

export type ReadAdmissionContextFileSnapshotResult =
	| {
			readonly ok: true;
			readonly path: string;
			readonly displayName: string;
			readonly text: string;
			readonly byteLength: number;
			readonly truncated: boolean;
	  }
	| {
			readonly ok: false;
			readonly path: string;
			readonly reason: string;
	  };

const DEFAULT_BUNDLE_ID = "context-bundle";
const DEFAULT_MAX_CONTEXT_BYTES = 64 * 1024;

function pathLooksSensitive(inputPath: string): boolean {
	const name = path.basename(inputPath).toLowerCase();
	return (
		name.startsWith(".env") ||
		name.includes("secret") ||
		name.includes("credential") ||
		name.includes("token") ||
		name.includes("apikey") ||
		name.includes("api_key") ||
		name.endsWith(".pem") ||
		name.endsWith(".key") ||
		name.endsWith(".p12")
	);
}

function isPathInsideDirectory(candidate: string, directory: string): boolean {
	const relative = path.relative(directory, candidate);
	return (
		relative === "" ||
		(!relative.startsWith("..") && !path.isAbsolute(relative))
	);
}

function hashText(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

function stableID(prefix: string, value: string): string {
	return `${prefix}:${hashText(value).slice(0, 16)}`;
}

function formatRevisionID(bundleID: string, revisionNumber: number): string {
	return `${bundleID}:rev-${revisionNumber.toString().padStart(6, "0")}`;
}

function normalizeDisplayName(
	inputPath: string,
	displayName: string | undefined,
): string {
	const normalized = displayName?.replace(/\s+/g, " ").trim();
	if (normalized) {
		return normalized;
	}
	const base = path.basename(inputPath);
	return base.length > 0 ? base : inputPath;
}

function clampSnapshot(
	text: string,
	maxBytes: number,
): {
	readonly snapshot: string;
	readonly byteLength: number;
	readonly truncated: boolean;
} {
	const buffer = Buffer.from(text, "utf8");
	if (buffer.byteLength <= maxBytes) {
		return { snapshot: text, byteLength: buffer.byteLength, truncated: false };
	}
	return {
		snapshot: buffer.subarray(0, Math.max(0, maxBytes)).toString("utf8"),
		byteLength: buffer.byteLength,
		truncated: true,
	};
}

function appendLedgerEvent(
	bundle: AdmissionContextBundle,
	event: Omit<AdmissionContextLedgerEvent, "id" | "bundleID">,
): AdmissionContextBundle {
	const nextEvent: AdmissionContextLedgerEvent = {
		...event,
		id: `context-ledger:${bundle.bundleID}:${bundle.ledger.length + 1}:${event.type}`,
		bundleID: bundle.bundleID,
	};
	return {
		...bundle,
		ledger: [...bundle.ledger, nextEvent],
	};
}

function withRevision(bundle: AdmissionContextBundle): AdmissionContextBundle {
	const revisionNumber = bundle.revisionNumber + 1;
	return {
		...bundle,
		revisionNumber,
		revisionID: formatRevisionID(bundle.bundleID, revisionNumber),
	};
}

function statusForLedgerEvent(
	type: AdmissionContextLedgerEventType,
): OperationVerificationSummary["status"] {
	switch (type) {
		case "context_rejected":
			return "blocked";
		case "context_visible":
			return "candidate";
		case "context_admitted":
		case "context_removed":
		case "context_bundle_revised":
		case "context_bundle_used":
			return "verified";
	}
}

export function createAdmissionContextBundle(
	options: CreateAdmissionContextBundleOptions = {},
): AdmissionContextBundle {
	const bundleID = options.bundleID ?? DEFAULT_BUNDLE_ID;
	return {
		bundleID,
		revisionID: formatRevisionID(bundleID, 0),
		revisionNumber: 0,
		items: [],
		rejectedPaths: [],
		ledger: [],
	};
}

export function readAdmissionContextFileSnapshot(
	input: ReadAdmissionContextFileSnapshotInput,
): ReadAdmissionContextFileSnapshotResult {
	const workspaceRoot = path.resolve(input.cwd);
	const resolvedPath = path.resolve(workspaceRoot, input.inputPath);
	if (!isPathInsideDirectory(resolvedPath, workspaceRoot)) {
		return {
			ok: false,
			path: resolvedPath,
			reason: "Context admission path is outside the active workspace.",
		};
	}
	if (pathLooksSensitive(resolvedPath)) {
		return {
			ok: false,
			path: resolvedPath,
			reason:
				"Context admission path looks like secrets or credentials and is blocked by default.",
		};
	}
	let stat: fs.Stats;
	try {
		stat = fs.statSync(resolvedPath);
	} catch {
		return {
			ok: false,
			path: resolvedPath,
			reason: "Context admission path does not exist.",
		};
	}
	if (!stat.isFile()) {
		return {
			ok: false,
			path: resolvedPath,
			reason: "Context admission path is not a readable file.",
		};
	}
	const maxBytes = Math.max(1, input.maxBytes ?? DEFAULT_MAX_CONTEXT_BYTES);
	let file: number | undefined;
	try {
		file = fs.openSync(resolvedPath, "r");
		const byteLimit = Math.min(maxBytes, stat.size);
		const buffer = Buffer.alloc(byteLimit);
		const bytesRead = fs.readSync(file, buffer, 0, byteLimit, 0);
		const snapshotBuffer = buffer.subarray(0, bytesRead);
		if (snapshotBuffer.includes(0)) {
			return {
				ok: false,
				path: resolvedPath,
				reason: "Context admission path appears to be binary.",
			};
		}
		return {
			ok: true,
			path: resolvedPath,
			displayName: path.basename(resolvedPath),
			text: snapshotBuffer.toString("utf8"),
			byteLength: stat.size,
			truncated: stat.size > maxBytes,
		};
	} catch {
		return {
			ok: false,
			path: resolvedPath,
			reason: "Context admission path could not be read.",
		};
	} finally {
		if (file !== undefined) {
			fs.closeSync(file);
		}
	}
}

export function admitContextBundleItem(
	bundle: AdmissionContextBundle,
	input: AdmitContextBundleItemInput,
): AdmissionContextBundle {
	const maxBytes = Math.max(1, input.maxBytes ?? DEFAULT_MAX_CONTEXT_BYTES);
	const { snapshot, byteLength, truncated } = clampSnapshot(
		input.text,
		maxBytes,
	);
	const nextBundle = withRevision(bundle);
	const displayName = normalizeDisplayName(input.path, input.displayName);
	const item: AdmissionContextBundleItem = {
		id: stableID("context-item", input.path),
		path: input.path,
		displayName,
		sourceKind: input.sourceKind ?? "file",
		text: snapshot,
		byteLength,
		contentHash: hashText(snapshot),
		contentRevisionID: stableID("context-content", `${input.path}:${snapshot}`),
		freshnessState: input.freshnessState ?? "fresh",
		admittedAt: input.admittedAt ?? Date.now(),
		truncated,
	};
	const withoutExisting = nextBundle.items.filter(
		(existing) => existing.path !== input.path,
	);
	const withoutRejected = nextBundle.rejectedPaths.filter(
		(existing) => existing.path !== input.path,
	);
	const revised: AdmissionContextBundle = {
		...nextBundle,
		items: [...withoutExisting, item],
		rejectedPaths: withoutRejected,
	};
	const admitted = appendLedgerEvent(revised, {
		type: "context_admitted",
		bundleRevisionID: revised.revisionID,
		path: input.path,
		detail: `${displayName} admitted as ${item.sourceKind} context${truncated ? " · truncated" : ""}`,
		createdAt: item.admittedAt,
	});
	return appendLedgerEvent(admitted, {
		type: "context_bundle_revised",
		bundleRevisionID: revised.revisionID,
		detail: `${revised.items.length} admitted context item${revised.items.length === 1 ? "" : "s"}`,
		createdAt: item.admittedAt,
	});
}

export function rejectContextBundlePath(
	bundle: AdmissionContextBundle,
	input: RejectContextBundlePathInput,
): AdmissionContextBundle {
	const rejectedAt = input.rejectedAt ?? Date.now();
	const displayName = normalizeDisplayName(input.path, input.displayName);
	const rejectedPath: AdmissionContextRejectedPath = {
		path: input.path,
		displayName,
		reason: input.reason,
		rejectedAt,
	};
	const nextBundle: AdmissionContextBundle = {
		...bundle,
		rejectedPaths: [
			...bundle.rejectedPaths.filter(
				(existing) => existing.path !== input.path,
			),
			rejectedPath,
		],
	};
	return appendLedgerEvent(nextBundle, {
		type: "context_rejected",
		bundleRevisionID: nextBundle.revisionID,
		path: input.path,
		detail: input.reason,
		createdAt: rejectedAt,
	});
}

export function removeContextBundleItem(
	bundle: AdmissionContextBundle,
	input: RemoveContextBundleItemInput,
): AdmissionContextBundle {
	const existing = bundle.items.find((item) => item.path === input.path);
	if (!existing) {
		return bundle;
	}
	const removedAt = input.removedAt ?? Date.now();
	const revised: AdmissionContextBundle = {
		...withRevision(bundle),
		items: bundle.items.filter((item) => item.path !== input.path),
	};
	const removed = appendLedgerEvent(revised, {
		type: "context_removed",
		bundleRevisionID: revised.revisionID,
		path: input.path,
		detail: `${existing.displayName} removed from admitted context`,
		createdAt: removedAt,
	});
	return appendLedgerEvent(removed, {
		type: "context_bundle_revised",
		bundleRevisionID: revised.revisionID,
		detail: `${revised.items.length} admitted context item${revised.items.length === 1 ? "" : "s"}`,
		createdAt: removedAt,
	});
}

export function markContextBundleUsed(
	bundle: AdmissionContextBundle,
	input: UseContextBundleInput = {},
): AdmissionContextBundle {
	const usedAt = input.usedAt ?? Date.now();
	return appendLedgerEvent(bundle, {
		type: "context_bundle_used",
		bundleRevisionID: bundle.revisionID,
		detail:
			input.detail ??
			`${bundle.items.length} admitted context item${bundle.items.length === 1 ? "" : "s"} exposed to model input`,
		createdAt: usedAt,
	});
}

export function buildContextBundleModelInputHeader(
	bundle: AdmissionContextBundle,
): string {
	const lines = [
		"Context Bundle:",
		`- bundle_id: ${bundle.bundleID}`,
		`- bundle_revision_id: ${bundle.revisionID}`,
		`- admitted_items: ${bundle.items.length}`,
		"- invariant: visible sources are not admitted content unless listed below",
	];
	for (const item of bundle.items) {
		lines.push(
			`- item: ${item.displayName} | ${item.path} | ${item.sourceKind} | ${item.byteLength} bytes | ${item.freshnessState}${item.truncated ? " | truncated" : ""}`,
		);
	}
	return lines.join("\n");
}

export function buildContextBundleModelInputSection(
	bundle: AdmissionContextBundle,
	visibleSources: readonly VisibleContextSourceInput[] = [],
): string {
	const admittedPaths = new Set(bundle.items.map((item) => item.path));
	const visiblePathOnlySources = visibleSources.filter(
		(source) => !admittedPaths.has(source.path),
	);
	const lines = [buildContextBundleModelInputHeader(bundle)];
	if (visiblePathOnlySources.length > 0) {
		lines.push("", "Visible sources, path-only metadata:");
		for (const source of visiblePathOnlySources) {
			const displayName = normalizeDisplayName(source.path, source.displayName);
			lines.push(
				`- visible: ${displayName} | ${source.path} | ${source.sourceKind ?? "file"}`,
			);
		}
	}
	if (bundle.items.length > 0) {
		lines.push("", "Admitted context snapshots:");
		for (const item of bundle.items) {
			lines.push(
				[
					`--- admitted_context ${item.id} ---`,
					`path: ${item.path}`,
					`bundle_revision_id: ${bundle.revisionID}`,
					`content_revision_id: ${item.contentRevisionID}`,
					item.text,
					`--- end_admitted_context ${item.id} ---`,
				].join("\n"),
			);
		}
	}
	return lines.join("\n");
}

export function createContextBundleEvidenceSlices(
	bundle: AdmissionContextBundle,
	visibleSources: readonly VisibleContextSourceInput[] = [],
): EvidenceSlice[] {
	const admittedPaths = new Set(bundle.items.map((item) => item.path));
	const rejectedPaths = new Set(bundle.rejectedPaths.map((item) => item.path));
	const admittedRows: EvidenceSlice[] = bundle.items.map((item) => ({
		id: item.id,
		source: `context-bundle:${bundle.bundleID}`,
		label: `${item.displayName} [admitted]`,
		detail: `${item.path} · ${item.byteLength} bytes · ${item.freshnessState} · ${bundle.revisionID}${item.truncated ? " · truncated" : ""}`,
		claimStatus: "observed",
		decision: "admit_to_working_context",
		status: "admitted",
	}));
	const visibleRows: EvidenceSlice[] = visibleSources
		.filter(
			(source) =>
				!admittedPaths.has(source.path) && !rejectedPaths.has(source.path),
		)
		.map((source) => {
			const displayName = normalizeDisplayName(source.path, source.displayName);
			return {
				id: stableID("context-visible", source.path),
				source: "visible-source",
				label: `${displayName} [visible]`,
				detail: source.detail ?? `${source.path} · visible · not admitted`,
				claimStatus: "observed" as const,
				decision: "admit_to_working_context" as const,
				status: "candidate" as const,
			};
		});
	const rejectedRows: EvidenceSlice[] = bundle.rejectedPaths.map((item) => ({
		id: stableID("context-rejected", item.path),
		source: `context-bundle:${bundle.bundleID}`,
		label: `${item.displayName} [rejected]`,
		detail: `${item.path} · ${item.reason}`,
		claimStatus: "observed",
		decision: "reject_as_unsupported",
		status: "blocked",
	}));
	return [...admittedRows, ...visibleRows, ...rejectedRows];
}

export function createContextBundleOperationRows(
	bundle: AdmissionContextBundle,
	maxEvents = 6,
): OperationVerificationSummary[] {
	return bundle.ledger.slice(-Math.max(1, maxEvents)).map((event) => ({
		id: event.id,
		label: event.path
			? `${event.type} ${normalizeDisplayName(event.path, undefined)}`
			: event.type,
		status: statusForLedgerEvent(event.type),
		detail: event.detail ?? event.bundleRevisionID,
	}));
}
