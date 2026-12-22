# Evals

Repeatable checks of the prompts in `lib/prompts/` against fixed cases. Run them
before and after changing a prompt or a model.

| Command | What it does | Cost |
|---|---|---|
| `pnpm test` | Unit tests for the scoring rules (no model calls) | free |
| `pnpm eval` | All cases: themes, 10 questions, 2 live ChatGPT answers each, plus the extraction set | ~35¢ |
| `pnpm eval --answers 0` | Themes, questions and extraction only | ~5¢ |
| `pnpm eval --case isgen` | One case | less |
| `pnpm eval --runs 3` | Repeat each case, to see how stable a prompt is | ×3 |
| `pnpm eval --save-baseline` | Store this run's pass rates as the baseline | — |
| `pnpm eval:capture site.com "City, ST"` | Snapshot a new business for `cases.json` | ~1¢ |

## Files
- `cases.json`: the businesses. Website facts are snapshots, so a site changing doesn't change the test. `expect.themeWords` lists the product lines the themes must cover; `expect.brands` must never appear in questions.
- `extraction.json`: hand-written AI answers with the options a reader would take from them.
- `checks.ts`: the rules. Plain code, no AI judge: the same output always gets the same score. Each rule mirrors a line of a prompt.
- `baseline.json`: pass rates of the accepted version. A run exits 1 if any check drops 10+ points below it.
- `results/`: every run's full output (gitignored).

The AI result cache is switched off during evals (`LLM_CACHE=off`), so every run calls the models.
