# 7-E345 cache extension (2026-12-13)

## Scope and activation
Local development only. Apply after the E345 auto-request, 429 concurrency and catalog diagnostics fixes, before E6. No database migration, data import, background fetch or network call is performed by the patch installer. Do not apply the earlier E6 patch; its base must be rebased after this change. Existing public/production routes retain their previous behavior; the new server cache is gated by the existing read-only Admin project/UID checks. Existing account and saved-quote access rules are not broadened.

In the PowerShell session with existing research environment variables, UID and ADC configuration:

```powershell
$env:COMPUTERZONE_SHARED_CATALOG = "true"
$env:NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG = "true"
$env:COMPUTERZONE_CATALOG_GENERATION = "2026-12-13-after-migration"
$env:COMPUTERZONE_V2_CATALOG_CACHE = "true"
$env:NEXT_PUBLIC_COMPUTERZONE_METRICS_UPLOAD = "false"
npm run dev -- --hostname localhost
```

Keep the same generation across restarts. Do not run the first live lookup while Firestore quota is exhausted. The new cache cannot create data from an unsuccessful query. A previously retained research snapshot is not silently promoted to a live cache. The default cache lifetime is six hours from successful loading, not from the most recent hit. The 30-second browser memory tier is scoped to the signed-in UID and capped by server expiration. Browser disk storage is deliberately not required in shared mode; the persistent server JSON is the common second-level cache and avoids serializing the entire catalog to each browser's LocalStorage. Existing non-shared browser cache remains available for legacy execution.

## Read-path audit

| Path | Policy in shared development mode |
|---|---|
| `app/parts-db/page.tsx` (all, category, sort/filter, trend status) | `fetch-components` -> authenticated `/api/product-catalog` -> common cache. |
| `app/custom/page.tsx` and `custom-data-adapter.ts` | Same common catalog. Existing candidate/unverified display filtering and original IDs preserved. |
| `app/recommend-result/page.tsx` | Existing preset search uses same catalog. Legacy AI tool API accepts bearer in shared mode and uses request-local authenticated catalog loader. No OpenAI calls were made by testing. |
| `/api/recommendation/v2`, `/api/recommendation/v2/system`, original v2 replacement `readSlot` | `openV2AdminReader` -> shared catalog -> canonical projection; `readSelected` still reads actual selected document IDs. |
| `server-build-verifier.ts` (legacy verify, analyze, compatibility paths) | Original direct exact-ID verification kept independent from cached search. Legacy server SDK authentication was not redesigned. |
| Trend and priority update APIs | Existing write logic unchanged; in shared mode requires existing UID gate, blocks shared reads during the update and invalidates before/after. These are deliberate DB mutations, not routine browsing. The update's original source reads remain live. |
| `pc_ratings` | Fetch only when rating sort is requested; cache per-UID aggregated scores in memory five minutes, invalidate on same-browser rating save. No raw ratings/emails/comments persisted. Other tabs/devices may see old scores until TTL. |
| `users`, authentication, `quotes`, shared/printed quotes | No bulk persistent cache added; account state and saved quote ownership/update consistency are independent of product catalog. Direct requested reads/writes remain. |
| `lib/data.ts` / `components/ComponetManger.tsx` | Separate legacy `components` collection; no active route importing the component found in source audit. Not merged into `crawled_components`. |
| Performance metrics | Existing local monitoring retained; periodic Firestore metrics upload now opt-in with `NEXT_PUBLIC_COMPUTERZONE_METRICS_UPLOAD=true`. Explicit historical statistics and manual upload remain separate. Cache monitor counts requests, not billed document reads. |
| Crawler / migration scripts | Intentionally not redirected to cache. No execution. |

## Storage, validation, quota

`.computerzone-cache/products-v1/<scope-hash>.json` contains only the allowlisted product projection (ID/category/name/price/raw specs/effective structured fields/screening and display/priority/trend fields). It excludes auth tokens, user and quote documents and unrelated Firestore fields. The scope incorporates project ID and operator generation, independent of the signed-in account after the server's allowlist verification. Cache files have a SHA-256 integrity envelope, complete eight-slot validation, duplicate ID checks, bounded size, temporary file + rename, and are Git-ignored. The hash detects accidental corruption, not an adversarial local filesystem owner; keep directory private. No new Firebase collection is created. Any failed page, missing/empty category, corrupt/expired cache, or failed new load cannot produce a partial live result. Expired data is not used on error. Same-scope in-process concurrent loads share a promise. Process-local synchronization does not guarantee distributed/multi-process locks.

`readSelected` keeps the fresh read-only transaction and checks source IDs/price/spec evidence. If a selected row differs, invalidate memory and file cache; the original recommendation service rejects changed results. If the quota is exhausted, the API reports `catalog-quota`; further cold loads and selected checks for that scope are blocked for five minutes in memory. This is not a daily-quota reset or a permanent circuit breaker. Restart clears the cooldown; do not repeatedly restart to retry. SDK-internal error handling / actual Firestore read-only transaction and browser rendering still require local verification.

After a crawler/import/manual product change outside the app, stop the server and change `COMPUTERZONE_CATALOG_GENERATION` to the new catalog version (or remove the generated cache directory while stopped). No automatic crawler generation marker has been introduced; the crawler is a separate repository. TTL is a bounded fallback. Cache use never proves full-market freshness or actual assembly safety. Cache display in another tab can lag up to its short browser TTL; reload pages after changes. Do not delete the actual research dataset, backups or Firestore records. Server cache reset is independent from the existing browser cache-statistics reset.

## Verification protocol and research evidence

1. Wait until the quota console confirms reads are available; do not repeatedly submit recommendations while blocked.
2. Apply patch, run `npx tsc --noEmit` and `npm run build` locally; no Firebase migration required.
3. Start dev with the environment above. Log in once. Open the parts DB or run one v2 recommendation. On cold success server logs `[system catalog] complete rows ...` and `[shared catalog] firestore capturedAt ...`.
4. Open category tabs, direct quote and a new recommendation. Subsequent server requests should log `[shared catalog] memory ...`; browser 30-second hits may not call the endpoint. Each recommendation still rechecks selected documents; see `[system] selected verification`.
5. Stop/restart server with the same generation. The next shared lookup should log `[shared catalog] disk ...` without another full catalog scan while unexpired.
6. Compare console request logs and Firestore Usage before/after; distinguish document reads, empty query minimums, retry charges and unrelated app operations. Record actual numbers only after testing. No need to run 45 live scenarios; existing fixed-snapshot research replay is preferred for repeatability.

Offline test scope: complete projection, cold/memory/disk restart, concurrent loads, TTL, project/generation isolation, corruption, incomplete data, quota cooldown, mutations, in-flight invalidation, actual Admin adapter with mocked SDK and fresh selected reads, browser same-UID coalescing, rating aggregate cache and route linkage. Baseline 841, new tests 11, total 852 passed in restored development environment. Pure cache strict and non-strict TS checks passed; full React/Next/Firebase dependency typecheck/build and real browser execution remain user PC tasks. No actual Firestore read/write or external API call was made. D9 algorithm, RAM quantity, budget, benchmark policy and compatibility validation were not changed. Keep E6 deferred until user-side cache/browser verification.
