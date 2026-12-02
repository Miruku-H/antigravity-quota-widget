// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: blue; icon-glyph: bolt;

// ================= Configuration / 配置区 =================
// Primary Cloudflare Worker domain (Custom Domain recommended in China Mainland; no trailing slash)
const WORKER_URL = "https://<YOUR_WORKER_SUBDOMAIN>.workers.dev";
// Optional fallback Worker URL (leave empty "" to disable)
const FALLBACK_WORKER_URL = "";
// Display mode:
//   "dual"   -> Show both Gemini & Claude pools (5h + Weekly) on one 1x4 card (default)
//   "gemini" -> Classic large single-pool layout for Gemini only
//   "claude" -> Classic large single-pool layout for Claude only
const DISPLAY_MODE = "dual";
// Pool order when DISPLAY_MODE === "dual" (up to 2 pools rendered on 1x4)
const POOL_KEYS = ["gemini", "claude"];

const LOCAL_BG_NAME = "agy-medium-bg.jpg";
const CACHE_KEY = "agy-quota-cache.json";
// =========================================================

// Official AntiGravity 4-color icon (Retina transparent PNG)
const AGY_REAL_LOGO_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAASwSURBVFhHvZdbbFRVFIYRH3nnEQMEIwkYDW0wWsBE06DSB4nYUgOmbaIPBBIflNCLTXq/DG0ttSm9DN6aEoXGIkGCgKWlFdAo0XJJL7bQWqptmWo70zIzZ39mz9l7embmTJnWyJ/snLPXWWv9/7nsddZetuwhAB6zjOUxjmBMeL6YoRI9Hm5fLGQOmSvcviCsASrBCmAl8ASwGlgDrA0b0iavSR/pK2OCNxCzCB0ErAMqgB+Bv4AZIYQHmAXmooxZ5TMjY4QQ14DDMpc1d1RolUA6MI0JoY5LgY6VudKtHBEII9fBPiGEX51bhqGGxWaEzUGoWJ9FSIaVy478KSGEK8BuBttDmPmEZxLhugd+5ars4dC5hBD3JUeECMt7L1cxUrUNTALDP4Prei6upjjcOZvx5qUhem8qFyM0ZB46p8PKKU8Ca1Wt2yvKKUoWU0DvrRx+bl3HQNPzjBW8yN9p8cxlJCFGhpWb7ZPQOSVHkNMqQC6bMeUUkUGoOxue7OJ4eyLffJtCe3Mqv1amcDc7hfvJ25hz5Gvn0GAT2ig5VtgJkGv3oV/+iZ4SCr9Lo+r0BzS1ZHGqNpOree8xcCCDib3J+Ad/Nx0jRWiD5FhpJ2CVWsNWZzUxp2PuEQ62v8++M4Xsb63lUPMnVNR/yvHyWi5lF9Oz512mvmw1g4yItxhIojhWWQXoFSCrmCwyQWcNQz3+s0MdvNFWyJsnW9jVfJY9xzrZX9dFQeUFnAUnOHOgihuF9XbkEjqn5FitOJdbBchyKquZ1TkE+VfaeLnlC7Z/3kliYw+v1Q2yq+YO71T1kVP6Cx/nnqP1YDPTo5MBfxH6GvREcqyNWYA+mZh183prG1uPXWbr0V621Y7x0pEptlf/w84qF2mOexws66Mk6zI3frgbiDFrUxBLE2Cou7h4Z5TNjR0k1PWTcGScZ0vdrM/3siHPR3yBlx0OD29XuNiXP8RXrX+YSUKf438TUNo1yIbqW2ypmWRjkYfdTj8NXYLma5D1NSSUGrzi8JJ6eJrMukncs+Z3YNGweAE6YtZnsLNlkLiP/mRjsYfMUwY+9Z3pp3zuJmwtg6QKP7sr5rg+YJZny1tYvAAdfHXYQ1zNKM+UzZDs9ON+YNqlCDn8SkxDJzxXBIllBnXnTeNiBEQsQx1c9P0UTztcbCrz0tFv2jRpwFn5ebzwVpMpYm+9wOVW10MOkcvQthDppCNTPnY4XWwonuNQm3qv83cVhBZ74TbEF8ILJYKTP5lGJTYwsStEtqVYJ6zudLPJ4ebVWj/DgR+1vQAJbc9pg/W5kNogmJC9kVkYdVTUUhz8GfmVc/eQl8Q6N1sqfVzqU4mikEtoAfLRpzrhyQ8h//T8ZXWM+jMK+R33jhvsdHpIOurj/G1lXIBcQ4sYnYL0z2BNNtS2B0z2v2N1ohsSh3Ly9Y0bNHYb9Mt2NEZyDS1i+gE4u+H0b4GpbkjKrZxagLUlk21TSEsW7Z0vBBkzHxdsyeRXFNmShYnIkM6GjJL1xrYpjW3Im/CZNUtLsW9KNSwiHn1brhG2MTmsNhdL2pioTY3c3MS2MdGwqnzkWzMNGRCz4gWwpM2pFao+/G/b838BcfpXnavGZQgAAAAASUVORK5CYII=";

const POOL_THEMES = {
  gemini: {
    label: "Gemini",
    dot: "#4FC3F7",
    fiveHour: ["#FF1744", "#007AFF"],
    weekly: ["#FFE600", "#00E676"],
  },
  claude: {
    label: "Claude",
    dot: "#FFB74D",
    fiveHour: ["#D500F9", "#FF4081"],
    weekly: ["#FF9100", "#FF3D00"],
  },
  default: {
    label: "Model Pool",
    dot: "#B388FF",
    fiveHour: ["#7C4DFF", "#00B0FF"],
    weekly: ["#FFD740", "#69F0AE"],
  },
};

// ================= Wallpaper & Frosted Glass Engine (5-Direction Crop) =================
function processFrostedWallpaper(img, align = "center") {
  if (!img || !img.size || img.size.width <= 0 || img.size.height <= 0) return null;
  const TARGET_WIDTH = 720;
  const TARGET_HEIGHT = 336; // 2.14:1 fixed pixel buffer (~968 KB RGBA, safe for WidgetKit 30MB limit)

  const ctx = new DrawContext();
  ctx.size = new Size(TARGET_WIDTH, TARGET_HEIGHT);
  ctx.opaque = false;
  ctx.respectScreenScale = false;

  // 1. Aspect-Fill crop with manual gravity alignment
  const scale = Math.max(TARGET_WIDTH / img.size.width, TARGET_HEIGHT / img.size.height);
  const drawW = img.size.width * scale;
  const drawH = img.size.height * scale;
  let drawX = (TARGET_WIDTH - drawW) / 2;
  let drawY = (TARGET_HEIGHT - drawH) / 2;

  if (align === "top") {
    drawY = 0;
  } else if (align === "bottom") {
    drawY = TARGET_HEIGHT - drawH;
  } else if (align === "left") {
    drawX = 0;
  } else if (align === "right") {
    drawX = TARGET_WIDTH - drawW;
  }

  ctx.drawImageInRect(img, new Rect(drawX, drawY, drawW, drawH));

  // 2. Dark contrast matte (#000000 @ 0.45)
  ctx.setFillColor(new Color("#000000", 0.45));
  ctx.fillRect(new Rect(0, 0, TARGET_WIDTH, TARGET_HEIGHT));

  // 3. Ambient glass slate tint (#12141C @ 0.22)
  ctx.setFillColor(new Color("#12141C", 0.22));
  ctx.fillRect(new Rect(0, 0, TARGET_WIDTH, TARGET_HEIGHT));

  return ctx.getImage();
}

// Returns false when the user explicitly cancels the setup dialog
async function handleSetupMenu() {
  const alert = new Alert();
  alert.title = "AntiGravity 组件外观设置";
  alert.message = "请选择对 1×4 中号小组件背景的操作：";
  alert.addAction("选择并裁剪新壁纸 (自动应用毛玻璃质感)"); // 0
  alert.addAction("重置为深色磨砂"); // 1
  alert.addAction("预览组件"); // 2
  alert.addCancelAction("取消");

  const choice = await alert.presentAlert();
  if (choice === -1) return false;

  const fm = FileManager.local();
  const bgPath = fm.joinPath(fm.documentsDirectory(), LOCAL_BG_NAME);

  if (choice === 0) {
    try {
      const img = await Photos.fromLibrary();
      if (img) {
        const cropsVertically = img.size.height / img.size.width > 336 / 720;
        let align = "center";

        const cropAlert = new Alert();
        cropAlert.title = "选择画面裁剪重心";
        cropAlert.message = cropsVertically
          ? "图片比组件更高，请选择上下重点保留区域："
          : "图片比组件更宽，请选择左右重点保留区域：";

        if (cropsVertically) {
          cropAlert.addAction("⬆️ 靠上取景 (保留顶部/人物面部)"); // 0
          cropAlert.addAction("🎯 居中取景 (常规平衡)"); // 1
          cropAlert.addAction("⬇️ 靠下取景 (保留底部主体)"); // 2
        } else {
          cropAlert.addAction("⬅️ 靠左取景"); // 0
          cropAlert.addAction("🎯 居中取景"); // 1
          cropAlert.addAction("➡️ 靠右取景"); // 2
        }
        cropAlert.addCancelAction("取消");

        const cropChoice = await cropAlert.presentAlert();
        if (cropChoice === -1) return true;

        if (cropsVertically) {
          if (cropChoice === 0) align = "top";
          else if (cropChoice === 1) align = "center";
          else if (cropChoice === 2) align = "bottom";
        } else {
          if (cropChoice === 0) align = "left";
          else if (cropChoice === 1) align = "center";
          else if (cropChoice === 2) align = "right";
        }

        const processed = processFrostedWallpaper(img, align);
        if (processed) {
          fm.writeImage(bgPath, processed);
        }
      }
    } catch (e) {
      console.log("选取壁纸失败或取消: " + e);
    }
  } else if (choice === 1) {
    if (fm.fileExists(bgPath)) {
      try {
        fm.remove(bgPath);
      } catch (e) {
        console.log("移除壁纸失败: " + e);
      }
    }
  }
  return true;
}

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
        return { data: json, fromCache: false };
      }
    } catch (_) {}
  }

  if (fm.fileExists(cachePath)) {
    try {
      const cached = JSON.parse(fm.readString(cachePath));
      if (isValidQuotaPayload(cached)) {
        return { data: cached, fromCache: true };
      }
    } catch (_) {}
  }
  return { data: null, fromCache: false };
}

// Extract normalized pool map supporting both v2 (`pools.*`) and v1 (`gemini.*`) schemas
function extractPools(data) {
  const pools = {};
  if (!data || typeof data !== "object") return pools;

  if (data.pools && typeof data.pools === "object") {
    for (const key of Object.keys(data.pools)) {
      const p = data.pools[key];
      if (p && (p.weekly || p.fiveHour)) {
        pools[key] = p;
      }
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
  return poolData?.shortName || (POOL_THEMES[poolKey] || POOL_THEMES.default).label;
}

// Human-friendly duration formatting (supports days for weekly buckets)
function formatDuration(diffMs) {
  const mTotal = Math.floor(diffMs / 60000);
  if (mTotal < 1) return "< 1m";
  const d = Math.floor(mTotal / 1440);
  const h = Math.floor((mTotal % 1440) / 60);
  const m = mTotal % 60;
  if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

// Natural time deduction with disabled/weekly-exhausted awareness and accurate expiry self-healing
function calcBucket(bucket, nowMs = Date.now()) {
  if (!bucket) {
    return { percent: 100, text: "100% left", compactValue: "100%", countdown: "Ready", compactCountdown: "Ready", disabled: false };
  }

  const resetEpoch = bucket.resetTime ? new Date(bucket.resetTime).getTime() : NaN;
  const hasValidReset = !isNaN(resetEpoch);
  const diffMs = hasValidReset ? resetEpoch - nowMs : NaN;

  // Handle upstream disabled bucket (e.g. 5h bucket gated when weekly limit hits 0%)
  if (bucket.disabled) {
    if (hasValidReset && diffMs <= 0) {
      return { percent: 100, text: "100% left", compactValue: "100%", countdown: "Ready", compactCountdown: "Ready", disabled: false };
    }
    const reason = bucket.disabledReason === "weekly_exhausted" ? "Weekly 0%" : "Disabled";
    return {
      percent: 0,
      text: "Locked",
      compactValue: "Locked",
      countdown: reason,
      compactCountdown: reason,
      disabled: true,
    };
  }

  // Only self-heal to 100% when a valid reset timestamp has actually elapsed
  if (hasValidReset && diffMs <= 0) {
    return { percent: 100, text: "100% left", compactValue: "100%", countdown: "Ready", compactCountdown: "Ready", disabled: false };
  }

  const rawPct = typeof bucket.effectivePercent === "number" ? bucket.effectivePercent : bucket.percent;
  const pct = Math.max(0, Math.min(100, Number.isFinite(rawPct) ? Math.round(rawPct) : 100));

  if (!hasValidReset) {
    const fallbackCountdown = typeof bucket.resetIn === "string" && bucket.resetIn.trim() ? bucket.resetIn.trim() : "Ready";
    return {
      percent: pct,
      text: `${pct}% left`,
      compactValue: `${pct}%`,
      countdown: fallbackCountdown,
      compactCountdown: fallbackCountdown,
      disabled: false,
    };
  }

  if (pct >= 100) {
    return {
      percent: 100,
      text: "100% left",
      compactValue: "100%",
      countdown: "Ready",
      compactCountdown: "Ready",
      disabled: false,
    };
  }

  const dur = formatDuration(diffMs);
  return {
    percent: pct,
    text: `${pct}% left`,
    compactValue: `${pct}%`,
    countdown: `Resets in ${dur}`,
    compactCountdown: dur,
    disabled: false,
  };
}

// Fast linear RGB interpolation
function lerpColor(c1, c2, f) {
  const n1 = parseInt(c1.slice(1), 16), n2 = parseInt(c2.slice(1), 16);
  const r = Math.round(((n1 >> 16) & 255) + f * (((n2 >> 16) & 255) - ((n1 >> 16) & 255)));
  const g = Math.round(((n1 >> 8) & 255) + f * (((n2 >> 8) & 255) - ((n1 >> 8) & 255)));
  const b = Math.round((n1 & 255) + f * ((n2 & 255) - (n1 & 255)));
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

// Draw small colored indicator dot for pool header
function drawDot(size, hex) {
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  ctx.setFillColor(new Color(hex));
  ctx.fillEllipse(new Rect(0, 0, size, size));
  return ctx.getImage();
}

// C^1 continuous vector capsule progress bar (semicircular endcaps + smooth gradient)
function drawCapsule(w, h, percent, c1, c2) {
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const r = h / 2;
  const bg = new Path();
  bg.addRoundedRect(new Rect(0, 0, w, h), r, r);
  ctx.addPath(bg);
  ctx.setFillColor(new Color("#FFFFFF", 0.22));
  ctx.fillPath();

  const p = Math.max(0, Math.min(100, percent));
  if (p > 0) {
    const fillW = Math.max(h, Math.min(w, w * (p / 100)));

    if (fillW <= h) {
      ctx.setFillColor(new Color(c1));
      ctx.fillEllipse(new Rect(0, 0, h, h));
    } else {
      const endHex = lerpColor(c1, c2, 1);
      ctx.setFillColor(new Color(endHex));
      ctx.fillEllipse(new Rect(fillW - h, 0, h, h));

      ctx.setFillColor(new Color(c1));
      ctx.fillEllipse(new Rect(0, 0, h, h));

      const step = 2;
      const span = Math.max(1, fillW - h);
      for (let x = r; x < fillW - r; x += step) {
        const curW = Math.min(step + 0.3, fillW - r - x);
        const t = Math.max(0, Math.min(1, (x - r) / span));
        const hex = lerpColor(c1, c2, t);
        ctx.setFillColor(new Color(hex));
        ctx.fillRect(new Rect(x, 0, curW, h));
      }
    }
  }
  return ctx.getImage();
}

// Resolve ordered list of pools to render based on DISPLAY_MODE
function selectPoolsToDisplay(pools) {
  const availableKeys = Object.keys(pools);
  if (availableKeys.length === 0) {
    return [{ key: "gemini", pool: { shortName: "Gemini", weekly: null, fiveHour: null } }];
  }

  if (DISPLAY_MODE !== "dual") {
    const key = pools[DISPLAY_MODE] ? DISPLAY_MODE : availableKeys[0];
    return [{ key, pool: pools[key] }];
  }

  const selected = [];
  for (const k of POOL_KEYS) {
    if (pools[k]) selected.push({ key: k, pool: pools[k] });
  }
  for (const k of availableKeys) {
    if (selected.length >= 2) break;
    if (!selected.some((item) => item.key === k)) {
      selected.push({ key: k, pool: pools[k] });
    }
  }
  return selected.slice(0, 2);
}

// Render compact 2-pool matrix row (fits all iPhones from SE 292x141pt to Pro Max 364x170pt)
function renderPoolRow(parent, poolKey, poolData) {
  const theme = POOL_THEMES[poolKey] || POOL_THEMES.default;
  const fiveH = calcBucket(poolData?.fiveHour);
  const weekly = calcBucket(poolData?.weekly);
  const BAR_W = 124;

  const rowWrap = parent.addStack();
  rowWrap.layoutVertically();

  // Pool title bar
  const titleRow = rowWrap.addStack();
  titleRow.centerAlignContent();
  const dotImg = titleRow.addImage(drawDot(6, theme.dot));
  dotImg.imageSize = new Size(6, 6);
  titleRow.addSpacer(5);

  const poolTitle = titleRow.addText(getPoolDisplayLabel(poolKey, poolData));
  poolTitle.font = Font.boldSystemFont(10);
  poolTitle.textColor = new Color("#FFFFFF", 0.92);
  poolTitle.lineLimit = 1;
  rowWrap.addSpacer(2.5);

  // Two-column metric strip: Left = 5h, Right = Weekly
  const metrics = rowWrap.addStack();

  function addMetricCell(container, label, info, colors) {
    const cell = container.addStack();
    cell.layoutVertically();

    const topLine = cell.addStack();
    topLine.size = new Size(BAR_W, 0);
    topLine.centerAlignContent();
    const lbl = topLine.addText(label);
    lbl.font = Font.systemFont(9);
    lbl.textColor = new Color("#FFFFFF", 0.72);
    lbl.lineLimit = 1;

    topLine.addSpacer();

    const val = topLine.addText(info.compactValue);
    val.font = Font.boldSystemFont(11);
    val.textColor = info.disabled
      ? new Color("#FFFFFF", 0.55)
      : info.percent <= 15
      ? new Color("#FF8A80")
      : Color.white();
    val.lineLimit = 1;
    val.minimumScaleFactor = 0.75;

    cell.addSpacer(2);

    const bar = cell.addImage(drawCapsule(BAR_W, 5.5, info.percent, colors[0], colors[1]));
    bar.imageSize = new Size(BAR_W, 5.5);

    cell.addSpacer(1.5);

    const cd = cell.addText(info.compactCountdown);
    cd.font = Font.systemFont(8.5);
    cd.textColor = info.disabled ? new Color("#FFB74D", 0.85) : new Color("#FFFFFF", 0.68);
    cd.lineLimit = 1;
    cd.minimumScaleFactor = 0.75;
  }

  addMetricCell(metrics, "5 hours", fiveH, theme.fiveHour);
  metrics.addSpacer(14);
  addMetricCell(metrics, "Weekly", weekly, theme.weekly);
}

// Render classic large single-pool 2-column layout (when single pool or explicit single mode)
function renderClassicSinglePool(widget, poolKey, poolData) {
  const theme = POOL_THEMES[poolKey] || POOL_THEMES.default;
  const weekly = calcBucket(poolData?.weekly);
  const fiveH = calcBucket(poolData?.fiveHour);

  widget.addSpacer(18);
  const body = widget.addStack();

  function addCol(parent, label, info, c1, c2) {
    const col = parent.addStack();
    col.layoutVertically();

    const t = col.addText(label);
    t.font = Font.systemFont(11);
    t.textColor = new Color("#FFFFFF", 0.72);
    t.lineLimit = 1;
    col.addSpacer(4);

    const val = col.addText(info.text);
    val.font = Font.boldSystemFont(21);
    val.textColor = info.disabled ? new Color("#FFFFFF", 0.58) : Color.white();
    val.lineLimit = 1;
    val.minimumScaleFactor = 0.75;
    col.addSpacer(6);

    const bar = col.addImage(drawCapsule(120, 8, info.percent, c1, c2));
    bar.imageSize = new Size(120, 8);
    col.addSpacer(6);

    const sub = col.addText(info.countdown);
    sub.font = Font.systemFont(10.5);
    sub.textColor = info.disabled ? new Color("#FFB74D", 0.9) : new Color("#FFFFFF", 0.72);
    sub.lineLimit = 1;
    sub.minimumScaleFactor = 0.75;
  }

  addCol(body, "Weekly", weekly, theme.weekly[0], theme.weekly[1]);
  body.addSpacer(22);
  addCol(body, "5 hours", fiveH, theme.fiveHour[0], theme.fiveHour[1]);
}

// Build widget
async function createWidget() {
  const widget = new ListWidget();
  const { data, fromCache } = await loadData();
  const pools = extractPools(data);
  const selected = selectPoolsToDisplay(pools);
  const isDual = selected.length >= 2;

  widget.setPadding(isDual ? 9 : 14, isDual ? 14 : 18, isDual ? 9 : 14, isDual ? 14 : 18);

  // Background: local persisted frosted wallpaper or default dark matte
  const fm = FileManager.local();
  const bgPath = fm.joinPath(fm.documentsDirectory(), LOCAL_BG_NAME);
  if (fm.fileExists(bgPath)) {
    try {
      widget.backgroundImage = fm.readImage(bgPath);
    } catch (_) {
      widget.backgroundColor = new Color("#16161A");
    }
  } else {
    widget.backgroundColor = new Color("#16161A");
  }

  // Header
  const header = widget.addStack();
  header.centerAlignContent();

  const logoImg = Image.fromData(Data.fromBase64String(AGY_REAL_LOGO_BASE64));
  const logo = header.addImage(logoImg);
  logo.imageSize = new Size(isDual ? 14 : 16, isDual ? 14 : 16);
  header.addSpacer(6);

  const title = header.addText("AntiGravity");
  title.font = Font.boldSystemFont(isDual ? 12.5 : 14);
  title.textColor = Color.white();
  title.lineLimit = 1;

  header.addSpacer();

  const rightTag = fromCache
    ? "Cached"
    : !isDual && selected[0].key !== "gemini"
    ? getPoolDisplayLabel(selected[0].key, selected[0].pool)
    : "Usage limits";
  const limits = header.addText(rightTag);
  limits.font = Font.systemFont(isDual ? 9.5 : 11);
  limits.textColor = new Color("#FFFFFF", 0.7);
  limits.lineLimit = 1;

  if (isDual) {
    widget.addSpacer(6);
    renderPoolRow(widget, selected[0].key, selected[0].pool);
    widget.addSpacer(6);
    renderPoolRow(widget, selected[1].key, selected[1].pool);
  } else {
    renderClassicSinglePool(widget, selected[0].key, selected[0].pool);
  }

  widget.addSpacer();
  widget.refreshAfterDate = new Date(Date.now() + 10 * 60 * 1000);
  return widget;
}

// Entrypoint
if (config.runsInApp) {
  const shouldPreview = await handleSetupMenu();
  if (shouldPreview) {
    const widget = await createWidget();
    await widget.presentMedium();
  }
} else if (config.runsInWidget) {
  const widget = await createWidget();
  Script.setWidget(widget);
} else {
  let shouldPreview = true;
  if (typeof Alert !== "undefined" && typeof Photos !== "undefined") {
    shouldPreview = await handleSetupMenu();
  }
  if (shouldPreview) {
    const widget = await createWidget();
    await widget.presentMedium();
  }
}
Script.complete();
