import { createEventBus } from "../src/core/event-bus.js";
import {
	createExtensionRuntime,
	loadExtensionFromFactory,
} from "../src/core/extensions/index.js";
import type {
	ExtensionFactory,
	LoadExtensionsResult,
} from "../src/core/extensions/types.js";
import type { ResourceLoader } from "../src/core/resource-loader.js";

/**
 * Test helpers for the coding-agent suite.
 *
 * Reconstructed from usage after the original test/utilities.ts was lost
 * from the working tree (only its importers survived).
 */

/** Build a LoadExtensionsResult from inline extension factories. */
export async function createTestExtensionsResult(
	factories: readonly ExtensionFactory[],
	cwd: string,
): Promise<LoadExtensionsResult> {
	const runtime = createExtensionRuntime();
	const eventBus = createEventBus();
	const extensions = [];
	for (const factory of factories) {
		extensions.push(
			await loadExtensionFromFactory(factory, cwd, eventBus, runtime),
		);
	}
	return { extensions, errors: [], runtime };
}

/**
 * Empty ResourceLoader stub for harness tests — spread and override the
 * pieces a test needs (e.g. getSkills), or pass a prebuilt extensionsResult.
 */
export function createTestResourceLoader(options?: {
	extensionsResult?: LoadExtensionsResult;
}): ResourceLoader {
	return {
		getExtensions: () =>
			options?.extensionsResult ?? {
				extensions: [],
				errors: [],
				runtime: createExtensionRuntime(),
			},
		getSkills: () => ({ skills: [], diagnostics: [] }),
		getPrompts: () => ({ prompts: [], diagnostics: [] }),
		getThemes: () => ({ themes: [], diagnostics: [] }),
		getAgentsFiles: () => ({ agentsFiles: [] }),
		getSystemPrompt: () => undefined,
		getAppendSystemPrompt: () => [],
		extendResources: () => {},
		reload: async () => {},
	};
}
