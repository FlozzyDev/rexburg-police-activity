# Security

The site runs on a Cloudflare account that has a payment method on file. This page says what a visitor can do, what happens when a free allowance runs out, and how to check the live site from outside.

## What a visitor can and cannot do

A visitor can:

- Load the site's pages, scripts, styles and fonts.
- Read the API with GET or HEAD: a year's reports, the stored meta, overview and month documents, and the run status (see `docs/api.md`).

A visitor cannot:

- Write anything. Every address answers only GET and HEAD; anything else is `405` before any work is done. No route reads a request body, and there are no forms, accounts or cookies.
- Start a check or an ingest. The weekly check runs from Cron Triggers and the ingest from the queue it fills; neither has a web address. `/api/check`, `/api/ingest` and the like are `404`.
- Reach the report bucket. R2 has no public address and nothing a visitor sends is written to it.
- Make the database do more work. Every route reads documents stored when the data changes and a few rows looked up by key: at most 20 rows a request today, whatever is sent (`src/worker-rows-read.test.ts` checks every route with hostile inputs). There is no search, filter or paging on the server, and query strings are ignored. A month or year that has no reports is turned away after one indexed lookup.
- Embed the site in a frame, run a script from another origin, or read a cookie: see the headers below.

Every response carries the headers below. The Worker runs only for `/api/*` and sets them there. The site's pages and files never reach the Worker: Workers static assets serves them straight from `dist/` and answers for them itself, with headers from `web/public/_headers`. Both come from one list, `SECURITY_HEADERS` in `src/api/protect.ts`, and a test fails if `_headers` differs from it.

| Header | Value |
|---|---|
| `Content-Security-Policy` | `self` only for scripts, styles, fonts, images and requests; the one inline script (the theme snippet in `web/index.html`) is allowed by its hash; no frames, no plugins |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | camera, microphone and geolocation off |
| `X-Frame-Options` | `DENY` |
| `Cross-Origin-Opener-Policy` | `same-origin` |

API responses also carry `Access-Control-Allow-Origin: *` without credentials: the data is public.

If the theme snippet in `web/index.html` changes, its hash must change in `src/api/protect.ts` and `web/public/_headers`; a test in `src/worker-protection.test.ts` fails until both do.

Files under `/assets/` have a content hash in their names, so `_headers` gives them `Cache-Control: public, max-age=31536000, immutable`. `index.html` and the single-page fallback keep the static-asset default, which makes the browser check again each time, so a new build shows at once.

## When a free allowance runs out

The Worker stays on the Workers Free plan. Its products stop rather than bill (allowances as Cloudflare published them in December 2026; check the pricing pages before relying on a number):

| Product | Free allowance | When reached |
|---|---|---|
| Workers requests | 100,000 a day | API requests fail with an error until 00:00 UTC. Pages and files are static assets, which are free and not counted, so they still load |
| D1 | 5 million rows read and 100,000 written a day | Queries fail until 00:00 UTC |
| Workers AI | 10,000 neurons a day | Conversion fails; the queue retries and the next weekly check tries again |
| Queues | 10,000 operations a day | Sends fail; the next weekly check queues again |
| Rate limiting binding | Included | Counts are kept per Cloudflare location |
| Workers Logs | 200,000 events a day | Further logs are dropped. Requests are sampled at 10% (`head_sampling_rate`) |

## Why the reports are sent to the browser

D1's free allowance is counted in rows read, and a filter or search on the server reads up to the whole table, about 9,000 rows, so a few hundred broad queries a day would use it up. The whole dataset is about 1.4 MB as JSON (about 430 KB compressed), so the site downloads a year at a time, as stored documents, and filters it in the browser.

## What can still happen

- **100,000 Worker requests a day** is the remaining cap. Every `/api/*` request counts; at about 120 a minute per caller, a few callers sending all day could reach it. Reaching it stops the API until midnight UTC, so the pages load but show no numbers. It costs nothing.
- **D1 rows read** are now about 20 a request at most, so 5 million a day is out of reach of the request cap. The status is a stored document too, so it does not grow with the number of source files.
- After each change of the data the first request for each document builds it, reading the records once; later requests read the stored copy. There is no lock: requests that arrive together while a document is being rebuilt each run their own build, so the cost of that window is one build per concurrent request, once a week after the ingest (an overview build reads about 9,000 rows). A build that finishes last with an older stamp changes nothing, and no build clears or moves a mark. A month or year with nothing to show is stored too, so it is never rebuilt per request.

**R2 is the exception.** It has a free allowance (storage, and class A and class B operations a month) and charges for use above it, with no spending cap. That is why nothing a visitor does touches R2:

- The bucket has no public address, no custom domain and no `r2.dev` URL; the Worker never serves from it.
- Only the queue consumer writes, and only files the weekly check found on the city's page. A check queues at most 20 files.
- A download over 20 MB is refused: by its `Content-Length`, or by stopping the read once the body passes 20 MB.
- A file is stored under its content hash and is not written again if that hash is already stored.

The fourteen reports are about 21 MB in all: five of about 3.1 MB, 2024 at 1.8 MB and the rest under 1 MB. That, and a handful of writes a week, stays far inside the free allowance. Set a budget alert on the account as well (Billing, then Billable usage, then budget alerts).

## Checking the live site from outside

Replace `SITE` with the live address. Each command says what it should print.

```sh
SITE=https://rexburg-police-activity.example.workers.dev

# Headers on a page and on the API: the six headers above, and no set-cookie.
curl -sI "$SITE/" | grep -iE 'content-security|nosniff|referrer|permissions|frame|opener|set-cookie'
curl -sI "$SITE/api/meta" | grep -iE 'content-security|access-control|set-cookie'

# Read-only: 405 and "allow: GET, HEAD".
curl -s -o /dev/null -w '%{http_code}\n' -X POST "$SITE/api/meta"
curl -sI -X DELETE "$SITE/api/meta" | grep -i '^allow'

# No way to start work, and no live queries: 404.
for p in check ingest records summary export.csv; do curl -s -o /dev/null -w "$p %{http_code}\n" "$SITE/api/$p"; done

# A year with no reports is 404; a query string over 2,000 characters is 414.
curl -s -o /dev/null -w '%{http_code}\n' "$SITE/api/data/1999"
curl -s -o /dev/null -w '%{http_code}\n' "$SITE/api/meta?q=$(printf 'a%.0s' $(seq 2100))"

# A year's data is tagged and not sent again unchanged: 304.
ETAG=$(curl -sI "$SITE/api/data/2026" | grep -i '^etag' | cut -d' ' -f2 | tr -d '\r')
curl -s -o /dev/null -w '%{http_code}\n' -H "If-None-Match: $ETAG" "$SITE/api/data/2026"

# Rate limit: 130 quick requests, the last ones 429.
for i in $(seq 130); do curl -s -o /dev/null -w '%{http_code}\n' "$SITE/api/meta"; done | sort | uniq -c
```

The rate limit counts per Cloudflare location and approximately, so a run from one machine can show a few more than 120 before the first 429.
