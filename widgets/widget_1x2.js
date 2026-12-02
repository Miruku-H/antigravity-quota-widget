// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: green; icon-glyph: circle-notch;

// ================= Configuration / 配置区 =================
// Primary Cloudflare Worker domain (Custom Domain recommended in China Mainland; no trailing slash)
const WORKER_URL = "https://<YOUR_WORKER_SUBDOMAIN>.workers.dev";
// Optional fallback Worker URL (leave empty "" to disable)
const FALLBACK_WORKER_URL = "";
// Widget mode:
//   "dual_5h" -> Compact dual-pool 5h rings (Gemini + Claude, with weekly % in header) [Default]
//   "gemini"  -> Single-pool dual rings for Gemini (Weekly 1w + 5 hours 5h)
//   "claude"  -> Single-pool dual rings for Claude (Weekly 1w + 5 hours 5h)
const WIDGET_MODE = "dual_5h";

const CACHE_KEY = "agy-quota-cache.json";
// =========================================================

// Official AntiGravity 4-color icon (Retina transparent PNG)
const AGY_REAL_LOGO_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAASwSURBVFhHvZdbbFRVFIYRH3nnEQMEIwkYDW0wWsBE06DSB4nYUgOmbaIPBBIflNCLTXq/DG0ttSm9DN6aEoXGIkGCgKWlFdAo0XJJL7bQWqptmWo70zIzZ39mz9l7embmTJnWyJ/snLPXWWv9/7nsddZetuwhAB6zjOUxjmBMeL6YoRI9Hm5fLGQOmSvcviCsASrBCmAl8ASwGlgDrA0b0iavSR/pK2OCNxCzCB0ErAMqgB+Bv4AZIYQHmAXmooxZ5TMjY4QQ14DDMpc1d1RolUA6MI0JoY5LgY6VudKtHBEII9fBPiGEX51bhqGGxWaEzUGoWJ9FSIaVy478KSGEK8BuBttDmPmEZxLhugd+5ars4dC5hBD3JUeECMt7L1cxUrUNTALDP4Prei6upjjcOZvx5qUhem8qFyM0ZB46p8PKKU8Ca1Wt2yvKKUoWU0DvrRx+bl3HQNPzjBW8yN9p8cxlJCFGhpWb7ZPQOSVHkNMqQC6bMeUUkUGoOxue7OJ4eyLffJtCe3Mqv1amcDc7hfvJ25hz5Gvn0GAT2ig5VtgJkGv3oV/+iZ4SCr9Lo+r0BzS1ZHGqNpOree8xcCCDib3J+Ad/Nx0jRWiD5FhpJ2CVWsNWZzUxp2PuEQ62v8++M4Xsb63lUPMnVNR/yvHyWi5lF9Oz512mvmw1g4yItxhIojhWWQXoFSCrmCwyQWcNQz3+s0MdvNFWyJsnW9jVfJY9xzrZX9dFQeUFnAUnOHOgihuF9XbkEjqn5FitOJdbBchyKquZ1TkE+VfaeLnlC7Z/3kliYw+v1Q2yq+YO71T1kVP6Cx/nnqP1YDPTo5MBfxH6GvREcqyNWYA+mZh183prG1uPXWbr0V621Y7x0pEptlf/w84qF2mOexws66Mk6zI3frgbiDFrUxBLE2Cou7h4Z5TNjR0k1PWTcGScZ0vdrM/3siHPR3yBlx0OD29XuNiXP8RXrX+YSUKf438TUNo1yIbqW2ypmWRjkYfdTj8NXYLma5D1NSSUGrzi8JJ6eJrMukncs+Z3YNGweAE6YtZnsLNlkLiP/mRjsYfMUwY+9Z3pp3zuJmwtg6QKP7sr5rg+YJZny1tYvAAdfHXYQ1zNKM+UzZDs9ON+YNqlCDn8SkxDJzxXBIllBnXnTeNiBEQsQx1c9P0UTztcbCrz0tFv2jRpwFn5ebzwVpMpYm+9wOVW10MOkcvQthDppCNTPnY4XWwonuNQm3qv83cVhBZ74TbEF8ILJYKTP5lGJTYwsStEtqVYJ6zudLPJ4ebVWj/DgR+1vQAJbc9pg/W5kNogmJC9kVkYdVTUUhz8GfmVc/eQl8Q6N1sqfVzqU4mikEtoAfLRpzrhyQ8h//T8ZXWM+jMK+R33jhvsdHpIOurj/G1lXIBcQ4sYnYL0z2BNNtS2B0z2v2N1ohsSh3Ly9Y0bNHYb9Mt2NEZyDS1i+gE4u+H0b4GpbkjKrZxagLUlk21TSEsW7Z0vBBkzHxdsyeRXFNmShYnIkM6GjJL1xrYpjW3Im/CZNUtLsW9KNSwiHn1brhG2MTmsNhdL2pioTY3c3MS2MdGwqnzkWzMNGRCz4gWwpM2pFao+/G/b838BcfpXnavGZQgAAAAASUVORK5CYII=";

// ================= Data Loading & Offline Fallback =================
function isValidQuotaPayload(json) {
  if (!json || typeof json !== "object") return false;
  if (json.pools && typeof json.pools === "object" && Object.keys(json.pools).length > 0) return true;
  if (json.gemini && typeof json.gemini === "object") return true;
  if (json.claude && typeof json.claude === "object") return true;
  return false;
}

function normalizeQuotaEndpoint(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const cleaned = rawUrl.trim().replace(/\/+$/, "").replace(/\/quota$/i, "");
  return cleaned ? `${cleaned}/quota` : "";
}

async function loadData() {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_KEY);
  const endpoints = [WORKER_URL, FALLBACK_WORKER_URL]
    .map(normalizeQuotaEndpoint)
    .filter(Boolean);

  for (const apiUrl of endpoints) {
    try {
      const req = new Request(apiUrl);
      req.timeoutInterval = 3;
      const json = await req.loadJSON();
      if (isValidQuotaPayload(json)) {
        try {
          fm.writeString(cachePath, JSON.stringify(json));
        } catch (_) {}
        return json;
      }
    } catch (_) {}
  }

  if (fm.fileExists(cachePath)) {
    try {
      const cached = JSON.parse(fm.readString(cachePath));
      if (isValidQuotaPayload(cached)) return cached;
    } catch (_) {}
  }
  return null;
}

function extractPools(data) {
  const pools = {};
  if (!data || typeof data !== "object") return pools;

  if (data.pools && typeof data.pools === "object") {
    for (const key of Object.keys(data.pools)) {
      const p = data.pools[key];
      if (p && (p.weekly || p.fiveHour)) pools[key] = p;
    }
  }
  if (!pools.gemini && data.gemini) {
    pools.gemini = { key: "gemini", shortName: "Gemini", ...data.gemini };
  }
  if (!pools.claude && data.claude) {
    pools.claude = { key: "claude", shortName: "Claude", ...data.claude };
  }
  return pools;
}

function getPoolDisplayLabel(poolKey, poolData) {
  if (poolKey === "gemini") return "Gemini";
  if (poolKey === "claude") return "Claude";
  return poolData?.shortName || poolKey;
}

// Natural time deduction with disabled / weekly-exhausted handling and accurate expiry self-healing
function evalBucket(bucket, nowMs = Date.now()) {
  if (!bucket) return { percent: 100, disabled: false };
  const resetEpoch = bucket.resetTime ? new Date(bucket.resetTime).getTime() : NaN;
  const hasValidReset = !isNaN(resetEpoch);
  const diffMs = hasValidReset ? resetEpoch - nowMs : NaN;

  if (bucket.disabled) {
    if (hasValidReset && diffMs <= 0) {
      return { percent: 100, disabled: false };
    }
    return { percent: 0, disabled: true };
  }

  // Only self-heal to 100% when a valid reset timestamp has actually elapsed
  if (hasValidReset && diffMs <= 0) return { percent: 100, disabled: false };

  const rawPct = typeof bucket.effectivePercent === "number" ? bucket.effectivePercent : bucket.percent;
  const pct = Math.max(0, Math.min(100, Number.isFinite(rawPct) ? Math.round(rawPct) : 100));
  return { percent: pct, disabled: false };
}

function lerpColor(c1, c2, f) {
  const n1 = parseInt(c1.slice(1), 16), n2 = parseInt(c2.slice(1), 16);
  const r = Math.round(((n1 >> 16) & 255) + f * (((n2 >> 16) & 255) - ((n1 >> 16) & 255)));
  const g = Math.round(((n1 >> 8) & 255) + f * (((n2 >> 8) & 255) - ((n1 >> 8) & 255)));
  const b = Math.round((n1 & 255) + f * ((n2 & 255) - (n1 & 255)));
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

// Lightweight 26pt retina ring (step-reduced >= 82% vs naive 360-step loop)
function drawRing(size, percent, label, c1, c2) {
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const cx = size / 2, cy = size / 2;
  const lineW = size > 40 ? 4.2 : 2.6;
  const r = size / 2 - lineW / 2 - 0.5;
  const capR = lineW / 2;

  // 1. Track ring
  ctx.setStrokeColor(new Color("#FFFFFF", 0.18));
  ctx.setLineWidth(lineW);
  ctx.strokeEllipse(new Rect(cx - r, cy - r, r * 2, r * 2));

  // 2. Active gradient arc
  const p = Math.max(0, Math.min(100, percent));
  if (p > 0) {
    const startAngle = -Math.PI / 2;
    const sweep = (p / 100) * 2 * Math.PI;
    const steps = Math.min(360, Math.max(16, Math.floor(sweep * r * 0.7)));

    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const angle = startAngle + f * sweep;
      const hex = lerpColor(c1, c2, f);
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      ctx.setFillColor(new Color(hex));
      ctx.fillEllipse(new Rect(x - capR, y - capR, lineW, lineW));
    }
  }

  // 3. Center label (e.g. G / C or 1w / 5h)
  ctx.setFont(Font.boldSystemFont(size > 40 ? 14 : 9.5));
  ctx.setTextColor(Color.white());
  ctx.setTextAlignedCenter();
  const textH = size > 40 ? 18 : 12;
  ctx.drawTextInRect(label, new Rect(0, cy - textH / 2, size, textH));

  return ctx.getImage();
}

async function createWidget() {
  const widget = new ListWidget();
  const isLockScreen = config.runsInWidget
    ? config.widgetFamily === "accessoryRectangular" || config.runsInAccessoryWidget
    : true;

  widget.backgroundColor = isLockScreen ? Color.clear() : new Color("#16161A");
  widget.setPadding(isLockScreen ? 0 : 10, isLockScreen ? 0 : 12, isLockScreen ? 0 : 10, isLockScreen ? 0 : 12);

  const data = await loadData();
  const pools = extractPools(data);
  const availableKeys = Object.keys(pools);
  const useDual5h = WIDGET_MODE === "dual_5h" && Boolean(pools.gemini && pools.claude);

  const singleKey =
    WIDGET_MODE !== "dual_5h" && pools[WIDGET_MODE]
      ? WIDGET_MODE
      : pools.gemini
      ? "gemini"
      : availableKeys[0] || "gemini";
  const singlePool = pools[singleKey] || null;

  const gem5h = useDual5h ? evalBucket(pools.gemini.fiveHour) : null;
  const gem1w = useDual5h ? evalBucket(pools.gemini.weekly) : null;
  const cld5h = useDual5h ? evalBucket(pools.claude.fiveHour) : null;
  const cld1w = useDual5h ? evalBucket(pools.claude.weekly) : null;

  // Header
  const header = widget.addStack();
  header.centerAlignContent();

  const logoImg = Image.fromData(Data.fromBase64String(AGY_REAL_LOGO_BASE64));
  const logo = header.addImage(logoImg);
  logo.imageSize = new Size(isLockScreen ? 12 : 14, isLockScreen ? 12 : 14);
  header.addSpacer(4);

  const title = header.addText("AntiGravity");
  title.font = Font.boldSystemFont(isLockScreen ? 10.5 : 12.5);
  title.textColor = Color.white();
  title.lineLimit = 1;
  title.minimumScaleFactor = 0.8;

  header.addSpacer();

  const headerTag = useDual5h
    ? `1w ${gem1w.percent}%·${cld1w.percent}%`
    : singleKey !== "gemini" && singlePool
    ? getPoolDisplayLabel(singleKey, singlePool)
    : "Usage limits";
  const limits = header.addText(headerTag);
  limits.font = Font.systemFont(isLockScreen ? 8.5 : 9.5);
  limits.textColor = new Color("#FFFFFF", 0.7);
  limits.lineLimit = 1;
  limits.minimumScaleFactor = 0.75;

  // Dual-column rings with clean, spacious labels (never cramped or truncated)
  widget.addSpacer(isLockScreen ? 4 : 8);
  const body = widget.addStack();
  body.centerAlignContent();

  function renderCol(parent, pct, ringLabel, titleText, valueText, c1, c2, isDisabled) {
    const col = parent.addStack();
    col.centerAlignContent();

    const ring = col.addImage(drawRing(26, pct, ringLabel, c1, c2));
    ring.imageSize = new Size(26, 26);
    col.addSpacer(4.5);

    const txt = col.addStack();
    txt.layoutVertically();

    const t = txt.addText(titleText);
    t.font = Font.systemFont(9);
    t.textColor = new Color("#FFFFFF", 0.78);
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.75;
    txt.addSpacer(1);

    const pText = txt.addText(valueText);
    pText.font = Font.boldSystemFont(12);
    pText.textColor = isDisabled ? new Color("#FFFFFF", 0.6) : Color.white();
    pText.lineLimit = 1;
    pText.minimumScaleFactor = 0.75;
  }

  if (useDual5h) {
    renderCol(
      body,
      gem5h.percent,
      "G",
      "Gemini",
      gem5h.disabled ? "Locked" : `${gem5h.percent}%`,
      "#FF1744",
      "#007AFF",
      gem5h.disabled
    );
    body.addSpacer(6);
    renderCol(
      body,
      cld5h.percent,
      "C",
      "Claude",
      cld5h.disabled ? "Locked" : `${cld5h.percent}%`,
      "#D500F9",
      "#FF4081",
      cld5h.disabled
    );
  } else {
    const weekly = evalBucket(singlePool?.weekly);
    const fiveH = evalBucket(singlePool?.fiveHour);
    const isClaude = singleKey === "claude";

    renderCol(
      body,
      weekly.percent,
      "1w",
      "Weekly",
      weekly.disabled ? "Locked" : `${weekly.percent}%`,
      isClaude ? "#FF9100" : "#FFE600",
      isClaude ? "#FF3D00" : "#00E676",
      weekly.disabled
    );
    body.addSpacer(6);
    renderCol(
      body,
      fiveH.percent,
      "5h",
      "5 hours",
      fiveH.disabled ? "Locked" : `${fiveH.percent}%`,
      isClaude ? "#D500F9" : "#FF1744",
      isClaude ? "#FF4081" : "#007AFF",
      fiveH.disabled
    );
  }

  widget.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
  return widget;
}

const widget = await createWidget();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentAccessoryRectangular();
}
Script.complete();
