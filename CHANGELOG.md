# Changelog

## v2.0.1 (2026-12-10)

- Fix: on Antigravity 2.39+ the desktop probe kept pushing the quota snapshot cached at the last time the native quota panel was opened. The language server now only refetches `RetrieveUserQuotaSummary` upstream when `forceRefresh` is set, so `desktop/sync_worker.js` requests `{ forceRefresh: true }` and falls back to the cached summary if that is rejected.
- Tests: 68/68 (`npm test`).

## v2.0.0 (2026-12-02)

- Multi-pool quota monitor (Gemini + Claude/GPT, 5h and weekly buckets), cross-platform Node 22+ CDP probe, Cloudflare Worker KV relay, iOS Scriptable 1x4 / 1x2 widgets and Android KWGT formulas.
