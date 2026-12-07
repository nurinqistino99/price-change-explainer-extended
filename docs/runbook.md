# Runbook (PR-16)

For the person who installs and operates the system. Commands are for Linux or PowerShell with Docker.

## Install
1. Install Docker (or Node.js 22.13+ for running without Docker).
2. `git clone <repository>` and `cd price-change-explainer-extended`
3. `cp .env.example .env` and fill in the settings below.
4. Put the SAP export folder and the company files folder where the container can read them (default: `./sample_data`,
   set `LEGACY_DIR=/path/to/legacy` with sub-folders `exports/` and `company_files/`).
5. `docker compose up -d --build`
6. Open `http://<server>:3000` and create the first administrator (only possible while there are no accounts).

## Configuration (environment variables, see `.env.example`)
| Setting | Meaning |
| --- | --- |
| `DB_PATH` | Database file. In Docker `/data/pcx.sqlite` on the volume `pcx-data` |
| `LEGACY_EXPORTS`, `LEGACY_COMPANY` | Folders with the SAP export files and the company files (read only) |
| `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` | AI service. Empty key = no AI, raw reasons shown |
| `AI_TIMEOUT_MS`, `AI_RATE_PER_HOUR`, `AI_DAILY_CAP_USD`, `AI_PRICE_IN_PER_M`, `AI_PRICE_OUT_PER_M` | AI limits and cost |
| `FLAG_LIMIT_PCT` | Changes above this percentage are flagged for the item manager (default 30) |
| `COOKIE_SECURE` | `true` when users reach the app over HTTPS |
| `TRUST_PROXY` | `true` only behind a reverse proxy that sets `X-Forwarded-For` |
| `DEMO_SEED`, `DEMO_PASSWORD` | Demonstration accounts. **Never `true` in production** |

## HTTPS (reverse proxy)
Put a reverse proxy in front, for example Caddy: `pcx.example.com { reverse_proxy localhost:3000 }`. Then set
`COOKIE_SECURE=true` and `TRUST_PROXY=true` and restart.

## Start, stop, update
- Start: `docker compose up -d` · Stop: `docker compose down` (data stays on the volume) · Status: `docker compose ps`
- Update: `git pull && docker compose up -d --build`. Migrations run automatically at start.
- Without Docker: `npm ci && npm run build && npm start`; stop with Ctrl+C (the database is closed cleanly).

## Users
- Administrator → Administration → Create an account (role; supplier accounts are tied to one SAP supplier).
- Give the password to the person by phone or in person, never by email together with the username.
- Disable a user who leaves (ends their sessions at once). Unlock a locked account after checking with the person.

## Import of legacy data
Runs at the first start. Run again after each new SAP export: Administration → Run import now. The import log shows
counts and flags (unknown suppliers or items). The legacy files are never changed.

## Backup and restore
- Backup (safe while running): `docker compose exec app npm run backup` → `/data/../backups` inside the container;
  without Docker `npm run backup` → `./backups/`. Copy backup files to another machine every day.
- Restore: **stop the app**, then `npm run restore -- backups/pcx-YYYYMMDD-HHMMSS.sqlite`, then start the app.
  The previous database is kept as `pcx.sqlite.before-restore-<time>`.
- Tested: `tests/backup.test.ts` makes a submission, backs up, deletes it, restores, and finds it again.

## Rotating secrets
- AI key: create a new key at the provider, put it in `.env`, `docker compose up -d`, then revoke the old key.
- Sessions: to sign everyone out, run `docker compose exec app node -e "const {DatabaseSync}=require('node:sqlite');new DatabaseSync(process.env.DB_PATH).exec('DELETE FROM sessions')"`.
- Passwords: users change them through the administrator (disable the account and create a new one).

## Reading logs
`docker compose logs -f app`. Each line is JSON: `time`, `level`, `msg`, and for requests `request_id`, `method`,
`path`, `status`, `ms`. A user can quote the `X-Request-Id` response header; search the log for it. AI calls are
`msg: "ai.call"` with tokens and status. No passwords, keys or supplier contact data are logged.

## When something is down
- **AI service down or slow:** nothing to do urgently. The procurement page shows the comparison and the raw
  reasons ("showing the raw reasons"). Check the provider's status page and `AI_API_KEY` credit.
- **Daily AI cost cap reached:** answers continue without AI until midnight (Malaysia time). Raise
  `AI_DAILY_CAP_USD` if the use is genuine.
- **Database error (`/api/health` says degraded, HTTP 503):** check free disk space and the volume; restart; if the
  file is damaged, restore the latest backup.
- **App does not start:** `docker compose logs app`; a wrong setting is named in the log.

## Data protection (PR-17, PDPA)
- Personal data held: user name, display name, hashed password, and the user's actions in the audit trail. Supplier
  records hold only the company code, name, country and currency from SAP; no contact persons, emails or addresses.
- Purpose: price submissions and their approval. Access is limited by role.
- Retention: audit records and submissions are kept for 7 years (business records); accounts of people who leave are
  disabled at once and removed from the user list after 1 year; backups are kept for 30 days.
- A person may ask for a copy of their data; the administrator exports their audit entries from Administration.
- Data does not leave the server except the AI request (item names, change amounts, supplier names and reasons; no
  personal data) sent to the AI provider.
