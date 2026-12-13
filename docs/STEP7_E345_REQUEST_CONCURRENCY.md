# E345 request concurrency correction
- 429 is the local concurrency guard, not OpenAI. Original request may still be running after UI cleanup or reload.
- Browser shares pending fetch by UID and encoded plan across component remounts; cancel detaches only. No completed response cache, no auto fresh POST after reload. Server shares an in-flight identical bearer token and parsed body; no sharing between different tokens or requests. E6 replacement actions do not join.
- Authentication, UID allowlist, local research gates and global active guard remain. No retry loop or lock timeout. If the original job truly stalls, inspect server stage logs before restarting; a restart does not undo reads already incurred.
- Server console stages: reader/auth, catalog read, search, selected verification, finish. No credentials or product IDs logged. Offline tests only; actual browser/Firestore behavior must be verified by operator.
