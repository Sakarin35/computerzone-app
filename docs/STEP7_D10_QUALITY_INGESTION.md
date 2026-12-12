# Step 7-D10 — quality ingestion and migration preview (2026-12-13)

## Scope
D9 calibrated research results: 45 scenarios, 42 selected, 19 improved, 103 report builds checked; no retention/budget arithmetic violations. Snapshot SHA `32d772d9150b09c2a8a577bb0404104d3ee21e412e59faa0913fd6340518196b`. 3 modeling scenarios remain benchmark-not-ready; all selected builds purchaseReady=false. No new benchmark collection, live reads/writes, provider calls, or step 9. D9 policy unchanged.

D10 has two separate paths:

- Existing DB documents: offline preview reproduces D3 from the original retained snapshot, requires both audited source and derived SHA, and counts additive/unchanged/review documents. Any issue holds the entire document for review, including otherwise valid additions. Hashes and field names only, no raw document IDs, values or write instructions. Existing values including null, overrides, price, identity and screening are not changed. D3 derivative remains unchanged. This is not a live write plan; no writer is implemented for historical backfill.
- Future raw-crawl-v1 JSONL: existing importer accepts explicit `--quality` in preview/compare. Quality pipeline reuses D3 inspect/extract logic, combines with old normalizer, retains old screening calculation, attaches source excerpts for new fields and derived origin for calculated +12V. New source conflicts stop preparation. Existing automated data/evidence must be reproducible from old raw data; foreign/manual fields or candidate status changes require review. Stale automatic fields are replaced only after validation; verified overrides not written. Existing example adapter supports explicit `quality:true` and uses a single transaction when called by a separately authorized backend. Tests use fake DB only. Default legacy ingestion is unchanged. Existing importer compare is a real read-only Firestore path; do not run without authorization. The actual external crawler repository/deployment is not supplied; adapter is only an example, not a deployed change.

## Offline commands (PowerShell, project root)
```
$snapshot = "C:\computerzone\step7-data\catalog-20261212-032245.json"
$report = "C:\computerzone\step7-data\quality-migration-preview-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/preview-quality-migration.mjs --replay $snapshot --source-sha ee9879b34e787294184658a630bf20131ad97fb06d59a3d1bd3b38d05024f4cc --derived-sha 32d772d9150b09c2a8a577bb0404104d3ee21e412e59faa0913fd6340518196b --output $report
```
If the source path differs, locate the original `catalog-*.json`, NOT `quality-catalog-*.json`; the hash guard refuses any different source. Report must be outside repo; no existing output overwritten. For previously collected JSONL (optional), not a new crawl:
```
node scripts/step4/import-crawl-jsonl.mjs --mode preview --quality --input "C:\path\to\products.jsonl" --output "C:\computerzone\step7-data\quality-crawl-preview.json"
```
Use actual existing path, retain original summary.json. Do not use --compare or invoke adapter against live DB here. No actual source catalog in analysis environment: full migration parity awaits local command. The research catalog strips some DB metadata, so even an additive preview does not authorize persistence. Future writer must independently check full current documents and fresh source, backup, override/null preservation, transaction preconditions and explicit authorization. D10 does not fill missing M.2 or VRM evidence; no performance guarantee. D10 does not expose local research data through the web API. E must handle quantity, selected revalidation, local dataset rights, A′/B, and latency.
