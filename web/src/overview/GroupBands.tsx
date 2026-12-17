import { Link } from "react-router";
import { Band } from "../components/Band";
import { BigFigure } from "../components/BigFigure";
import { Headline } from "../components/Headline";
import { useSharedName } from "../components/TransitionRouter";
import { classificationName, groupAnchor, guideLink } from "../lib/anchors";
import { filterQuery } from "../lib/filters-url";
import { formatNumber } from "../lib/format";
import { groupBox, groupShared, sharedStyle } from "../lib/shared-elements";
import type { BandData } from "./figures";
import styles from "./GroupBands.module.css";
import { Trend } from "./Trend";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function GroupBand({ band, failed }: { band: BandData; failed: boolean }) {
	const headline = `group-${band.id}-name`;
	// The band becomes the group's field when its "What its classifications mean" link is followed.
	const shared = useSharedName(groupBox(band.id), groupShared(band.id));
	const explore = `/explore?${filterQuery({ groups: [band.id], classifications: [], from: band.from })}`;
	return (
		<section
			id={`group-${band.id}`}
			className={styles.group}
			style={sharedStyle(shared, "box")}
			aria-labelledby={headline}
		>
			<Band tone={band.id}>
				<div className={styles.layout}>
					<div className={styles.words}>
						<Headline level={3} size="display" id={headline}>
							{band.name}
						</Headline>
						<p className={styles.description}>{band.description}</p>
						<p className={styles.links}>
							<Link className={styles.link} to={explore}>
								See these reports
							</Link>
							<Link className={styles.link} to={`/guide#${groupAnchor(band.id)}`}>
								What its classifications mean
							</Link>
						</p>
					</div>
					<div className={styles.figures}>
						<BigFigure value={band.count} size="display" label={`reports, ${band.span}`} />
						<p className={styles.share}>{capital(band.share)} of all reports in that time.</p>
						{band.trend ? (
							<Trend points={band.trend} name={band.name} />
						) : failed ? null : (
							<div className={styles.reserve} />
						)}
						{band.top.length > 0 ? (
							<div>
								<p className={styles.listHead}>Most frequent, {band.topSpan}</p>
								<ol className={styles.top}>
									{band.top.map((c) => (
										<li key={c.classification}>
											<Link to={guideLink(c.classification)}>
												{classificationName(c.classification)}
											</Link>
											<span>{formatNumber(c.count)}</span>
										</li>
									))}
								</ol>
							</div>
						) : null}
					</div>
				</div>
			</Band>
		</section>
	);
}

type Props = { id: string; bands: BandData[]; failed: boolean };

export function GroupBands({ id, bands, failed }: Props) {
	return (
		<section id={id} tabIndex={-1} className={styles.bands} aria-labelledby={`${id}-heading`}>
			<div className={styles.head}>
				<Headline level={2} size="title" id={`${id}-heading`}>
					Seven groups
				</Headline>
				<p className={styles.note}>
					This site sorts the department's classifications into seven groups, always in this order
					and always in these colors. The figures cover{" "}
					{bands[0]?.span ?? "the latest twelve months"}.
				</p>
			</div>
			{bands.map((band) => (
				<GroupBand key={band.id} band={band} failed={failed} />
			))}
		</section>
	);
}
