# Step 7-D3 — additive offline catalog preparation (2026-12-12)

## Baseline audit
Source catalog canonical SHA-256 `ee9879b34e787294184658a630bf20131ad97fb06d59a3d1bd3b38d05024f4cc` (same product contents as prior 7-B4/7-C2 experiments). Audit v1: 5536 listings, 3962 stored screening candidates; 5124 listings with proposed additions (3939 candidates), 36191 proposed field values (29938 candidate values). These are v1 extraction counts, not confirmed v2 output counts or independent correctness checks. No raw snapshot was provided to the developer runtime.

Important coverage among stored candidates: RAM capacity/module count/speed 502/502; board chipset 577/598, phase label 521/598, GPU link 578/598, M.2 protocol 104/598, exact M.2 link and slot inventory 0/598; GPU draw 331/590; SSD advertised read/write 594/622 and 587/622; PSU +12V derived W 503/585 with 46 raw conflict records; independent GPU cable inventory and ATX version 0/585; cooler thermal rating 267/434. Missing is not evidence of non-support. Screening candidates include products that may fail exact model or desktop eligibility later.

## Change
Share audit's inspection path with an additive derivative tool. Keep all original documents, prices, raw text, order, overrides, capture metadata, existing values (including null), and screening unchanged. Only unambiguous freshly extracted absent fields are added to a separate retained snapshot; no Firestore migration. Verify canonical input digest and output schema/digest. Report binds source and derived digest, parser version, per-category/field additions and outstanding issues; up to 100 issue listings per category, with hashed listing IDs. Original metadata is deliberately retained; the new report, not the original capture metadata, identifies the derivation. Preserve both files locally outside the repository. The derived snapshot may exercise existing rules differently due to added fields; it is research input only, not production approval.

Single-rail +12V calculation now also checks declared availability percentage against computed wattage / declared total rating, with provisional tolerance of one percentage point (rounding/truncation). No inferred independent cables or total multi-rail capacity. Keep individual declarations for review, withhold conflicting calculated rating. Never replace an existing value, including a conflicting override; record it for review. Do not infer VRM watts from phases, actual JEDEC speed, BIOS, ATX version from product name, or per-slot M.2 data from generic specifications. No automatic policy change, benchmark collection, or external access.

## Run from project root (PowerShell)
```powershell
$snapshot = Get-ChildItem C:\computerzone\step7-data -Filter 'catalog-*.json' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
$stamp = Get-Date -Format yyyyMMdd-HHmmss
$derived = "C:\computerzone\step7-data\quality-catalog-$stamp.json"
$report = "C:\computerzone\step7-data\quality-normalization-$stamp.json"
node scripts/step7/prepare-quality-catalog.mjs --replay $snapshot --output $derived --report $report --expected-sha ee9879b34e787294184658a630bf20131ad97fb06d59a3d1bd3b38d05024f4cc
```
If SHA differs, choose the exact original used for the audit; no bypass. Output paths must be new and external. If either output fails, treat the pair as incomplete and use fresh output filenames. Send only `quality-normalization-*.json`; retain the original and `quality-catalog-*.json` locally. Do not upload to GitHub. Full Next.js build and full project tsc require local dependencies.

## Validation
6 new tests, 763/763 total offline Node tests; synthetic 9-listing full CLI derivation: 84 additions, no issues, digest validated. The real 5536-product derivation must be run by the user; no fabricated real output. Next D4: quantity-aware RAM configuration across candidate, pricing, caps, canonical check, replacement, UI. Then D5 storage and links; D6 platform/thermal/power fit; D7/D8 quality-aware search; D9 replay baseline; D10 separately approved crawler and DB integration; 7-E service/quote and 8 comparison. Project step 9 excluded.
