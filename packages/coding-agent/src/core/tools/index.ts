export {
	type ArtifactToolInput,
	type ArtifactToolOptions,
	createArtifactTool,
	createArtifactToolDefinition,
} from "./artifact.js";
export {
	type BashOperations,
	type BashSpawnContext,
	type BashSpawnHook,
	type BashToolDetails,
	type BashToolInput,
	type BashToolOptions,
	bashTool,
	bashToolDefinition,
	createBashTool,
	createBashToolDefinition,
	createLocalBashOperations,
} from "./bash.js";
export {
	type BrowserHarnessInvocationKind,
	type BrowserHarnessOperations,
	type BrowserHarnessPageInfo,
	type BrowserHarnessRunOutput,
	type BrowserHarnessRunToolInput,
	type BrowserHarnessTabInfo,
	type BrowserHarnessToolDetails,
	type BrowserHarnessToolOptions,
	browserHarnessRunTool,
	browserHarnessRunToolDefinition,
	createBrowserHarnessRunTool,
	createBrowserHarnessRunToolDefinition,
} from "./browser-harness-run.js";
export {
	type CodeChangeDetails,
	isCodeChangeDetails,
	sha256,
} from "./code-change-details.js";
export {
	createEditTool,
	createEditToolDefinition,
	type EditOperations,
	type EditToolDetails,
	type EditToolInput,
	type EditToolOptions,
	editTool,
	editToolDefinition,
} from "./edit.js";
export {
	createExtendParseTool,
	createExtendParseToolDefinition,
	type ExtendParsedChunkSummary,
	type ExtendParsePreset,
	type ExtendParseToolDetails,
	type ExtendParseToolInput,
	type ExtendParseToolOptions,
	getExtendParsePresetConfig,
} from "./extend-parse.js";
export { withFileMutationQueue } from "./file-mutation-queue.js";
export {
	createFindTool,
	createFindToolDefinition,
	type FindOperations,
	type FindToolDetails,
	type FindToolInput,
	type FindToolOptions,
	findTool,
	findToolDefinition,
} from "./find.js";
export {
	createGrepTool,
	createGrepToolDefinition,
	type GrepOperations,
	type GrepToolDetails,
	type GrepToolInput,
	type GrepToolOptions,
	grepTool,
	grepToolDefinition,
} from "./grep.js";
export {
	createLsTool,
	createLsToolDefinition,
	type LsOperations,
	type LsToolDetails,
	type LsToolInput,
	type LsToolOptions,
	lsTool,
	lsToolDefinition,
} from "./ls.js";
export {
	createReadTool,
	createReadToolDefinition,
	type ReadOperations,
	type ReadToolDetails,
	type ReadToolInput,
	type ReadToolOptions,
	readTool,
	readToolDefinition,
} from "./read.js";
export {
	type BashBudgetPolicy,
	DEFAULT_RUNTIME_BUDGET_POLICY,
	formatBashBudgetGuidelines,
	formatReadBudgetGuidelines,
	type MutationBudgetPolicy,
	type MutationMode,
	type ReadBudgetPolicy,
	type RuntimeBudgetPolicy,
	resolveBashBudgetPolicy,
	resolveReadBudgetPolicy,
	type StateCarryForwardPolicy,
} from "./runtime-budget-policy.js";
export {
	DEFAULT_MAX_BYTES,
	DEFAULT_MAX_LINES,
	formatSize,
	type TruncationOptions,
	type TruncationResult,
	truncateHead,
	truncateLine,
	truncateTail,
} from "./truncate.js";
export {
	createWriteTool,
	createWriteToolDefinition,
	type WriteOperations,
	type WriteToolDetails,
	type WriteToolInput,
	type WriteToolOptions,
	writeTool,
	writeToolDefinition,
} from "./write.js";

import type { AgentTool } from "@twin-sparrow/agent";
import type { ToolDefinition } from "../extensions/types.js";
import {
	type ArtifactToolOptions,
	artifactTool,
	artifactToolDefinition,
	createArtifactTool,
	createArtifactToolDefinition,
} from "./artifact.js";
import {
	type BashToolOptions,
	bashTool,
	bashToolDefinition,
	createBashTool,
	createBashToolDefinition,
} from "./bash.js";
import {
	browserHarnessRunTool,
	browserHarnessRunToolDefinition,
	createBrowserHarnessRunTool,
	createBrowserHarnessRunToolDefinition,
} from "./browser-harness-run.js";
import {
	createEditTool,
	createEditToolDefinition,
	editTool,
	editToolDefinition,
} from "./edit.js";
import {
	createExtendParseTool,
	createExtendParseToolDefinition,
} from "./extend-parse.js";
import {
	createFindTool,
	createFindToolDefinition,
	findTool,
	findToolDefinition,
} from "./find.js";
import {
	createGrepTool,
	createGrepToolDefinition,
	grepTool,
	grepToolDefinition,
} from "./grep.js";
import {
	createLsTool,
	createLsToolDefinition,
	lsTool,
	lsToolDefinition,
} from "./ls.js";
import {
	createReadTool,
	createReadToolDefinition,
	type ReadToolOptions,
	readTool,
	readToolDefinition,
} from "./read.js";
import {
	createWriteTool,
	createWriteToolDefinition,
	writeTool,
	writeToolDefinition,
} from "./write.js";

export type Tool = AgentTool<any, any>;
export type ToolDef = ToolDefinition<any, any>;

export const codingTools: Tool[] = [
	readTool,
	bashTool,
	editTool,
	writeTool,
	artifactTool,
];
export const readOnlyTools: Tool[] = [
	readTool,
	grepTool,
	findTool,
	lsTool,
	createArtifactTool(process.cwd(), { readOnly: true }),
];

export const allTools = {
	artifact: artifactTool,
	read: readTool,
	bash: bashTool,
	browser_harness_run: browserHarnessRunTool,
	edit: editTool,
	write: writeTool,
	grep: grepTool,
	find: findTool,
	ls: lsTool,
	extend_parse: createExtendParseTool(),
};

export const allToolDefinitions = {
	artifact: artifactToolDefinition,
	read: readToolDefinition,
	bash: bashToolDefinition,
	browser_harness_run: browserHarnessRunToolDefinition,
	edit: editToolDefinition,
	write: writeToolDefinition,
	grep: grepToolDefinition,
	find: findToolDefinition,
	ls: lsToolDefinition,
	extend_parse: createExtendParseToolDefinition(),
};

export type ToolName = keyof typeof allTools;

export function isExtendParseConfigured(
	env: NodeJS.ProcessEnv = process.env,
): boolean {
	return Boolean(env.EXTEND_API_KEY?.trim());
}

export function getDefaultActiveToolNames(
	env: NodeJS.ProcessEnv = process.env,
): ToolName[] {
	return isExtendParseConfigured(env)
		? ["read", "bash", "edit", "write", "artifact", "extend_parse"]
		: ["read", "bash", "edit", "write", "artifact"];
}

export interface ToolsOptions {
	read?: ReadToolOptions;
	bash?: BashToolOptions;
	artifact?: ArtifactToolOptions;
}

export function createCodingToolDefinitions(
	cwd: string,
	options?: ToolsOptions,
): ToolDef[] {
	return [
		createReadToolDefinition(cwd, options?.read),
		createBashToolDefinition(cwd, options?.bash),
		createEditToolDefinition(cwd),
		createWriteToolDefinition(cwd),
		createArtifactToolDefinition(cwd, options?.artifact),
	];
}

export function createReadOnlyToolDefinitions(
	cwd: string,
	options?: ToolsOptions,
): ToolDef[] {
	return [
		createReadToolDefinition(cwd, options?.read),
		createGrepToolDefinition(cwd),
		createFindToolDefinition(cwd),
		createLsToolDefinition(cwd),
		createArtifactToolDefinition(cwd, { ...options?.artifact, readOnly: true }),
	];
}

export function createAllToolDefinitions(
	cwd: string,
	options?: ToolsOptions,
): Record<ToolName, ToolDef> {
	return {
		artifact: createArtifactToolDefinition(cwd, options?.artifact),
		read: createReadToolDefinition(cwd, options?.read),
		bash: createBashToolDefinition(cwd, options?.bash),
		browser_harness_run: createBrowserHarnessRunToolDefinition(cwd),
		edit: createEditToolDefinition(cwd),
		write: createWriteToolDefinition(cwd),
		grep: createGrepToolDefinition(cwd),
		find: createFindToolDefinition(cwd),
		ls: createLsToolDefinition(cwd),
		extend_parse: createExtendParseToolDefinition(),
	};
}

export function createCodingTools(cwd: string, options?: ToolsOptions): Tool[] {
	return [
		createReadTool(cwd, options?.read),
		createBashTool(cwd, options?.bash),
		createEditTool(cwd),
		createWriteTool(cwd),
		createArtifactTool(cwd, options?.artifact),
	];
}

export function createReadOnlyTools(
	cwd: string,
	options?: ToolsOptions,
): Tool[] {
	return [
		createReadTool(cwd, options?.read),
		createGrepTool(cwd),
		createFindTool(cwd),
		createLsTool(cwd),
		createArtifactTool(cwd, { ...options?.artifact, readOnly: true }),
	];
}

export function createAllTools(
	cwd: string,
	options?: ToolsOptions,
): Record<ToolName, Tool> {
	return {
		artifact: createArtifactTool(cwd, options?.artifact),
		read: createReadTool(cwd, options?.read),
		bash: createBashTool(cwd, options?.bash),
		browser_harness_run: createBrowserHarnessRunTool(cwd),
		edit: createEditTool(cwd),
		write: createWriteTool(cwd),
		grep: createGrepTool(cwd),
		find: createFindTool(cwd),
		ls: createLsTool(cwd),
		extend_parse: createExtendParseTool(),
	};
}
