# Cost estimate

**Model:** `gpt-6-luna` (OpenAI), **USD 0.10 per million input tokens** and **USD 0.50 per million output tokens**
(https://developers.openai.com/api/docs/pricing, read 2026-12-07). The same rates are set in `.env`
(`AI_PRICE_IN_PER_M`, `AI_PRICE_OUT_PER_M`), so the system logs the cost of every call itself.

Each procurement question is one AI call. Only the changed items (top 6) and their approved submissions (id, supplier,
date, reason) are sent with the prompt `prompts/explain_v1.txt`.

## Estimate (before measuring) and the run log

**Run log:** `logs/ai_calls.csv`, exported with `npm run ailog` on 2026-12-07: **3 questions** on product 200001
(the demo run and the two evaluation runs in `submission/evaluation.md`), all answered by the AI and all passing the checks.

| | Tokens in | Tokens out | USD per question |
| --- | ---: | ---: | ---: |
| Estimate before measuring | 1,200 | 300 | 0.000270 |
| **Measured: average of the 3 logged calls** | **503** | **350** | **0.000225** |
| Difference | −58 % | +17 % | **−17 %** |

`0.000225 = 503 × 0.10 / 1,000,000 + 350 × 0.50 / 1,000,000`. Total for the 3 calls: 1,510 tokens in, 1,049 out,
USD 0.000676.

**Gap explained:** the cost per question is 17 % below the estimate, inside the 20 % limit. The input was over-estimated
because only up to 6 changed items with their submissions are sent, not the whole BOM (about 500 tokens with the prompt,
not 1,200). The answer was a little longer than expected (350 vs 300 tokens), and output tokens cost 5 times more than
input tokens, so the two errors partly cancel. One of the 3 calls was answered by `gemini-3.5-flash-lite` during the
model comparison; its cost was logged with the gpt-6-luna rates in `.env`, so the cost column is the gpt-6-luna price
for the same tokens.

## Monthly cost

| Volume | Why | USD per month |
| --- | --- | ---: |
| 200 questions | about 10 working days of price reviews × 20 questions (one per product per buyer and review) | **0.045** |
| 2,000 questions | ten times that, a large purchasing team | 0.45 |

The daily cap `AI_DAILY_CAP_USD` (default USD 1.00, about 4,400 questions at the measured cost) stops AI calls for the
rest of the day if reached; the page then shows the suppliers' raw reasons instead. Per user, `AI_RATE_PER_HOUR`
(default 20) limits how often one person can ask.
