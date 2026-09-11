const selectVoice = (voices, language) => {
	const normalizedLanguage = language.toLowerCase();
	const languageRoot = normalizedLanguage.split("-")[0] ?? normalizedLanguage;
	return (
		voices.find(
			(voice) =>
				voice.localService && voice.lang.toLowerCase() === normalizedLanguage,
		) ??
		voices.find(
			(voice) =>
				voice.localService &&
				voice.lang.toLowerCase().startsWith(`${languageRoot}-`),
		) ??
		voices.find((voice) => voice.lang.toLowerCase() === normalizedLanguage) ??
		voices.find((voice) =>
			voice.lang.toLowerCase().startsWith(`${languageRoot}-`),
		) ??
		voices.find((voice) => voice.default)
	);
};

export const createBrowserSpeechEngine = (scope) => {
	const synthesis = scope.speechSynthesis;
	const Utterance = scope.SpeechSynthesisUtterance;
	const available = synthesis !== undefined && typeof Utterance === "function";
	let activeUtterance;

	return {
		id: "browser-speech-synthesis",
		available,
		speak(request) {
			if (!available) {
				throw new Error("Browser speech synthesis is unavailable.");
			}
			const utterance = new Utterance(request.text);
			utterance.lang = request.language ?? "en-US";
			utterance.rate = request.rate ?? 0.92;
			utterance.pitch = request.pitch ?? 0.96;
			utterance.volume = request.volume ?? 1;
			const voice = selectVoice(synthesis.getVoices(), utterance.lang);
			if (voice !== undefined) {
				utterance.voice = voice;
			}
			utterance.addEventListener(
				"start",
				() => {
					request.onStart();
				},
				{ once: true },
			);
			utterance.addEventListener(
				"end",
				() => {
					if (activeUtterance === utterance) {
						activeUtterance = undefined;
					}
					request.onEnd();
				},
				{ once: true },
			);
			utterance.addEventListener(
				"error",
				(event) => {
					if (activeUtterance === utterance) {
						activeUtterance = undefined;
					}
					const errorCode = event.error ?? "unknown";
					const error = new Error(
						`Browser speech synthesis error: ${errorCode}.`,
					);
					error.name = `SpeechSynthesisError:${errorCode}`;
					request.onError(error);
				},
				{ once: true },
			);
			activeUtterance = utterance;
			synthesis.speak(utterance);
		},
		cancel() {
			synthesis?.cancel();
			activeUtterance = undefined;
		},
	};
};
