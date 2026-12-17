import type {
	ClassificationCount,
	DayCount,
	GroupCount,
	WeekdayCount,
} from "../../../src/api/types";
import { formatDate } from "../lib/format";
import { groupInfo } from "../lib/groups";
import type { BarItem } from "./BarList";
import type { ColumnItem } from "./Columns";

export const WEEKDAYS = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
];

export function groupBars(byGroup: readonly GroupCount[]): BarItem[] {
	return byGroup.map((g) => ({
		key: g.group,
		label: groupInfo(g.group).name,
		value: g.count,
		group: g.group,
	}));
}

export function classificationBars(rows: readonly ClassificationCount[]): BarItem[] {
	return rows.map((r) => ({
		key: r.classification,
		label: r.classification === "" ? "No classification" : r.classification,
		value: r.count,
		group: r.group,
	}));
}

// Sunday first, every day present even when the API leaves one out.
export function weekdayColumns(byWeekday: readonly WeekdayCount[]): ColumnItem[] {
	return WEEKDAYS.map((name, weekday) => ({
		key: name,
		label: name.slice(0, 3),
		name,
		value: byWeekday.find((w) => w.weekday === weekday)?.count ?? 0,
	}));
}

export function dayColumns(byDay: readonly DayCount[]): ColumnItem[] {
	return byDay.map((d) => ({
		key: d.date,
		label: String(Number(d.date.slice(8, 10))),
		name: formatDate(d.date),
		value: d.count,
	}));
}
