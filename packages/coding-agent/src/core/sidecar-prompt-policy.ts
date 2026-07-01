const EXPLICIT_SIDECAR_CONTEXT_MARKERS: readonly RegExp[] = [
	/\bsidecar\b/i,
	/\bcurrent\s+(?:browser\s+)?(?:page|article|tab|site|url|video|podcast|transcript)\b/i,
	/\bactive\s+(?:browser\s+)?(?:page|article|tab|site|url|video|podcast|transcript)\b/i,
	/\bthis\s+(?:page|article|tab|site|url|video|podcast|transcript)\b/i,
	/\bwatched\s+content\b/i,
	/\bread\s+content\b/i,
];

const AMBIGUOUS_BROWSER_CONTEXT_MARKERS: readonly RegExp[] = [
	/\bwhat\s+am\s+i\s+looking\s+at\b/i,
	/\bwhat'?s\s+going\s+on\s+here\b/i,
	/\bthoughts\s+on\s+this\??\b/i,
	/\bwhat\s+do\s+you\s+think\s+(?:of|about)\s+this\??\b/i,
	/\btake\s+a\s+look\s+at\s+this\b/i,
	/\bexplain\s+this\b/i,
	/\bcontextualize\s+this\b/i,
];

export function shouldIncludeSidecarContextForPrompt(
	userText: string,
	existingImageCount = 0,
): boolean {
	if (
		EXPLICIT_SIDECAR_CONTEXT_MARKERS.some((marker) => marker.test(userText))
	) {
		return true;
	}
	if (existingImageCount > 0) {
		return false;
	}
	return AMBIGUOUS_BROWSER_CONTEXT_MARKERS.some((marker) =>
		marker.test(userText),
	);
}
