# How the site looks

Second version, 2026-12-16. The first version was quiet to a fault: a narrow column, no hero, every section the same weight. This one keeps its honesty and gives it presence. The direction is called **Blotter**: a newspaper police blotter grown into a site.

## The idea

**Every report is one mark.** About nine thousand small ink marks, one for each report the department published, live on a canvas that stays with the visitor. They form a calendar wall, weekday columns, monthly stacks or seven groups, and they move between those forms as the visitor scrolls, filters or changes page. Nothing on the site is decoration that is not made of the reports.

Around the marks: huge condensed headlines, heavy black rules, ledger columns, warm paper, and synopses set like typed entries. Each of the seven groups owns a colour and wears it as a full-width field.

It is about a police department and real incidents, some of them sad. Presence comes from type, scale and one true idea. Never from drama.

## Not allowed

- Badges, shields, sirens, police tape, handcuffs, flashing red and blue, mugshot or "wanted" styling, scanner imagery.
- Photographs or drawings of officers or people. Generated illustration of any kind.
- A map, globe, city model or anything that implies a location: the reports have none. A clock or time-of-day chart: the reports have none.
- Glass cards, gradients (including gradient text), glows, drop shadows as decoration, floating blobs, aurora or mesh backgrounds, particles that are not reports, bento grids, tilt-on-hover, cursor trails, parallax, scroll-jacking (the page always scrolls at the visitor's speed).
- Emoji, icon sets, stock pictograms. A centred hero with two buttons. Stat tiles in a row of three.
- Rounded cards. Corners are square; the only radius is 2px on data marks and controls.
- A typeface not listed below.
- Any word that judges the department, a person or a place.

## Type

Self-hosted (`@fontsource`), all under the Open Font License.

| Use | Face | Notes |
|---|---|---|
| Headlines, figures | Big Shoulders Display, 700 to 900 | Upper case for headlines, tight leading (0.9), slight negative tracking at large sizes |
| Reading text | Newsreader, 400 and 600, optical size on | Sentences, leads, synopses in running prose |
| Data, dates, classifications, axes, labels | IBM Plex Mono, 400 and 500 | Tabular by nature; classifications stay upper case as published |

Scale (rem): mega 14 (hero figure, clamps down to 5 on a phone), display 6, title 4, section 2.5, lead 1.5, body 1.125, mono 0.875, small 0.75. Reading text keeps a measure of 62 characters; headlines and figures do not, and may run the full width and be cropped by the page edge when it is deliberate.

## Colour

| Role | Light | Dark |
|---|---|---|
| Page (paper) | `#F3EEE3` | `#15120F` |
| Surface | `#FBF8F1` | `#1E1A16` |
| Ink | `#14110F` | `#F1EADB` |
| Secondary ink | `#6B645A` | `#A39B8D` |
| Rule | ink | `#3A342D` |

No accent colour. Black is the accent. The dark theme is designed, not inverted: marks sit as warm light on near-black, rules become thin and pale, group fields darken to stay readable.

### Group colour

One colour per group, the same on every page, in this order. They are validated as a set against both surfaces (`data/dataviz/scripts/validate_palette.js`); if the new paper colour fails a hard gate, step the failing colour within its own hue until it passes and record the result here.

| Group | Light | Dark |
|---|---|---|
| Service and assistance | `#257DE0` | `#338CED` |
| Traffic | `#F47230` | `#E76624` |
| Property | `#00B894` | `#00A888` |
| Disturbances and disputes | `#F2A600` | `#D28E05` |
| Welfare and health | `#EE7FAC` | `#E24D8B` |
| Offenses against people | `#008A17` | `#0AAC23` |
| Other | `#9AA0A6` | `#6B7178` |

A group **field** is a full-width band in the group's colour. Text on a field is ink or paper, whichever passes 4.5:1 for that colour (decided once per colour in the tokens, not per use). Elsewhere text never wears a group colour; a mark beside it carries the identity.

## Layout

- A 12-column grid, full width, with margins of 1.5rem (phone) to 4rem (wide). Sections alternate their weight: a full-bleed band, then a set column, then a figure hung in the margin. No two neighbouring sections have the same structure.
- **Rules** carry the structure: 4px ink above a page's headline, 2px between sections, 1px inside tables. No boxes around charts.
- Dates and classifications hang in a left margin column in mono, like a ledger.
- Oversized figures may sit partly behind text or be cropped by the edge.
- Graphic devices, all drawn in code: the marks themselves, a halftone dot texture (CSS radial pattern, used sparingly on fields), date stamps in mono, tick scales.

## The Ledger (the marks)

- One canvas element, fixed behind the content where a page uses it, drawn in Canvas 2D. Each report is a 2 to 4px square in its group's colour (ink when group is not the subject).
- Layouts are pure functions from the reports and a box to positions: **wall** (a calendar: weeks across, weekdays down, reports stacked within a day), **weekdays** (seven columns), **months** (one stack per month, the unpublished year left as open space with a mono caption), **groups** (seven columns in the fixed order), **split** (two periods as facing pages). Moving between layouts interpolates every mark over 900ms with a short stagger by date.
- Hover or focus on a mark shows its date, classification and synopsis; click pins it as an entry card. Keyboard users move by day and by report.
- The same numbers are always available as an SVG chart and a table ("Show as chart", "Show as table"). The canvas has a text summary and is not the only way to any figure.
- On a phone the marks are smaller and the hover becomes tap.

### The 3D view

An optional view of the same marks, never the default. A control labelled "Raise" tilts the wall and stacks each day's marks upward into a skyline (weeks across, weekdays deep, height is the number of reports, stacked by group); drag to orbit, "Flatten" returns. Three.js, loaded only when the control is pressed. Not offered under reduced motion or without WebGL. It shows nothing the flat wall does not; the page says so in its caption.

## Classification seals

Each classification has a seal generated from its own reports, the site's only imagery: twelve petals for its share in each calendar month, a ring of seven ticks for weekdays, overall size for volume, in its group's colour. Drawn as SVG by a pure function. A seal always sits beside the plain-language summary of what that classification usually is.

## Charts

Unboxed, full-width, on the paper. Bars are thick with the figure set inside or at the end in mono; lines are 2.5px ink with square markers; small counts use unit squares (one per report) instead of bars. Baselines are 2px ink. The unpublished year is drawn as a hatched band with "not published", never as a gap that looks like zero. A partial month is drawn hollow and labelled.

## Motion

| What | How |
|---|---|
| Easing | `cubic-bezier(0.2, 0.8, 0.2, 1)` in, `ease-in` out |
| Page change | View Transitions: 200ms out, 320ms in. A group band, month tile or classification chip is a shared element that becomes the next page's headline |
| Marks | 900ms between layouts, staggered by date; never replayed for the same layout |
| Hero figure | Counts up once, 600ms; the final value is in the page from the start |
| Charts | Bars grow 450ms with a 30ms stagger, lines draw in 700ms, once, when a third in view. A filter change interpolates in 300ms |
| Rules and headlines | Rules draw across in 400ms; headlines wipe in by line, once per page |
| Hover | 120ms; other series dim to 35% |
| Scroll | Drives only the Overview's marks, through sticky steps. The page is never held |

`prefers-reduced-motion`: no count-up, drawing, wipes or scroll choreography; layouts swap instantly; page changes cross-fade in 150ms at most; no 3D view.

## Pages

- **Overview.** A full-viewport hero: the latest month's figure at mega size, the lead sentence beside it, the marks behind forming the wall. Then a scrolled introduction in five or six sticky steps, each one sentence, each regrouping the marks (the two years; the unpublished year; by group; a typical week; this month so far). Then seven group bands, each a field with count, share, a small trend and a plain summary, linking to that group. "This month so far" runs as a mono strip under the header.
- **Explore.** Preset chips: each year, each month of the chosen year, last 30 and 90 days, all. A brushable timeline of the marks replaces date boxes (which remain for typing). **Compare**: choose a second period; the marks split into facing pages, the line overlays A and B, and classifications show as diverging bars. Results read as ledger entries. Choosing a classification opens "What this usually means" with its seal.
- **Field guide** (new). Every classification: seal, count, summary, typical reports, and a link to its reports. Grouped under the seven fields.
- **Months.** A wall of month tiles, each a small calendar of that month's marks with its total and largest group; the unpublished year a hatched band. A tile becomes the month page's hero.
- **Month.** Hero figure with the change from the month before, previous and next by arrow key. "What changed" as a dumbbell chart. "Day by day" as a calendar of stacked marks; a day opens its reports.
- **About.** Two columns with a sticky index, pull figures, the groups as seven colour panels with classification chips sized by count, and the path from PDF to site as a drawn sequence.
- **Data.** Download cards with size and row count, the routes with live example responses, source files as a coverage timeline with the unpublished year visible.

## Words

Unchanged from the first version. "Reports" for what is counted. Plain, neutral, no judgement, no cause. The synopsis is shown as published. Every page carries: "Unofficial. Built from reports the Rexburg Police Department publishes. Not affiliated with the City of Rexburg."

## Accessibility and weight

Contrast 4.5:1 for text and 3:1 for controls and essential marks, both themes. Everything reachable by keyboard with a visible 2px focus indicator. Every canvas view has an SVG or table equivalent. The first load stays under 250 KB compressed before the reports arrive; Three.js is never in the first load. The site must be usable on a mid-range phone: the marks may thin out (one mark per two reports, said in the caption) before the frame rate drops.
