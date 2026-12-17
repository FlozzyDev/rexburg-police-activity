import styles from "./AboutPath.module.css";

// Each sentence is what src/pipeline and src/ingest do; change them together.
const STEPS = [
	{
		label: "PDF",
		text: "The department posts a report as a PDF. Once a week the site looks at its page and downloads any file that is new or has changed.",
	},
	{
		label: "Text",
		text: "Cloudflare's document converter turns the PDF into text.",
	},
	{
		label: "Rows",
		text: "The text is read into rows of date, classification and synopsis, with runs of spaces made one.",
	},
	{
		label: "Checked",
		text: "The rows are counted against the total the file states, and every classification is looked up in the site's list. A file that fails a check is refused, for the reasons listed below the path.",
	},
	{
		label: "Stored",
		text: "The rows are stored by month and the PDF is kept. Each month's reports come from the newest file that covers it, so a report is never counted twice.",
	},
	{
		label: "Summarized",
		text: "The figures on these pages are worked out from the stored rows when the data changes, not on each visit.",
	},
];

// Why a file is refused, as docs/api.md ("How a file is checked") sets it out.
const REFUSALS = [
	"Its header states no total, it has no rows, or it opens with text that belongs to no row.",
	"The rows read from it do not match the total it states.",
	"A classification not in the site's list is not upper case, is longer than 40 characters, has sentence punctuation, or is on a date that does not exist.",
	"It brings more than three new classifications. When one new name begins another, the shorter is the classification and the extra words go back to the synopsis first.",
];

// The side of a step's square, the size of --mark-small.
const NODE = 10;

// The path from the department's file to this site as a ruled sequence: one line runs through
// every step, across (three to a row) at wide widths and down on a phone.
export function AboutPath() {
	return (
		<>
			<ol className={styles.path}>
				{STEPS.map((step, i) => (
					<li key={step.label} className={styles.step}>
						<svg className={styles.line} aria-hidden="true">
							<line className={styles.across} x1={0} y1={NODE / 2} x2="100%" y2={NODE / 2} />
							<line className={styles.down} x1={NODE / 2} y1={0} x2={NODE / 2} y2="100%" />
							<rect className={styles.node} width={NODE} height={NODE} />
						</svg>
						<p className={styles.label}>
							<span className={styles.number}>{String(i + 1).padStart(2, "0")}</span> {step.label}
						</p>
						<p className={styles.text}>{step.text}</p>
					</li>
				))}
			</ol>
			<p id="refusals-title" className={styles.refusalsTitle}>
				What makes the site refuse a file
			</p>
			<ul className={styles.refusals} aria-labelledby="refusals-title">
				{REFUSALS.map((r) => (
					<li key={r}>{r}</li>
				))}
			</ul>
			<p className={styles.refusalsNote}>
				A refused file stores none of its rows; its PDF is kept, and the reports already held for
				its dates stay as they were. A new classification that is accepted goes in Other, and is
				marked uncertain when it has fewer than three rows or ends in a word of one or two
				characters or with a digit, because a synopsis can begin that way. The reader itself was
				tested against the rows read straight from each PDF's own table.
			</p>
		</>
	);
}
