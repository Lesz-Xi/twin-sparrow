import { existsSync, readFileSync } from "fs";
import { homedir } from "os";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";

// =============================================================================
// Package Detection
// =============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Detect if we're running as a Bun compiled binary.
 * Bun binaries have import.meta.url containing "$bunfs", "~BUN", or "%7EBUN" (Bun's virtual filesystem path)
 */
export const isBunBinary =
	import.meta.url.includes("$bunfs") ||
	import.meta.url.includes("~BUN") ||
	import.meta.url.includes("%7EBUN");

/** Detect if Bun is the runtime (compiled binary or bun run) */
export const isBunRuntime = !!process.versions.bun;

// =============================================================================
// Install Method Detection
// =============================================================================

export type InstallMethod =
	| "bun-binary"
	| "npm"
	| "pnpm"
	| "yarn"
	| "bun"
	| "unknown";

export function detectInstallMethod(): InstallMethod {
	if (isBunBinary) {
		return "bun-binary";
	}

	const resolvedPath = `${__dirname}\0${process.execPath || ""}`.toLowerCase();

	if (
		resolvedPath.includes("/pnpm/") ||
		resolvedPath.includes("/.pnpm/") ||
		resolvedPath.includes("\\pnpm\\")
	) {
		return "pnpm";
	}
	if (
		resolvedPath.includes("/yarn/") ||
		resolvedPath.includes("/.yarn/") ||
		resolvedPath.includes("\\yarn\\")
	) {
		return "yarn";
	}
	if (isBunRuntime) {
		return "bun";
	}
	if (
		resolvedPath.includes("/npm/") ||
		resolvedPath.includes("/node_modules/") ||
		resolvedPath.includes("\\npm\\")
	) {
		return "npm";
	}

	return "unknown";
}

export function getUpdateInstruction(packageName: string): string {
	const method = detectInstallMethod();
	switch (method) {
		case "bun-binary":
			return `Download from: https://github.com/leszxi/twin-sparrow/releases/latest`;
		case "pnpm":
			return `Run: pnpm install -g ${packageName}`;
		case "yarn":
			return `Run: yarn global add ${packageName}`;
		case "bun":
			return `Run: bun install -g ${packageName}`;
		case "npm":
			return `Run: npm install -g ${packageName}`;
		default:
			return `Run: npm install -g ${packageName}`;
	}
}

// =============================================================================
// Package Asset Paths (shipped with executable)
// =============================================================================

/**
 * Get the base directory for resolving package assets (themes, package.json, README.md, CHANGELOG.md).
 * - For Bun binary: returns the directory containing the executable
 * - For Node.js (dist/): returns __dirname (the dist/ directory)
 * - For tsx (src/): returns parent directory (the package root)
 */
export function getPackageDir(): string {
	// Allow override via environment variable (useful for Nix/Guix where store paths tokenize poorly)
	const envDir = process.env.PI_PACKAGE_DIR;
	if (envDir) {
		if (envDir === "~") return homedir();
		if (envDir.startsWith("~/")) return homedir() + envDir.slice(1);
		return envDir;
	}

	if (isBunBinary) {
		// Bun binary: process.execPath points to the compiled executable
		return dirname(process.execPath);
	}
	// Node.js: walk up from __dirname until we find package.json
	let dir = __dirname;
	while (dir !== dirname(dir)) {
		if (existsSync(join(dir, "package.json"))) {
			return dir;
		}
		dir = dirname(dir);
	}
	// Fallback (shouldn't happen)
	return __dirname;
}

/**
 * Get path to built-in themes directory (shipped with package)
 * - For Bun binary: theme/ next to executable
 * - For Node.js (dist/): dist/modes/interactive/theme/
 * - For tsx (src/): src/modes/interactive/theme/
 */
export function getThemesDir(): string {
	if (isBunBinary) {
		return join(dirname(process.execPath), "theme");
	}
	// Theme is in modes/interactive/theme/ relative to src/ or dist/
	const packageDir = getPackageDir();
	const srcOrDist = existsSync(join(packageDir, "src")) ? "src" : "dist";
	return join(packageDir, srcOrDist, "modes", "interactive", "theme");
}

/**
 * Get path to HTML export template directory (shipped with package)
 * - For Bun binary: export-html/ next to executable
 * - For Node.js (dist/): dist/core/export-html/
 * - For tsx (src/): src/core/export-html/
 */
export function getExportTemplateDir(): string {
	if (isBunBinary) {
		return join(dirname(process.execPath), "export-html");
	}
	const packageDir = getPackageDir();
	const srcOrDist = existsSync(join(packageDir, "src")) ? "src" : "dist";
	return join(packageDir, srcOrDist, "core", "export-html");
}

/** Get path to package.json */
export function getPackageJsonPath(): string {
	return join(getPackageDir(), "package.json");
}

/** Get path to README.md */
export function getReadmePath(): string {
	return resolve(join(getPackageDir(), "README.md"));
}

/** Get path to docs directory */
export function getDocsPath(): string {
	return resolve(join(getPackageDir(), "docs"));
}

/** Get path to examples directory */
export function getExamplesPath(): string {
	return resolve(join(getPackageDir(), "examples"));
}

/** Get path to CHANGELOG.md */
export function getChangelogPath(): string {
	return resolve(join(getPackageDir(), "CHANGELOG.md"));
}

// =============================================================================
// App Config (from package.json piConfig)
// =============================================================================

const pkg = JSON.parse(readFileSync(getPackageJsonPath(), "utf-8"));

export const APP_NAME: string = pkg.piConfig?.name || "pi";
export const CONFIG_DIR_NAME: string = pkg.piConfig?.configDir || ".pi";
export const VERSION: string = pkg.version;

// e.g., PI_CODING_AGENT_DIR or TAU_CODING_AGENT_DIR
export const ENV_AGENT_DIR = `${APP_NAME.toUpperCase()}_CODING_AGENT_DIR`;

const DEFAULT_SHARE_VIEWER_URL = "https://pi.dev/session/";

/** Get the share viewer URL for a gist ID */
export function getShareViewerUrl(gistId: string): string {
	const baseUrl = process.env.PI_SHARE_VIEWER_URL || DEFAULT_SHARE_VIEWER_URL;
	return `${baseUrl}#${gistId}`;
}

// =============================================================================
// User Config Paths (~/.twin-sparrow/agent/*)
// =============================================================================

/** Get the legacy Pi agent config directory used before Twin-Sparrow namespacing. */
export function getLegacyPiAgentDir(): string {
	return join(homedir(), ".pi", "agent");
}

/** Get the agent config directory (e.g., ~/.twin-sparrow/agent/) */
export function getAgentDir(): string {
	const envDir = process.env[ENV_AGENT_DIR];
	if (envDir) {
		// Expand tilde to home directory
		if (envDir === "~") return homedir();
		if (envDir.startsWith("~/")) return homedir() + envDir.slice(1);
		return envDir;
	}
	return join(homedir(), CONFIG_DIR_NAME, "agent");
}

/** Get path to user's custom themes directory */
export function getCustomThemesDir(): string {
	return join(getAgentDir(), "themes");
}

/** Get path to models.json */
export function getModelsPath(): string {
	return join(getAgentDir(), "models.json");
}

/** Get path to auth.json */
export function getAuthPath(): string {
	return join(getAgentDir(), "auth.json");
}

/** Get path to settings.json */
export function getSettingsPath(): string {
	return join(getAgentDir(), "settings.json");
}

/** Get path to tools directory */
export function getToolsDir(): string {
	return join(getAgentDir(), "tools");
}

/** Get path to managed binaries directory (fd, rg) */
export function getBinDir(): string {
	return join(getAgentDir(), "bin");
}

/** Get path to prompt templates directory */
export function getPromptsDir(): string {
	return join(getAgentDir(), "prompts");
}

/** Get path to sessions directory */
export function getSessionsDir(): string {
	return join(getAgentDir(), "sessions");
}

/** Get path to debug log file */
export function getDebugLogPath(): string {
	return join(getAgentDir(), `${APP_NAME}-debug.log`);
}

// =============================================================================
// Environment Loading
// =============================================================================

const ENV_FILE_NAMES = [".env", ".env.local"] as const;

const PROVIDER_RELEVANT_ENV_KEYS = new Set<string>([
	"ANTHROPIC_API_KEY",
	"ANTHROPIC_OAUTH_TOKEN",
	"OPENAI_API_KEY",
	"AZURE_OPENAI_API_KEY",
	"AZURE_OPENAI_BASE_URL",
	"AZURE_OPENAI_RESOURCE_NAME",
	"AZURE_OPENAI_API_VERSION",
	"AZURE_OPENAI_DEPLOYMENT_NAME_MAP",
	"GEMINI_API_KEY",
	"GOOGLE_CLOUD_API_KEY",
	"GOOGLE_CLOUD_PROJECT",
	"GCLOUD_PROJECT",
	"GOOGLE_CLOUD_LOCATION",
	"GOOGLE_APPLICATION_CREDENTIALS",
	"GROQ_API_KEY",
	"CEREBRAS_API_KEY",
	"DEEPSEEK_API_KEY",
	"XAI_API_KEY",
	"OPENROUTER_API_KEY",
	"AI_GATEWAY_API_KEY",
	"ZAI_API_KEY",
	"MISTRAL_API_KEY",
	"MINIMAX_API_KEY",
	"MINIMAX_CN_API_KEY",
	"OPENCODE_API_KEY",
	"KIMI_API_KEY",
	"MOONSHOT_API_KEY",
	"KIMI_CODING_API_KEY",
	"HF_TOKEN",
	"COPILOT_GITHUB_TOKEN",
	"GH_TOKEN",
	"GITHUB_TOKEN",
	"AWS_PROFILE",
	"AWS_ACCESS_KEY_ID",
	"AWS_SECRET_ACCESS_KEY",
	"AWS_BEARER_TOKEN_BEDROCK",
	"AWS_REGION",
	"AWS_DEFAULT_REGION",
	"AWS_CONTAINER_CREDENTIALS_RELATIVE_URI",
	"AWS_CONTAINER_CREDENTIALS_FULL_URI",
	"AWS_WEB_IDENTITY_TOKEN_FILE",
]);

export interface EnvLoadResult {
	loadedFiles: string[];
	loadedKeys: string[];
}

function getDefinedEnvKeys(): Set<string> {
	return new Set(
		Object.entries(process.env)
			.filter(([, value]) => value !== undefined)
			.map(([key]) => key),
	);
}

function parseDoubleQuotedEnvValue(value: string): string {
	return value.replace(/\\([\\"nrt])/g, (_match, escaped: string) => {
		switch (escaped) {
			case "n":
				return "\n";
			case "r":
				return "\r";
			case "t":
				return "\t";
			case '"':
				return '"';
			case "\\":
				return "\\";
			default:
				return escaped;
		}
	});
}

function stripUnquotedEnvComment(value: string): string {
	for (let index = 0; index < value.length; index += 1) {
		if (
			value[index] === "#" &&
			(index === 0 || /\s/.test(value[index - 1] ?? ""))
		) {
			return value.slice(0, index).trimEnd();
		}
	}
	return value.trim();
}

function parseEnvValue(rawValue: string): string {
	const trimmed = rawValue.trim();
	if (trimmed.length === 0) return "";

	const quote = trimmed[0];
	if ((quote === '"' || quote === "'") && trimmed.endsWith(quote)) {
		const inner = trimmed.slice(1, -1);
		return quote === '"' ? parseDoubleQuotedEnvValue(inner) : inner;
	}

	return stripUnquotedEnvComment(trimmed);
}

function parseEnvFile(content: string): Map<string, string> {
	const entries = new Map<string, string>();
	for (const line of content.split(/\r?\n/u)) {
		const trimmed = line.trim();
		if (trimmed.length === 0 || trimmed.startsWith("#")) {
			continue;
		}

		const normalized = trimmed.startsWith("export ")
			? trimmed.slice("export ".length).trimStart()
			: trimmed;
		const separatorIndex = normalized.indexOf("=");
		if (separatorIndex <= 0) {
			continue;
		}

		const key = normalized.slice(0, separatorIndex).trim();
		if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(key)) {
			continue;
		}

		entries.set(key, parseEnvValue(normalized.slice(separatorIndex + 1)));
	}
	return entries;
}

function findNearestEnvDirectory(startDir: string): string | null {
	let currentDir = resolve(startDir);
	while (true) {
		if (
			ENV_FILE_NAMES.some((fileName) => existsSync(join(currentDir, fileName)))
		) {
			return currentDir;
		}
		const parentDir = dirname(currentDir);
		if (parentDir === currentDir) {
			return null;
		}
		currentDir = parentDir;
	}
}

function collectEnvFilePaths(cwd: string, agentDir: string): string[] {
	const candidateDirs = [agentDir, findNearestEnvDirectory(cwd)].filter(
		(dir): dir is string => Boolean(dir),
	);
	const files: string[] = [];
	const seen = new Set<string>();

	for (const dir of candidateDirs) {
		for (const fileName of ENV_FILE_NAMES) {
			const filePath = join(dir, fileName);
			if (!seen.has(filePath)) {
				seen.add(filePath);
				files.push(filePath);
			}
		}
	}

	return files;
}

export function loadEnvironmentFiles(
	cwd: string = process.cwd(),
	agentDir: string = getAgentDir(),
	preservedKeys: ReadonlySet<string> = getDefinedEnvKeys(),
): EnvLoadResult {
	const loadedFiles: string[] = [];
	const loadedKeys = new Set<string>();
	for (const filePath of collectEnvFilePaths(cwd, agentDir)) {
		if (!existsSync(filePath)) {
			continue;
		}

		const content = readFileSync(filePath, "utf-8");
		for (const [key, value] of parseEnvFile(content)) {
			if (preservedKeys.has(key)) {
				continue;
			}
			process.env[key] = value;
			loadedKeys.add(key);
		}
		loadedFiles.push(filePath);
	}
	return { loadedFiles, loadedKeys: [...loadedKeys] };
}

export function initializeProcessEnv(
	cwd: string = process.cwd(),
): EnvLoadResult {
	const preservedKeys = getDefinedEnvKeys();
	const loadedFiles = new Set<string>();
	const loadedKeys = new Set<string>();
	const initialAgentDir = getAgentDir();

	const initialLoad = loadEnvironmentFiles(cwd, initialAgentDir, preservedKeys);
	for (const filePath of initialLoad.loadedFiles) {
		loadedFiles.add(filePath);
	}
	for (const key of initialLoad.loadedKeys) {
		loadedKeys.add(key);
	}

	const resolvedAgentDir = getAgentDir();
	if (resolvedAgentDir !== initialAgentDir) {
		const resolvedLoad = loadEnvironmentFiles(
			cwd,
			resolvedAgentDir,
			preservedKeys,
		);
		for (const filePath of resolvedLoad.loadedFiles) {
			loadedFiles.add(filePath);
		}
		for (const key of resolvedLoad.loadedKeys) {
			loadedKeys.add(key);
		}
	}

	return { loadedFiles: [...loadedFiles], loadedKeys: [...loadedKeys] };
}

function formatPathForDisplay(filePath: string): string {
	const home = homedir();
	if (filePath === home) return "~";
	if (filePath.startsWith(`${home}/`)) {
		return `~/${filePath.slice(home.length + 1)}`;
	}
	return filePath;
}

export function hasProviderRelevantLoadedEnvKey(
	loadedKeys: readonly string[],
): boolean {
	return loadedKeys.some((key) => PROVIDER_RELEVANT_ENV_KEYS.has(key));
}

export function formatLoadedEnvFilesMessage(
	loadedFiles: readonly string[],
): string {
	if (loadedFiles.length === 0) {
		return "Loaded env files: none";
	}

	return [
		"Loaded env files:",
		...loadedFiles.map((filePath) => `  - ${formatPathForDisplay(filePath)}`),
	].join("\n");
}
