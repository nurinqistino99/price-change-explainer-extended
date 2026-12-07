# Capacity (PR-15)

Command (production build running, demo accounts on):
`$env:BASE_URL="http://localhost:3000"; $env:USERNAME="buyer"; $env:PASSWORD="<DEMO_PASSWORD>"; npm run loadtest`

Result: `<paste the JSON line: users 20, requests, errors, p50_ms, p95_ms>` (target: p95 under 1000 ms, 0 errors).
The AI answer is not part of this test; it shows "Working…" and falls back after 25 seconds.
