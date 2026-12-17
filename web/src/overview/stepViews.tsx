import type { ReactNode } from "react";
import type { GroupCount, MonthResponse, OverviewResponse } from "../../../src/api/types";
import { type BarItem, BarList, barListTable } from "../charts/BarList";
import type { TableView } from "../charts/ChartFrame";
import { Columns, columnsTable } from "../charts/Columns";
import { groupBars, weekdayColumns } from "../charts/items";
import { TimeSeries, timeSeriesTable } from "../charts/TimeSeries";
import { DataTable } from "../components/DataTable";
import { dayAndMonth } from "../lib/format";
import { periodHeading } from "../lib/month-sentences";
import { monthSpan } from "../lib/sentences";
import type { Step } from "./steps";

export const SOURCE = "Source: Rexburg Police Department daily activity reports.";

export type StepView = { chart: ReactNode; table: ReactNode };

function view<Row>(title: string, chart: ReactNode, table: TableView<Row>): StepView {
	return { chart, table: <DataTable caption={title} {...table} /> };
}

function byMonth(o: OverviewResponse): StepView {
	const last = o.byMonth.at(-1)?.month;
	const first = o.byMonth[0]?.month;
	const through = o.currentMonth?.month === last ? o.currentMonth?.through : undefined;
	const title = "Reports each month";
	return view(
		title,
		<TimeSeries
			title={title}
			subtitle={first && last ? monthSpan(first, last) : undefined}
			source={SOURCE}
			points={o.byMonth}
			partialThrough={through}
		/>,
		timeSeriesTable(o.byMonth, through),
	);
}

function soFar(o: OverviewResponse, month: MonthResponse | null): StepView {
	const current = o.currentMonth;
	const before = month?.month === current?.month ? month?.previousMonth : null;
	if (!current || !before) return byMonth(o);
	const items: BarItem[] = [
		{ key: current.month, label: `1 to ${dayAndMonth(current.through)}`, value: current.count },
		{
			key: before.month,
			label: periodHeading(before.month, current.month, before.throughDay),
			value: before.total,
		},
	];
	const title = "This month so far and the same days of the month before";
	return view(
		title,
		<BarList title={title} source={SOURCE} items={items} colour="ink" />,
		barListTable(items, "ink"),
	);
}

// The figures a step's marks show, as an SVG chart and as a table, from the published counts.
export function stepView(
	step: Step,
	o: OverviewResponse,
	groups: readonly GroupCount[] | null,
	month: MonthResponse | null,
): StepView {
	switch (step.id) {
		case "groups": {
			if (!groups) return byMonth(o);
			const items = groupBars(groups);
			const total = groups.reduce((sum, g) => sum + g.count, 0);
			const title = "Reports by group";
			return view(
				title,
				<BarList title={title} source={SOURCE} items={items} total={total} colour="group" />,
				barListTable(items, "group", total),
			);
		}
		case "week": {
			const items = weekdayColumns(o.byWeekday);
			const title = "Reports by day of the week";
			return view(
				title,
				<Columns title={title} source={SOURCE} items={items} nameHeading="Day" />,
				columnsTable(items, "Day"),
			);
		}
		case "soFar":
			return soFar(o, month);
		default:
			return byMonth(o);
	}
}

// One step's figures as a chart or a table; the Introduction loads this module only when a
// reader asks for either, so the chart code is not in the home page's first load.
export function StepFigure({
	step,
	o,
	groups,
	month,
	as,
}: {
	step: Step;
	o: OverviewResponse;
	groups: readonly GroupCount[] | null;
	month: MonthResponse | null;
	as: "chart" | "table";
}) {
	const view = stepView(step, o, groups, month);
	return <>{as === "chart" ? view.chart : view.table}</>;
}
