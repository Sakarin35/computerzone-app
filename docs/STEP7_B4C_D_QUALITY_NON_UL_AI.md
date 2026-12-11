# 7-B-4C / 7-D / 5-I: quality experiment, non-UL metric policy and gated AI transport

Scope: research functionality and experiment readiness before 2026-12-14; stage 9 is excluded on user request. No new external benchmark collection, Firestore reads/writes, paid calls or public activation. AB4 indexed search is the provisional frozen search version; existing power, cooling, hard compatibility, exact budget and direct-allocation limits stay unchanged.

## Actual AB4 report (user-provided, offline replay)

Input snapshot SHA-256 `ee9879b34e787294184658a630bf20131ad97fb06d59a3d1bd3b38d05024f4cc`, 5,536 products; same snapshot and staged Blender hashes as AB3. Report `blender-indexed-v4-20261212-033806.json`, test log `step7b4ab4-test-results.txt` (730 pass, 0 fail, 9,220.3035 ms). CPU render 9/9, GPU render 7/8, overall 16/17, limit 0/17, 11,211 indexed combination nodes, sum of row searchMs 6,222.63 ms, total report evaluation 12,034.12 ms. AB3: 14/17, 12/17 limited, 171,742 nodes, 57,745.21 ms summed row searchMs. No budget overflow in selected quotes; all 16 have unresolved checks. Single failure: GPU custom 1M KRW, 200k GPU cap; zero eligible GPU listings (reasons overlap). Not proof of global nonexistence. Offline replay origin not independently authenticated; timings include different search-related operations and are single runs, not statistically controlled latency measurements. 184 Blender observations are still offline-only, conditional GPU model mapping and mixed OptiX/HIP throughput. No new external evidence approved.

## Explicit quality comparison

`--quality` only on offline `--replay`: same AB4 search and snapshot, different dataset policy identifier `blender-450-rendering-quality-pilot-v1`. GPU rendering support CPU >=8 physical cores; CPU rendering support discrete GPU >=8 GB VRAM. Old pilot floors 4 cores / 2 GB remain for historical reproduction. Source: https://www.blender.org/download/requirements/ (Blender recommends 8 cores and 8 GB VRAM; minimum is not this research floor; Blender 4.5 LTS supports older GPU generations than 5.x). The floor is a provisional study design choice, not a claim that Ryzen 5 1600 or GT 710 cannot run Blender 4.5. No age cutoff, no fabricated iGPU VRAM, no invented benchmark. User-permitted integrated branch stays unverified; application and driver support remain unknown. The 8-core floor can favor an old eight-core CPU; actual support quality and trade-offs require review. A higher floor can reduce primary throughput, increase cost or make a fixed custom budget infeasible. Do not loosen budget or missing-data policy to force a result. Same eligibility function is used for initial search, canonical recheck and replacement. Step8 input bindings retain the quality profile and evaluate external builds under the same rules. Compare the new report with the old AB4 report separately, not the embedded legacy search (which uses the same quality floor as its paired indexed search).

Power/cooling source evidence remains from AB4. No new claim of cooling adequacy, motherboard VRM suitability or physical assembly success.

## Non-UL policy

Dataset version prefix `cz-non-ul-passmark-v1-<release>` or `cz-non-ul-geekbench-v1-<release>` explicitly selects a profile. The route still imports the empty dataset; version changed to `cz-non-ul-passmark-v1-empty` without adding observations. Historical v2 metric definitions remain for old offline tests, but the production gate denies UL metrics/source and any active data without an explicit new profile. Both historical and quality Blender pilot datasets are denied, even if kind is relabelled, and known pilot-only metadata is denied. Schema/provenance checks do not authenticate license or independently verify data.

PassMark profile: single-thread for basic office/competitive/modeling, CPU Mark for other general/game/complex scene; G3D Mark GPU proxy for general/game. Geekbench profile: single/multi-core respectively, controlled gaming FPS for general/game GPU proxy. Controlled FPS must use a consistent workload, resolution, graphics settings, test platform, version and aggregation; current single-series schema cannot silently mix different games or resolution cohorts. Do not label as measured user FPS. Both profiles: Photoshop/Premiere controlled component test, modeling viewport controlled, Blender CPU/GPU rendering; complex scene CPU general proxy and Blender GPU. CPU render discrete support GPU and GPU render support CPU use the research floor, not a required score for that support part. GPU rendering and complex scene require discrete GPU. No automatic fallback across sources/versions and no conversion of a whole-system score into a component score. These metric assignments are provisional; no rights are conferred by the profile. Select actual sources and freeze series after permission and coverage review. No restricted data collected.

## OpenAI connection

Existing constrained 2–5 candidate selection is now wired to the existing OpenAI SDK in the v2 route; the SDK loads lazily only when called. The default remains disabled. All of `COMPUTERZONE_V2_AI_ENABLED=true`, `COMPUTERZONE_V2_AI_EVIDENCE_TRANSFER_APPROVED=true`, explicit `COMPUTERZONE_V2_AI_MODEL`, `OPENAI_API_KEY` are needed, in addition to reviewed ready dataset, allowed authenticated reader, and >1 valid candidates. Do not set flags until user separately approves transfer and paid call. Only server-generated shortlist summaries are sent, no raw catalog, user UID, listing ID or credentials in messages. One SDK request at most, no retry, validated choice and deterministic fallback. Existing selected canonical DB recheck remains after choice. Scores still withheld in public UI until display approval. No SDK network call made in tests; mocked transport only. Actual SDK TypeScript and Next.js build must be tested in user environment.

## Windows replay and Step8

```
$snapshot = "C:\computerzone\step7-data\catalog-20261212-032245.json"
$report = "C:\computerzone\step7-data\blender-quality-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/run-blender-live-pilot.mjs --replay $snapshot --output $report --quality
$input = "C:\computerzone\step7-data\comparison-quality-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step8/blender-comparison.mjs prepare --snapshot $snapshot --report $report --output $input
```

Comparison is provisional six balanced conditions, expert and general LLM responses remain pending; deterministic system row is not actual LLM-assisted output. Confirm experiment design with advisor before collecting responses. Keep raw product snapshot and filled inputs private and outside GitHub. No need to re-read Firestore. Preserve AB4 reports for research record. The actual quality replay result is not yet available here. Full project tsc/build not run in this container. Stage 9 not part of current work.
