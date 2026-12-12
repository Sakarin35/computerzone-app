# Step 7-E — permanent additive quality fields

## Scope and safety
- Reuse a NEW verified Step3 Firestore backup (`catalog.jsonl` and `manifest.json`). Do not use the old pre-Step3 backup. `plan` mode is entirely offline. Keep backup and reports private, and stop crawler/other spec writes while migrating.
- D10 historical expected 5,060 additive docs / 35,690 values, 64 held. Current counts may differ (fresh backup, existing evidence conflicts). Review the actual plan summary before authorizing writes.
- Add only absent parser-derived `specsData.<field>` and missing matching `specsEvidence.<field>`; no change to existing data/overrides/meta, raw specs, screening, price, IDs, user data or unrelated fields. Existing evidence conflicts held. The plan is deterministically regenerated from the backup and checked with its SHA-256. Exact project/default DB and ADC required. Guarded original/after fingerprints include source text, name, description and structured evidence; price and unrelated fields deliberately ignored.
- Preflight checks counts and planned records, pilot at most one per slot, full apply requires pilot records confirmed applied. Each write runs in a transaction with fresh guard; repeat safe. A failure may leave a partial migration, no global atomicity. Rerun same backup/plan after inspecting report; never blindly overwrite mismatches.
- `rollback` removes only the additions from this plan (and a map only if it did not exist before), with exact post-state guard. It cannot undo later legitimate spec changes; do not run against changed specs. Keep the original backup for recovery. Local backup not equivalent to managed PITR.
- Existing runtime overlay continues conflict validation. Persisted fields are read as structured data; no cache fast-path or guaranteed speedup yet. Existing crawler example defaults to quality; JSONL preview/compare defaults to quality, but actual crawler repository must integrate the adapter, not deployed by this patch. No new data collection, external AI, or public activation.
- `inspectionDocumentReads` counts getAll results only; transaction operations separately, actual billing/retries/count query reads not measured.

## Windows PowerShell (repository root)
```powershell
$env:GOOGLE_CLOUD_PROJECT = "computerzone-176e4"
# Configure ADC with a trusted local account authorized for intended Firestore operations.
node scripts/step3/backup-firestore.mjs
# Choose the exact NEW completed backup path printed by previous command:
$backup = "C:\computerzone\computerzone-app\backups\firestore-step3\<new timestamp>"
$dir = "C:\computerzone\step7-data"
New-Item -ItemType Directory -Force $dir | Out-Null
$plan = Join-Path $dir ("quality-persist-plan-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".json")
node scripts/step7/persist-quality-fields.mjs --mode plan --backup $backup --output $plan
$sha = (Get-Content $plan -Raw | ConvertFrom-Json).planSha
```
After reviewing counts, run each separately; if failure STOP, inspect report. `--output` must be a new external path. Read/write operations require network and Firestore IAM.
```powershell
node scripts/step7/persist-quality-fields.mjs --mode preflight --backup $backup --plan-sha $sha --output (Join-Path $dir ("quality-preflight-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".json"))
node scripts/step7/persist-quality-fields.mjs --mode pilot --backup $backup --plan-sha $sha --confirm WRITE_QUALITY_PILOT --output (Join-Path $dir ("quality-pilot-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".json"))
node scripts/step7/persist-quality-fields.mjs --mode verify-pilot --backup $backup --plan-sha $sha --output (Join-Path $dir ("quality-verify-pilot-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".json"))
node scripts/step7/persist-quality-fields.mjs --mode apply --backup $backup --plan-sha $sha --confirm WRITE_QUALITY_ALL --output (Join-Path $dir ("quality-apply-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".json"))
node scripts/step7/persist-quality-fields.mjs --mode verify --backup $backup --plan-sha $sha --output (Join-Path $dir ("quality-verify-" + (Get-Date -Format yyyyMMdd-HHmmss) + ".json"))
```
Only if recovery needed: `--mode rollback --confirm ROLLBACK_QUALITY_FIELDS` with same backup and SHA and new report path. No automatic rollback on failure.

## PC migration
Keep external `step7c2/research/research-dataset.json` and review JSON; may move them to a consolidated external research directory and update `COMPUTERZONE_V2_BENCHMARK_FILE` and CLI `$dataset`. Keep original and derived catalog snapshots, latest experiment reports and original collection/license evidence securely archived for thesis reproducibility. Retain new DB backup until recovery is no longer necessary. Applied code patches need not move if pushed and pulled; keep ZIPs as archival copies. Do not commit `.env.local`, ADC/service account secrets, raw database backup, private benchmark datasets. Restore dependencies using `npm ci`; recreate ADC locally. New source changes are ordinary Git-tracked code.
