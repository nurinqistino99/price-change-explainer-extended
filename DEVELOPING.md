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

## Build the Windows installer
Needs Node.js 22.13 or later (its `node.exe` is copied into the installer) and
[Inno Setup 6](https://jrsoftware.org/isdl.php). From the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File installer\build.ps1 -Version 1.0.0
# -> dist\NovariaInsight-Setup-1.0.0.exe
```

`build.ps1` runs `npm ci` and `npm run build`, stages `build\NovariaInsight\` (node.exe, the `.output` build as
`app\`, the launcher and first-run pop-up from `installer\launcher\`, the sample, the icon, the licence), refuses to
continue if a `.env`, a database or key-like text is inside, and calls Inno Setup (`installer\setup.iss`).
Test the result on a clean Windows machine with no Node.js (SUBMISSION.md section 7).

To try the launcher without installing: `npm run build`, then
`node installer\launcher\launcher.mjs` with `$env:PCX_APP_ENTRY = ".output\server\index.mjs"` and
`$env:PCX_DATA_DIR = ".data\launcher"` (so your real settings are not touched).

**Release:** push a version tag (`git tag v1.0.0; git push origin v1.0.0`). `.github/workflows/release.yml` lints,
builds, tests, builds the installer on Windows and attaches it to the GitHub Release of that tag.

## Working rules
Branch, small commits, pull request; never commit `.env`, keys or company files. Before pushing, both must print nothing:
`git ls-files | Select-String -Pattern '(^|/)\.env$'` and `git grep -n -I -E "sk-[A-Za-z0-9_-]{20,}"`.
A new database change is a new entry in `server/db/migrations.ts`; never edit a released one.

## Where things live
| Change | File |
| --- | --- |
| Pages | `app/pages/*.vue`, `app/layouts/default.vue`, `app/assets/main.css` |
| Endpoints and permissions | `server/api/**`, `server/utils/auth.ts` (`PERMISSIONS`) |
| Validation rules | `server/utils/validation.ts` |
| Workflow, flag limit, SAP export | `server/utils/workflow.ts` |
| Re-costing rule | `server/utils/recost.ts` |
| AI prompt (versioned), limits, checks | `server/utils/ai.ts`, copy in `prompts/explain_v1.txt` |
| Import of legacy files | `server/utils/importer.ts`, `server/utils/xlsx.ts` |
| Schema | `server/db/migrations.ts` |
| Security headers, rate limits, logging | `server/middleware/01.security.ts` |
| Installed system: launcher, first-run pop-up, settings file | `installer/launcher/launcher.mjs`, `setup.html`, `setup.js`, `setup.css` |
| Installer contents and uninstall question | `installer/build.ps1`, `installer/setup.iss` |
| Release workflow | `.github/workflows/release.yml` |
| Sample data cut, AI run log export | `scripts/make-sample.mjs`, `scripts/export-ai-log.mjs` |
