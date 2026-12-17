# API

The data is the Rexburg Police Department's daily activity reports as the department publishes them. This site is unofficial. Everything is read-only, needs no key, and is returned as JSON.

Every route answers from documents stored when the data changes, plus a few lookups by key, so a request reads the same small number of database rows whatever it asks for. There is no search or filter on the server: the site downloads a year's reports with `/api/data/:year` and filters them in the browser.

Successful responses from `/api/data/:year`, `/api/meta`, `/api/overview` and `/api/months/:month` carry `Cache-Control: public, max-age=300`; `/api/health` and `/api/status` are not cached. Errors carry `no-store` and the body `{ "error": "<plain message>" }` with status 400 (malformed month or year), 404, 405 (a method other than GET or HEAD; the answer has `Allow: GET, HEAD`), 414 (a query string over 2,000 characters) or 429 (too many requests, see Limits). Every `/api/*` response has `Access-Control-Allow-Origin: *`, so any site may read it; no route sets a cookie or reads a request body. Query strings are ignored.

A report is `{ id, date, classification, group, synopsis }`. `classification` and `synopsis` can be empty because the source leaves them empty. `group` is one of `service`, `traffic`, `property`, `disturbances`, `welfare`, `people`, `other`.

## Routes

### `GET /api/data/:year`

Every report of one year, `:year` written `YYYY`, by month: `{ year, months: [{ month, reports }] }`. Only months that have reports are listed, in order; each month's reports are in date order, then by id. 400 for a malformed year, 404 for a year with no reports.

The answer has an `ETag` that changes only when the data changes; send it back as `If-None-Match` (weak or strong, or `*`) to get `304 Not Modified` with no body.

```
GET /api/data/2026
```
```json
{
  "year": "2026",
  "months": [
    {
      "month": "2026-01",
      "reports": [
        { "id": "0e674dff2125ba87", "date": "2026-01-01", "classification": "LITTERING/DUMPING", "group": "other", "synopsis": "Officers were dispatched to a civil complaint." },
        "..."
      ]
    },
    "..."
  ]
}
```

2026 (4,006 reports) is about 830 KB of JSON and about 170 KB compressed.

### `GET /api/meta`

What the data holds: first and last date, total, the groups with their descriptions, every classification with its count, the months that have records, how many rows were set aside because the department marked them as duplicates of another case (`setAside`, not in `total`; see "How a file is checked"), and when the department's page was last checked and last changed the data (`lastChecked`, `lastUpdated`; null when not known).

```
GET /api/meta
```
```json
{
  "firstDate": "2024-01-01",
  "lastDate": "2026-12-15",
  "total": 9032,
  "groups": [{ "id": "service", "name": "Service and assistance", "description": "...", "count": 3312 }, "..."],
  "classifications": [{ "classification": "TRAFFIC ACCIDENT", "group": "traffic", "count": 1697 }, "..."],
  "months": [{ "month": "2024-01", "count": 548 }, "..."],
  "setAside": 35,
  "lastChecked": null,
  "lastUpdated": "2026-12-16T08:11:38-07:00"
}
```

### `GET /api/overview`

The latest month, the year so far, the twelve latest months by group, every month's count and the weekday counts. A month or year still in progress has `partial: true` and `through`, the last date reported. 404 when there are no records.

```
GET /api/overview
```
```json
{
  "latestMonth": { "month": "2026-11", "count": 327 },
  "currentMonth": { "month": "2026-12", "count": 216, "partial": true, "through": "2026-12-15" },
  "latestYear": { "year": "2026", "count": 4006, "partial": true, "through": "2026-12-15" },
  "recent": { "from": "2026-01", "to": "2026-12", "byGroup": ["..."] },
  "byMonth": [{ "month": "2024-01", "count": 548 }, "..."],
  "byWeekday": [{ "weekday": 0, "count": 744 }, "..."]
}
```

### `GET /api/months/:month`

One month in review, `:month` written `YYYY-MM`: total, counts by group, weekday and day, the top classifications, the busiest day, and comparisons with the month before and the same month a year earlier (the same days only when the month is partial). 400 for a malformed month, 404 when no records fall in it, found with one lookup before anything is built.

```
GET /api/months/2026-11
```
```json
{
  "month": "2026-11",
  "total": 327,
  "partial": false,
  "through": "2026-11-30",
  "byGroup": [{ "group": "service", "count": 98 }, "..."],
  "topClassifications": [{ "classification": "TRAFFIC ACCIDENT", "group": "traffic", "count": 76 }, "..."],
  "busiestDay": { "date": "2026-11-19", "count": 22 },
  "previousMonth": { "month": "2026-10", "total": 384, "change": -57, "...": "..." }
}
```

### `GET /api/health` and `GET /api/status`

`/api/health` returns `{ ok, records, months, lastRun }`, the counts taken from the stored meta document. `lastRun` is the latest check or ingest, `{ id, started, finished, outcome, fileUrl, added, removed, problems, notes }`: `problems` say why a run failed or a file was refused, and `notes` hold what is worth knowing about an accepted file (a new classification, a month a newer file supplies, a row set aside), so an accepted file never shows a problem. `/api/status` returns the last check and ingest times and one entry per source file, from a stored document rebuilt after each check or ingest. Neither is cached.

Each file entry is `{ label, url, from, to, firstDate, lastDate, newClassifications, possibleClassifications, markedDuplicates, statedTotal, status, lastRead }`. `from` and `to` are the range the file's header asks for; `firstDate` and `lastDate` are the first and last dates of the rows the file keeps (rows dated outside that range or after the file was made are set aside), which can be much shorter: the file labelled 2025 asks for all of 2026 and holds rows from 1 January to 16 March 2026. They are null when not known (a refused file, or one stored before they were recorded and not read since). `newClassifications` lists the classifications the file brought that were not in the site's list, each `{ name, rows, uncertain }` (see below). `possibleClassifications` lists, as `{ name, rows }`, known classifications whose rows in the file open their synopses with the same capitalized words at least three times (for example a name the list holds only in part); it is a note and changes no record. `markedDuplicates` is how many of the file's rows in its range were set aside as marked duplicates (0 for a refused file). `status` is `ok` or `refused`.

### How a file is checked

A file is refused when its header states no total, when it has no rows, when it opens with text that belongs to no row, or when the rows read from it do not match the total it states.

A row's classification is read as the run of capitalized words it opens with. One that is not in the site's list is taken as a classification the department has added only if it is upper case as published, at most 40 characters, with no sentence punctuation, on a date that exists; any other unknown value refuses the file. When one new name in a file begins another (`AGENCY ASSIST` and `AGENCY ASSIST K9`), the shorter is the classification and the extra words go back to the start of those rows' synopses, again until no new name begins another. A file with more than three new names after that is refused. Each new name goes in the Other group and is listed with its number of rows; it is `uncertain` when it has fewer than three rows or ends in a word of one or two characters or one with a digit, because a synopsis can begin with such words and a lone name cannot show where it ends. The Field guide says so beside an uncertain name.

Some rows are not reports of anything: the department's own synopsis says the row duplicates another case or should be deleted ("This is a duplicate of case #202604130 and can be deleted."). After the rows out of place are set aside, a row is set aside as a marked duplicate when its synopsis is at most 160 characters and contains "duplicat", "please delete", "can be deleted" or "needs to be deleted", or starts with "delete", whatever the case (`src/ingest/duplicates.ts`). It is not stored, counted or downloadable; the stated total is still checked against every row read. Reports that only mention a deletion ("the victims deleted all messages") are much longer and are kept.

A refused file stores none of its rows; the PDF itself is kept, and the reports already held for its dates stay as they were. `scripts/classification-drill.ts` leaves each known classification out in turn and reports how the 14 files would be read.

## Limits

- About 120 requests a minute to `/api/*` from one caller: one IPv4 address, or one IPv6 /64. Past that the answer is `429` with `Retry-After: 60` and `{ "error": "Too many requests from this address. Try again in a minute." }`. Cloudflare counts each of its locations on its own and approximately, so the real ceiling can be a little higher. The site's own pages and files are not limited.
- A query string of at most 2,000 characters.
- A response is cacheable for five minutes, so a new report can take that long to show.
