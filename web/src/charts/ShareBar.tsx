import type { GroupCount } from "../../../src/api/types";
import { formatNumber, formatPercent, reports } from "../lib/format";
import { groupInfo, inGroupOrder } from "../lib/groups";
import { DURATION, staggered, useEntrance } from "../lib/motion";
import axes from "./axes.module.css";
import { ChartFrame, type FrameText, type TableView } from "./ChartFrame";
import { Tooltip, useTooltip, useWidth } from "./interaction";
import styles from "./ShareBar.module.css";
import { segmentLayout, textFits } from "./scales";

type Props = FrameText & { parts: GroupCount[] };

const LABELS = 40;
const BAR = 32;

export function shareBarTable(parts: readonly GroupCount[]): TableView<GroupCount> {
	const total = parts.reduce((sum, p) => sum + p.count, 0);
	return {
		rows: inGroupOrder(parts),
		rowKey: (r) => r.group,
		columns: [
			{ key: "group", label: "Group", cell: (r) => groupInfo(r.group).name },
			{ key: "count", label: "Reports", numeric: true, cell: (r) => formatNumber(r.count) },
			{
				key: "share",
				label: "Share",
				numeric: true,
				cell: (r) => (total > 0 ? formatPercent(r.count / total) : "0%"),
			},
		],
	};
}

// Each part in the fixed group order, with its place on the bar and whether its name fits above it.
export function shareLayout(parts: readonly GroupCount[], width: number) {
	const ordered = inGroupOrder(parts);
	const total = ordered.reduce((sum, p) => sum + p.count, 0);
	const segments = segmentLayout(
		ordered.map((p) => p.count),
		width,
	);
	return segments.map((s) => {
		const part = ordered[s.index] as GroupCount;
		const group = groupInfo(part.group);
		const share = formatPercent(part.count / total);
		return { ...s, part, group, share, labelled: textFits(group.name, s.width, 4) };
	});
}

export function ShareBar({ parts, ...frame }: Props) {
	const [ref, width] = useWidth<HTMLDivElement>();
	const tip = useTooltip(ref);
	const laid = shareLayout(parts, width);
	const rest = laid.filter((s) => !s.labelled);
	const labels = rest.length < laid.length ? LABELS : 0;
	const svgRef = useEntrance<SVGSVGElement>((svg) =>
		staggered(
			svg.querySelectorAll("[data-bar]"),
			[{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
			{ duration: DURATION.bar, stagger: DURATION.stagger },
		),
	);
	const summary = `${frame.title}. ${laid.map((s) => `${s.group.name} ${s.share}`).join(", ")}.`;

	return (
		<ChartFrame {...frame} table={shareBarTable(parts)}>
			<div ref={ref} className={axes.plot}>
				<svg
					ref={svgRef}
					className={tip.active ? `${axes.svg} ${styles.dimmed}` : axes.svg}
					width={width}
					height={labels + BAR}
				>
					<title>{summary}</title>
					<g>
						{laid.map((s) => {
							const count = reports(s.part.count);
							const active = tip.active === s.group.id;
							return (
								<g
									key={s.group.id}
									className={active ? `${styles.part} ${styles.active}` : styles.part}
									{...tip.mark(
										s.group.id,
										{ value: s.share, label: `${s.group.name}, ${count}`, color: s.group.color },
										`${s.group.name}: ${s.share}, ${count}`,
									)}
								>
									{s.labelled ? (
										<>
											<text className={axes.label} x={s.x} y={14}>
												{s.share}
											</text>
											<text className={axes.tick} x={s.x} y={30}>
												{s.group.name}
											</text>
										</>
									) : null}
									<rect
										className={styles.segment}
										data-bar=""
										x={s.x}
										y={labels}
										width={s.width}
										height={BAR}
										rx={2}
										style={{ fill: s.group.color }}
									/>
								</g>
							);
						})}
					</g>
				</svg>
				<Tooltip shown={tip.shown} />
			</div>
			{rest.length > 0 ? (
				<ul className={styles.legend} aria-label="Groups too small to name on the bar">
					{rest.map((s) => (
						<li key={s.group.id}>
							<span className={styles.swatch} style={{ background: s.group.color }} />
							{s.group.name} <span className={styles.share}>{s.share}</span>
						</li>
					))}
				</ul>
			) : null}
		</ChartFrame>
	);
}
