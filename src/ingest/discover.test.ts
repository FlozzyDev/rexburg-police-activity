import { describe, expect, it } from "vitest";
import cityPage from "../../test/fixtures/city-page.html.txt?raw";
import { findReports, labelMonth, previousMonth } from "./discover";

const PAGE = "https://www.rexburg.org/o/police/page/police-activity-summary";

describe("findReports", () => {
	it("finds the 14 report links on the city page, in page order", () => {
		expect(findReports(cityPage, PAGE)).toEqual([
			{ url: "https://5il.co/3jh7b", label: "2024 Daily Activity Report" },
			{ url: "https://aptg.co/TC5Y55", label: "2025 Daily Activity Report" },
			{ url: "https://aptg.co/qpC727", label: "2026 January Daily Activity Report" },
			{ url: "https://aptg.co/7d4XSz", label: "2026 February Daily Activity Report" },
			{ url: "https://aptg.co/FkHdT5", label: "2026 March Daily Activity Report" },
			{ url: "https://aptg.co/SM_yzm", label: "2026 April Daily Activity Report" },
			{ url: "https://aptg.co/1x5dpn", label: "2026 May Daily Activity Report" },
			{ url: "https://aptg.co/QRfJmZ", label: "2026 June Daily Activity Report" },
			{ url: "https://aptg.co/d0chM4", label: "2026 July Daily Activity Report" },
			{ url: "https://aptg.co/s4VnRC", label: "2026 August Daily Activity Report" },
			{ url: "https://aptg.co/jc-cbS", label: "2026 September Daily Activity Report" },
			{ url: "https://aptg.co/D1Tl5_", label: "2026 October Daily Activity Report" },
			{ url: "https://aptg.co/LTBGZD", label: "2026 November Daily Activity Report" },
			{ url: "https://aptg.co/t9jQjh", label: "2026 December 1-15 Daily Activity Report" },
		]);
	});

	it("makes relative links absolute, reads nested text and drops repeats", () => {
		const html = `<p><a href="/files/nov.pdf"><strong>2026 November</strong>
			Daily Activity Report</a></p>
			<a class="x" href='/files/nov.pdf'>2026 November Daily Activity Report</a>
			<a href="https://aptg.co/2Tb6gb" data-mobile-app="ios"><img alt=""></a>
			<a href="https://example.test/other.pdf">Annual budget</a>
			<a href="mailto:rpd@rexburg.org">Daily Activity Report questions</a>`;
		expect(findReports(html, PAGE)).toEqual([
			{
				url: "https://www.rexburg.org/files/nov.pdf",
				label: "2026 November Daily Activity Report",
			},
		]);
	});

	it("gives an empty list for an empty or unrelated page", () => {
		expect(findReports("", PAGE)).toEqual([]);
		expect(
			findReports('<html><body><a href="/o/police">Police</a> <p>Daily Activity Report</p>', PAGE),
		).toEqual([]);
	});
});

describe("labelMonth", () => {
	it("reads the year and month a label names", () => {
		expect(labelMonth("2026 November Daily Activity Report")).toBe("2026-11");
		expect(labelMonth("2026 December 1-15 Daily Activity Report")).toBe("2026-12");
		expect(labelMonth("2026 May Daily Activity Report")).toBe("2026-05");
		expect(labelMonth("2024 Daily Activity Report")).toBeNull();
		expect(labelMonth("November Daily Activity Report")).toBeNull();
	});
});

describe("previousMonth", () => {
	it("steps back one month, across a year", () => {
		expect(previousMonth("2026-12")).toBe("2026-11");
		expect(previousMonth("2026-10")).toBe("2026-09");
		expect(previousMonth("2026-01")).toBe("2025-12");
	});
});
