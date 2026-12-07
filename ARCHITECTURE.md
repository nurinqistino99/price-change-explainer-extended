# Architecture

![Architecture](docs/architecture.png)

## Parts

| Part | Legacy or new | Files |
| --- | --- | --- |
| SAP (SQL Server) and its EXPORT screen | Legacy, unchanged, **never connected to** | – |
| `exports/` SAP downloads, `company_files/Old Product Bom` | Legacy files, read only | `SAP_EXPORT_COSTED_BOM.csv`, `SAP_EXPORT_PRICE_CONDITIONS.csv`, `SE16_LFA1.txt`, `SE16_MARA.txt`, `SE16_TCURR.txt`, `OldBOM_FY2025_*.xlsx` |
| Nuxt app (pages + server routes) | New | `pages/`, `server/` |
| SQLite database | New | `/data/pcx.sqlite` (Docker volume); `%APPDATA%\NovariaInsight\pcx.sqlite` when installed |
| Launcher and first-run pop-up (installed system) | New | `installer/launcher/` |
| Approved-price export | New, for the item manager to key into SAP | `approved_prices_for_SAP.csv` |

## Two layouts

| | Running from source / on a server | Installed on Windows (installer) |
| --- | --- | --- |
| Started by | `npm start` or `docker compose up` | Start menu shortcut → bundled `node\node.exe` running `launcher\launcher.mjs` |
| Program | `.output/server/index.mjs` | `{install folder}\app\server\index.mjs` (same build), read only |
| Settings | `.env` / container environment | `%APPDATA%\NovariaInsight\settings.json`, written by the first-run pop-up, passed to the server as environment variables by the launcher |
| Database | `DB_PATH` (`/data/pcx.sqlite` in Docker) | `%APPDATA%\NovariaInsight\pcx.sqlite` (`pcx-sample.sqlite` in sample mode) |
| Legacy files | `LEGACY_EXPORTS`, `LEGACY_COMPANY` | the two folders chosen in the pop-up, or `{install folder}\sample_data` |
| Address | `PORT` (3000), behind an HTTPS reverse proxy | `127.0.0.1` only, first free port from 3000; the browser opens it |
| Logs | stdout (JSON lines) | `%APPDATA%\NovariaInsight\logs\server.log`, `launcher.log` |

The first-run pop-up is a small page served by the launcher on `127.0.0.1` (first free port from 8770) until the
settings are saved. It accepts requests only from this computer with a `Host` of `127.0.0.1`/`localhost` and a
per-run token, can only write `settings.json`, and returns the key only masked (last four characters). **Test key**
calls `GET <service address>/models` once; **Save and start** is refused until that test passed. Folders are only
listed, never changed.

## Path of one submission

| # | Step | File |
| --- | --- | --- |
| 1 | Supplier signs in | `pages/login.vue` → `server/api/auth/login.post.ts` → `utils/auth.ts` |
| 2 | Supplier sees only its items (from SAP price conditions) | `pages/supplier.vue` → `server/api/supplier/items.get.ts` |
| 3 | Form checked in the page, then on the server (zod) | `pages/supplier.vue`, `utils/validation.ts` |
| 4 | Linked to item and supplier, duplicates refused, large change flagged, audit row | `server/api/supplier/submissions.post.ts` → `utils/workflow.ts` `createSubmission` |
| 5 | Item manager approves or rejects with a reason; audit rows | `pages/manager.vue` → `server/api/manager/submissions/[id].post.ts` → `decide` |
| 6 | Approved prices exported for SAP | `server/api/manager/export.get.ts` → `sapExportCsv` |
| 7 | Procurement: re-cost, compare with SAP and last year | `pages/procurement.vue` → `server/api/procurement/explain.post.ts` → `utils/recost.ts` |
| 8 | AI summary, checked, or fallback | `utils/ai.ts` |

## Endpoints and who may call them

| Endpoint | Who |
| --- | --- |
| `GET /api/health`, `GET/POST /api/setup` (POST only while no account exists), `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | anyone |
| `GET /api/supplier/items`, `GET/POST /api/supplier/submissions` | supplier (own supplier code from the session) |
| `GET /api/manager/submissions`, `POST /api/manager/submissions/:id`, `GET /api/manager/export` | item manager |
| `GET /api/procurement/products`, `POST /api/procurement/explain`, `GET /api/procurement/verify` | procurement, item manager |
| `GET/POST /api/admin/users`, `POST /api/admin/users/:id`, `GET /api/admin/suppliers`, `POST /api/admin/import`, `GET /api/admin/import-runs`, `GET /api/admin/audit`, `GET /api/admin/ai-usage` | administrator |

## How SAP stays in step without writing to it
SAP → (EXPORT screen) → files → read-only import into our database. Approved prices → `approved_prices_for_SAP.csv`
→ the item manager keys them into SAP (ME11/ME12) → the next SAP export shows them → the next import brings them in.
Until then the procurement page shows SAP's cost and the re-costed cost side by side.

## Protection points
- **AI key:** only in the server's environment (`AI_API_KEY`), used only in `utils/ai.ts`; never sent to the browser
  (the pages call our API, never the AI service) and never logged.
- **Supplier text and the AI:** reasons are sent as JSON values marked untrusted in the prompt; the answer is
  accepted only if every cited submission and every number exists in the data; otherwise the raw reasons are shown.
- **Supplier text in the page:** Vue escapes all text; `v-html` is forbidden by lint; the SAP export neutralises
  cells starting with `= + - @`.
- **Access:** session cookie (httpOnly, sameSite=strict, secure behind HTTPS); every route checks the role;
  supplier data is filtered by the session's supplier code; mutating requests need the `X-Requested-With: pcx`
  header; rate limits; security headers.
- **Settings:** environment variables only (`.env` locally, `env_file` in Docker). Installed system: the launcher
  reads `%APPDATA%\NovariaInsight\settings.json` (outside the install folder, never in the repository, the installer
  or a log) and passes the values to the server as environment variables; the browser never receives the key.
