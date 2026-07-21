import { type Static, Type } from "@sinclair/typebox";
import type { AgentTool } from "@twin-sparrow/agent";
import {
	createExtendParseClient,
	DEFAULT_EXTEND_API_BASE_URL,
	DEFAULT_EXTEND_API_VERSION,
	type ExtendFetch,
	type ExtendParseChunk,
	type ExtendParseClient,
	type ExtendParseConfig,
	type ExtendParseFile,
	type ExtendParsePageRange,
	type ExtendParseResponseType,
	type ExtendParseRun,
} from "../extend/parse-client.js";
import type { ToolDefinition } from "../extensions/types.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

const extendParseSchema = Type.Object({
	source: Type.String({
		description:
			"Document source. Use an http(s) URL that Extend can download, or an Extend file id such as file_abc123.",
	}),
	sourceType: Type.Optional(
		Type.Union([Type.Literal("url"), Type.Literal("fileId")], {
			description:
				"Force source interpretation. Defaults to fileId for file_* values, otherwise url.",
		}),
	),
	fileName: Type.Optional(
		Type.String({ description: "Optional filename for URL sources." }),
	),
	password: Type.Optional(
		Type.String({
			description: "Optional password for password-protected PDF URL sources.",
		}),
	),
	preset: Type.Optional(
		Type.Union(
			[
				Type.Literal("balanced"),
				Type.Literal("fast"),
				Type.Literal("highAccuracy"),
				Type.Literal("spatial"),
			],
			{
				description: "Parse configuration preset. Defaults to balanced.",
			},
		),
	),
	responseType: Type.Optional(
		Type.Union([Type.Literal("json"), Type.Literal("url")], {
			description:
				"Return parsed output inline as json or as a presigned outputUrl. Defaults to json.",
		}),
	),
	pageRanges: Type.Optional(
		Type.Array(
			Type.Object({
				start: Type.Number({ description: "1-based inclusive start page." }),
				end: Type.Number({ description: "1-based inclusive end page." }),
			}),
			{ description: "Optional 1-based inclusive page ranges to process." },
		),
	),
	includeOcrWords: Type.Optional(
		Type.Boolean({
			description:
				"Include word-level OCR data. Increases response size; prefer responseType=url for large documents.",
		}),
	),
	maxWaitMs: Type.Optional(
		Type.Number({
			description:
				"Maximum polling wait in milliseconds. Defaults to 120000. Set to 0 to create without polling.",
		}),
	),
});

export type ExtendParseToolInput = Static<typeof extendParseSchema>;
export type ExtendParsePreset =
	| "balanced"
	| "fast"
	| "highAccuracy"
	| "spatial";

export interface ExtendParsedChunkSummary {
	readonly type: string;
	readonly content: string;
	readonly pageRange: {
		readonly start: number;
		readonly end: number;
	};
	readonly blockCount: number;
}

export interface ExtendParseToolDetails {
	readonly runId: string;
	readonly status: string;
	readonly outputUrl: string | null;
	readonly chunks: readonly ExtendParsedChunkSummary[];
	readonly metrics: Readonly<Record<string, unknown>> | null;
	readonly usage: Readonly<Record<string, unknown>> | null;
	readonly failureReason: string | null;
	readonly failureMessage: string | null;
}

export interface ExtendParseToolOptions {
	readonly apiKey?: string;
	readonly apiVersion?: string;
	readonly baseUrl?: string;
	readonly workspaceId?: string;
	readonly fetch?: ExtendFetch;
	readonly client?: Pick<ExtendParseClient, "createParseRun" | "createAndPoll">;
	readonly defaultMaxWaitMs?: number;
}

const DEFAULT_MAX_WAIT_MS = 120_000;

export function getExtendParsePresetConfig(
	preset: ExtendParsePreset,
): ExtendParseConfig {
	switch (preset) {
		case "fast":
			return {
				target: "markdown",
				chunkingStrategy: { type: "page" },
				blockOptions: {
					figures: { enabled: false },
					tables: { targetFormat: "markdown" },
					text: {
						signatureDetectionEnabled: false,
						agentic: { enabled: false },
					},
				},
				advancedOptions: { pageRotationEnabled: false },
			};
		case "highAccuracy":
			return {
				target: "markdown",
				chunkingStrategy: { type: "section" },
				blockOptions: {
					figures: { enabled: true, figureImageClippingEnabled: true },
					tables: {
						targetFormat: "html",
						tableHeaderContinuationEnabled: true,
						agentic: { enabled: true },
					},
					text: { signatureDetectionEnabled: true, agentic: { enabled: true } },
				},
				advancedOptions: { pageRotationEnabled: true },
			};
		case "spatial":
			return {
				target: "spatial",
				chunkingStrategy: { type: "page" },
				blockOptions: {
					figures: { enabled: false },
					tables: { agentic: { enabled: true } },
					text: { signatureDetectionEnabled: true, agentic: { enabled: true } },
				},
				advancedOptions: { pageRotationEnabled: true },
			};
		case "balanced":
			return {
				target: "markdown",
				chunkingStrategy: {
					type: "section",
					options: { minCharacters: 500, maxCharacters: 10_000 },
				},
				blockOptions: {
					figures: { enabled: true, figureImageClippingEnabled: false },
					tables: {
						targetFormat: "html",
						tableHeaderContinuationEnabled: true,
					},
					text: {
						signatureDetectionEnabled: false,
						agentic: { enabled: false },
					},
				},
				advancedOptions: { pageRotationEnabled: true },
			};
	}
}

export function createExtendParseToolDefinition(
	options: ExtendParseToolOptions = {},
): ToolDefinition<typeof extendParseSchema, ExtendParseToolDetails> {
	return {
		name: "extend_parse",
		label: "extend parse",
		description: `Parse documents with Extend's async Parse Runs API. Use this when the user wants robust PDF/document parsing, section-aware markdown chunks, spatial layout extraction, OCR correction, or table/figure-aware document ingestion. Input must be an http(s) URL that Extend can download or an existing Extend file id. Do not pass local filesystem paths.`,
		promptSnippet: "Parse documents through Extend using async parse runs.",
		promptGuidelines: [
			"Use extend_parse for large or layout-sensitive PDFs when URL/file-id input is available.",
			"Use preset=balanced for normal RAG/memory ingestion, fast for throughput, highAccuracy for degraded scans/legal tables, spatial for messy handwritten/skewed layouts.",
			"Use responseType=url when requesting OCR words or parsing very large documents.",
		],
		parameters: extendParseSchema,
		async execute(_toolCallId, params, signal) {
			const client = options.client ?? createClientFromOptions(options);
			const preset = params.preset ?? "balanced";
			const config = applyToolConfigOverrides(
				getExtendParsePresetConfig(preset),
				params,
			);
			const file = resolveFileInput(params);
			const responseType = params.responseType ?? "json";
			const maxWaitMs =
				params.maxWaitMs ?? options.defaultMaxWaitMs ?? DEFAULT_MAX_WAIT_MS;

			const run =
				maxWaitMs === 0
					? await client.createParseRun({ file, config, responseType, signal })
					: await client.createAndPoll(
							{ file, config, responseType, signal },
							{ maxWaitMs, signal },
						);

			return {
				content: [{ type: "text", text: formatRunForModel(run, responseType) }],
				details: summarizeRun(run),
			};
		},
	};
}

export function createExtendParseTool(
	options: ExtendParseToolOptions = {},
): AgentTool<typeof extendParseSchema, ExtendParseToolDetails> {
	return wrapToolDefinition(createExtendParseToolDefinition(options));
}

function createClientFromOptions(
	options: ExtendParseToolOptions,
): ExtendParseClient {
	const apiKey = options.apiKey ?? process.env.EXTEND_API_KEY;
	if (!apiKey) {
		throw new Error("EXTEND_API_KEY is required to use extend_parse");
	}
	return createExtendParseClient({
		apiKey,
		apiVersion:
			options.apiVersion ??
			process.env.EXTEND_API_VERSION ??
			DEFAULT_EXTEND_API_VERSION,
		baseUrl:
			options.baseUrl ??
			process.env.EXTEND_API_BASE_URL ??
			DEFAULT_EXTEND_API_BASE_URL,
		workspaceId: options.workspaceId ?? process.env.EXTEND_WORKSPACE_ID,
		fetch: options.fetch,
	});
}

function resolveFileInput(params: ExtendParseToolInput): ExtendParseFile {
	const source = params.source.trim();
	if (!source) {
		throw new Error("source is required");
	}

	const sourceType =
		params.sourceType ?? (source.startsWith("file_") ? "fileId" : "url");
	if (sourceType === "fileId") {
		if (!source.startsWith("file_")) {
			throw new Error("Extend file ids must start with file_");
		}
		return { id: source };
	}

	const url = new URL(source);
	if (url.protocol !== "https:" && url.protocol !== "http:") {
		throw new Error(
			"extend_parse only accepts http(s) URLs or Extend file ids",
		);
	}

	return {
		url: url.toString(),
		name: params.fileName,
		settings: params.password ? { password: params.password } : undefined,
	};
}

function applyToolConfigOverrides(
	config: ExtendParseConfig,
	params: ExtendParseToolInput,
): ExtendParseConfig {
	const advancedOptions = {
		...config.advancedOptions,
		pageRanges: normalizePageRanges(params.pageRanges),
		returnOcr: params.includeOcrWords
			? { ...config.advancedOptions?.returnOcr, words: true }
			: config.advancedOptions?.returnOcr,
	};

	return {
		...config,
		advancedOptions: removeUndefinedValues(advancedOptions),
	};
}

function normalizePageRanges(
	pageRanges: readonly ExtendParsePageRange[] | undefined,
): readonly ExtendParsePageRange[] | undefined {
	if (!pageRanges || pageRanges.length === 0) {
		return undefined;
	}
	return pageRanges.map((range) => {
		if (
			!Number.isInteger(range.start) ||
			!Number.isInteger(range.end) ||
			range.start < 1 ||
			range.end < range.start
		) {
			throw new Error(
				"pageRanges must use 1-based inclusive integer ranges with end >= start",
			);
		}
		return { start: range.start, end: range.end };
	});
}

function removeUndefinedValues<T extends Readonly<Record<string, unknown>>>(
	value: T,
): T {
	return Object.fromEntries(
		Object.entries(value).filter((entry) => entry[1] !== undefined),
	) as T;
}

function summarizeRun(run: ExtendParseRun): ExtendParseToolDetails {
	return {
		runId: run.id,
		status: run.status,
		outputUrl: run.outputUrl,
		chunks: run.output?.chunks.map(summarizeChunk) ?? [],
		metrics: run.metrics,
		usage: run.usage,
		failureReason: run.failureReason,
		failureMessage: run.failureMessage,
	};
}

function summarizeChunk(chunk: ExtendParseChunk): ExtendParsedChunkSummary {
	return {
		type: chunk.type,
		content: chunk.content,
		pageRange: chunk.metadata.pageRange,
		blockCount: chunk.blocks.length,
	};
}

function formatRunForModel(
	run: ExtendParseRun,
	responseType: ExtendParseResponseType,
): string {
	if (run.status !== "PROCESSED") {
		return `Extend parse run ${run.id} is ${run.status}.`;
	}
	if (run.outputUrl && responseType === "url") {
		return `Extend parse run ${run.id} processed successfully. Download parsed JSON from outputUrl: ${run.outputUrl}`;
	}
	const chunks = run.output?.chunks ?? [];
	if (chunks.length === 0) {
		return `Extend parse run ${run.id} processed successfully but returned no inline chunks.`;
	}
	return chunks
		.map((chunk, index) => {
			const pageRange = chunk.metadata.pageRange;
			return `<extend_chunk index="${index}" type="${chunk.type}" pages="${pageRange.start}-${pageRange.end}">\n${chunk.content}\n</extend_chunk>`;
		})
		.join("\n\n");
}
