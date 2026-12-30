/**
 * Ядро приложения: состояние, сохранение, баллы и экраны разделов.
 * Вызывающий код живёт в глобальных функциях. Поздние слои часть из них подменяют.
 */

// ==================== 0. LOCAL DATE, UTILS & PWA ICON ====================
function todayStr() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().split('T')[0];
}
function addDaysToStr(ds, deltaDays) {
  const [y, m, d] = ds.split("-").map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
function diffDaysStr(fromDs, toDs) {
  const [y1, m1, d1] = fromDs.split("-").map(Number);
  const [y2, m2, d2] = toDs.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}
function escapeAttr(str) {
  return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}
function escapeHtml(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function formatPts(n) {
  return Number((Math.round(n * 10) / 10).toFixed(1));
}
function haptic(ms = 18) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}

(function setupPWA() {
  try {
    const headerIcon = BUNDLED_DATA.assets.cat192;
    const icon192 = BUNDLED_DATA.assets.catPwa192 || headerIcon;
    const icon512 = BUNDLED_DATA.assets.catPwa512 || BUNDLED_DATA.assets.cat512 || icon192;
    document.getElementById('pwa-icon').href = icon192;
    document.getElementById('pwa-apple-icon').href = icon192;
    const emb = document.getElementById('header-cat-emblem');
    if (emb) emb.src = headerIcon;

    const hrefClean = window.location.href.split('#')[0].split('?')[0];
    const scopeUrl = hrefClean.substring(0, hrefClean.lastIndexOf('/') + 1) || hrefClean;
    const manifest = {
      name: "Трекер2000", short_name: "Трекер2000",
      description: "Личный трекер баллов, задач, учёбы, здоровья и финансов",
      start_url: hrefClean, scope: scopeUrl, display: "standalone", orientation: "portrait",
      background_color: "#FAF9F6", theme_color: "#FAF9F6",
      icons: [
        { src: icon192, sizes: "192x192", type: "image/png" },
        { src: icon512, sizes: "512x512", type: "image/png" }
      ]
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(manifest))));
    document.getElementById('pwa-manifest').href = "data:application/manifest+json;base64," + encoded;
  } catch (e) {}
})();

function getWakeHour() {
  const h = state && state.energyPrompt && parseInt(state.energyPrompt.wakeHour, 10);
  return (!isNaN(h) && h >= 0 && h <= 12) ? h : 6;
}

function getDayBoundaryHour() {
  if (state && state.energyPrompt && state.energyPrompt.dayBoundaryHour !== undefined && state.energyPrompt.dayBoundaryHour !== null && state.energyPrompt.dayBoundaryHour !== "") {
    const bh = parseInt(state.energyPrompt.dayBoundaryHour, 10);
    if (!isNaN(bh) && bh >= 0 && bh <= 8) return bh;
  }
  return getWakeHour();
}

function isNightOverlapNow() {
  const bh = getDayBoundaryHour();
  return bh > 0 && new Date().getHours() < bh;
}

function logicalTodayStr() {
  const now = new Date();
  const bh = getDayBoundaryHour();
  if (bh > 0 && now.getHours() < bh) {
    return addDaysToStr(todayStr(), -1);
  }
  return todayStr();
}

function fmtDdMm(ds) {
  if (!ds || ds.length < 10) return ds || "";
  return `${ds.slice(8, 10)}.${ds.slice(5, 7)}`;
}

function isFarmModeOn() {
  return !(typeof state !== "undefined" && state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.farm === false);
}
