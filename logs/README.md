# Run log of AI calls

`ai_calls.csv` is exported from the `ai_calls` table of the production database with

```powershell
npm run ailog
```

One row per question asked on the procurement page:

| Column | Meaning |
| --- | --- |
| `at` | time of the call (UTC) |
| `product` | finished product asked about (the input: its changed items and approved submissions, built by `buildPayload()` in `server/utils/ai.ts`) |
| `model`, `prompt_version` | model from `AI_MODEL`, prompt from `prompts/` |
| `status` | `ok` = AI answer passed the citation and number checks; otherwise the reason the raw supplier reasons were shown instead |
| `tokens_in`, `tokens_out` | tokens reported by the AI service |
| `cost_usd` | tokens × `AI_PRICE_IN_PER_M` / `AI_PRICE_OUT_PER_M` |
| `seconds` | time for the answer |

No key, user name or supplier text is written to this file. The AI's answer text itself is shown on the page and is not
stored. `submission/cost_estimate.md` is checked against this file.
