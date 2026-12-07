# Cost estimate

Model: gpt-6-luna, USD 0.10 per million input tokens and USD 0.50 per million output tokens
(https://developers.openai.com/api/docs/pricing, read 2026-12-07 `<confirm>`).

Each procurement question is one AI call. The input is only the changed items (up to 6) and their submissions
(supplier, date, reason): about 800–1,500 tokens with the prompt; the answer about 150–400 tokens.

| | Tokens in | Tokens out | USD |
| --- | ---: | ---: | ---: |
| One question (estimate) | 1,200 | 300 | 0.00027 |
| 200 questions a month | | | 0.05 |

**Check against the log:** every call is in the `ai_calls` table with its tokens and cost (Administration → AI use
per day). `<after your demo run, copy the numbers from that table here and compare; explain any gap above 20 %>`

The daily cap `AI_DAILY_CAP_USD` (default USD 1.00) stops AI calls for the rest of the day if reached.
