# Step 5-E-3 — data intake contract
`benchmark-dataset.empty.json` is an empty schema example, not actual benchmark data.
No automatic recommendation can pass the CPU/GPU benchmark gate with it. It is not wired into existing live routes.
Step 7 will acquire and review sources and populate a versioned server-controlled dataset; never ingest a user/LLM supplied score as reviewed evidence.

## 5-E-4 보완
- `passmark-cpu-mark`, `passmark-single-thread`, `passmark-g3d-mark`, `passmark-g2d-mark` are optional secondary component metrics. No new scores are bundled. Existing primary metrics and strict coverage gate are unchanged.
- GTX 1650 4GB and RTX 3060 Ti 8GB now require explicit memory-variant model keys (`:gddr5`/`:gddr6`, `:gddr6`/`:gddr6x`). Do not copy ambiguous aggregate scores to specific variants. Use a source that distinguishes them, or leave the variant unscored.
- Composite CPU/GPU scores are not component observations. Separate combination schema and reviewed source intake are deferred. Raw score redistribution/LLM transfer must be consistent with actual data permissions.
