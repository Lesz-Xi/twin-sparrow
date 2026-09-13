import { spawnSync } from "node:child_process";

export type SystemAppearance = "light" | "dark";

/** Read local appearance only; bounded and never invoked during rendering. */
export function detectSystemAppearance(
	platform: NodeJS.Platform = process.platform,
): SystemAppearance {
	if (platform === "darwin") {
		const result = spawnSync(
			"/usr/bin/defaults",
			["read", "-g", "AppleInterfaceStyle"],
			{
				encoding: "utf8",
				timeout: 300,
				maxBuffer: 4096,
			},
		);
		if (!result.error && result.status === 0) {
			const value = result.stdout.trim().toLowerCase();
			if (value === "dark" || value === "light") return value;
		}
		// macOS represents light appearance by omitting AppleInterfaceStyle.
		if (
			!result.error &&
			result.status === 1 &&
			result.stderr.includes("does not exist")
		) {
			return "light";
		}
	}
	return appearanceFromColorFgBg(process.env.COLORFGBG) ?? "dark";
}

/** COLORFGBG may include a middle default-color field; the last is background. */
export function appearanceFromColorFgBg(
	value: string | undefined,
): SystemAppearance | undefined {
	const parts = value?.split(";");
	if (!parts || parts.length < 2) return undefined;
	const background = parts.at(-1)?.trim() ?? "";
	if (!/^\d+$/.test(background)) return undefined;
	const index = Number(background);
	if (index < 0 || index > 255) return undefined;
	// xterm palette luminance, not the incorrect "all indices >= 8 are light" rule.
	const base = [
		0, 38, 75, 113, 15, 53, 90, 192, 128, 76, 150, 226, 29, 105, 179, 255,
	];
	let luminance: number;
	if (index < 16) luminance = base[index] ?? 0;
	else if (index >= 232) luminance = 8 + (index - 232) * 10;
	else {
		const cube = index - 16;
		const levels = [0, 95, 135, 175, 215, 255];
		luminance =
			(levels[Math.floor(cube / 36)] ?? 0) * 0.299 +
			(levels[Math.floor(cube / 6) % 6] ?? 0) * 0.587 +
			(levels[cube % 6] ?? 0) * 0.114;
	}
	return luminance >= 128 ? "light" : "dark";
}
