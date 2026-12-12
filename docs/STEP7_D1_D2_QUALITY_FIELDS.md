# Step 7-D1/D2: quality specification schema and offline coverage audit

Status: implementation of additive TS field definitions, conservative extraction and read-only audit; not a database migration or recommendation policy activation. Requires all patches through 7-C2. Keep 7-C2 report as baseline. Project step 9 excluded. No new benchmark collection. No Firestore/LLM calls or writes.

## Contract

`lib/component-quality-specs.ts` declares `QualitySpecs` and exports `extractQualitySpecs(category, source)` and `qualityFieldKeys(category)`. `StructuredSpecs` extends the new optional fields. Existing schema version 1 remains valid because the extension is optional; the separate preview parser version is `step7d1-quality-v1`. Do not set the production crawler parser version to this value yet. Existing normalization, screening, manual overrides, recommendation, and old write/migration pathways are unchanged. The preview extractor returns `fields`, literal `evidence` excerpts with origin, and `conflicts`. Repeated conflicting or ambiguous range values are omitted, not resolved by guess. Derived +12 V rating only for explicit single rail and checked against total rated W. Presence of a claim does not certify its truth.

Fields are selected for actual recommendation or explanatory use. The audit examines 84 quality-extraction keys, including existing fields reused, plus existing basic compatibility fields. Not all keys are applicable to every listing (e.g. liquid radiator size on air cooler, PCIe link on SATA SSD). Absence is not a failed physical check. The 9 source fixtures are excerpts from user supplied specifications, not a representative sample. Exact manufacturer/revision and real support must still be reviewed.

| Part | New optional keys and reused quality extraction |
|---|---|
| CPU | cpuPerformanceCores, cpuEfficiencyCores, cpuMemoryChannels, cpuAdvertisedMemoryMtS, cpuMaxMemoryGb, cpuPcieGenerations, cpuPcieLaneLabel, cpuHasBundledCooler, cpuQuickSync; reuse cpuBasePowerW, cpuMaxPowerW |
| GPU | gpuPcieGeneration, gpuPcieLanes, gpuThicknessMm, gpuMemoryType, gpuMemoryBusBits, gpuDisplayPortCount, gpuHdmiCount; reuse gpuPowerW |
| MB | motherboardChipset, vrmPhaseLabel, mbGpuPcieGeneration, mbGpuPcieLanes, mbAdvertisedMemoryMtS, mbMemoryChannels, mbM2ProtocolsDeclared, mbAdvertisedM2PcieGeneration, mbAdvertisedM2PcieLanes, mbSataPorts, mbPcieX16Slots, mbPcieX1Slots, mbUsbAPortsDeclared, mbRearUsb5GbpsPorts, mbRearUsb2Ports, mbSystemFanHeaders, mbLanGbps |
| RAM | ramModuleForm, ramVoltageV, ramHeightMm, ramXmp, ramExpo; reuse memoryCasLatency |
| SSD | ssdPcieLanes, ssdNvmeVersion, ssdNandType, ssdHasDram, ssdReadIops, ssdWriteIops, ssdTbwTB, ssdHasHeatsink; reuse pcieGeneration, ssdM2Protocol, ssdM2LengthMm, advertisedReadMBps, advertisedWriteMBps |
| PSU | psu12vAmps, psu12vRatedW, psu12vAvailabilityPct, psu12vRailMode, psuDeclaredEpsCount, psuDeclaredPcie8Count, psuDeclared12v2x6Count, psuDeclaredSataCount, psuDeclaredProtections, psuModularity, psuAtxVersion, psuWarrantyYears |
| Case | caseIncludedFanCount, caseHorizontalSlots, caseBay25Count, caseRadiatorBottomClassMm, caseRadiatorTopClassMm, caseRadiatorFrontClassMm, caseFrontPanelType, caseSidePanelType |
| Cooler | coolerFanSizeMm, coolerFanCount, coolerFanThicknessMm, coolerFanAirflowCfm, coolerFanPressureMmH2O, coolerFanNoiseDba, coolerFanRpm, coolerHeatpipeCount; reuse coolerRatedThermalW |

Units: W, V, A, mm, MT/s (advertised effective DDR rate, not measured clock), Gbps, MB/s, IOPS (decimal K/M), TBW TB, percentage, count. Existing capacity normalization remains unchanged (legacy TB->1024GB). `cpuPcieLaneLabel` deliberately retains 20+4 and 24(20) rather than inventing allocation; `mbAdvertisedM2Pcie*` describes only generic advertised link, not every slot. `vrmPhaseLabel` retains 4+2 and does not derive sustainable W. `gpuThicknessMm` and case horizontal slot count do not establish clearance. Connector counts are declared connectors, never independent cables; adapters not automatic evidence. XMP/EXPO presence is not guaranteed JEDEC speed. Rated cooling W is not electrical draw or verified temperature. CPU bundled cooler requires a separate quantity/packaging contract before skipping the cooler slot. No benchmark score extracted from retailer claims (Cinebench included in example) or derived from clocks/TOPS.

## Audit procedure (PowerShell)

From C:\computerzone\computerzone-app:

```powershell
Get-ChildItem C:\computerzone\step7-data -Filter 'catalog-*.json' -File | Select-Object FullName,LastWriteTime
# Choose the retained snapshot used in the 7-C2 local-research run.
$snapshot = Read-Host 'Enter full path of retained catalog JSON'
$report = "C:\computerzone\step7-data\quality-audit-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/audit-quality-specs.mjs --replay $snapshot --output $report
```

Input must be external regular file <=128 MiB with valid retained snapshot hash and all 8 categories. Output outside repo; no overwriting, exclusive file. The report contains category/all and stored candidate-only denominators, fields present in stored data/overrides, raw extraction coverage using old and new parsers, newly parsed additive candidates, conflicts and bounded samples with listing hashes. The report does not include raw product snapshot or document IDs. `storedPresent` is a presence test, not verified validity. `rawParsed` is an extraction candidate, not proof of correct specs. Existing raw parser ambiguity may remain; review samples and extend parser before backfill. Audit no mutation. If the actual original snapshot is unavailable, locate it or use explicit separately authorized existing read-only capture; do not write DB or re-crawl in this step. Return report (not credentials, raw catalog or full backup).

## Next implementation gates

1. D1/D2 complete after actual coverage report and targeted review; inspect extraction conflicts, candidate status, exact source/variant. Extend parsers only where necessary, preserve legacy fields and reviewed overrides. Audit external evidence gaps (official chipset/CPU support, BIOS version, board sustained power, CPU memory configurations, true M.2 per-slot capability, actual cooler adequacy).
2. D3: versioned additive offline normalization plan with original snapshot and source hashes, proposed values/evidence, conflicts held for review. Replay derived snapshot; do not silently replace legacy fields. Future crawler integration and guarded DB application after approval only. No wholesale migration or new scraping.
3. D4: quantity-aware RAM item contract (unit price, quantity, kit size, total capacity, modules, total price), dual-channel 2 modules default, 4 modules only if actual supported and meaningful, correct channels/JEDEC and socket/form factors. Same contract in group budgets, canonical comparison, quote and replacement. Never silently select single module. Keep user minima, hard caps and existing selection preferences.
4. D5: NVMe default, PCIe actual CPU/board/SSD link and read/write upper bound; workload dependent marginal benefit, no fabricated SSD performance, no generic PCIe5 mandatory requirement. Review slot length/protocol and lane sharing; motherboard expansion as small tie-breaker.
5. D6: known chipset/CPU mismatch hard fail; reviewed board/BIOS/power/VRM evidence and nominal cooling policy separate. No A/H chipset blanket ban or phase-to-watts formula; no overclock. Preserve PSU 25%/150W/50W policy and vendor minimum, add +12V, connector and physical/thermal checks. Case only size, fit, adequate airflow; no design score. Unknown critical evidence conditional or blocked, never unconditional pass.
6. D7/D8: 14 workload policy roles for CPU/GPU/RAM/SSD; shared performance budget only for balanced; keep five hard custom caps. Search support-quality alternatives rather than only cheapest per CPU/GPU pair; no fixed model expert preset. Rank feasible whole-system candidates by workload objectives, adequacy, material benefit and total price; don't sum incomparable benchmarks or use artificial loss percentages. B optional only meaningful same-budget improvement; stable tie-breaks and no repeated escalation.
7. D9: replay prior 42 conditions with same snapshot and new normalization derived provenance; additional direct caps, brand, air/liquid, size, RAM/SSD, replacement, edge cases. Verify price/qty, no known incompatibilities, workload-specific targets, report conditional and failure separately, processing time. Preserve 7-C2 baseline, report honest limitations and coverage.
8. D10: after review/explicit authorization, guarded crawler integration, DB backup, migration dry-run and approved apply/readback. 7-E actual website/API integration, AI transfer permission/opt-in, explanation for 8 parts, replacement, save/share/print and old path transition. Step 8 external expert/general LLM comparison, thesis diagrams and records. No independent project step 9.

## Test coverage

9 supplied source excerpt fixtures (2 CPUs + GPU + 6 other categories), exact expected output and evidence; contradiction/range, unsupported inference, preservation of input and override, synthetic full audit CLI. The 12 new test cases plus 745 baseline tests pass in the reconstructed 7-C2 tree. Full Next.js build and full project tsc require installed user environment dependencies; isolated strict TS check passes. Actual 5,536-item raw snapshot not provided to assistant; no real coverage claimed.
