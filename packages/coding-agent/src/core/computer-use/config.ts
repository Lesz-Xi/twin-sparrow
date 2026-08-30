import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CONFIG_DIR_NAME, getAgentDir, getPackageDir } from "../../config.js";
import { AGENT_TOOL_NAMES } from "./contract.js";

const HELPER_APP_PATH = "/Applications/pi-computer-use.app";
const HELPER_APP_EXECUTABLE_PATH = path.join(
	HELPER_APP_PATH,
	"Contents",
	"MacOS",
	"bridge",
);

export const COMPUTER_USE_SKILL_NAME = "twin-sparrow-computer-use";

export interface ComputerUseConfig {
	browser_use: boolean;
	headless: boolean;
	cursor_overlay: boolean;
}

export interface ComputerUseConfigSource {
	path: string;
	exists: boolean;
	values?: Partial<ComputerUseConfig>;
	error?: string;
}

export interface LoadedComputerUseConfig {
	config: ComputerUseConfig;
	sources: ComputerUseConfigSource[];
	env: Partial<ComputerUseConfig>;
}

const DEFAULT_CONFIG: ComputerUseConfig = {
	browser_use: true,
	headless: false,
	cursor_overlay: true,
};

let activeConfig: ComputerUseConfig = { ...DEFAULT_CONFIG };
let activeLoadedConfig: LoadedComputerUseConfig = {
	config: activeConfig,
	sources: [],
	env: {},
};

function parseBoolean(value: unknown): boolean | undefined {
	if (typeof value === "boolean") return value;
	if (typeof value === "number")
		return value === 1 ? true : value === 0 ? false : undefined;
	if (typeof value !== "string") return undefined;
	const normalized = value.trim().toLowerCase();
	if (["1", "true", "yes", "on", "enabled"].includes(normalized)) return true;
	if (["0", "false", "no", "off", "disabled"].includes(normalized)) return false;
	return undefined;
}

function normalizePartial(raw: unknown): Partial<ComputerUseConfig> {
	if (!raw || typeof raw !== "object") return {};
	const source =
		(raw as { computer_use?: unknown }).computer_use &&
		typeof (raw as { computer_use?: unknown }).computer_use === "object"
			? (raw as { computer_use: object }).computer_use
			: raw;
	const out: Partial<ComputerUseConfig> = {};
	const record = source as Record<string, unknown>;
	const browserUse = parseBoolean(record.browser_use);
	const headless = parseBoolean(record.headless);
	const cursorOverlay = parseBoolean(record.cursor_overlay);
	if (browserUse !== undefined) out.browser_use = browserUse;
	if (headless !== undefined) out.headless = headless;
	if (cursorOverlay !== undefined) out.cursor_overlay = cursorOverlay;
	return out;
}

function readConfigFile(filePath: string): ComputerUseConfigSource {
	if (!existsSync(filePath)) return { path: filePath, exists: false };
	try {
		const parsed = JSON.parse(readFileSync(filePath, "utf-8"));
		return { path: filePath, exists: true, values: normalizePartial(parsed) };
	} catch (error) {
		return {
			path: filePath,
			exists: true,
			error: error instanceof Error ? error.message : String(error),
		};
	}
}

function firstDefined(
	...values: Array<boolean | undefined>
): boolean | undefined {
	return values.find((value) => value !== undefined);
}

function readEnv(): Partial<ComputerUseConfig> {
	const out: Partial<ComputerUseConfig> = {};
	const browserUse = firstDefined(
		parseBoolean(process.env.TWIN_SPARROW_COMPUTER_USE_BROWSER_USE),
		parseBoolean(process.env.PI_COMPUTER_USE_BROWSER_USE),
	);
	const headless = firstDefined(
		parseBoolean(process.env.TWIN_SPARROW_COMPUTER_USE_HEADLESS),
		parseBoolean(process.env.PI_COMPUTER_USE_HEADLESS),
	);
	const cursorOverlay = firstDefined(
		parseBoolean(process.env.TWIN_SPARROW_COMPUTER_USE_CURSOR_OVERLAY),
		parseBoolean(process.env.PI_COMPUTER_USE_CURSOR_OVERLAY),
	);
	if (browserUse !== undefined) out.browser_use = browserUse;
	if (headless !== undefined) out.headless = headless;
	if (cursorOverlay !== undefined) out.cursor_overlay = cursorOverlay;
	return out;
}

function uniqueSources(
	sources: ComputerUseConfigSource[],
): ComputerUseConfigSource[] {
	const seen = new Set<string>();
	const unique: ComputerUseConfigSource[] = [];
	for (const source of sources) {
		if (seen.has(source.path)) continue;
		seen.add(source.path);
		unique.push(source);
	}
	return unique;
}

export function getComputerUseSkillDir(): string {
	const packageDir = getPackageDir();
	const candidates = [
		path.join(packageDir, "skills", COMPUTER_USE_SKILL_NAME),
		path.join(
			packageDir,
			"src",
			"core",
			"computer-use",
			"skills",
			COMPUTER_USE_SKILL_NAME,
		),
	];
	return (
		candidates.find((candidate) =>
			existsSync(path.join(candidate, "SKILL.md")),
		) ?? candidates[0]!
	);
}

export function loadComputerUseConfig(cwd: string): LoadedComputerUseConfig {
	const agentDir = getAgentDir();
	const sources = uniqueSources([
		readConfigFile(path.join(agentDir, "extensions", "computer-use.json")),
		readConfigFile(path.join(agentDir, "extensions", "pi-computer-use.json")),
		readConfigFile(path.join(cwd, CONFIG_DIR_NAME, "computer-use.json")),
		readConfigFile(path.join(cwd, ".pi", "computer-use.json")),
	]);
	const env = readEnv();
	const config = { ...DEFAULT_CONFIG };
	for (const source of sources) {
		if (source.values) Object.assign(config, source.values);
	}
	Object.assign(config, env);
	activeConfig = config;
	activeLoadedConfig = { config, sources, env };
	return activeLoadedConfig;
}

export function getComputerUseConfig(): ComputerUseConfig {
	return activeConfig;
}

export function getLoadedComputerUseConfig(): LoadedComputerUseConfig {
	return activeLoadedConfig;
}

export function isHeadlessMode(): boolean {
	return activeConfig.headless;
}

export function isBrowserUseEnabled(): boolean {
	return activeConfig.browser_use;
}

export function formatComputerUseDiagnostic(): string {
	const loaded = getLoadedComputerUseConfig();
	const helperPresent = existsSync(HELPER_APP_EXECUTABLE_PATH);
	const skillDir = getComputerUseSkillDir();
	const skillPresent = existsSync(path.join(skillDir, "SKILL.md"));
	return [
		"Twin-Sparrow computer-use diagnostic",
		`helper app: ${HELPER_APP_PATH}`,
		`helper executable: ${helperPresent ? "present" : "missing"}`,
		helperPresent
			? "Grant Accessibility and Screen Recording to /Applications/pi-computer-use.app, then /computer-use again."
			: "Install the helper with: node packages/coding-agent/scripts/setup-computer-use-helper.mjs --runtime",
		`skill: ${skillPresent ? skillDir : `missing (${skillDir})`}`,
		`tools: ${[...AGENT_TOOL_NAMES].join(", ")}`,
		`browser_use: ${loaded.config.browser_use ? "enabled" : "disabled"}`,
		`headless: ${loaded.config.headless ? "enabled" : "disabled"}`,
		`cursor_overlay: ${loaded.config.cursor_overlay ? "enabled" : "disabled"}`,
		"",
		"Sources:",
		...loaded.sources.map(
			(source) =>
				`- ${source.path}: ${source.error ? `error: ${source.error}` : source.exists ? "loaded" : "not found"}`,
		),
		`- env overrides: ${Object.keys(loaded.env).join(", ") || "none"}`,
	].join("\n");
}
