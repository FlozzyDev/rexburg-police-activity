import { describe, expect, it } from "vitest";
import { aiConverter } from "./convert";

function fakeAi(result: ConversionResponse[]): { ai: Ai; sent: MarkdownDocument[] } {
	const sent: MarkdownDocument[] = [];
	const ai = {
		toMarkdown: async (files: MarkdownDocument[]) => {
			sent.push(...files);
			return result;
		},
	} as unknown as Ai;
	return { ai, sent };
}

const base = { id: "1", name: "report.pdf", mimeType: "application/pdf" };

describe("aiConverter", () => {
	it("sends the PDF and returns the converter's text", async () => {
		const { ai, sent } = fakeAi([{ ...base, format: "markdown", tokens: 3, data: "# report.pdf" }]);
		const pdf = new TextEncoder().encode("%PDF-1.7").buffer;
		expect(await aiConverter(ai)(pdf)).toBe("# report.pdf");
		expect(sent).toHaveLength(1);
		expect(sent[0]?.name).toBe("report.pdf");
		expect(sent[0]?.blob.type).toBe("application/pdf");
		expect(await sent[0]?.blob.text()).toBe("%PDF-1.7");
	});

	it("throws with the converter's error text", async () => {
		const { ai } = fakeAi([{ ...base, format: "error", error: "Unsupported file" }]);
		await expect(aiConverter(ai)(new ArrayBuffer(0))).rejects.toThrow("Unsupported file");
	});
});
