# Prompts

| File | Used by | Notes |
| --- | --- | --- |
| `explain_v1.txt` | `server/utils/ai.ts` (`PROMPT`, `PROMPT_VERSION = 'explain_v1'`) | System prompt for the procurement explanation. The user message is the JSON built by `buildPayload()`: product, the changed items (top 6) and each approved submission's id, supplier, date and reason. |

The server keeps the prompt inside `server/utils/ai.ts` so it is compiled into the build; this folder holds the same
text for review. `tests/ai.test.ts` fails if the two differ, so change both in the same pull request and raise the
version (`explain_v2`) when the wording changes. Every AI call records the prompt version in the `ai_calls` table.
