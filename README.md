# Novaria Insight – Supplier & Cost Intelligence

*Price Change Explainer, extended (Scenario 2)* · "Smarter Pricing. Better Decisions."

**Author:** `Nurin Qistina Binti Zairil Anuar` · Capstone 1 · Licence: [MIT](LICENSE)

Suppliers enter their new prices on a web page and **must give the reason** for each change. The item manager
approves or rejects each submission. Procurement chooses a product and sees it re-costed with the approved prices,
compared with today's SAP cost and last year's BOM, with an AI summary of **why** it changed, every reason linked
to the submission (supplier and date) it came from.

## Demo video

https://github.com/user-attachments/assets/9d2b916b-10ba-439b-b033-41dd99b2bfe3

## Which scenario fits you?

| Your company | Use |
| --- | --- |
| Ready to let suppliers submit prices and reasons on a web page, with approval | **This repository** (Scenario 2) |
| Nothing changes: suppliers email prices, the item manager keeps the Excel price lists | **[price-change-explainer](https://github.com/nurinqistino99/price-change-explainer)** (Scenario 1) |

## The problem

Distributors ask why a product's price went up. Today the answer depends on reasons the item manager jotted down
in Excel, often blank or vague, and procurement needs about an hour per question to collect them. Here the reason is
captured **when the price is entered**, by the supplier, checked by the item manager, and the answer for a product
takes seconds. The legacy SAP system is never written to and its database is never touched: the system imports
the exported files (read only) and produces a file the item manager uses to update SAP.

## Install and use (Windows 10 and 11, 64-bit)

**Download, run, install, use.** No Node.js, Docker, terminal or database to set up: everything is inside one installer.

1. **Download** `NovariaInsight-Setup-<version>.exe` from the
   [Releases page](https://github.com/nurinqistino99/price-change-explainer-extended/releases/latest).
2. **Run it.** The installer is not code-signed, so Windows may show "Windows protected your PC": click
   **More info**, then **Run anyway**. Click Next, Finish. A Start menu and (optional) desktop shortcut are created.
3. **Open** *Novaria Insight* from the Start menu or the desktop. A small window opens; keep it open while you use
   the system and close it to stop the system. Your browser opens the system on `127.0.0.1` (this computer only).
4. **First time only:** a pop-up asks for
   - your **AI service key** (press **Test key**; **Save and start** stays off until the key is accepted). The key is
     yours and the AI service charges your account: about **USD 0.000225 per question** with gpt-6-luna
     (`submission/cost_estimate.md`). Model and service address are under *Advanced*.
   - the **folder with the SAP export files** and the **folder with the company's Excel files** (Browse…; the pop-up
     says what it found), **or** tick **Use sample data**.
   Then create the **first administrator** with your own password (there is no default password).
5. **Use it.** The administrator creates the accounts. A supplier signs in and submits a new price with its reason,
   the item manager approves it, and procurement chooses a product and reads why its cost changed.

![First-run pop-up](docs/screenshots/setup.png)

**Try it with the sample data.** The sample holds one product, **200001 RICE COOKER 1.8L**, and, in sample mode only,
four demonstration accounts with the password `Demo-Password-2026`: `sinar` and `dongguan` (suppliers), `manager`
(item manager) and `buyer` (procurement). First question: sign in as `sinar`, submit 13.00 MYR for
**100018 AIR FRYER BASKET** from 2027-01-01 with a reason; sign in as `manager` and approve it; sign in as `buyer`,
choose **200001** with the date **2027-01-01**: it is re-costed at **61.8055 MYR** (SAP today 61.6005, last year 58.0214)
with the supplier's reason. The sample uses its own database, so these accounts never appear with your real data.

**Where your data lives:** `%APPDATA%\NovariaInsight\` holds `settings.json` (the key, model and folders),
`pcx.sqlite` (accounts, submissions, audit trail; `pcx-sample.sqlite` in sample mode) and `logs\`. Nothing is
written to the install folder or to the data folders you select. The system never connects to SAP.

**Change the key or the folders:** close the system, then open **Novaria Insight settings** from the Start menu.
After changing the folders, the administrator presses *Legacy data import → Run import now*.

**Uninstall:** Windows Settings → Apps → *Novaria Insight* → Uninstall. You are asked whether to remove your data
(settings with the key, database, logs) as well; the default is to keep it.

**Troubleshooting**

| Problem | What to do |
| --- | --- |
| The page does not open | Look at the small Novaria Insight window: it shows the address (`http://127.0.0.1:<port>/`); open it in your browser. If the window closed, the reason is in `%APPDATA%\NovariaInsight\logs\server.log`. |
| Key rejected | Test key says "Key rejected by the AI service": create a new key at your AI provider, paste it again. "Could not reach the AI service": check the internet connection and, under *Advanced*, the service address. |
| Port in use | Nothing to do: the system picks the next free port (3000, 3001, …) and opens it. |
| Folder not accepted | The pop-up names what is missing: the export folder needs `SAP_EXPORT_COSTED_BOM.csv`, `SAP_EXPORT_PRICE_CONDITIONS.csv`, `SE16_LFA1.txt`, `SE16_TCURR.txt`; the company folder needs `Old Product Bom\` with the Excel sheets. Or tick **Use sample data**. |
| Account locked after 5 wrong passwords | An administrator presses *Unlock* in the account list (or wait 15 minutes). There is no password reset yet; if the only administrator's password is lost, uninstall with "remove my data" and install again. |

## Run it on a server (operators and developers)

Needs **Node.js 22.13 or later** (tested with Node.js 24 and 26) or Docker. The database is SQLite built into
Node.js; no database server.

**Docker (recommended for operators)**

```bash
cp .env.example .env        # set the values; keep DEMO_SEED=false in production
docker compose up -d --build
# open http://localhost:3000 -> first start asks you to create the administrator
```

**Without Docker**

```bash
npm ci
npm run build
npm start                   # = node .output/server/index.mjs, port 3000
```

Health check: `GET /api/health`. Operating the system (users, backup, restore, logs, secrets, outages):
**[docs/runbook.md](docs/runbook.md)**. Development and tests: [DEVELOPING.md](DEVELOPING.md).
Architecture: [ARCHITECTURE.md](ARCHITECTURE.md).

**Test accounts (demonstration only).** With `DEMO_SEED=true` and `DEMO_PASSWORD=<12+ characters>` the app
creates `sinar` and `dongguan` (suppliers), `manager` (item manager) and `buyer` (procurement), all with
`DEMO_PASSWORD`. The administrator is always created by you on the first-start page. A normal installation has
**no default account and no default password**. Try: sign in as `sinar`, submit a new price for
100018 AIR FRYER BASKET; sign in as `manager`, approve it; sign in as `buyer`, choose 200001 and a date on or after
the effective date.

## Production-ready specification: where each point is met

| ID | How |
| --- | --- |
| PR-1 Deployment | `docker compose up -d` or `npm ci && npm run build && npm start` (production build, not the dev server). Settings from environment variables (`.env.example`). Node.js ≥ 22.13 |
| PR-2 Health, logs | `/api/health` (app + database). JSON log lines with `request_id` on the console (`server/utils/log.ts`, `server/middleware/01.security.ts`). Database closed on shutdown (`server/plugins/startup.ts`) |
| PR-3 Data | SQLite with versioned migrations (`server/db/migrations.ts`), on the Docker volume `/data`. Money stored as decimal text and calculated with exact scaled integers (`server/utils/decimal.ts`), never floats. Effective dates are Malaysia calendar dates (Asia/Kuala_Lumpur); timestamps are UTC |
| PR-4 Audit | `audit_log`: logins, failed logins, locks, submissions, approvals, rejections, price changes, user changes, imports, exports, with who, when, old and new value, reason, request id. Database triggers refuse UPDATE and DELETE |
| PR-5 Backup | `npm run backup` (consistent copy while running), `npm run restore -- <file>`; tested in `tests/backup.test.ts` |
| PR-6 Accounts | Roles supplier, item manager, procurement, administrator; bcrypt (cost 12); cookie httpOnly, sameSite=strict, secure with `COOKIE_SECURE=true`; 10 sign-ins per 15 min per address; 5 wrong passwords lock the account for 15 min; admin creates, disables, unlocks; no default password |
| PR-7 Access | Every route calls `requireUser(event, group)`; a supplier's code comes from its session, never from the request (`tests/e2e.test.ts` proves another supplier gets nothing) |
| PR-8 Workflow | pending → approved / rejected (reject needs a reason) → in effect from its date; duplicate pending refused; change above `FLAG_LIMIT_PCT` (30 %) or a currency change is flagged; suppliers see each status |
| PR-9 Legacy link | `server/utils/importer.ts`: read-only import, re-runnable from Administration; unknown suppliers/items flagged in the import log; approved prices exported as `approved_prices_for_SAP.csv` |
| PR-10 Validation | zod schemas on every input (`server/utils/validation.ts`); Vue escapes all output (no `v-html`, enforced by lint); requests over 32 KB refused |
| PR-11 Hardening | CSP, nosniff, no framing, no referrer; API rate limit; no secrets or personal data in logs or browser; `npm audit --omit=dev --audit-level=high` in CI |
| PR-12 AI controls | Server only; 25 s timeout, retry; fallback to the raw reasons; per-user limit (20/h); daily cost cap (`AI_DAILY_CAP_USD`); prompt version `explain_v1`; only item, change and submission reasons are sent; every cited submission and number checked; every call logged (`ai_calls`) |
| PR-13 Tests, CI | `npm test`: re-costing, validation, permissions, approval flow, AI controls, backup, and an end-to-end test of the main journey on the production build. `.github/workflows/ci.yml` runs lint, type check, build, tests, audit |
| PR-14 Usability | Works on phone and desktop; labelled fields, keyboard use, visible focus, plain error messages; loading, empty and failure states; English |
| PR-15 Capacity | `npm run loadtest` (20 users for 30 s); result in `submission/capacity.md`. The AI answer shows progress and falls back after 25 s |
| PR-16 Runbook | [docs/runbook.md](docs/runbook.md) |
| PR-17 Data protection | Supplier data limited to code, name, country, currency (no address or contact); retention and PDPA notes in the runbook |

**Simulated:** email (notifications are written to the log as `notify.item_manager`); HTTPS (use the reverse proxy
in the runbook and set `COOKIE_SECURE=true`); writing to SAP (the export file stands in for it); single sign-on.

**Not built (time):** the Windows installer of SUBMISSION.md section 3 for this scenario (Docker and `npm start` are
the supported ways to run it); password reset by email; an AI evaluation as large as Scenario 1's.

## How the re-costing works

SAP costs an item as the **average of its suppliers' prices** valid on the costing date, converted with the exchange
rate of that date, times the BOM quantity (worked out from CS03 and the exported files; `GET /api/procurement/verify`
shows the check: all 48 items rebuilt within SAP's 2-decimal price rounding, 29 exactly). Because the export shows
prices rounded to 2 decimals, the re-costing starts from SAP's own unit cost and adds the exact change each approved
price makes to its supplier's share of the average. With no submission it reproduces today's cost exactly
(`tests/recost.test.ts`: 200001 = 61.6005 MYR).

## Assumptions

- Cost means material cost (SAP costed BOM and the old sheet's `TOTAL MATERIAL COST`).
- A submitted price uses the exchange rate of SAP's costing date, so the comparison shows price changes, not
  currency moves.
- An approved price is in effect from its effective date until a later approved price for the same supplier and item.
- Suppliers submit only for items SAP already lists for them; a new supplier is added in SAP first.

## Risks and when not to trust the answer

- The AI only groups reasons; it is checked for invented submissions and numbers, not for meaning. Read the quoted
  reason before forwarding it.
- A reason is what the supplier claimed; the item manager's approval is the only check of it.
- Until the item manager enters approved prices in SAP, SAP's cost and the re-costed cost differ (shown side by side).
- Items with no approved submission show "No reason recorded": the change came from SAP or last year's prices.
- One server process: rate limits and sessions are per process; run one instance.

## Time saved

Assumptions: product with 15 items, about 12 changed, 3 suppliers each; 40 submissions per year round.

| Step | Before (minutes) | After (minutes) |
| --- | ---: | ---: |
| Download new BOM from SAP and tidy it | 5 | 0 |
| Compare with last year's BOM | 20 | 0 (re-costing, measured < 1 s) |
| Open each item's price list, find the supplier remarks | 40 | 0 |
| Chase suppliers for missing reasons | 10 | 0 (reason required at submission) |
| Choose product, wait for the answer | – | 0.5 (measured 6.2 s with AI) |
| Read, check, write the answer for the distributor | 10 | 5 |
| **Total per question** | **85** | **5.5** |
| Item manager, per submission: read email, type price and reason into Excel | 6 | 2 (review and approve on the page) |

**Time saved: about 79 minutes per question (93 %), and about 4 minutes per submission for the item manager.**
`<measure the "after" minutes on your own run and update>`

## Cost

AI cost per question is logged in the `ai_calls` table (Administration → AI use per day). With gpt-6-luna
(USD 0.10 / 0.50 per million tokens) a question uses about 1,000 tokens in and 300 out: about **USD 0.0003**.
See [submission/cost_estimate.md](submission/cost_estimate.md).

## Improvement plan

**Prototype.** Next: password reset by email; a Windows installer; showing pending submissions as "what will
change next"; a second-model check of the AI summary's meaning; Postgres if more than one server is needed.

**Rolling out to real suppliers.** Start with the 5 suppliers behind most of the cost; the item manager keeps
entering prices for suppliers who will not use the page (an "on behalf of" submission, recorded in the audit
trail). Approval stays with the item manager; procurement reads only. SAP stays in step through the export file
until an SAP integration (IDoc or BAPI by the SAP team) replaces the manual entry.

| Order | What | Why | Effort, cost | Who changes | Risks |
| --- | --- | --- | --- | --- | --- |
| 1 | Pilot with 5 suppliers, HTTPS server | Proves the reason capture | 2 weeks; small VM ≈ RM 100/month | Item manager, 5 suppliers | Low supplier uptake |
| 2 | All suppliers, "on behalf of" entry | One place for every price | 1 month | Item managers | Double entry during change |
| 3 | Automatic SAP update | Removes manual keying | 1–2 months, SAP team | IT | SAP change control |

## Repository

`app/pages/` the pages · `server/api/` the endpoints · `server/utils/` the logic (re-costing, workflow, AI, import) ·
`server/db/migrations.ts` the schema · `tests/` the tests · `scripts/` backup, restore, load test, sample cut, AI log export ·
`installer/` Windows installer and first-run pop-up · `prompts/` the AI prompt · `logs/` the AI run log ·
`sample_data/` small sample of the legacy files · `docs/` runbook and diagram · `submission/` evidence.
