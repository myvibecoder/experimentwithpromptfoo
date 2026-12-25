# experimentwithpromptfoo

Tools for LLM evaluations using [promptfoo](https://promptfoo.dev). Three parts:

- **Playground** (web app, `/`): type a prompt, pick a model and scoring criteria, and see the
  model's answer with a score per criterion. Nothing is stored.
- **Evals Builder** (web app, `/evals-builder`): pick an industry domain and use cases and
  download an Excel workbook of industry-standard evals for your AI application.
- **Command-line eval**: a fixed promptfoo test suite in `promptfooconfig.yaml`.

The Playground and command-line eval use free open-weight models through
[OpenRouter](https://openrouter.ai). The Evals Builder needs no model or API key.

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
4. Click **Generate Evals** to download `evals-insurance-<use cases>-<date>.xlsx`.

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
| `app/web/` | React UI (Vite) |
| `app/shared/` | Types shared by server and UI |
| `tests/e2e/` | Playwright tests (UI, API, catalog and workbook, live smoke test) |
| `promptfooconfig.yaml`, `prompts/` | Command-line eval |
| `.env.example` | Required environment variables |
