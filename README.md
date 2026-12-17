# Rexburg Police Activity

**Live: https://rexburg-police-activity.flozzydev.workers.dev**

An unofficial website that explores the daily activity reports the Rexburg Police Department publishes as PDFs. A Cloudflare Worker checks the department's page every week, reads each new report into a database, and serves a site where every report is a mark you can filter, compare and read. Nothing is added to what the department released: each synopsis is shown as it was published.

![The Overview: every report since January 2024 as a calendar of marks, one per report, coloured by group](docs/images/hero.png)

## What it shows

- **The marks.** Every report is one mark, coloured by one of seven plain-language groups; the introduction sorts them from a calendar into the groups.
  ![The introduction, with the marks sorted into their groups](docs/images/introduction-groups.png)
- **Explore and Compare.** Choose a period on a timeline, narrow it by group, classification or words in the synopsis, and set it beside another period.
  ![Explore, comparing two periods](docs/images/explore-compare.png)
- **The Field guide.** What each of the department's classifications usually is, written from samples of the reports filed under it.
  ![The Field guide](docs/images/field-guide.png)
- **The Months wall.** Every published month, each with a page of its own written from its numbers.
  ![The Months wall](docs/images/months.png)
- **The raised view.** An optional 3D view that raises the marks into columns, on screens 600 px wide and up.
  ![The raised view](docs/images/raised.png)

## What it is careful about

- **A report is not a crime.** Most of the department's reports are services, traffic and checks on people's welfare. The site says "reports" and "activity" and makes no judgement of anyone or any place.
- **2025 is not published.** The file the department labels "2025" holds January to March 2026. The site shows 2024 and 2026, and draws 2025 as a gap, never as a year of zeros.
- **Partial months are marked.** The month under way is labelled with the last date reported and is compared only over the same days.
- **It is unofficial.** It is not made by or affiliated with the department, and the About and Data pages link to the department's own reports.
- **Synopses are as published.** Rows the department itself marked as duplicates or to be deleted are set aside and counted, not shown.

## How it works

```
Mondays 14:00 UTC   Cron Trigger: fetch the department's page, compare each link's ETag and date
        |
        v
Queue (one message per new or changed file)
        |
        v
Download the PDF (20 MB cap) -> keep the original in R2 under its content hash
        |
        v
Workers AI converter (PDF to text) -> parser (src/ingest/) -> rows must equal the file's own "Total Records"
        |                                                        |
        | matches                                                | does not match: refused, nothing written
        v
D1: each month replaced by the newest file that covers it -> stored JSON documents rebuilt on demand
        |
        v
Browser: downloads a year at a time from /api/data/:year and filters it locally
```

More in [docs/architecture.md](docs/architecture.md).

## The numbers, and how to get them

| Figure | Value | Command |
|---|---|---|
| Source files read | 14 | `curl -s $SITE/api/status` (one entry per file, each with `status: "ok"`) |
| Reports on the site | 9,032 | `curl -s $SITE/api/meta` (`total`) |
| Rows set aside as marked duplicates | 35 | `curl -s $SITE/api/meta` (`setAside`) |
| Rows read, matched to each file's stated total | 9,906 across the 14 files, before overlapping files are merged | `pnpm verify-data` (needs the local data folder, see below) |
| Tests | 673 in 85 files | `pnpm test` |

`$SITE` is the address of a deployment. The pipeline has run against the department's published files: its first live check read all 14, refused none, and set aside 35 rows. The parser has also been compared, row by row, with a reference read of the PDFs' own tables: 0 rows differ in any of the 14 files.

## Run it locally

Needs Node 24 and pnpm 10.16.1 (`corepack enable` gives you the pinned pnpm). Git Bash, macOS or Linux.

```sh
git clone <this repository> rexburg-police-activity
cd rexburg-police-activity
pnpm install --frozen-lockfile
pnpm seed:sample
pnpm dev
```

Open http://127.0.0.1:8787. `pnpm seed:sample` builds a local database from one month of real converter text kept in the repository (`test/fixtures/sample/2026-11.md`, November 2026, 320 reports); `pnpm dev` builds the site and serves it with the Worker and its local D1, R2 and queue (`wrangler dev --local`). Nothing touches a Cloudflare account. On a clean machine the whole run takes about a minute after the install.

To work on the site with hot reload, keep `pnpm dev` running and run `pnpm dev:web` beside it; Vite proxies `/api` to port 8787.

**The full data locally.** The PDF converter is Workers AI, which runs only on Cloudflare (`wrangler dev` lists the AI binding as "not supported" locally), so the pipeline cannot read the department's PDFs on your machine. The deployed Worker reads them on its weekly check; locally, if you have the department's PDFs and their converter text in `data/pdfs/` and `data/text/` (not in the repository), run `pnpm seed:local` to build the same database from them.

Checks: `pnpm check` runs lint, types for the Worker and the site, the site build and every test (Node, the Workers runtime with a local D1 and R2, and jsdom), including the first-load budget. CI runs the same steps (`.github/workflows/check.yml`).

## The API

Read-only, no key, JSON, `Access-Control-Allow-Origin: *`. Full reference in [docs/api.md](docs/api.md).

- `GET /api/data/:year`: every report of a year, by month, with an ETag.
- `GET /api/meta`: dates, totals, groups and every classification with its count.
- `GET /api/overview` and `GET /api/months/:month`: the Overview and a month in review.
- `GET /api/status` and `GET /api/health`: each source file and the latest run.

## Cost, limits and abuse

The Worker stays on the Workers Free plan, where Workers, D1, Queues and Workers AI stop at their free allowances instead of billing. Every route reads stored documents, at most 20 database rows a request once its document is stored, whatever is sent (a test checks every route with hostile inputs), the API is rate limited per caller, and nothing a visitor sends reaches R2, the one product that bills above its allowance. The worst a visitor can do is use up a day's free requests, which stops the API until midnight UTC. Details, headers and the checks to run against a live site: [docs/security.md](docs/security.md).

## Known limits

- **A new classification that begins with a known one.** If the department adds `PROPERTY CRIMES` while `PROPERTY` is known, the parser reads `PROPERTY` and puts `CRIMES` at the start of the synopsis. It notes the pattern once it is seen three times in a file, but does not change the record. `scripts/classification-drill.ts` shows this case.
- **No time of day or address.** The source has neither; a street is sometimes named in a synopsis.
- **The format is the department's.** If it changes the PDF layout, files stop matching their stated totals and are refused, and the site keeps the reports it has until the parser is updated.
- **Corrections.** When the department publishes a newer file for a month, that month is replaced as a whole by the newer file's rows.

## License

The code is MIT ([LICENSE](LICENSE)). The reports are the Rexburg Police Department's public records.
