# Step 7-D4: RAM purchase configurations (local research)

## Input and boundary
- D3 report `quality-normalization-20261212-233515.json`: 5,536 products; 3,962 candidate flags; 36,178 added values; 64 issue records (59 candidate, all PSU). Source snapshot digest `ee9879b34e787294184658a630bf20131ad97fb06d59a3d1bd3b38d05024f4cc`; derived digest `32d772d9150b09c2a8a577bb0404104d3ee21e412e59faa0913fd6340518196b`. Report is not independent validation of raw documents. Memory candidate capacity, module count, DDR, advertised speed and module form all present for 502 listings.
- No live reads/writes, no external API, no crawler and no new benchmark acquisition. Production API, handoff and quote UI unchanged. Do not deploy research projections or their synthetic IDs to Firestore.

## Policy `step7d4-ram-purchase-v1`
- Preserve original source document. Explicit internal purchase quantity 1, 2 or 4; exactly 2 or 4 DIMMs in the total configuration. The original listing's total capacity and module count refer to one sale package. One 32GB/2-module kit counts as quantity 1; 16GB/1-module listing x2 as quantity 2. Aggregate line price, capacity, module count and any explicitly known maximum electrical power. Separate packages are not tested matched kits; no actual stock or JEDEC speed claim.
- UDIMM only in this local pilot; unsupported/unconfirmed form (including CUDIMM) not silently equated with UDIMM. Existing candidate, new-product and budget filters still apply to the projected listing.
- Search two-DIMM configurations first. Four-DIMM fallback only if no candidate, no search limit and all branches exhausted or missing required pools. Never downgrade to one DIMM or relax user conditions. The four-DIMM fallback pool also retains two-DIMM configurations. Board slot count must be known; existing board capacity and DDR checks plus CPU capacity/DDR/channel and board channel checks. Missing capacity/channel is unverified; known incompatible values fail. For four modules, explicit speed/validation warning. Standard desktop dual-channel policy only, not specialist multi-channel configurations.
- `ramSpeedReference`: declared min of listing, CPU and board maximum rates only when all are present; not measured speed or guaranteed JEDEC, no OC/XMP/EXPO assumption. Four DIMMs can reduce attainable rate. No speed-weighted optimization yet.
- Existing 7-C2 bounded CPU/GPU-oriented search and price-minimization retained. D7/D8 will compare RAM/SSD quality and capacity tradeoffs. D5/D6 will address SSD, board/PSU/cooling/fit. D3 PSU conflicts and missing M.2 link specs remain unresolved. Do not infer PCIe lanes or VRM watts.
- Internal temporary projection uses unique deterministic synthetic option ID; source listing identity/quantity/unit price preserved in explicit `ramPurchase`. Every selected option and representative RAM replacement reconstructed from original snapshot and checked for exact evidence, all eight (or integrated seven) selected records, budget, physical and support-policy checks. No synthetic ID exported as listing ID; report has source listing hash. All other parts remain locked on RAM replacement.

## Run in project root (PowerShell)
```powershell
$snapshot = Get-ChildItem C:\computerzone\step7-data -Filter 'quality-catalog-*.json' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
$dataset = 'C:\computerzone\step7c2\research\research-dataset.json'
$report = "C:\computerzone\step7-data\ram-research-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/run-ram-research.mjs --replay $snapshot --dataset $dataset --output $report
```
CLI pins the exact D3 derived catalog digest and existing 7-C2 dataset digest. 42 baseline balanced cases + 3 direct allocation cases. No extra budget proposal. Compare first 42 only against previous experiment; search entry is direct bounded engine, not production API/client contract. Report only, no raw catalog upload required. Unknown speed and assembly conditions explicitly retained. Full actual replay on user machine pending. Production quantity contract needs integration through catalog re-verification, UI, replacement tickets, save/share/print in 7-E; do not activate until reviewed.
