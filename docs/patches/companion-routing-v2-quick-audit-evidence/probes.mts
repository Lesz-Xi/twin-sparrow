// Observational audit probe, not a green acceptance gate. Read contractMatches in the JSON.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type {
	RoutingPolicyInput,
	RoutingPolicyResult,
} from "../../../packages/coding-agent/src/core/companion/routing-policy.js";

type PolicyModule = { resolveRoutingPolicy: (input: RoutingPolicyInput) => RoutingPolicyResult };
const sourceUrl = new URL("../../../packages/coding-agent/src/core/companion/routing-policy.ts", import.meta.url);
const installedUrl = new URL("../../../packages/coding-agent/dist/core/companion/routing-policy.js", import.meta.url);
const source = (await import(sourceUrl.href)) as PolicyModule;
const installed = (await import(installedUrl.href)) as PolicyModule;
const input = { focus: "curious", current: "solaris" } as const;
const cases = [
	{ id: "R1-open-backticks", text: "Here is a quoted example:\n```text\nAtoman mode", orientation: "solaris", signal: "default" },
	{ id: "R1-open-tildes", text: "The log includes:\n~~~\nAtoman mode", orientation: "solaris", signal: "default" },
	{ id: "R1-four-backticks", text: "Here is a quoted example:\n````markdown\n```\nAtoman mode\n````", orientation: "solaris", signal: "default" },
	{ id: "R2-full-stop", text: "I do not want Solaris. Atoman mode.", orientation: "atoman", signal: "explicit_override" },
	{ id: "R2-question-mark", text: "Can we fix this? Atoman mode.", orientation: "atoman", signal: "explicit_override" },
	{ id: "control-closed-fence", text: "Here is a quoted example:\n```text\nAtoman mode\n```", orientation: "solaris", signal: "default" },
	{ id: "control-standalone", text: "Atoman mode.", orientation: "atoman", signal: "explicit_override" },
	{ id: "control-semicolon", text: "I do not want Solaris; Atoman mode.", orientation: "atoman", signal: "explicit_override" },
	{ id: "control-manual-grammar", text: "Can u fix the grammar", orientation: "solaris", signal: "default" },
] as const;
const targets = [
	{ name: "source", url: sourceUrl, policy: source },
	{ name: "installed", url: installedUrl, policy: installed },
] as const;
console.log(JSON.stringify({
	purpose: "Read-only falsification of the routing contract; exit 0 means probe completion, not acceptance.",
	targets: targets.map(({ name, url }) => ({
		name, path: fileURLToPath(url), sha256: createHash("sha256").update(readFileSync(url)).digest("hex"),
	})),
	results: cases.map(({ id, text, orientation, signal }) => ({
		id, text, input, expected: { orientation, signal },
		observations: targets.map(({ name, policy }) => {
			const actual = policy.resolveRoutingPolicy({ ...input, text });
			return { name, actual, contractMatches: actual.orientation === orientation && actual.signal === signal };
		}),
	})),
}, null, 2));
