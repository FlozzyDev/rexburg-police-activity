import type { DayCount, GroupCount, MonthCount, WeekdayCount } from "../../../src/api/types";
import { BarList } from "../charts/BarList";
import { Columns } from "../charts/Columns";
import { classificationBars, dayColumns, groupBars, weekdayColumns } from "../charts/items";
import { ShareBar } from "../charts/ShareBar";
import { TimeSeries } from "../charts/TimeSeries";
import { UnitSquares } from "../charts/UnitSquares";
import { Section } from "../components/Section";
import styles from "./StyleGuideCharts.module.css";

const SOURCE = "Source: Rexburg Police Department daily activity reports.";

const COUNTS_2024 = [318, 296, 334, 341, 362, 351, 377, 369, 402, 388, 342, 327];
const COUNTS_2026 = [352, 313, 347, 366, 391, 374, 398, 412, 405, 381, 356, 184];

// Shaped like OverviewResponse.byMonth: 2025 was never published, December 2026 runs to the 15th.
const BY_MONTH: { month: string; count: number | null }[] = [
	...COUNTS_2024.map((count, i) => ({ month: `2024-${String(i + 1).padStart(2, "0")}`, count })),
	...COUNTS_2024.map((_, i) => ({ month: `2025-${String(i + 1).padStart(2, "0")}`, count: null })),
	...COUNTS_2026.map((count, i) => ({ month: `2026-${String(i + 1).padStart(2, "0")}`, count })),
];

const SHORT: MonthCount[] = COUNTS_2026.slice(0, 11).map((count, i) => ({
	month: `2026-${String(i + 1).padStart(2, "0")}`,
	count,
}));

// Starts in December, the case whose year labels once ran into each other.
const FROM_DECEMBER: MonthCount[] = [
	{ month: "2023-12", count: 301 },
	...COUNTS_2024.slice(0, 11).map((count, i) => ({
		month: `2024-${String(i + 1).padStart(2, "0")}`,
		count,
	})),
];

const PEOPLE = [
	{ key: "ASSAULT", label: "ASSAULT", value: 9, group: "people" },
	{ key: "BATTERY", label: "BATTERY", value: 6, group: "people" },
	{ key: "HARASSMENT", label: "HARASSMENT", value: 4, group: "people" },
	{ key: "ROBBERY", label: "ROBBERY", value: 1, group: "people" },
];

const BY_GROUP: GroupCount[] = [
	{ group: "service", count: 1849 },
	{ group: "traffic", count: 712 },
	{ group: "property", count: 538 },
	{ group: "disturbances", count: 421 },
	{ group: "welfare", count: 163 },
	{ group: "people", count: 94 },
	{ group: "other", count: 264 },
];
const GROUP_TOTAL = BY_GROUP.reduce((sum, g) => sum + g.count, 0);

const BY_WEEKDAY: WeekdayCount[] = [
	{ weekday: 0, count: 402 },
	{ weekday: 1, count: 611 },
	{ weekday: 2, count: 634 },
	{ weekday: 3, count: 598 },
	{ weekday: 4, count: 622 },
	{ weekday: 5, count: 655 },
	{ weekday: 6, count: 519 },
];

const DAILY = [
	14, 12, 9, 13, 17, 11, 8, 12, 15, 13, 10, 16, 19, 12, 7, 11, 13, 12, 14, 18, 16, 10, 9, 12, 6, 8,
	11, 13, 15, 14,
];
const BY_DAY: DayCount[] = DAILY.map((count, i) => ({
	date: `2026-11-${String(i + 1).padStart(2, "0")}`,
	count,
}));

export function StyleGuideCharts() {
	return (
		<Section
			heading="Charts"
			note="Our own SVG, unboxed on the paper: thick bars with the figure at the end, 2.5px ink lines with square markers, 2px baselines, one square per report for small counts. The unpublished year is a hatched band. Every chart has a title, a source and a table view."
		>
			<div className={styles.charts}>
				<TimeSeries
					title="Reports each month"
					subtitle="January 2024 to 15 December 2026"
					source={SOURCE}
					points={BY_MONTH}
					partialThrough="2026-12-15"
				/>
				<TimeSeries
					title="Reports each month in 2026"
					subtitle="Whole months only, January to November"
					source={SOURCE}
					points={SHORT}
				/>
				<TimeSeries
					title="Reports each month, from December"
					subtitle="December 2023 to November 2024"
					source={SOURCE}
					points={FROM_DECEMBER}
				/>
				<UnitSquares
					title="Offenses against people in November 2026"
					subtitle="One square for each report"
					source={SOURCE}
					items={PEOPLE}
					colour="group"
				/>
				<BarList
					title="Reports by group"
					subtitle="The twelve latest months with reports"
					source={SOURCE}
					items={groupBars(BY_GROUP)}
					total={GROUP_TOTAL}
					colour="group"
				/>
				<BarList
					title="Most frequent classifications"
					subtitle="Each bar wears the color of its group"
					source={SOURCE}
					items={classificationBars([
						{ classification: "PUBLIC SERVICE", group: "service", count: 1184 },
						{ classification: "TRAFFIC ACCIDENT", group: "traffic", count: 412 },
						{ classification: "AGENCY ASSIST", group: "service", count: 389 },
						{ classification: "THEFT", group: "property", count: 301 },
						{ classification: "FAMILY DISTURBANCE", group: "disturbances", count: 158 },
					])}
					colour="group"
				/>
				<ShareBar
					title="How the reports divide into groups"
					subtitle="The twelve latest months with reports"
					source={SOURCE}
					parts={BY_GROUP}
				/>
				<Columns
					title="Reports by day of the week"
					subtitle="All reports"
					source={SOURCE}
					items={weekdayColumns(BY_WEEKDAY)}
					nameHeading="Day"
				/>
				<Columns
					title="Reports each day in November 2026"
					source={SOURCE}
					items={dayColumns(BY_DAY)}
					nameHeading="Date"
				/>
				<BarList
					title="Reports matching “bicycle”"
					source={SOURCE}
					items={[]}
					colour="ink"
					empty="No reports match these filters."
				/>
			</div>
		</Section>
	);
}
