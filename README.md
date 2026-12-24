# experimentwithpromptfoo

Playground for LLM evaluations using [promptfoo](https://promptfoo.dev).

## Setup

Requires Node.js 22.22+, 24.15+ or 26+ (promptfoo refuses Node 25).

```bash
cp .env.example .env   # then add your ANTHROPIC_API_KEY
```

## Run the eval

```bash
npx promptfoo@latest eval --env-file .env
```

View the results in the browser:

```bash
npx promptfoo@latest view
```

## Layout

| Path | Purpose |
|------|---------|
| `promptfooconfig.yaml` | Providers, prompts and test cases |
| `prompts/` | Prompt templates (`{{var}}` placeholders) |
| `.env.example` | Required environment variables |

## Adding tests

Add an entry under `tests:` in `promptfooconfig.yaml` with `vars` for the prompt and
`assert` checks (`icontains`, `javascript`, `llm-rubric`, and so on). See the
[assertions reference](https://promptfoo.dev/docs/configuration/expected-outputs/).

To compare models, add more entries under `providers:`.
