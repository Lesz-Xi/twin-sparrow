import type {
	AnaContextItem,
	AnaIsoTimestamp,
	AnaSourceRead,
} from "@twin-sparrow/agent";

export interface AnaSourceReadInput {
	readonly context: AnaContextItem;
	readonly readAt: AnaIsoTimestamp;
}

export interface AnaSourceReader {
	read(input: AnaSourceReadInput): AnaSourceRead;
}

export class PreviewAnaSourceReader implements AnaSourceReader {
	read(input: AnaSourceReadInput): AnaSourceRead {
		const extractedText = input.context.preview.trim();
		if (extractedText.length === 0) {
			return {
				contextId: input.context.id,
				status: "failed",
				failureReason:
					"Context preview is empty; no source text is available to read.",
				readAt: input.readAt,
			};
		}

		if (input.context.kind === "url" && input.context.sourceUrl === undefined) {
			return {
				contextId: input.context.id,
				status: "failed",
				failureReason: "URL context is missing sourceUrl.",
				readAt: input.readAt,
			};
		}

		return {
			contextId: input.context.id,
			status: input.context.kind === "url" ? "retrieved" : "read",
			extractedText,
			sourceTitle: input.context.title,
			readAt: input.readAt,
		};
	}
}

export function applyAnaSourceRead(
	context: AnaContextItem,
	read: AnaSourceRead,
): AnaContextItem {
	if (read.contextId !== context.id) {
		throw new Error("Source read does not belong to context item");
	}

	return {
		...context,
		preview: read.extractedText ?? context.preview,
		status: read.status,
		updatedAt: read.readAt,
		failureReason: read.failureReason,
	};
}
