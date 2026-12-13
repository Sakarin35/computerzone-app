# 7-E3/E4/E5 — private integrated recommendation UI

## Scope and prerequisites
- E1/E2 API and quality persistence code installed, DB migration separately verified (2026-12-13 reports: 5060/5060, 35690 added values and 35690 evidence entries, 64 held, 412 unchanged).
- Existing `/recommend-survey/v2` unchanged; result page selects new `RecommendationSystemLive` only in development mode with server-side `COMPUTERZONE_V2_SYSTEM_RESEARCH=true`. Existing route remains default otherwise; no fallback within an integrated request. Existing demo stays separate synthetic preview. No public deployment.
- Explicit login and button press before POST `/api/recommendation/v2/system`. Same server flags, ADC, project/UID allowlist and external pinned dataset as E1/E2. No OpenAI transport. Cancellation stops waiting, not server-side compute. No automatic requests on mount.
- Browser validates request plan, policy/dataset versions, total/remaining, budget groups, quantity × unit price, RAM capacity/modules, SSD capacity and declared limits, source links, statuses. Rejects unsupported/malformed responses; not a substitute for server physical verification. Type-only imports of server types; no backend or credentials in client bundle.
- A′ and optional B summary; actual price/quantity differences, same series/unit/proxy benchmark comparisons, selected detail tab. All eight slots described, integrated VGA explicitly not purchased; support checks and unknowns visible. Unit price and purchase count distinguished from modules and capacity. Link upper bounds not measured performance; timestamps are selected document rechecks, not crawl timestamps. No false purchase-ready state. No handoff to legacy single-unit quote, save, share, print, replacement or budget proposals. Those are separate next steps.
- Client link allowlist corresponds to this pinned research dataset: OpenBenchmarking, Puget Systems, Blender Open Data. Dataset replacement requires explicit review of versions and allowed publishers.
- Persisted fields are used by existing overlay but raw conflict checks still run. No new DB writes, normalization changes, algorithm weight changes, or crawler changes. Performance optimization, post-migration real HTTP verification and whole app build remain open.

## Offline regression
From repository root (dependencies installed):
```powershell
node --test tests/*.test.cjs tests/*.test.mjs
$report = Get-ChildItem C:\computerzone\step7-data -Filter 'system-api-replay-*.json' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
node scripts/step7/audit-system-client-replay.mjs $report
npx tsc --noEmit
npm run build
```
Retained pre-migration replay expected: 45 responses, 42 selected, 19 improved, 3 empty, 61 builds, 488 slot explanations, 0 invalid. This is a response-contract audit, not a new search, browser render, or live Firebase call. No source data copied into patch.

## Private local browser smoke test (actual read cost)
On your PC, only when ready to query actual Firestore, use read-only ADC and existing Firebase login configuration. Do not expose dev server or share credentials. Use the original external file location (or update to its actual absolute path).
```powershell
$env:COMPUTERZONE_V2_SYSTEM_RESEARCH = 'true'
$env:COMPUTERZONE_V2_BENCHMARK_PROFILE = 'local-research-v1'
$env:COMPUTERZONE_V2_BENCHMARK_FILE = 'C:\computerzone\step7c2\research\research-dataset.json'
$env:COMPUTERZONE_V2_LIVE_READS = 'true'
$env:COMPUTERZONE_V2_PROJECT_ID = 'computerzone-176e4'
$env:GOOGLE_CLOUD_PROJECT = 'computerzone-176e4'
$env:COMPUTERZONE_V2_ALLOWED_UIDS = '<existing approved UID>'
$env:COMPUTERZONE_V2_CATALOG_CACHE = 'false'
npm run dev -- --hostname 127.0.0.1
```
Open `http://127.0.0.1:3000/recommend-survey/v2`, sign in with allowed UID. Submit QHD gaming/1.5m balanced, then one 4K editing/2.5m if needed. Press `통합 추천 요청` once per plan. Each ready request may read the full catalog and selected records; no writes. Verify A′/B (B may be absent), sum, RAM purchase quantity vs modules, benchmark attribution, unknown physical and cooling evidence, policy versions, actual selected recheck time. Check 3D modeling (no benchmark, no catalog reader expected in current handler). No screenshot of credentials/UID/token. Stop server and clear temporary env flags or close shell afterwards. If `503`, check gates, external file hash, ADC; if `409`, price/spec changed, request again. Do not run migration again.

## Validation limits
Pure TS strict check and TSX transpilation plus regression tests, not a full Next/React browser build in this environment (dependencies unavailable). Real UI and HTTP test on user's PC required. Existing server result lacks actual crawl timestamp, stock, images and canonical IDs; do not fabricate these. Exact support evidence remains incomplete. Step 9 and new benchmark collection excluded.
