# Step 7-E1/E2 — private system recommendation API and runtime quality overlay

## Scope
- New endpoint `POST /api/recommendation/v2/system`, JSON `{plan: <existing schemaVersion 2 plan>}`. Separate from existing `/api/recommendation/v2` and its handoff contract. No UI wiring, handoff token, replacement, save/share/print or public activation.
- New shared TS search module is called by both D7–D9 replay and E1/E2; policy weights, calibration, fallback and bounded profiles unchanged. Not exhaustive or measured system performance.
- Runtime quality overlay adds only absent unambiguous fields, preserves source docs, excludes entire conflicting or raw-missing records per D10. D9 allowed nonconflicting fields on conflict listings; E1/E2 may differ. Historical D10 report: 5536 records, 5060 additive, 64 held, 412 unchanged, 35690 safe field values. CLI checks both hold/addition counts against the original snapshot.
- Source documents fetched afresh for baseline, A and B (deduplicated by build). RAM uses original listing ID, then recomputes projection and total price; synthetic IDs never sent to DB. If any source differs or is absent, response 409, no partial result. Other fresh-reader failures produce sanitized error. No promise of real stock, price after read, or a single atomic read across multiple builds.
- Response `system-selected` contains `base`, optional `improved`, `meta`, plan, calibration, verification timestamp and limitations. `build.parts.price` is line total; `quantity` and `unitPrice` are explicit. No raw specs, canonical listing IDs, handoff ticket or browser write authorization. Unknown physical checks remain unknown.
- Local dataset only; route demands development mode, `COMPUTERZONE_V2_SYSTEM_RESEARCH=true`, `COMPUTERZONE_V2_BENCHMARK_PROFILE=local-research-v1`, exact external dataset SHA, existing read-only live gate and exact project `computerzone-176e4`, then existing token/UID allowlist. No OpenAI transport. Do NOT enable live reads without separate approval. Per-route process-local concurrency guard, no public load protection.

## Offline verification (no Firestore or external API)
Run from repository root after applying patch. Use original `catalog-*.json`, not `quality-catalog-*.json`.

```powershell
$snapshot = Get-ChildItem C:\computerzone\step7-data -Filter "catalog-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
$dataset = "C:\computerzone\step7c2\research\research-dataset.json"
$report = "C:\computerzone\step7-data\system-api-replay-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/run-system-api-replay.mjs --replay $snapshot --dataset $dataset --output $report
```

Pinned original digest and research dataset digest checked. 45 scenarios; runtime hold counts must match D10 report. The CLI directly exercises HTTP-body handler with in-memory catalog reader, not Next.js server/auth. Report should not contain raw specs or DB IDs; source snapshot remains local. Actual catalog replay, full Next.js build and browser integration require verification on user's PC. No DB migration, benchmark collection, or Step 9 performed.
