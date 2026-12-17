import { DURATION, EASE_ENTER, useEntrance } from "../lib/motion";
import styles from "./SealFigure.module.css";
import { type SealGeometry, type Shares, SIDE, sealDescription, sealGeometry } from "./seal";

type Props = {
	group: string;
	count: number;
	// The count of the largest classification, which fills the square.
	largest: number;
	// Null while the reports load: the seal is drawn as its ring only.
	shares: Shares | null;
};

export function sealLabel(geometry: SealGeometry, shares: Shares | null): string {
	if (geometry.kind === "rare") return "Too few reports to draw a seal.";
	return shares ? sealDescription(shares) : "Seal loading.";
}

// A rare classification's disc needs only a strip across the middle of the square, at the same
// scale, so its words sit under it.
const RARE_BOX = `0 ${SIDE * 0.4} ${SIDE} ${SIDE * 0.2}`;

// A classification's seal: twelve petals for its months, seven ticks for its weekdays, its size
// for how many reports it has, in its group's colour.
export function Seal({ group, count, largest, shares }: Props) {
	const geometry = sealGeometry(count, largest, shares);
	const colour = `var(--data-${group})`;
	const label = sealLabel(geometry, shares);
	const ref = useEntrance<SVGSVGElement>((svg) => {
		svg.querySelectorAll("[data-petal]").forEach((petal, i) => {
			petal.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], {
				duration: DURATION.bar,
				delay: i * DURATION.stagger,
				easing: EASE_ENTER,
				fill: "backwards",
			});
		});
	});
	return (
		<figure className={styles.seal}>
			<svg
				ref={ref}
				viewBox={geometry.kind === "rare" ? RARE_BOX : `0 0 ${SIDE} ${SIDE}`}
				role="img"
				aria-label={label}
				className={styles.svg}
				style={{ color: colour }}
			>
				{geometry.kind === "rare" ? (
					<circle cx={SIDE / 2} cy={SIDE / 2} r={geometry.radius} fill="currentColor" />
				) : (
					<>
						<circle
							cx={SIDE / 2}
							cy={SIDE / 2}
							r={geometry.ring}
							fill="none"
							stroke="currentColor"
							className={styles.ring}
						/>
						{geometry.petals.map((p) => (
							<path
								key={p.month}
								d={p.path}
								fill="currentColor"
								className={styles.petal}
								data-petal=""
							/>
						))}
						{geometry.ticks.map((t) => (
							<line
								key={t.weekday}
								x1={t.x1}
								y1={t.y1}
								x2={t.x2}
								y2={t.y2}
								stroke="currentColor"
								className={styles.tick}
							/>
						))}
					</>
				)}
			</svg>
			{geometry.kind === "rare" ? (
				<figcaption className={styles.caption} aria-hidden="true">
					too few to draw
				</figcaption>
			) : null}
		</figure>
	);
}
