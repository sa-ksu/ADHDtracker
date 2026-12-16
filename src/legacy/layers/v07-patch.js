/**
 * Диалоги вместо alert, конструктор темы, видимость калорий и мужского цикла, фокус одного дела, лекарства и зарплатные правила.
 */
// ===== EXTRACTED: v7-patch =====
// ==================== 21. V7 CLEAN OVERHAUL PATCH ====================
(function() {
  // ---------- 1. CUSTOM DIALOGS ----------
  let _uidResolve = null;
  function _closeUiDialog(val) {
    const bd = document.getElementById("modal-ui-dialog");
    if (bd) bd.classList.remove("show");
    const r = _uidResolve;
    _uidResolve = null;
    if (r) r(val);
  }
  function _openUiDialog(mode, msg, defVal, title) {
    return new Promise(resolve => {
      _uidResolve = resolve;
      const bd = document.getElementById("modal-ui-dialog");
      const tEl = document.getElementById("uid-title");
      const mEl = document.getElementById("uid-msg");
      const inp = document.getElementById("uid-input");
      const bCancel = document.getElementById("uid-btn-cancel");
      const bOk = document.getElementById("uid-btn-ok");

      tEl.textContent = title || (mode === "confirm" ? "Подтверждение" : mode === "prompt" ? "Ввод данных" : "Уведомление");
      mEl.textContent = String(msg || "");
      inp.style.display = mode === "prompt" ? "block" : "none";
      bCancel.style.display = mode === "alert" ? "none" : "inline-flex";
      bOk.textContent = mode === "confirm" ? "Да" : "Готово";

      if (mode === "prompt") {
        inp.value = defVal !== undefined && defVal !== null ? String(defVal) : "";
        setTimeout(() => { inp.focus(); inp.select(); }, 40);
      }

      bOk.onclick = () => _closeUiDialog(mode === "prompt" ? inp.value : true);
      bCancel.onclick = () => _closeUiDialog(mode === "prompt" ? null : false);
      inp.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); bOk.click(); }
        if (e.key === "Escape") { e.preventDefault(); bCancel.click(); }
      };
      bd.classList.add("show");
    });
  }
  window.uiAlert = function(msg, title) { return _openUiDialog("alert", msg, "", title || "Уведомление"); };
  window.uiConfirm = function(msg, title) { return _openUiDialog("confirm", msg, "", title || "Подтверждение"); };
  window.uiPrompt = function(msg, defVal, title) { return _openUiDialog("prompt", msg, defVal || "", title || "Ввод"); };

  // ---------- 2. CUSTOM THEME BUILDER ----------
  const CUSTOM_THEME_PRESETS = {
    sand:  { bg: "#FAF9F6", card: "#F4F1EA", input: "#E6DAC8", btn: "#7d6750", shift: "#CBB9A4", text: "#2d251d" },
    slate: { bg: "#101720", card: "#182330", input: "#0c121a", btn: "#466a8f", shift: "#6f96bd", text: "#eef4f8" },
    sage:  { bg: "#f3f6f2", card: "#e8eee6", input: "#dae3d7", btn: "#4f6d55", shift: "#9cb5a0", text: "#1f2a21" },
    plum:  { bg: "#18101c", card: "#261a2d", input: "#120c16", btn: "#7c4d8a", shift: "#b58bc2", text: "#f5eff7" }
  };

  function _hexToRgb(hex) {
    const h = (hex || "#FAF9F6").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function _isLightHex(hex) {
    const { r, g, b } = _hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }
  function _applyCustomCssVars(cfg) {
    if (!cfg) return;
    const root = document.documentElement;
    const light = _isLightHex(cfg.bg);
    const shRgb = _hexToRgb(cfg.shift || cfg.btn);
    const btnLight = _isLightHex(cfg.btn);
    const txtRgb = _hexToRgb(cfg.text);
    const vars = {
      "--bg-primary": cfg.bg,
      "--bg-glow": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--bg-secondary": cfg.card,
      "--bg-card": cfg.card,
      "--bg-card-solid": cfg.card,
      "--bg-input": cfg.input,
      "--nav-bg": cfg.bg,
      "--border-color": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},${light ? 0.16 : 0.14})`,
      "--border-strong": cfg.shift,
      "--accent-soft": light ? cfg.btn : cfg.shift,
      "--accent-main": cfg.shift,
      "--accent-btn": cfg.btn,
      "--accent-btn-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--pill-active-bg": cfg.btn,
      "--pill-active-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--banner-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.16)`,
      "--text-primary": cfg.text,
      "--text-muted": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},0.65)`,
      "--shift-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--shift-border": cfg.shift,
      "--shift-text": cfg.text
    };
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    const meta = document.getElementById("meta-theme-color");
    if (meta) meta.setAttribute("content", cfg.bg);
  }
  function _clearCustomCssVars() {
    const root = document.documentElement;
    [
      "--bg-primary","--bg-glow","--bg-secondary","--bg-card","--bg-card-solid","--bg-input",
      "--nav-bg","--border-color","--border-strong","--accent-soft","--accent-main","--accent-btn",
      "--accent-btn-text","--pill-active-bg","--pill-active-text","--banner-bg","--text-primary",
      "--text-muted","--shift-bg","--shift-border","--shift-text"
    ].forEach(k => root.style.removeProperty(k));
  }

  const _origApplyThemeV7 = window.applyTheme;
  window.applyTheme = function(t) {
    if (t === "custom") {
      state.theme = "custom";
      if (!state.customTheme) state.customTheme = { ...CUSTOM_THEME_PRESETS.sand };
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
      saveState();
      renderThemeGallery();
      syncCustomThemeInputs();
      return;
    }
    _clearCustomCssVars();
    _origApplyThemeV7(t);
  };

  window.syncCustomThemeInputs = function() {
    const cfg = (state && state.customTheme) || CUSTOM_THEME_PRESETS.sand;
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV("cth-bg", cfg.bg); setV("cth-card", cfg.card); setV("cth-input", cfg.input);
    setV("cth-btn", cfg.btn); setV("cth-shift", cfg.shift); setV("cth-text", cfg.text);
  };
  window.previewCustomTheme = function() {
    const cfg = {
      bg: document.getElementById("cth-bg").value,
      card: document.getElementById("cth-card").value,
      input: document.getElementById("cth-input").value,
      btn: document.getElementById("cth-btn").value,
      shift: document.getElementById("cth-shift").value,
      text: document.getElementById("cth-text").value
    };
    state.customTheme = cfg;
    document.documentElement.setAttribute("theme", "custom");
    _applyCustomCssVars(cfg);
  };
  window.saveAndApplyCustomTheme = function() {
    previewCustomTheme();
    state.theme = "custom";
    saveState();
    renderThemeGallery();
    showToast("Своя тема сохранена и применена");
  };
  window.applyCustomThemePreset = function(key) {
    const p = CUSTOM_THEME_PRESETS[key];
    if (!p) return;
    state.customTheme = { ...p };
    syncCustomThemeInputs();
    saveAndApplyCustomTheme();
  };
  window.resetCustomThemeDefaults = function() {
    applyCustomThemePreset("sand");
  };

  // ---------- 3. CALORIES MODULE TOGGLE + MALE PARTNER CYCLE VISIBILITY ----------
  window.applyCalorieVisibility = function() {
    if (!state.sectionConfig) state.sectionConfig = {};
    const showCal = state.sectionConfig.calories !== false;
    const w = document.getElementById("today-calorie-widget");
    if (w) w.style.display = showCal ? "block" : "none";
    const chk = document.getElementById("chk-show-calories");
    if (chk) chk.checked = showCal;
  };
  window.toggleCaloriesModule = function(on) {
    if (!state.sectionConfig) state.sectionConfig = {};
    state.sectionConfig.calories = !!on;
    saveState();
    applyCalorieVisibility();
  };

  window.syncMaleCycleVisibility = function() {
    const g = state.profile && state.profile.gender;
    const partnerOn = !!(state.profile && state.profile.partnerCycle && state.profile.partnerCycle.enabled);
    const cycCard = document.getElementById("body-mod-cycle");
    const calLayerCyc = document.getElementById("cal-layer-cycle");
    if (g === "male" && !partnerOn) {
      if (cycCard) cycCard.style.display = "none";
      if (calLayerCyc) calLayerCyc.style.display = "none";
    } else if (state.sectionConfig && state.sectionConfig.body && state.sectionConfig.body.cycle !== false) {
      if (cycCard) cycCard.style.display = "block";
      if (calLayerCyc) calLayerCyc.style.display = "inline-flex";
    }
  };

  const _origSaveSettingsV7 = window.saveSettings;
  window.saveSettings = function() {
    state.onboardingCompleted = true;
    _origSaveSettingsV7();
    const g = state.profile && state.profile.gender;
    const partnerOn = !!(state.profile && state.profile.partnerCycle && state.profile.partnerCycle.enabled);
    if (state.sectionConfig && state.sectionConfig.body) {
      if (g === "male") state.sectionConfig.body.cycle = partnerOn;
    }
    saveState();
    applyCalorieVisibility();
    syncMaleCycleVisibility();
  };

  // ---------- 4. STARTUP ONBOARDING (JSON OR SCRATCH) ----------
  const _origOpenOb = window.openOnboardingWizard;
  window.openOnboardingWizard = function(isReopen = false) {
    if (_origOpenOb) _origOpenOb(isReopen);
    const addrInp = document.getElementById("ob-addr");
    if (addrInp) addrInp.value = (state.profile && state.profile.addressForm) || "";
    const calChk = document.getElementById("ob-mod-calories");
    if (calChk) calChk.checked = !(state.sectionConfig && state.sectionConfig.calories === false);
    goObStep(isReopen ? 1 : 0);
  };
  const _origGoObStep = window.goObStep;
  window.goObStep = function(step) {
    const p0 = document.getElementById("ob-pane-0");
    if (step === 0) {
      if (p0) p0.style.display = "block";
      [1, 2, 3].forEach(n => { const el = document.getElementById("ob-pane-" + n); if (el) el.style.display = "none"; });
      const titleEl = document.getElementById("ob-step-title");
      if (titleEl) titleEl.textContent = "Добро пожаловать";
      return;
    }
    if (p0) p0.style.display = "none";
    if (_origGoObStep) _origGoObStep(step);
  };
  const _origFinishOb = window.finishOnboarding;
  window.finishOnboarding = function() {
    const addr = (document.getElementById("ob-addr")?.value || "").trim();
    if (addr) state.profile.addressForm = addr;
    const calOn = document.getElementById("ob-mod-calories") ? document.getElementById("ob-mod-calories").checked : true;
    if (!state.sectionConfig) state.sectionConfig = {};
    state.sectionConfig.calories = calOn;
    if (_origFinishOb) _origFinishOb();
    applyCalorieVisibility();
    syncMaleCycleVisibility();
  };

  // ---------- 5. "ОДНО ДЕЛО" (RANDOM NON-MED TASK + DYNAMIC LABEL) ----------
  let currentRandomFocusTaskId = null;
  function pickRandomNonMedTask(todayTasks) {
    const pool = todayTasks.filter(t => !t.done && !t.medKey);
    if (!pool.length) return null;
    if (pool.length === 1) return pool[0];
    const filtered = pool.filter(t => t.id !== currentRandomFocusTaskId);
    const pickFrom = filtered.length ? filtered : pool;
    const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)];
    currentRandomFocusTaskId = chosen.id;
    return chosen;
  }

  window.toggleSingleFocusMode = function() {
    singleFocusMode = !singleFocusMode;
    if (singleFocusMode) {
      const td = todayStr();
      const todayTasks = state.tasks.filter(t => t.date === td);
      pickRandomNonMedTask(todayTasks);
    }
    renderToday();
  };
  window.rerollSingleFocusTask = function() {
    const td = todayStr();
    const todayTasks = state.tasks.filter(t => t.date === td);
    pickRandomNonMedTask(todayTasks);
    renderToday();
  };

  TodayScreen.after(function () {
    applyCalorieVisibility();
    syncMaleCycleVisibility();

    const btn = document.getElementById("btn-adhd-focus");
    if (btn) btn.textContent = singleFocusMode ? "Дела на сегодня" : "Одно дело";

    if (singleFocusMode) {
      const td = todayStr();
      const todayTasks = state.tasks.filter(t => t.date === td);
      const nonMedPending = todayTasks.filter(t => !t.done && !t.medKey);
      const focusPane = document.getElementById("single-focus-pane");
      if (!focusPane) return;

      let chosen = nonMedPending.find(t => t.id === currentRandomFocusTaskId);
      if (!chosen && nonMedPending.length) chosen = pickRandomNonMedTask(todayTasks);
      if (!chosen) {
        focusPane.innerHTML = `
          <div class="sub-card" style="text-align:center; padding:18px;">
            <div style="font-size:15px; font-weight:800; margin-bottom:4px;">Свободных дел на сегодня нет</div>
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Все обычные задачи закрыты (лекарства отображаются в общем списке по времени).</div>
            <button class="btn btn-ghost btn-sm" onclick="toggleSingleFocusMode()">Открыть дела на сегодня</button>
          </div>`;
      } else {
        focusPane.innerHTML = `
          <div class="sub-card" style="padding:16px; border-color:var(--accent-soft);">
            <div style="font-size:10.5px; color:var(--accent-soft); font-weight:700; text-transform:uppercase; margin-bottom:6px;">Случайное дело из списка (осталось ${nonMedPending.length})</div>
            <div style="font-size:16px; font-weight:800; margin-bottom:6px;">${escapeHtml(chosen.name)}</div>
            <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:12px;">${chosen.time ? "Ко времени: " + chosen.time + " · " : ""}${chosen.pts ? "+" + formatPts(chosen.pts) + " б." : "Без баллов"}</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <button class="btn" onclick="toggleTask(${chosen.id}); rerollSingleFocusTask();">Выполнить</button>
              <button class="btn btn-ghost" onclick="rerollSingleFocusTask()">Другое дело</button>
            </div>
          </div>`;
      }
    }
  });

  // ---------- 6. MEDICATIONS: MONTHLY DATE CALENDAR + OPTIONAL POINTS (DEFAULT 0) ----------
  let medCalYear = new Date().getFullYear();
  let medCalMonth = new Date().getMonth();
  let medPickedDates = new Set();

  window.renderMedCalendarPicker = function() {
    const lbl = document.getElementById("med-cal-month-lbl");
    const grid = document.getElementById("med-cal-grid");
    const cnt = document.getElementById("med-cal-picked-cnt");
    if (!lbl || !grid) return;
    const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
    lbl.textContent = `${months[medCalMonth]} ${medCalYear}`;
    const firstDow = (new Date(medCalYear, medCalMonth, 1).getDay() + 6) % 7;
    const daysInM = new Date(medCalYear, medCalMonth + 1, 0).getDate();
    let htmlStr = "";
    for (let i = 0; i < firstDow; i++) htmlStr += `<div></div>`;
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${medCalYear}-${String(medCalMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const picked = medPickedDates.has(ds);
      htmlStr += `<div class="med-cal-day ${picked ? "picked" : ""}" onclick="toggleMedCalDate('${ds}')">${d}</div>`;
    }
    grid.innerHTML = htmlStr;
    if (cnt) cnt.textContent = `Выбрано дат: ${medPickedDates.size}`;
  };
  window.shiftMedCalMonth = function(delta) {
    medCalMonth += delta;
    if (medCalMonth < 0) { medCalMonth = 11; medCalYear--; }
    if (medCalMonth > 11) { medCalMonth = 0; medCalYear++; }
    renderMedCalendarPicker();
  };
  window.toggleMedCalDate = function(ds) {
    if (medPickedDates.has(ds)) medPickedDates.delete(ds);
    else medPickedDates.add(ds);
    renderMedCalendarPicker();
  };
  window.clearMedCalDates = function() {
    medPickedDates.clear();
    renderMedCalendarPicker();
  };

  window.onMedSchemeChange = function() {
    const sc = document.getElementById("med-scheme").value;
    const mCal = document.getElementById("med-monthly-cal-wrap");
    const rWrap = document.getElementById("med-range-wrap");
    const altWrap = document.getElementById("med-alt-dose-wrap");
    const wdWrap = document.getElementById("med-weekdays-wrap");
    if (mCal) mCal.style.display = sc === "monthly_dates" ? "block" : "none";
    if (rWrap) rWrap.style.display = sc === "monthly_dates" ? "none" : "grid";
    if (altWrap) altWrap.style.display = sc === "alt_dose" ? "grid" : "none";
    if (wdWrap) wdWrap.style.display = sc === "weekdays" ? "block" : "none";
    if (sc === "monthly_dates") renderMedCalendarPicker();
  };

  window.openMedModal = function() {
    document.getElementById("med-name").value = "";
    document.getElementById("med-start").value = todayStr();
    document.getElementById("med-days").value = 30;
    document.getElementById("med-scheme").value = "monthly_dates";
    document.getElementById("med-dose-a").value = "";
    document.getElementById("med-dose-b").value = "";
    const ptsChk = document.getElementById("med-pts-enabled");
    const ptsWrap = document.getElementById("med-pts-val-wrap");
    if (ptsChk) ptsChk.checked = false;
    if (ptsWrap) ptsWrap.style.display = "none";
    medCalYear = new Date().getFullYear();
    medCalMonth = new Date().getMonth();
    medPickedDates = new Set([todayStr()]);
    onMedSchemeChange();
    openModal("modal-med");
  };

  window.isMedicationActiveOnDate = function(m, ds) {
    const scheme = m.scheme || "daily";
    if (scheme === "monthly_dates") {
      const dates = Array.isArray(m.customDates) ? m.customDates : [];
      const idx = dates.indexOf(ds);
      if (idx === -1) return { active: false };
      return { active: true, dayNum: idx + 1, durDays: dates.length, doseLabel: "" };
    }
    const startD = m.startDate || ds;
    const durDays = Math.max(1, parseInt(m.durationDays, 10) || 30);
    const endD = addDaysToStr(startD, durDays - 1);
    if (ds < startD || ds > endD) return { active: false };
    const dayOffset = diffDaysStr(startD, ds);
    const dayNum = dayOffset + 1;
    if (scheme === "eod" && (dayOffset % 2 !== 0)) return { active: false };
    if (scheme === "weekdays") {
      const [yy, mm, dd] = ds.split("-").map(Number);
      const dw = new Date(yy, mm - 1, dd).getDay();
      const allowed = Array.isArray(m.weekdays) ? m.weekdays : [1, 3, 5];
      if (!allowed.includes(dw)) return { active: false };
    }
    let doseLabel = "";
    if (scheme === "alt_dose") {
      doseLabel = (dayOffset % 2 === 0) ? (m.doseA || "День 1") : (m.doseB || "День 2");
    }
    return { active: true, dayNum, durDays, doseLabel };
  };

  window.saveMedication = function() {
    const name = document.getElementById("med-name").value.trim();
    if (!name) return uiAlert("Введи название препарата.");
    const meal = document.getElementById("med-meal").value;
    const scheme = document.getElementById("med-scheme").value || "monthly_dates";
    const startDate = document.getElementById("med-start").value || todayStr();
    const durationDays = Math.max(1, parseInt(document.getElementById("med-days").value, 10) || 30);
    const doseA = document.getElementById("med-dose-a").value.trim();
    const doseB = document.getElementById("med-dose-b").value.trim();
    const weekdays = [...document.querySelectorAll(".med-wd:checked")].map(el => parseInt(el.value, 10));
    const customDates = [...medPickedDates].sort();
    if (scheme === "monthly_dates" && !customDates.length) {
      return uiAlert("Отметь хотя бы одну дату приёма на календаре.");
    }

    const slots = [];
    if (document.getElementById("med-t-morn").checked) slots.push({ label: "Утро", time: document.getElementById("med-time-morn").value || "09:00" });
    if (document.getElementById("med-t-day").checked) slots.push({ label: "День", time: document.getElementById("med-time-day").value || "14:00" });
    if (document.getElementById("med-t-eve").checked) slots.push({ label: "Вечер", time: document.getElementById("med-time-eve").value || "21:00" });
    if (!slots.length) return uiAlert("Выбери хотя бы одно время приёма.");

    const awardPts = !!document.getElementById("med-pts-enabled")?.checked;
    const ptsPerDose = awardPts ? Math.max(0, parseFloat(document.getElementById("med-pts-val")?.value) || 1) : 0;

    state.medications.push({
      id: Date.now(), name, meal, startDate, durationDays: scheme === "monthly_dates" ? customDates.length : durationDays,
      scheme, doseA, doseB, weekdays, customDates, slots, pts: ptsPerDose
    });
    checkNewDayRollover();
    saveState(); closeModal("modal-med"); renderDoctorsAndMeds(); renderToday();
    showToast(`График «${name}» добавлен`);
  };

  const _origRollover = window.checkNewDayRollover;
  window.checkNewDayRollover = function() {
    _origRollover();
    const medById = {};
    (state.medications || []).forEach(m => { medById[String(m.id)] = m; });
    (state.tasks || []).forEach(t => {
      if (t.medKey) {
        const mid = String(t.medKey).split("_")[0];
        const m = medById[mid];
        t.pts = (m && typeof m.pts === "number") ? m.pts : 0;
      }
    });
  };

  const _origToggleTask = window.toggleTask;
  window.toggleTask = function(id) {
    const t = state.tasks.find(x => x.id === id);
    if (!t) return;
    if (!t.done && (!t.pts || t.pts <= 0)) {
      t.done = true;
      recordHistoryDay(0, 1);
      saveState(); renderAll();
      const td = todayStr();
      const left = state.tasks.filter(x => x.date === td && !x.done).length;
      if (left === 0) triggerButlerEvent("day_complete");
      else showToast(`Выполнено: ${t.name}`);
      return;
    }
    const wasDone = t.done;
    _origToggleTask(id);
    if (!wasDone) {
      const td = todayStr();
      const left = state.tasks.filter(x => x.date === td && !x.done).length;
      if (left === 0) triggerButlerEvent("day_complete");
    }
  };

  // ---------- 7. MANUAL OVULATION MARKING + PARTNER PHASE TRANSITION NOTIFICATIONS ----------
  window.toggleOvulationDay = function(ds) {
    if (!Array.isArray(state.cycle.ovulationDays)) state.cycle.ovulationDays = [];
    const idx = state.cycle.ovulationDays.indexOf(ds);
    if (idx !== -1) state.cycle.ovulationDays.splice(idx, 1);
    else state.cycle.ovulationDays.push(ds);
    state.cycle.ovulationDays.sort();
    saveState();
    renderCycleCalendar();
    renderCycleDayBar();
    renderProgressCalendar();
    showToast(idx !== -1 ? "Отметка овуляции убрана" : `Овуляция отмечена на ${ds} — прогноз сдвинут`);
  };

  const _origGetCycleV7 = window.getCycleDayAndPhase;
  window.getCycleDayAndPhase = function(dateStr) {
    const ovulDays = Array.isArray(state.cycle && state.cycle.ovulationDays) ? state.cycle.ovulationDays : [];
    const base = _origGetCycleV7(dateStr);
    if (!ovulDays.length) return base;

    let matchedOvul = null;
    for (let i = ovulDays.length - 1; i >= 0; i--) {
      const diff = diffDaysStr(ovulDays[i], dateStr);
      if (diff >= -2 && diff <= 20) { matchedOvul = { ds: ovulDays[i], diff }; break; }
    }
    if (!matchedOvul) return base;
    if (base.isPeriod && (state.cycle.periodDays || []).includes(dateStr)) return base;

    const dur = state.cycle.duration || 4;
    if (matchedOvul.diff === 0) return { ...base, phase: "Овуляция (подтверждена)", cls: "ovul", isPeriod: false, isPms: false, hint: "Отмеченный день овуляции. Следующие месячные ожидаются через ~14 дней." };
    if (matchedOvul.diff >= -2 && matchedOvul.diff <= 1) return { ...base, phase: "Фертильное окно (по отметке)", cls: "ovul", isPeriod: false, isPms: false, hint: "Дни вокруг отмеченной овуляции." };
    if (matchedOvul.diff >= 2 && matchedOvul.diff <= 11) return { ...base, phase: "Лютеиновая фаза", cls: "luteal", isPeriod: false, isPms: false, hint: `После овуляции (${matchedOvul.diff}-й дпо).` };
    if (matchedOvul.diff >= 12 && matchedOvul.diff <= 14) return { ...base, phase: "ПМС (по овуляции)", cls: "luteal", isPeriod: false, isPms: true, hint: "Ожидаются месячные через пару дней после овуляции." };
    if (matchedOvul.diff >= 15 && matchedOvul.diff < 15 + dur) return { ...base, phase: "Прогноз месячных (по овуляции)", cls: "period-pred", isPeriod: true, isPms: false, hint: "Сдвинутый прогноз менструации от даты подтверждённой овуляции." };
    return base;
  };

  const _origRenderCycleDayBarV7 = window.renderCycleDayBar;
  window.renderCycleDayBar = function() {
    _origRenderCycleDayBarV7();
    const bar = document.getElementById("cycle-selected-day-bar");
    if (!bar) return;
    const ds = selectedCycleDayStr;
    const isOvul = (state.cycle.ovulationDays || []).includes(ds);
    const headerRow = bar.querySelector("div");
    if (headerRow && !document.getElementById("btn-toggle-ovul")) {
      const btn = document.createElement("button");
      btn.id = "btn-toggle-ovul";
      btn.className = `btn ${isOvul ? "ovul-badge" : "btn-ghost"} btn-pill`;
      btn.style.cssText = "padding:4px 10px; font-size:11px;";
      btn.textContent = isOvul ? "✕ Убрать овуляцию" : "Отметить овуляцию";
      btn.onclick = () => toggleOvulationDay(ds);
      headerRow.appendChild(btn);
    }
  };

  window.checkPartnerPhaseTransition = function() {
    if (!isPartnerCycleMode() || !(state.cycle.periodDays && state.cycle.periodDays.length)) return false;
    const td = todayStr();
    const yest = addDaysToStr(td, -1);
    const cur = getCycleDayAndPhase(td);
    const prev = getCycleDayAndPhase(yest);
    const pc = state.profile.partnerCycle;
    const pName = pc.partnerName || "партнёрши";
    if (cur.phase !== prev.phase || cur.isPms) {
      const tip = cur.isPms ? (pc.pmsHint ? ` Подсказка: ${pc.pmsHint}.` : " Пора проявить особую заботу.") : ` ${cur.hint || ""}`;
      summonButler(`Цикл ${pName}: переход в фазу «${cur.phase}» (${cur.day}-й день).${tip}`);
      return true;
    }
    return false;
  };

  // ---------- 8. UNIVERSAL SALARY & BONUS RULES (WEEKLY CROSS-MONTH) ----------
  function ensureSalaryRules() {
    if (Array.isArray(state.salaryRules) && state.salaryRules.length) return state.salaryRules;
    const sc = state.salaryConfig || {};
    const rules = [];
    if (sc.mode === "fixed") {
      if (sc.advanceAmt > 0) rules.push({ id: 1, name: "Аванс", period: "half_1", calc: "fixed", amount: sc.advanceAmt, payDom: sc.advanceDay || 20, payDow: 5 });
      if (sc.salaryAmt > 0) rules.push({ id: 2, name: "Основная зарплата", period: "monthly_prev", calc: "fixed", amount: sc.salaryAmt, payDom: sc.salaryDay || 5, payDow: 5 });
    } else if (sc.mode !== "free") {
      const baseRate = parseFloat(sc.shiftBaseRate);
      const bonusRate = parseFloat(sc.dayRate);
      if (baseRate > 0) rules.push({ id: 1, name: "Зарплата за неделю", period: "weekly", calc: "per_shift", amount: baseRate, payDow: sc.weekPayDow !== undefined ? parseInt(sc.weekPayDow, 10) : 5, payDom: 1 });
      if (bonusRate > 0) rules.push({ id: 2, name: "Премия за месяц", period: "monthly_prev", calc: "per_shift", amount: bonusRate, payDow: 5, payDom: sc.bonusPayDay || 5 });
    }
    state.salaryRules = rules;
    return state.salaryRules;
  }

  window.onSalRulePeriodChange = function() {
    const p = document.getElementById("sr-period").value;
    document.getElementById("sr-paydow-wrap").style.display = p === "weekly" ? "block" : "none";
    document.getElementById("sr-paydom-wrap").style.display = p === "weekly" ? "none" : "block";
  };

  window.renderSalaryRulesList = function() {
    const rules = ensureSalaryRules();
    const box = document.getElementById("sal-rules-list");
    if (!box) return;
    if (!rules.length) {
      box.innerHTML = `<div class="sub-card" style="font-size:12px; color:var(--text-muted); text-align:center;">Правил авторасчёта нет (свободный учёт). Добавь правило ниже.</div>`;
      return;
    }
    const dowNames = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
    const pLabels = { weekly: "Неделя (Пн–Вс)", monthly_prev: "Прошлый месяц", half_1: "1–15 числа", half_2_prev: "16–конец прошл. мес." };
    box.innerHTML = rules.map(r => `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <div style="min-width:0;">
          <div style="font-weight:700; font-size:13px;">${escapeHtml(r.name)}</div>
          <div style="font-size:11px; color:var(--text-muted);">
            ${pLabels[r.period] || r.period} · ${r.calc === "fixed" ? (r.amount + " " + curSym() + " фикс.") : (r.amount + " " + curSym() + " / смена")} · Выплата: ${r.period === "weekly" ? dowNames[r.payDow] : (r.payDom + "-го числа")}
          </div>
        </div>
        <button class="mini-icon" onclick="deleteSalaryRule(${r.id})" title="Удалить">✕</button>
      </div>
    `).join("");
  };

  window.addSalaryRuleFromForm = function() {
    const name = (document.getElementById("sr-name").value || "").trim() || "Выплата";
    const period = document.getElementById("sr-period").value;
    const calc = document.getElementById("sr-calc").value;
    const amount = parseFloat(document.getElementById("sr-amount").value) || 0;
    const payDow = parseInt(document.getElementById("sr-paydow").value, 10);
    const payDom = Math.min(28, Math.max(1, parseInt(document.getElementById("sr-paydom").value, 10) || 10));
    if (amount <= 0) return uiAlert("Укажи сумму или ставку больше нуля.");
    ensureSalaryRules().push({ id: Date.now(), name, period, calc, amount, payDow, payDom });
    document.getElementById("sr-name").value = "";
    document.getElementById("sr-amount").value = "";
    saveState();
    renderSalaryRulesList();
    renderFinance();
  };

  window.deleteSalaryRule = function(id) {
    state.salaryRules = ensureSalaryRules().filter(r => r.id !== id);
    saveState();
    renderSalaryRulesList();
    renderFinance();
  };

  window.openSalaryConfigModal = function() {
    ensureSalaryRules();
    onSalRulePeriodChange();
    renderSalaryRulesList();
    openModal("modal-salary-config");
  };
  window.buildMonthForecastTimelineSingle = function(year, monthIdx, startBal) {
    const rules = ensureSalaryRules();
    const shifts = Array.isArray(state.workShifts) ? state.workShifts : [];
    const shiftSet = new Set(shifts);
    const prefix = `${year}-${String(monthIdx + 1).padStart(2, "0")}-`;
    const daysInM = new Date(year, monthIdx + 1, 0).getDate();

    const prevM = monthIdx === 0 ? 11 : monthIdx - 1;
    const prevY = monthIdx === 0 ? year - 1 : year;
    const prevDaysInM = new Date(prevY, prevM + 1, 0).getDate();
    const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, "0")}-`;
    const prevMonthShifts = shifts.filter(ds => ds.startsWith(prevPrefix));
    const curMonthShifts = shifts.filter(ds => ds.startsWith(prefix));

    const dayEvents = {};
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      dayEvents[ds] = { isShift: shiftSet.has(ds), autoItems: [], manualItems: [], inc: 0, exp: 0, endBal: 0 };
      const dtObj = new Date(year, monthIdx, d);
      const dow = dtObj.getDay();

      rules.forEach(rule => {
        if (rule.period === "weekly" && dow === rule.payDow) {
          const isoDow = dow === 0 ? 7 : dow;
          const mondayOffset = (dow >= 1 && dow <= 4) ? -(isoDow - 1 + 7) : -(isoDow - 1);
          const monDs = addDaysToStr(ds, mondayOffset);
          let wShifts = 0;
          for (let k = 0; k < 7; k++) {
            const chk = addDaysToStr(monDs, k);
            if (shiftSet.has(chk)) wShifts++;
          }
          const amt = rule.calc === "fixed" ? rule.amount : (wShifts * rule.amount);
          if (amt > 0) {
            const sunDs = addDaysToStr(monDs, 6);
            dayEvents[ds].autoItems.push({
              kind: "week_pay",
              title: `${rule.name} (${monDs.slice(5)}–${sunDs.slice(5)}: ${wShifts} см.)`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        } else if (rule.period === "monthly_prev" && d === Math.min(daysInM, rule.payDom || 5)) {
          const cnt = prevMonthShifts.length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            dayEvents[ds].autoItems.push({
              kind: "prev_bonus",
              title: `${rule.name} (прошл. мес.: ${cnt} см.)`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        } else if (rule.period === "half_1" && d === Math.min(daysInM, rule.payDom || 20)) {
          const cnt = curMonthShifts.filter(s => parseInt(s.slice(8), 10) <= 15).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            dayEvents[ds].autoItems.push({
              kind: "half_1",
              title: `${rule.name} (1–15 числа${rule.calc === "per_shift" ? ": " + cnt + " см." : ""})`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        } else if (rule.period === "half_2_prev" && d === Math.min(daysInM, rule.payDom || 5)) {
          const cnt = prevMonthShifts.filter(s => parseInt(s.slice(8), 10) >= 16).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            dayEvents[ds].autoItems.push({
              kind: "half_2",
              title: `${rule.name} (16–${prevDaysInM} прошл. мес.${rule.calc === "per_shift" ? ": " + cnt + " см." : ""})`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        }
      });
    }

    (state.finForecast || []).forEach(item => {
      if (item.committed) return;
      const ds = item.date || todayStr();
      if (!dayEvents[ds]) return;
      dayEvents[ds].manualItems.push(item);
      if (item.type === "income") dayEvents[ds].inc += (parseFloat(item.amount) || 0);
      else dayEvents[ds].exp += (parseFloat(item.amount) || 0);
    });

    let running = startBal;
    let totalPlannedInc = 0, totalPlannedExp = 0;
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      running += dayEvents[ds].inc - dayEvents[ds].exp;
      dayEvents[ds].endBal = running;
      totalPlannedInc += dayEvents[ds].inc;
      totalPlannedExp += dayEvents[ds].exp;
    }

    const monthlyBonusRule = rules.find(r => r.period === "monthly_prev");
    const nextMonthBonus = monthlyBonusRule ? (monthlyBonusRule.calc === "fixed" ? monthlyBonusRule.amount : curMonthShifts.length * monthlyBonusRule.amount) : 0;
    const nextM = monthIdx === 11 ? 0 : monthIdx + 1;
    const nextY = monthIdx === 11 ? year + 1 : year;
    const nextBonusDate = `${nextY}-${String(nextM + 1).padStart(2, "0")}-${String((monthlyBonusRule && monthlyBonusRule.payDom) || 5).padStart(2, "0")}`;

    return {
      dayEvents, startBal, endMonthBal: running, totalPlannedInc, totalPlannedExp,
      curShiftCount: curMonthShifts.length, nextMonthBonus, nextBonusDate
    };
  };

  // ---------- 9. EVENT-DRIVEN BUTLER REPLIES (RETURNS STRING CLEANLY!) ----------
  function getUserAddr() {
    const a = (state.profile && state.profile.addressForm || "").trim();
    if (a) return a;
    const n = (state.profile && state.profile.name || "").trim();
    return n || "друг";
  }

  const _origOpenHelperEditor = window.openHelperEditor;
  window.openHelperEditor = function(isNew = false) {
    if (_origOpenHelperEditor) _origOpenHelperEditor(isNew);
    const addrInp = document.getElementById("bt-user-addr");
    if (addrInp) addrInp.value = (state.profile && state.profile.addressForm) || "";
  };
  const _origSaveButlerSettings = window.saveButlerSettings;
  window.saveButlerSettings = function() {
    const addrInp = document.getElementById("bt-user-addr");
    if (addrInp && addrInp.value.trim()) {
      state.profile.addressForm = addrInp.value.trim();
      const profAddr = document.getElementById("prof-addr");
      if (profAddr) profAddr.value = state.profile.addressForm;
    }
    if (_origSaveButlerSettings) _origSaveButlerSettings();
  };

  function composeButlerPhrase(eventType, payload = {}) {
    const h = getActiveHelper();
    if (!h) return "";
    const addr = getUserAddr();
    const p = h.persona || "alfred";
    const td = todayStr();
    const todayTasks = state.tasks.filter(t => t.date === td);
    const pending = todayTasks.filter(t => !t.done);

    if (eventType === "hourly_reminder") {
      const nm = payload.name || "задача";
      const tm = payload.time || "";
      if (p === "alfred") return `${addr}, пробило ${tm}. По расписанию сейчас: «${nm}».`;
      if (p === "jarvis") return `${addr}, напоминание на ${tm}: ${nm}.`;
      if (p === "akakiy") return `${addr}, уже ${tm}, не пропустите: «${nm}», я следил за часами.`;
      return `${tm} — пора заняться: «${nm}», ${addr}.`;
    }
    if (eventType === "med_reminder") {
      const nm = payload.name || "препарат";
      const tm = payload.time || "";
      if (p === "alfred") return `${addr}, ровно ${tm}. Пора принять: ${nm}.`;
      if (p === "jarvis") return `${addr}, время приёма (${tm}): ${nm}.`;
      if (p === "akakiy") return `${addr}, ${tm} на часах! Не забудьте принять: ${nm}.`;
      return `Напоминание на ${tm}: ${nm}.`;
    }
    if (eventType === "task_postponed") {
      const target = payload.targetDate || "завтра";
      const cnt = state.tasks.filter(t => t.date === target && !t.done).length;
      if (p === "alfred") return `Перенёс «${payload.name}» на ${target}, ${addr}. Там уже скопилось дел: ${cnt}.`;
      if (p === "jarvis") return `Задача «${payload.name}» смещена на ${target}. Нагрузка на ту дату: ${cnt}.`;
      if (p === "akakiy") return `Ох, ${addr}, переложили «${payload.name}» на ${target}... Там уже ${cnt} дел лежит.`;
      return `Дело перенесено на ${target} (там уже ${cnt}).`;
    }
    if (eventType === "budget_over") {
      const over = Math.round(payload.over || 0);
      const sym = curSym();
      if (p === "alfred") return `${addr}, мы вышли за дневной бюджет на ${over} ${sym}. Предлагаю придержать траты до завтра.`;
      if (p === "jarvis") return `Внимание, ${addr}: превышение дневного лимита на ${over} ${sym}.`;
      if (p === "akakiy") return `${addr}! Вышли за бюджет на целых ${over} ${sym}, Акакий всё подсчитал!`;
      return `Бюджет дня превышен на ${over} ${sym}.`;
    }
    if (eventType === "day_complete") {
      if (p === "alfred") return `Безупречно, ${addr}. Все запланированные дела на сегодня закрыты.`;
      if (p === "jarvis") return `100% плана выполнено, ${addr}. Можно переходить в режим отдыха.`;
      if (p === "akakiy") return `Всё вычеркнуто до последней строчки, ${addr}! Можно спокойно выдохнуть.`;
      return `Все дела на сегодня выполнены, ${addr}.`;
    }
    if (eventType === "words_done") {
      if (p === "alfred") return `Отличная работа со словарём, ${addr}. Сегодняшняя пачка слов закреплена.`;
      if (p === "jarvis") return `Тренировка слов завершена, ${addr}. Все 4 этапа пройдены.`;
      if (p === "akakiy") return `Слова легли в память как родные, ${addr}.`;
      return `Пачка слов пройдена, ${addr}.`;
    }

    // Time-of-day contextual summary
    const hr = new Date().getHours();
    const focusQ = state.quests.find(q => q.focus) || state.quests[0];
    const activeBook = (state.reader && state.reader.books || []).find(b => !b.isRead && calcBookOverallPct(b) > 0);
    if (hr < 12) {
      const firstTask = pending.find(t => !t.medKey) || pending[0];
      const detail = firstTask ? `На сегодня в плане: «${firstTask.name}» (всего дел: ${pending.length}).` : (focusQ ? `Главный фокус: «${focusQ.title}».` : "План на день пока свободен.");
      return `Доброе утро, ${addr}. ${detail}`;
    }
    if (hr >= 20) {
      if (pending.length === 0) return `Добрый вечер, ${addr}. На сегодня невыполненных дел не осталось.`;
      const names = pending.slice(0, 3).map(t => `«${t.name}»`).join(", ");
      const tail = pending.length > 3 ? ` и ещё ${pending.length - 3}` : "";
      return `Добрый вечер, ${addr}. На сегодня ещё остались дела: ${names}${tail}.`;
    }
    const readTask = pending.find(t => /чит|книг/i.test(t.name));
    if (readTask && activeBook) {
      return `${addr}, на сегодня запланировано чтение — книга «${activeBook.title}» (${calcBookOverallPct(activeBook)}%) ждёт вас.`;
    }
    if (pending.length) {
      return `${addr}, осталось дел на сегодня: ${pending.length}. Ближайшее: «${pending[0].name}».`;
    }
    return `${addr}, на данный момент все дела на сегодня закрыты.`;
  }

  window.buildContextualHelperPhrase = function() {
    return composeButlerPhrase("manual_summary");
  };

  window.triggerButlerEvent = function(eventType, payload = {}) {
    if (!state.uiPrefs || !state.uiPrefs.showHelperFab) return;
    const text = composeButlerPhrase(eventType, payload);
    if (text) summonButler(text);
  };

  window.onCornerHelperTap = function() {
    haptic(15);
    triggerButlerEvent("manual_summary");
  };

  const _origPostpone = window.postponeTask;
  window.postponeTask = function(id) {
    const t = state.tasks.find(x => x.id === id);
    const name = t ? t.name : "";
    _origPostpone(id);
    if (t) triggerButlerEvent("task_postponed", { name, targetDate: t.date });
  };

  const _origSaveTx = window.saveTx;
  window.saveTx = function() {
    const td = todayStr();
    const budgetCats = new Set((state.finCategories.expense || []).filter(c => c.countsBudget !== false).map(c => c.name));
    const prevExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
    _origSaveTx();
    const newExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
    const lim = state.dailyBudget || 300;
    if (newExp > lim && newExp > prevExp) {
      triggerButlerEvent("budget_over", { over: newExp - lim });
    }
  };

  const firedRemindersToday = new Set();
  function checkScheduledButlerReminders() {
    if (!state || !state.tasks) return;
    const td = todayStr();
    const now = new Date();
    const curHM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const todayTasks = state.tasks.filter(t => t.date === td && !t.done && t.time);
    for (const t of todayTasks) {
      const key = `${td}_${t.id}_${t.time}`;
      if (t.time === curHM && !firedRemindersToday.has(key)) {
        firedRemindersToday.add(key);
        triggerButlerEvent(t.medKey ? "med_reminder" : "hourly_reminder", { name: t.name, time: t.time });
        break;
      }
    }
  }
  setInterval(checkScheduledButlerReminders, 30000);

  // ---------- 10. FINANCE CATEGORIES: COLOR PALETTE + OPTIONAL EMOJIS ----------
  const FIN_SWATCHES = [
    "#7d6750", "#8aaec4", "#6e98eb", "#5c8a72", "#9b6b7a", "#b57c5c",
    "#8e7bb0", "#5b7a8c", "#a38c5a", "#6d8c65", "#c4747e", "#788496"
  ];
  const COLOR_NAME_MAP = {
    blush: "#c4747e", sky: "#8aaec4", mint: "#5c8a72", lavender: "#8e7bb0", peach: "#b57c5c", sage: "#6d8c65"
  };
  function getCatHex(c) {
    if (c && c.hex) return c.hex;
    if (c && c.color && COLOR_NAME_MAP[c.color]) return COLOR_NAME_MAP[c.color];
    return "#8aaec4";
  }

  window.toggleFinCatEmojiMode = function(on) {
    state.finUseEmoji = !!on;
    saveState();
    const iconInp = document.getElementById("fcm-new-icon");
    if (iconInp) iconInp.style.display = on ? "block" : "none";
    renderFinCatsManager(fcmActiveType || "expense");
    renderTxCats();
  };

  window.renderTxCats = function() {
    const cats = state.finCategories[curTxType] || [];
    const useEmoji = !!state.finUseEmoji;
    document.getElementById("tx-cat-grid").innerHTML = cats.map(c => {
      const hex = getCatHex(c);
      return `
        <div class="cat-tile ${selectedTxCat === c.name ? "selected" : ""}" onclick="selectedTxCat='${escapeAttr(c.name)}'; renderTxCats();">
          ${useEmoji && c.icon ? `<div style="font-size:15px; line-height:1.1; margin-bottom:3px;">${escapeHtml(c.icon)}</div>` : `<div class="cat-dot" style="background:${hex};"></div>`}
          <div>${escapeHtml(c.name)}</div>
        </div>
      `;
    }).join("");
  };

  window.renderFinCatsManager = function(type) {
    fcmActiveType = type;
    ["expense", "income", "transfer"].forEach(k => {
      const el = document.getElementById("fcm-tab-" + k);
      if (el) el.classList.toggle("active", k === type);
    });
    const useEmoji = !!state.finUseEmoji;
    const chk = document.getElementById("fcm-use-emoji");
    if (chk) chk.checked = useEmoji;
    const iconInp = document.getElementById("fcm-new-icon");
    if (iconInp) iconInp.style.display = useEmoji ? "block" : "none";

    const swBox = document.getElementById("fcm-palette-swatches");
    const curNewHex = document.getElementById("fcm-new-color")?.value || "#8aaec4";
    if (swBox) {
      swBox.innerHTML = FIN_SWATCHES.map(hex => `
        <span class="swatch-dot ${curNewHex.toLowerCase() === hex.toLowerCase() ? "active" : ""}" style="background:${hex};" onclick="document.getElementById('fcm-new-color').value='${hex}'; renderFinCatsManager('${type}');"></span>
      `).join("");
    }

    if (!Array.isArray(state.finCategories[type])) state.finCategories[type] = [];
    const list = state.finCategories[type];
    document.getElementById("fcm-list").innerHTML = list.map((c, idx) => {
      const hex = getCatHex(c);
      return `
        <div class="task-row" style="padding:7px 2px; gap:6px;">
          <input type="color" value="${hex}" style="width:28px; height:28px; border:none; background:transparent; cursor:pointer; flex-shrink:0;" onchange="updateFinCatInline('${type}', ${idx}, 'hex', this.value)" title="Цвет категории">
          ${useEmoji ? `<input type="text" class="input" style="margin:0; width:40px; padding:4px; text-align:center; font-size:13px;" value="${escapeAttr(c.icon || "")}" onchange="updateFinCatInline('${type}', ${idx}, 'icon', this.value)" title="Эмодзи">` : ""}
          <input type="text" class="input" style="margin:0; flex:1; padding:5px 8px; font-size:12.5px;" value="${escapeAttr(c.name)}" onchange="updateFinCatInline('${type}', ${idx}, 'name', this.value)">
          ${type === "expense" ? `
            <label style="display:flex; align-items:center; gap:3px; font-size:10px; color:var(--text-muted); cursor:pointer; white-space:nowrap;">
              <input type="checkbox" ${c.countsBudget !== false ? "checked" : ""} onchange="toggleFinCatBudgetFlag(${idx}, this.checked)">
              <span>Лимит</span>
            </label>
          ` : ""}
          <button class="mini-icon" onclick="deleteFinCat('${type}', ${idx})" title="Удалить">✕</button>
        </div>
      `;
    }).join("");
  };

  window.addFinCatFromMgr = function() {
    const hex = document.getElementById("fcm-new-color")?.value || "#8aaec4";
    const icon = (document.getElementById("fcm-new-icon")?.value || "").trim();
    const name = (document.getElementById("fcm-new-name")?.value || "").trim();
    if (!name) return uiAlert("Введи название категории.");
    if (!Array.isArray(state.finCategories[fcmActiveType])) state.finCategories[fcmActiveType] = [];
    state.finCategories[fcmActiveType].push({ name, hex, color: "sky", icon, countsBudget: fcmActiveType === "expense" });
    document.getElementById("fcm-new-name").value = "";
    saveState();
    renderFinCatsManager(fcmActiveType);
    renderTxCats();
  };

  // ---------- 11. BOOK METADATA CLEANUP REGEX ----------
  window.cleanBookMetadata = function(rawText) {
    if (!rawText) return "";
    let s = String(rawText);
    s = s.replace(/<binary[\s\S]*?<\/binary>/gi, "");
    s = s.replace(/<(script|style|description|title-info|document-info|publish-info)[\s\S]*?<\/\1>/gi, "");
    s = s.replace(/<[^>]+>/g, " ");
    s = s.replace(/^\s*(Title|Author|Release Date|Language|Encoding|ISBN|ISSN|Translator|Publisher|Produced by|Project Gutenberg|EBook|Credits|Copyright|©|Все права защищены|Скачано с|Электронная библиотека).*$/gim, "");
    s = s.replace(/\r\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    return s;
  };

  const _origSplitPlain = window.splitPlainTextToChapters;
  window.splitPlainTextToChapters = function(text) {
    return _origSplitPlain(cleanBookMetadata(text));
  };
  const _origParseFb2 = window.parseFb2XmlToChapters;
  window.parseFb2XmlToChapters = function(xmlText, fallbackTitle) {
    const res = _origParseFb2(xmlText, fallbackTitle);
    if (res && Array.isArray(res.chapters)) {
      res.chapters = res.chapters.map(c => ({ ...c, text: cleanBookMetadata(c.text) })).filter(c => c.text.length > 10);
    }
    return res;
  };

  // ---------- 12. REWORD 4-STAGE WORD TRAINER (EXACT SCHEMA MATCH) ----------
  let rwSession = {
    langId: null,
    freeCram: false,
    stage: "screen",
    batchIds: [],
    quizQueue: [],
    matchRoundIdx: 0,
    matchState: null,
    typeQueue: [],
    typeErrors: 0,
    typeHintRevealed: 0
  };

  function _getEligibleNewWords(lang) {
    const activeSet = new Set(lang.activeTopics || []);
    return (lang.words || []).filter(w => {
      if (w.status && w.status !== "NEW") return false;
      if (rwSession.batchIds.includes(w.id)) return false;
      if (activeSet.size && w.cat && !activeSet.has(w.cat)) return false;
      return true;
    });
  }

  window.toggleRwFreeCram = function() {
    rwSession.freeCram = !rwSession.freeCram;
    renderWordsWorkspace();
  };

  window.resetRwSession = function(startStage = "screen") {
    rwSession.langId = activeLangId;
    rwSession.stage = startStage;
    rwSession.batchIds = [];
    rwSession.quizQueue = [];
    rwSession.matchRoundIdx = 0;
    rwSession.matchState = null;
    rwSession.typeQueue = [];
    rwSession.typeErrors = 0;
    rwSession.typeHintRevealed = 0;
    renderWordsWorkspace();
  };

  function _startRwQuizStage() {
    const lang = getCurLang();
    const words = rwSession.batchIds.map(id => lang.words.find(w => w.id === id)).filter(Boolean);
    if (!words.length) { rwSession.stage = "screen"; renderWordsWorkspace(); return; }
    const q1 = words.map(w => ({ id: w.id, dir: "f2b" })).sort(() => 0.5 - Math.random());
    const q2 = words.map(w => ({ id: w.id, dir: "b2f" })).sort(() => 0.5 - Math.random());
    rwSession.quizQueue = [...q1, ...q2];
    for (let i = 1; i < rwSession.quizQueue.length; i++) {
      if (rwSession.quizQueue[i].id === rwSession.quizQueue[i - 1].id && i + 1 < rwSession.quizQueue.length) {
        const tmp = rwSession.quizQueue[i];
        rwSession.quizQueue[i] = rwSession.quizQueue[i + 1];
        rwSession.quizQueue[i + 1] = tmp;
      }
    }
    rwSession.stage = "quiz";
    renderWordsWorkspace();
  }

  function _initRwMatchRound() {
    const lang = getCurLang();
    const words = rwSession.batchIds.map(id => lang.words.find(w => w.id === id)).filter(Boolean);
    const chunkSize = 6;
    const start = rwSession.matchRoundIdx * chunkSize;
    const slice = words.slice(start, start + chunkSize);
    if (!slice.length) { _startRwTypeStage(); return; }
    const left = slice.map(w => ({ id: w.id, text: (w.f || (w.f || w.front || "") || "") })).sort(() => 0.5 - Math.random());
    const right = slice.map(w => ({ id: w.id, text: (w.b || (w.b || w.back || "") || "") })).sort(() => 0.5 - Math.random());
    rwSession.matchState = { left, right, pickedLeft: null, solved: new Set(), totalRounds: Math.ceil(words.length / chunkSize) };
  }

  function _startRwMatchStage() {
    rwSession.stage = "match";
    rwSession.matchRoundIdx = 0;
    _initRwMatchRound();
    renderWordsWorkspace();
  }

  function _startRwTypeStage() {
    const lang = getCurLang();
    const words = rwSession.batchIds.map(id => lang.words.find(w => w.id === id)).filter(Boolean);
    rwSession.typeQueue = words.map(w => w.id).sort(() => 0.5 - Math.random());
    rwSession.typeErrors = 0;
    rwSession.typeHintRevealed = 0;
    rwSession.stage = "type";
    renderWordsWorkspace();
  }

  window.rwScreenKnow = function(wordId) {
    const lang = getCurLang();
    const w = lang.words.find(x => x.id === wordId);
    if (w) { w.status = "KNOWN"; w.intervalDays = 90; w.nextReviewAt = Date.now() + 90 * 86400000; }
    saveState();
    renderWordsWorkspace();
  };

  window.rwScreenTake = function(wordId) {
    const lang = getCurLang();
    const w = lang.words.find(x => x.id === wordId);
    if (w) { w.status = "LEARNING"; }
    if (!rwSession.batchIds.includes(wordId)) rwSession.batchIds.push(wordId);
    const goal = getEffectiveDailyWordGoal(lang);
    saveState();
    if (!rwSession.freeCram && rwSession.batchIds.length >= goal) _startRwQuizStage();
    else renderWordsWorkspace();
  };

  window.rwStartTrainNow = function() {
    if (!rwSession.batchIds.length) return uiAlert("Сначала отбери хотя бы одно слово для изучения.");
    _startRwQuizStage();
  };

  window.rwAnswerQuiz = function(el, isCorrect, wordId, dir) {
    if (el.dataset.locked) return;
    el.parentElement.querySelectorAll(".quiz-opt").forEach(b => b.dataset.locked = "1");
    el.classList.add(isCorrect ? "correct" : "wrong");
    const lang = getCurLang();
    const w = lang && lang.words.find(x => x.id === wordId);
    const cur = rwSession.quizQueue.shift();
    if (!isCorrect && cur) {
      if (w) w.mistakesCount = (w.mistakesCount || 0) + 1;
      const ins = Math.min(rwSession.quizQueue.length, 3);
      rwSession.quizQueue.splice(ins, 0, cur);
    }
    setTimeout(() => {
      if (rwSession.quizQueue.length === 0) _startRwMatchStage();
      else renderWordsWorkspace();
    }, isCorrect ? 360 : 820);
  };

  window.rwPickMatchLeft = function(id) {
    if (!rwSession.matchState || rwSession.matchState.solved.has(id)) return;
    rwSession.matchState.pickedLeft = id;
    renderWordsWorkspace();
  };

  window.rwPickMatchRight = function(id) {
    const ms = rwSession.matchState;
    if (!ms || ms.pickedLeft === null || ms.solved.has(id)) return;
    if (ms.pickedLeft === id) {
      ms.solved.add(id);
      ms.pickedLeft = null;
      if (ms.solved.size >= ms.left.length) {
        rwSession.matchRoundIdx++;
        const lang = getCurLang();
        const words = rwSession.batchIds.map(wid => lang.words.find(w => w.id === wid)).filter(Boolean);
        if (rwSession.matchRoundIdx * 6 >= words.length) { _startRwTypeStage(); return; }
        else _initRwMatchRound();
      }
      renderWordsWorkspace();
    } else {
      haptic(30);
      ms.pickedLeft = null;
      showToast("Неверная пара — попробуй ещё раз");
      renderWordsWorkspace();
    }
  };

  window.rwCheckTyping = function() {
    const lang = getCurLang();
    const wid = rwSession.typeQueue[0];
    const w = lang.words.find(x => x.id === wid);
    const inp = document.getElementById("rw-type-input");
    const fb = document.getElementById("rw-type-fb");
    const hintBtn = document.getElementById("rw-hint-btn");
    if (!w || !inp) return;

    const target = (w.f || (w.f || w.front || "") || "").trim();
    const typed = inp.value.trim();

    if (typed.toLowerCase() === target.toLowerCase()) {
      w.status = "REVIEW";
      w.intervalDays = Math.max(1, Math.round((w.intervalDays || 0) * 2) || 1);
      w.nextReviewAt = Date.now() + w.intervalDays * 86400000;
      if (!lang.learnedToday || lang.learnedToday.date !== todayStr()) lang.learnedToday = { date: todayStr(), count: 0 };
      lang.learnedToday.count++;
      rwSession.typeQueue.shift();
      rwSession.typeErrors = 0;
      rwSession.typeHintRevealed = 0;
      saveState();

      if (rwSession.typeQueue.length === 0) {
        rwSession.stage = "done";
        earnAction(5, `Слова (${lang.name}): пачка закреплена`);
        triggerButlerEvent("words_done");
      }
      renderWordsWorkspace();
      return;
    }

    let matchLen = 0;
    const minL = Math.min(typed.length, target.length);
    for (let i = 0; i < minL; i++) {
      if (typed[i].toLowerCase() === target[i].toLowerCase()) matchLen++;
      else break;
    }
    inp.value = target.slice(0, matchLen);
    rwSession.typeErrors++;
    w.mistakesCount = (w.mistakesCount || 0) + 1;
    rwSession.typeHintRevealed = Math.max(rwSession.typeHintRevealed, matchLen);
    if (fb) {
      fb.style.display = "block";
      fb.textContent = matchLen > 0
        ? `Ошибка после «${target.slice(0, matchLen)}» — хвост стёрт. Допиши слово или нажми «Подсказка».`
        : "Ошибка в начале слова — попробуй ещё раз или нажми «Подсказка».";
    }
    if (hintBtn) hintBtn.style.display = "inline-flex";
    inp.focus();
  };

  window.rwRevealNextLetter = function() {
    const lang = getCurLang();
    const wid = rwSession.typeQueue[0];
    const w = lang.words.find(x => x.id === wid);
    const inp = document.getElementById("rw-type-input");
    if (!w || !inp) return;
    const target = (w.f || (w.f || w.front || "") || "").trim();
    const cur = inp.value;
    let validLen = 0;
    for (let i = 0; i < Math.min(cur.length, target.length); i++) {
      if (cur[i].toLowerCase() === target[i].toLowerCase()) validLen++;
      else break;
    }
    const nextLen = Math.min(target.length, validLen + 1);
    inp.value = target.slice(0, nextLen);
    rwSession.typeHintRevealed = nextLen;
    inp.focus();
  };

  const _origSetWordSessionMode = window.setWordSessionMode;
  window.setWordSessionMode = function(mode) {
    wordSessionMode = mode;
    rwSession.batchIds = [];
    rwSession.stage = "screen";
    _origSetWordSessionMode(mode);
  };

  window.renderWordLearnStage = function(langArg, queuesArg) {
    const lang = langArg || getCurLang();
    const stageEl = document.getElementById("w-srs-stage");
    if (!lang || !stageEl) return;

    const shufBtn = document.getElementById("btn-w-shuffle");
    if (shufBtn) shufBtn.classList.toggle("active", !!lang.shuffle);

    if (rwSession.langId !== activeLangId) {
      rwSession.langId = activeLangId;
      rwSession.stage = "screen";
      rwSession.batchIds = [];
    }

    const q = queuesArg || getWordQueues(lang);
    if (wordSessionMode === "review" || wordSessionMode === "hard") {
      const list = wordSessionMode === "review" ? q.dueReview : q.hardPool;
      if (!list || !list.length) {
        stageEl.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; color:var(--text-muted);">Слов для повторения сейчас нет.</div>`;
        return;
      }
      if (!rwSession.batchIds.length || rwSession.stage === "screen") {
        rwSession.batchIds = list.slice(0, rwSession.freeCram ? 50 : 12).map(w => w.id);
        _startRwQuizStage();
        return;
      }
    }

    const stages = [
      { id: "screen", label: "1. Отсев" },
      { id: "quiz", label: "2. Тесты" },
      { id: "match", label: "3. Пары" },
      { id: "type", label: "4. Ввод" }
    ];
    const curOrder = stages.findIndex(s => s.id === rwSession.stage);
    const barHtml = `
      <div class="reword-stage-bar">
        ${stages.map((s, idx) => `<div class="reword-stage-step ${s.id === rwSession.stage ? "active" : (idx < curOrder || rwSession.stage === "done" ? "done" : "")}">${s.label}</div>`).join("")}
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px; font-size:11px;">
                <button type="button" class="seg-pill ${rwSession.freeCram ? "active" : ""}" style="font-size:11px; padding:4px 10px;" onclick="toggleRwFreeCram()">
          ${rwSession.freeCram ? "✓ Свободный прогон" : "Свободный прогон"}
        </button>
        ${rwSession.batchIds.length ? `<span class="tag-pill">В пачке: ${rwSession.batchIds.length}</span>` : ""}
      </div>
    `;

    if (rwSession.stage === "screen") {
      const pool = _getEligibleNewWords(lang);
      const goal = getEffectiveDailyWordGoal(lang);
      if (!pool.length) {
        stageEl.innerHTML = barHtml + `
          <div class="sub-card" style="text-align:center; padding:16px;">
            <div style="font-weight:700; margin-bottom:6px;">Новых слов в выбранных темах больше нет</div>
            ${rwSession.batchIds.length ? `<button class="btn" onclick="rwStartTrainNow()">Перейти к тренировке (${rwSession.batchIds.length} сл.)</button>` : `<button class="btn btn-ghost btn-sm" onclick="openBulkImportWords()">Импортировать свой список слов</button>`}
          </div>`;
        return;
      }
      const w = lang.shuffle ? pool[Math.floor(Math.random() * pool.length)] : pool[0];
      stageEl.innerHTML = barHtml + `
        <div class="flash-box ${getGenderClass((w.f || w.front || ""), activeLangId)}" onclick="speakText('${escapeAttr((w.f || w.front || ""))}', '${lang.code || "en-US"}')">
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">${escapeHtml(w.cat || "Свой список")} ${w.lvl ? "· " + w.lvl : ""}</div>
          <div class="flash-front">${escapeHtml((w.f || w.front || ""))}</div>
          <div class="flash-back">${escapeHtml((w.b || w.back || ""))}</div>
          ${w.img ? `<img class="word-card-img" src="${w.img}">` : ""}
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
          <button class="btn btn-ghost" onclick="rwScreenKnow(${w.id})">Уже знаю</button>
          <button class="btn" onclick="rwScreenTake(${w.id})">Не знаю — учить</button>
        </div>
        ${rwSession.batchIds.length ? `
          <button class="btn btn-ghost btn-sm" style="width:100%;" onclick="rwStartTrainNow()">Начать тренировку сейчас (${rwSession.batchIds.length}${rwSession.freeCram ? "" : " / " + goal} сл.)</button>
        ` : ""}
      `;
      return;
    }

    if (rwSession.stage === "quiz") {
      const item = rwSession.quizQueue[0];
      const w = item && lang.words.find(x => x.id === item.id);
      if (!w) { _startRwMatchStage(); return; }
      const isF2B = item.dir === "f2b";
      const promptTxt = isF2B ? (w.f || w.front || "") : (w.b || w.back || "");
      const correctTxt = isF2B ? (w.b || w.back || "") : (w.f || w.front || "");
      const batchOthers = rwSession.batchIds.map(id => lang.words.find(x => x.id === id)).filter(x => x && x.id !== w.id);
      const dictOthers = lang.words.filter(x => x.id !== w.id);
      const pool = (batchOthers.length >= 3 ? batchOthers : dictOthers).sort(() => 0.5 - Math.random()).slice(0, 3);
      const opts = [correctTxt, ...pool.map(x => isF2B ? (x.b || x.back || "") : (x.f || x.front || ""))].sort(() => 0.5 - Math.random());

      stageEl.innerHTML = barHtml + `
        <div class="flash-box ${isF2B ? getGenderClass((w.f || w.front || ""), activeLangId) : ""}" onclick="speakText('${escapeAttr((w.f || w.front || ""))}', '${lang.code || "en-US"}')">
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">${isF2B ? "Выбери перевод" : "Обратный перевод"} · Осталось шагов: ${rwSession.quizQueue.length}</div>
          <div class="flash-front">${escapeHtml(promptTxt)}</div>
        </div>
        <div>
          ${opts.map(o => `<div class="quiz-opt" onclick="rwAnswerQuiz(this, ${o === correctTxt}, ${w.id}, '${item.dir}')">${escapeHtml(o)}</div>`).join("")}
        </div>
      `;
      return;
    }

    if (rwSession.stage === "match") {
      const ms = rwSession.matchState;
      if (!ms) { _initRwMatchRound(); return; }
      stageEl.innerHTML = barHtml + `
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px; text-align:center;">
          Соедини сегодняшние слова с их переводами (раунд ${rwSession.matchRoundIdx + 1} из ${ms.totalRounds})
        </div>
        <div class="match-grid">
          <div style="display:flex; flex-direction:column; gap:7px;">
            ${ms.left.map(x => `<div class="match-tile ${ms.solved.has(x.id) ? "solved" : (ms.pickedLeft === x.id ? "picked" : "")}" onclick="rwPickMatchLeft(${x.id})">${escapeHtml(x.text)}</div>`).join("")}
          </div>
          <div style="display:flex; flex-direction:column; gap:7px;">
            ${ms.right.map(x => `<div class="match-tile ${ms.solved.has(x.id) ? "solved" : ""}" onclick="rwPickMatchRight(${x.id})">${escapeHtml(x.text)}</div>`).join("")}
          </div>
        </div>
      `;
      return;
    }

    if (rwSession.stage === "type") {
      const wid = rwSession.typeQueue[0];
      const w = lang.words.find(x => x.id === wid);
      if (!w) { rwSession.stage = "done"; renderWordsWorkspace(); return; }
      stageEl.innerHTML = barHtml + `
        <div class="flash-box">
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">Финальный этап: введи слово по памяти (осталось ${rwSession.typeQueue.length})</div>
          <div class="flash-front">${escapeHtml((w.b || w.back || ""))}</div>
        </div>
        <input type="text" id="rw-type-input" class="input" placeholder="Введи слово..." autocomplete="off" autocorrect="off" autocapitalize="off" onkeydown="if(event.key==='Enter'){event.preventDefault(); rwCheckTyping();}">
        <div id="rw-type-fb" style="display:none; font-size:11.5px; color:var(--danger); margin-bottom:8px;"></div>
        <div style="display:flex; gap:8px;">
          <button class="btn" style="flex:1;" onclick="rwCheckTyping()">Проверить</button>
          <button class="btn btn-ghost btn-sm" id="rw-hint-btn" style="display:${rwSession.typeErrors > 0 ? "inline-flex" : "none"};" onclick="rwRevealNextLetter()">Подсказка (+1 буква)</button>
        </div>
      `;
      setTimeout(() => { const el = document.getElementById("rw-type-input"); if (el) el.focus(); }, 30);
      return;
    }

    if (rwSession.stage === "done") {
      stageEl.innerHTML = barHtml + `
        <div class="sub-card" style="text-align:center; padding:18px;">
          <div style="font-size:16px; font-weight:800; margin-bottom:5px;">Пачка слов закреплена</div>
          <div style="font-size:12px; color:var(--text-muted); margin-bottom:12px;">Отсев, тесты, соединение пар и ручной ввод пройдены.</div>
          <button class="btn" onclick="resetRwSession('screen')">Набрать следующую пачку</button>
        </div>`;
    }
  };

  // ---------- 13. GRAMMAR EMPTY STATE + QUICK "+ ЯЗЫК" ----------
  const _origRenderGramCatalog = window.renderGramCatalog;
  window.renderGramCatalog = function() {
    _origRenderGramCatalog();
    const topics = getGrammarTopicsForLang(activeLangId);
    if (!topics.length) {
      const box = document.getElementById("gram-topics-list");
      if (box) {
        box.innerHTML = `
          <div class="sub-card" style="text-align:center; padding:18px;">
            <div style="font-weight:700; margin-bottom:6px;">Для этого языка встроенных тем грамматики нет</div>
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Английская грамматика сюда больше не подмешивается. Для зубрёжки терминов и списков (например, по латыни) используй вкладку «Изучение слов» и режим «Свободный прогон».</div>
            <button class="btn btn-sm" onclick="switchLangMainTab('words')">Перейти к словам и импорту</button>
          </div>`;
      }
    }
  };

  const _origRenderStudyNav = window.renderStudyNav;
  window.renderStudyNav = function() {
    _origRenderStudyNav();
    const pillsEl = document.getElementById("study-pills");
    if (pillsEl && !pillsEl.querySelector("[data-add-lang-btn]")) {
      const btn = document.createElement("button");
      btn.className = "seg-pill";
      btn.dataset.addLangBtn = "1";
      btn.textContent = "+ Язык";
      btn.onclick = async () => {
        const name = await uiPrompt("Название нового языка (например: Латынь или Испанский):", "", "Добавить язык");
        if (!name || !name.trim()) return;
        const id = "lang_" + Date.now();
        state.languages[id] = {
          id, name: name.trim(), code: "la", enabled: true, dailyGoal: 15, masteredDays: 60,
          direction: "mixed", activeTopics: [], shuffle: true, words: [], learnedToday: { date: todayStr(), count: 0 }
        };
        saveState();
        renderStudyNav();
        switchStudyTab("lang:" + id);
        showToast(`Язык «${name.trim()}» добавлен`);
      };
      pillsEl.appendChild(btn);
    }
  };

  
  // ---------- 15. STRICT HORIZONTAL-ONLY TASK SWIPE (NO ACCIDENTAL SCROLL TRIGGERS) ----------
  let _tSwipeX = 0, _tSwipeY = 0;
  window.tTouchStart = function(e, id) {
    if (!e.changedTouches || !e.changedTouches.length) return;
    _tSwipeX = e.changedTouches[0].clientX;
    _tSwipeY = e.changedTouches[0].clientY;
  };
  window.tTouchEnd = function(e, id) {
    if (!e.changedTouches || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - _tSwipeX;
    const dy = e.changedTouches[0].clientY - _tSwipeY;
    // Trigger ONLY on a deliberate, almost-flat horizontal swipe (>= 110px sideways, <= 30px vertically)
    if (Math.abs(dy) > 30 || Math.abs(dx) < 110 || Math.abs(dx) < Math.abs(dy) * 3) return;
    if (dx > 110) toggleTask(id);
    else if (dx < -110) postponeTask(id);
  };

  // ---------- 14. CLEAN BOOTSTRAP HOOK ----------
  const _origBootstrapV7 = window.bootstrapApp;
  window.bootstrapApp = async function() {
    await _origBootstrapV7();
    if (state.theme === "custom" && state.customTheme) {
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
    }
    syncCustomThemeInputs();
    applyCalorieVisibility();
    syncMaleCycleVisibility();
    ensureSalaryRules();
    setTimeout(() => {
      if (!state.onboardingCompleted) {
        const obEl = document.getElementById("modal-onboarding");
        if (obEl && !obEl.classList.contains("show")) openOnboardingWizard(false);
      } else {
        if (!checkPartnerPhaseTransition()) {
          triggerButlerEvent("greet_auto");
        }
      }
    }, 950);
  };
})();
