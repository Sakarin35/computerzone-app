# Step 7-D9 — system recommendation calibration (offline research)

## Baseline observation (2026-12-13)
D7/D8 report `system-research-20261213-002946.json` has 45 scenarios, 42 selected, 21 improvements, 37 changed, 532 profile runs, 1,785 portfolio entries across scenarios. Report-internal validation checked 105 baseline/A/B builds; 0 budget violations. Average baseline/A costs 1,385,167/1,223,754 KRW; PCIe 4.0 SSD 22/42; RAM 64 GB 6/42; SSD 2 TB 4/42. Board names 5; all builds not purchase-ready. Three modeling scenarios lack benchmark data. Nine A results fail the new provisional relative retention criteria; see evidence/d9-audit.json. No independent access to the original 5,536-item snapshot, so these are report-derived, not independently rerun real-catalog measurements.

## Policy
Keep D7/D8 scoring and all D4-D6 engineering/budget rules. In calibrated mode, before A/B selection apply relative same-series retention vs the feasible D6 baseline of that scenario. This is an experimental preference guard, not an absolute performance floor, frame-rate claim, or proof of suitability. No guard for missing baseline evidence/support-only slots; unknowns remain explicit. Both A and B must pass. D6 remains an eligible fallback. A/B existing utility and meaningful improvement rules retained. Candidate reference scores vary by scenario; don't compare utility across scenarios or algorithm variants as measured performance. New profiles: basic office CPU price seeds 150k/220k, board with 4 memory slots AND 2 M.2 slots, heavy-workload expanded board + Gold-or-higher declared efficiency + >=200W declared cooler rating + >=2 included fans, heavy storage target when applicable. All are optional profile seeds, not blanket filters or verified VRM/thermal capability. No forced use of remaining budget, no custom cap changes. More searches may increase latency; measure before service activation.

| workload | CPU retention | GPU retention |
|---|---:|---:|
| basic-office | .85 | — |
| multitasking | .65 | — |
| advanced-office | .75 | — |
| fhd | .80 | .90 |
| competitive | .90 | .90 |
| qhd | .80 | .90 |
| 4k | .75 | .95 |
| photo-design | .90 | .80 |
| fhd-editing | .85 | .85 |
| 4k-editing | .85 | .90 |
| modeling | .90 | .90 |
| gpu-rendering | — | .95 |
| cpu-rendering | .90 | — |
| complex-scene | .85 | .90 |

CPU support proxy in GPU rendering remains x264 (exact thread match) and is not Blender rendering evidence. FHD/QHD/4K gaming uses the same QHD Superposition proxy in this dataset: no resolution-specific FPS assertion. Office multitasking x264 is likewise a proxy, not office workload timing. No new benchmark intake, no DB writes, no provider calls. D9 is still local research.

## Windows run
From project root after guarded patch:
```powershell
$snapshot = Get-ChildItem C:\computerzone\step7-data -Filter "quality-catalog-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
$dataset = "C:\computerzone\step7c2\research\research-dataset.json"
$report = "C:\computerzone\step7-data\system-calibrated-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/run-system-research.mjs --replay $snapshot --dataset $dataset --output $report --calibrated
node scripts/step7/audit-system-research.mjs $report
```
The previous D7/D8 command without `--calibrated` remains unchanged. Audit verifies report consistency, pinned input digest labels, quantity and budgets, score arithmetic, relative retention, B criteria and stated zero external operations; does not authenticate execution or verify source hardware independently. Send new JSON report for D9 real-catalog check. Tests are offline, no full Next.js build or production activation.
