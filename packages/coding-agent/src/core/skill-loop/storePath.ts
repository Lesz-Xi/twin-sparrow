import { join } from "node:path";
import {
	FileSkillLoopStore,
	type FileSkillLoopStoreOptions,
} from "./skillStore.js";

export const SKILL_LOOP_STORE_RELATIVE_PATH = [
	"skill-loop",
	"learned-skills.json",
] as const;

export function resolveSkillLoopStorePath(agentDir: string): string {
	return join(agentDir, ...SKILL_LOOP_STORE_RELATIVE_PATH);
}

export function createDefaultSkillLoopStore(
	agentDir: string,
	options: Omit<FileSkillLoopStoreOptions, "filePath"> = {},
): FileSkillLoopStore {
	return new FileSkillLoopStore({
		...options,
		filePath: resolveSkillLoopStorePath(agentDir),
	});
}
