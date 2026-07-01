import type { HindsightRecord } from "./sandbox-manager.js";

export class HindsightBuffer {
	private records: HindsightRecord[] = [];
	private readonly maxSize: number = 5;

	addRecord(record: HindsightRecord): void {
		this.records.unshift(record);
		if (this.records.length > this.maxSize) {
			this.records.pop();
		}
	}

	getRecords(): HindsightRecord[] {
		return [...this.records];
	}

	clear(): void {
		this.records = [];
	}

	/**
	 * Formats the buffer as a "Negative Space" prompt segment.
	 */
	formatForPrompt(): string {
		if (this.records.length === 0) return "";

		let output = "\n### Hindsight Buffer (Avoid these failed paths):\n";
		for (const [index, record] of this.records.entries()) {
			output += `\n[Failure #${index + 1}]\n`;
			output += `- Attempted: ${record.proposedChanges}\n`;

			// Keep top 5 lines for better type-error visibility
			const lines = record.errorTrace.split("\n").slice(0, 5);
			const trace = lines.join("\n").trim();
			output += `- Result:\n\`\`\`\n${trace}${record.errorTrace.split("\n").length > 5 ? "\n..." : ""}\n\`\`\`\n`;
		}
		return output;
	}
}
