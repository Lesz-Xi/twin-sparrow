import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { getAgentDir, getPackageDir } from "../config.js";
import { parseFrontmatter } from "../utils/frontmatter.js";
import {
	DEFAULT_FOCUS_MODE,
	FOCUS_MODE_LEADS,
	type FocusMode,
	isFocusMode,
} from "./focus-mode-context.js";
import { NEXT_MODE_TAG } from "./focus-mode-proposal.js";
import { WITNESS_TAG } from "./witness-line.js";

/**
 * A focus mode's doctrine: what the companion carries for a kind of work.
 * The mode sets who leads (FOCUS_MODE_LEADS, part of the routing spec); its
 * doctrine says what the other companion, the witness, checks, which
 * principles hold, which skills the mode carries, and where work goes next.
 *
 * Each mode's doctrine is a Markdown file: the package's own in
 * `doctrine/modes/<mode>.md`, replaced by Chief's
 * `~/.twin-sparrow/agent/modes/<mode>.md` when that exists and is valid.
 */
export interface FocusModeDoctrine {
	readonly mode: FocusMode;
	/** The question the witness asks of the lead's work in this mode. */
	readonly witnessDuty: string;
	/** Each principle carries where it comes from, so its authority can be checked. */
	readonly principles: readonly {
		readonly text: string;
		readonly source: string;
	}[];
	/** Skills the mode carries, each with the moment it is for. */
	readonly skills: readonly { readonly name: string; readonly when: string }[];
	/** The modes work here usually moves to next. */
	readonly next: readonly FocusMode[];
	/** The mode's doctrine in a few sentences. */
	readonly body: string;
}

export interface LoadedFocusModeDoctrine {
	readonly doctrine: FocusModeDoctrine;
	/** The file the doctrine came from. */
	readonly path: string;
	/** Why Chief's file was not used, or what was left out of it. Empty when all is well. */
	readonly problems: readonly string[];
}

/** Bounds that keep a mode's section a few hundred tokens, every turn. */
const LIMITS = {
	witnessDuty: 200,
	principleText: 240,
	principles: 5,
	skills: 4,
	body: 600,
} as const;

const KNOWN_KEYS = new Set([
	"mode",
	"witness_duty",
	"principles",
	"skills",
	"next",
]);

function text(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * A doctrine file's content for `mode`, validated. Returns the problems
 * instead of a doctrine when it cannot be used as written; keys it does not
 * know, such as `lead`, are noted and left out.
 */
export function parseFocusModeDoctrine(
	mode: FocusMode,
	content: string,
): { doctrine?: FocusModeDoctrine; problems: string[] } {
	let parsed: { frontmatter: Record<string, unknown>; body: string };
	try {
		parsed = parseFrontmatter(content);
	} catch (error) {
		return {
			problems: [
				`its front matter is not valid YAML (${error instanceof Error ? error.message : String(error)})`,
			],
		};
	}
	const { frontmatter, body } = parsed;
	const problems: string[] = [];
	const notes: string[] = [];
	if (frontmatter.mode !== mode)
		problems.push(`its mode is "${String(frontmatter.mode)}", not "${mode}"`);
	for (const key of Object.keys(frontmatter))
		if (!KNOWN_KEYS.has(key))
			notes.push(
				key === "lead"
					? "who leads is set by the routing spec (test/fixtures/companion-routing-spec.json), not here; `lead` was ignored"
					: `unknown key \`${key}\` was ignored`,
			);

	const witnessDuty = text(frontmatter.witness_duty);
	if (!witnessDuty) problems.push("`witness_duty` is missing");
	else if (witnessDuty.length > LIMITS.witnessDuty)
		problems.push(`\`witness_duty\` is over ${LIMITS.witnessDuty} characters`);

	const principles: { text: string; source: string }[] = [];
	const rawPrinciples = frontmatter.principles;
	if (!Array.isArray(rawPrinciples) || rawPrinciples.length === 0)
		problems.push("`principles` must list at least one principle");
	else if (rawPrinciples.length > LIMITS.principles)
		problems.push(`\`principles\` lists more than ${LIMITS.principles}`);
	else
		rawPrinciples.forEach((entry, index) => {
			const principle = entry as { text?: unknown; source?: unknown };
			const principleText = text(principle?.text);
			const source = text(principle?.source);
			if (!principleText || !source)
				problems.push(
					`principle ${index + 1} needs both \`text\` and \`source\``,
				);
			else if (principleText.length > LIMITS.principleText)
				problems.push(
					`principle ${index + 1} is over ${LIMITS.principleText} characters`,
				);
			else principles.push({ text: principleText, source });
		});

	const skills: { name: string; when: string }[] = [];
	const rawSkills = frontmatter.skills ?? [];
	if (!Array.isArray(rawSkills) || rawSkills.length > LIMITS.skills)
		problems.push(`\`skills\` must be a list of at most ${LIMITS.skills}`);
	else
		rawSkills.forEach((entry, index) => {
			const skill = entry as { name?: unknown; when?: unknown };
			const name = text(skill?.name);
			const when = text(skill?.when);
			if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name) || !when)
				problems.push(
					`skill ${index + 1} needs a \`name\` (lowercase, hyphens) and a \`when\``,
				);
			else skills.push({ name, when });
		});

	const rawNext = frontmatter.next ?? [];
	const next = Array.isArray(rawNext) ? rawNext.filter(isFocusMode) : [];
	if (!Array.isArray(rawNext) || next.length !== rawNext.length)
		problems.push(
			"`next` must list focus modes (craft, ship, review, reading, curious)",
		);
	if (next.includes(mode)) problems.push("`next` names the mode itself");

	const doctrineBody = body.trim();
	if (doctrineBody.length > LIMITS.body)
		problems.push(`the doctrine text is over ${LIMITS.body} characters`);

	if (problems.length > 0 || !witnessDuty)
		return { problems: [...problems, ...notes] };
	return {
		doctrine: {
			mode,
			witnessDuty,
			principles,
			skills,
			next,
			body: doctrineBody,
		},
		problems: notes,
	};
}

function tildify(path: string): string {
	const home = homedir();
	return path.startsWith(home) ? `~${path.slice(home.length)}` : path;
}

/**
 * The doctrine for `mode`: Chief's file in `<agentDir>/modes/` when it exists
 * and is valid, otherwise the package's own. Read on every call, so an edit
 * holds from the next turn. With `knownSkills`, skills that are not installed
 * are left out and named in the problems.
 */
export function loadFocusModeDoctrine(
	mode: FocusMode = DEFAULT_FOCUS_MODE,
	options: {
		agentDir?: string;
		packageDir?: string;
		knownSkills?: ReadonlySet<string>;
	} = {},
): LoadedFocusModeDoctrine {
	const builtInPath = join(
		options.packageDir ?? getPackageDir(),
		"doctrine",
		"modes",
		`${mode}.md`,
	);
	const chiefPath = join(
		options.agentDir ?? getAgentDir(),
		"modes",
		`${mode}.md`,
	);
	const problems: string[] = [];
	let loaded: { doctrine: FocusModeDoctrine; path: string } | undefined;

	if (existsSync(chiefPath)) {
		let result: ReturnType<typeof parseFocusModeDoctrine>;
		try {
			result = parseFocusModeDoctrine(mode, readFileSync(chiefPath, "utf8"));
		} catch (error) {
			result = {
				problems: [error instanceof Error ? error.message : String(error)],
			};
		}
		if (result.doctrine)
			loaded = { doctrine: result.doctrine, path: chiefPath };
		for (const problem of result.problems)
			problems.push(`${tildify(chiefPath)}: ${problem}`);
		if (!result.doctrine)
			problems.push(`using the built-in ${mode} doctrine instead`);
	}

	if (!loaded) {
		let result: ReturnType<typeof parseFocusModeDoctrine>;
		try {
			result = parseFocusModeDoctrine(mode, readFileSync(builtInPath, "utf8"));
		} catch (error) {
			result = {
				problems: [error instanceof Error ? error.message : String(error)],
			};
		}
		// The prompt is built every turn: a missing or broken built-in file
		// costs the mode its doctrine, never the turn.
		loaded = {
			doctrine: result.doctrine ?? {
				mode,
				witnessDuty: "Is this still the right move?",
				principles: [],
				skills: [],
				next: [],
				body: "",
			},
			path: builtInPath,
		};
		if (!result.doctrine)
			problems.push(
				`the built-in ${mode} doctrine (${tildify(builtInPath)}) could not be used: ${result.problems.join("; ")}`,
			);
	}

	const { knownSkills } = options;
	if (!knownSkills) return { ...loaded, problems };
	const missing = loaded.doctrine.skills.filter(
		(skill) => !knownSkills.has(skill.name),
	);
	for (const skill of missing)
		problems.push(
			`${tildify(loaded.path)}: skill \`${skill.name}\` is not installed and was left out`,
		);
	return {
		doctrine: {
			...loaded.doctrine,
			skills: loaded.doctrine.skills.filter((skill) =>
				knownSkills.has(skill.name),
			),
		},
		path: loaded.path,
		problems,
	};
}

const NAMES = { solaris: "Solaris", atoman: "Atoman" } as const;

/**
 * What a companion asks when it witnesses a turn its mode would have it lead
 * (the mode's doctrine names the witness duty for the mode's usual witness):
 * "Solaris seeks the right shape before movement. Atoman seeks the right move
 * once the shape is clear." (APPEND_SYSTEM.md)
 */
/**
 * What the witness asks after a long run of one lead (every 10th turn in a
 * row), in APPEND_SYSTEM.md's own words: Solaris checks Atoman's pace, Atoman
 * checks that Solaris's space is still moving.
 */
const STREAK_CHECK_INS = {
	atoman: "Pace okay? Want us to soften the edge for a minute?",
	solaris:
		"Would you like to keep exploring, or switch to a concrete next step?",
} as const;

export const WITNESS_DUTIES = {
	solaris: "Is this still the right thing, and what will it cost?",
	atoman: "What is the next move, and how would we check it?",
} as const;

/**
 * The focus mode as the system prompt carries it every turn: this turn's
 * relation (who leads, who witnesses and what it asks, and when the witness
 * may speak), then the mode's doctrine, principles, skills and next modes.
 * `turnLead` is the companion the session gave this turn; without it, the
 * mode's own lead.
 */
export function formatFocusModePromptSection(
	loaded: LoadedFocusModeDoctrine,
	turnLead?: "solaris" | "atoman" | "blended",
	options: {
		/** How many turns in a row this turn's lead has led, this one included. */
		streak?: number;
	} = {},
): string {
	const { doctrine } = loaded;
	const modeLead = FOCUS_MODE_LEADS[doctrine.mode];
	const lines = [`# Focus Mode: ${doctrine.mode}`];
	if (turnLead === "blended") {
		lines.push(
			"This turn is shared: Solaris and Atoman answer together, so it has no witness.",
		);
	} else {
		const lead = turnLead ?? modeLead;
		const witness = lead === "solaris" ? "atoman" : "solaris";
		const duty =
			lead === modeLead ? doctrine.witnessDuty : WITNESS_DUTIES[witness];
		const usually =
			lead === modeLead
				? ""
				: ` (${doctrine.mode} is usually ${NAMES[modeLead]}'s)`;
		lines.push(
			`${NAMES[lead]} leads this turn${usually}. ${NAMES[witness]} is the witness and asks: ${duty}`,
			`The witness speaks only when that check changes or sharpens the answer: then end the reply with one line, ${WITNESS_TAG.open}what the check found, in one sentence${WITNESS_TAG.close}. Most turns need none; never pad one or narrate the check.`,
		);
	}
	if (doctrine.body) lines.push(doctrine.body);
	if (doctrine.principles.length > 0)
		lines.push(
			"Principles:",
			...doctrine.principles.map((principle) => `- ${principle.text}`),
		);
	if (doctrine.skills.length > 0)
		lines.push(
			"Skills this mode carries (read the skill's file, listed in available_skills, when its moment comes):",
			...doctrine.skills.map((skill) => `- ${skill.name}: ${skill.when}`),
		);
	if (doctrine.next.length > 0)
		lines.push(
			`Work here usually moves next to: ${doctrine.next.join(", ")}. When this mode's work is done and the next is clear, end the reply with ${NEXT_MODE_TAG.open}MODE${NEXT_MODE_TAG.close}, MODE one of those; Chief confirms it, so never mention it in prose.`,
		);
	const streak = options.streak ?? 0;
	if (turnLead !== "blended" && streak >= 10 && streak % 10 === 0) {
		const lead = turnLead ?? modeLead;
		const witness = lead === "solaris" ? "atoman" : "solaris";
		lines.push(
			`${NAMES[lead]} has led ${streak} turns in a row: before answering, ${NAMES[witness]} asks Chief in one line: "${STREAK_CHECK_INS[lead]}"`,
		);
	}
	lines.push(
		"This guides the turn; Chief's explicit intent and the hard safety and source-grounding rules come first.",
	);
	return lines.join("\n");
}
