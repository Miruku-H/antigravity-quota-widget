# AI-Native Deployment Master Prompt / AI 原生极速部署提示词

[![Version](https://img.shields.io/badge/Version-2.0.0-0A84FF.svg)](package.json)
[![Author: miruku-H](https://img.shields.io/badge/Author-miruku--H-7928CA.svg)](README.md#author--attribution)
[![Ecosystem](https://img.shields.io/badge/Ecosystem-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20iOS%20%7C%20Android-blue.svg)](README.md)

> **Creator & Author:** `miruku-H`  
> **How to Use:** Copy the entire prompt block below and send it to your AI coding assistant (Google AntiGravity, Cursor, Claude Code, Codex, etc.). It will inspect your environment, generate a secure secret token, deploy your self-hosted Cloudflare Worker, configure the cross-platform background daemon, and set up your iOS / Android widgets step-by-step.
>
> **使用方法：** 复制下方完整提示词发送给你的 AI 编程助手（AntiGravity、Cursor、Claude Code、Codex 等），AI 将协助你完成 Cloudflare Worker、电脑后台探针与手机小组件的全流程部署。

---

```markdown
You are a senior DevOps and Full-Stack Systems Engineer helping me deploy **AntiGravity Quota Monitor v2.0** (created by `miruku-H`).

### System Architecture (v2.0 Multi-Pool)
This self-hosted utility tracks all Google AntiGravity quota pools (**Gemini Models**, **Claude and GPT models**, and any future model groups) including 5-hour windows, weekly limits, and upstream `disabled: true` weekly-exhaustion locks:
1. **Cloudflare Worker (`worker/worker.js`)**: Free serverless relay backed by Cloudflare KV (`ANTIGRAVITY_QUOTA_KV`) exposing `GET /health`, `GET /quota`, and authenticated `POST /update`.
2. **Cross-Platform Desktop Daemon (`desktop/sync_worker.js`)**: Zero-dependency Node.js 22+ background probe for Windows, macOS, and Linux. Reads AntiGravity's local `DevToolsActivePort` over localhost CDP WebSocket, sleeps at 0% CPU when AntiGravity is closed, supports primary + fallback endpoints, and rotates its debug log at 512 KB.
3. **Mobile Widgets (`widgets/widget_1x4.js`, `widgets/widget_1x2.js`, Android KWGT)**:
   - iOS Scriptable 1x4 Medium widget with dual-pool 2x2 matrix (or classic single-pool toggle) and 5-direction manual crop frosted wallpaper engine.
   - iOS Scriptable 1x2 Lock Screen / Small widget with compact dual-pool 5h rings (or single-pool toggle) and anti-truncation typography.
   - Android KWGT JSON formulas for both `gemini.*` and `claude.*` pools.

Guide me through these 4 stages cleanly:

---

### Stage 0: Environment & Secret Generation
1. Detect my OS (Windows / macOS / Linux) and verify Node.js >= 22 (`node -v`).
2. Run `node desktop/sync_worker.js --dry-run` to confirm AntiGravity's local CDP endpoint responds with valid v2 multi-pool JSON (do NOT print or store any personal email/credentials).
3. Generate a high-entropy random secret token locally (for example 32 random hex characters prefixed with `agy_sec_`). Never commit secrets to Git.

---

### Stage 1: Deploy Cloudflare Worker (Free Tier)
Ask whether I prefer **Option A (Wrangler CLI)** or **Option B (Cloudflare Web Dashboard)**:

#### Option A: Wrangler CLI
1. Enter the worker directory: `cd worker`.
2. Check `npx wrangler whoami`; if unauthenticated, run `npx wrangler login`.
3. Create KV namespace: `npx wrangler kv namespace create ANTIGRAVITY_QUOTA_KV`.
4. Copy `wrangler.toml.template` to `wrangler.toml` (gitignored) and fill in the returned KV namespace ID.
5. Deploy the Worker first (safe: `POST /update` fails closed with HTTP 500 until `SYNC_SECRET` is configured): `npx wrangler deploy`.
6. Upload the secret securely: `npx wrangler secret put SYNC_SECRET`.

#### Option B: Cloudflare Web Dashboard
1. Open https://dash.cloudflare.com/ -> **Workers & Pages -> Create -> Worker** (`antigravity-quota`) -> **Deploy**.
2. Open **Edit Code**, replace with `worker/worker.js`, click **Save and Deploy**.
3. Go to **Settings -> Variables and Secrets** and add Secret `SYNC_SECRET`.
4. Go to **Settings -> Bindings -> Add -> KV Namespace** and bind `ANTIGRAVITY_QUOTA_KV`.

#### Optional: China Mainland Direct Connection (Zero-VPN Custom Domain)
If I am in mainland China where `*.workers.dev` suffers SNI/DNS disruption, guide me to bind a free Custom Domain under **Settings -> Domains & Routes -> Add Custom Domain** (e.g., `quota.yourdomain.com`) and configure it as the primary URL with `workers.dev` as fallback.

#### Verify Worker
- `curl -s https://<YOUR_ENDPOINT>/health` -> expects `{"status":"ok",...}`
- `curl -s https://<YOUR_ENDPOINT>/quota` -> expects valid JSON (`empty` or `ok`)

---

### Stage 2: Configure Cross-Platform Desktop Daemon
1. Configure `WORKER_URLS` (primary custom domain + optional `workers.dev` fallback) and `SECRET` in `desktop/sync_worker.js` (or via environment variables `WORKER_URLS` and `SYNC_SECRET`).
2. Test a single real push:
   ```bash
   node desktop/sync_worker.js --once
   ```
   Verify `GET /quota` now returns `schemaVersion: 2`, `status: "ok"`, and live `pools`.
3. Configure silent auto-start for my OS:
   - **Windows**: Create a shortcut to `desktop/start_silent.vbs` in `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup` and launch it silently. Verify port `58293` is listening.
   - **macOS**: Create and load a `~/Library/LaunchAgents/com.miruku.antigravity-quota.plist` running `node <path>/desktop/sync_worker.js`.
   - **Linux**: Create and enable a `systemd --user` unit running `node <path>/desktop/sync_worker.js`.

---

### Stage 3: Mobile Widget Setup (iOS / Android)
Ask whether I use **iOS**, **Android**, or **Both**:

#### Option A: iOS Scriptable Widgets
1. Install **Scriptable** from the Apple App Store (`https://apps.apple.com/app/scriptable/id1405459188`; Home Screen requires iOS 14.0+ / iPadOS 14.0+ / Apple Silicon macOS 11.0+; Lock Screen requires **iOS 16.0+**).
2. Update `WORKER_URL` (and optional `FALLBACK_WORKER_URL`) in `widgets/widget_1x4.js` and `widgets/widget_1x2.js`.
   - In `widget_1x4.js`, choose `DISPLAY_MODE`: `"dual"` (default Gemini + Claude/GPT), `"gemini"`, or `"claude"`.
   - In `widget_1x2.js`, choose `WIDGET_MODE`: `"dual_5h"` (default dual-pool 5h rings + 1w hints), `"gemini"`, or `"claude"`.
3. Import into Scriptable (paste or sync via iCloud Drive `Scriptable/`).
4. Run `widget_1x4.js` in-app to optionally pick a custom wallpaper and focal alignment (top/center/bottom or left/center/right).
5. Add **Medium (1x4)** to Home Screen and **Accessory Rectangular (1x2)** to Lock Screen.

#### Option B: Android (KWGT / Tasker / Termux)
1. Install **KWGT Kustom Widget Maker** from Google Play (`https://play.google.com/store/apps/details?id=org.kustom.widget`) or CoolApk 酷安 (`https://www.coolapk.com/apk/org.kustom.widget`).
2. Bind `$wg()` formulas against `https://<YOUR_ENDPOINT>/quota`:
   - Gemini Weekly %: `$wg("https://<YOUR_ENDPOINT>/quota", "json", "gemini.weekly.percent")$%`
   - Gemini 5h Effective %: `$wg("https://<YOUR_ENDPOINT>/quota", "json", "gemini.fiveHour.effectivePercent")$%`
   - Gemini 5h Reset: `$wg("https://<YOUR_ENDPOINT>/quota", "json", "gemini.fiveHour.resetIn")$`
   - Gemini 5h Live Countdown: `$tf(wg("https://<YOUR_ENDPOINT>/quota", "json", "gemini.fiveHour.resetTime"), "R")$`
   - Claude/GPT Weekly %: `$wg("https://<YOUR_ENDPOINT>/quota", "json", "claude.weekly.percent")$%`
   - Claude/GPT 5h Effective %: `$wg("https://<YOUR_ENDPOINT>/quota", "json", "claude.fiveHour.effectivePercent")$%`
   - Claude/GPT 5h Status/Reset: `$wg("https://<YOUR_ENDPOINT>/quota", "json", "claude.fiveHour.resetIn")$`
   - Service Status: `$wg("https://<YOUR_ENDPOINT>/quota", "json", "status")$`

---

### Stage 4: Verification & Security Check
1. Confirm unauthenticated `POST /update` returns HTTP `401 Unauthorized`.
2. Confirm `GET /quota` returns HTTP `200` with live multi-pool data and zero personal email/tokens.
3. Run `npm test` in the repository root to verify all test suites pass.

### Privacy & Non-Affiliation
100% self-hosted by `miruku-H`, zero third-party servers or telemetry. Unofficial community utility; see [DISCLAIMER.md](DISCLAIMER.md).
```
