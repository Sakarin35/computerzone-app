# Step 7-B-4AB2 — exact domain intersection reuse

2026-12-12. User-provided 7-B-4AB live comparison: same 5536-product snapshot, 17 scenarios; both strategies selected 9, all GPU scenarios failed. Legacy nodes 416343, indexed nodes 74382, both limited 16/17. Search times summed 5921.17 vs 6134.55 ms; indexed checks 876468, intersection scans 15997804. No live data accessed in this patch.

## Change
Reuse exact intersections of immutable price-ordered domain arrays keyed by domain identity and listing-specific allowed domain. Return the cached filtered list for a full source domain; no scan for full/empty cases. Cache bounded to 4096 inserts and 1,000,000 retained domain/result references counted conservatively across branches; branch-local reset. Existing limits (30,000 nodes, 3,000 per pair, 200,000 index checks, 1,000,000 actual intersection scans) and selection/compatibility policies unchanged. New counters: intersectionCacheHits, intersectionFastPaths, intersectionCacheEntries, intersectionCacheReferences. Search version indexed-v2. Existing live comparison CLI remains usable; legacy baseline still legacy (not indexed-v1).

## Validation
714/714 Node tests pass in offline environment, including 11 indexed tests and exact cached-intersection regression. Existing 17 synthetic scenarios maintained. Real catalog is not retained by reports; actual success and speed remain unverified. No full project tsc/Next build in this environment. No production API activation, Firestore read/write, crawler or LLM calls.

## Next
Run the same live comparison CLI on user PC, record fresh snapshot hash, compare statuses, nodes, actual scans, checks, cache stats, and safety checks; a different snapshot is not a strict paired comparison to the earlier indexed-v1 report. If GPU still blocked, diagnose model-pair selection, CPU/board/RAM feasibility and remaining bounded work; do not just raise limits. Support quality and conditional GPU mapping remain separate tasks.
