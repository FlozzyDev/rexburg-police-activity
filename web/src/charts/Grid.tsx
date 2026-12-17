import axes from "./axes.module.css";
import { formatTick, textWidth } from "./scales";

type Props = { ticks: number[]; y: (value: number) => number; width: number };

// Fine gridlines with their values written just above them; zero is the 2px ink baseline, drawn
// last so it lies over the marks' feet.
export function YGrid({ ticks, y, width }: Props) {
	const top = ticks[ticks.length - 1] ?? 0;
	return ticks
		.filter((t) => t !== 0)
		.map((t) => (
			<g key={t} transform={`translate(0,${y(t)})`}>
				<line className={axes.grid} x2={width} />
				<text className={axes.tick} dy={-6}>
					{formatTick(t, top)}
				</text>
			</g>
		));
}

export function Baseline({ y, width }: { y: number; width: number }) {
	return <line className={axes.baseline} x1={0} x2={width} y1={y} y2={y} />;
}

// The space left of the data for the gridline values, so no mark runs under them.
export function axisRoom(ticks: number[]): number {
	const top = ticks[ticks.length - 1] ?? 0;
	return Math.ceil(textWidth(formatTick(top, top))) + 8;
}
