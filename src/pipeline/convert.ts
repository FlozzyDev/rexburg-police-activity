export function aiConverter(ai: Ai): (pdf: ArrayBuffer) => Promise<string> {
	return async (pdf) => {
		const [result] = await ai.toMarkdown([
			{ name: "report.pdf", blob: new Blob([pdf], { type: "application/pdf" }) },
		]);
		if (!result) throw new Error("The converter returned no result");
		if (result.format === "error") throw new Error(result.error);
		return result.data;
	};
}
