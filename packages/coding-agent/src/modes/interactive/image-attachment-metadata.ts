export interface ImageAttachmentMetadataItem {
	label: string;
	readablePath: string;
	size: number;
	dimensionNote?: string;
}

export function formatImageAttachmentSize(size: number): string {
	if (!Number.isFinite(size) || size < 0) return "unknown size";
	if (size < 1024) return `${Math.round(size)} B`;
	const kib = size / 1024;
	if (kib < 1024) return `${Math.round(kib)} KB`;
	const mib = kib / 1024;
	return `${mib >= 10 ? Math.round(mib).toString() : mib.toFixed(1)} MB`;
}

export function formatImageAttachmentMetadataSuffix(
	attachments: readonly ImageAttachmentMetadataItem[],
): string {
	if (attachments.length === 0) return "";
	const lines = attachments.flatMap((attachment) => {
		const header = `◫ ${attachment.label} · image · ${formatImageAttachmentSize(attachment.size)}`;
		const metadata = `  readable_path: ${attachment.readablePath}`;
		return attachment.dimensionNote
			? [header, metadata, `  ${attachment.dimensionNote}`]
			: [header, metadata];
	});
	return `\n\n[Attached files]\n${lines.join("\n")}`;
}
