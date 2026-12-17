import { describe, expect, it } from "vitest";
import { isMonth, isRealDate, lastDay } from "./filters";

describe("dates", () => {
	it("knows real dates, months and a month's last day", () => {
		expect(isRealDate("2024-02-29")).toBe(true);
		expect(isRealDate("2026-02-29")).toBe(false);
		expect(isMonth("2026-12")).toBe(true);
		expect(isMonth("2026-13")).toBe(false);
		expect(lastDay("2024-02")).toBe("2024-02-29");
		expect(lastDay("2026-11")).toBe("2026-11-30");
	});
});
