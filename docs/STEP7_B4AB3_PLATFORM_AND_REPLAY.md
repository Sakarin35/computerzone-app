# Step 7-B-4AB3 / 7-B-5 preparation (2026-12-12)

## Evidence and scope
- User AB2 run: 714/714 tests, 5,536 products, same catalog SHA-256 as AB1, 9/17 selected, 0/8 GPU, 15/17 limited. No index limit reached. AB1→AB2 intersection scans 15,997,804→1,021,777 across 17 scenarios, but DFS nodes increased 74,382→361,355 as the former index limit no longer blocked exploration. GPU 1.5M balanced: 14,575 empty memory domains. These are search events, not distinct listings or proof of infeasibility.
- Indexed v3 moves motherboard before PSU/case and tests CPU→board→RAM existence lazily; caches only branch-local exact CPU listing feasibility. It does not claim a complete feasible platform or minimum cost; positive witness only establishes a necessary condition. Unknowns remain unknown. Legacy stays unchanged and is the production default. All budgets, scores, physical checks, node limits and index caps retained.
- Eager scanning of all CPU-compatible boards was rejected after synthetic scale regression; lazy witness passes original synthetic scale regression. No actual production activation, no new benchmark sources.

## Reproducibility
The live pilot accepts optional `--retain-snapshot <new external JSON>`; contains the canonical eight product categories, including listing IDs, names, prices and projected specs (not account/quote records, not full DB backup). Keep private, outside GitHub; do not redistribute without rights. It is saved before local evaluation, so a later report failure can leave a valid snapshot. SHA-256 identifies canonical product input, not cryptographic proof of actual origin. `--replay <retained external JSON> --output <new external JSON>` checks schema and digest, performs no DB/AI calls, and labels report as offline replay. Current staged benchmark version is used, so retain its version/hash and code commit separately. Use original comparison report to distinguish actual live capture from replay. Reports now include selected CPU/GPU power basis, missing power reasons and cooler rating source, not raw records. Prior AB2 report has no raw snapshot; cannot reconstruct it from digest.

## Optional server cache
`COMPUTERZONE_V2_CATALOG_CACHE=true` opt-in only, process-local 60s TTL after successful complete catalog load; same-scope concurrent loads share a promise, expired/failed/partial loads not served, copies isolate callers. Authentication and allowlist still verified before cache access. Selected and single-slot reads remain fresh. Observed selection mismatch invalidates cache if that reader has a search snapshot. Not a distributed cache, no guarantee across serverless instances. Real Firebase latency/read billing, Next build, and API integration remain unverified. Keep disabled until explicit integration test. No changes to production dataset or LLM transport.

## Submission schedule (target, not guaranteed)
- Dec 12–13: complete common search, support selection/evidence diagnostics, catalog reproducibility, integration groundwork; no unapproved benchmark collection or 3DMark.
- Dec 14 (advisor): code freeze goal, demo and experiment protocol, paper scope (only approved datasets). Obtain advisor decision on narrow Blender-only study if needed.
- Dec 15–17: approved data mapping, same-snapshot comparisons and draft; finish main runs by Dec 17, record failure cases, freeze research code/data.
- Dec 18 (advisor): first full draft including results, tables and methods/limitations.
- Dec 19–21: revise, verify citations, corrections or pre-specified supplementary runs only.
- Dec 22 (advisor): final feedback, submission. Save/share/public transition not prerequisite unless advisor requires it.
