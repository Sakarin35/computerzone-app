# Step 7-D5 — SSD performance evidence and NVMe-first research

D4 report `ram-research-20261212-234650.json`: 42/45 selected, all two-DIMM, no limits, three modeling workloads benchmark-not-ready; all 42 PNY CS900. Quantity arithmetic and budget caps checked from report. D3 candidate M.2 per-slot capabilities and PCIe generation/lanes coverage zero; no fabricated values.

## Experimental policy
- Use original D3 catalog, D4 RAM purchase and indexed engine. Partition SSD by explicit NVMe/M.2, explicit SATA, unknown or conflict. 2.5-inch alone is not SATA, PCIe alone not NVMe. Raw explicit SATA interface may supplement the original 2.5-inch form factor. Conflicts excluded rather than guessing; original catalog unchanged.
- All 45 D4 plans: try NVMe first. SATA fallback only after all attempted RAM searches resolve without a candidate and no search limit. Four-DIMM fallback remains per profile. Unknown/conflicting SSDs excluded. No budget relaxation.
- For non-office successful NVMe scenarios run independent PCIe 4+/5 profiles where a plan-eligible SSD exists. Compare full system cost, RAM, CPU/GPU evidence, SSD evidence and limits; no mandatory higher-generation choice. Within each profile old CPU/GPU-first and support-price-minimization remains. D7/D8 must integrate utility and tradeoffs, not use generation as performance score.
- For balanced QHD and 4K editing, 150/250만원, check locked SSD replacements with existing replacement contract, select representative advertised capacity/read/write improvements. May trade off other SSD attributes; not guaranteed faster or optimal. Only the SSD changes; budget and all existing checks reapplied.
- Decimal PCIe encoding bandwidth is an upper bound before protocol overhead. Device upper bound=min(advertised speed, device link). Available verified slot upper bound requires compatible per-slot protocol/length, explicit verified generation/lanes and exact selected CPU listing ID. Optional fields on M2SlotCapability are for future reviewed evidence, not populated by D5. No chipset/GPU slot/CPU total-lane inference. No assertion of actual speed or physical pass. NAND/DRAM/TBW/IOPS/heatsink are retained as declared evidence, not sustained write tests.
- No production activation, DB writes, crawler change, external API, or benchmark collection. D6 still needs CPU-chipset compatibility, VRM, PSU conflicts/connectors, cooler and case adequacy. D7/D8 still need joint system evaluation. No independent project step 9.

## Run
From project root, Node with project dependencies installed:
`node scripts/step7/run-ssd-research.mjs --replay <quality-catalog.json> --dataset <research-dataset.json> --output <new external report.json>`

Pinned D3 snapshot hash and C2 dataset byte hash; output must be outside project and not exist. Retain all profiles including nonselection and limits. Full real-catalog replay must run on user's PC; report cannot substitute for the original retained catalog.
