# Canonical recommendation routes and original loading design
- Full-screen portal, original gradient, title and corners. Only CSS bar animates; no numeric percentage, no fixed minimum loading time. Slow fill reaches 55% at 20s, 75% at 40s, 86% at 60s, and shimmer remains active. Cancellation controls retained.
- Canonical /recommend-survey and /recommend-result host current implementation. /v2 aliases redirect; legacy UI archived outside app. Internal API version and research access controls unchanged. No migration or network calls.
- Source tests for archived legacy behavior now inspect archive; current route tests inspect canonical pages.
