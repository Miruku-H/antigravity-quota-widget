# AntiGravity Quota Monitor

[![Version](https://img.shields.io/badge/Version-2.0.0-0A84FF.svg)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Desktop-Windows%20%7C%20macOS%20%7C%20Linux-orange.svg)](#architecture)
[![iOS](https://img.shields.io/badge/iOS-Scriptable-black.svg)](widgets/)
[![Android](https://img.shields.io/badge/Android-KWGT%20%7C%20HTTP-3DDC84.svg)](#step-4-android-integration-kwgt--http)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20KV-F38020.svg)](worker/)
[![Author: miruku-H](https://img.shields.io/badge/Author-miruku--H-7928CA.svg)](#author--attribution)

[English](#english) | [中文说明](#chinese-zh)

---

<a name="architecture"></a>
## Architecture / 系统架构

```text
+----------------------------------------------------------------------------------------+
|                     AntiGravity Quota Monitor v2.0 Architecture                        |
+----------------------------------------------------------------------------------------+

 [ Desktop: Windows / macOS / Linux ]
  +--------------------------------------+
  | Google AntiGravity IDE               |
  | (Local DevToolsActivePort via CDP)   |
  +------------------+-------------------+
                     | Chrome DevTools Protocol (localhost WebSocket)
  +------------------v-------------------+
  | desktop/sync_worker.js               |  <- Zero npm deps, Node.js >= 22
  |  - TCP 58293 single-instance mutex   |  <- Auto-hibernates (0% CPU) when IDE closes
  |  - Multi-pool parser (Gemini + 3P)   |  <- Handles weekly exhaustion `disabled: true`
  |  - Dual-endpoint failover + 512KB    |  <- Automatic log rotation
  +------------------+-------------------+
                     | HTTPS POST /update (Bearer <YOUR_SECRET_TOKEN>)
                     v
 [ Cloudflare Edge (Free Tier) ]
  +--------------------------------------------------------------------+
  | worker/worker.js                                                   |
  |  - POST /update : Constant-time auth + 64KB cap -> KV persistence  |
  |  - GET  /quota  : KV edge-replicated v2 multi-pool JSON            |
  |  - GET  /health : Service health check                             |
  +----------------------------------+---------------------------------+
                                     | HTTPS GET /quota (10-min refresh, 3s timeout)
                                     v
 [ Mobile: iOS Scriptable & Android KWGT ]
  +--------------------------------------------------------------------+
  | widgets/widget_1x4.js (iOS Home Screen Medium 1x4)                 |
  |  - Dual-pool 2x2 matrix: Gemini & Claude (5h + Weekly)             |
  |  - Optional single-pool classic layout (`DISPLAY_MODE`)            |
  |  - 5-direction manual crop + 2.14:1 frosted glass wallpaper engine |
  |  - Local disk persistence (`agy-medium-bg.jpg`) + offline cache    |
  +--------------------------------------------------------------------+
  | widgets/widget_1x2.js (iOS Lock Screen Rectangular / Small)        |
  |  - Default dual-pool 5h rings (Gemini & Claude + header 1w %)      |
  |  - Switchable to single-pool dual rings (`gemini` / `claude`)      |
  |  - Lightweight 26pt vector rings + crisp spacious labels           |
  +--------------------------------------------------------------------+
```

---

<a name="english"></a>
## English

A 100% self-hosted, zero-dependency dashboard created by **miruku-H** for tracking Google AntiGravity multi-pool usage quotas (**Gemini Models** and **Claude & GPT Models**) on iOS widgets (1x4 Home Screen & 1x2 Lock Screen) and Android (KWGT / Tasker / Termux), powered by a free Cloudflare Worker + KV relay.

### What's New in v2.0

- **Multi-Pool Support**: Dynamically parses all quota groups returned by modern AntiGravity (`Gemini Models` such as Gemini 4 Neon/Carbon/Hydrogen, `Claude and GPT models` such as Claude Opus 5.5/Sonnet 5.5, plus any future groups) while staying 100% backward-compatible with v1 `gemini.*` fields.
- **Accurate Weekly Exhaustion Handling**: Detects upstream `disabled: true` buckets (for example, when `3p-weekly` hits `0%` and `3p-5h` reports `remainingFraction: 1, disabled: true`) and renders them honestly as `Locked / Weekly 0%` instead of falsely showing `100%`.
- **Day-Level Reset Formatting**: Cleanly renders multi-day weekly resets as `5d 19h` rather than `139h`.
- **Cross-Platform Desktop Daemon**: Resolves `DevToolsActivePort` dynamically on Windows, macOS, and Linux, adds primary + fallback endpoint failover, `--dry-run` local inspection, and automatic 512 KB log rotation.
- **Dual-Pool Mobile Widgets**:
  - **1x4 Medium Widget**: Shows both Gemini and Claude pools (5h + Weekly bars + reset countdowns) on a single card, with a one-line switch to the classic large single-pool view and an in-app 5-direction frosted wallpaper picker.
  - **1x2 Lock Screen Widget**: Defaults to clean dual-pool 5h rings (`Gemini` & `Claude` with weekly percentages in the header so labels never cramp or truncate), and supports switching to single-pool (`gemini` or `claude`) dual rings.
- **Seamless Account Switching**: Because the daemon probes whichever session is currently signed into your local AntiGravity IDE via CDP, switching accounts automatically switches synced quotas within 60 seconds with zero reconfiguration.

### Telemetry JSON Schema

```json
{
  "schemaVersion": 2,
  "status": "ok",
  "updatedAt": "2026-12-02T11:08:23.567Z",
  "poolOrder": ["gemini", "claude"],
  "pools": {
    "gemini": {
      "key": "gemini",
      "displayName": "Gemini Models",
      "shortName": "Gemini",
      "models": ["Gemini 4 Neon", "Gemini 4 Carbon", "Gemini 4 Hydrogen"],
      "weekly": { "percent": 11, "effectivePercent": 11, "disabled": false, "resetTime": "...", "resetIn": "5d 19h" },
      "fiveHour": { "percent": 65, "effectivePercent": 65, "disabled": false, "resetTime": "...", "resetIn": "3h 26m" }
    },
    "claude": {
      "key": "claude",
      "displayName": "Claude and GPT models",
      "shortName": "Claude / GPT",
      "models": ["Claude Opus 5.5", "Claude Sonnet 5.5"],
      "weekly": { "percent": 0, "effectivePercent": 0, "disabled": false, "resetTime": "...", "resetIn": "4d 1h" },
      "fiveHour": { "percent": 100, "effectivePercent": 0, "disabled": true, "disabledReason": "weekly_exhausted", "resetTime": "...", "resetIn": "Weekly 0%" }
    }
  },
  "gemini": { "weekly": {}, "fiveHour": {} },
  "claude": { "weekly": {}, "fiveHour": {} }
}
```

### Quickstart

#### Track 1: AI-Assisted Deployment (Recommended)

Send [`DEPLOY_PROMPT.md`](DEPLOY_PROMPT.md) to your AI coding assistant (AntiGravity, Cursor, Claude Code, Codex, etc.):

```text
Please read DEPLOY_PROMPT.md in this repository and guide me through deploying AntiGravity Quota Monitor v2.0 across Cloudflare, my desktop OS, and my phone.
```

#### Track 2: Manual Setup

##### Step 1: Deploy Cloudflare Worker

**Option A: Cloudflare Web Dashboard (No CLI)**
1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Workers & Pages -> Create -> Worker**.
2. Name it (for example `antigravity-quota`), click **Deploy**, then **Edit Code**.
3. Paste [`worker/worker.js`](worker/worker.js) and click **Save and Deploy**.
4. In **Settings -> Variables and Secrets**, add a **Secret** named `SYNC_SECRET` with a strong random token.
5. In **Settings -> Bindings -> Add -> KV Namespace**, create and bind `ANTIGRAVITY_QUOTA_KV`.

**Option B: Wrangler CLI**
```bash
cd worker
cp wrangler.toml.template wrangler.toml
npx wrangler login
npx wrangler kv namespace create ANTIGRAVITY_QUOTA_KV
# Paste the returned namespace id into worker/wrangler.toml (gitignored)
npx wrangler deploy
npx wrangler secret put SYNC_SECRET
```

Verify:
```bash
curl https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/health
curl https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota
```

##### Step 2: Run the Desktop Sync Daemon (Node.js 22+)

Test local probing first without pushing anything:
```bash
npm run probe:dry-run
```

Then configure your endpoints and secret either in [`desktop/sync_worker.js`](desktop/sync_worker.js) or via environment variables (`WORKER_URLS`, `SYNC_SECRET`):
```javascript
const WORKER_URLS = [
  'https://<YOUR_CUSTOM_DOMAIN>/update',
  'https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/update',
];
const SECRET = '<YOUR_SECRET_TOKEN>';
```

Run once to confirm end-to-end upload:
```bash
node desktop/sync_worker.js --once
```

Auto-start on boot:
- **Windows**: Create a shortcut to [`desktop/start_silent.vbs`](desktop/start_silent.vbs) and place it inside `shell:startup` (`Win + R` -> `shell:startup`). It launches completely hidden with zero console window.
- **macOS**: Create a user LaunchAgent in `~/Library/LaunchAgents/` running `node /path/to/desktop/sync_worker.js`.
- **Linux**: Create a `systemd --user` service running `node /path/to/desktop/sync_worker.js`.

##### Step 3: Install iOS Scriptable Widgets

1. Download the free [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app from the Apple App Store (Home Screen widgets require iOS 14.0+ / iPadOS 14.0+ / Apple Silicon macOS 11.0+; Lock Screen accessory widgets require **iOS 16.0+**).
2. Edit the top config block in [`widgets/widget_1x4.js`](widgets/widget_1x4.js) and [`widgets/widget_1x2.js`](widgets/widget_1x2.js):
   - Set `WORKER_URL` (and optional `FALLBACK_WORKER_URL`).
   - Adjust `DISPLAY_MODE` (`"dual"` / `"gemini"` / `"claude"`) in `widget_1x4.js` and `WIDGET_MODE` (`"dual_5h"` / `"gemini"` / `"claude"`) in `widget_1x2.js` if desired.
3. Import both scripts into Scriptable (or copy them to iCloud Drive `Scriptable/`).
4. Optional wallpaper for 1x4: tap the `1x4` script inside Scriptable -> pick a photo -> choose your focal crop direction (top/center/bottom or left/center/right). The frosted wallpaper is saved locally to `agy-medium-bg.jpg`.
5. Add a **Medium (1x4)** Scriptable widget on your Home Screen and an **Accessory Rectangular (1x2)** widget on your Lock Screen.

##### Step 4: Android Integration (KWGT / HTTP)

1. **KWGT Kustom Widget Maker** ([Google Play](https://play.google.com/store/apps/details?id=org.kustom.widget) / [CoolApk 酷安](https://www.coolapk.com/apk/org.kustom.widget)):
   - Gemini Weekly %: `$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.weekly.percent")$%`
   - Gemini 5h Effective %: `$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.fiveHour.effectivePercent")$%`
   - Gemini 5h Reset Countdown: `$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.fiveHour.resetIn")$`
   - Gemini 5h Live Countdown: `$tf(wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.fiveHour.resetTime"), "R")$`
   - Claude/GPT Weekly %: `$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "claude.weekly.percent")$%`
   - Claude/GPT 5h Effective % (returns `0` when weekly exhausted): `$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "claude.fiveHour.effectivePercent")$%`
   - Claude/GPT 5h Status / Reset: `$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "claude.fiveHour.resetIn")$`
   - Service Status: `$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "status")$`
2. **Tasker / Termux**: Poll `curl -s https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota | jq .` for notifications or status bar tiles.

##### Step 5: Direct Connection in China Mainland (Zero-VPN Custom Domain)

Default `*.workers.dev` subdomains often suffer from SNI resets or DNS interference on mainland China cellular networks. Bind a free Cloudflare Custom Domain instead:

1. Open Cloudflare Dashboard -> **Workers & Pages -> your worker -> Settings -> Domains & Routes**.
2. Click **Add -> Custom Domain** and enter a subdomain on your Cloudflare-managed domain (for example `quota.yourdomain.com`).
3. Wait 1-2 minutes for automatic DNS + edge TLS provisioning.
4. Put `https://quota.yourdomain.com` as your primary `WORKER_URL` (and optionally keep `workers.dev` as `FALLBACK_WORKER_URL`).

### Project Structure

```text
antigravity-quota-widget/
├── worker/
│   ├── worker.js                 # Cloudflare Worker edge relay (v2.0)
│   └── wrangler.toml.template    # Clean Wrangler deployment template
├── desktop/
│   ├── sync_worker.js            # Cross-platform CDP daemon (multi-pool, log rotation, failover)
│   └── start_silent.vbs          # Windows hidden background launcher
├── widgets/
│   ├── widget_1x4.js             # iOS 1x4 dual-pool widget + 5-direction frosted wallpaper engine
│   └── widget_1x2.js             # iOS 1x2 lock screen / small dual-ring widget
├── test/
│   ├── runner.js                 # Headless zero-dependency test runner
│   ├── test_capsule_continuity.js
│   ├── test_wallpaper_engine_vm.js
│   ├── test_offline_fallback.js
│   ├── test_security_sanitization.js
│   ├── test_worker_desktop.js
│   └── test_widgets_vm.js
├── DEPLOY_PROMPT.md              # AI-assisted setup prompt
├── DISCLAIMER.md                 # Legal disclaimer & terms of use
├── LICENSE                       # MIT License
├── package.json
└── README.md
```

### Testing

All automated tests run headlessly in Node.js with zero npm dependencies:

```bash
npm test
```

### Privacy & Security

- **100% Self-Hosted**: Data travels strictly between your computer, your Cloudflare account, and your phone.
- **Zero Account PII**: The daemon reads only whitelisted quota numbers and reset timestamps—never emails, tokens, or conversation content.
- **Safe to Open-Source**: `worker/wrangler.toml`, `.env*`, `.dev.vars`, and `*.log*` are gitignored, and `test/test_security_sanitization.js` scans the repository for accidental leaks.

<a name="author--attribution"></a>
### Author & Attribution

- **Creator & Maintainer**: `miruku-H`
- **License**: [MIT License](LICENSE)
- **Disclaimer**: Unofficial open-source utility, not affiliated with Google, Anthropic, OpenAI, Cloudflare, or Apple. See [DISCLAIMER.md](DISCLAIMER.md).

---

<a name="chinese-zh"></a>
## 中文说明

由 **miruku-H** 打造的 100% 自托管、零依赖 Google AntiGravity 多池配额监控工具。通过免费 Cloudflare Worker + KV 中转与跨平台静默后台探针，将最新的 **Gemini** 与 **Claude / GPT** 双池配额（5 小时窗口与周限额）实时同步至 iPhone 桌面/锁屏小组件及 Android（KWGT / HTTP），原生支持国内自定义域免梯直连。

### v2.0 核心升级

- **全面适配新版多模型池**：自动解析新版 AntiGravity 返回的全部配额分组（如 `Gemini Models` 下的 Gemini 4 Neon/Carbon/Hydrogen、`Claude and GPT models` 下的 Claude Opus 5.5/Sonnet 5.5 以及未来新增分组），同时 100% 向下兼容旧版 `gemini.*` 字段。
- **精准处理周限额熔断态**：正确识别新版接口中周限额归零时 5h 桶返回的 `disabled: true` 状态，直接展示为 `Locked / Weekly 0%`，不再误报为 `100% 已回满`。
- **天级倒计时显示**：超过 24 小时的周配额倒计时统一显示为 `5d 19h`，替代旧版 `139h`。
- **跨平台零依赖探针**：自动定位 Windows / macOS / Linux 三端 `DevToolsActivePort`，支持主备双端点容错、512 KB 日志自动轮转、`--dry-run` 本地调试与 AntiGravity 关闭后 0% CPU 自动待机。
- **双池移动端小组件**：
  - **1×4 桌面中号组件**：默认同屏展示 Gemini + Claude 双池的 5h 与 Weekly 胶囊进度条及倒计时，也支持通过顶部 `DISPLAY_MODE` 切回经典单池大字号布局；完整保留 App 内相册选图、五方向手动裁剪与 2.14:1 深色毛玻璃本地持久化壁纸引擎。
  - **1×2 锁屏/小号组件**：默认展示清爽的 `Gemini` + `Claude` 双环（周剩余百分比放在顶栏右侧，确保名称与百分比大字完整不挤压不截断），支持通过 `WIDGET_MODE` 切换单池双环视图。
- **换号自动无缝跟随**：探针直接通过本地 CDP 查询当前登录会话，切换 AntiGravity 账号后 1 分钟内自动切到新号额度，无需重启探针或修改任何配置。

### 快速上手

#### 方式一：AI 原生一键部署（推荐）

将仓库中的 [`DEPLOY_PROMPT.md`](DEPLOY_PROMPT.md) 全文发给你的 AI 编程助手（AntiGravity、Cursor、Claude Code、Codex 等）：

```text
请阅读仓库中的 DEPLOY_PROMPT.md，协助我完成 AntiGravity Quota Monitor v2.0 跨 Cloudflare、电脑端与手机端的完整部署。
```

#### 方式二：手动部署

##### 第一步：部署 Cloudflare Worker

**途径 A：Cloudflare 网页控制台（免 CLI）**
1. 打开 [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Workers 和 Pages -> 创建 -> Worker**。
2. 命名（例如 `antigravity-quota`）并点击 **部署**，再进入 **编辑代码**。
3. 粘贴 [`worker/worker.js`](worker/worker.js) 并点击 **保存并部署**。
4. 在 **设置 -> 变量和机密** 中新建 Secret：`SYNC_SECRET`，填入自拟的高强度随机密钥。
5. 在 **设置 -> 绑定 -> 添加 -> KV 命名空间** 中新建并绑定 `ANTIGRAVITY_QUOTA_KV`。

**途径 B：Wrangler CLI**
```bash
cd worker
cp wrangler.toml.template wrangler.toml
npx wrangler login
npx wrangler kv namespace create ANTIGRAVITY_QUOTA_KV
# 将返回的 KV id 填入 worker/wrangler.toml（已被 .gitignore 忽略）
npx wrangler deploy
npx wrangler secret put SYNC_SECRET
```

验证部署：
```bash
curl https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/health
curl https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota
```

##### 第二步：配置桌面后台同步探针（Node.js 22+）

可先在本地试跑探针，确认能读到新版多池 JSON（不会推送任何网络请求）：
```bash
npm run probe:dry-run
```

随后在 [`desktop/sync_worker.js`](desktop/sync_worker.js) 顶部配置端点与密钥（或通过环境变量 `WORKER_URLS`、`SYNC_SECRET` 注入）：
```javascript
const WORKER_URLS = [
  'https://<YOUR_CUSTOM_DOMAIN>/update',
  'https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/update',
];
const SECRET = '<YOUR_SECRET_TOKEN>';
```

单次推送验证：
```bash
node desktop/sync_worker.js --once
```

设置开机后台自启：
- **Windows**：为 [`desktop/start_silent.vbs`](desktop/start_silent.vbs) 创建快捷方式，按 `Win + R` 输入 `shell:startup` 回车，把快捷方式放进去即可全程无黑框静默运行。
- **macOS**：在 `~/Library/LaunchAgents/` 添加 LaunchAgent 常驻运行 `node /path/to/desktop/sync_worker.js`。
- **Linux**：配置 `systemd --user` 用户级服务运行 `node /path/to/desktop/sync_worker.js`。

##### 第三步：安装 iOS Scriptable 小组件

1. 前往 App Store 下载免费应用 [Scriptable](https://apps.apple.com/app/scriptable/id1405459188)（桌面小组件需 iOS 14.0+ / iPadOS 14.0+ / Apple Silicon Mac；锁屏小组件需 **iOS 16.0+**）。
2. 在 [`widgets/widget_1x4.js`](widgets/widget_1x4.js) 和 [`widgets/widget_1x2.js`](widgets/widget_1x2.js) 顶部填写你的 `WORKER_URL`（可选填写 `FALLBACK_WORKER_URL`），按需调整 `DISPLAY_MODE` / `WIDGET_MODE`。
3. 导入 Scriptable（直接新建脚本粘贴，或拷贝到 iCloud Drive 的 `Scriptable/` 目录）。
4. 在 Scriptable App 内点击 1×4 脚本可选择相册壁纸、挑选裁剪重心并自动叠加深色毛玻璃，本地持久化为 `agy-medium-bg.jpg`，零图床零流量。
5. 在桌面添加 Scriptable **中号 (1×4)** 小组件，在锁屏添加 **矩形 (1×2)** 小组件并绑定对应脚本即可。

##### 第四步：Android 接入（KWGT / HTTP）

可在 [Google Play](https://play.google.com/store/apps/details?id=org.kustom.widget) 或 [酷安 CoolApk](https://www.coolapk.com/apk/org.kustom.widget) 下载 **KWGT Kustom Widget Maker**，直接填入公式：
- Gemini 周剩余 %：`$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.weekly.percent")$%`
- Gemini 5h 有效剩余 %：`$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.fiveHour.effectivePercent")$%`
- Gemini 5h 倒计时文本：`$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.fiveHour.resetIn")$`
- Gemini 5h 动态倒计时：`$tf(wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "gemini.fiveHour.resetTime"), "R")$`
- Claude/GPT 周剩余 %：`$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "claude.weekly.percent")$%`
- Claude/GPT 5h 有效剩余 %（周耗尽时为 0）：`$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "claude.fiveHour.effectivePercent")$%`
- Claude/GPT 5h 状态/倒计时：`$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "claude.fiveHour.resetIn")$`
- 服务状态：`$wg("https://<YOUR_WORKER_SUBDOMAIN>.workers.dev/quota", "json", "status")$`

亦可使用 Tasker HTTP 或 Termux 配合 `curl` + `jq` 实现通知栏常驻监控。

##### 第五步：中国大陆免 VPN 直连（绑定免费自定义域）

默认 `*.workers.dev` 域名在国内运营商网络常遭遇 SNI 阻断与 DNS 干扰，导致手机不开代理时刷新超时。建议在 Cloudflare 免费绑定自有二级域名：

1. 进入 Cloudflare 控制台 -> **Workers 和 Pages -> 对应 Worker -> 设置 -> 域和路由 (Domains & Routes)**。
2. 点击 **添加 -> 自定义域 (Add Custom Domain)**，输入托管在 Cloudflare 的子域名（如 `quota.yourdomain.com`）。
3. 等待 1~2 分钟自动签发 SSL 证书后，将桌面探针与手机小组件中的域名替换为该自定义域即可实现蜂窝网络免梯直连。

### 自动化测试

零外部依赖，本地直接执行全部测试套件（含 VM 小组件渲染、双池与熔断态推演、几何连续性、Worker 鉴权与隐私泄露扫描）：

```bash
npm test
```

### 作者与免责声明

- **作者 / 维护者**：`miruku-H`
- **开源协议**：[MIT License](LICENSE)
- **免责声明**：本项目为非官方社区开源工具，与 Google、Anthropic、OpenAI、Cloudflare 或 Apple 无关联。使用前请阅读 [DISCLAIMER.md](DISCLAIMER.md)。
