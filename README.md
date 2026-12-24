# experimentwithpromptfoo

Playground for LLM evaluations using [promptfoo](https://promptfoo.dev). Two parts:

- **Playground web app**: type a prompt, pick a model and scoring criteria, and see the
  model's answer with a score per criterion. Nothing is stored.
- **Command-line eval**: a fixed promptfoo test suite in `promptfooconfig.yaml`.

Both use free open-weight models through [OpenRouter](https://openrouter.ai).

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
| `app/web/` | React UI (Vite) |
| `app/shared/types.ts` | Types shared by server and UI |
| `tests/e2e/` | Playwright tests (UI, API, live smoke test) |
| `promptfooconfig.yaml`, `prompts/` | Command-line eval |
| `.env.example` | Required environment variables |
