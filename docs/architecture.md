# Architecture

One Cloudflare Worker does everything: it serves the site's static files, answers a read-only API, checks the department's page once a week, and reads new reports through a queue. Storage is one D1 database and one R2 bucket.

## The pipeline

1. **Check** (`src/pipeline/check.ts`, Cron Trigger, Mondays 14:00 UTC). Fetches the department's activity page and finds the report links in its HTML (`src/ingest/discover.ts`). For each link it asks the file host for its ETag and Last-Modified with a HEAD request and compares them with what `source_files` holds (ETags weakly: the host sends the same tag with and without `W/`). New or changed files go on the queue, at most 20 per check. The check itself downloads nothing.
2. **Consume** (`src/pipeline/consume.ts`, one file per message). Each file gets its own invocation, so its own CPU and query allowance. `src/pipeline/ingest-file.ts` downloads the PDF (refused over 20 MB, by `Content-Length` or by stopping the read), hashes it, and stops if the same bytes were read before. The original goes to R2 as `reports/<sha256>.pdf`, written once per hash.
3. **Convert.** `env.AI.toMarkdown()` (Workers AI) turns the PDF into text. The converter is passed in as a function, so tests use a fake and never call Cloudflare.
4. **Parse** (`src/ingest/parse.ts`, pure). Reads the header (the date range asked for, the file's "Total Records", its creation date) and the rows: a date, the run of capitalized words that is the classification, and the synopsis, joining lines a row wraps onto and the page breaks that run a header into the first row. It returns `problems` beside the records instead of guessing.
5. **Apply** (`src/ingest/apply.ts`, pure, then `src/db/store.ts`). Plans the file month by month and writes each month in one statement.
6. **Serve.** Stored JSON documents are rebuilt on the next request after the data changes.

### How a file is refused

A file is refused, and none of its rows written, when its header states no total, it has no rows, it opens with text that belongs to no row, the rows read do not add up to its stated total, or it holds a value in the classification column that cannot be a classification. An unknown name that looks like one (upper case, at most 40 characters, no sentence punctuation, on a real date) is accepted into Other as a new classification, up to three per file; more than that is more likely a misread. A refused file's PDF is kept, the reports already held for its dates stay, and the run records why (`/api/status`, `/api/health`). The full rules are in [api.md](api.md#how-a-file-is-checked).

Rows dated outside the file's range or after the file was made are set aside, and so are rows whose synopsis says they duplicate another case or should be deleted (`src/ingest/duplicates.ts`). Every row still counts toward the stated total.

### Months come from the newest file

The department's files overlap: the file labelled 2025 is a 2026 year-to-date snapshot made in March 2026 that covers January to March again, with some rows reworded, reclassified or removed. Adding the files together would count those months twice. So each calendar month is supplied by one file only: the one with the latest PDF creation date among the files that have rows in it. When a file is applied, every month it has rows in is replaced by its rows if the file is at least as new as that month's current source (`planFile`). Applying files one at a time in any order ends where merging them all at once does (`mergeReports` in `src/ingest/merge.ts`); a test holds the two to the same result.

### Record identity

The source has no record id. A record's id is a 64-bit FNV-1a hash of its date, classification and synopsis (spaces collapsed, upper case) and a counter for identical rows on the same day (`src/ingest/identity.ts`), so reading a replaced file again neither duplicates nor loses records.

## The storage model

| Table | Holds |
|---|---|
| `records` | One row per report: id, date, month, classification, group, synopsis, source file |
| `months` | Which file supplies each month, its creation date, and rows set aside |
| `source_files` | Each file: address, label, ETag, Last-Modified, hash, header range, stated total, real first and last dates, new classifications, status |
| `ingest_runs` | Every check and ingest: times, outcome, rows added and removed, problems, notes |
| `snapshots` | Stored JSON documents by key, and the `data:changed` mark |

### Why every public route reads stored documents

D1's free allowance is 5 million rows read a day. A filter or search on the server reads up to the whole table, about 9,000 rows, so a few hundred broad queries a day would use it up. Instead, every route answers from a document in `snapshots` plus a few lookups by key. An ingest that changes data moves the `data:changed` mark; a document built before the mark is stale and is rebuilt by the next request that asks for it, then stored. A key with nothing to show stores a null, so a missing month is never rebuilt per request. Unknown months and years are turned away by one indexed lookup before any build.

### Why the reports ship to the browser

The whole dataset is about 1.4 MB of JSON, about 430 KB compressed. The site fetches `/api/data/:year`, one stored document per year, with an ETag, and filters, searches and compares in the browser (`web/src/lib/`). Explore loads only the years its period needs. This keeps every request to a fixed, small cost and lets any filter run instantly.

### The rows-read limit test

`src/worker-rows-read.test.ts` wraps the database so it adds up `rows_read` for every statement, seeds sample records and 40 source files, and sends every route with hostile inputs (unknown and malformed months and years, removed routes, long and repeated query strings, filters the server ignores). An unknown address must read at most 20 rows even before anything is stored; once each document has been built, every request must read at most 20 rows, and a year's documents must be built once, not once per request. A route that starts scanning the table fails the test.

## The data

A record is `{ date: "YYYY-MM-DD", classification, synopsis }`, as published: the classification upper case and possibly empty, the synopsis possibly empty, whitespace collapsed. There is no time of day, address or incident number. Dates are strings throughout; there is no time zone in the source, so no date arithmetic is done on them.

### Groups

Each of the department's classifications sits in one of seven groups (`src/ingest/groups.ts`): Service and assistance, Traffic, Property, Disturbances and disputes, Welfare and health, Offenses against people, Other. A classification is filed under the group its reports usually are, read from the synopses, not the group its name suggests:

| Classification | Group | Why |
|---|---|---|
| SECURITY CHECK | Welfare and health | About four in five reports are welfare checks on a person |
| MEDICAL | Welfare and health | Officers assisting ambulance crews: a person's health |
| MISSING PERSON | Welfare and health | A child or vulnerable adult who could not be found |
| MISCELLANEOUS | Welfare and health | More than half its reports are young children found alone and returned to a parent |
| PROPERTY | Service and assistance | Lost and found: items logged and returned, not a property crime |
| OBSTRUCT JUSTICE | Disturbances and disputes | Mostly no-contact or protection order violations |
| DEPARTMENT INFO | Other | A mixed record kept for reference, with no single kind of incident |
| BURGLARY | Property | Break-ins and shoplifting, both property |

A classification the department adds goes to Other until it is placed. When placements change, stored rows keep their old group, so a migration moves them (`migrations/0004_corrected_groups.sql`) and its test seeds every classification under the old placements.

### The Field guide

Each classification's summary in `web/src/data/glossary.json` was written by reading random samples of the synopses filed under it (`scripts/glossary-samples.ts [count] [seed] [CLASSIFICATION]`). Every share a summary states ("about four in five") is listed with the pattern it was measured by, and `scripts/glossary-samples.ts --check` recomputes each one and fails if it no longer holds, if a summary states an exact count or an "all" or "only" claim, or if a classification with fewer than three reports has more than "Too few reports to describe." Summaries describe the kind of report, never a person or a place. These scripts need the local data folder.

### The classification drill

`scripts/classification-drill.ts [dir]` asks what would happen if the department added a classification: it leaves each known name out in turn, parses again every file that uses it, and compares the records with the full list's. On the 14 files, 598 of 608 pairs read the same, 7 are refused (the name was not shaped like a classification, or the count no longer matched), and 3 differ, all `PROPERTY CRIMES` read as `PROPERTY` with `CRIMES` moved into the synopsis: the one known limit, described in the README.

## File map

| Path | Holds |
|---|---|
| `src/worker.ts` | Worker entry: `fetch` (Hono), `scheduled`, `queue`. Thin |
| `src/ingest/` | Pure functions: text to records, identity, merging files, groups, duplicates, new classifications. No I/O |
| `src/pipeline/` | The check, the queue consumer, download and conversion. Dependencies passed in |
| `src/db/` | All SQL: storing files and months, the stored documents and the queries that build them |
| `src/api/` | Routes, protection (read-only, rate limit, headers), CSV, and `types.ts`, the response shapes the site imports |
| `migrations/` | D1 schema, numbered `.sql` files |
| `web/` | The site: React, Vite, TypeScript, plain CSS modules. `web/DESIGN.md` is its design system |
| `scripts/` | Command-line tools run with `tsx`: seeding, checks on the data, the first-load budget |
| `test/` | Test setup and fixtures: short excerpts of real converter text, and one sample month |
| `docs/` | This file, the API, security, and the README's images |

Tests sit beside the code as `name.test.ts` in three Vitest projects: Node (`src/ingest/`, `scripts/`), the Workers runtime with a real local D1 and R2 (`src/api/`, `src/db/`, `src/pipeline/`, the Worker), and jsdom (`web/src/`).
