/**
 * Host scroll profile — maps a terminal host onto the TUI viewport API.
 *
 * The visible transcript window is `TUI.manualViewportTop`. Hosts differ in
 * which inputs they actually deliver (SGR wheel, alt-screen forwarding, keys).
 * Aurelian already had an implicit profile; Warp is the second consumer.
 *
 * Env overrides always win when set:
 *   PI_TUI_HOST=warp|aurelian|generic
 *   PI_TUI_ALT_SCREEN=0|1
 *   PI_TUI_MOUSE_SCROLL=0|1
 */

export type HostScrollProfileId = "aurelian" | "warp" | "generic";

export interface HostScrollProfile {
	id: HostScrollProfileId;
	/** Enter DEC 1049 so hosts that only forward wheel on alt-screen will. */
	useAltScreen: boolean;
	/** Send DECSET 1000+1006 so wheel arrives as SGR 64/65. */
	enableMouseReporting: boolean;
	/**
	 * When the composer has no vertical overflow, PageUp/PageDown scroll the
	 * transcript instead of the (already fully visible) editor.
	 */
	treatUnusedPageKeysAsViewport: boolean;
}

type Env = Record<string, string | undefined>;

const HOST_IDS = new Set<string>(["aurelian", "warp", "generic"]);

function envFlag(env: Env, key: string): boolean | undefined {
	const value = env[key];
	if (value === "1") return true;
	if (value === "0") return false;
	return undefined;
}

function isAurelianHost(env: Env): boolean {
	return (
		env.AURELIAN_EMBEDDED_TERMINAL === "1" || env.AURELIAN_EVENT_BRIDGE === "1"
	);
}

export function isWarpHost(env: Env = process.env): boolean {
	const termProgram = (env.TERM_PROGRAM ?? "").toLowerCase();
	if (termProgram === "warpterminal" || termProgram === "warp") {
		return true;
	}
	return Boolean(
		env.WARP_IS_LOCAL_SHELL_SESSION ||
			env.WARP_HARNESS ||
			env.WARP_SESSION_ID ||
			env.WARP_CLI ||
			env.WARP_CLIENT_VERSION,
	);
}

function requestedHostId(env: Env): HostScrollProfileId | undefined {
	const raw = (env.PI_TUI_HOST ?? "").trim().toLowerCase();
	if (HOST_IDS.has(raw)) {
		return raw as HostScrollProfileId;
	}
	return undefined;
}

export function resolveHostScrollProfile(
	env: Env = process.env,
): HostScrollProfile {
	let id: HostScrollProfileId;
	if (isAurelianHost(env)) {
		id = "aurelian";
	} else {
		id = requestedHostId(env) ?? (isWarpHost(env) ? "warp" : "generic");
	}

	const altScreenOverride = envFlag(env, "PI_TUI_ALT_SCREEN");
	const mouseOverride = envFlag(env, "PI_TUI_MOUSE_SCROLL");

	const useAltScreen = altScreenOverride ?? id === "warp";
	const enableMouseReporting =
		mouseOverride ?? (id === "warp" || id === "aurelian");

	return {
		id,
		useAltScreen,
		enableMouseReporting,
		treatUnusedPageKeysAsViewport: id === "warp",
	};
}

export function shouldUseAlternateScreen(env: Env = process.env): boolean {
	return resolveHostScrollProfile(env).useAltScreen;
}

export function shouldEnableMouseScrollReporting(
	env: Env = process.env,
): boolean {
	return resolveHostScrollProfile(env).enableMouseReporting;
}
