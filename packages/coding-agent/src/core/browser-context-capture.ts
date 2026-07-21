import type { ImageContent, TextContent } from "@twin-sparrow/ai";
import type { SidecarContext } from "./sidecar-watcher.js";
import {
	type BrowserHarnessScreenshotCaptureInput,
	type BrowserHarnessScreenshotCaptureOutput,
	type BrowserHarnessSourceTextCaptureInput,
	type BrowserHarnessSourceTextCaptureOutput,
	captureBrowserHarnessScreenshot,
	captureBrowserHarnessSourceText,
} from "./tools/browser-harness-run.js";

export type BrowserHarnessScreenshotCapture = (
	input: BrowserHarnessScreenshotCaptureInput,
) => Promise<BrowserHarnessScreenshotCaptureOutput>;

export type BrowserHarnessSourceTextCapture = (
	input: BrowserHarnessSourceTextCaptureInput,
) => Promise<BrowserHarnessSourceTextCaptureOutput>;

export interface BrowserWebContentFetchInput {
	readonly url: string;
	readonly maxCharacters?: number;
	readonly timeoutMs?: number;
	readonly signal?: AbortSignal;
}

export interface BrowserWebContentFetchOutput {
	readonly ok: boolean;
	readonly text: string;
	readonly url?: string;
	readonly title?: string;
	readonly charCount?: number;
	readonly truncated?: boolean;
	readonly extractionMethod?: string;
	readonly error?: string;
}

export type BrowserWebContentFetch = (
	input: BrowserWebContentFetchInput,
) => Promise<BrowserWebContentFetchOutput>;

export type BrowserContextCaptureAction =
	| "capture_screenshot"
	| "do_not_capture"
	| "ask_user";

export interface BrowserContextCaptureDecision {
	readonly action: BrowserContextCaptureAction;
	readonly reason: string;
	readonly marker?: string;
	readonly host?: string;
}

export interface BrowserContextCapturePolicy {
	readonly screenshotOnCuriosityMarker: boolean;
	readonly allowedDomains: readonly string[];
	readonly blockedDomains: readonly string[];
}

export type BrowserSourceEvidenceStatus =
	| "available"
	| "missing"
	| "failed"
	| "blocked";
export type BrowserSourceEvidenceKind =
	| "article_body"
	| "transcript"
	| "visible_dom_text";

export interface BrowserSourceEvidence {
	readonly status: BrowserSourceEvidenceStatus;
	readonly kind: BrowserSourceEvidenceKind;
	readonly text?: string;
	readonly error?: string;
	readonly charCount?: number;
	readonly truncated?: boolean;
	readonly extractionMethod?: string;
}

export interface BrowserContextCaptureResult {
	readonly message: {
		readonly role: "custom";
		readonly customType: "sidecar-auto-capture";
		readonly content: (TextContent | ImageContent)[];
		readonly display: false;
		readonly timestamp: number;
	};
	readonly decision: BrowserContextCaptureDecision;
	readonly artifactPath?: string;
	readonly source?: BrowserSourceEvidence;
	readonly error?: string;
}

const DEFAULT_CAPTURE_POLICY: BrowserContextCapturePolicy = {
	screenshotOnCuriosityMarker: true,
	allowedDomains: [
		"linkedin.com",
		"x.com",
		"twitter.com",
		"youtube.com",
		"news.ycombinator.com",
		"github.com",
		"substack.com",
		"medium.com",
		"nav.al",
	],
	blockedDomains: [
		"mail.google.com",
		"docs.google.com",
		"drive.google.com",
		"notion.so",
		"slack.com",
		"linear.app",
		"stripe.com",
	],
};

const CURIOSITY_MARKERS: readonly RegExp[] = [
	/\bwhat\s+is\s+this\b/i,
	/\bwhat\s+does\s+(?:he|she|they|it|this|that)\s+mean\b/i,
	/\bwhat\s+does\s+this\s+mean\b/i,
	/\bwhat\s+am\s+i\s+looking\s+at\b/i,
	/\bwhy\s+is\s+this\s+important\b/i,
	/\bwhat'?s\s+going\s+on\s+here\b/i,
	/\bexplain\s+this\b/i,
	/\bcontextualize\s+this\b/i,
	/\bthoughts\s+on\s+this\??\b/i,
	/\bwhat\s+do\s+you\s+think\s+(?:of|about)\s+this\??\b/i,
	/\btake\s+a\s+look\s+at\s+this\b/i,
	/\binteresting,?\s+right\??\b/i,
];

const MAX_SOURCE_PROMPT_CHARS = 16_000;
const EXA_CONTENTS_ENDPOINT = "https://api.exa.ai/contents";
const EXA_API_KEY_ENV_KEYS = [
	"TWIN_SPARROW_EXA_API_KEY",
	"EXA_API_KEY",
] as const;

function parseHost(url: string): string | undefined {
	try {
		return new URL(url).hostname.toLowerCase();
	} catch {
		return undefined;
	}
}

function domainMatches(host: string, domain: string): boolean {
	const normalizedDomain = domain.toLowerCase();
	return host === normalizedDomain || host.endsWith(`.${normalizedDomain}`);
}

function firstCuriosityMarker(text: string): string | undefined {
	for (const marker of CURIOSITY_MARKERS) {
		const match = marker.exec(text);
		if (match?.[0]) return match[0];
	}
	return undefined;
}

function sourceTextForPrompt(
	source: BrowserSourceEvidence,
): string | undefined {
	if (source.status !== "available" || !source.text) return undefined;
	return source.text.length > MAX_SOURCE_PROMPT_CHARS
		? `${source.text.slice(0, MAX_SOURCE_PROMPT_CHARS)}\n[Source text truncated to ${MAX_SOURCE_PROMPT_CHARS} chars]`
		: source.text;
}

function isHttpUrl(url: string): boolean {
	try {
		const parsed = new URL(url);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

function resolveExaApiKey(): string | undefined {
	for (const key of EXA_API_KEY_ENV_KEYS) {
		const value = process.env[key]?.trim();
		if (value) return value;
	}
	return undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
	return value && typeof value === "object"
		? (value as Record<string, unknown>)
		: undefined;
}

function firstExaResult(value: unknown): Record<string, unknown> | undefined {
	const root = asRecord(value);
	const results = root?.results;
	if (!Array.isArray(results)) return undefined;
	return asRecord(results[0]);
}

export async function fetchExaUrlContent(
	input: BrowserWebContentFetchInput,
): Promise<BrowserWebContentFetchOutput> {
	const url = input.url.trim();
	if (!isHttpUrl(url)) {
		return {
			ok: false,
			text: "",
			error: "URL fetch fallback requires an http(s) URL.",
		};
	}

	const apiKey = resolveExaApiKey();
	if (!apiKey) {
		return {
			ok: false,
			text: "",
			error:
				"Exa URL fetch fallback is unavailable because EXA_API_KEY or TWIN_SPARROW_EXA_API_KEY is not set.",
		};
	}

	const controller = new AbortController();
	const timeoutMs = input.timeoutMs ?? 10_000;
	const timeout = setTimeout(() => controller.abort(), timeoutMs);
	const onAbort = () => controller.abort(input.signal?.reason);
	try {
		if (input.signal?.aborted) {
			onAbort();
		}
		input.signal?.addEventListener("abort", onAbort, { once: true });
		const response = await fetch(EXA_CONTENTS_ENDPOINT, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"x-api-key": apiKey,
			},
			body: JSON.stringify({
				urls: [url],
				text: { maxCharacters: input.maxCharacters ?? MAX_SOURCE_PROMPT_CHARS },
				maxAgeHours: 0,
			}),
			signal: controller.signal,
		});
		if (!response.ok) {
			return {
				ok: false,
				text: "",
				error: `Exa URL fetch fallback failed with HTTP ${response.status}.`,
			};
		}
		const payload: unknown = await response.json();
		const result = firstExaResult(payload);
		const text = typeof result?.text === "string" ? result.text.trim() : "";
		if (!text) {
			return {
				ok: false,
				text: "",
				error: "Exa URL fetch fallback returned no text.",
			};
		}
		const returnedUrl = typeof result?.url === "string" ? result.url : url;
		const title = typeof result?.title === "string" ? result.title : undefined;
		return {
			ok: true,
			text,
			url: returnedUrl,
			title,
			charCount: text.length,
			truncated:
				text.length >= (input.maxCharacters ?? MAX_SOURCE_PROMPT_CHARS),
			extractionMethod: "exa_contents_url_fetch",
		};
	} catch (error) {
		return {
			ok: false,
			text: "",
			error: `Exa URL fetch fallback failed: ${error instanceof Error ? error.message : String(error)}`,
		};
	} finally {
		clearTimeout(timeout);
		input.signal?.removeEventListener("abort", onAbort);
	}
}

function isSourceAvailable(source: BrowserSourceEvidence | undefined): boolean {
	return source?.status === "available" && Boolean(source.text?.trim());
}

function isGroundingComplete(input: {
	readonly decision: BrowserContextCaptureDecision;
	readonly screenshotError?: string;
	readonly source?: BrowserSourceEvidence;
}): boolean {
	return (
		input.decision.action === "capture_screenshot" &&
		!input.screenshotError &&
		isSourceAvailable(input.source)
	);
}

export function evaluateBrowserContextCapture(input: {
	readonly userText: string;
	readonly sidecarContext: SidecarContext | null;
	readonly existingImageCount?: number;
	readonly policy?: BrowserContextCapturePolicy;
}): BrowserContextCaptureDecision {
	const policy = input.policy ?? DEFAULT_CAPTURE_POLICY;
	if (!policy.screenshotOnCuriosityMarker) {
		return {
			action: "do_not_capture",
			reason: "screenshot_on_curiosity_marker_disabled",
		};
	}
	const context = input.sidecarContext;
	if (!context) {
		return { action: "do_not_capture", reason: "no_sidecar_context" };
	}
	const marker = firstCuriosityMarker(input.userText);
	if (!marker) {
		return { action: "do_not_capture", reason: "no_curiosity_marker" };
	}
	const host = parseHost(context.url);
	if (!host) {
		return {
			action: "do_not_capture",
			reason: "sidecar_url_unparseable",
			marker,
		};
	}
	if (policy.blockedDomains.some((domain) => domainMatches(host, domain))) {
		return {
			action: "ask_user",
			reason: "curiosity_marker_on_sensitive_surface",
			marker,
			host,
		};
	}
	if (!policy.allowedDomains.some((domain) => domainMatches(host, domain))) {
		return {
			action: "ask_user",
			reason: "curiosity_marker_on_unlisted_surface",
			marker,
			host,
		};
	}
	return {
		action: "capture_screenshot",
		reason: "curiosity_marker_on_allowed_browser_surface",
		marker,
		host,
	};
}

function formatSourceStatus(
	source: BrowserSourceEvidence | undefined,
): readonly string[] {
	if (!source) {
		return ["Source status: not read — browser source extraction did not run."];
	}
	if (source.status === "blocked") {
		return [
			`Source status: blocked — ${source.error ?? "permission required before reading this browser surface"}`,
		];
	}
	if (source.status === "missing") {
		return [
			`Source status: missing — ${source.error ?? "article body or transcript unavailable"}`,
		];
	}
	if (source.status === "failed") {
		return [
			`Source status: failed — ${source.error ?? "article body or transcript extraction failed"}`,
		];
	}

	const isUrlFetch = source.extractionMethod === "exa_contents_url_fetch";
	const lines = [
		`Source status: ${source.kind} extracted${source.extractionMethod ? ` via ${source.extractionMethod}` : ""}.`,
		...(isUrlFetch
			? [
					"Source provenance: public URL fetch fallback from the sidecar URL; this is not browser DOM or viewport verification.",
				]
			: []),
		...(typeof source.charCount === "number"
			? [
					`Source characters: ${source.charCount}${source.truncated ? " before truncation" : ""}`,
				]
			: []),
	];
	const text = sourceTextForPrompt(source);
	if (text) {
		lines.push("Source text:", text);
	}
	return lines;
}

function formatAutoCapturePromptText(input: {
	readonly decision: BrowserContextCaptureDecision;
	readonly context: SidecarContext;
	readonly artifactPath?: string;
	readonly screenshotError?: string;
	readonly source?: BrowserSourceEvidence;
	readonly autoCaptureDisabled?: boolean;
}): string {
	const lines = [
		"━━━ SIDECAR SOURCE-GROUNDING CONTEXT ━━━",
		"A standing browser-source hard stop matched the user's message, so the runtime must ground the answer in the visible browser viewport/window plus the article body, podcast transcript, video transcript, or visible DOM source text before any substantive answer.",
		`Decision: ${input.decision.action}`,
		`Reason: ${input.decision.reason}`,
		...(input.decision.marker ? [`Marker: ${input.decision.marker}`] : []),
		`Type: ${input.context.type}`,
		`Title: ${input.context.title || "(untitled)"}`,
		`URL: ${input.context.url}`,
	];
	if (input.artifactPath) {
		lines.push(`Screenshot artifact: ${input.artifactPath}`);
	}
	if (input.decision.action === "ask_user") {
		lines.push(
			"Screenshot status: not captured — ask Chief for permission before capturing this browser viewport/window.",
			"Instruction: ask one concise permission question before using browser screenshot or source extraction for this page.",
		);
	} else if (input.autoCaptureDisabled) {
		lines.push(
			"Screenshot status: not captured — browser harness auto-capture is disabled or unavailable.",
		);
	} else if (input.screenshotError) {
		lines.push(`Screenshot status: failed — ${input.screenshotError}`);
	} else {
		lines.push("Screenshot status: attached as visible-page evidence.");
	}
	lines.push(...formatSourceStatus(input.source));

	if (
		!isGroundingComplete({
			decision: input.decision,
			screenshotError: input.screenshotError,
			source: input.source,
		})
	) {
		lines.push(
			"HARD STOP: Browser source grounding is incomplete. Do not answer substantively from title, URL, screenshot-only evidence, or metadata alone.",
			"Required first: capture the visible browser viewport/window and read the source article/body/transcript/visible DOM text.",
			"If either requirement is missing, say exactly what is missing and ask Chief whether to fix capture/read access or proceed with a clearly labeled conceptual answer.",
		);
	} else {
		lines.push(
			"Grounding status: complete — answer may use the attached viewport evidence and extracted source text.",
		);
	}

	lines.push(
		"Limitations: screenshot evidence covers only the visible browser viewport/window at capture time; collapsed text, offscreen content, private DOM state, hidden comments, and covered content may be missing.",
		"Source text may come from browser extraction or an explicitly labeled public URL fetch fallback. Do not imply that URL-fetched content verifies private, dynamic, or user-visible browser state.",
		"━━━ END SIDECAR SOURCE-GROUNDING CONTEXT ━━━",
	);
	return lines.join("\n");
}

async function readBrowserSourceEvidence(input: {
	readonly context: SidecarContext;
	readonly cwd: string;
	readonly signal?: AbortSignal;
	readonly captureSourceText?: BrowserHarnessSourceTextCapture;
	readonly fetchUrlContent?: BrowserWebContentFetch;
}): Promise<BrowserSourceEvidence> {
	if (input.context.type === "youtube") {
		if (input.context.transcript?.trim()) {
			return {
				status: "available",
				kind: "transcript",
				text: input.context.transcript,
				charCount: input.context.transcript.length,
				extractionMethod: "sidecar_transcript",
			};
		}
		return {
			status: input.context.error ? "failed" : "missing",
			kind: "transcript",
			error:
				input.context.error ?? "YouTube transcript is loading or unavailable.",
		};
	}

	const captureSourceText =
		input.captureSourceText ?? captureBrowserHarnessSourceText;
	const source = await captureSourceText({
		cwd: input.cwd,
		signal: input.signal,
		timeoutMs: 10_000,
		expectedUrl: input.context.url,
	});
	if (source.ok && source.text.trim()) {
		return {
			status: "available",
			kind: source.kind,
			text: source.text,
			charCount: source.charCount,
			truncated: source.truncated,
			extractionMethod: source.extractionMethod,
		};
	}

	const sourceError =
		source.error ??
		"No article body, transcript, or visible DOM text was extracted from the active browser page.";
	if (input.context.type === "article" && isHttpUrl(input.context.url)) {
		const fetchUrlContent = input.fetchUrlContent ?? fetchExaUrlContent;
		const fetched = await fetchUrlContent({
			url: input.context.url,
			maxCharacters: MAX_SOURCE_PROMPT_CHARS,
			timeoutMs: 10_000,
			signal: input.signal,
		});
		if (fetched.ok && fetched.text.trim()) {
			return {
				status: "available",
				kind: "article_body",
				text: fetched.text,
				charCount: fetched.charCount ?? fetched.text.length,
				truncated: fetched.truncated,
				extractionMethod: fetched.extractionMethod ?? "url_fetch",
			};
		}
		return {
			status: source.ok ? "missing" : "failed",
			kind: source.kind ?? "visible_dom_text",
			error: `${sourceError} URL fetch fallback also failed: ${fetched.error ?? "no source text returned"}`,
		};
	}

	return {
		status: source.ok ? "missing" : "failed",
		kind: source.kind ?? "visible_dom_text",
		error: sourceError,
	};
}

export async function maybeBuildBrowserAutoCaptureMessage(input: {
	readonly userText: string;
	readonly sidecarContext: SidecarContext | null;
	readonly existingImageCount?: number;
	readonly cwd: string;
	readonly signal?: AbortSignal;
	readonly policy?: BrowserContextCapturePolicy;
	readonly autoCaptureEnabled?: boolean;
	readonly captureScreenshot?: BrowserHarnessScreenshotCapture;
	readonly captureSourceText?: BrowserHarnessSourceTextCapture;
	readonly fetchUrlContent?: BrowserWebContentFetch;
}): Promise<BrowserContextCaptureResult | undefined> {
	const decision = evaluateBrowserContextCapture(input);
	const context = input.sidecarContext;
	if (!context || decision.action === "do_not_capture") {
		return undefined;
	}

	if (decision.action === "ask_user") {
		const source: BrowserSourceEvidence = {
			status: "blocked",
			kind: context.type === "youtube" ? "transcript" : "visible_dom_text",
			error: "permission required before reading this browser surface",
		};
		const text: TextContent = {
			type: "text",
			text: formatAutoCapturePromptText({ decision, context, source }),
		};
		return {
			message: {
				role: "custom",
				customType: "sidecar-auto-capture",
				content: [text],
				display: false,
				timestamp: Date.now(),
			},
			decision,
			source,
		};
	}

	if (input.autoCaptureEnabled === false) {
		const source: BrowserSourceEvidence = {
			status: "failed",
			kind: context.type === "youtube" ? "transcript" : "visible_dom_text",
			error: "browser harness auto-capture is disabled or unavailable",
		};
		const text: TextContent = {
			type: "text",
			text: formatAutoCapturePromptText({
				decision,
				context,
				source,
				autoCaptureDisabled: true,
			}),
		};
		return {
			message: {
				role: "custom",
				customType: "sidecar-auto-capture",
				content: [text],
				display: false,
				timestamp: Date.now(),
			},
			decision,
			source,
			error: source.error,
		};
	}

	const captureScreenshot =
		input.captureScreenshot ?? captureBrowserHarnessScreenshot;
	const capture = await captureScreenshot({
		cwd: input.cwd,
		signal: input.signal,
		timeoutMs: 10_000,
		expectedUrl: context.url,
	});
	const source = await readBrowserSourceEvidence({
		context,
		cwd: input.cwd,
		signal: input.signal,
		captureSourceText: input.captureSourceText,
		fetchUrlContent: input.fetchUrlContent,
	});
	const text: TextContent = {
		type: "text",
		text: formatAutoCapturePromptText({
			decision,
			context,
			artifactPath: capture.artifactPath,
			screenshotError: capture.ok ? undefined : capture.error,
			source,
		}),
	};
	const content: (TextContent | ImageContent)[] = capture.image
		? [text, capture.image]
		: [text];
	return {
		message: {
			role: "custom",
			customType: "sidecar-auto-capture",
			content,
			display: false,
			timestamp: Date.now(),
		},
		decision,
		artifactPath: capture.artifactPath,
		source,
		error: capture.ok ? source.error : capture.error,
	};
}
