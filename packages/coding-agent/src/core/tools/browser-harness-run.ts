import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type Static, Type } from "@sinclair/typebox";
import type { AgentTool } from "@twin-sparrow/agent";
import type { ImageContent, TextContent } from "@twin-sparrow/ai";
import { Text } from "@twin-sparrow/tui";
import { waitForChildProcess } from "../../utils/child-process.js";
import { resizeImage } from "../../utils/image-resize.js";
import { detectSupportedImageMimeTypeFromFile } from "../../utils/mime.js";
import {
	getShellEnv,
	killProcessTree,
	sanitizeBinaryOutput,
} from "../../utils/shell.js";
import type {
	ToolDefinition,
	ToolRenderResultOptions,
} from "../extensions/types.js";
import { shortenPath } from "./render-utils.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

const browserHarnessRunSchema = Type.Object({
	code: Type.String({
		description: "Python snippet to execute via browser-harness stdin.",
	}),
	sessionName: Type.Optional(
		Type.String({ description: "Optional BU_NAME session identifier." }),
	),
	timeoutMs: Type.Optional(
		Type.Number({ description: "Execution timeout in milliseconds." }),
	),
});

export type BrowserHarnessRunToolInput = Static<typeof browserHarnessRunSchema>;
export type BrowserHarnessInvocationKind =
	| "page_info"
	| "list_tabs"
	| "close_tab"
	| "screenshot"
	| "source_text"
	| "harness_status"
	| "generic";

export interface BrowserHarnessPageInfo {
	url?: string;
	title?: string;
	w?: number;
	h?: number;
	sx?: number;
	sy?: number;
	pw?: number;
	ph?: number;
	dialog?: Record<string, unknown>;
}

export interface BrowserHarnessTabInfo {
	targetId?: string;
	title?: string;
	url?: string;
}

export interface BrowserHarnessCloseTabInfo {
	ok?: boolean;
	action?: "close_tab";
	index?: number;
	title?: string;
	url?: string;
	requiresConfirmation?: boolean;
	reason?: string;
	message?: string;
	remainingTabs?: number;
}

export interface BrowserHarnessSourceTextInfo {
	url?: string;
	title?: string;
	kind?: "article_body" | "visible_dom_text";
	text?: string;
	charCount?: number;
	truncated?: boolean;
	extractionMethod?: string;
}

export interface BrowserHarnessStatusInfo {
	backend?: string;
	browserApp?: string;
	loadDelayMs?: number;
	pageInfo?: BrowserHarnessPageInfo;
	pageInfoError?: string;
}

export interface BrowserHarnessTargetVerification {
	expectedUrl: string;
	actualUrl?: string;
	ok: boolean;
	reason?: "actual_url_missing" | "host_mismatch";
}

export interface BrowserHarnessRunOutput {
	ok: boolean;
	stdout: string;
	stderr: string;
	exitCode: number | null;
	sessionName: string;
	timedOut?: boolean;
	detectedArtifactPaths?: string[];
}

export interface BrowserHarnessToolDetails extends BrowserHarnessRunOutput {
	invocationKind: BrowserHarnessInvocationKind;
	resolvedCommand?: string;
	targetVerification?: BrowserHarnessTargetVerification;
	parsedPageInfo?: BrowserHarnessPageInfo;
	parsedTabs?: BrowserHarnessTabInfo[];
	parsedCloseTab?: BrowserHarnessCloseTabInfo;
	parsedSourceText?: BrowserHarnessSourceTextInfo;
	parsedHarnessStatus?: BrowserHarnessStatusInfo;
}

export interface BrowserHarnessOperations {
	run: (input: {
		code: string;
		sessionName: string;
		timeoutMs?: number;
		signal?: AbortSignal;
		command: string;
	}) => Promise<BrowserHarnessRunOutput>;
}

export interface BrowserHarnessToolOptions {
	command?: string;
	operations?: BrowserHarnessOperations;
}

export interface BrowserHarnessScreenshotCaptureInput {
	cwd: string;
	sessionName?: string;
	timeoutMs?: number;
	signal?: AbortSignal;
	command?: string;
	expectedUrl?: string;
	operations?: BrowserHarnessOperations;
}

export interface BrowserHarnessScreenshotCaptureOutput {
	ok: boolean;
	artifactPath?: string;
	image?: ImageContent;
	error?: string;
	details: BrowserHarnessToolDetails;
}

export interface BrowserHarnessSourceTextCaptureInput {
	cwd: string;
	sessionName?: string;
	timeoutMs?: number;
	signal?: AbortSignal;
	command?: string;
	expectedUrl?: string;
	operations?: BrowserHarnessOperations;
}

export interface BrowserHarnessSourceTextCaptureOutput {
	ok: boolean;
	kind: "article_body" | "visible_dom_text";
	text: string;
	url?: string;
	title?: string;
	charCount?: number;
	truncated?: boolean;
	extractionMethod?: string;
	error?: string;
	details: BrowserHarnessToolDetails;
}

const DEFAULT_SESSION_NAME = "default";
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_BROWSER_HARNESS_COMMAND = "browser-harness";
const DEFAULT_BROWSER_HARNESS_BROWSER_APP = "Safari";
const BROWSER_HARNESS_BROWSER_ENV_KEYS = [
	"TWIN_SPARROW_BROWSER_HARNESS_BROWSER",
	"BROWSER_HARNESS_BROWSER",
] as const;
const ARTIFACT_PATH_RE =
	/(?:^|\s)(~?\/[^\s]+\.(?:png|jpe?g|gif|webp))(?:\s|$)/gim;

function detectInvocationKind(code: string): {
	kind: BrowserHarnessInvocationKind;
	executionCode: string;
} {
	const trimmed = code.trim();
	if (/^print\(page_info\(\)\)\s*$/s.test(trimmed)) {
		return {
			kind: "page_info",
			executionCode: "import json\nprint(json.dumps(page_info()))",
		};
	}
	if (/^print\(list_tabs\(\)\)\s*$/s.test(trimmed)) {
		return {
			kind: "list_tabs",
			executionCode: "import json\nprint(json.dumps(list_tabs()))",
		};
	}
	if (/^(?:print\()?close_tab\((.*?)\)\)?\s*$/s.test(trimmed)) {
		return { kind: "close_tab", executionCode: trimmed };
	}
	if (/^print\(source_text\(\)\)\s*$/s.test(trimmed)) {
		return {
			kind: "source_text",
			executionCode: "print(source_text())",
		};
	}
	if (/^print\(harness_status\(\)\)\s*$/s.test(trimmed)) {
		return {
			kind: "harness_status",
			executionCode: "print(harness_status())",
		};
	}
	if (/^print\(screenshot(?:_front_window)?\((.*?)\)\)\s*$/s.test(trimmed)) {
		return { kind: "screenshot", executionCode: trimmed };
	}
	if (
		/^path\s*=\s*screenshot(?:_front_window)?\((.*?)\)\s*\n+print\(path\)\s*$/s.test(
			trimmed,
		)
	) {
		return { kind: "screenshot", executionCode: trimmed };
	}
	return { kind: "generic", executionCode: code };
}

function detectArtifactPaths(text: string): string[] {
	const matches = new Set<string>();
	for (const match of text.matchAll(ARTIFACT_PATH_RE)) {
		const candidate = match[1]?.trim();
		if (candidate) {
			matches.add(candidate);
		}
	}
	return Array.from(matches);
}

function maybeParseJson<T>(text: string): T | undefined {
	const trimmed = text.trim();
	if (!trimmed) return undefined;
	try {
		return JSON.parse(trimmed) as T;
	} catch {
		return undefined;
	}
}

function parseHost(url: string | undefined): string | undefined {
	if (!url) return undefined;
	try {
		return new URL(url).hostname.toLowerCase();
	} catch {
		return undefined;
	}
}

function verifyExpectedUrl(input: {
	expectedUrl?: string;
	actualUrl?: string;
}): BrowserHarnessTargetVerification | undefined {
	const expectedUrl = input.expectedUrl?.trim();
	if (!expectedUrl) return undefined;
	const actualUrl = input.actualUrl?.trim();
	if (!actualUrl) {
		return { expectedUrl, actualUrl, ok: false, reason: "actual_url_missing" };
	}
	const expectedHost = parseHost(expectedUrl);
	const actualHost = parseHost(actualUrl);
	if (!expectedHost || !actualHost || expectedHost !== actualHost) {
		return { expectedUrl, actualUrl, ok: false, reason: "host_mismatch" };
	}
	return { expectedUrl, actualUrl, ok: true };
}

function formatTargetVerificationFailure(
	verification: BrowserHarnessTargetVerification,
): string {
	return [
		"browser harness target mismatch",
		`expected URL: ${verification.expectedUrl}`,
		`actual URL: ${verification.actualUrl ?? "(missing)"}`,
		`reason: ${verification.reason ?? "unknown"}`,
	].join("; ");
}

function resolveBrowserHarnessBrowserApp(): { value: string; source: string } {
	for (const key of BROWSER_HARNESS_BROWSER_ENV_KEYS) {
		const value = process.env[key]?.trim();
		if (value) return { value, source: key };
	}
	return { value: DEFAULT_BROWSER_HARNESS_BROWSER_APP, source: "default" };
}

export interface BrowserHarnessConfiguration {
	command: string;
	browserApp: string;
	browserAppSource: string;
}

export function getBrowserHarnessConfiguration(
	cwd: string,
	explicitCommand?: string,
): BrowserHarnessConfiguration {
	const browserApp = resolveBrowserHarnessBrowserApp();
	return {
		command: resolveBrowserHarnessCommand(explicitCommand, cwd),
		browserApp: browserApp.value,
		browserAppSource: browserApp.source,
	};
}

function formatPageInfo(
	pageInfo: BrowserHarnessPageInfo,
	sessionName: string,
): string {
	if (pageInfo.dialog && typeof pageInfo.dialog === "object") {
		const dialog = pageInfo.dialog;
		const type = typeof dialog.type === "string" ? dialog.type : "unknown";
		const message = typeof dialog.message === "string" ? dialog.message : "";
		return [
			"Browser page",
			`- session: ${sessionName}`,
			`- dialog: ${type}`,
			...(message ? [`- message: ${message}`] : []),
		].join("\n");
	}

	const viewport =
		typeof pageInfo.w === "number" && typeof pageInfo.h === "number"
			? `${pageInfo.w}x${pageInfo.h}`
			: "unknown";
	const scroll =
		typeof pageInfo.sx === "number" && typeof pageInfo.sy === "number"
			? `${pageInfo.sx}, ${pageInfo.sy}`
			: "unknown";
	const pageSize =
		typeof pageInfo.pw === "number" && typeof pageInfo.ph === "number"
			? `${pageInfo.pw}x${pageInfo.ph}`
			: "unknown";

	return [
		"Browser page",
		`- session: ${sessionName}`,
		`- title: ${pageInfo.title ?? ""}`,
		`- url: ${pageInfo.url ?? ""}`,
		`- viewport: ${viewport}`,
		`- scroll: ${scroll}`,
		`- page size: ${pageSize}`,
	].join("\n");
}

function formatTabs(
	tabs: BrowserHarnessTabInfo[],
	sessionName: string,
): string {
	const lines = ["Browser tabs", `- session: ${sessionName}`];
	if (tabs.length === 0) {
		lines.push("- none");
		return lines.join("\n");
	}
	for (const [index, tab] of tabs.entries()) {
		const title = tab.title?.trim() || "(untitled)";
		const url = tab.url?.trim() || "";
		lines.push(`${index + 1}. ${title}${url ? ` — ${url}` : ""}`);
	}
	return lines.join("\n");
}

function formatCloseTab(
	closeTab: BrowserHarnessCloseTabInfo,
	sessionName: string,
): string {
	const title = closeTab.title?.trim() || "(untitled)";
	const index = typeof closeTab.index === "number" ? closeTab.index : "unknown";
	if (closeTab.requiresConfirmation) {
		return [
			"Browser tab close blocked",
			`- session: ${sessionName}`,
			`- tab: ${index}. ${title}`,
			...(closeTab.url ? [`- url: ${closeTab.url}`] : []),
			`- reason: ${closeTab.reason ?? "confirmation_required"}`,
			`- message: ${closeTab.message ?? "Call close_tab(..., confirm=True) to close this browser tab."}`,
		].join("\n");
	}
	if (closeTab.ok) {
		return [
			"Browser tab closed",
			`- session: ${sessionName}`,
			`- tab: ${index}. ${title}`,
			...(closeTab.url ? [`- url: ${closeTab.url}`] : []),
			...(typeof closeTab.remainingTabs === "number"
				? [`- remaining tabs: ${closeTab.remainingTabs}`]
				: []),
		].join("\n");
	}
	return [
		"Browser tab close failed",
		`- session: ${sessionName}`,
		`- tab: ${index}. ${title}`,
		...(closeTab.url ? [`- url: ${closeTab.url}`] : []),
		`- reason: ${closeTab.reason ?? "unknown"}`,
		...(closeTab.message ? [`- message: ${closeTab.message}`] : []),
	].join("\n");
}

function formatSourceText(
	sourceText: BrowserHarnessSourceTextInfo,
	sessionName: string,
): string {
	const text = sourceText.text?.trim();
	return [
		"Browser source text",
		`- session: ${sessionName}`,
		`- title: ${sourceText.title ?? ""}`,
		`- url: ${sourceText.url ?? ""}`,
		`- kind: ${sourceText.kind ?? "visible_dom_text"}`,
		...(sourceText.extractionMethod
			? [`- extraction: ${sourceText.extractionMethod}`]
			: []),
		...(typeof sourceText.charCount === "number"
			? [
					`- characters: ${sourceText.charCount}${sourceText.truncated ? " before truncation" : ""}`,
				]
			: []),
		...(text ? ["", text] : ["", "No source text extracted."]),
	].join("\n");
}

function formatHarnessStatus(
	status: BrowserHarnessStatusInfo,
	details: BrowserHarnessToolDetails,
): string {
	return [
		"Browser harness status",
		`- session: ${details.sessionName}`,
		...(details.resolvedCommand
			? [`- command: ${details.resolvedCommand}`]
			: []),
		`- backend: ${status.backend ?? "unknown"}`,
		`- browser app: ${status.browserApp ?? "unknown"}`,
		...(typeof status.loadDelayMs === "number"
			? [`- load delay: ${status.loadDelayMs}ms`]
			: []),
		...(status.pageInfo
			? [
					`- title: ${status.pageInfo.title ?? ""}`,
					`- url: ${status.pageInfo.url ?? ""}`,
				]
			: []),
		...(status.pageInfoError
			? [`- page info error: ${status.pageInfoError}`]
			: []),
	].join("\n");
}

function formatGenericResult(details: BrowserHarnessToolDetails): string {
	const lines = [
		details.ok ? "browser-harness completed" : "browser-harness failed",
		`- session: ${details.sessionName}`,
		`- exit: ${details.exitCode ?? "null"}`,
	];
	if (details.timedOut) {
		lines.push("- timeout: true");
	}
	if (details.stdout.trim()) {
		lines.push("- stdout:");
		lines.push(details.stdout.trim());
	}
	if (details.stderr.trim()) {
		lines.push("- stderr:");
		lines.push(details.stderr.trim());
	}
	return lines.join("\n");
}

function formatResultText(details: BrowserHarnessToolDetails): string {
	if (details.invocationKind === "page_info" && details.parsedPageInfo) {
		return formatPageInfo(details.parsedPageInfo, details.sessionName);
	}
	if (details.invocationKind === "list_tabs" && details.parsedTabs) {
		return formatTabs(details.parsedTabs, details.sessionName);
	}
	if (details.invocationKind === "close_tab" && details.parsedCloseTab) {
		return formatCloseTab(details.parsedCloseTab, details.sessionName);
	}
	if (details.invocationKind === "source_text" && details.parsedSourceText) {
		return formatSourceText(details.parsedSourceText, details.sessionName);
	}
	if (
		details.invocationKind === "harness_status" &&
		details.parsedHarnessStatus
	) {
		return formatHarnessStatus(details.parsedHarnessStatus, details);
	}
	if (
		details.invocationKind === "screenshot" &&
		details.detectedArtifactPaths &&
		details.detectedArtifactPaths.length > 0
	) {
		return [
			"Browser screenshot",
			`- session: ${details.sessionName}`,
			...details.detectedArtifactPaths.map(
				(path) => `- path: ${shortenPath(path)}`,
			),
		].join("\n");
	}
	return formatGenericResult(details);
}

async function maybeAttachScreenshot(
	path: string,
): Promise<ImageContent | undefined> {
	if (!existsSync(path)) {
		return undefined;
	}
	const mimeType = await detectSupportedImageMimeTypeFromFile(path);
	if (!mimeType) {
		return undefined;
	}
	const buffer = await readFile(path);
	const base64 = buffer.toString("base64");
	const resized = await resizeImage({ type: "image", data: base64, mimeType });
	if (!resized) {
		return undefined;
	}
	return { type: "image", data: resized.data, mimeType: resized.mimeType };
}

function findNearestBrowserHarnessShim(startCwd: string): string | undefined {
	let current = path.resolve(startCwd);

	while (true) {
		const candidate = path.join(current, "bin", "browser-harness");
		if (existsSync(candidate)) {
			return candidate;
		}

		const parent = path.dirname(current);
		if (parent === current) {
			return undefined;
		}
		current = parent;
	}
}

function resolveBrowserHarnessCommand(
	explicitCommand: string | undefined,
	cwd: string,
): string {
	return (
		explicitCommand?.trim() ||
		process.env.TWIN_SPARROW_BROWSER_HARNESS_COMMAND?.trim() ||
		process.env.BROWSER_HARNESS_COMMAND?.trim() ||
		findNearestBrowserHarnessShim(cwd) ||
		DEFAULT_BROWSER_HARNESS_COMMAND
	);
}

function formatSpawnError(command: string, error: unknown): string {
	if (!(error instanceof Error)) {
		return String(error);
	}

	const maybeCode = "code" in error ? error.code : undefined;
	if (maybeCode === "ENOENT") {
		return [
			`${error.message}`,
			`Resolved browser harness command: ${command}`,
			"Override with TWIN_SPARROW_BROWSER_HARNESS_COMMAND or BROWSER_HARNESS_COMMAND if this runtime should use a local shim or a different executable.",
		].join("\n");
	}

	return error.message;
}

function createLocalBrowserHarnessOperations(): BrowserHarnessOperations {
	return {
		run: ({ code, sessionName, timeoutMs, signal, command }) => {
			return new Promise((resolve, reject) => {
				const child = spawn(command, [], {
					env: {
						...getShellEnv(),
						BU_NAME: sessionName,
					},
					stdio: ["pipe", "pipe", "pipe"],
				});

				let timedOut = false;
				const stdoutChunks: Buffer[] = [];
				const stderrChunks: Buffer[] = [];
				let timeoutHandle: NodeJS.Timeout | undefined;

				const cleanup = () => {
					if (timeoutHandle) {
						clearTimeout(timeoutHandle);
						timeoutHandle = undefined;
					}
					if (signal) {
						signal.removeEventListener("abort", onAbort);
					}
				};

				const finalize = (exitCode: number | null, extraStderr?: string) => {
					cleanup();
					const stdout = sanitizeBinaryOutput(
						Buffer.concat(stdoutChunks).toString("utf-8"),
					).replace(/\r/g, "");
					const stderr = sanitizeBinaryOutput(
						Buffer.concat(stderrChunks).toString("utf-8"),
					).replace(/\r/g, "");
					resolve({
						ok: exitCode === 0 && !timedOut,
						stdout,
						stderr: [stderr.trim(), extraStderr?.trim()]
							.filter(Boolean)
							.join("\n"),
						exitCode,
						sessionName,
						timedOut,
					});
				};

				const onAbort = () => {
					cleanup();
					if (child.pid) {
						killProcessTree(child.pid);
					}
					reject(new Error("Operation aborted"));
				};

				if (signal?.aborted) {
					onAbort();
					return;
				}
				signal?.addEventListener("abort", onAbort, { once: true });

				if ((timeoutMs ?? DEFAULT_TIMEOUT_MS) > 0) {
					timeoutHandle = setTimeout(() => {
						timedOut = true;
						if (child.pid) {
							killProcessTree(child.pid);
						}
					}, timeoutMs ?? DEFAULT_TIMEOUT_MS);
				}

				child.stdout?.on("data", (data) =>
					stdoutChunks.push(Buffer.from(data)),
				);
				child.stderr?.on("data", (data) =>
					stderrChunks.push(Buffer.from(data)),
				);
				child.once("error", (error) =>
					finalize(null, formatSpawnError(command, error)),
				);
				waitForChildProcess(child)
					.then((exitCode) => finalize(exitCode))
					.catch((error) => finalize(null, formatSpawnError(command, error)));

				child.stdin?.end(code);
			});
		},
	};
}

function formatBrowserHarnessCall(
	args: BrowserHarnessRunToolInput | undefined,
): string {
	const sessionName = args?.sessionName?.trim() || DEFAULT_SESSION_NAME;
	const { kind } = detectInvocationKind(args?.code ?? "");
	const label =
		kind === "page_info"
			? "page_info()"
			: kind === "list_tabs"
				? "list_tabs()"
				: kind === "close_tab"
					? "close_tab()"
					: kind === "source_text"
						? "source_text()"
						: kind === "harness_status"
							? "harness_status()"
							: kind === "screenshot"
								? "screenshot()"
								: "python snippet";
	return `${label} (${sessionName})`;
}

async function verifyBrowserHarnessTarget(input: {
	operations: BrowserHarnessOperations;
	command: string;
	sessionName: string;
	timeoutMs?: number;
	signal?: AbortSignal;
	expectedUrl?: string;
}): Promise<
	| {
			ok: true;
			pageInfo?: BrowserHarnessPageInfo;
			verification?: BrowserHarnessTargetVerification;
	  }
	| { ok: false; details: BrowserHarnessToolDetails; error: string }
> {
	if (!input.expectedUrl?.trim()) {
		return { ok: true };
	}
	const normalized = detectInvocationKind("print(page_info())");
	const runResult = await input.operations.run({
		code: normalized.executionCode,
		sessionName: input.sessionName,
		timeoutMs: input.timeoutMs,
		signal: input.signal,
		command: input.command,
	});
	const parsedPageInfo = maybeParseJson<BrowserHarnessPageInfo>(
		runResult.stdout,
	);
	const verification = verifyExpectedUrl({
		expectedUrl: input.expectedUrl,
		actualUrl: parsedPageInfo?.url,
	});
	if (runResult.ok && (!verification || verification.ok)) {
		return { ok: true, pageInfo: parsedPageInfo, verification };
	}
	const error =
		verification && !verification.ok
			? formatTargetVerificationFailure(verification)
			: runResult.stderr.trim() ||
				`browser-harness target verification exit ${runResult.exitCode ?? "null"}`;
	return {
		ok: false,
		error,
		details: {
			...runResult,
			stderr: [runResult.stderr.trim(), error].filter(Boolean).join("\n"),
			ok: false,
			invocationKind: "screenshot",
			resolvedCommand: input.command,
			parsedPageInfo,
			targetVerification: verification,
		},
	};
}

export async function captureBrowserHarnessScreenshot(
	input: BrowserHarnessScreenshotCaptureInput,
): Promise<BrowserHarnessScreenshotCaptureOutput> {
	const command = resolveBrowserHarnessCommand(input.command, input.cwd);
	const operations = input.operations ?? createLocalBrowserHarnessOperations();
	const sessionName = input.sessionName?.trim() || DEFAULT_SESSION_NAME;
	const target = await verifyBrowserHarnessTarget({
		operations,
		command,
		sessionName,
		timeoutMs: input.timeoutMs,
		signal: input.signal,
		expectedUrl: input.expectedUrl,
	});
	// `in` discriminant narrows the failure branch under strict:false.
	if ("error" in target) {
		return { ok: false, details: target.details, error: target.error };
	}
	const normalized = detectInvocationKind(
		"path = screenshot_front_window()\nprint(path)",
	);
	const runResult = await operations.run({
		code: normalized.executionCode,
		sessionName,
		timeoutMs: input.timeoutMs,
		signal: input.signal,
		command,
	});
	const detectedArtifactPaths = detectArtifactPaths(runResult.stdout);
	const artifactPath = detectedArtifactPaths[0];
	const image = artifactPath
		? await maybeAttachScreenshot(artifactPath)
		: undefined;
	const details: BrowserHarnessToolDetails = {
		...runResult,
		invocationKind: "screenshot",
		resolvedCommand: command,
		detectedArtifactPaths,
		parsedPageInfo: target.pageInfo,
		targetVerification: target.verification,
	};

	if (runResult.ok && artifactPath && image) {
		return { ok: true, artifactPath, image, details };
	}

	const errorParts = [
		!runResult.ok
			? `browser-harness exit ${runResult.exitCode ?? "null"}`
			: undefined,
		runResult.timedOut ? "timed out" : undefined,
		!artifactPath ? "no screenshot artifact path detected" : undefined,
		artifactPath && !image
			? "screenshot artifact could not be attached"
			: undefined,
		runResult.stderr.trim() || undefined,
	].filter((part): part is string => Boolean(part));
	return {
		ok: false,
		artifactPath,
		details,
		error: errorParts.join("; ") || "browser screenshot capture failed",
	};
}

export async function captureBrowserHarnessSourceText(
	input: BrowserHarnessSourceTextCaptureInput,
): Promise<BrowserHarnessSourceTextCaptureOutput> {
	const command = resolveBrowserHarnessCommand(input.command, input.cwd);
	const operations = input.operations ?? createLocalBrowserHarnessOperations();
	const sessionName = input.sessionName?.trim() || DEFAULT_SESSION_NAME;
	const normalized = detectInvocationKind("print(source_text())");
	const runResult = await operations.run({
		code: normalized.executionCode,
		sessionName,
		timeoutMs: input.timeoutMs,
		signal: input.signal,
		command,
	});
	const parsedSourceText = maybeParseJson<BrowserHarnessSourceTextInfo>(
		runResult.stdout,
	);
	const kind = parsedSourceText?.kind ?? "visible_dom_text";
	const text = parsedSourceText?.text ?? "";
	const targetVerification = verifyExpectedUrl({
		expectedUrl: input.expectedUrl,
		actualUrl: parsedSourceText?.url,
	});
	const targetMismatch =
		targetVerification && !targetVerification.ok
			? formatTargetVerificationFailure(targetVerification)
			: undefined;
	const details: BrowserHarnessToolDetails = {
		...runResult,
		ok: runResult.ok && !targetMismatch,
		stderr: [runResult.stderr.trim(), targetMismatch]
			.filter(Boolean)
			.join("\n"),
		invocationKind: "source_text",
		resolvedCommand: command,
		targetVerification,
		parsedSourceText,
	};

	if (runResult.ok && !targetMismatch && text.trim()) {
		return {
			ok: true,
			kind,
			text,
			url: parsedSourceText?.url,
			title: parsedSourceText?.title,
			charCount: parsedSourceText?.charCount,
			truncated: parsedSourceText?.truncated,
			extractionMethod: parsedSourceText?.extractionMethod,
			details,
		};
	}

	const errorParts = [
		!runResult.ok
			? `browser-harness exit ${runResult.exitCode ?? "null"}`
			: undefined,
		runResult.timedOut ? "timed out" : undefined,
		!parsedSourceText ? "no source_text JSON detected" : undefined,
		parsedSourceText && !text.trim() ? "source text was empty" : undefined,
		details.stderr.trim() || undefined,
	].filter((part): part is string => Boolean(part));
	return {
		ok: false,
		kind,
		text,
		url: parsedSourceText?.url,
		title: parsedSourceText?.title,
		charCount: parsedSourceText?.charCount,
		truncated: parsedSourceText?.truncated,
		extractionMethod: parsedSourceText?.extractionMethod,
		details,
		error: errorParts.join("; ") || "browser source text capture failed",
	};
}

export function createBrowserHarnessRunToolDefinition(
	cwd: string,
	options?: BrowserHarnessToolOptions,
): ToolDefinition<typeof browserHarnessRunSchema, BrowserHarnessToolDetails> {
	const command = resolveBrowserHarnessCommand(options?.command, cwd);
	const operations =
		options?.operations ?? createLocalBrowserHarnessOperations();
	return {
		name: "browser_harness_run",
		label: "browser-harness-run",
		description:
			"Execute a Python snippet via browser-harness to inspect or interact with a browser session. Good starter patterns are print(page_info()), print(list_tabs()), print(source_text()), print(harness_status()), print(screenshot()), and close_tab(index=..., confirm=True). Returns structured stdout/stderr plus detected screenshot paths when present.",
		promptSnippet: "Run a browser-harness snippet",
		promptGuidelines: [
			"Use this only when browser-harness is installed and configured in the environment.",
			"Prefer small inspection snippets such as print(page_info()), print(list_tabs()), print(source_text()), print(harness_status()), print(screenshot()), or print(screenshot_front_window()).",
			"Browser tab/page close is destructive: use close_tab(index=..., confirm=True) only after explicit user confirmation; without confirm=True the harness must refuse to close.",
			"Use source_text() when the user asks about the current article, podcast, transcript, watched/read content, or browser page substance.",
			"Use screenshot_front_window() when the user is asking about the visible browser viewport rather than the whole screen.",
			"Keep snippets short and deterministic. Avoid large browser workflows in a single call.",
		],
		parameters: browserHarnessRunSchema,
		async execute(_toolCallId, args, signal) {
			const sessionName = args.sessionName?.trim() || DEFAULT_SESSION_NAME;
			const normalized = detectInvocationKind(args.code);
			const runResult = await operations.run({
				code: normalized.executionCode,
				sessionName,
				timeoutMs: args.timeoutMs,
				signal,
				command,
			});
			const detectedArtifactPaths = detectArtifactPaths(runResult.stdout);
			const parsedPageInfo =
				normalized.kind === "page_info"
					? maybeParseJson<BrowserHarnessPageInfo>(runResult.stdout)
					: undefined;
			const parsedTabs =
				normalized.kind === "list_tabs"
					? maybeParseJson<BrowserHarnessTabInfo[]>(runResult.stdout)
					: undefined;
			const parsedCloseTab =
				normalized.kind === "close_tab"
					? maybeParseJson<BrowserHarnessCloseTabInfo>(runResult.stdout)
					: undefined;
			const parsedSourceText =
				normalized.kind === "source_text"
					? maybeParseJson<BrowserHarnessSourceTextInfo>(runResult.stdout)
					: undefined;
			const parsedHarnessStatus =
				normalized.kind === "harness_status"
					? maybeParseJson<BrowserHarnessStatusInfo>(runResult.stdout)
					: undefined;

			const details: BrowserHarnessToolDetails = {
				...runResult,
				invocationKind: normalized.kind,
				resolvedCommand: command,
				detectedArtifactPaths,
				parsedPageInfo,
				parsedTabs,
				parsedCloseTab,
				parsedSourceText,
				parsedHarnessStatus,
			};

			const content: (TextContent | ImageContent)[] = [
				{
					type: "text",
					text: formatResultText(details),
				},
			];
			if (
				normalized.kind === "screenshot" &&
				detectedArtifactPaths.length > 0
			) {
				const screenshotAttachment = await maybeAttachScreenshot(
					detectedArtifactPaths[0]!,
				);
				if (screenshotAttachment) {
					content.push(screenshotAttachment);
				}
			}

			return {
				content,
				details,
			};
		},
		renderCall(args, theme, context) {
			const text =
				(context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			text.setText(
				theme.fg(
					"toolTitle",
					theme.bold(`browser_harness_run ${formatBrowserHarnessCall(args)}`),
				),
			);
			return text;
		},
		renderResult(result, _options: ToolRenderResultOptions, theme, context) {
			const text =
				(context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			const details = result.details as BrowserHarnessToolDetails | undefined;
			const output = details
				? formatResultText(details)
				: result.content.find((item) => item.type === "text")?.text || "";
			text.setText(`\n${theme.fg("toolOutput", output)}`);
			return text;
		},
	};
}

export const browserHarnessRunToolDefinition =
	createBrowserHarnessRunToolDefinition(process.cwd());
export const browserHarnessRunTool: AgentTool<
	typeof browserHarnessRunSchema,
	BrowserHarnessToolDetails
> = wrapToolDefinition(browserHarnessRunToolDefinition);

export function createBrowserHarnessRunTool(
	cwd: string,
	options?: BrowserHarnessToolOptions,
): AgentTool<typeof browserHarnessRunSchema, BrowserHarnessToolDetails> {
	return wrapToolDefinition(
		createBrowserHarnessRunToolDefinition(cwd, options),
	);
}
