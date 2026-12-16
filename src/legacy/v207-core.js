/**
 * Проверка обновления раз в сутки, выбор дня в графике шагов, HSL-пикер темы и цвет дня цикла по фазе.
 */
// ==================== V2.0.7 MODULAR CORE: 24H UPDATE CHECK, CLICKABLE PEDOMETER DAYS, HSL COLOR PICKER, CYCLE PHASE COLORS ====================
(function() {
  // ---------- 1. 24-HOUR AUTOMATIC UPDATE CHECK + HEADER "ОБНОВИТЬ" BUTTON ----------
  const UPD_CHECK_KEY = "t2000_last_upd_check_ts";
  const DAY_MS = 24 * 60 * 60 * 1000;

  const _origCheckForAppUpdate = window.checkForAppUpdate;
  window.checkForAppUpdate = async function(manual = false) {
    try { localStorage.setItem(UPD_CHECK_KEY, String(Date.now())); } catch (e) {}
    if (typeof _origCheckForAppUpdate === "function") {
      await _origCheckForAppUpdate(manual);
    }
    const banner = document.getElementById("app-update-banner");
    const link = document.getElementById("upd-banner-link");
    const hdrBtn = document.getElementById("header-update-btn");
    if (hdrBtn && banner && banner.classList.contains("show")) {
      if (link && link.href) hdrBtn.href = link.href;
      hdrBtn.classList.add("show");
    }
  };

  function maybeRunDailyUpdateCheck() {
    let last = 0;
    try { last = parseInt(localStorage.getItem(UPD_CHECK_KEY) || "0", 10) || 0; } catch (e) {}
    if (Date.now() - last >= DAY_MS) {
      window.checkForAppUpdate(false);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") maybeRunDailyUpdateCheck();
  });
  setInterval(maybeRunDailyUpdateCheck, 60 * 60 * 1000);

  // ---------- 2. CLICKABLE DAYS IN PEDOMETER CHART (7D & 30D) ----------
  let pedSelectedDate = null;

  window.selectPedometerDay = function(ds) {
    pedSelectedDate = ds;
    if (typeof window.renderPedometerModal === "function") {
      window.renderPedometerModal();
    }
  };

  function formatShortRuDate(ds) {
    if (!ds) return "сегодня";
    const td = todayStr();
    if (ds === td) return "сегодня";
    const parts = ds.split("-");
    return parts.length === 3 ? `${parts[2]}.${parts[1]}` : ds;
  }

  const _origRenderPedModalV207 = window.renderPedometerModal;
  window.renderPedometerModal = function() {
    if (typeof _origRenderPedModalV207 === "function") _origRenderPedModalV207();
    if (!state || !state.body) return;
    const td = todayStr();
    if (!pedSelectedDate) pedSelectedDate = td;

    const log = state.body.stepsLog || {};
    const legacy = state.stepsHistory || {};
    const todaySteps = state.body.stepsDate === td ? (state.body.steps || 0) : (log[td] || 0);

    function getStepsForDate(ds) {
      if (ds === td) return Math.max(todaySteps, log[ds] || 0);
      if (typeof log[ds] === "number") return log[ds];
      if (typeof legacy[ds] === "number") return legacy[ds];
      return 0;
    }

    const selSteps = getStepsForDate(pedSelectedDate);
    const weightKg = parseFloat(state.body.weight) || 62;
    const heightCm = parseFloat(state.profile && state.profile.height) || 168;
    const strideM = (heightCm * 0.415) / 100;
    const km = (selSteps * strideM) / 1000;
    const kcal = Math.round(selSteps * 0.04 * (weightKg / 65));

    const elToday = document.getElementById("ped-today-val");
    const elKcal = document.getElementById("ped-kcal-val");
    const elKm = document.getElementById("ped-km-val");
    if (elToday) {
      elToday.textContent = selSteps.toLocaleString("ru-RU");
      const lbl = elToday.nextElementSibling;
      if (lbl) lbl.textContent = `Шагов (${formatShortRuDate(pedSelectedDate)})`;
    }
    if (elKcal) elKcal.textContent = `${kcal} ккал`;
    if (elKm) elKm.textContent = `${km.toFixed(2)} км`;

    // Re-render clickable chart bars
    const svg = document.getElementById("ped-modal-chart");
    if (svg) {
      const is30 = document.getElementById("ped-range-30")?.classList.contains("active");
      const n = is30 ? 30 : 7;
      const data = [];
      for (let i = n - 1; i >= 0; i--) {
        const ds = addDaysToStr(td, -i);
        data.push({ ds, v: getStepsForDate(ds) });
      }
      const maxV = Math.max(3000, ...data.map(x => x.v));
      const W = 320, H = 90, padB = 18, padT = 8;
      const barW = Math.max(5, Math.floor((W - 16) / data.length) - (data.length > 10 ? 2 : 8));
      const stepX = (W - 16) / data.length;
      svg.innerHTML = data.map((it, idx) => {
        const bh = Math.max(4, Math.round(((H - padB - padT) * it.v) / maxV));
        const x = Math.round(8 + idx * stepX + (stepX - barW) / 2);
        const y = H - padB - bh;
        const isSel = it.ds === pedSelectedDate;
        const fill = isSel ? "var(--accent-btn)" : (it.ds === td ? "var(--accent-main)" : "var(--accent-soft)");
        const showLbl = data.length <= 7 || idx % 5 === 0 || idx === data.length - 1;
        return `
          <g class="ped-bar-hit" onclick="selectPedometerDay('${it.ds}')">
            <rect x="${Math.round(8 + idx * stepX)}" y="0" width="${Math.ceil(stepX)}" height="${H}" fill="transparent"></rect>
            <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="${data.length > 10 ? 2 : 4}" fill="${fill}" opacity="${it.v > 0 || isSel ? 0.96 : 0.25}" ${isSel ? 'stroke="var(--text-primary)" stroke-width="1.2"' : ''}></rect>
            ${showLbl ? `<text x="${x + barW/2}" y="${H - 4}" text-anchor="middle" font-size="8.5" font-weight="${isSel ? '800' : '400'}" fill="${isSel ? 'var(--text-primary)' : 'var(--text-muted)'}">${it.ds.slice(8)}</text>` : ''}
          </g>
        `;
      }).join("");
    }
  };

  const _origOpenPedV207 = window.openPedometerModal;
  window.openPedometerModal = function() {
    pedSelectedDate = todayStr();
    if (typeof _origOpenPedV207 === "function") _origOpenPedV207();
  };

  // ---------- 3. CYCLE CALENDAR TOP INDICATOR COLOR BY PHASE ----------
  const _origRenderCycleV207 = window.renderCycleCalendar;
  window.renderCycleCalendar = function() {
    if (typeof _origRenderCycleV207 === "function") _origRenderCycleV207();
    if (typeof getCycleDayAndPhase !== "function") return;
    const tdInfo = getCycleDayAndPhase(todayStr());
    const circle = document.querySelector(".flo-circle");
    const titleEl = document.getElementById("flo-phase-title");
    if (!circle || !tdInfo) return;

    let borderCol = "#4ec9a0"; // Follicular: fresh teal-green
    let bgCol = "rgba(78, 201, 160, 0.14)";
    if (tdInfo.isPeriod || tdInfo.cls === "period") {
      borderCol = "#e47a9e"; // Menstruation: crimson/rose
      bgCol = "rgba(214, 96, 134, 0.16)";
    } else if (tdInfo.cls === "ovul") {
      borderCol = "#e6b35c"; // Ovulation: warm gold
      bgCol = "rgba(230, 179, 92, 0.16)";
    } else if (tdInfo.cls === "luteal") {
      borderCol = "#9b8fe8"; // Luteal: calm lavender
      bgCol = "rgba(155, 143, 232, 0.15)";
    }
    circle.style.borderColor = borderCol;
    circle.style.background = bgCol;
    if (titleEl) titleEl.style.color = borderCol;
  };
  setTimeout(() => { if (typeof window.renderCycleCalendar === "function") window.renderCycleCalendar(); }, 250);

  // ---------- 4. CUSTOM HSL + HEX COLOR PICKER (REPLACES NATIVE ANDROID COLOR GRID) ----------
  let activeColorInputId = null;

  function hexToHsl(hex) {
    let hStr = (hex || "#121316").replace("#", "").trim();
    if (hStr.length === 3) hStr = hStr.split("").map(c => c + c).join("");
    if (!/^[0-9a-f]{6}$/i.test(hStr)) hStr = "121316";
    const r = parseInt(hStr.slice(0, 2), 16) / 255;
    const g = parseInt(hStr.slice(2, 4), 16) / 255;
    const b = parseInt(hStr.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return "#" + [f(0), f(8), f(4)].map(x => Math.round(255 * x).toString(16).padStart(2, "0")).join("");
  }

  function updateHslPickerUI(h, s, l, pushToInput = true) {
    const hex = hslToHex(h, s, l);
    const prev = document.getElementById("hsl-preview-bar");
    const hexLbl = document.getElementById("hsl-preview-hex");
    const infoLbl = document.getElementById("hsl-preview-info");
    const hVal = document.getElementById("hsl-h-val");
    const sVal = document.getElementById("hsl-s-val");
    const lVal = document.getElementById("hsl-l-val");
    const sRange = document.getElementById("hsl-s");
    const lRange = document.getElementById("hsl-l");
    const hexInp = document.getElementById("hsl-hex-input");

    if (prev) {
      prev.style.background = hex;
      prev.style.color = l > 55 ? "#151515" : "#f5f5f5";
    }
    if (hexLbl) hexLbl.textContent = hex.toUpperCase();
    if (infoLbl) infoLbl.textContent = `H:${h}° S:${s}% L:${l}%`;
    if (hVal) hVal.textContent = `${h}°`;
    if (sVal) sVal.textContent = `${s}%`;
    if (lVal) lVal.textContent = `${l}%`;
    if (sRange) sRange.style.background = `linear-gradient(to right, hsl(${h},0%,${l}%), hsl(${h},100%,${l}%))`;
    if (lRange) lRange.style.background = `linear-gradient(to right, #000, hsl(${h},${s}%,50%), #fff)`;
    if (hexInp && document.activeElement !== hexInp) hexInp.value = hex.toUpperCase();

    if (pushToInput && activeColorInputId) {
      const target = document.getElementById(activeColorInputId);
      if (target) {
        target.value = hex;
        target.setAttribute("value", hex);
        if (typeof window.previewCustomTheme === "function") window.previewCustomTheme();
      }
    }
  }

  window.openHslColorPicker = function(inputId, labelText) {
    const target = document.getElementById(inputId);
    if (!target) return;
    activeColorInputId = inputId;
    const titleEl = document.getElementById("hsl-picker-title");
    if (titleEl) titleEl.textContent = labelText || "Подбор оттенка";
    const { h, s, l } = hexToHsl(target.value);
    const hEl = document.getElementById("hsl-h");
    const sEl = document.getElementById("hsl-s");
    const lEl = document.getElementById("hsl-l");
    if (hEl) hEl.value = h;
    if (sEl) sEl.value = s;
    if (lEl) lEl.value = l;
    updateHslPickerUI(h, s, l, false);
    openModal("modal-hsl-picker");
  };

  function bindHslControls() {
    const hEl = document.getElementById("hsl-h");
    const sEl = document.getElementById("hsl-s");
    const lEl = document.getElementById("hsl-l");
    const hexInp = document.getElementById("hsl-hex-input");
    const onSlide = () => {
      updateHslPickerUI(
        parseInt(hEl.value, 10) || 0,
        parseInt(sEl.value, 10) || 0,
        parseInt(lEl.value, 10) || 0,
        true
      );
    };
    if (hEl) hEl.addEventListener("input", onSlide);
    if (sEl) sEl.addEventListener("input", onSlide);
    if (lEl) lEl.addEventListener("input", onSlide);
    if (hexInp) {
      hexInp.addEventListener("input", () => {
        const v = hexInp.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          const { h, s, l } = hexToHsl(v);
          if (hEl) hEl.value = h;
          if (sEl) sEl.value = s;
          if (lEl) lEl.value = l;
          updateHslPickerUI(h, s, l, true);
        }
      });
    }

    // Intercept clicks on all 6 theme color inputs so Android's ugly grid picker never opens
    const labels = {
      "cth-bg": "Фон экрана",
      "cth-card": "Карточки",
      "cth-input": "Поля ввода",
      "cth-btn": "Кнопки / Акцент",
      "cth-shift": "Выделение задач",
      "cth-text": "Основной текст"
    };
    Object.keys(labels).forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("click", (e) => {
        e.preventDefault();
        window.openHslColorPicker(id, labels[id]);
      });
    });
  }

  bindHslControls();
})();
