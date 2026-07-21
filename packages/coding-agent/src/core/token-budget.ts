import {
	encodingForModel,
	getEncoding,
	getEncodingNameForModel,
	type TiktokenEncoding,
	type TiktokenModel,
} from "js-tiktoken";

const APPROX_CHARS_PER_TOKEN = 4;
const DEFAULT_EXACT_ENCODING: TiktokenEncoding = "o200k_base";

type TokenizerResolution =
	| { kind: "exact"; tokenize: (text: string) => number; descriptor: string }
	| { kind: "approximate"; descriptor: string };

export interface TokenCountOptions {
	modelId?: string;
	encoding?: TiktokenEncoding;
	defaultEncoding?: TiktokenEncoding;
}

export interface TokenCountResult {
	tokens: number;
	exact: boolean;
	method: string;
}

const tokenizerCache = new Map<string, ReturnType<typeof getEncoding>>();

function getCachedEncoding(encoding: TiktokenEncoding) {
	const cached = tokenizerCache.get(encoding);
	if (cached) {
		return cached;
	}

	const tokenizer = getEncoding(encoding);
	tokenizerCache.set(encoding, tokenizer);
	return tokenizer;
}

function getCachedModelTokenizer(model: TiktokenModel) {
	const encoding = getEncodingNameForModel(model);
	const cached = tokenizerCache.get(encoding);
	if (cached) {
		return cached;
	}

	const tokenizer = encodingForModel(model);
	tokenizerCache.set(encoding, tokenizer);
	return tokenizer;
}

function normalizeModelId(modelId: string | undefined): string | undefined {
	if (!modelId) {
		return undefined;
	}

	const trimmed = modelId.trim();
	if (!trimmed) {
		return undefined;
	}

	const slashIndex = trimmed.indexOf("/");
	return slashIndex >= 0 ? trimmed.slice(slashIndex + 1) : trimmed;
}

function resolveTokenizer(
	options: TokenCountOptions = {},
): TokenizerResolution {
	if (options.encoding) {
		const tokenizer = getCachedEncoding(options.encoding);
		return {
			kind: "exact",
			tokenize: (text) => tokenizer.encode(text).length,
			descriptor: `encoding:${options.encoding}`,
		};
	}

	const normalizedModelId = normalizeModelId(options.modelId);
	if (normalizedModelId) {
		try {
			const model = normalizedModelId as TiktokenModel;
			const tokenizer = getCachedModelTokenizer(model);
			const encoding = getEncodingNameForModel(model);
			return {
				kind: "exact",
				tokenize: (text) => tokenizer.encode(text).length,
				descriptor: `model:${normalizedModelId}:${encoding}`,
			};
		} catch {
			// Fall through to approximate handling.
		}
	}

	if (options.defaultEncoding) {
		const tokenizer = getCachedEncoding(options.defaultEncoding);
		return {
			kind: "exact",
			tokenize: (text) => tokenizer.encode(text).length,
			descriptor: `default-encoding:${options.defaultEncoding}`,
		};
	}

	return { kind: "approximate", descriptor: "approximate:chars/4" };
}

export function countTextTokens(
	text: string,
	options: TokenCountOptions = {},
): TokenCountResult {
	const resolved = resolveTokenizer(options);
	if (resolved.kind === "exact") {
		return {
			tokens: resolved.tokenize(text),
			exact: true,
			method: resolved.descriptor,
		};
	}

	return {
		tokens: Math.ceil(text.length / APPROX_CHARS_PER_TOKEN),
		exact: false,
		method: resolved.descriptor,
	};
}

export interface EnforceTokenBudgetOptions extends TokenCountOptions {
	truncationNotice?: string;
}

export function enforceTokenBudget(
	text: string,
	maxTokens: number,
	options: EnforceTokenBudgetOptions = {},
): string {
	if (maxTokens <= 0) {
		return text;
	}

	const initialCount = countTextTokens(text, options);
	if (initialCount.tokens <= maxTokens) {
		return text;
	}

	const notice =
		options.truncationNotice ??
		buildTruncationNotice(maxTokens, initialCount.exact);
	if (countTextTokens(notice, options).tokens > maxTokens) {
		return "";
	}

	let low = 0;
	let high = text.length;
	let best = notice;

	while (low <= high) {
		const mid = Math.floor((low + high) / 2);
		const candidate = `${text.slice(0, mid).trimEnd()}${notice}`;
		const tokenCount = countTextTokens(candidate, options).tokens;
		if (tokenCount <= maxTokens) {
			best = candidate;
			low = mid + 1;
		} else {
			high = mid - 1;
		}
	}

	return best;
}

export function buildTruncationNotice(
	maxTokens: number,
	exact: boolean,
): string {
	return exact
		? `\n\n[Truncated to stay within ${maxTokens} tokens.]`
		: `\n\n[Truncated to stay within about ${maxTokens} tokens.]`;
}

export function defaultExactEncoding(): TiktokenEncoding {
	return DEFAULT_EXACT_ENCODING;
}
