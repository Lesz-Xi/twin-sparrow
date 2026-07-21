export interface ElevenLabsSynthesisOptions {
	apiKey?: string;
	voiceId?: string;
	modelId?: string;
	outputFormat?: string;
	baseUrl?: string;
}

export interface ElevenLabsAudioResult {
	base64: string;
	mimeType: string;
	voiceId: string;
}

const DEFAULT_BASE_URL = "https://api.elevenlabs.io";
const DEFAULT_OUTPUT_FORMAT = "mp3_44100_128";
const DEFAULT_MIME_TYPE = "audio/mpeg";

function getRequiredApiKey(explicitApiKey: string | undefined): string {
	const apiKey = explicitApiKey ?? process.env.ELEVENLABS_API_KEY;
	if (!apiKey) {
		throw new Error("ELEVENLABS_API_KEY is required for audio synthesis");
	}
	return apiKey;
}

function getRequiredVoiceId(explicitVoiceId: string | undefined): string {
	const voiceId = explicitVoiceId ?? process.env.ELEVENLABS_VOICE_ID;
	if (!voiceId) {
		throw new Error(
			"ElevenLabs voiceId is required. Pass audio.voiceId or set ELEVENLABS_VOICE_ID.",
		);
	}
	return voiceId;
}

function resolveMimeType(outputFormat: string): string {
	if (outputFormat.startsWith("pcm_")) {
		return "audio/pcm";
	}
	if (outputFormat.startsWith("ulaw_")) {
		return "audio/basic";
	}
	return DEFAULT_MIME_TYPE;
}

export async function synthesizeWithElevenLabs(
	text: string,
	options: ElevenLabsSynthesisOptions = {},
): Promise<ElevenLabsAudioResult> {
	const normalizedText = text.trim();
	if (!normalizedText) {
		throw new Error("Cannot synthesize empty assistant text");
	}

	const apiKey = getRequiredApiKey(options.apiKey);
	const voiceId = getRequiredVoiceId(options.voiceId);
	const outputFormat = options.outputFormat ?? DEFAULT_OUTPUT_FORMAT;
	const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;

	const response = await fetch(`${baseUrl}/v1/text-to-speech/${voiceId}`, {
		method: "POST",
		headers: {
			"xi-api-key": apiKey,
			"Content-Type": "application/json",
			Accept: "audio/mpeg",
		},
		body: JSON.stringify({
			text: normalizedText,
			model_id: options.modelId,
			output_format: outputFormat,
		}),
	});

	if (!response.ok) {
		const errorText = await response.text();
		throw new Error(
			`ElevenLabs synthesis failed (${response.status}): ${errorText}`,
		);
	}

	const audioBuffer = Buffer.from(await response.arrayBuffer());
	return {
		base64: audioBuffer.toString("base64"),
		mimeType: resolveMimeType(outputFormat),
		voiceId,
	};
}
