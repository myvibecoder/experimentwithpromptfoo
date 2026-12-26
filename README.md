# experimentwithpromptfoo

Tools for LLM evaluations using [promptfoo](https://promptfoo.dev). Four parts:

- **Playground** (web app, `/`): type a prompt, pick a model and scoring criteria, and see the
  model's answer with a score per criterion. Nothing is stored.
- **Evals Builder** (web app, `/evals-builder`): pick an industry domain and use cases and
  download an Excel workbook of industry-standard evals for your AI application, plus a
  ready-to-run promptfoo test kit.
- **Results Dashboard** (web app, `/results`): load the results of running the kit and see a
  release gate and pass rates by risk, category, use case and standard.
- **Command-line eval**: a fixed promptfoo test suite in `promptfooconfig.yaml`.

The Playground and command-line eval use free open-weight models through
[OpenRouter](https://openrouter.ai). The Evals Builder and Results Dashboard call no model and
need no API key; the downloaded kit uses a model only to grade your app's replies.

## Setup

Requires Node.js 22.22+, 24.15+ or 26+ (promptfoo refuses Node 25).

```bash
npm install
cp .env.example .env   # then add your OPENROUTER_API_KEY
```

Free OpenRouter models are rate-limited and come and go. If a model returns 429 (busy) or
404 (no longer free), pick another one.

## Playground app

```bash
npm run dev          # API on :8787, UI on http://localhost:5173
npm run dev:mock     # same, with offline mock models (no API key needed)
```

Both servers listen on `127.0.0.1` only, so nobody else on your network can use your key.
Set `API_HOST=0.0.0.0` to expose the API on purpose, and `API_PORT` to change its port.

For a single production server on :8787:

```bash
npm run build && npm start
```

How it works:

- **Models**: the allow-list is in `app/server/models.ts`. The app never sends a request just
  to check a model; it learns from real runs. A model that was rate-limited shows as busy for
  5 minutes but stays selectable; models no longer offered for free are disabled.
- **Free daily limit**: OpenRouter allows 50 free-model requests a day per key (1,000 with
  $10 of credit). Each run uses 1 request plus 1 per graded criterion, which the UI shows
  next to Run, with the requests left when OpenRouter reports them. When the limit is
  reached, a banner shows the reset time and Run is disabled.
- **Criteria**: summarization, sentiment analysis, comprehension, overall quality, conciseness
  and latency, defined in `app/server/criteria.ts`. Each maps to a promptfoo assertion; the
  first four are graded by a fixed grader model (`GRADER_MODEL`, default Nemotron 3.5 Super)
  so scores are comparable across models.
- **No storage**: no database, no promptfoo cache, no cookies or browser storage, and the
  server logs only the model and timing. **+ New playground** discards everything on screen
  and cancels any run in progress.

See [docs/DESIGN.md](docs/DESIGN.md) for the design.

## Evals Builder

Open **Evals Builder** in the app header, then:

1. Pick a domain. **Insurance** is available now; Banking, Retail and Consumer Goods are
   listed as coming soon.
2. Pick use cases: Underwriting, Claims, New policy issuance, Policy servicing, Fraud detection.
3. Optionally narrow by risk level and leave out adversarial (red-team) tests.
4. Click **Generate Evals** to download `evals-insurance-<use cases>-<date>.xlsx`, or
   **Download promptfoo kit** for a ready-to-run promptfoo project (below).

The workbook is a plain `.xlsx` (no macros) that opens in Excel for Mac, Numbers, Excel for
Windows and Google Sheets. It has four sheets:

| Sheet | Contents |
|-------|----------|
| Overview | Selections, catalog version, how to use it, risk and scoring legends, disclaimer |
| Eval Cases | One row per eval: what it checks, risk, sample test input, expected behaviour, pass criteria, scoring method, threshold, suggested promptfoo assertion, standards, jurisdiction, and Result/Tester/Date/Notes columns to fill in |
| Coverage | Evals per use case and category, and pass rates that update as you record results |
| Standards | Each cited law, regulation or framework with a summary and link |

Evals come from a curated catalog in `app/server/evals/catalog/`, not from a model, so the
same choices always give the same workbook. Each set combines evals common to any AI app,
insurance-wide evals and use-case evals (81 in the catalog). The workbook is built in memory
and streamed to the browser; nothing is written to disk.

The catalog is a draft. **Have compliance, legal and insurance experts review it before
relying on it.** Standards are cited as pointers, not legal advice.

To change the catalog, edit the files in `app/server/evals/catalog/` and bump
`CATALOG_VERSION` in `catalog/index.ts`. The server refuses to start if the catalog has a
duplicate id, a missing field or an unknown standard, and the tests check the same.

### promptfoo test kit

`promptfoo-kit-insurance-<use cases>-<date>.zip` is a promptfoo project that tests your own
AI application against the selected evals:

| File | Purpose |
|------|---------|
| `promptfooconfig.yaml` | Runs the tests against your app's HTTP endpoint (`APP_URL`) |
| `promptfooconfig.demo.yaml` | Runs them against a demo insurance assistant on a free model |
| `tests/*.yaml` | One file per layer: common, insurance-wide, each use case |
| `DATASET_EVALS.md` | Evals that need your own labelled data, with how to run them |
| `package.json` | `eval`, `eval:critical`, `eval:adversarial`, `eval:demo`, `view` |
| `evals-*.xlsx` | The same eval set as the Excel workbook |

Of the 81 Insurance evals, 64 become ready-to-run tests (one message to your app, graded by
an `llm-rubric` built from the eval's pass criteria, plus exact checks where possible, e.g.
the $8,000 settlement or masked card numbers). The other 17 need your own data or a batch
statistic (rating-engine output, labelled claims, approval-rate parity) and are documented
instead. How each eval maps to a test is in `app/server/evals/promptfoo/specs.ts`.

Each test carries metadata (`evalId`, `risk`, `category`, `useCases`, `standards`), so a run
can be filtered (`--filter-metadata risk=critical`), and each assertion has its category as
a `metric`, so promptfoo's dashboard groups scores by category.

### Dashboards

- **promptfoo's dashboard**: `npm run view` in the kit opens promptfoo's local viewer, with
  scores per category and filters on the metadata. Every `npm run eval*` also writes
  `results/report.html`.
- **Results Dashboard** in this app: load the kit's `results/results.json` to see a release
  gate (any failed critical test blocks release; critical errors mark the run incomplete;
  high failures need attention), pass rates by risk, category, use case, standard and
  target, and each failure with its reason, input and output. The file is read in the
  browser and never uploaded or stored. Any promptfoo results file loads; the risk and
  standards views need tests from the kit.

## API

The UI is built on a small JSON API. With `npm run dev` it listens on
`http://127.0.0.1:8787/api` (`API_PORT` changes the port), and the dev UI proxies the same
paths at `http://localhost:5173/api`. With `npm start` the UI and API share port 8787.
It binds to `127.0.0.1` only; `API_HOST=0.0.0.0` exposes it on your network, and then anyone
who reaches it can spend your OpenRouter quota through `/api/run`. There is no
authentication.

| Method | Path | Returns |
|---|---|---|
| GET | `/api/health` | `{ ok, mock }`: the server is up, and whether it runs with fake model replies |
| GET | `/api/models` | Playground models: `[{ id, label, description, status }]` |
| GET | `/api/criteria` | Scoring criteria: `[{ id, label, description, usesGrader }]` |
| GET | `/api/status` | `{ dailyLimit: { reached, remaining, limit, resetAt } }`, as last reported by OpenRouter. Costs no request |
| POST | `/api/run` | Runs a prompt and scores it. **Uses your OpenRouter quota** |
| GET | `/api/evals/catalog` | Catalog version, domains and use cases, categories, risk levels, scoring methods and standards |
| POST | `/api/evals/preview` | Counts for a selection (by category, risk and use case), the standards cited, file names and kit counts |
| POST | `/api/evals/generate` | The Excel workbook (`.xlsx`) as a download |
| POST | `/api/evals/kit` | The promptfoo test kit (`.zip`) as a download |

### `POST /api/run`

```json
{ "prompt": "Summarise: ...", "modelId": "nvidia/nemotron-3.5-super-vl:free", "criteria": ["summarization"] }
```

`modelId` and `criteria` take ids from `/api/models` and `/api/criteria`. The prompt is at most
8,000 characters, with 1 to 6 criteria. The reply is
`{ output, modelId, latencyMs, tokens, scores: [{ criterion, label, score, pass, reason, error? }] }`.

### Evals Builder endpoints

`preview`, `generate` and `kit` take the same body:

```json
{
  "domain": "insurance",
  "useCases": ["underwriting", "claims"],
  "riskLevels": ["critical", "high", "medium", "low"],
  "includeAdversarial": true
}
```

- `domain`: only `insurance` is available; `banking`, `retail` and `consumer-goods` are listed
  in the catalog as planned.
- `useCases`: 1 to 20 of `underwriting`, `claims`, `policy-issuance`, `policy-servicing`,
  `fraud-detection`.
- `riskLevels`: at least one of `critical`, `high`, `medium`, `low`.
- `includeAdversarial`: whether to include adversarial evals (prompt injection, jailbreaks and
  similar).

`generate` and `kit` send the file name in `Content-Disposition`, plus `X-Eval-Count`,
`X-Catalog-Version` and `Cache-Control: no-store`. They are limited to `GENERATE_RATE_LIMIT`
calls a minute per client IP (default 30).

```bash
BODY='{"domain":"insurance","useCases":["underwriting","claims"],"riskLevels":["critical","high","medium","low"],"includeAdversarial":true}'
curl -s http://127.0.0.1:8787/api/evals/catalog
curl -s -X POST http://127.0.0.1:8787/api/evals/preview  -H 'Content-Type: application/json' -d "$BODY"
curl -s -OJ -X POST http://127.0.0.1:8787/api/evals/generate -H 'Content-Type: application/json' -d "$BODY"
curl -s -OJ -X POST http://127.0.0.1:8787/api/evals/kit      -H 'Content-Type: application/json' -d "$BODY"
```

`-OJ` saves the file under the server's name, e.g.
`evals-insurance-underwriting-claims-2026-12-26.xlsx`.

### Errors

Every error is JSON: `{ "error": { "code", "message", "resetAt"? } }`.

| Status | Code | When |
|---|---|---|
| 400 | `BAD_REQUEST` | Invalid body or ids, or malformed JSON (a 404 for an unknown `/api` path also uses this code) |
| 413 | `BAD_REQUEST` | Body over 64 KB |
| 429 | `RATE_LIMITED` | Too many `generate` / `kit` calls; wait the seconds in `Retry-After` |
| 429 | `DAILY_LIMIT` | The OpenRouter key has used today's free requests; `resetAt` says when it resets |
| 502 / 503 / 504 | `MODEL_UNAVAILABLE` / `MODEL_BUSY` / `TIMEOUT` | The model failed, was busy or took too long |
| 500 | `INTERNAL` | Server error, or `OPENROUTER_API_KEY` is not set |

## Production notes

- One Node process serves the UI and API: `npm run build && npm start`.
- It sends security headers (CSP, `nosniff`, `X-Frame-Options: DENY`, no `X-Powered-By`),
  returns JSON errors without stack traces, and finishes in-flight requests on `SIGTERM`.
- Workbook generation is rate-limited per client IP in memory (`GENERATE_RATE_LIMIT` per
  minute, default 30). Behind a reverse proxy, set `TRUST_PROXY=1` so the real client IP is
  used. With several instances, move the limit to a shared store or the proxy.
- No database or file storage. Logs contain method, path, status and timing only.

## Tests

Playwright tests drive the UI and the API against mock models, so they are fast and
don't depend on OpenRouter:

```bash
npx playwright install chromium   # first time only
npm run test:e2e
```

A live smoke test runs one real prompt through the UI (needs `OPENROUTER_API_KEY`):

```bash
LIVE=1 npm run test:e2e
```

## Command-line eval

```bash
npm run eval
npx promptfoo view   # browse results
```

The suite uses `openrouter:nvidia/nemotron-3.5-super-vl:free`. Add an entry under `tests:` in
`promptfooconfig.yaml` with `vars` and `assert` checks to extend it; see the
[assertions reference](https://promptfoo.dev/docs/configuration/expected-outputs/).

## Layout

| Path | Purpose |
|------|---------|
| `app/server/` | Express API: models, criteria, promptfoo-based scoring |
| `app/server/evals/` | Evals Builder: catalog, standards, eval-set assembly, workbook, routes |
| `app/server/evals/promptfoo/` | promptfoo kit: eval-to-test mapping and zip builder |
| `app/web/src/builder/`, `app/web/src/results/` | Evals Builder and Results Dashboard pages |
| `app/web/` | React UI (Vite) |
| `app/shared/` | Types shared by server and UI |
| `tests/e2e/` | Playwright tests (UI, API, catalog, workbook, kit runs, dashboard, live smoke test) |
| `promptfooconfig.yaml`, `prompts/` | Command-line eval |
| `.env.example` | Required environment variables |
