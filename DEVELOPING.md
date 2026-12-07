# Developing

Node.js 22.13 or later (24 LTS recommended), npm, Git. Docker for the production deployment.

```powershell
git clone https://github.com/nurinqistino99/price-change-explainer-extended.git
cd price-change-explainer-extended
npm install                      # also runs `nuxt prepare`
Copy-Item .env.example .env      # set DEMO_SEED=true and a DEMO_PASSWORD for local testing only
npm run dev                      # development server at http://localhost:3000
```

Production build locally: `npm run build` then `npm start`.

## Tests
- `npm test`: unit tests (re-costing, decimals, validation, permissions, accounts, approval flow, AI controls,
  backup/restore) and the end-to-end test of the main journey. The end-to-end test needs the production build:
  run `npm run build` first (CI does). No test calls the AI service.
- `npm run lint`, `npm run typecheck`: also run by CI (`.github/workflows/ci.yml`).
- `npm run loadtest` against a running production server (see `submission/capacity.md`).

## Working rules
Branch, small commits, pull request; never commit `.env`, keys or company files. Before pushing, both must print nothing:
`git ls-files | Select-String -Pattern '(^|/)\.env$'` and `git grep -n -I -E "sk-[A-Za-z0-9_-]{20,}"`.
A new database change is a new entry in `server/db/migrations.ts`; never edit a released one.

## Where things live
| Change | File |
| --- | --- |
| Pages | `pages/*.vue`, `layouts/default.vue`, `assets/main.css` |
| Endpoints and permissions | `server/api/**`, `server/utils/auth.ts` (`PERMISSIONS`) |
| Validation rules | `server/utils/validation.ts` |
| Workflow, flag limit, SAP export | `server/utils/workflow.ts` |
| Re-costing rule | `server/utils/recost.ts` |
| AI prompt (versioned), limits, checks | `server/utils/ai.ts` |
| Import of legacy files | `server/utils/importer.ts`, `server/utils/xlsx.ts` |
| Schema | `server/db/migrations.ts` |
| Security headers, rate limits, logging | `server/middleware/01.security.ts` |
