import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
	type AuthorizationRecord,
	type AutonomyAuditEntry,
	assertValidAutonomyAuditEntry,
	assertValidCompanionRecord,
	assertValidMemoryEdge,
	type CompanionObjectQuery,
	type CompanionRecord,
	type MemoryEdge,
	parseAutonomyAuditEntry,
	parseCompanionRecord,
	parseMemoryEdge,
} from "./companion-types.js";

export interface CompanionStorePaths {
	storeDir: string;
	objectsPath: string;
	edgesPath: string;
	authorizationsPath: string;
	auditsPath: string;
}

export interface CompanionStoreOptions {
	rootDir: string;
	workspaceKey: string;
}

interface FileCacheEntry<T> {
	mtimeMs: number;
	size: number;
	parsed: T[];
}

const fileCache = new Map<string, FileCacheEntry<unknown>>();

export function workspaceKeyForPath(workspacePath: string): string {
	return createHash("sha256").update(workspacePath).digest("hex").slice(0, 16);
}

export function createCompanionStorePaths(
	options: CompanionStoreOptions,
): CompanionStorePaths {
	const storeDir = join(options.rootDir, options.workspaceKey);
	return {
		storeDir,
		objectsPath: join(storeDir, "objects.jsonl"),
		edgesPath: join(storeDir, "edges.jsonl"),
		authorizationsPath: join(storeDir, "authorizations.jsonl"),
		auditsPath: join(storeDir, "audits.jsonl"),
	};
}

export class CompanionStore {
	static forWorkspace(rootDir: string, workspacePath: string): CompanionStore {
		return new CompanionStore(
			createCompanionStorePaths({
				rootDir,
				workspaceKey: workspaceKeyForPath(workspacePath),
			}),
		);
	}

	static fromWorkspaceKey(
		rootDir: string,
		workspaceKey: string,
	): CompanionStore {
		return new CompanionStore(
			createCompanionStorePaths({ rootDir, workspaceKey }),
		);
	}

	constructor(private readonly _paths: CompanionStorePaths) {}

	get paths(): CompanionStorePaths {
		return this._paths;
	}

	appendObject(record: CompanionRecord): void {
		assertValidCompanionRecord(record);
		this._appendJsonLine(this._paths.objectsPath, record);
	}

	appendEdge(edge: MemoryEdge): void {
		assertValidMemoryEdge(edge);
		this._appendJsonLine(this._paths.edgesPath, edge);
	}

	appendAuthorization(record: AuthorizationRecord): void {
		assertValidCompanionRecord(record);
		this._appendJsonLine(this._paths.authorizationsPath, record);
	}

	appendAudit(entry: AutonomyAuditEntry): void {
		assertValidAutonomyAuditEntry(entry);
		this._appendJsonLine(this._paths.auditsPath, entry);
	}

	readObjects(): CompanionRecord[] {
		return this._collapseLatestById(
			this._readJsonLines(this._paths.objectsPath, parseCompanionRecord),
		);
	}

	readEdges(): MemoryEdge[] {
		return this._readJsonLines(this._paths.edgesPath, parseMemoryEdge);
	}

	readAuthorizations(): AuthorizationRecord[] {
		return this._collapseLatestById(
			this._readJsonLines(this._paths.authorizationsPath, (value) => {
				const record = parseCompanionRecord(value);
				if (record.family !== "authorization") {
					throw new Error(
						"Authorization store may only contain authorization records",
					);
				}
				return record;
			}),
		);
	}

	readAudits(): AutonomyAuditEntry[] {
		return this._readJsonLines(this._paths.auditsPath, parseAutonomyAuditEntry);
	}

	queryObjects(query: CompanionObjectQuery = {}): CompanionRecord[] {
		return this.readObjects().filter((record) =>
			this._matchesObjectQuery(record, query),
		);
	}

	private _matchesObjectQuery(
		record: CompanionRecord,
		query: CompanionObjectQuery,
	): boolean {
		if (!query.includeDeprecated && record.promotionStage === "deprecated") {
			return false;
		}
		if (!query.includeSuperseded && record.promotionStage === "superseded") {
			return false;
		}
		if (query.family && record.family !== query.family) {
			return false;
		}
		if (query.claimLevel && record.claimLevel !== query.claimLevel) {
			return false;
		}
		if (
			query.promotionStage &&
			record.promotionStage !== query.promotionStage
		) {
			return false;
		}
		if (query.authoredBy && record.authoredBy !== query.authoredBy) {
			return false;
		}
		if (
			query.sourceCompanion &&
			record.sourceCompanion !== query.sourceCompanion
		) {
			return false;
		}
		if (query.sensitivity && record.sensitivity !== query.sensitivity) {
			return false;
		}
		if (query.tags && !query.tags.every((tag) => record.tags.includes(tag))) {
			return false;
		}
		if (
			query.scopes &&
			!query.scopes.every((scopeQuery) =>
				record.scopes.some(
					(scope) =>
						scope.type === scopeQuery.type &&
						(scopeQuery.id === undefined || scope.id === scopeQuery.id),
				),
			)
		) {
			return false;
		}
		return true;
	}

	private _collapseLatestById<T extends { id: string }>(records: T[]): T[] {
		const latestById = new Map<string, T>();
		for (const record of records) {
			latestById.delete(record.id);
			latestById.set(record.id, record);
		}
		return [...latestById.values()];
	}

	private _appendJsonLine(path: string, value: unknown): void {
		this._ensureStoreDir();
		appendFileSync(path, `${JSON.stringify(value)}\n`, "utf8");
		const cached = fileCache.get(path);
		if (cached) {
			try {
				const stat = statSync(path);
				cached.parsed.push(value);
				cached.mtimeMs = stat.mtimeMs;
				cached.size = stat.size;
			} catch {
				fileCache.delete(path);
			}
		}
	}

	private _readJsonLines<T>(path: string, parser: (value: unknown) => T): T[] {
		if (!existsSync(path)) {
			fileCache.delete(path);
			return [];
		}

		try {
			const stat = statSync(path);
			const cached = fileCache.get(path) as FileCacheEntry<T> | undefined;
			if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
				return cached.parsed;
			}

			const content = readFileSync(path, "utf8");
			const lines = content.split(/\r?\n/);
			const parsed: T[] = [];

			for (let index = 0; index < lines.length; index += 1) {
				const line = lines[index]?.trim();
				if (!line) {
					continue;
				}

				let rawValue: unknown;
				try {
					rawValue = JSON.parse(line);
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					throw new Error(`Invalid JSON in ${path}:${index + 1} — ${message}`);
				}

				try {
					parsed.push(parser(rawValue));
				} catch (error) {
					const message = error instanceof Error ? error.message : String(error);
					throw new Error(`Invalid record in ${path}:${index + 1} — ${message}`);
				}
			}

			fileCache.set(path, {
				mtimeMs: stat.mtimeMs,
				size: stat.size,
				parsed,
			});

			return parsed;
		} catch (err) {
			if (err instanceof Error && err.message.startsWith("Invalid ")) {
				throw err;
			}
			return [];
		}
	}

	private _ensureStoreDir(): void {
		mkdirSync(this._paths.storeDir, { recursive: true });
	}
}
