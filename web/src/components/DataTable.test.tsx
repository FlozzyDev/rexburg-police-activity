import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DataTable } from "./DataTable";

afterEach(cleanup);

type Row = { name: string; count: number };

describe("DataTable", () => {
	it("names every part of the table by role, so a stylesheet that changes display cannot unmake it", () => {
		const { container } = render(
			<DataTable<Row>
				caption="Reports by day"
				columns={[
					{ key: "name", label: "Day", cell: (r) => r.name },
					{ key: "count", label: "Reports", numeric: true, cell: (r) => r.count },
				]}
				rows={[
					{ name: "Mon", count: 3 },
					{ name: "Tue", count: 5 },
				]}
				rowKey={(r) => r.name}
			/>,
		);
		const role = (selector: string) =>
			[...container.querySelectorAll(selector)].map((e) => e.getAttribute("role"));
		expect(role("table")).toEqual(["table"]);
		expect(role("thead, tbody")).toEqual(["rowgroup", "rowgroup"]);
		expect(role("tr")).toEqual(["row", "row", "row"]);
		expect(role("th")).toEqual(["columnheader", "columnheader"]);
		expect(role("td")).toEqual(["cell", "cell", "cell", "cell"]);
	});
});
