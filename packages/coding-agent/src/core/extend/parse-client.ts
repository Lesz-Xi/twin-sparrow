export const DEFAULT_EXTEND_API_BASE_URL = "https://api.extend.ai";
export const DEFAULT_EXTEND_API_VERSION = "2026-02-09";

export type ExtendFetch = (
	input: string | URL,
	init?: RequestInit,
) => Promise<Response>;

export type ExtendParseTarget = "markdown" | "spatial";
export type ExtendParseChunkingStrategyType = "page" | "section" | "document";
export type ExtendParseEngine = "parse_performance" | "parse_light";
export type ExtendParseTableTargetFormat = "markdown" | "html";
export type ExtendParseRunStatus =
	| "PENDING"
	| "PROCESSING"
	| "PROCESSED"
	| "FAILED";
export type ExtendParseResponseType = "json" | "url";

export interface ExtendFileFromUrlSettings {
	readonly password?: string;
}

export interface ExtendFileFromUrl {
	readonly url: string;
	readonly name?: string;
	readonly settings?: ExtendFileFromUrlSettings;
}

export interface ExtendFileFromId {
	readonly id: string;
}

export type ExtendParseFile = ExtendFileFromUrl | ExtendFileFromId;

export interface ExtendParseChunkingStrategyOptions {
	readonly minCharacters?: number;
	readonly maxCharacters?: number;
}

export interface ExtendParseChunkingStrategy {
	readonly type?: ExtendParseChunkingStrategyType;
	readonly options?: ExtendParseChunkingStrategyOptions;
}

export interface ExtendParseFigureOptions {
	readonly enabled?: boolean;
	readonly figureImageClippingEnabled?: boolean;
	readonly advancedChartExtractionEnabled?: boolean;
}

export interface ExtendParseTableAgenticOptions {
	readonly enabled?: boolean;
	readonly customInstructions?: string;
}

export interface ExtendParseTableOptions {
	readonly targetFormat?: ExtendParseTableTargetFormat;
	readonly tableHeaderContinuationEnabled?: boolean;
	readonly cellBlocksEnabled?: boolean;
	readonly agentic?: ExtendParseTableAgenticOptions;
}

export interface ExtendParseTextAgenticOptions {
	readonly enabled?: boolean;
	readonly customInstructions?: string;
}

export interface ExtendParseTextOptions {
	readonly signatureDetectionEnabled?: boolean;
	readonly agentic?: ExtendParseTextAgenticOptions;
}

export interface ExtendParseBlockOptions {
	readonly figures?: ExtendParseFigureOptions;
	readonly tables?: ExtendParseTableOptions;
	readonly text?: ExtendParseTextOptions;
	readonly keyValue?: Readonly<Record<string, unknown>>;
	readonly barcodes?: Readonly<Record<string, unknown>>;
	readonly formulas?: Readonly<Record<string, unknown>>;
}

export interface ExtendParsePageRange {
	readonly start: number;
	readonly end: number;
}

export interface ExtendParseAdvancedOptions {
	readonly pageRotationEnabled?: boolean;
	readonly pageRanges?: readonly ExtendParsePageRange[];
	readonly excelParsingMode?: "basic" | "advanced";
	readonly excelSkipHiddenContent?: boolean;
	readonly excelUseRawCellValues?: boolean;
	readonly excelSkipCalculation?: boolean;
	readonly verticalGroupingThreshold?: number;
	readonly returnOcr?: Readonly<{ readonly words?: boolean }>;
	readonly alwaysConvertToPdf?: boolean;
	readonly enrichmentFormat?: "xml" | "bracket";
	readonly imageConversionQuality?: "high" | "medium" | "low";
	readonly formattingDetection?: readonly Readonly<{
		readonly type: "change_tracking";
	}>[];
}

export interface ExtendParseConfig {
	readonly target?: ExtendParseTarget;
	readonly chunkingStrategy?: ExtendParseChunkingStrategy;
	readonly engine?: ExtendParseEngine;
	readonly engineVersion?: string;
	readonly blockOptions?: ExtendParseBlockOptions;
	readonly advancedOptions?: ExtendParseAdvancedOptions;
}

export interface CreateExtendParseRunRequest {
	readonly file: ExtendParseFile;
	readonly config?: ExtendParseConfig;
	readonly metadata?: Readonly<Record<string, unknown>>;
	readonly responseType?: ExtendParseResponseType;
	readonly signal?: AbortSignal;
}

export interface RetrieveExtendParseRunRequest {
	readonly id: string;
	readonly responseType?: ExtendParseResponseType;
	readonly signal?: AbortSignal;
}

export interface ExtendParsePollingOptions {
	readonly maxWaitMs?: number;
	readonly fastPollDurationMs?: number;
	readonly fastPollIntervalMs?: number;
	readonly initialDelayMs?: number;
	readonly maxDelayMs?: number;
	readonly backoffMultiplier?: number;
	readonly signal?: AbortSignal;
}

export interface ExtendParseChunkPageRange {
	readonly start: number;
	readonly end: number;
}

export interface ExtendParseChunkMetadata {
	readonly pageRange: ExtendParseChunkPageRange;
	readonly minOcrConfidence?: number | null;
	readonly avgOcrConfidence?: number | null;
	readonly raw: Readonly<Record<string, unknown>>;
}

export interface ExtendParseBoundingBox {
	readonly left: number | null;
	readonly top: number | null;
	readonly right: number | null;
	readonly bottom: number | null;
}

export interface ExtendParsePoint {
	readonly x: number;
	readonly y: number;
}

export interface ExtendParseBlock {
	readonly object: "block";
	readonly id: string;
	readonly parentBlockId?: string;
	readonly type: string;
	readonly content: string;
	readonly details: Readonly<Record<string, unknown>>;
	readonly metadata: Readonly<Record<string, unknown>>;
	readonly polygon: readonly ExtendParsePoint[];
	readonly boundingBox: ExtendParseBoundingBox;
	readonly children?: readonly ExtendParseBlock[];
	readonly raw: Readonly<Record<string, unknown>>;
}

export interface ExtendParseChunk {
	readonly object: "chunk";
	readonly type: ExtendParseChunkingStrategyType;
	readonly content: string;
	readonly metadata: ExtendParseChunkMetadata;
	readonly blocks: readonly ExtendParseBlock[];
	readonly raw: Readonly<Record<string, unknown>>;
}

export interface ExtendParseRunOutput {
	readonly chunks: readonly ExtendParseChunk[];
	readonly ocr?: Readonly<Record<string, unknown>>;
	readonly raw: Readonly<Record<string, unknown>>;
}

export interface ExtendParseRun {
	readonly object: "parse_run";
	readonly id: string;
	readonly status: ExtendParseRunStatus;
	readonly failureReason: string | null;
	readonly failureMessage: string | null;
	readonly output: ExtendParseRunOutput | null;
	readonly outputUrl: string | null;
	readonly metrics: Readonly<Record<string, unknown>> | null;
	readonly config: Readonly<Record<string, unknown>>;
	readonly usage: Readonly<Record<string, unknown>> | null;
	readonly raw: Readonly<Record<string, unknown>>;
}

export interface ExtendParseClientOptions {
	readonly apiKey: string;
	readonly apiVersion?: string;
	readonly baseUrl?: string;
	readonly workspaceId?: string;
	readonly fetch?: ExtendFetch;
}

export class ExtendParseError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ExtendParseError";
	}
}

export class ExtendApiError extends ExtendParseError {
	readonly status: number;
	readonly code: string | undefined;
	readonly retryable: boolean | undefined;
	readonly requestId: string | undefined;

	constructor(input: {
		readonly status: number;
		readonly message: string;
		readonly code?: string;
		readonly retryable?: boolean;
		readonly requestId?: string;
	}) {
		super(input.message);
		this.name = "ExtendApiError";
		this.status = input.status;
		this.code = input.code;
		this.retryable = input.retryable;
		this.requestId = input.requestId;
	}
}

export class ExtendParseRunFailedError extends ExtendParseError {
	readonly run: ExtendParseRun;

	constructor(run: ExtendParseRun) {
		super(
			run.failureMessage ??
				run.failureReason ??
				`Extend parse run ${run.id} failed`,
		);
		this.name = "ExtendParseRunFailedError";
		this.run = run;
	}
}

export class ExtendParsePollingTimeoutError extends ExtendParseError {
	readonly runId: string;
	readonly maxWaitMs: number;

	constructor(runId: string, maxWaitMs: number) {
		super(`Timed out waiting ${maxWaitMs}ms for Extend parse run ${runId}`);
		this.name = "ExtendParsePollingTimeoutError";
		this.runId = runId;
		this.maxWaitMs = maxWaitMs;
	}
}

export function createExtendParseClient(
	options: ExtendParseClientOptions,
): ExtendParseClient {
	return new ExtendParseClient(options);
}

export class ExtendParseClient {
	private readonly apiKey: string;
	private readonly apiVersion: string;
	private readonly baseUrl: string;
	private readonly workspaceId: string | undefined;
	private readonly fetchImpl: ExtendFetch;

	constructor(options: ExtendParseClientOptions) {
		const apiKey = options.apiKey.trim();
		if (!apiKey) {
			throw new ExtendParseError("Extend API key is required");
		}

		this.apiKey = apiKey;
		this.apiVersion = options.apiVersion ?? DEFAULT_EXTEND_API_VERSION;
		this.baseUrl = normalizeBaseUrl(
			options.baseUrl ?? DEFAULT_EXTEND_API_BASE_URL,
		);
		this.workspaceId = options.workspaceId?.trim() || undefined;
		this.fetchImpl = options.fetch ?? fetch;
	}

	async createParseRun(
		request: CreateExtendParseRunRequest,
	): Promise<ExtendParseRun> {
		const url = this.buildUrl(
			"/parse_runs",
			request.responseType ? { responseType: request.responseType } : undefined,
		);
		const body = JSON.stringify({
			file: request.file,
			config: request.config,
			metadata: request.metadata,
		});
		const json = await this.requestJson(url, {
			method: "POST",
			body,
			signal: request.signal,
		});
		return parseExtendParseRun(json);
	}

	async retrieveParseRun(
		request: RetrieveExtendParseRunRequest,
	): Promise<ExtendParseRun> {
		const id = request.id.trim();
		if (!id) {
			throw new ExtendParseError("Extend parse run id is required");
		}
		const url = this.buildUrl(
			`/parse_runs/${encodeURIComponent(id)}`,
			request.responseType ? { responseType: request.responseType } : undefined,
		);
		const json = await this.requestJson(url, {
			method: "GET",
			signal: request.signal,
		});
		return parseExtendParseRun(json);
	}

	async createAndPoll(
		request: CreateExtendParseRunRequest,
		options: ExtendParsePollingOptions = {},
	): Promise<ExtendParseRun> {
		let run = await this.createParseRun({
			...request,
			signal: options.signal ?? request.signal,
		});
		if (run.status === "PROCESSED") {
			return run;
		}
		if (run.status === "FAILED") {
			throw new ExtendParseRunFailedError(run);
		}

		const startMs = Date.now();
		let delayMs = options.initialDelayMs ?? 1_000;
		const fastPollDurationMs = options.fastPollDurationMs ?? 30_000;
		const fastPollIntervalMs = options.fastPollIntervalMs ?? 1_000;
		const maxDelayMs = options.maxDelayMs ?? 30_000;
		const backoffMultiplier = options.backoffMultiplier ?? 1.15;

		while (run.status === "PENDING" || run.status === "PROCESSING") {
			const elapsedMs = Date.now() - startMs;
			if (options.maxWaitMs !== undefined && elapsedMs >= options.maxWaitMs) {
				throw new ExtendParsePollingTimeoutError(run.id, options.maxWaitMs);
			}

			const nextDelayMs =
				elapsedMs < fastPollDurationMs ? fastPollIntervalMs : delayMs;
			const boundedDelayMs =
				options.maxWaitMs === undefined
					? nextDelayMs
					: Math.min(nextDelayMs, options.maxWaitMs - elapsedMs);
			await wait(Math.max(0, boundedDelayMs), options.signal);

			run = await this.retrieveParseRun({
				id: run.id,
				responseType: request.responseType,
				signal: options.signal,
			});
			delayMs = Math.min(maxDelayMs, Math.max(1, delayMs * backoffMultiplier));
		}

		if (run.status === "FAILED") {
			throw new ExtendParseRunFailedError(run);
		}
		return run;
	}

	private buildUrl(
		path: string,
		query?: Readonly<Record<string, string>>,
	): string {
		const url = new URL(`${this.baseUrl}${path}`);
		if (query) {
			for (const [key, value] of Object.entries(query)) {
				url.searchParams.set(key, value);
			}
		}
		return url.toString();
	}

	private async requestJson(url: string, init: RequestInit): Promise<unknown> {
		const headers: Record<string, string> = {
			Authorization: `Bearer ${this.apiKey}`,
			"Content-Type": "application/json",
			"x-extend-api-version": this.apiVersion,
		};
		if (this.workspaceId) {
			headers["x-extend-workspace-id"] = this.workspaceId;
		}

		const response = await this.fetchImpl(url, { ...init, headers });
		const json = await readJson(response);
		if (!response.ok) {
			throw toExtendApiError(response.status, json);
		}
		return json;
	}
}

function normalizeBaseUrl(baseUrl: string): string {
	const trimmed = baseUrl.trim();
	if (!trimmed) {
		throw new ExtendParseError("Extend API base URL is required");
	}
	return trimmed.replace(/\/+$/, "");
}

async function readJson(response: Response): Promise<unknown> {
	const text = await response.text();
	if (!text.trim()) {
		return null;
	}
	try {
		return JSON.parse(text) as unknown;
	} catch (error) {
		throw new ExtendParseError(
			`Extend returned invalid JSON: ${String(error)}`,
		);
	}
}

function toExtendApiError(status: number, value: unknown): ExtendApiError {
	const record = isRecord(value) ? value : undefined;
	const code = record ? getOptionalString(record, "code") : undefined;
	const message = record ? getOptionalString(record, "message") : undefined;
	const retryable = record
		? getOptionalBoolean(record, "retryable")
		: undefined;
	const requestId = record ? getOptionalString(record, "requestId") : undefined;
	return new ExtendApiError({
		status,
		code,
		retryable,
		requestId,
		message: message ?? `Extend API request failed with status ${status}`,
	});
}

function parseExtendParseRun(value: unknown): ExtendParseRun {
	const record = requireRecord(value, "Extend parse run");
	const object = requireString(record, "object", "Extend parse run");
	if (object !== "parse_run") {
		throw new ExtendParseError(
			`Expected Extend parse run object, received ${object}`,
		);
	}

	return {
		object: "parse_run",
		id: requireString(record, "id", "Extend parse run"),
		status: parseStatus(requireString(record, "status", "Extend parse run")),
		failureReason: getNullableString(record, "failureReason"),
		failureMessage: getNullableString(record, "failureMessage"),
		output: parseOutput(record.output),
		outputUrl: getNullableString(record, "outputUrl"),
		metrics: parseNullableRecord(record.metrics, "metrics"),
		config: parseOptionalRecord(record.config) ?? {},
		usage: parseNullableRecord(record.usage, "usage"),
		raw: record,
	};
}

function parseStatus(value: string): ExtendParseRunStatus {
	if (
		value === "PENDING" ||
		value === "PROCESSING" ||
		value === "PROCESSED" ||
		value === "FAILED"
	) {
		return value;
	}
	throw new ExtendParseError(`Unsupported Extend parse run status: ${value}`);
}

function parseOutput(value: unknown): ExtendParseRunOutput | null {
	if (value === null || value === undefined) {
		return null;
	}
	const record = requireRecord(value, "parse output");
	if (!Array.isArray(record.chunks)) {
		throw new ExtendParseError("Extend parse output missing chunks array");
	}
	return {
		chunks: record.chunks.map(parseChunk),
		ocr: parseOptionalRecord(record.ocr),
		raw: record,
	};
}

function parseChunk(value: unknown): ExtendParseChunk {
	const record = requireRecord(value, "parse chunk");
	const object = getOptionalString(record, "object") ?? "chunk";
	if (object !== "chunk") {
		throw new ExtendParseError(`Expected chunk object, received ${object}`);
	}
	const blocksValue = record.blocks;
	if (!Array.isArray(blocksValue)) {
		throw new ExtendParseError("Extend parse chunk missing blocks array");
	}
	return {
		object: "chunk",
		type: parseChunkType(requireString(record, "type", "parse chunk")),
		content: requireString(record, "content", "parse chunk"),
		metadata: parseChunkMetadata(record.metadata),
		blocks: blocksValue.map(parseBlock),
		raw: record,
	};
}

function parseChunkType(value: string): ExtendParseChunkingStrategyType {
	if (value === "page" || value === "section" || value === "document") {
		return value;
	}
	throw new ExtendParseError(`Unsupported Extend parse chunk type: ${value}`);
}

function parseChunkMetadata(value: unknown): ExtendParseChunkMetadata {
	const record = requireRecord(value, "chunk metadata");
	const pageRangeRecord = requireRecord(
		record.pageRange,
		"chunk metadata pageRange",
	);
	return {
		pageRange: {
			start: requireNumber(
				pageRangeRecord,
				"start",
				"chunk metadata pageRange",
			),
			end: requireNumber(pageRangeRecord, "end", "chunk metadata pageRange"),
		},
		minOcrConfidence: getOptionalNullableNumber(record, "minOcrConfidence"),
		avgOcrConfidence: getOptionalNullableNumber(record, "avgOcrConfidence"),
		raw: record,
	};
}

function parseBlock(value: unknown): ExtendParseBlock {
	const record = requireRecord(value, "parse block");
	const object = getOptionalString(record, "object") ?? "block";
	if (object !== "block") {
		throw new ExtendParseError(`Expected block object, received ${object}`);
	}
	const childrenValue = record.children;
	return {
		object: "block",
		id: requireString(record, "id", "parse block"),
		parentBlockId: getOptionalString(record, "parentBlockId"),
		type: requireString(record, "type", "parse block"),
		content: requireString(record, "content", "parse block"),
		details: parseOptionalRecord(record.details) ?? {},
		metadata: parseOptionalRecord(record.metadata) ?? {},
		polygon: parsePolygon(record.polygon),
		boundingBox: parseBoundingBox(record.boundingBox),
		children: Array.isArray(childrenValue)
			? childrenValue.map(parseBlock)
			: undefined,
		raw: record,
	};
}

function parsePolygon(value: unknown): readonly ExtendParsePoint[] {
	if (!Array.isArray(value)) {
		return [];
	}
	return value.map((point) => {
		const record = requireRecord(point, "polygon point");
		return {
			x: requireNumber(record, "x", "polygon point"),
			y: requireNumber(record, "y", "polygon point"),
		};
	});
}

function parseBoundingBox(value: unknown): ExtendParseBoundingBox {
	const record = requireRecord(value, "bounding box");
	return {
		left: requireNullableNumber(record, "left", "bounding box"),
		top: requireNullableNumber(record, "top", "bounding box"),
		right: requireNullableNumber(record, "right", "bounding box"),
		bottom: requireNullableNumber(record, "bottom", "bounding box"),
	};
}

function wait(delayMs: number, signal?: AbortSignal): Promise<void> {
	if (signal?.aborted) {
		return Promise.reject(signal.reason);
	}
	if (delayMs === 0) {
		return Promise.resolve();
	}
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => {
			signal?.removeEventListener("abort", onAbort);
			resolve();
		}, delayMs);
		const onAbort = () => {
			clearTimeout(timeout);
			reject(signal?.reason);
		};
		signal?.addEventListener("abort", onAbort, { once: true });
	});
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(
	value: unknown,
	label: string,
): Readonly<Record<string, unknown>> {
	if (!isRecord(value)) {
		throw new ExtendParseError(`Expected ${label} to be an object`);
	}
	return value;
}

function parseOptionalRecord(
	value: unknown,
): Readonly<Record<string, unknown>> | undefined {
	if (value === undefined) {
		return undefined;
	}
	return requireRecord(value, "optional record");
}

function parseNullableRecord(
	value: unknown,
	label: string,
): Readonly<Record<string, unknown>> | null {
	if (value === null || value === undefined) {
		return null;
	}
	return requireRecord(value, label);
}

function requireString(
	record: Readonly<Record<string, unknown>>,
	key: string,
	label: string,
): string {
	const value = record[key];
	if (typeof value !== "string") {
		throw new ExtendParseError(`Expected ${label}.${key} to be a string`);
	}
	return value;
}

function getOptionalString(
	record: Readonly<Record<string, unknown>>,
	key: string,
): string | undefined {
	const value = record[key];
	return typeof value === "string" ? value : undefined;
}

function getNullableString(
	record: Readonly<Record<string, unknown>>,
	key: string,
): string | null {
	const value = record[key];
	if (value === null || value === undefined) {
		return null;
	}
	if (typeof value !== "string") {
		throw new ExtendParseError(`Expected ${key} to be a string or null`);
	}
	return value;
}

function requireNumber(
	record: Readonly<Record<string, unknown>>,
	key: string,
	label: string,
): number {
	const value = record[key];
	if (typeof value !== "number") {
		throw new ExtendParseError(`Expected ${label}.${key} to be a number`);
	}
	return value;
}

function requireNullableNumber(
	record: Readonly<Record<string, unknown>>,
	key: string,
	label: string,
): number | null {
	const value = record[key];
	if (value === null) {
		return null;
	}
	// Positive typeof narrows `value` to number (reliable under strict:false).
	if (typeof value === "number") {
		return value;
	}
	throw new ExtendParseError(`Expected ${label}.${key} to be a number or null`);
}

function getOptionalNullableNumber(
	record: Readonly<Record<string, unknown>>,
	key: string,
): number | null | undefined {
	const value = record[key];
	if (value === undefined) {
		return undefined;
	}
	if (value === null) {
		return null;
	}
	// Positive typeof narrows to number (reliable under strict:false).
	if (typeof value === "number") {
		return value;
	}
	throw new ExtendParseError(`Expected ${key} to be a number or null`);
}

function getOptionalBoolean(
	record: Readonly<Record<string, unknown>>,
	key: string,
): boolean | undefined {
	const value = record[key];
	return typeof value === "boolean" ? value : undefined;
}
