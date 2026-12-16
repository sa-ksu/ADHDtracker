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

/**
 * Связка регулярных дел с планом дня, именованные темы и подборка фильмов.
 */
// ===== EXTRACTED: v8-patch =====
// ==================== 22. V8: RECURRING SYNC, MULTI-THEMES (KEEP BUILT-INS) & MOVIE RECOMMENDATIONS ====================
(function() {
  const CURATED_MOVIES = [{"id":"m_w001","title":"Побег из Шоушенка","year":1994,"genres":["Драма"],"age":"16+","ru":false,"desc":"Банкир, несправедливо осуждённый на пожизненное, не теряет достоинства и надежды."},{"id":"m_w002","title":"Зелёная миля","year":1999,"genres":["Драма","Фэнтези","Криминал"],"age":"16+","ru":false,"desc":"Надзиратель камеры смертников сталкивается с заключённым, обладающим необъяснимым даром."},{"id":"m_w003","title":"1+1","year":2011,"genres":["Драма","Комедия","Биография"],"age":"18+","ru":false,"desc":"Парализованный аристократ нанимает в сиделки дерзкого парня с окраины Парижа."},{"id":"m_w004","title":"Форрест Гамп","year":1994,"genres":["Драма","Комедия","Мелодрама"],"age":"12+","ru":false,"desc":"История простодушного человека, невольно ставшего участником главных событий эпохи."},{"id":"m_w005","title":"Список Шиндлера","year":1993,"genres":["Драма","Биография","Военный"],"age":"16+","ru":false,"desc":"Немецкий фабрикант спасает более тысячи жизней во время Второй мировой войны."},{"id":"m_w006","title":"Интерстеллар","year":2014,"genres":["Фантастика","Драма","Приключения"],"age":"16+","ru":false,"desc":"Экспедиция сквозь червоточину в поисках нового дома для человечества."},{"id":"m_w007","title":"Начало","year":2010,"genres":["Фантастика","Триллер","Детектив"],"age":"12+","ru":false,"desc":"Мастер промышленного шпионажа внедряет идею в подсознание через многоуровневые сны."},{"id":"m_w008","title":"Бойцовский клуб","year":1999,"genres":["Триллер","Драма","Криминал"],"age":"18+","ru":false,"desc":"Офисный клерк с бессонницей встречает харизматичного анархиста Тайлера Дёрдена."},{"id":"m_w009","title":"Крёстный отец","year":1972,"genres":["Криминал","Драма"],"age":"16+","ru":false,"desc":"Хроника сицилийской мафиозной династии Корлеоне в послевоенном Нью-Йорке."},{"id":"m_w010","title":"Крёстный отец 2","year":1974,"genres":["Криминал","Драма"],"age":"16+","ru":false,"desc":"Параллельные истории восхождения молодого Вито и правления Майкла Корлеоне."},{"id":"m_w011","title":"Тёмный рыцарь","year":2008,"genres":["Триллер","Криминал","Драма"],"age":"16+","ru":false,"desc":"Бэтмен сталкивается с Джокером, проверяющим Готэм на прочность морали."},{"id":"m_w012","title":"Криминальное чтиво","year":1994,"genres":["Криминал","Драма","Комедия"],"age":"18+","ru":false,"desc":"Несколько переплетённых историй из преступного мира Лос-Анджелеса."},{"id":"m_w013","title":"Властелин колец: Братство Кольца","year":2001,"genres":["Фэнтези","Приключения","Драма"],"age":"12+","ru":false,"desc":"Хоббит Фродо отправляется в опасный поход, чтобы уничтожить Кольцо Всевластья."},{"id":"m_w014","title":"Властелин колец: Две крепости","year":2002,"genres":["Фэнтези","Приключения","Драма"],"age":"12+","ru":false,"desc":"Братство разделяется, а Средиземье готовится к великой осаде."},{"id":"m_w015","title":"Властелин колец: Возвращение короля","year":2003,"genres":["Фэнтези","Приключения","Драма"],"age":"12+","ru":false,"desc":"Финальная битва за Средиземье и последний рывок к Роковой горе."},{"id":"m_w016","title":"Матрица","year":1999,"genres":["Фантастика","Триллер"],"age":"16+","ru":false,"desc":"Программист узнаёт, что привычная реальность — симуляция, созданная машинами."},{"id":"m_w017","title":"Остров проклятых","year":2010,"genres":["Триллер","Детектив","Драма"],"age":"18+","ru":false,"desc":"Судебный пристав расследует исчезновение пациентки в закрытой клинике на острове."},{"id":"m_w018","title":"Престиж","year":2006,"genres":["Триллер","Детектив","Драма"],"age":"12+","ru":false,"desc":"Одержимое соперничество двух лондонских иллюзионистов конца XIX века."},{"id":"m_w019","title":"Семь","year":1995,"genres":["Триллер","Детектив","Криминал"],"age":"18+","ru":false,"desc":"Два детектива идут по следу убийцы, выстраивающего преступления по семи смертным грехам."},{"id":"m_w020","title":"Молчание ягнят","year":1991,"genres":["Триллер","Детектив","Криминал"],"age":"18+","ru":false,"desc":"Молодая агент ФБР обращается за помощью к гениальному и опасному психиатру."},{"id":"m_w021","title":"Леон","year":1994,"genres":["Драма","Криминал","Триллер"],"age":"16+","ru":false,"desc":"Одинокий киллер берёт под защиту соседскую девочку, потерявшую семью."},{"id":"m_w022","title":"Жизнь прекрасна","year":1997,"genres":["Драма","Комедия","Военный"],"age":"12+","ru":false,"desc":"Отец превращает ужас концлагеря в игру, чтобы спасти психику маленького сына."},{"id":"m_w023","title":"Пианист","year":2002,"genres":["Драма","Биография","Военный"],"age":"16+","ru":false,"desc":"Выживание талантливого польского музыканта в оккупированной Варшаве."},{"id":"m_w024","title":"Гладиатор","year":2000,"genres":["Драма","Приключения"],"age":"16+","ru":false,"desc":"Преданный римский полководец становится гладиатором, чтобы отомстить императору."},{"id":"m_w025","title":"Отступники","year":2006,"genres":["Криминал","Триллер","Драма"],"age":"18+","ru":false,"desc":"Два «крота» по разные стороны закона пытаются вычислить друг друга в Бостоне."},{"id":"m_w026","title":"Унесённые призраками","year":2001,"genres":["Анимация","Фэнтези","Приключения"],"age":"12+","ru":false,"desc":"Девочка попадает в волшебный мир духов и ищет способ расколдовать родителей."},{"id":"m_w027","title":"Ходячий замок","year":2004,"genres":["Анимация","Фэнтези","Мелодрама"],"age":"6+","ru":false,"desc":"Заколдованная девушка находит приют в блуждающем замке загадочного волшебника."},{"id":"m_w028","title":"Король Лев","year":1994,"genres":["Анимация","Драма","Приключения"],"age":"0+","ru":false,"desc":"История взросления львёнка Симбы и его возвращения на трон саванны."},{"id":"m_w029","title":"ВАЛЛ-И","year":2008,"genres":["Анимация","Фантастика","Мелодрама"],"age":"0+","ru":false,"desc":"Последний робот-уборщик на опустевшей Земле встречает исследовательский зонд."},{"id":"m_w030","title":"Тайна Коко","year":2017,"genres":["Анимация","Фэнтези","Драма"],"age":"12+","ru":false,"desc":"Юный музыкант отправляется в Страну мёртвых, чтобы раскрыть семейную тайну."},{"id":"m_w031","title":"Назад в будущее","year":1985,"genres":["Фантастика","Комедия","Приключения"],"age":"12+","ru":false,"desc":"Подросток случайно улетает на тридцать лет назад на машине времени Дока Брауна."},{"id":"m_w032","title":"Терминатор 2: Судный день","year":1991,"genres":["Фантастика","Триллер"],"age":"16+","ru":false,"desc":"Перепрограммированный киборг защищает будущего лидера сопротивления."},{"id":"m_w033","title":"Пролетая над гнездом кукушки","year":1975,"genres":["Драма"],"age":"16+","ru":false,"desc":"Бунтарь в психиатрической клинике вступает в противостояние с жёсткой системой."},{"id":"m_w034","title":"12 разгневанных мужчин","year":1957,"genres":["Драма","Детектив"],"age":"12+","ru":false,"desc":"Один присяжный заставляет остальных одиннадцать пересмотреть очевидный приговор."},{"id":"m_w035","title":"Славные парни","year":1990,"genres":["Криминал","Драма","Биография"],"age":"18+","ru":false,"desc":"Взлёт и падение гангстера Генри Хилла внутри нью-йоркской мафии."},{"id":"m_w036","title":"Одержимость","year":2014,"genres":["Драма"],"age":"16+","ru":false,"desc":"Молодой барабанщик попадает в оркестр к деспотичному и гениальному дирижёру."},{"id":"m_w037","title":"Паразиты","year":2019,"genres":["Триллер","Драма","Комедия"],"age":"18+","ru":false,"desc":"Бедная семья хитростью устраивается на работу в особняк богатых работодателей."},{"id":"m_w038","title":"Джокер","year":2019,"genres":["Драма","Триллер","Криминал"],"age":"18+","ru":false,"desc":"История сломленного комика, постепенно теряющего связь с реальностью."},{"id":"m_w039","title":"Шоу Трумана","year":1998,"genres":["Драма","Комедия","Фантастика"],"age":"12+","ru":false,"desc":"Человек начинает подозревать, что вся его жизнь — круглосуточное реалити-шоу."},{"id":"m_w040","title":"Вечное сияние чистого разума","year":2004,"genres":["Драма","Мелодрама","Фантастика"],"age":"16+","ru":false,"desc":"Пара решает стереть воспоминания друг о друге, но память сопротивляется."},{"id":"m_w041","title":"Игры разума","year":2001,"genres":["Драма","Биография"],"age":"12+","ru":false,"desc":"Судьба гениального математика Джона Нэша и его борьба с шизофренией."},{"id":"m_w042","title":"Умница Уилл Хантинг","year":1997,"genres":["Драма"],"age":"16+","ru":false,"desc":"Уборщик из университета с гениальным умом учится доверять миру с помощью психолога."},{"id":"m_w043","title":"Общество мёртвых поэтов","year":1989,"genres":["Драма"],"age":"12+","ru":false,"desc":"Новый учитель литературы вдохновляет учеников строгого колледжа мыслить свободно."},{"id":"m_w044","title":"Достучаться до небес","year":1997,"genres":["Драма","Комедия","Криминал"],"age":"16+","ru":false,"desc":"Двое неизлечимо больных сбегают из больницы, чтобы впервые увидеть море."},{"id":"m_w045","title":"Амели","year":2001,"genres":["Комедия","Мелодрама"],"age":"16+","ru":false,"desc":"Мечтательная парижанка решает тайно делать незнакомцев вокруг чуть счастливее."},{"id":"m_w046","title":"Поймай меня, если сможешь","year":2002,"genres":["Биография","Криминал","Драма"],"age":"12+","ru":false,"desc":"Агент ФБР годами гоняется за юным и обаятельным мастером подделок."},{"id":"m_w047","title":"Волк с Уолл-стрит","year":2013,"genres":["Биография","Комедия","Криминал"],"age":"18+","ru":false,"desc":"Безумный взлёт и крах брокера Джордана Белфорта в эпоху шальных денег."},{"id":"m_w048","title":"Джанго освобождённый","year":2012,"genres":["Драма","Приключения"],"age":"18+","ru":false,"desc":"Освобождённый раб и охотник за головами пересекают Юг в поисках его жены."},{"id":"m_w049","title":"Бесславные ублюдки","year":2009,"genres":["Военный","Драма","Триллер"],"age":"18+","ru":false,"desc":"Альтернативная история Второй мировой от Квентина Тарантино."},{"id":"m_w050","title":"Большой куш","year":2000,"genres":["Криминал","Комедия"],"age":"18+","ru":false,"desc":"Охота за украденным бриллиантом сводит вместе боксёров, гангстеров и авантюристов."},{"id":"m_w051","title":"Карты, деньги, два ствола","year":1998,"genres":["Криминал","Комедия"],"age":"18+","ru":false,"desc":"Четверо друзей влезают в огромный карточный долг перед опасным авторитетом."},{"id":"m_w052","title":"Джентльмены","year":2019,"genres":["Криминал","Комедия"],"age":"18+","ru":false,"desc":"Американец пытается выгодно продать подпольную империю в Британии."},{"id":"m_w053","title":"Зелёная книга","year":2018,"genres":["Биография","Комедия","Драма"],"age":"18+","ru":false,"desc":"Вышибала становится водителем утончённого пианиста в турне по американскому Югу."},{"id":"m_w054","title":"Отель «Гранд Будапешт»","year":2014,"genres":["Комедия","Приключения","Детектив"],"age":"16+","ru":false,"desc":"Приключения легендарного консьержа и его юного помощника в вымышленной стране."},{"id":"m_w055","title":"Титаник","year":1997,"genres":["Драма","Мелодрама"],"age":"12+","ru":false,"desc":"Любовь бедного художника и аристократки на борту обречённого лайнера."},{"id":"m_w056","title":"Пираты Карибского моря: Проклятие Чёрной жемчужины","year":2003,"genres":["Приключения","Фэнтези","Комедия"],"age":"12+","ru":false,"desc":"Капитан Джек Воробей пытается вернуть свой корабль у проклятой команды."},{"id":"m_w057","title":"Гарри Поттер и философский камень","year":2001,"genres":["Фэнтези","Приключения"],"age":"12+","ru":false,"desc":"Одиннадцатилетний сирота узнаёт, что он волшебник, и отправляется в Хогвартс."},{"id":"m_w058","title":"Гарри Поттер и узник Азкабана","year":2004,"genres":["Фэнтези","Приключения","Детектив"],"age":"12+","ru":false,"desc":"Из волшебной тюрьмы сбегает опасный узник, связанный с прошлым Гарри."},{"id":"m_w059","title":"Парк Юрского периода","year":1993,"genres":["Фантастика","Приключения","Триллер"],"age":"12+","ru":false,"desc":"На острове с клонированными динозаврами выходит из строя система безопасности."},{"id":"m_w060","title":"Чужой","year":1979,"genres":["Фантастика","Триллер"],"age":"16+","ru":false,"desc":"Экипаж космического буксира подбирает на борт смертоносную форму жизни."},{"id":"m_w061","title":"Бегущий по лезвию","year":1982,"genres":["Фантастика","Триллер","Драма"],"age":"16+","ru":false,"desc":"Охотник на репликантов в неоновом мегаполисе будущего задумывается о природе человечности."},{"id":"m_w062","title":"Бегущий по лезвию 2049","year":2017,"genres":["Фантастика","Драма","Детектив"],"age":"18+","ru":false,"desc":"Офицер полиции раскрывает тайну, способную перевернуть устройство общества."},{"id":"m_w063","title":"Дюна","year":2021,"genres":["Фантастика","Приключения","Драма"],"age":"12+","ru":false,"desc":"Наследник благородного дома прибывает на самую опасную пустынную планету вселенной."},{"id":"m_w064","title":"Прибытие","year":2016,"genres":["Фантастика","Драма","Детектив"],"age":"16+","ru":false,"desc":"Лингвист пытается расшифровать язык пришельцев, чтобы предотвратить войну."},{"id":"m_w065","title":"Марсианин","year":2015,"genres":["Фантастика","Приключения","Драма"],"age":"16+","ru":false,"desc":"Астронавт, случайно оставленный на Марсе, выживает с помощью науки и юмора."},{"id":"m_w066","title":"Спасти рядового Райана","year":1998,"genres":["Военный","Драма"],"age":"18+","ru":false,"desc":"Отряд солдат отправляется в тыл врага, чтобы вернуть домой последнего выжившего брата."},{"id":"m_w067","title":"Апокалипсис сегодня","year":1979,"genres":["Военный","Драма"],"age":"18+","ru":false,"desc":"Капитан плывёт вверх по реке в джунгли Камбоджи с приказом устранить обезумевшего полковника."},{"id":"m_w068","title":"Храброе сердце","year":1995,"genres":["Драма","Биография","Военный"],"age":"18+","ru":false,"desc":"Шотландский герой Уильям Уоллес поднимает восстание за независимость."},{"id":"m_w069","title":"Запах женщины","year":1992,"genres":["Драма"],"age":"16+","ru":false,"desc":"Студент соглашается присмотреть за ослепшим и язвительным отставным полковником."},{"id":"m_w070","title":"Реквием по мечте","year":2000,"genres":["Драма"],"age":"18+","ru":false,"desc":"Жёсткая история о том, как зависимости постепенно разрушают четыре судьбы."},{"id":"m_w071","title":"Загадочная история Бенджамина Баттона","year":2008,"genres":["Драма","Фэнтези","Мелодрама"],"age":"16+","ru":false,"desc":"Человек рождается стариком и проживает жизнь в обратном направлении."},{"id":"m_w072","title":"Господин Никто","year":2009,"genres":["Фантастика","Драма","Мелодрама"],"age":"16+","ru":false,"desc":"Последний смертный на Земле вспоминает все возможные ветки своей жизни."},{"id":"m_w073","title":"Эффект бабочки","year":2004,"genres":["Фантастика","Триллер","Драма"],"age":"18+","ru":false,"desc":"Попытки исправить ошибки прошлого каждый раз меняют настоящее непредсказуемо."},{"id":"m_w074","title":"Помни","year":2000,"genres":["Триллер","Детектив"],"age":"16+","ru":false,"desc":"Человек без кратковременной памяти ищет убийцу жены по запискам и татуировкам."},{"id":"m_w075","title":"Шестое чувство","year":1999,"genres":["Триллер","Драма","Детектив"],"age":"12+","ru":false,"desc":"Детский психолог пытается помочь мальчику, который утверждает, что видит призраков."},{"id":"m_w076","title":"Исчезнувшая","year":2014,"genres":["Триллер","Детектив","Драма"],"age":"18+","ru":false,"desc":"В день годовщины свадьбы пропадает жена, и все улики указывают на мужа."},{"id":"m_w077","title":"Пленницы","year":2013,"genres":["Триллер","Детектив","Драма"],"age":"18+","ru":false,"desc":"Отец пропавшей девочки решает вести собственное жёсткое расследование."},{"id":"m_w078","title":"Достать ножи","year":2019,"genres":["Детектив","Комедия","Криминал"],"age":"16+","ru":false,"desc":"Эксцентричный сыщик расследует гибель богатого писателя в кругу жадных родственников."},{"id":"m_w079","title":"Олдбой","year":2003,"genres":["Триллер","Детектив","Драма"],"age":"18+","ru":false,"desc":"Мужчину без объяснений держат взаперти 15 лет, а затем внезапно отпускают."},{"id":"m_w080","title":"Сияние","year":1980,"genres":["Триллер","Драма"],"age":"18+","ru":false,"desc":"Писатель с семьёй остаётся зимовать в пустом горном отеле с дурной славой."},{"id":"m_w081","title":"Психо","year":1960,"genres":["Триллер","Детектив"],"age":"16+","ru":false,"desc":"Беглянка с украденными деньгами останавливается на ночь в тихом придорожном мотеле."},{"id":"m_w082","title":"Заводной апельсин","year":1971,"genres":["Фантастика","Криминал","Драма"],"age":"18+","ru":false,"desc":"Лидера уличной банды подвергают спорному эксперименту по перевоспитанию."},{"id":"m_w083","title":"Таксист","year":1976,"genres":["Драма","Криминал"],"age":"18+","ru":false,"desc":"Одинокий ветеран работает ночным таксистом и теряет почву под ногами в мрачном мегаполисе."},{"id":"m_w084","title":"Лицо со шрамом","year":1983,"genres":["Криминал","Драма"],"age":"18+","ru":false,"desc":"Беженец Тони Монтана прокладывает себе путь на вершину наркоимперии в Майами."},{"id":"m_w085","title":"Однажды в Америке","year":1984,"genres":["Криминал","Драма"],"age":"18+","ru":false,"desc":"Сага о дружбе, предательстве и времени в гангстерском Нью-Йорке."},{"id":"m_w086","title":"Старикам тут не место","year":2007,"genres":["Триллер","Криминал","Драма"],"age":"18+","ru":false,"desc":"Охотник находит в пустыне чемодан с деньгами, и за ним начинает охоту безжалостный киллер."},{"id":"m_w087","title":"Нефть","year":2007,"genres":["Драма"],"age":"16+","ru":false,"desc":"Беспощадный портрет нефтепромышленника, одержимого властью и богатством."},{"id":"m_w088","title":"Оппенгеймер","year":2023,"genres":["Биография","Драма"],"age":"18+","ru":false,"desc":"История физика, возглавившего создание атомной бомбы, и цена этого открытия."},{"id":"m_w089","title":"Ла-Ла Ленд","year":2016,"genres":["Мелодрама","Драма","Комедия"],"age":"16+","ru":false,"desc":"Джазовый музыкант и начинающая актриса пытаются совместить любовь и мечты в Лос-Анджелесе."},{"id":"m_w090","title":"В джазе только девушки","year":1959,"genres":["Комедия","Мелодрама"],"age":"12+","ru":false,"desc":"Двое музыкантов прячутся от гангстеров в женском оркестре."},{"id":"m_w091","title":"День сурка","year":1993,"genres":["Комедия","Фэнтези","Мелодрама"],"age":"12+","ru":false,"desc":"Циничный телеведущий застревает в одном и том же февральском дне."},{"id":"m_w092","title":"Большой Лебовски","year":1998,"genres":["Комедия","Криминал"],"age":"18+","ru":false,"desc":"Беззаботного любителя боулинга путают с миллионером-однофамильцем."},{"id":"m_w093","title":"Мальчишник в Вегасе","year":2009,"genres":["Комедия"],"age":"18+","ru":false,"desc":"Трое друзей просыпаются после бурной ночи без жениха и памяти о случившемся."},{"id":"m_w094","title":"Один дома","year":1990,"genres":["Комедия","Приключения"],"age":"0+","ru":false,"desc":"Забытый семьёй мальчик в одиночку защищает дом от двух незадачливых грабителей."},{"id":"m_w095","title":"Гордость и предубеждение","year":2005,"genres":["Мелодрама","Драма"],"age":"12+","ru":false,"desc":"Элизабет Беннет и мистер Дарси преодолевают гордыню и предрассудки."},{"id":"m_w096","title":"Дневник памяти","year":2004,"genres":["Мелодрама","Драма"],"age":"12+","ru":false,"desc":"История любви сквозь десятилетия, которую пожилой мужчина читает жене."},{"id":"m_w097","title":"В погоне за счастьем","year":2006,"genres":["Драма","Биография"],"age":"12+","ru":false,"desc":"Отец-одиночка без жилья и денег борется за шанс изменить жизнь ради сына."},{"id":"m_w098","title":"Хатико: Самый верный друг","year":2009,"genres":["Драма"],"age":"0+","ru":false,"desc":"Трогательная история пса, который много лет ждал хозяина на вокзале."},{"id":"m_w099","title":"Головоломка","year":2015,"genres":["Анимация","Комедия","Драма"],"age":"6+","ru":false,"desc":"Пять базовых эмоций пытаются управлять жизнью девочки после переезда."},{"id":"m_w100","title":"Человек-паук: Через вселенные","year":2018,"genres":["Анимация","Фантастика","Приключения"],"age":"6+","ru":false,"desc":"Подросток из Бруклина встречает альтернативных версий Человека-паука из других миров."},{"id":"m_r001","title":"Сталкер","year":1979,"genres":["Фантастика","Драма","Авторское"],"age":"12+","ru":true,"desc":"Проводник ведёт Писателя и Профессора через загадочную Зону к Комнате желаний."},{"id":"m_r002","title":"Солярис","year":1972,"genres":["Фантастика","Драма","Авторское"],"age":"12+","ru":true,"desc":"Психолог прибывает на орбитальную станцию у мыслящего океана, материализующего память."},{"id":"m_r003","title":"Зеркало","year":1974,"genres":["Драма","Авторское"],"age":"12+","ru":true,"desc":"Поэтическая мозаика воспоминаний, снов и размышлений Андрея Тарковского."},{"id":"m_r004","title":"Андрей Рублёв","year":1966,"genres":["Драма","Биография","Авторское"],"age":"16+","ru":true,"desc":"Путь иконописца сквозь смуту, сомнения и веру в XV веке."},{"id":"m_r005","title":"Иди и смотри","year":1985,"genres":["Военный","Драма","Авторское"],"age":"16+","ru":true,"desc":"Беспощадный антивоенный шедевр о войне глазами белорусского подростка."},{"id":"m_r006","title":"Летят журавли","year":1957,"genres":["Военный","Драма","Мелодрама"],"age":"12+","ru":true,"desc":"История любви и разлуки, разрушенной войной, обладатель «Золотой пальмовой ветви»."},{"id":"m_r007","title":"Баллада о солдате","year":1959,"genres":["Военный","Драма"],"age":"12+","ru":true,"desc":"Молодой боец получает короткий отпуск с фронта, чтобы починить крышу матери."},{"id":"m_r008","title":"В бой идут одни «старики»","year":1973,"genres":["Военный","Драма","Комедия"],"age":"12+","ru":true,"desc":"Будни «поющей эскадрильи» советских лётчиков-истребителей."},{"id":"m_r009","title":"А зори здесь тихие","year":1972,"genres":["Военный","Драма"],"age":"12+","ru":true,"desc":"Старшина и пять девушек-зенитчиц вступают в неравный бой с диверсантами."},{"id":"m_r010","title":"Брат","year":1997,"genres":["Криминал","Драма","Авторское"],"age":"18+","ru":true,"desc":"Вернувшийся с войны Данила Багров приезжает в Петербург 90-х к старшему брату."},{"id":"m_r011","title":"Брат 2","year":2000,"genres":["Криминал","Драма","Приключения"],"age":"18+","ru":true,"desc":"Данила отправляется в Америку, чтобы восстановить справедливость ради друга."},{"id":"m_r012","title":"Груз 200","year":2007,"genres":["Триллер","Драма","Авторское"],"age":"18+","ru":true,"desc":"Мрачная притча Алексея Балабанова о закате советской эпохи."},{"id":"m_r013","title":"Жмурки","year":2005,"genres":["Криминал","Комедия"],"age":"18+","ru":true,"desc":"Чёрная комедия о бандитских разборках в Нижнем Новгороде 90-х."},{"id":"m_r014","title":"Возвращение","year":2003,"genres":["Драма","Авторское"],"age":"12+","ru":true,"desc":"Двое братьев отправляются в суровое путешествие с внезапно вернувшимся отцом."},{"id":"m_r015","title":"Левиафан","year":2014,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Житель северного городка пытается отстоять свой дом против коррумпированной власти."},{"id":"m_r016","title":"Нелюбовь","year":2017,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Разводящиеся супруги объединяются в поисках сбежавшего двенадцатилетнего сына."},{"id":"m_r017","title":"Елена","year":2011,"genres":["Драма","Авторское"],"age":"16+","ru":true,"desc":"Неравный брак пожилой пары ставит героиню перед тяжёлым моральным выбором."},{"id":"m_r018","title":"Дурак","year":2014,"genres":["Драма","Триллер","Авторское"],"age":"18+","ru":true,"desc":"Простой сантехник пытается за одну ночь спасти 800 жильцов падающего общежития."},{"id":"m_r019","title":"Майор","year":2013,"genres":["Криминал","Драма","Авторское"],"age":"18+","ru":true,"desc":"Сотрудник полиции сбивает ребёнка и оказывается внутри круговой поруки системы."},{"id":"m_r020","title":"Жить","year":2010,"genres":["Триллер","Драма","Авторское"],"age":"18+","ru":true,"desc":"Охотник и беглец вынуждены спасаться вместе в глухом лесу."},{"id":"m_r021","title":"Аритмия","year":2017,"genres":["Драма","Мелодрама","Авторское"],"age":"18+","ru":true,"desc":"Талантливый врач скорой помощи спасает чужие жизни, пока рушится его собственный брак."},{"id":"m_r022","title":"Географ глобус пропил","year":2013,"genres":["Драма","Комедия","Авторское"],"age":"16+","ru":true,"desc":"Непутёвый биолог устраивается учителем географии в пермскую школу и ведёт класс в поход."},{"id":"m_r023","title":"Теснота","year":2017,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Семья в Нальчике 1998 года пытается собрать выкуп за похищенного сына."},{"id":"m_r024","title":"Дылда","year":2019,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Две фронтовички пытаются заново научиться жить в послевоенном Ленинграде."},{"id":"m_r025","title":"Купе номер 6","year":2021,"genres":["Драма","Авторское"],"age":"16+","ru":true,"desc":"Финская студентка и русский рабочий едут в одном купе поезда до Мурманска."},{"id":"m_r026","title":"Изображая жертву","year":2006,"genres":["Комедия","Драма","Авторское"],"age":"18+","ru":true,"desc":"Парень подрабатывает статистом на следственных экспериментах, изображая потерпевших."},{"id":"m_r027","title":"Курьер","year":1986,"genres":["Драма","Комедия","Авторское"],"age":"12+","ru":true,"desc":"Ироничный портрет перестроечной молодёжи и столкновения поколений."},{"id":"m_r028","title":"Асса","year":1987,"genres":["Драма","Криминал","Авторское"],"age":"16+","ru":true,"desc":"Культовый фильм о зимней Ялте, криминальном авторитете и переменах."},{"id":"m_r029","title":"Кин-дза-дза!","year":1986,"genres":["Фантастика","Комедия","Авторское"],"age":"12+","ru":true,"desc":"Двое москвичей случайно телепортируются на абсурдную пустынную планету Плюк."},{"id":"m_r030","title":"Собачье сердце","year":1988,"genres":["Фантастика","Драма","Комедия"],"age":"12+","ru":true,"desc":"Профессор Преображенский проводит дерзкий эксперимент по пересадке органов."},{"id":"m_r031","title":"Тот самый Мюнхгаузен","year":1979,"genres":["Комедия","Драма","Фэнтези"],"age":"0+","ru":true,"desc":"Философская притча о бароне, который отказывается отречься от собственной правды."},{"id":"m_r032","title":"Обыкновенное чудо","year":1978,"genres":["Фэнтези","Мелодрама","Комедия"],"age":"0+","ru":true,"desc":"Волшебник превращает медведя в юношу, который снова станет зверем от поцелуя принцессы."},{"id":"m_r033","title":"Москва слезам не верит","year":1979,"genres":["Мелодрама","Драма"],"age":"12+","ru":true,"desc":"Судьбы трёх подруг, приехавших покорять столицу, на протяжении двадцати лет."},{"id":"m_r034","title":"Служебный роман","year":1977,"genres":["Комедия","Мелодрама"],"age":"6+","ru":true,"desc":"Застенчивый статистик пытается приударить за строгой начальницей и влюбляется по-настоящему."},{"id":"m_r035","title":"Любовь и голуби","year":1984,"genres":["Комедия","Мелодрама"],"age":"12+","ru":true,"desc":"Деревенский работяга уезжает на курорт и заводит роман, переворачивающий жизнь семьи."},{"id":"m_r036","title":"Осенний марафон","year":1979,"genres":["Драма","Комедия"],"age":"12+","ru":true,"desc":"Мягкотелый переводчик не может никому отказать и запутывается в собственной жизни."},{"id":"m_r037","title":"Мимино","year":1977,"genres":["Комедия","Драма"],"age":"12+","ru":true,"desc":"Грузинский вертолётчик мечтает о большой авиации, но скучает по родным горам."},{"id":"m_r038","title":"Иван Васильевич меняет профессию","year":1973,"genres":["Комедия","Фантастика"],"age":"6+","ru":true,"desc":"Машина времени отправляет управдома в XVI век, а Ивана Грозного — в советскую квартиру."},{"id":"m_r039","title":"Операция «Ы» и другие приключения Шурика","year":1965,"genres":["Комедия"],"age":"6+","ru":true,"desc":"Три классические новеллы о находчивом студенте Шурике."},{"id":"m_r040","title":"Бриллиантовая рука","year":1968,"genres":["Комедия","Криминал"],"age":"12+","ru":true,"desc":"Скромному советскому туристу по ошибке закатывают в гипс контрабандные драгоценности."},{"id":"m_w101","title":"Крепкий орешек","year":1988,"genres":["Боевик","Триллер"],"age":"16+","ru":false,"desc":"Полицейский в одиночку освобождает небоскрёб, захваченный террористами в канун Рождества."},{"id":"m_w102","title":"Бешеные псы","year":1992,"genres":["Криминал","Триллер","Драма"],"age":"18+","ru":false,"desc":"После провального ограбления грабители пытаются вычислить предателя на заброшенном складе."},{"id":"m_w103","title":"Убить Билла","year":2003,"genres":["Боевик","Триллер","Криминал"],"age":"18+","ru":false,"desc":"Бывшая наёмница выходит из комы, чтобы отомстить отряду, разрушившему её жизнь."},{"id":"m_w104","title":"Омерзительная восьмёрка","year":2015,"genres":["Детектив","Триллер","Драма"],"age":"18+","ru":false,"desc":"Восемь незнакомцев пережидают снежную бурю в горной лавке, где почти каждый врёт."},{"id":"m_w105","title":"Однажды в… Голливуде","year":2019,"genres":["Драма","Комедия"],"age":"18+","ru":false,"desc":"Уходящая телезвезда и его дублёр ищут своё место в меняющемся Голливуде 1969 года."},{"id":"m_w106","title":"Чёрный лебедь","year":2010,"genres":["Триллер","Драма"],"age":"18+","ru":false,"desc":"Балерина на грани нервного срыва борется за главную партию в «Лебедином озере»."},{"id":"m_w107","title":"Донни Дарко","year":2001,"genres":["Фантастика","Триллер","Драма"],"age":"16+","ru":false,"desc":"Старшекласснику начинают сниться видения о конце света через 28 дней."},{"id":"m_w108","title":"Трудности перевода","year":2003,"genres":["Драма","Мелодрама","Комедия"],"age":"16+","ru":false,"desc":"Двое одиноких американцев находят неожиданное взаимопонимание в ночном Токио."},{"id":"m_w109","title":"Она","year":2013,"genres":["Фантастика","Драма","Мелодрама"],"age":"16+","ru":false,"desc":"Одинокий писатель влюбляется в операционную систему с искусственным интеллектом."},{"id":"m_w110","title":"Из машины","year":2014,"genres":["Фантастика","Триллер","Драма"],"age":"18+","ru":false,"desc":"Программист проводит тест Тьюринга для человекоподобного ИИ в уединённом доме."},{"id":"m_w111","title":"Стрингер","year":2014,"genres":["Триллер","Криминал","Драма"],"age":"18+","ru":false,"desc":"Амбициозный социопат начинает снимать ночные происшествия для криминальных новостей."},{"id":"m_w112","title":"Драйв","year":2011,"genres":["Криминал","Драма","Триллер"],"age":"18+","ru":false,"desc":"Молчаливый каскадёр подрабатывает водителем на ограблениях и вступается за соседку."},{"id":"m_w113","title":"Безумный Макс: Дорога ярости","year":2015,"genres":["Фантастика","Боевик","Приключения"],"age":"18+","ru":false,"desc":"Неистовая погоня по постапокалиптической пустыне в борьбе за свободу."},{"id":"m_w114","title":"Грань будущего","year":2014,"genres":["Фантастика","Боевик"],"age":"12+","ru":false,"desc":"Солдат попадает во временную петлю и снова и снова проживает один день боя с пришельцами."},{"id":"m_w115","title":"Дитя человеческое","year":2006,"genres":["Фантастика","Триллер","Драма"],"age":"16+","ru":false,"desc":"В мире, где перестали рождаться дети, бывший активист должен перевезти беременную девушку."},{"id":"m_w116","title":"Район №9","year":2009,"genres":["Фантастика","Триллер"],"age":"16+","ru":false,"desc":"Чиновник, отвечающий за переселение инопланетных беженцев, сам начинает меняться."},{"id":"m_w117","title":"Луна 2112","year":2009,"genres":["Фантастика","Драма","Детектив"],"age":"16+","ru":false,"desc":"Астронавт на лунной базе перед возвращением домой обнаруживает пугающую правду."},{"id":"m_w118","title":"Исходный код","year":2011,"genres":["Фантастика","Триллер","Детектив"],"age":"12+","ru":false,"desc":"Военный снова и снова переносится в последние 8 минут жизни пассажира поезда."},{"id":"m_w119","title":"Петля времени","year":2012,"genres":["Фантастика","Триллер","Боевик"],"age":"18+","ru":false,"desc":"Киллер из прошлого получает заказ на самого себя из будущего."},{"id":"m_w120","title":"12 обезьян","year":1995,"genres":["Фантастика","Триллер","Детектив"],"age":"16+","ru":false,"desc":"Заключённого из будущего отправляют в прошлое, чтобы найти источник смертельного вируса."},{"id":"m_w121","title":"Гаттака","year":1997,"genres":["Фантастика","Драма","Триллер"],"age":"12+","ru":false,"desc":"В обществе генетического отбора «неидеальный» человек решает полететь в космос под чужим именем."},{"id":"m_w122","title":"V — значит вендетта","year":2005,"genres":["Триллер","Драма","Фантастика"],"age":"16+","ru":false,"desc":"Таинственный мститель в маске бросает вызов тоталитарному режиму Британии будущего."},{"id":"m_w123","title":"Хранители","year":2009,"genres":["Фантастика","Детектив","Драма"],"age":"18+","ru":false,"desc":"Расследование убийства бывшего супергероя раскрывает мрачный заговор времён холодной войны."},{"id":"m_w124","title":"Логан","year":2017,"genres":["Фантастика","Боевик","Драма"],"age":"18+","ru":false,"desc":"Постаревший Росомаха защищает юную мутантку в последнем путешествии через границу."},{"id":"m_w125","title":"Социальная сеть","year":2010,"genres":["Драма","Биография"],"age":"16+","ru":false,"desc":"История создания Facebook, амбиций, предательства и судебных исков."},{"id":"m_w126","title":"Игра на понижение","year":2015,"genres":["Драма","Комедия","Биография"],"age":"18+","ru":false,"desc":"Несколько аналитиков предсказывают ипотечный кризис 2008 года и ставят против Уолл-стрит."},{"id":"m_w127","title":"Человек, который изменил всё","year":2011,"genres":["Драма","Биография"],"age":"16+","ru":false,"desc":"Менеджер бейсбольного клуба собирает команду-сенсацию с помощью сухой статистики."},{"id":"m_w128","title":"Ford против Ferrari","year":2019,"genres":["Биография","Драма","Приключения"],"age":"16+","ru":false,"desc":"Конструктор и упрямый гонщик строят машину, способную обойти Ferrari в Ле-Мане."},{"id":"m_w129","title":"Гонка","year":2013,"genres":["Биография","Драма"],"age":"16+","ru":false,"desc":"Легендарное противостояние пилотов «Формулы-1» Ники Лауды и Джеймса Ханта."},{"id":"m_w130","title":"Богемская рапсодия","year":2018,"genres":["Биография","Драма"],"age":"18+","ru":false,"desc":"Взлёт группы Queen и путь Фредди Меркьюри к легендарному концерту Live Aid."},{"id":"m_w131","title":"Игра в имитацию","year":2014,"genres":["Биография","Триллер","Военный"],"age":"16+","ru":false,"desc":"Математик Алан Тьюринг и его команда взламывают немецкий шифр «Энигма»."},{"id":"m_w132","title":"Вселенная Стивена Хокинга","year":2014,"genres":["Биография","Драма","Мелодрама"],"age":"12+","ru":false,"desc":"История любви и научного гения физика Стивена Хокинга."},{"id":"m_w133","title":"Король говорит!","year":2010,"genres":["Биография","Драма"],"age":"16+","ru":false,"desc":"Будущий король Георг VI борется с заиканием накануне Второй мировой войны."},{"id":"m_w134","title":"Миллионер из трущоб","year":2008,"genres":["Драма","Мелодрама"],"age":"16+","ru":false,"desc":"Юноша из Мумбаи в шаге от главного приза телеигры, и полиция подозревает его в мошенничестве."},{"id":"m_w135","title":"Жизнь Пи","year":2012,"genres":["Приключения","Драма","Фэнтези"],"age":"6+","ru":false,"desc":"Юноша оказывается посреди океана в одной спасательной шлюпке с бенгальским тигром."},{"id":"m_w136","title":"В диких условиях","year":2007,"genres":["Биография","Приключения","Драма"],"age":"16+","ru":false,"desc":"Выпускник университета раздаёт сбережения и уходит автостопом на Аляску."},{"id":"m_w137","title":"Выживший","year":2015,"genres":["Приключения","Драма","Триллер"],"age":"18+","ru":false,"desc":"Тяжелораненый охотник пробирается сквозь суровую зиму, чтобы выжить и отомстить."},{"id":"m_w138","title":"Изгой","year":2000,"genres":["Приключения","Драма"],"age":"12+","ru":false,"desc":"После авиакатастрофы сотрудник службы доставки четыре года выживает на необитаемом острове."},{"id":"m_w139","title":"Три билборда на границе Эббинга, Миссури","year":2017,"genres":["Драма","Криминал","Комедия"],"age":"18+","ru":false,"desc":"Мать бросает вызов местной полиции, арендуя три рекламных щита с неудобными вопросами."},{"id":"m_w140","title":"Залечь на дно в Брюгге","year":2007,"genres":["Криминал","Комедия","Драма"],"age":"18+","ru":false,"desc":"Двое наёмных убийц скрываются в тихом бельгийском городе в ожидании приказа босса."},{"id":"m_w141","title":"Банши Инишерина","year":2022,"genres":["Драма","Комедия"],"age":"18+","ru":false,"desc":"На крошечном ирландском острове один друг внезапно объявляет другому, что их дружба окончена."},{"id":"m_w142","title":"Всё везде и сразу","year":2022,"genres":["Фантастика","Комедия","Драма"],"age":"18+","ru":false,"desc":"Владелица прачечной путешествует по мультивселенным, чтобы спасти мир и наладить отношения с дочерью."},{"id":"m_w143","title":"Отец","year":2020,"genres":["Драма"],"age":"16+","ru":false,"desc":"Пожилой мужчина в Лондоне постепенно теряет опору в реальности на глазах у дочери."},{"id":"m_w144","title":"Ещё по одной","year":2020,"genres":["Драма","Комедия"],"age":"18+","ru":false,"desc":"Четверо школьных учителей проверяют теорию о постоянном лёгком уровне алкоголя в крови."},{"id":"m_w145","title":"Охота","year":2012,"genres":["Драма"],"age":"16+","ru":false,"desc":"Воспитатель в маленьком датском городке становится жертвой ложного обвинения и травли."},{"id":"m_w146","title":"Жизнь других","year":2006,"genres":["Драма","Триллер"],"age":"16+","ru":false,"desc":"Офицер Штази в Восточном Берлине ведёт прослушку драматурга и начинает сомневаться в системе."},{"id":"m_w147","title":"Лабиринт Фавна","year":2006,"genres":["Фэнтези","Драма","Военный"],"age":"16+","ru":false,"desc":"Девочка в Испании 1944 года находит мрачный волшебный мир, скрытый от жестокой реальности."},{"id":"m_w148","title":"Невидимый гость","year":2016,"genres":["Детектив","Триллер","Криминал"],"age":"16+","ru":false,"desc":"Обвинённый в убийстве бизнесмен за три часа должен убедить лучшего адвоката в своей невиновности."},{"id":"m_w149","title":"Тело","year":2012,"genres":["Детектив","Триллер"],"age":"16+","ru":false,"desc":"Из морга бесследно исчезает тело влиятельной женщины, и расследование оборачивается ловушкой."},{"id":"m_w150","title":"Тайна в его глазах","year":2009,"genres":["Детектив","Драма","Триллер"],"age":"16+","ru":false,"desc":"Вышедший на пенсию следователь возвращается к нераскрытому убийству 25-летней давности."},{"id":"m_w151","title":"Воспоминания об убийстве","year":2003,"genres":["Детектив","Криминал","Драма"],"age":"18+","ru":false,"desc":"Два провинциальных детектива и сыщик из Сеула ищут первого серийного убийцу в Корее."},{"id":"m_w152","title":"Служанка","year":2016,"genres":["Триллер","Драма","Мелодрама"],"age":"18+","ru":false,"desc":"Мошенник внедряет воровку в дом богатой японки, но хитроумный план переворачивается."},{"id":"m_w153","title":"Поезд в Пусан","year":2016,"genres":["Ужасы","Триллер","Боевик"],"age":"18+","ru":false,"desc":"Пассажиры скоростного поезда пытаются выжить во время внезапной эпидемии."},{"id":"m_w154","title":"Прочь","year":2017,"genres":["Ужасы","Триллер","Детектив"],"age":"18+","ru":false,"desc":"Знакомство с родителями девушки в загородном поместье превращается в психологический кошмар."},{"id":"m_w155","title":"Реинкарнация","year":2018,"genres":["Ужасы","Драма","Детектив"],"age":"18+","ru":false,"desc":"После смерти бабушки в семье начинают происходить пугающие и необъяснимые события."},{"id":"m_w156","title":"Солнцестояние","year":2019,"genres":["Ужасы","Триллер","Драма"],"age":"18+","ru":false,"desc":"Компания студентов приезжает на редкий летний фестиваль в закрытую шведскую общину."},{"id":"m_w157","title":"Тихое место","year":2018,"genres":["Ужасы","Фантастика","Триллер"],"age":"16+","ru":false,"desc":"Семья выживает в полной тишине в мире, где монстры охотятся на любой звук."},{"id":"m_w158","title":"Нечто","year":1982,"genres":["Ужасы","Фантастика","Детектив"],"age":"16+","ru":false,"desc":"Полярники в Антарктиде сталкиваются с существом, способным принимать облик любого из них."},{"id":"m_w159","title":"Изгоняющий дьявола","year":1973,"genres":["Ужасы","Драма"],"age":"18+","ru":false,"desc":"Классический фильм ужасов о священниках, пытающихся спасти одержимую девочку."},{"id":"m_w160","title":"Молчаливый дом / Другие","year":2001,"genres":["Ужасы","Триллер","Детектив"],"age":"16+","ru":false,"desc":"Женщина с двумя детьми живёт в туманном особняке, где начинают появляться незваные гости."},{"id":"m_w161","title":"Зодиак","year":2007,"genres":["Детектив","Триллер","Криминал"],"age":"16+","ru":false,"desc":"Многолетняя одержимость журналиста и детективов поимкой серийного убийцы в Калифорнии."},{"id":"m_w162","title":"Подозрительные лица","year":1995,"genres":["Детектив","Криминал","Триллер"],"age":"16+","ru":false,"desc":"Единственный выживший после взрыва на корабле рассказывает полиции легенду о Кайзере Созе."},{"id":"m_w163","title":"Секреты Лос-Анджелеса","year":1997,"genres":["Детектив","Криминал","Драма"],"age":"16+","ru":false,"desc":"Трое разных полицейских 1950-х распутывают клубок коррупции и убийств в Голливуде."},{"id":"m_w164","title":"Схватка","year":1995,"genres":["Криминал","Триллер","Драма"],"age":"16+","ru":false,"desc":"Интеллектуальная дуэль опытного детектива и безупречного главаря банды грабителей."},{"id":"m_w165","title":"Казино","year":1995,"genres":["Криминал","Драма"],"age":"18+","ru":false,"desc":"Блеск, огромные деньги и кровавый закат империи казино в Лас-Вегасе 70-х."},{"id":"m_w166","title":"Бешеный бык","year":1980,"genres":["Биография","Драма"],"age":"16+","ru":false,"desc":"Портрет вспыльчивого чемпиона по боксу Джейка Ламотты в чёрно-белой эстетике Скорсезе."},{"id":"m_w167","title":"Американская история Икс","year":1998,"genres":["Драма","Криминал"],"age":"18+","ru":false,"desc":"Выйдя из тюрьмы, бывший лидер неонацистов пытается уберечь младшего брата от своего пути."},{"id":"m_w168","title":"Красота по-американски","year":1999,"genres":["Драма"],"age":"18+","ru":false,"desc":"Кризис среднего возраста срывает идеальный фасад с благополучной пригородной семьи."},{"id":"m_w169","title":"Магнолия","year":1999,"genres":["Драма"],"age":"18+","ru":false,"desc":"Один дождливый день сплетает судьбы девяти отчаявшихся людей в Лос-Анджелесе."},{"id":"m_w170","title":"Малхолланд Драйв","year":2001,"genres":["Триллер","Детектив","Авторское"],"age":"18+","ru":false,"desc":"Гипнотическая головоломка Дэвида Линча о мечтах, памяти и обратной стороне Голливуда."},{"id":"m_w171","title":"Догвилль","year":2003,"genres":["Драма","Триллер","Авторское"],"age":"18+","ru":false,"desc":"Беглянка находит укрытие в тихом городке, жители которого постепенно раскрывают свою жестокость."},{"id":"m_w172","title":"Меланхолия","year":2011,"genres":["Драма","Фантастика","Авторское"],"age":"16+","ru":false,"desc":"К Земле приближается блуждающая планета, пока две сестры по-разному встречают конец света."},{"id":"m_w173","title":"Великая красота","year":2013,"genres":["Драма","Комедия","Авторское"],"age":"18+","ru":false,"desc":"Светский журналист в Риме на пороге 65-летия ищет смысл среди роскоши и пустоты."},{"id":"m_w174","title":"Любовное настроение","year":2000,"genres":["Драма","Мелодрама","Авторское"],"age":"12+","ru":false,"desc":"Двое соседей в Гонконге 60-х узнают об изменах супругов и сближаются на тонкой грани."},{"id":"m_w175","title":"Семь самураев","year":1954,"genres":["Приключения","Драма","Боевик"],"age":"12+","ru":false,"desc":"Бедная деревня нанимает семерых ронинов для защиты от набега разбойников."},{"id":"m_w176","title":"Расёмон","year":1950,"genres":["Детектив","Драма","Авторское"],"age":"16+","ru":false,"desc":"Четыре свидетеля одного преступления рассказывают совершенно разные версии правды."},{"id":"m_w177","title":"Персона","year":1966,"genres":["Драма","Триллер","Авторское"],"age":"16+","ru":false,"desc":"Замолкнувшая актриса и её сиделка на уединённом острове постепенно меняются ролями."},{"id":"m_w178","title":"Седьмая печать","year":1957,"genres":["Драма","Фэнтези","Авторское"],"age":"16+","ru":false,"desc":"Рыцарь, вернувшийся из крестового похода в охваченную чумой страну, играет со Смертью в шахматы."},{"id":"m_w179","title":"400 ударов","year":1959,"genres":["Драма","Авторское"],"age":"12+","ru":false,"desc":"Трудный парижский подросток ищет свободу в мире равнодушных взрослых."},{"id":"m_w180","title":"Сладкая жизнь","year":1960,"genres":["Драма","Комедия","Авторское"],"age":"16+","ru":false,"desc":"Семь ночей светского репортёра в блестящем и усталом Риме."},{"id":"m_w181","title":"Касабланка","year":1942,"genres":["Мелодрама","Драма","Военный"],"age":"12+","ru":false,"desc":"Владелец ночного клуба в Марокко встречает бывшую возлюбленную в разгар войны."},{"id":"m_w182","title":"Римские каникулы","year":1953,"genres":["Мелодрама","Комедия"],"age":"0+","ru":false,"desc":"Принцесса сбегает от протокола на один день и гуляет по Риму с репортёром."},{"id":"m_w183","title":"Завтрак у Тиффани","year":1961,"genres":["Мелодрама","Комедия","Драма"],"age":"12+","ru":false,"desc":"Обаятельная и эксцентричная Холли Голайтли ищет своё место в Нью-Йорке."},{"id":"m_w184","title":"Унесённые ветром","year":1939,"genres":["Драма","Мелодрама","Военный"],"age":"12+","ru":false,"desc":"История упрямой Скарлетт О’Хара на фоне Гражданской войны в США."},{"id":"m_w185","title":"Клуб «Завтрак»","year":1985,"genres":["Драма","Комедия"],"age":"16+","ru":false,"desc":"Пятеро непохожих школьников проводят субботу в наказании и перестают быть чужими."},{"id":"m_w186","title":"Маленькая мисс Счастье","year":2006,"genres":["Комедия","Драма"],"age":"16+","ru":false,"desc":"Чудаковатая семья на старом фургоне везёт младшую дочь на детский конкурс красоты."},{"id":"m_w187","title":"Смерть ей к лицу","year":1992,"genres":["Комедия","Фэнтези"],"age":"12+","ru":false,"desc":"Две заклятые соперницы выпивают эликсир вечной молодости с неожиданными последствиями."},{"id":"m_w188","title":"Шрек","year":2001,"genres":["Анимация","Комедия","Фэнтези"],"age":"6+","ru":false,"desc":"Ворчливый огр отправляется спасать принцессу, чтобы вернуть тишину на своё болото."},{"id":"m_w189","title":"Рататуй","year":2007,"genres":["Анимация","Комедия","Драма"],"age":"0+","ru":false,"desc":"Крысёнок с безупречным вкусом мечтает стать шеф-поваром в лучшем ресторане Парижа."},{"id":"m_w190","title":"Вверх","year":2009,"genres":["Анимация","Приключения","Драма"],"age":"0+","ru":false,"desc":"Пожилой вдовец привязывает к дому тысячи шаров и улетает навстречу давней мечте."},{"id":"m_w191","title":"Как приручить дракона","year":2010,"genres":["Анимация","Фэнтези","Приключения"],"age":"6+","ru":false,"desc":"Юный викинг подружился с самым загадочным драконом и изменил мир своего племени."},{"id":"m_w192","title":"Зверополис","year":2016,"genres":["Анимация","Детектив","Комедия"],"age":"6+","ru":false,"desc":"Крольчиха-полицейский и хитрый лис расследуют исчезновение хищников в мегаполисе."},{"id":"m_w193","title":"Душа","year":2020,"genres":["Анимация","Драма","Комедия"],"age":"6+","ru":false,"desc":"Школьный учитель музыки попадает в мир душ и заново понимает, ради чего стоит жить."},{"id":"m_w194","title":"Клаус","year":2019,"genres":["Анимация","Комедия","Драма"],"age":"6+","ru":false,"desc":"Избалованный почтальон в северном городке случайно запускает легенду о Рождестве."},{"id":"m_w195","title":"Принцесса Мононоке","year":1997,"genres":["Анимация","Фэнтези","Приключения"],"age":"12+","ru":false,"desc":"Принц ищет исцеление от проклятия и попадает в войну между людьми и духами леса."},{"id":"m_w196","title":"Мой сосед Тоторо","year":1988,"genres":["Анимация","Фэнтези"],"age":"0+","ru":false,"desc":"Две сестры переезжают в деревню и знакомятся с добрым хранителем леса."},{"id":"m_w197","title":"Твоё имя","year":2016,"genres":["Анимация","Мелодрама","Фэнтези"],"age":"12+","ru":false,"desc":"Двое подростков из разных городов Японии начинают загадочно меняться телами во сне."},{"id":"m_w198","title":"Могила светлячков","year":1988,"genres":["Анимация","Военный","Драма"],"age":"12+","ru":false,"desc":"Пронзительная история брата и маленькой сестры, пытающихся выжить в Японии в 1945 году."},{"id":"m_w199","title":"Укрась прощальное утро цветами обещания","year":2018,"genres":["Анимация","Фэнтези","Драма"],"age":"12+","ru":false,"desc":"Бессмертная девушка берёт на воспитание человеческого младенца и познаёт цену времени."},{"id":"m_w200","title":"Бесподобный мистер Фокс","year":2009,"genres":["Анимация","Комедия","Приключения"],"age":"12+","ru":false,"desc":"Лис-авантюрист решается на последнее дерзкое дело против троих злобных фермеров."},{"id":"m_w201","title":"Королевство полной луны","year":2012,"genres":["Комедия","Мелодрама","Драма"],"age":"12+","ru":false,"desc":"Двое влюблённых двенадцатилетних аутсайдеров сбегают из лагеря на острове."},{"id":"m_w202","title":"1917","year":2019,"genres":["Военный","Драма","Триллер"],"age":"16+","ru":false,"desc":"Двое британских солдат должны за один день пересечь линию фронта и спасти батальон."},{"id":"m_w203","title":"На Западном фронте без перемен","year":2022,"genres":["Военный","Драма"],"age":"18+","ru":false,"desc":"Юноши уходят добровольцами на Первую мировую и сталкиваются с бессмысленной мясорубкой."},{"id":"m_w204","title":"Дюнкерк","year":2017,"genres":["Военный","Драма","Триллер"],"age":"16+","ru":false,"desc":"Эвакуация сотен тысяч солдат с побережья Франции, рассказанная на суше, воде и в воздухе."},{"id":"m_w205","title":"По соображениям совести","year":2016,"genres":["Военный","Биография","Драма"],"age":"18+","ru":false,"desc":"Медик Десмонд Досс отказывается брать оружие в руки и спасает десятки раненых под огнём."},{"id":"m_w206","title":"Далласский клуб покупателей","year":2013,"genres":["Биография","Драма"],"age":"18+","ru":false,"desc":"Техасский электрик с тяжёлым диагнозом налаживает подпольный ввоз лекарств."},{"id":"m_w207","title":"12 лет рабства","year":2013,"genres":["Биография","Драма"],"age":"18+","ru":false,"desc":"Свободного скрипача похищают и продают в рабство на плантации американского Юга."},{"id":"m_w208","title":"Прислуга","year":2011,"genres":["Драма"],"age":"12+","ru":false,"desc":"Начинающая писательница в Миссисипи 60-х собирает честные истории чернокожих горничных."},{"id":"m_w209","title":"Скрытые фигуры","year":2016,"genres":["Биография","Драма"],"age":"12+","ru":false,"desc":"Три женщины-математика рассчитывают траектории первых космических полётов NASA."},{"id":"m_w210","title":"Дьявол носит Prada","year":2006,"genres":["Комедия","Драма"],"age":"16+","ru":false,"desc":"Выпускница журфака становится ассистенткой деспотичного главреда модного журнала."},{"id":"m_w211","title":"Стажёр","year":2015,"genres":["Комедия","Драма"],"age":"16+","ru":false,"desc":"Семидесятилетний вдовец устраивается стажёром в молодой интернет-стартап."},{"id":"m_w212","title":"Маленькие женщины","year":2019,"genres":["Драма","Мелодрама"],"age":"12+","ru":false,"desc":"История взросления четырёх сестёр Марч и их борьбы за право выбирать свою судьбу."},{"id":"m_w213","title":"Искупление","year":2007,"genres":["Драма","Мелодрама","Военный"],"age":"16+","ru":false,"desc":"Детская ложь разрушает судьбы двоих влюблённых накануне Второй мировой войны."},{"id":"m_w214","title":"Чтец","year":2008,"genres":["Драма","Мелодрама"],"age":"18+","ru":false,"desc":"Роман подростка и взрослой женщины в послевоенной Германии оборачивается судом спустя годы."},{"id":"m_w215","title":"Нефть / Мастер","year":2012,"genres":["Драма","Авторское"],"age":"18+","ru":false,"desc":"Сломленный ветеран попадает под влияние харизматичного лидера нового культа."},{"id":"m_w216","title":"Авиатор","year":2004,"genres":["Биография","Драма"],"age":"16+","ru":false,"desc":"Взлёт, одержимость небом и борьба с обсессиями миллиардера Говарда Хьюза."},{"id":"m_w217","title":"Банды Нью-Йорка","year":2002,"genres":["Криминал","Драма"],"age":"18+","ru":false,"desc":"Кровавая вражда уличных группировок в Нью-Йорке XIX века."},{"id":"m_w218","title":"Константин: Повелитель тьмы","year":2005,"genres":["Фэнтези","Триллер","Боевик"],"age":"16+","ru":false,"desc":"Экзорцист-одиночка расследует самоубийство, за которым стоит сговор сил ада."},{"id":"m_w219","title":"Сонная Лощина","year":1999,"genres":["Фэнтези","Детектив","Ужасы"],"age":"16+","ru":false,"desc":"Констебль из Нью-Йорка расследует серию загадочных убийств Всадника без головы."},{"id":"m_w220","title":"Эдвард Руки-ножницы","year":1990,"genres":["Фэнтези","Драма","Мелодрама"],"age":"12+","ru":false,"desc":"Сказка Тима Бёртона о необычном юноше с ножницами вместо рук в идеальном пригороде."},{"id":"m_r041","title":"Иваново детство","year":1962,"genres":["Военный","Драма","Авторское"],"age":"12+","ru":true,"desc":"Война глазами двенадцатилетнего разведчика, у которого отняли детство."},{"id":"m_r042","title":"Ностальгия","year":1983,"genres":["Драма","Авторское"],"age":"12+","ru":true,"desc":"Русский писатель путешествует по Италии, тоскуя по дому и смыслу."},{"id":"m_r043","title":"Жертвоприношение","year":1986,"genres":["Драма","Авторское"],"age":"16+","ru":true,"desc":"Последний фильм Тарковского о человеке, готовом отдать всё ради спасения мира."},{"id":"m_r044","title":"Восхождение","year":1976,"genres":["Военный","Драма","Авторское"],"age":"12+","ru":true,"desc":"Притча Ларисы Шепитько о выборе между предательством и совестью в партизанском плену."},{"id":"m_r045","title":"Проверка на дорогах","year":1971,"genres":["Военный","Драма"],"age":"12+","ru":true,"desc":"История бывшего пленного, пытающегося заслужить прощение и доверие в партизанском отряде."},{"id":"m_r046","title":"Двадцать дней без войны","year":1976,"genres":["Военный","Драма","Авторское"],"age":"12+","ru":true,"desc":"Фронтовой корреспондент проводит короткий отпуск в тыловом Ташкенте."},{"id":"m_r047","title":"Мой друг Иван Лапшин","year":1984,"genres":["Драма","Криминал","Авторское"],"age":"12+","ru":true,"desc":"Атмосферный портрет провинциального городка 1930-х годов Алексея Германа."},{"id":"m_r048","title":"Калина красная","year":1973,"genres":["Драма"],"age":"12+","ru":true,"desc":"Вышедший из тюрьмы Егор Прокудин пытается начать честную жизнь в деревне."},{"id":"m_r049","title":"Судьба человека","year":1959,"genres":["Военный","Драма"],"age":"12+","ru":true,"desc":"Потерявший всю семью солдат усыновляет беспризорного мальчика."},{"id":"m_r050","title":"Они сражались за Родину","year":1975,"genres":["Военный","Драма"],"age":"12+","ru":true,"desc":"Честный и суровый рассказ о четырёх днях отступления и обороны под Сталинградом."},{"id":"m_r051","title":"Офицеры","year":1971,"genres":["Военный","Драма"],"age":"6+","ru":true,"desc":"История дружбы, верности и долга двух офицеров сквозь десятилетия."},{"id":"m_r052","title":"Семнадцать мгновений весны","year":1973,"genres":["Военный","Детектив","Драма"],"age":"12+","ru":true,"desc":"Легендарная шпионская драма о последних неделях работы Штирлица в Берлине."},{"id":"m_r053","title":"Место встречи изменить нельзя","year":1979,"genres":["Криминал","Детектив","Драма"],"age":"12+","ru":true,"desc":"Жеглов и Шарапов выходят на след послевоенной банды «Чёрная кошка»."},{"id":"m_r054","title":"Берегись автомобиля","year":1966,"genres":["Комедия","Криминал","Драма"],"age":"12+","ru":true,"desc":"Страховой агент угоняет машины у жуликов, чтобы переводить деньги в детские дома."},{"id":"m_r055","title":"Гараж","year":1979,"genres":["Комедия","Драма"],"age":"12+","ru":true,"desc":"Ночное собрание гаражного кооператива превращается в беспощадный срез общества."},{"id":"m_r056","title":"Жестокий романс","year":1984,"genres":["Драма","Мелодрама"],"age":"12+","ru":true,"desc":"Экранизация «Бесприданницы» Островского о любви, тщеславии и цене человеческого достоинства."},{"id":"m_r057","title":"Вокзал для двоих","year":1982,"genres":["Мелодрама","Драма","Комедия"],"age":"12+","ru":true,"desc":"Случайная встреча пианиста и официантки на провинциальном вокзале меняет их судьбы."},{"id":"m_r058","title":"Покровские ворота","year":1982,"genres":["Комедия","Мелодрама"],"age":"6+","ru":true,"desc":"Ностальгическая история о жителях московской коммуналки 1950-х."},{"id":"m_r059","title":"Девчата","year":1961,"genres":["Комедия","Мелодрама"],"age":"0+","ru":true,"desc":"Бойкая повариха Тося приезжает в сибирский леспромхоз и покоряет первого парня посёлка."},{"id":"m_r060","title":"Джентльмены удачи","year":1971,"genres":["Комедия","Криминал"],"age":"6+","ru":true,"desc":"Заведующий детсадом выдаёт себя за грозного рецидивиста, чтобы найти украденный шлем."},{"id":"m_r061","title":"Кавказская пленница","year":1966,"genres":["Комедия","Приключения"],"age":"6+","ru":true,"desc":"Шурик в горах Кавказа невольно помогает похитить девушку, а затем бросается её спасать."},{"id":"m_r062","title":"12 стульев","year":1971,"genres":["Комедия","Приключения"],"age":"6+","ru":true,"desc":"Остап Бендер и Киса Воробьянинов охотятся за бриллиантами, спрятанными в гарнитуре."},{"id":"m_r063","title":"Белое солнце пустыни","year":1969,"genres":["Приключения","Боевик","Комедия"],"age":"16+","ru":true,"desc":"Красноармеец Сухов охраняет гарем беглого бандита Абдуллы на берегу Каспия."},{"id":"m_r064","title":"Свой среди чужих, чужой среди своих","year":1974,"genres":["Приключения","Боевик","Драма"],"age":"12+","ru":true,"desc":"Истерн Никиты Михалкова о похищенном золоте и проверке настоящей дружбы."},{"id":"m_r065","title":"Неоконченная пьеса для механического пианино","year":1977,"genres":["Драма","Комедия","Авторское"],"age":"12+","ru":true,"desc":"Чеховская атмосфера усадьбы, где каждый герой осознаёт несбывшуюся жизнь."},{"id":"m_r066","title":"Пять вечеров","year":1978,"genres":["Драма","Мелодрама"],"age":"12+","ru":true,"desc":"Двое бывших возлюбленных случайно встречаются спустя семнадцать лет разлуки."},{"id":"m_r067","title":"Утомлённые солнцем","year":1994,"genres":["Драма"],"age":"16+","ru":true,"desc":"Один летний день 1936 года на даче комдива Котова перед надвигающейся бедой."},{"id":"m_r068","title":"Вор","year":1997,"genres":["Драма","Криминал"],"age":"16+","ru":true,"desc":"Послевоенная история мальчика, влюблённого в харизматичного вора, заменившего ему отца."},{"id":"m_r069","title":"Сибирский цирюльник","year":1998,"genres":["Драма","Мелодрама","Приключения"],"age":"12+","ru":true,"desc":"История страстной любви юнкера и американской авантюристки в России конца XIX века."},{"id":"m_r070","title":"Остров","year":2006,"genres":["Драма","Авторское"],"age":"16+","ru":true,"desc":"Старец-истопник в северном монастыре всю жизнь замаливает тяжёлый грех военного прошлого."},{"id":"m_r071","title":"Царь","year":2009,"genres":["Драма","Биография"],"age":"16+","ru":true,"desc":"Противостояние Ивана Грозного и митрополита Филиппа в разгар опричнины."},{"id":"m_r072","title":"Как я провёл этим летом","year":2010,"genres":["Триллер","Драма","Авторское"],"age":"16+","ru":true,"desc":"Двое полярников на отдалённой арктической метеостанции оказываются в ловушке молчания."},{"id":"m_r073","title":"Коктебель","year":2003,"genres":["Драма","Авторское"],"age":"12+","ru":true,"desc":"Отец и маленький сын пешком добираются к морю через всю страну в надежде начать заново."},{"id":"m_r074","title":"Прогулка","year":2003,"genres":["Драма","Мелодрама"],"age":"12+","ru":true,"desc":"Полтора часа живой прогулки по летнему Петербургу в реальном времени."},{"id":"m_r075","title":"Питер FM","year":2006,"genres":["Мелодрама","Комедия"],"age":"12+","ru":true,"desc":"Случайно потерянный телефон связывает радиоведущую и молодого архитектора на перепутье."},{"id":"m_r076","title":"Шапито-шоу","year":2011,"genres":["Комедия","Драма","Авторское"],"age":"16+","ru":true,"desc":"Четыре переплетённые истории о любви, дружбе, уважении и сотрудничестве у моря."},{"id":"m_r077","title":"Изображая жертву / Юрьев день","year":2008,"genres":["Драма","Авторское"],"age":"16+","ru":true,"desc":"Знаменитая оперная певица приезжает в провинциальный городок, где бесследно исчезает её сын."},{"id":"m_r078","title":"Ученик","year":2016,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Школьник вступает в жёсткий идеологический конфликт с учительницей биологии."},{"id":"m_r079","title":"Лето","year":2018,"genres":["Биография","Драма","Авторское"],"age":"18+","ru":true,"desc":"Музыкальный Ленинград начала 80-х, молодой Виктор Цой и Майк Науменко."},{"id":"m_r080","title":"Капитан Волконогов бежал","year":2021,"genres":["Триллер","Драма","Авторское"],"age":"18+","ru":true,"desc":"Офицер НКВД в 1938 году пытается получить хотя бы одно прощение, чтобы спасти душу."},{"id":"m_r081","title":"Разжимая кулаки","year":2021,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Девушка в маленьком шахтёрском городке Северной Осетии мечтает вырваться из-под гиперопеки отца."},{"id":"m_r082","title":"Отпуск в сентябре","year":1979,"genres":["Драма","Авторское"],"age":"12+","ru":true,"desc":"Глубокая экранизация «Утиной охоты» с Олегом Далем о внутреннем кризисе человека."},{"id":"m_r083","title":"Полёты во сне и наяву","year":1982,"genres":["Драма","Авторское"],"age":"12+","ru":true,"desc":"Накануне сорокалетия герой Олега Янковского мечется между привычной жизнью и тоской."},{"id":"m_r084","title":"Зеркало для героя","year":1987,"genres":["Фантастика","Драма","Авторское"],"age":"12+","ru":true,"desc":"Двое современников попадают в петлю времени в шахтёрский посёлок 1949 года."},{"id":"m_r085","title":"Холодное лето пятьдесят третьего…","year":1987,"genres":["Драма","Криминал","Боевик"],"age":"16+","ru":true,"desc":"Двое политссыльных в глухой деревне вступают в бой с бандой амнистированных уголовников."},{"id":"m_r086","title":"Интердевочка","year":1989,"genres":["Драма"],"age":"18+","ru":true,"desc":"Медсестра из Ленинграда конца 80-х мечтает уехать за границу, но платит высокую цену."},{"id":"m_r087","title":"Маленькая Вера","year":1988,"genres":["Драма"],"age":"18+","ru":true,"desc":"Честный портрет рабочей семьи и отчаяния молодёжи эпохи перестройки."},{"id":"m_r088","title":"Чучело","year":1983,"genres":["Драма"],"age":"12+","ru":true,"desc":"Шестиклассница берёт на себя чужую вину и сталкивается с жестоким бойкотом класса."},{"id":"m_r089","title":"Вам и не снилось…","year":1980,"genres":["Мелодрама","Драма"],"age":"12+","ru":true,"desc":"Первая любовь школьников, против которой ополчились взрослые."},{"id":"m_r090","title":"Доживём до понедельника","year":1968,"genres":["Драма"],"age":"6+","ru":true,"desc":"Три дня из жизни обычной школы и учителя истории, ищущего честность."},{"id":"m_r091","title":"Белый Бим Чёрное ухо","year":1977,"genres":["Драма"],"age":"6+","ru":true,"desc":"Преданный сеттер ищет заболевшего хозяина, встречая на пути и доброту, и жестокость."},{"id":"m_r092","title":"Сто дней после детства","year":1975,"genres":["Драма","Мелодрама"],"age":"12+","ru":true,"desc":"Тонкая история первой влюблённости и взросления в летнем пионерлагере."},{"id":"m_r093","title":"Астенический синдром","year":1989,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Беспощадный диагноз уставшему обществу от Киры Муратовой."},{"id":"m_r094","title":"Настройщик","year":2004,"genres":["Криминал","Комедия","Авторское"],"age":"16+","ru":true,"desc":"Изящная афера бедного настройщика пианино против двух богатых одесских дам."},{"id":"m_r095","title":"Волчок","year":2009,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Тяжёлая история маленькой девочки, отчаянно любящей свою непутёвую мать."},{"id":"m_r096","title":"Жить (Сигарев)","year":2012,"genres":["Драма","Авторское"],"age":"18+","ru":true,"desc":"Три переплетённые истории о том, как люди пытаются пережить потерю близких."},{"id":"m_r097","title":"Страна ОЗ","year":2015,"genres":["Комедия","Авторское"],"age":"18+","ru":true,"desc":"Абсурдная и язвительная новогодняя одиссея по уральскому Екатеринбургу."},{"id":"m_r098","title":"Завод","year":2018,"genres":["Триллер","Драма","Криминал"],"age":"18+","ru":true,"desc":"Доведённые до отчаяния рабочие закрывающегося завода берут олигарха в заложники."},{"id":"m_r099","title":"Снегирь","year":2023,"genres":["Драма","Триллер"],"age":"16+","ru":true,"desc":"Двое практикантов на рыболовецком траулере сталкиваются с суровым экипажем и штормом."},{"id":"m_r100","title":"Мастер и Маргарита","year":2024,"genres":["Фэнтези","Драма","Мелодрама"],"age":"18+","ru":true,"desc":"Москва 1930-х: опальный писатель пишет роман о визите Воланда, а реальность сливается с текстом."}];
  const LS_HIDDEN_THEMES_KEY = "lt_hidden_builtin_themes_v1";

  // ---------- 1. DIRECT SYNC: RECURRING <-> TODAY PLAN ----------
  window.deleteRecurring = function(id) {
    const td = todayStr();
    SyncPolicy.noteDeleted(state, "recurring", id);
    (state.tasks || []).filter(t => t.date === td && t.recId === id && !t.done).forEach(t => SyncPolicy.noteDeleted(state, "tasks", t.id));
    state.recurring = (state.recurring || []).filter(x => x.id !== id);
    // Remove uncompleted today tasks linked to this recurring rule (keep past completed history intact)
    state.tasks = (state.tasks || []).filter(t => !(t.date === td && t.recId === id && !t.done));
    saveState();
    renderRecurringList();
    renderToday();
    renderProgressCalendar();
    showToast("Регулярное дело удалено из правил и сегодняшнего списка");
  };

  const _origSaveRecurringV8 = window.saveRecurring;
  window.saveRecurring = function() {
    const editId = document.getElementById("rec-edit-id").value;
    _origSaveRecurringV8();
    const td = todayStr();
    const dow = new Date().getDay();
    if (editId) {
      const rec = (state.recurring || []).find(r => String(r.id) === String(editId));
      if (rec) {
        const activeToday = Array.isArray(rec.days) && rec.days.includes(dow);
        if (!activeToday) {
          // Day of week removed -> remove uncompleted task from today
          state.tasks = (state.tasks || []).filter(t => !(t.date === td && String(t.recId) === String(rec.id) && !t.done));
        } else {
          // Sync name & points on uncompleted today task
          let found = false;
          (state.tasks || []).forEach(t => {
            if (t.date === td && String(t.recId) === String(rec.id)) {
              found = true;
              if (!t.done) { t.name = rec.name; t.pts = rec.pts; }
            }
          });
          if (!found) {
            state.tasks.push({ id: Date.now() + Math.random(), recId: rec.id, name: rec.name, pts: rec.pts, done: false, date: td, time: "", highEnergy: false, postpones: 0 });
          }
        }
      }
    } else {
      checkNewDayRollover();
    }
    saveState();
    renderRecurringList();
    renderToday();
    renderProgressCalendar();
  };

  // ---------- 2. MULTIPLE CUSTOM THEMES + LOCAL HIDE/RESTORE FOR BUILT-IN THEMES ----------
  function getHiddenBuiltins() {
    try {
      const raw = localStorage.getItem(LS_HIDDEN_THEMES_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return Array.isArray(state.hiddenBuiltinThemes) ? state.hiddenBuiltinThemes : [];
  }
  function setHiddenBuiltins(arr) {
    state.hiddenBuiltinThemes = arr;
    try { localStorage.setItem(LS_HIDDEN_THEMES_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function ensureCustomThemesArray() {
    if (!Array.isArray(state.customThemes)) state.customThemes = [];
    // Migrate legacy single state.customTheme if present and array empty
    if (state.customTheme && !state.customThemes.length && state.theme === "custom") {
      const id = "ct_legacy";
      state.customThemes.push({ id, name: "Моя тема", ...state.customTheme });
      state.theme = id;
    }
    return state.customThemes;
  }

  function _hexToRgbV8(hex) {
    const h = (hex || "#FAF9F6").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function _isLightHexV8(hex) {
    const { r, g, b } = _hexToRgbV8(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }
  function _applyVarsV8(cfg) {
    if (!cfg) return;
    const root = document.documentElement;
    const light = _isLightHexV8(cfg.bg);
    const shRgb = _hexToRgbV8(cfg.shift || cfg.btn);
    const btnLight = _isLightHexV8(cfg.btn);
    const txtRgb = _hexToRgbV8(cfg.text);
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
  function _clearVarsV8() {
    const root = document.documentElement;
    [
      "--bg-primary","--bg-glow","--bg-secondary","--bg-card","--bg-card-solid","--bg-input",
      "--nav-bg","--border-color","--border-strong","--accent-soft","--accent-main","--accent-btn",
      "--accent-btn-text","--pill-active-bg","--pill-active-text","--banner-bg","--text-primary",
      "--text-muted","--shift-bg","--shift-border","--shift-text"
    ].forEach(k => root.style.removeProperty(k));
  }

  const _origApplyThemeV8 = window.applyTheme;
  window.applyTheme = function(t) {
    const customs = ensureCustomThemesArray();
    const foundCustom = customs.find(c => c.id === t);
    if (foundCustom) {
      state.theme = foundCustom.id;
      state.customTheme = { bg: foundCustom.bg, card: foundCustom.card, input: foundCustom.input, btn: foundCustom.btn, shift: foundCustom.shift, text: foundCustom.text };
      document.documentElement.setAttribute("theme", "custom");
      _applyVarsV8(foundCustom);
      const nameInp = document.getElementById("cth-name");
      if (nameInp) nameInp.value = foundCustom.name || "";
      if (window.syncCustomThemeInputs) syncCustomThemeInputs();
      saveState();
      renderThemeGallery();
      return;
    }
    _clearVarsV8();
    _origApplyThemeV8(t);
  };

  window.renderThemeGallery = function() {
    const grid = document.getElementById("theme-gallery-grid");
    if (!grid) return;
    const hidden = new Set(getHiddenBuiltins());
    const customs = ensureCustomThemesArray();
    const visibleBuiltins = THEMES_META.filter(t => !hidden.has(t.id));

    const builtinCards = visibleBuiltins.map(t => `
      <div class="theme-preview-card ${state.theme === t.id ? "active" : ""}" style="position:relative; background:${t.bg}; color:${t.light ? '#2d251d' : '#f4f5f7'};" onclick="applyTheme('${t.id}')">
        <button type="button" onclick="event.stopPropagation(); hideBuiltinThemeLocal('${t.id}')" title="Скрыть на этом устройстве" style="position:absolute; top:6px; right:6px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
        <div style="display:flex; gap:5px; margin-bottom:7px;">
          <span style="width:16px; height:16px; border-radius:50%; background:${t.card}; border:1px solid rgba(128,128,128,0.35);"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${t.acc};"></span>
        </div>
        <div style="font-size:12.5px; font-weight:700; padding-right:18px;">${t.name}</div>
        <div style="font-size:10px; opacity:0.75; margin-top:2px;">${t.sub}</div>
      </div>
    `).join("");

    const customCards = customs.map(c => `
      <div class="theme-preview-card ${state.theme === c.id ? "active" : ""}" style="position:relative; background:${c.bg}; color:${c.text};" onclick="applyTheme('${c.id}')">
        <button type="button" onclick="event.stopPropagation(); deleteCustomThemeById('${c.id}')" title="Удалить свою тему" style="position:absolute; top:6px; right:6px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.25); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
        <div style="display:flex; gap:5px; margin-bottom:7px;">
          <span style="width:16px; height:16px; border-radius:50%; background:${c.card}; border:1px solid rgba(128,128,128,0.35);"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${c.btn};"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${c.shift};"></span>
        </div>
        <div style="font-size:12.5px; font-weight:700; padding-right:18px;">${escapeHtml(c.name)}</div>
        <div style="font-size:10px; opacity:0.75; margin-top:2px;">Своя тема</div>
      </div>
    `).join("");

    grid.innerHTML = builtinCards + customCards;

    const restWrap = document.getElementById("hidden-themes-restore-wrap");
    if (restWrap) {
      if (hidden.size > 0) {
        restWrap.innerHTML = `<button class="btn btn-ghost btn-pill" style="width:100%;" onclick="restoreHiddenBuiltinThemes()">Вернуть скрытые встроенные темы (${hidden.size})</button>`;
      } else {
        restWrap.innerHTML = "";
      }
    }
  };

  window.hideBuiltinThemeLocal = async function(id) {
    const hidden = new Set(getHiddenBuiltins());
    const customs = ensureCustomThemesArray();
    const totalLeft = THEMES_META.filter(t => !hidden.has(t.id)).length + customs.length;
    if (totalLeft <= 1) return uiAlert("Нельзя скрыть последнюю оставшуюся тему.");
    const meta = THEMES_META.find(t => t.id === id);
    if (!await uiConfirm(`Скрыть тему «${meta ? meta.name : id}» на этом устройстве? Её всегда можно будет вернуть кнопкой ниже.`)) return;
    hidden.add(id);
    setHiddenBuiltins([...hidden]);
    if (state.theme === id) {
      const nextB = THEMES_META.find(t => !hidden.has(t.id));
      applyTheme(nextB ? nextB.id : customs[0].id);
    } else {
      saveState();
      renderThemeGallery();
    }
  };

  window.restoreHiddenBuiltinThemes = function() {
    setHiddenBuiltins([]);
    saveState();
    renderThemeGallery();
    showToast("Все встроенные темы возвращены");
  };

  window.createAndApplyNamedTheme = function() {
    const customs = ensureCustomThemesArray();
    const rawName = (document.getElementById("cth-name")?.value || "").trim();
    const name = rawName || `Моя тема #${customs.length + 1}`;
    const cfg = {
      id: "ct_" + Date.now(),
      name,
      bg: document.getElementById("cth-bg").value,
      card: document.getElementById("cth-card").value,
      input: document.getElementById("cth-input").value,
      btn: document.getElementById("cth-btn").value,
      shift: document.getElementById("cth-shift").value,
      text: document.getElementById("cth-text").value
    };
    customs.push(cfg);
    document.getElementById("cth-name").value = "";
    applyTheme(cfg.id);
    showToast(`Тема «${name}» создана`);
  };

  window.saveAndApplyCustomTheme = function() {
    const customs = ensureCustomThemesArray();
    const cur = customs.find(c => c.id === state.theme);
    if (!cur) {
      createAndApplyNamedTheme();
      return;
    }
    const rawName = (document.getElementById("cth-name")?.value || "").trim();
    if (rawName) cur.name = rawName;
    cur.bg = document.getElementById("cth-bg").value;
    cur.card = document.getElementById("cth-card").value;
    cur.input = document.getElementById("cth-input").value;
    cur.btn = document.getElementById("cth-btn").value;
    cur.shift = document.getElementById("cth-shift").value;
    cur.text = document.getElementById("cth-text").value;
    applyTheme(cur.id);
    showToast(`Тема «${cur.name}» обновлена`);
  };

  window.deleteCustomThemeById = async function(id) {
    const customs = ensureCustomThemesArray();
    const target = customs.find(c => c.id === id);
    if (!target) return;
    if (!await uiConfirm(`Удалить свою тему «${target.name}»?`)) return;
    state.customThemes = customs.filter(c => c.id !== id);
    if (state.theme === id) {
      const hidden = new Set(getHiddenBuiltins());
      const fallback = THEMES_META.find(t => !hidden.has(t.id)) || THEMES_META[0];
      applyTheme(fallback.id);
    } else {
      saveState();
      renderThemeGallery();
    }
    showToast(`Тема «${target.name}» удалена`);
  };

  // ---------- 3. CURATED MOVIE RECOMMENDATIONS BY GENRE + RUSSIAN CINEMA ----------
  let activeMoviesSubTab = "list";
  let activeMovieRecGenre = "Все";
  const MV_GENRES = ["Все", "Драма", "Комедия", "Триллер", "Фантастика", "Криминал", "Детектив", "Приключения", "Боевик", "Анимация", "Мелодрама", "Военный", "Биография", "Фэнтези", "Ужасы", "Авторское"];

  window.switchMoviesSubTab = function(tab) {
    activeMoviesSubTab = tab;
    const tList = document.getElementById("mv-tab-list");
    const tRecs = document.getElementById("mv-tab-recs");
    const pList = document.getElementById("mv-pane-list");
    const pRecs = document.getElementById("mv-pane-recs");
    if (tList) tList.classList.toggle("active", tab === "list");
    if (tRecs) tRecs.classList.toggle("active", tab === "recs");
    if (pList) pList.style.display = tab === "list" ? "block" : "none";
    if (pRecs) pRecs.style.display = tab === "recs" ? "block" : "none";
    if (tab === "recs") renderMovieRecs();
    else renderMoviesList();
  };

  window.setMovieRecGenre = function(g) {
    activeMovieRecGenre = g;
    renderMovieRecs();
  };

  window.renderMovieRecs = function() {
    const pillsBox = document.getElementById("mv-rec-genre-pills");
    const listBox = document.getElementById("mv-recs-list");
    if (!pillsBox || !listBox) return;

    pillsBox.innerHTML = MV_GENRES.map(g => `
      <button class="seg-pill ${activeMovieRecGenre === g ? "active" : ""}" onclick="setMovieRecGenre('${g}')">${g}</button>
    `).join("");

    const ruOnly = !!document.getElementById("mv-rec-ru-only")?.checked;
    const q = (document.getElementById("mv-rec-search")?.value || "").trim().toLowerCase();
    const dismissed = new Set(Array.isArray(state.dismissedMovieRecs) ? state.dismissedMovieRecs : []);
    const existingTitles = new Set((state.movies || []).map(m => (m.title || "").trim().toLowerCase()));

    const filtered = CURATED_MOVIES.filter(m => {
      if (dismissed.has(m.id)) return false;
      if (existingTitles.has(m.title.toLowerCase())) return false;
      if (ruOnly && !m.ru) return false;
      if (!ruOnly && m.ru && activeMovieRecGenre !== "Авторское" && !q) return false;
      if (activeMovieRecGenre !== "Все" && !m.genres.includes(activeMovieRecGenre)) return false;
      if (q && !m.title.toLowerCase().includes(q) && !m.desc.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!filtered.length) {
      listBox.innerHTML = `
        <div class="sub-card" style="text-align:center; padding:16px; color:var(--text-muted); font-size:12px;">
          По выбранному фильтру рекомендаций больше нет.
          ${dismissed.size ? `<div style="margin-top:8px;"><button class="btn btn-ghost btn-pill" onclick="resetDismissedMovieRecs()">Вернуть скрытые (${dismissed.size})</button></div>` : ""}
        </div>`;
      return;
    }

    listBox.innerHTML = filtered.map(m => `
      <div class="sub-card" style="margin-bottom:8px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:4px;">
          <div style="font-weight:800; font-size:13.5px;">${escapeHtml(m.title)} <span style="font-weight:600; color:var(--text-muted); font-size:11.5px;">(${m.year})</span></div>
          <span class="tag-pill" style="flex-shrink:0; font-weight:700;">${m.age}</span>
        </div>
        <div style="display:flex; gap:4px; flex-wrap:wrap; margin-bottom:5px;">
          ${m.ru ? `<span class="tag-pill tag-green">Русское кино</span>` : ""}
          ${m.genres.map(g => `<span class="tag-pill">${g}</span>`).join("")}
        </div>
        <div style="font-size:11.5px; color:var(--text-muted); line-height:1.4; margin-bottom:8px;">${escapeHtml(m.desc)}</div>
        <div style="display:grid; grid-template-columns:1fr 1fr auto; gap:6px;">
          <button class="btn btn-sm" style="width:100%;" onclick="actOnMovieRec('${m.id}', 'want')">Хочу посмотреть</button>
          <button class="btn btn-ghost btn-sm" style="width:100%;" onclick="actOnMovieRec('${m.id}', 'watched')">Посмотрела</button>
          <button class="btn btn-danger btn-sm" onclick="actOnMovieRec('${m.id}', 'dismiss')" title="Скрыть навсегда">Не нравится</button>
        </div>
      </div>
    `).join("") + (dismissed.size ? `
      <div style="text-align:center; margin-top:10px;">
        <button class="btn btn-ghost btn-pill" onclick="resetDismissedMovieRecs()">Вернуть скрытые рекомендации (${dismissed.size})</button>
      </div>` : "");
  };

  window.actOnMovieRec = function(recId, action) {
    const m = CURATED_MOVIES.find(x => x.id === recId);
    if (!m) return;
    if (action === "dismiss") {
      if (!Array.isArray(state.dismissedMovieRecs)) state.dismissedMovieRecs = [];
      if (!state.dismissedMovieRecs.includes(recId)) state.dismissedMovieRecs.push(recId);
      saveState();
      renderMovieRecs();
      showToast(`«${m.title}» скрыт из рекомендаций`);
      return;
    }
    if (!Array.isArray(state.movies)) state.movies = [];
    const watched = action === "watched";
    state.movies.unshift({
      id: Date.now() + Math.random(),
      title: m.title,
      year: String(m.year || ""),
      status: watched ? "watched" : "want",
      watched,
      age: m.age || "",
      genres: [...(m.genres || [])],
      ru: !!m.ru,
      rating: "",
      note: ""
    });
    if (!Array.isArray(state.dismissedMovieRecs)) state.dismissedMovieRecs = [];
    if (!state.dismissedMovieRecs.includes(recId)) state.dismissedMovieRecs.push(recId);
    saveState();
    renderMoviesList();
    renderMovieRecs();
    showToast(watched ? `«${m.title}» добавлен как просмотренный` : `«${m.title}» добавлен в список «Хочу посмотреть»`);
  };

  window.resetDismissedMovieRecs = function() {
    state.dismissedMovieRecs = [];
    saveState();
    renderMovieRecs();
    showToast("Скрытые рекомендации возвращены");
  };

  // Ensure custom theme loads cleanly on startup
  const _origBootV8 = window.bootstrapApp;
  window.bootstrapApp = async function() {
    await _origBootV8();
    const customs = ensureCustomThemesArray();
    const activeCustom = customs.find(c => c.id === state.theme);
    if (activeCustom) {
      document.documentElement.setAttribute("theme", "custom");
      _applyVarsV8(activeCustom);
    }
    renderThemeGallery();
  };
})();

/**
 * Вход через Supabase и фоновая отправка состояния.
 * Решение pull/push и состав JSON делегирует SyncPolicy. Книги и медфайлы в облако не кладёт.
 */
// ===== EXTRACTED: v9-t2000-patch =====
// ==================== 23. V9: TREKER2000 (SUPABASE AUTH + SYNC, UPDATES, 320+ MOVIES, FOOD PORTIONS, PEDOMETER) ====================
(function() {
  const APP_VERSION = "2.10.5";
  const VERSION_JSON_URLS = [
    "https://raw.githubusercontent.com/sa-ksu/ADHDtracker/main/version.json",
    "https://raw.githubusercontent.com/sa-ksu/AHDHtracker/main/version.json"
  ];
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";

  let sbClient = null;
  let sbUser = null;
  let authMode = "login";
  let cloudSyncTimer = null;
  let isApplyingCloudState = false;

  // ---------- 1. SUPABASE INIT (PERSISTENT SESSION + AUTO REFRESH) ----------
  function initSupabaseClient() {
    if (sbClient) return sbClient;
    if (window.supabase && typeof window.supabase.createClient === "function") {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: window.localStorage
        }
      });
    }
    return sbClient;
  }

  function updateCloudAccountUI(statusMsg) {
    const emailEl = document.getElementById("cloud-user-email");
    const statusEl = document.getElementById("cloud-sync-status");
    const syncBtn = document.getElementById("btn-cloud-sync-now");
    const actBtn = document.getElementById("btn-cloud-auth-action");
    if (!emailEl || !actBtn) return;

    if (sbUser) {
      emailEl.textContent = sbUser.email || "Аккаунт подключён";
      if (statusEl) statusEl.textContent = statusMsg || "Синхронизация активна";
      if (syncBtn) syncBtn.style.display = "inline-flex";
      actBtn.textContent = "Выйти";
      actBtn.className = "btn btn-ghost btn-pill";
      actBtn.onclick = signOutCloud;
    } else {
      emailEl.textContent = "Локальный режим (без входа)";
      if (statusEl) statusEl.textContent = statusMsg || "Войди, чтобы данные сохранялись в облаке";
      if (syncBtn) syncBtn.style.display = "none";
      actBtn.textContent = "Войти";
      actBtn.className = "btn btn-pill";
      actBtn.onclick = () => openAuthModal("login");
    }
  }

  window.openAuthModal = function(mode = "login") {
    switchAuthTab(mode);
    const err = document.getElementById("auth-error-box");
    if (err) { err.style.display = "none"; err.textContent = ""; }
    openModal("modal-auth");
  };

  window.switchAuthTab = function(mode) {
    authMode = mode;
    const tL = document.getElementById("auth-tab-login");
    const tR = document.getElementById("auth-tab-register");
    const btn = document.getElementById("btn-auth-submit");
    const desc = document.getElementById("auth-desc");
    if (tL) tL.classList.toggle("active", mode === "login");
    if (tR) tR.classList.toggle("active", mode === "register");
    if (btn) btn.textContent = mode === "login" ? "Войти в аккаунт" : "Создать аккаунт";
    if (desc) desc.textContent = mode === "login"
      ? "Войди по почте и паролю, чтобы восстановить и синхронизировать данные на всех устройствах."
      : "Создай свой личный аккаунт — текущие локальные данные трекера автоматически перенесутся в облако.";
  };

  function showAuthError(msg) {
    const err = document.getElementById("auth-error-box");
    if (err) { err.textContent = msg; err.style.display = "block"; }
  }

  window.submitAuthForm = async function() {
    const sb = initSupabaseClient();
    if (!sb) return showAuthError("Нет подключения к облачному модулю (проверь интернет).");
    const email = (document.getElementById("auth-email")?.value || "").trim();
    const password = (document.getElementById("auth-password")?.value || "");
    if (!email || !email.includes("@")) return showAuthError("Введи корректный Email.");
    if (password.length < 6) return showAuthError("Пароль должен быть не короче 6 символов.");

    const btn = document.getElementById("btn-auth-submit");
    const oldTxt = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Подключаемся..."; }
    try {
      let res;
      if (authMode === "register") {
        res = await sb.auth.signUp({ email, password });
      } else {
        res = await sb.auth.signInWithPassword({ email, password });
      }
      if (res.error) {
        showAuthError(res.error.message || "Ошибка входа.");
      } else if (res.data && res.data.user) {
        sbUser = res.data.user;
        closeModal("modal-auth");
        updateCloudAccountUI("Синхронизация...");
        await syncCloudOnLogin();
        showToast(authMode === "register" ? "Аккаунт создан и синхронизирован" : "Вход выполнен");
      } else {
        showAuthError("Проверь почту для подтверждения или попробуй войти.");
      }
    } catch (e) {
      showAuthError("Ошибка сети. Проверь подключение к интернету.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = oldTxt; }
    }
  };

  window.sendPasswordReset = async function() {
    const sb = initSupabaseClient();
    if (!sb) return uiAlert("Нет подключения к сети.");
    const email = (document.getElementById("auth-email")?.value || "").trim() || await uiPrompt("Введи почту, на которую зарегистрирован аккаунт:", "", "Восстановление пароля");
    if (!email || !email.includes("@")) return uiAlert("Введи корректный Email.");
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email);
      if (error) return uiAlert("Ошибка: " + error.message);
      uiAlert("Письмо для сброса пароля отправлено на " + email + ". Проверь входящие и папку «Спам».");
    } catch (e) {
      uiAlert("Не удалось отправить письмо. Проверь интернет.");
    }
  };

  window.signOutCloud = async function() {
    if (!await uiConfirm("Выйти из облачного аккаунта на этом устройстве? Локальная копия останется в памяти.")) return;
    const sb = initSupabaseClient();
    if (sb) await sb.auth.signOut();
    sbUser = null;
    updateCloudAccountUI("Выход выполнен (локальный режим)");
    showToast("Выход из аккаунта выполнен");
  };

  function hasMeaningfulLocalData() {
    return SyncPolicy.hasMeaningfulLocalData(state);
  }

  function buildCloudStatePayload() {
    return SyncPolicy.sanitizeCloudPayload(state);
  }

  async function pushStateToCloud(silent = true) {
    if (!sbUser || !sbClient || isApplyingCloudState) return;
    try {
      const payload = buildCloudStatePayload();
      const { error } = await sbClient.from("user_states").upsert({
        user_id: sbUser.id,
        email: sbUser.email || "",
        state: payload,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
      if (!error) {
        updateCloudAccountUI("Сохранено в облаке: " + new Date().toLocaleTimeString().slice(0,5));
        if (!silent) showToast("Данные синхронизированы с облаком");
      } else {
        const msg = (error.message || "").toLowerCase().includes("jwt")
          ? "Сессия истекла — войди заново"
          : ("Ошибка записи: " + (error.message || error.code || "сбой"));
        updateCloudAccountUI(msg);
        if (!silent) showToast(msg);
      }
    } catch (e) {
      const em = (e && e.message) ? e.message : "нет сети";
      updateCloudAccountUI("Нет связи с облаком: " + em);
      if (!silent) showToast("Нет связи с облаком: " + em);
    }
  }

  async function syncCloudOnLogin() {
    if (!sbUser || !sbClient) return;
    try {
      const { data, error } = await sbClient.from("user_states").select("state, updated_at").eq("user_id", sbUser.id).maybeSingle();
      if (error) {
        updateCloudAccountUI("Ошибка облака: " + (error.message || error.code || "нет ответа"));
        return;
      }
      if (!data || !data.state) {
        // Cloud is empty! Safely preserve & upload existing local data (Section 7)
        if (hasMeaningfulLocalData()) {
          await pushStateToCloud(true);
          updateCloudAccountUI("Локальные данные перенесены в облако");
        } else {
          await pushStateToCloud(true);
        }
        return;
      }
      const cloudTs = data.updated_at ? new Date(data.updated_at).getTime() : 0;
      const localTs = (state && state._updatedAt) || 0;
      const cloudDecision = SyncPolicy.decide({
        cloudHasState: true,
        cloudTs: cloudTs,
        localTs: localTs,
        localHasData: hasMeaningfulLocalData()
      });
      if (cloudDecision === "pull") {
        isApplyingCloudState = true;
        const localBooks = Array.isArray(state.readerBooks) ? state.readerBooks : [];
        const localMedFiles = Array.isArray(state.medicalFiles) ? state.medicalFiles : [];
        state = mergeWithDefaults(data.state);
        if (localBooks.length && (!Array.isArray(state.readerBooks) || !state.readerBooks.length)) {
          state.readerBooks = localBooks;
        }
        if (localMedFiles.length && (!Array.isArray(state.medicalFiles) || !state.medicalFiles.length)) {
          state.medicalFiles = localMedFiles;
        }
        state._updatedAt = cloudTs || Date.now();
        applyTheme(state.theme);
        saveState();
        renderAll();
        isApplyingCloudState = false;
        updateCloudAccountUI("Загружено из облака");
      } else if (cloudDecision === "merge") {
        isApplyingCloudState = true;
        const merged = SyncPolicy.mergeStates(state, data.state, localTs, cloudTs);
        state = mergeWithDefaults(merged);
        if (Array.isArray(merged.readerBooks)) state.readerBooks = merged.readerBooks;
        if (Array.isArray(merged.medicalFiles)) state.medicalFiles = merged.medicalFiles;
        applyTheme(state.theme);
        renderAll();
        isApplyingCloudState = false;
        saveState();
        updateCloudAccountUI("Облако и это устройство сведены");
      } else {
        await pushStateToCloud(true);
      }
    } catch (e) {
      updateCloudAccountUI("Нет связи с облаком: " + ((e && e.message) || "проверь сеть"));
    }
  }

  window.syncCloudNow = async function(manual = false) {
    if (!sbUser) return openAuthModal("login");
    await syncCloudOnLogin();
    if (manual) await pushStateToCloud(false);
  };

  // Метка времени и отложенная отправка. Саму запись делает Persist.
  Persist.beforeSave(function () {
    if (state) state._updatedAt = Date.now();
  });
  Persist.afterSave(function () {
    if (sbUser && !isApplyingCloudState) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = setTimeout(() => pushStateToCloud(true), 2200);
    }
  });

  // ---------- 2. AUTO-UPDATE CHECKER (version.json ON GITHUB) ----------
  function compareSemver(a, b) {
    const pa = String(a || "0").split(".").map(Number);
    const pb = String(b || "0").split(".").map(Number);
    for (let i = 0; i < 3; i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d !== 0) return d;
    }
    return 0;
  }

  window.checkForAppUpdate = async function(manual = false) {
    const statusEl = document.getElementById("app-update-status");
    if (manual && statusEl) statusEl.textContent = "Проверяю...";
    let checked = false;
    for (const url of VERSION_JSON_URLS) {
      try {
        const res = await fetch(url + "?t=" + Date.now(), { cache: "no-store" });
        if (!res.ok) continue;
        const info = await res.json();
        checked = true;
        const dlUrl = (info && info.apkUrl) || "https://github.com/sa-ksu/ADHDtracker/releases/latest/download/Tracker2000-latest.apk";
        if (info && info.version && compareSemver(info.version, APP_VERSION) > 0) {
          const b = document.getElementById("app-update-banner");
          const t = document.getElementById("upd-banner-title");
          const n = document.getElementById("upd-banner-notes");
          const l = document.getElementById("upd-banner-link");
          if (t) t.textContent = `Доступно обновление v${info.version}`;
          if (n) n.textContent = info.notes || "Новая версия Трекер2000 готова к установке";
          if (l) l.href = dlUrl;
          if (b) b.classList.add("show");
          if (statusEl) statusEl.innerHTML = `Есть v${escapeHtml(info.version)} — <a href="${escapeHtml(dlUrl)}" target="_blank" rel="noopener" style="color:var(--accent-soft); font-weight:700;">скачать APK</a>`;
          if (manual) showToast(`Доступна версия v${info.version}`);
        } else {
          if (statusEl) statusEl.textContent = `Версия v${APP_VERSION} (актуальная)`;
          if (manual) showToast(`Установлена последняя версия v${APP_VERSION}`);
        }
        break;
      } catch (e) {}
    }
    if (!checked && manual) {
      if (statusEl) statusEl.textContent = `Версия v${APP_VERSION} (нет сети)`;
      showToast("Не удалось проверить обновления — проверь интернет");
    }
  };

  // ---------- 3. CALORIE CALCULATOR: REMEMBER DEFAULT PORTION GRAMS ----------
  function getSavedPortionGrams(foodName) {
    if (!foodName || !state || !state.foodDefaultGrams) return null;
    const key = foodName.trim().toLowerCase();
    const val = state.foodDefaultGrams[key];
    return (typeof val === "number" && val > 0) ? val : null;
  }
  function savePortionGrams(foodName, grams) {
    if (!foodName || !grams || grams <= 0) return;
    if (!state.foodDefaultGrams) state.foodDefaultGrams = {};
    state.foodDefaultGrams[foodName.trim().toLowerCase()] = Math.round(grams);
  }

  const _origOpenFoodItemV9 = window.openFoodItemEntry;
  window.openFoodItemEntry = function(matchIdx) {
    _origOpenFoodItemV9(matchIdx);
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const savedG = getSavedPortionGrams(name);
    if (savedG) {
      const gEl = document.getElementById("fm-grams");
      if (gEl) gEl.value = String(savedG);
      if (window.updateFoodCalcPreview) updateFoodCalcPreview();
    }
  };

  const _origCommitFoodV9 = window.commitFoodEntry;
  window.commitFoodEntry = function() {
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const grams = parseFloat(document.getElementById("fm-grams")?.value);
    if (name && !isNaN(grams) && grams > 0) {
      savePortionGrams(name, grams);
    }
    _origCommitFoodV9();
  };

  // ---------- 4. MOVIES OVERHAUL (310+ DB, GENRES/AGE/YEAR IN MY LIST, STRICT SORT, BATCH IMPORT) ----------
  const ALL_MV_GENRES = ["Драма","Комедия","Триллер","Фантастика","Криминал","Детектив","Приключения","Боевик","Анимация","Мелодрама","Военный","Биография","Фэнтези","Ужасы","Авторское"];
  let activeMyMovieGenre = "Все";
  let modalPickedGenres = new Set();

  // Retrieve full curated catalog (v8 140 + v9 170 = 310+)
  // Note: v8's CURATED_MOVIES is scoped inside v8 IIFE, so we combine cleanly by overriding renderMovieRecs & actOnMovieRec with our complete list!
  // Let's also keep the first 140 movies accessible by capturing them or storing full 310 directly?
  // Wait: let's inject EXTRA_MOVIES_V9 directly into v8's CURATED_MOVIES via string merge below!

  function renderMovieModalGenres() {
    const box = document.getElementById("mv-modal-genres");
    if (!box) return;
    box.innerHTML = ALL_MV_GENRES.map(g => `
      <span class="genre-chip ${modalPickedGenres.has(g) ? "active" : ""}" onclick="toggleMovieModalGenre('${g}')">${g}</span>
    `).join("");
  }
  window.toggleMovieModalGenre = function(g) {
    if (modalPickedGenres.has(g)) modalPickedGenres.delete(g);
    else modalPickedGenres.add(g);
    renderMovieModalGenres();
  };

  window.openMovieModal = function(editId = null) {
    document.getElementById("mv-edit-id").value = editId || "";
    modalPickedGenres = new Set();
    if (editId) {
      const m = (state.movies || []).find(x => String(x.id) === String(editId));
      if (!m) return;
      document.getElementById("mv-modal-title").textContent = "Редактировать фильм";
      document.getElementById("mv-title").value = m.title || "";
      document.getElementById("mv-year").value = m.year || "";
      document.getElementById("mv-status").value = m.watched ? "watched" : (m.status || "want");
      document.getElementById("mv-age").value = m.age || "";
      document.getElementById("mv-rating").value = m.rating || "";
      document.getElementById("mv-note").value = m.note || "";
      document.getElementById("mv-is-ru").checked = !!m.ru;
      (m.genres || []).forEach(g => modalPickedGenres.add(g));
    } else {
      document.getElementById("mv-modal-title").textContent = "Новый фильм или сериал";
      document.getElementById("mv-title").value = "";
      document.getElementById("mv-year").value = "";
      document.getElementById("mv-status").value = "want";
      document.getElementById("mv-age").value = "";
      document.getElementById("mv-rating").value = "";
      document.getElementById("mv-note").value = "";
      document.getElementById("mv-is-ru").checked = false;
    }
    renderMovieModalGenres();
    openModal("modal-movie");
  };

  window.saveMovieModal = function() {
    const editId = document.getElementById("mv-edit-id").value;
    const title = document.getElementById("mv-title").value.trim();
    if (!title) return uiAlert("Введи название фильма.");
    const year = document.getElementById("mv-year").value.trim();
    const status = document.getElementById("mv-status").value;
    const age = document.getElementById("mv-age").value;
    const rating = document.getElementById("mv-rating").value.trim();
    const note = document.getElementById("mv-note").value.trim();
    const ru = !!document.getElementById("mv-is-ru").checked;
    const genres = [...modalPickedGenres];
    const watched = status === "watched";
    if (!Array.isArray(state.movies)) state.movies = [];
    if (editId) {
      const m = state.movies.find(x => String(x.id) === String(editId));
      if (m) Object.assign(m, { title, year, status, watched, age, rating, note, genres, ru });
    } else {
      state.movies.unshift({ id: Date.now(), title, year, status, watched, age, rating, note, genres, ru });
    }
    saveState(); closeModal("modal-movie"); renderMoviesList();
    showToast("Фильм сохранён");
  };

  window.setMyMovieGenre = function(g) {
    activeMyMovieGenre = g;
    renderMoviesList();
  };

  function renderOneMovieRow(m) {
    const statusLabels = { want: "В планах", watching: "Смотрю", watched: "Просмотрено" };
    const st = m.watched ? "watched" : (m.status || "want");
    return `
      <div class="task-row">
        <div class="task-left" style="cursor:pointer;" onclick="toggleMovieWatched(${m.id})">
          <div class="chk ${m.watched ? 'done' : ''}">${m.watched ? '✓' : ''}</div>
          <div style="min-width:0;">
            <div class="task-name ${m.watched ? 'done' : ''}">${escapeHtml(m.title)}${m.year ? ` <span style="font-size:11px; color:var(--text-muted);">(${escapeHtml(String(m.year))})</span>` : ""}</div>
            <div class="task-meta">
              <span class="tag-pill">${statusLabels[st]}</span>
              ${m.age ? `<span class="tag-pill">${escapeHtml(m.age)}</span>` : ""}
              ${m.ru ? `<span class="tag-pill tag-green">Русское</span>` : ""}
              ${(m.genres || []).map(g => `<span class="tag-pill">${escapeHtml(g)}</span>`).join("")}
              ${m.rating ? `<span class="tag-pill">★ ${escapeHtml(m.rating)}/10</span>` : ""}
              ${m.note ? `<span>${escapeHtml(m.note)}</span>` : ""}
            </div>
          </div>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="openMovieModal(${m.id})">✎</button>
          <button class="mini-icon" onclick="deleteMovie(${m.id})">✕</button>
        </div>
      </div>`;
  }

  window.renderMoviesList = function() {
    const box = document.getElementById("movies-list");
    const pillsBox = document.getElementById("mv-my-genre-pills");
    if (!box) return;
    const all = state.movies || [];
    if (pillsBox) {
      const usedGenres = ["Все", ...ALL_MV_GENRES.filter(g => all.some(m => (m.genres || []).includes(g) || (m.note || "").includes(g)))];
      pillsBox.innerHTML = usedGenres.map(g => `<button class="seg-pill ${activeMyMovieGenre === g ? "active" : ""}" onclick="setMyMovieGenre('${g}')">${g}</button>`).join("");
    }
    const q = (document.getElementById("mv-my-search")?.value || "").trim().toLowerCase();
    const filtered = all.filter(m => {
      if (activeMyMovieGenre !== "Все") {
        const hasG = (m.genres || []).includes(activeMyMovieGenre) || (m.note || "").includes(activeMyMovieGenre);
        if (!hasG) return false;
      }
      if (q && !(m.title || "").toLowerCase().includes(q) && !(m.note || "").toLowerCase().includes(q)) return false;
      return true;
    });
    if (!filtered.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Фильмов по фильтру нет. Нажми «+ Фильм» или загляни в «Рекомендации».</div>`;
      return;
    }
    // Strict sorting: watching -> want -> watched!
    const watching = filtered.filter(m => !m.watched && m.status === "watching");
    const want = filtered.filter(m => !m.watched && m.status !== "watching");
    const watched = filtered.filter(m => m.watched || m.status === "watched");

    let out = "";
    const activePart = [...watching, ...want];
    if (activePart.length) {
      out += activePart.map(renderOneMovieRow).join("");
    }
    if (watched.length) {
      out += `<div class="mv-section-divider">Просмотрено (${watched.length})</div>`;
      out += watched.map(renderOneMovieRow).join("");
    }
    box.innerHTML = out;
  };

  window.openMovieImportModal = function() {
    document.getElementById("mvi-text").value = "";
    openModal("modal-movie-import");
  };

  function parseMoviesTextAndAdd(rawText, defStatus, defGenre) {
    if (!Array.isArray(state.movies)) state.movies = [];
    const trimmed = (rawText || "").trim();
    if (!trimmed) return 0;
    let added = 0;
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        const arr = Array.isArray(parsed) ? parsed : (parsed.movies || []);
        arr.forEach(item => {
          if (!item || !item.title) return;
          const st = item.status || defStatus;
          state.movies.unshift({
            id: Date.now() + Math.random(),
            title: String(item.title).trim(),
            year: item.year ? String(item.year) : "",
            status: st, watched: st === "watched" || !!item.watched,
            age: item.age || "", rating: item.rating || "", note: item.note || "",
            genres: Array.isArray(item.genres) && item.genres.length ? item.genres : (defGenre ? [defGenre] : []),
            ru: !!item.ru
          });
          added++;
        });
        return added;
      } catch (e) {}
    }
    trimmed.split(/\r?\n/).map(s => s.trim()).filter(Boolean).forEach(line => {
      const parts = line.split("|").map(p => p.trim());
      let titleRaw = parts[0] || "";
      let year = "";
      const ym = titleRaw.match(/\((\d{4})\)\s*$/);
      if (ym) { year = ym[1]; titleRaw = titleRaw.replace(/\(\d{4}\)\s*$/, "").trim(); }
      if (!titleRaw) return;
      const genres = parts[1] ? parts[1].split(/[,;]/).map(s => s.trim()).filter(Boolean) : (defGenre ? [defGenre] : []);
      const age = parts[2] || "";
      const note = parts[3] || "";
      state.movies.unshift({
        id: Date.now() + Math.random(),
        title: titleRaw, year, status: defStatus, watched: defStatus === "watched",
        age, rating: "", note, genres, ru: false
      });
      added++;
    });
    return added;
  }

  window.runMovieBatchImport = function() {
    const raw = document.getElementById("mvi-text").value;
    const defSt = document.getElementById("mvi-status").value;
    const defG = document.getElementById("mvi-def-genre").value;
    const cnt = parseMoviesTextAndAdd(raw, defSt, defG);
    if (!cnt) return uiAlert("Не удалось распознать ни одного фильма.");
    saveState(); closeModal("modal-movie-import"); renderMoviesList();
    showToast(`Импортировано фильмов: ${cnt}`);
  };

  window.importMoviesFromFile = function(input) {
    const file = input.files[0];
    if (!file) return;
    const defSt = document.getElementById("mvi-status").value;
    const defG = document.getElementById("mvi-def-genre").value;
    const reader = new FileReader();
    reader.onload = (e) => {
      const cnt = parseMoviesTextAndAdd(e.target.result, defSt, defG);
      if (!cnt) return uiAlert("Файл пуст или не распознан.");
      saveState(); closeModal("modal-movie-import"); renderMoviesList();
      showToast(`Загружено фильмов из файла: ${cnt}`);
    };
    reader.readAsText(file);
  };

  // (v9 sec 5 removed — replaced by NativeStepPlugin)

  // ---------- 6. BOOTSTRAP INTEGRATION ----------
  const _origBootV9 = window.bootstrapApp;
  window.bootstrapApp = async function() {
    await _origBootV9();
    const sb = initSupabaseClient();
    if (sb) {
      try {
        const { data } = await sb.auth.getSession();
        if (data && data.session && data.session.user) {
          sbUser = data.session.user;
          updateCloudAccountUI("Подключено");
          await syncCloudOnLogin();
        } else {
          updateCloudAccountUI();
          if (!state.onboardingCompleted && !sessionStorage.getItem("t2000_auth_prompted")) {
            sessionStorage.setItem("t2000_auth_prompted", "1");
            setTimeout(() => { openAuthModal("login"); }, 450);
          }
        }
        sb.auth.onAuthStateChange((event, session) => {
          sbUser = session && session.user ? session.user : null;
          updateCloudAccountUI();
        });
      } catch (e) {
        updateCloudAccountUI("Офлайн-режим");
      }
    }
    checkForAppUpdate(false);
  };
})();

/**
 * Живой шагомер, файлы книг, карточки русского словаря, закреп цитаты, сворачиваемые врачи и блок сбережений.
 */
// ===== EXTRACTED: v10-fixes-patch =====
// ==================== 24. V10: PEDOMETER LIVE COUNTER, BOOKS+FILES, SHUFFLED RU CARDS, DAILY/PINNED QUOTES, COLLAPSIBLE DOCTORS, FINANCE SAVINGS ====================
(function() {
  // ---------- 1. MOVIES: FLOAT-SAFE TOGGLE & DELETE ----------
  window.toggleMovieWatched = function(id) {
    const m = (state.movies || []).find(x => String(x.id) === String(id));
    if (m) {
      m.watched = !m.watched;
      m.status = m.watched ? "watched" : "want";
      saveState();
      renderMoviesList();
    }
  };
  window.deleteMovie = function(id) {
    SyncPolicy.noteDeleted(state, "movies", id);
    state.movies = (state.movies || []).filter(x => String(x.id) !== String(id));
    saveState();
    renderMoviesList();
  };

  // (v10 sec 2 removed — replaced by NativeStepPlugin)

  // ---------- 3. BOOKS LIST: ATTACH FILE DIRECTLY -> LIBRARY WITH USER'S TITLE ----------
  async function parseBookFileToChapters(file, customTitle) {
    if (typeof window.parseAnyBookFileV208 === "function") {
      const parsed = await window.parseAnyBookFileV208(file);
      if (parsed && Array.isArray(parsed.chapters) && parsed.chapters.length) {
        return parsed.chapters;
      }
    }
    const fname = file.name;
    const low = fname.toLowerCase();
    const baseTitle = customTitle || fname.replace(/\.(fb2\.zip|fb2|zip|epub|docx|rtf|txt|pdf|md|html)$/i, "");
    let chapters = [];
    if (low.endsWith(".fb2")) {
      const txt = await file.text();
      const parsed = parseFb2XmlToChapters(txt, baseTitle);
      chapters = parsed.chapters;
    } else if (low.endsWith(".zip") || low.endsWith(".epub") || low.endsWith(".docx")) {
      const buf = await file.arrayBuffer();
      const entries = await extractZipEntries(buf);
      if (low.endsWith(".docx")) {
        const docXml = entries.find(e => e.name.endsWith("word/document.xml"));
        if (docXml) {
          const xml = new TextDecoder("utf-8").decode(docXml.buffer);
          const doc = new DOMParser().parseFromString(xml, "text/xml");
          const paras = [...doc.querySelectorAll("p")].map(p => p.textContent.trim()).filter(Boolean).join("\n\n");
          chapters = splitPlainTextToChapters(paras);
        }
      } else if (low.endsWith(".epub")) {
        const htmlEntries = entries.filter(e => /\.(xhtml|html|htm)$/i.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
        chapters = htmlEntries.map((ent, idx) => {
          const hStr = new TextDecoder("utf-8").decode(ent.buffer);
          const doc = new DOMParser().parseFromString(hStr, "text/html");
          const hTitle = (doc.querySelector("h1,h2,title")?.textContent || `Глава ${idx + 1}`).trim();
          const bodyTxt = (doc.body?.innerText || doc.body?.textContent || "").trim();
          return { title: hTitle.slice(0, 60), text: bodyTxt, charOffset: 0 };
        }).filter(c => c.text.length > 40);
      } else {
        const fb2Ent = entries.find(e => e.name.toLowerCase().endsWith(".fb2"));
        if (fb2Ent) {
          const xml = new TextDecoder("utf-8").decode(fb2Ent.buffer);
          const parsed = parseFb2XmlToChapters(xml, baseTitle);
          chapters = parsed.chapters;
        }
      }
    } else if (low.endsWith(".rtf")) {
      const rtfRaw = await file.text();
      chapters = splitPlainTextToChapters(decodeRtfText(rtfRaw));
    } else if (low.endsWith(".pdf")) {
      const buf = await file.arrayBuffer();
      chapters = splitPlainTextToChapters(extractPdfTextBasic(buf));
    } else {
      const txt = await file.text();
      chapters = splitPlainTextToChapters(txt);
    }
    if (!chapters.length) chapters = [{ title: "Текст", text: "Не удалось извлечь текст из файла.", charOffset: 0 }];
    return chapters;
  }

  window.onBookModalFileSelected = function(input) {
    const file = input.files && input.files[0];
    const lbl = document.getElementById("bk-file-label");
    if (lbl) lbl.textContent = file ? `Выбран: ${file.name}` : "+ Выбрать файл (FB2, EPUB, DOCX, RTF, TXT, PDF)";
    const titleEl = document.getElementById("bk-title");
    if (file && titleEl && !titleEl.value.trim()) {
      titleEl.value = file.name.replace(/\.(fb2\.zip|fb2|zip|epub|docx|rtf|txt|pdf|md|html)$/i, "");
    }
  };

  const _origOpenBookModalV10 = window.openBookModal;
  window.openBookModal = function(editId = null) {
    _origOpenBookModalV10(editId);
    const inp = document.getElementById("bk-file-input");
    if (inp) inp.value = "";
    const lbl = document.getElementById("bk-file-label");
    if (lbl) {
      const existing = editId ? (state.books || []).find(x => String(x.id) === String(editId)) : null;
      const hasFile = existing && existing.readerBookId && (state.readerBooks || []).some(rb => String(rb.id) === String(existing.readerBookId));
      lbl.textContent = hasFile ? "Файл прикреплён (нажми, чтобы заменить)" : "+ Выбрать файл (FB2, EPUB, DOCX, RTF, TXT, PDF)";
    }
  };

  window.saveBook = async function() {
    const editId = document.getElementById("bk-edit-id").value;
    const shelf = document.getElementById("bk-shelf").value;
    const title = document.getElementById("bk-title").value.trim();
    const note = document.getElementById("bk-note").value.trim();
    const fileInput = document.getElementById("bk-file-input");
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (!title) return uiAlert("Введи название книги.");

    let bookObj = null;
    if (editId) {
      bookObj = state.books.find(x => String(x.id) === String(editId));
      if (bookObj) Object.assign(bookObj, { shelf, title, note });
    } else {
      bookObj = { id: Date.now(), shelf, title, note };
      state.books.unshift(bookObj);
    }

    if (file && bookObj) {
      try {
        const chapters = await parseBookFileToChapters(file, title);
        if (!Array.isArray(state.readerBooks)) state.readerBooks = [];
        const existingRb = bookObj.readerBookId
          ? state.readerBooks.find(rb => String(rb.id) === String(bookObj.readerBookId))
          : null;
        if (existingRb) {
          existingRb.title = title;
          existingRb.chapters = chapters;
          existingRb.lastChapterIdx = 0;
        } else {
          const rb = {
            id: Date.now() + 1,
            title,
            folderId: "unread",
            isRead: false,
            lastChapterIdx: 0,
            chapters,
            quotes: []
          };
          state.readerBooks.unshift(rb);
          bookObj.readerBookId = rb.id;
        }
        showToast(`Книга «${title}» добавлена в Библиотеку (${chapters.length} гл.)`);
      } catch (e) {
        uiAlert("Не удалось разобрать прикреплённый файл. Попробуй FB2, EPUB, DOCX или TXT.");
      }
    } else if (bookObj && bookObj.readerBookId) {
      const rb = (state.readerBooks || []).find(r => String(r.id) === String(bookObj.readerBookId));
      if (rb) rb.title = title;
    }

    if (fileInput) fileInput.value = "";
    saveState();
    closeModal("modal-book");
    renderBooks();
    if (typeof renderReaderLibrary === "function") renderReaderLibrary();
  };

  window.openLinkedReaderBook = function(readerBookId) {
    const rb = (state.readerBooks || []).find(r => String(r.id) === String(readerBookId));
    if (!rb) return uiAlert("Файл книги не найден в Библиотеке.");
    if (typeof switchStudyTab === "function") switchStudyTab("reader");
    openReaderBookDetail(rb.id);
  };

  window.renderBooks = function() {
    const list = (state.books || []).filter(b => b.shelf === activeBookShelf);
    const box = document.getElementById("books-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">На этой полке пока пусто. Нажми «+ Книга», можно сразу прикрепить файл.</div>`;
      return;
    }
    box.innerHTML = list.map(b => {
      const hasFile = b.readerBookId && (state.readerBooks || []).some(rb => String(rb.id) === String(b.readerBookId));
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:13px;">${escapeHtml(b.title)} ${hasFile ? '<span class="tag-pill tag-green">Файл</span>' : ''}</div>
            ${b.note ? `<div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${escapeHtml(b.note)}</div>` : ""}
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            ${hasFile ? `<button class="btn btn-pill" onclick="openLinkedReaderBook(${b.readerBookId})">Читать</button>` : ""}
            <button class="btn btn-ghost btn-pill" onclick="addBookToToday(${b.id})">В план</button>
            <button class="mini-icon" onclick="openBookModal(${b.id})">✎</button>
          </div>
        </div>`;
    }).join("");
  };

  // ---------- 4. RUSSIAN VOCAB CARDS: TRUE SHUFFLED DECK ----------
  let ruShuffledDeck = [];
  let ruDeckCursor = 0;

  function rebuildRuDeck(avoidIdx = -1) {
    const n = (state.ruVocab || []).length;
    ruShuffledDeck = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ruShuffledDeck[i], ruShuffledDeck[j]] = [ruShuffledDeck[j], ruShuffledDeck[i]];
    }
    if (n > 1 && ruShuffledDeck[0] === avoidIdx) {
      [ruShuffledDeck[0], ruShuffledDeck[n - 1]] = [ruShuffledDeck[n - 1], ruShuffledDeck[0]];
    }
    ruDeckCursor = 0;
  }

  window.renderRuCard = function() {
    const list = state.ruVocab || [];
    if (!list.length) return;
    if (ruShuffledDeck.length !== list.length || ruDeckCursor >= ruShuffledDeck.length) {
      rebuildRuDeck(ruShuffledDeck[ruDeckCursor - 1] ?? -1);
    }
    const idx = ruShuffledDeck[ruDeckCursor];
    const item = list[idx];
    if (!item) return;
    document.getElementById("ru-front").textContent = item.w;
    document.getElementById("ru-back").textContent = item.d;
    document.getElementById("ru-back").style.opacity = "0";
  };

  window.answerRuCard = function() {
    ruDeckCursor++;
    renderRuCard();
  };

  // ---------- 5. QUOTE OF THE DAY: DAILY AUTO-ROTATION + SELECT FROM LIST + PIN/UNPIN ----------
  function updateQuotePinUI() {
    const btn = document.getElementById("btn-quote-pin");
    if (!btn) return;
    const pinned = !!state.quotePinned;
    btn.style.background = pinned ? "var(--pill-active-bg)" : "";
    btn.style.color = pinned ? "var(--pill-active-text)" : "";
    btn.title = pinned ? "Цитата закреплена (нажми, чтобы открепить)" : "Закрепить цитату на каждый день";
  }

  window.toggleQuotePin = function(forceVal = null) {
    state.quotePinned = forceVal !== null ? !!forceVal : !state.quotePinned;
    state.quoteDate = todayStr();
    saveState();
    updateQuotePinUI();
    if (document.getElementById("modal-quotes")?.classList.contains("show")) renderQuotesModalList();
    showToast(state.quotePinned ? "Цитата закреплена" : "Цитата откреплена (будет меняться каждый день)");
  };

  window.selectQuoteFromList = function(idx, pin = false) {
    if (!state.quotes || !state.quotes[idx]) return;
    state.quoteIdx = idx;
    state.quoteDate = todayStr();
    if (pin) state.quotePinned = true;
    saveState();
    renderQuote();
    renderQuotesModalList();
    showToast(pin ? "Цитата выбрана и закреплена" : "Цитата выбрана на сегодня");
  };

  window.renderQuote = function() {
    if (!state.quotes || !state.quotes.length) return;
    const td = todayStr();
    if (!state.quotePinned && state.quoteDate !== td) {
      if (state.quotes.length > 1) {
        let nextIdx = state.quoteIdx || 0;
        let guard = 0;
        while (nextIdx === state.quoteIdx && guard < 10) {
          nextIdx = Math.floor(Math.random() * state.quotes.length);
          guard++;
        }
        state.quoteIdx = nextIdx;
      } else {
        state.quoteIdx = 0;
      }
      state.quoteDate = td;
      saveState();
    }
    if (state.quoteIdx >= state.quotes.length) state.quoteIdx = 0;
    const el = document.getElementById("quote-card-text");
    if (el) el.textContent = state.quotes[state.quoteIdx];
    updateQuotePinUI();
  };

  window.nextQuote = function(forceRandom = true) {
    if (!state.quotes || !state.quotes.length) return;
    if (state.quotes.length === 1) state.quoteIdx = 0;
    else if (forceRandom) {
      let nextIdx = state.quoteIdx;
      while (nextIdx === state.quoteIdx) nextIdx = Math.floor(Math.random() * state.quotes.length);
      state.quoteIdx = nextIdx;
    } else {
      state.quoteIdx = (state.quoteIdx + 1) % state.quotes.length;
    }
    state.quoteDate = todayStr();
    saveState();
    renderQuote();
  };

  window.renderQuotesModalList = function() {
    document.getElementById("quotes-modal-cnt").textContent = state.quotes.length;
    document.getElementById("quotes-full-list").innerHTML = state.quotes.map((q, i) => {
      const isCur = i === state.quoteIdx;
      const isPinnedCur = isCur && !!state.quotePinned;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; ${isCur ? 'border-color:var(--accent-soft);' : ''}">
          <div style="font-size:12px; line-height:1.4; flex:1; cursor:pointer;" onclick="selectQuoteFromList(${i}, false)">
            ${isPinnedCur ? '<span class="tag-pill tag-green" style="margin-right:4px;">Закреплена</span>' : isCur ? '<span class="tag-pill" style="margin-right:4px;">Сегодня</span>' : ''}
            ${escapeHtml(q)}
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button class="mini-icon" onclick="${isPinnedCur ? 'toggleQuotePin(false)' : `selectQuoteFromList(${i}, true)`}" title="${isPinnedCur ? 'Открепить' : 'Выбрать и закрепить'}" style="${isPinnedCur ? 'background:var(--pill-active-bg); color:var(--pill-active-text);' : ''}">📌</button>
            <button class="mini-icon" onclick="editQuote(${i})">✎</button>
            <button class="mini-icon" onclick="deleteQuote(${i})">✕</button>
          </div>
        </div>`;
    }).join("");
  };

  // ---------- 6. INDIVIDUAL COLLAPSIBLE DOCTORS ----------
  const expandedDoctorIds = new Set();

  window.toggleDoctorCard = function(docId) {
    const key = String(docId);
    if (expandedDoctorIds.has(key)) expandedDoctorIds.delete(key);
    else expandedDoctorIds.add(key);
    const el = document.getElementById("doc-card-" + key);
    if (el) el.classList.toggle("acc-collapsed", !expandedDoctorIds.has(key));
  };

  const _origRenderDocsV10 = window.renderDoctorsAndMeds;
  window.renderDoctorsAndMeds = function() {
    _origRenderDocsV10();
    const listBox = document.getElementById("doctors-list");
    if (!listBox || !Array.isArray(state.doctors)) return;
    const cards = [...listBox.children];
    state.doctors.forEach((d, idx) => {
      const card = cards[idx];
      if (!card) return;
      const key = String(d.id);
      card.id = "doc-card-" + key;
      const isExpanded = expandedDoctorIds.has(key);
      if (!isExpanded) card.classList.add("acc-collapsed");

      // Compute progress count
      let total = 0, done = 0;
      (d.groups || []).forEach(g => {
        if (g.items && g.items.length) {
          g.items.forEach(it => { total++; if (it.done) done++; });
        } else {
          total++; if (g.done) done++;
        }
      });

      const firstHeader = card.firstElementChild;
      if (!firstHeader) return;
      const restNodes = [...card.children].slice(1);
      const bodyWrap = document.createElement("div");
      bodyWrap.className = "acc-body";
      restNodes.forEach(n => bodyWrap.appendChild(n));
      card.appendChild(bodyWrap);

      firstHeader.style.cursor = "pointer";
      firstHeader.style.marginBottom = "0";
      firstHeader.onclick = (e) => {
        if (e.target.closest("button")) return;
        toggleDoctorCard(d.id);
      };
      const titleEl = firstHeader.querySelector("strong");
      if (titleEl) {
        titleEl.innerHTML = `${escapeHtml(d.name)} <span class="tag-pill" style="margin-left:4px; font-weight:600;">${done}/${total}</span> <span style="font-size:11px; color:var(--text-muted);">▾</span>`;
      }
    });
  };

  // ---------- 7. FINANCE: SAVINGS -> HISTORY, MONTHLY ANALYTICS + SAVINGS + FULL HISTORY BUTTON ----------
  window.openSavingsFocus = function() {
    openFinTypeHistory("invest");
  };

  const _origRenderFinV10 = window.renderFinance;
  window.renderFinance = function() {
    _origRenderFinV10();
    const chartBox = document.getElementById("fin-chart-bars");
    if (!chartBox) return;
    const y = finViewDate.getFullYear(), m = finViewDate.getMonth();
    const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
    const monthExp = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const monthInv = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && (t.type === "transfer" || t.cat === "Сбережения" || t.cat === "Инвестиции")).reduce((s, t) => s + t.amount, 0);
    const monthInc = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && t.type === "income").reduce((s, t) => s + t.amount, 0);
    const invPct = monthInc > 0 ? Math.min(100, Math.round((monthInv / monthInc) * 100)) : (monthInv > 0 ? 100 : 0);

    const savingsBlock = `
      <div style="margin-top:12px; padding-top:10px; border-top:1px dashed var(--border-color);">
        <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700; color:var(--info); cursor:pointer;" onclick="openFinTypeHistory('invest')">
          <span>Сбережения за месяц ▸</span>
          <span>${monthInv.toLocaleString("ru-RU")} ₽${monthInc > 0 ? ` (${invPct}% от дохода)` : ""}</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${invPct}%; background:var(--info);"></div></div>
        <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:4px;">
          <span>Доходы: +${monthInc.toLocaleString("ru-RU")} ₽</span>
          <span>Расходы: −${monthExp.toLocaleString("ru-RU")} ₽</span>
        </div>
        <button class="btn btn-ghost btn-sm" style="width:100%; margin-top:10px;" onclick="openFinTypeHistory('all')">Общая история (доходы, расходы, сбережения)</button>
      </div>`;
    chartBox.insertAdjacentHTML("beforeend", savingsBlock);
  };
})();

/**
 * Пауза шагомера, калории и дистанция, график 7/30 дней и помощник, который смотрит на время суток.
 */
// ===== EXTRACTED: v11-pedometer-helpers-patch =====
// ==================== 25. V11: FULL PEDOMETER + PAUSE + STATS + SVG PIN + TIME-AWARE HELPERS ====================
(function() {
  const PIN_SVG_INLINE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';

  // ---------- 1. QUOTE MODAL: REPLACE RED PIN EMOJI WITH CLEAN SVG ----------
  const _origRenderQuotesModalV11 = window.renderQuotesModalList;
  window.renderQuotesModalList = function() {
    _origRenderQuotesModalV11();
    const box = document.getElementById("quotes-full-list");
    if (box) {
      box.innerHTML = box.innerHTML.replace(/📌/g, PIN_SVG_INLINE);
    }
  };

  // ---------- 2. FULL PEDOMETER WITH PAUSE, CALORIES, DISTANCE, 7/30D STATS & DIAGNOSTICS ----------
  let pedChartRange = 7;
  let pedDiagState = {
    pluginName: "не найден (браузер/веб)",
    permStatus: "не запрашивалось",
    lastRaw: null,
    lastEventTime: null,
    lastError: ""
  };
  let pedListenerBound = false;
  let pedPermRequestedV11 = false;

  function getPedPlugin() {
    if (!window.Capacitor || !window.Capacitor.Plugins) return null;
    const P = window.Capacitor.Plugins;
    if (P.CapacitorPedometer) { pedDiagState.pluginName = "CapacitorPedometer"; return P.CapacitorPedometer; }
    if (P.Pedometer) { pedDiagState.pluginName = "Pedometer"; return P.Pedometer; }
    pedDiagState.pluginName = "плагин не зарегистрирован (" + Object.keys(P).join(", ") + ")";
    return null;
  }

  function updatePedPauseButtonsUI() {
    const paused = !!(state && state.body && state.body.pedPaused);
    const qBtn = document.getElementById("btn-steps-quick-pause");
    if (qBtn) {
      qBtn.textContent = paused ? "На паузе" : "Пауза";
      qBtn.style.borderColor = paused ? "var(--danger)" : "";
      qBtn.style.color = paused ? "var(--danger)" : "";
    }
    const banner = document.getElementById("ped-pause-banner");
    const title = document.getElementById("ped-status-title");
    const sub = document.getElementById("ped-status-sub");
    const mBtn = document.getElementById("btn-ped-toggle-pause");
    if (banner) banner.classList.toggle("paused", paused);
    if (title) title.textContent = paused ? "Шагомер на паузе" : "Шагомер активен";
    if (sub) sub.textContent = paused ? "Тряска и поездки в машине игнорируются" : "Поставь на паузу в машине или при тряске";
    if (mBtn) mBtn.textContent = paused ? "Включить" : "Пауза";
  }

  window.togglePedometerPause = function() {
    if (!state || !state.body) return;
    state.body.pedPaused = !state.body.pedPaused;
    if (!state.body.pedPaused && typeof pedDiagState.lastRaw === "number") {
      // Resuming: anchor baseline to current raw hardware count so steps accumulated during pause are NOT added!
      state.body.pedBaseDate = todayStr();
      state.body.pedBaseRaw = pedDiagState.lastRaw;
      state.body.pedLastRaw = pedDiagState.lastRaw;
      state.body.pedDayOffset = state.body.steps || 0;
    }
    saveState();
    updatePedPauseButtonsUI();
    showToast(state.body.pedPaused ? "Шагомер поставлен на паузу" : "Шагомер снова считает шаги");
  };

  function handleHardwareStepsV11(rawCount) {
    if (typeof rawCount !== "number" || isNaN(rawCount) || rawCount < 0) return;
    pedDiagState.lastRaw = rawCount;
    pedDiagState.lastEventTime = new Date().toLocaleTimeString().slice(0, 8);
    if (!state || !state.body) return;
    const td = todayStr();

    // If paused, just track raw value so resume has a clean baseline
    if (state.body.pedPaused) {
      state.body.pedLastRaw = rawCount;
      renderPedometerDiag();
      return;
    }

    if (state.body.pedBaseDate !== td) {
      state.body.pedBaseDate = td;
      state.body.pedBaseRaw = rawCount;
      state.body.pedLastRaw = rawCount;
      state.body.pedDayOffset = state.body.stepsDate === td ? (state.body.steps || 0) : 0;
      state.body.stepsDate = td;
      if (!state.body.stepsLog) state.body.stepsLog = {};
      saveState();
      renderPedometerDiag();
      return;
    }

    const lastRaw = typeof state.body.pedLastRaw === "number" ? state.body.pedLastRaw : rawCount;
    if (rawCount < lastRaw) {
      state.body.pedDayOffset = state.body.steps || 0;
      state.body.pedBaseRaw = rawCount;
    }
    state.body.pedLastRaw = rawCount;
    const baseRaw = typeof state.body.pedBaseRaw === "number" ? state.body.pedBaseRaw : rawCount;
    const dayOffset = typeof state.body.pedDayOffset === "number" ? state.body.pedDayOffset : 0;
    const computedToday = Math.max(0, Math.round(dayOffset + (rawCount - baseRaw)));

    if (computedToday > (state.body.steps || 0) || state.body.stepsDate !== td) {
      state.body.steps = computedToday;
      state.body.stepsDate = td;
      if (!state.body.stepsLog) state.body.stepsLog = {};
      state.body.stepsLog[td] = computedToday;
      const earnedBlocks = Math.floor(computedToday / 1000);
      const targetPts = formatPts(earnedBlocks * 1.5);
      const already = state.body.stepsPtsClaimed || 0;
      if (targetPts > already) {
        const delta = formatPts(targetPts - already);
        state.body.stepsPtsClaimed = targetPts;
        earnAction(delta, `Шагомер: ${computedToday} шагов`);
      } else {
        saveState();
        if (typeof renderBody === "function") renderBody();
      }
      if (document.getElementById("modal-pedometer")?.classList.contains("show")) {
        renderPedometerModal();
      }
    } else {
      renderPedometerDiag();
    }
  }

  window.syncNativeSteps = async function() {
    const ped = getPedPlugin();
    if (!ped) { renderPedometerDiag(); return; }
    try {
      // checkPermissions removed to avoid Android 15 native crash
      if (!pedPermRequestedV11 && typeof ped.requestPermissions === "function") {
        pedPermRequestedV11 = true;
        try {
          const req = await ped.requestPermissions();
          pedDiagState.permStatus = JSON.stringify(req);
        } catch (pe) { pedDiagState.lastError = String(pe); }
      }
      if (!pedListenerBound) {
        pedListenerBound = true;
        if (typeof ped.addListener === "function") {
          try {
            ped.addListener("measurement", (data) => {
              if (data && typeof data.numberOfSteps === "number") handleHardwareStepsV11(data.numberOfSteps);
              else if (data && typeof data.steps === "number") handleHardwareStepsV11(data.steps);
            });
          } catch (le) { pedDiagState.lastError = String(le); }
        }
        if (typeof ped.startMeasurementUpdates === "function") {
          try { await ped.startMeasurementUpdates(); } catch (se) { pedDiagState.lastError = String(se); }
        }
      }
      if (typeof ped.getMeasurement === "function") {
        const m = await ped.getMeasurement();
        if (m && typeof m.numberOfSteps === "number") handleHardwareStepsV11(m.numberOfSteps);
      } else if (typeof ped.getStepCount === "function") {
        const m = await ped.getStepCount();
        if (m && typeof m.steps === "number") handleHardwareStepsV11(m.steps);
      }
    } catch (e) {
      pedDiagState.lastError = String(e);
    }
    renderPedometerDiag();
  };

  window.restartPedometerSensor = async function() {
    pedPermRequestedV11 = false;
    pedListenerBound = false;
    pedDiagState.lastError = "";
    await syncNativeSteps();
    showToast("Датчик шагомера проверен");
  };

  function renderPedometerDiag() {
    const el = document.getElementById("ped-diag-text");
    if (!el) return;
    const rawStr = pedDiagState.lastRaw !== null ? `${pedDiagState.lastRaw} (в ${pedDiagState.lastEventTime})` : "нет данных (нужна ходьба 10+ шагов)";
    el.innerHTML = `Плагин: <b>${escapeHtml(pedDiagState.pluginName)}</b><br>Права: ${escapeHtml(pedDiagState.permStatus)}<br>Сырой датчик: ${escapeHtml(rawStr)}${pedDiagState.lastError ? `<br><span style="color:var(--danger);">Ошибка: ${escapeHtml(pedDiagState.lastError)}</span>` : ""}`;
  }

  window.setPedChartRange = function(days) {
    pedChartRange = days;
    document.getElementById("ped-range-7")?.classList.toggle("active", days === 7);
    document.getElementById("ped-range-30")?.classList.toggle("active", days === 30);
    renderPedometerModal();
  };

  window.openPedometerModal = function() {
    const dEl = document.getElementById("ped-man-date");
    const vEl = document.getElementById("ped-man-val");
    if (dEl) dEl.value = todayStr();
    if (vEl) vEl.value = "";
    renderPedometerModal();
    openModal("modal-pedometer");
  };

  window.renderPedometerModal = function() {
    if (!state || !state.body) return;
    updatePedPauseButtonsUI();
    const td = todayStr();
    const todaySteps = state.body.stepsDate === td ? (state.body.steps || 0) : ((state.body.stepsLog && state.body.stepsLog[td]) || 0);
    const weightKg = parseFloat(state.body.weight) || 62;
    const heightCm = parseFloat(state.profile && state.profile.height) || 168;
    const strideM = (heightCm * 0.415) / 100;
    const km = (todaySteps * strideM) / 1000;
    const kcal = Math.round(todaySteps * 0.04 * (weightKg / 65));

    const elToday = document.getElementById("ped-today-val");
    const elKcal = document.getElementById("ped-kcal-val");
    const elKm = document.getElementById("ped-km-val");
    if (elToday) elToday.textContent = todaySteps.toLocaleString("ru-RU");
    if (elKcal) elKcal.textContent = `${kcal} ккал`;
    if (elKm) elKm.textContent = `${km.toFixed(2)} км`;

    const log = state.body.stepsLog || {};
    function calcPeriod(n) {
      let sum = 0, activeDays = 0;
      const pts = [];
      for (let i = n - 1; i >= 0; i--) {
        const ds = addDaysToStr(td, -i);
        const v = ds === td ? Math.max(todaySteps, log[ds] || 0) : (log[ds] || 0);
        sum += v;
        if (v > 0) activeDays++;
        pts.push({ ds, v });
      }
      return { sum, avg: Math.round(sum / n), pts };
    }

    const w7 = calcPeriod(7);
    const w30 = calcPeriod(30);
    const wEl = document.getElementById("ped-week-summary");
    const mEl = document.getElementById("ped-month-summary");
    if (wEl) wEl.textContent = `${w7.sum.toLocaleString("ru-RU")} (ср. ${w7.avg.toLocaleString("ru-RU")})`;
    if (mEl) mEl.textContent = `${w30.sum.toLocaleString("ru-RU")} (ср. ${w30.avg.toLocaleString("ru-RU")})`;

    const svg = document.getElementById("ped-modal-chart");
    if (svg) {
      const data = pedChartRange === 30 ? w30.pts : w7.pts;
      const maxV = Math.max(3000, ...data.map(x => x.v));
      const W = 320, H = 90, padB = 18, padT = 8;
      const barW = Math.max(4, Math.floor((W - 16) / data.length) - (data.length > 10 ? 2 : 8));
      const stepX = (W - 16) / data.length;
      svg.innerHTML = data.map((it, idx) => {
        const bh = Math.max(3, Math.round(((H - padB - padT) * it.v) / maxV));
        const x = Math.round(8 + idx * stepX + (stepX - barW) / 2);
        const y = H - padB - bh;
        const showLbl = data.length <= 7 || idx % 5 === 0 || idx === data.length - 1;
        return `
          <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="${data.length > 10 ? 2 : 4}" fill="${it.ds === td ? 'var(--accent-btn)' : 'var(--accent-soft)'}" opacity="${it.v > 0 ? 0.92 : 0.25}"></rect>
          ${showLbl ? `<text x="${x + barW/2}" y="${H - 4}" text-anchor="middle" font-size="8.5" fill="var(--text-muted)">${it.ds.slice(8)}</text>` : ''}
        `;
      }).join("");
    }
    renderPedometerDiag();
  };

  window.applyManualSteps = function(mode) {
    const ds = document.getElementById("ped-man-date")?.value || todayStr();
    const val = parseInt(document.getElementById("ped-man-val")?.value, 10);
    if (isNaN(val) || val < 0) return uiAlert("Введи корректное число шагов.");
    if (!state.body.stepsLog) state.body.stepsLog = {};
    const prev = ds === todayStr() ? (state.body.steps || 0) : (state.body.stepsLog[ds] || 0);
    const next = mode === "add" ? prev + val : val;
    state.body.stepsLog[ds] = next;
    if (ds === todayStr()) {
      state.body.steps = next;
      state.body.stepsDate = ds;
      // Anchor pedometer offset so hardware sensor doesn't overwrite manual entry
      if (typeof pedDiagState.lastRaw === "number") {
        state.body.pedBaseDate = ds;
        state.body.pedBaseRaw = pedDiagState.lastRaw;
        state.body.pedDayOffset = next;
      }
      const earnedBlocks = Math.floor(next / 1000);
      const targetPts = formatPts(earnedBlocks * 1.5);
      const already = state.body.stepsPtsClaimed || 0;
      if (targetPts > already) {
        const delta = formatPts(targetPts - already);
        state.body.stepsPtsClaimed = targetPts;
        earnAction(delta, `Шаги: ${next}`);
      }
    }
    saveState();
    if (typeof renderBody === "function") renderBody();
    renderPedometerModal();
    document.getElementById("ped-man-val").value = "";
    showToast(`Шаги за ${ds}: ${next.toLocaleString("ru-RU")}`);
  };

  const _origRenderBodyV11 = window.renderBody;
  window.renderBody = function() {
    _origRenderBodyV11();
    updatePedPauseButtonsUI();
  };

  // ---------- 3. TIME-AWARE, MEDICATION & DOCTOR AWARE HELPERS (ALFRED & OTHERS) ----------
  window.buildContextualHelperPhrase = function() {
    const now = new Date();
    const hr = now.getHours();
    const minsNow = hr * 60 + now.getMinutes();
    const td = todayStr();

    // 1. Time-of-day greeting
    let greet = "Добрый день";
    if (hr >= 6 && hr < 12) greet = "Доброе утро";
    else if (hr >= 18 && hr < 23) greet = "Добрый вечер";
    else if (hr >= 23 || hr < 6) greet = "Уже поздно";

    // 2. Priority check: due / overdue medication today
    const dueMedTasks = (state.tasks || []).filter(t => !t.done && t.date === td && (t.isMed || t.cat === "Лекарства" || (t.title || "").toLowerCase().includes("приём:")));
    if (dueMedTasks.length) {
      const overdue = dueMedTasks.find(t => {
        if (!t.time) return true;
        const [mh, mm] = t.time.split(":").map(Number);
        return (mh * 60 + (mm || 0)) <= minsNow + 30;
      });
      if (overdue) {
        return `${greet}. Напоминаю про лекарство: «${overdue.title}»${overdue.time ? ` (${overdue.time})` : ""}. Не забудь отметить приём.`;
      }
    }

    // 3. Open doctor items / appointments
    const openDocs = (state.doctors || []).filter(d => (d.groups || []).some(g => (g.items && g.items.length) ? g.items.some(i => !i.done) : !g.done));
    const openTasks = (state.tasks || []).filter(t => !t.done && (!t.date || t.date === td) && !t.isMed);

    // 4. Late night: gentle wind-down
    if (hr >= 23 || hr < 6) {
      if (openTasks.length) return `${greet}. Осталось дел: ${openTasks.length}, но сейчас лучше отдохнуть — перенесём на утро.`;
      return `${greet}. На сегодня всё закрыто, пора отдыхать.`;
    }

    // 5. Morning (06:00 - 11:59)
    if (hr >= 6 && hr < 12) {
      if (openTasks.length) {
        const first = openTasks[0].title;
        return `${greet}! На сегодня запланировано дел: ${openTasks.length}. Можно начать с «${first}».`;
      }
      if (openDocs.length) {
        return `${greet}! Список дел пока пуст, но есть незакрытые пункты у врача: ${openDocs[0].name}.`;
      }
      return `${greet}! План на сегодня пока свободен — добавь пару главных задач на день.`;
    }

    // 6. Evening (18:00 - 22:59)
    if (hr >= 18 && hr < 23) {
      if (openTasks.length) {
        return `${greet}. До конца дня осталось ${openTasks.length} дел(а), например «${openTasks[0].title}». Закроем хотя бы одно?`;
      }
      return `${greet}. Все сегодняшние дела закрыты — отличный результат, можно спокойно выдохнуть.`;
    }

    // 7. Daytime (12:00 - 17:59)
    if (openTasks.length) {
      return `${greet}. В плане на сегодня ещё ${openTasks.length} дел(а). Следующее по списку: «${openTasks[0].title}».`;
    }
    if (openDocs.length) {
      return `${greet}. Основные дела сделаны. Напоминаю, что у врача «${openDocs[0].name}» ещё есть открытые пункты.`;
    }
    return `${greet}. На сегодня всё выполнено, идём строго по графику.`;
  };
})();

/**
 * Мост Capacitor: шагомер, файлы и «поделиться», плюс полоска прогресса калорий.
 */
// ===== EXTRACTED: v12-native-bridge-patch =====
// ==================== 26. V12: CAPACITOR 7 REGISTERPLUGIN (PEDOMETER + FILESYSTEM + SHARE) & CALORIE PROGRESS BAR ====================
(function() {
  // ---------- 1. HELPER TO GET CAPACITOR 7 NATIVE PLUGINS WITHOUT BUNDLER ----------
  const _registeredPlugins = {};
  function getCapPlugin(name) {
    if (!window.Capacitor) return null;
    if (window.Capacitor.Plugins && window.Capacitor.Plugins[name]) {
      return window.Capacitor.Plugins[name];
    }
    if (_registeredPlugins[name]) return _registeredPlugins[name];
    if (typeof window.Capacitor.registerPlugin === "function") {
      try {
        const p = window.Capacitor.registerPlugin(name);
        if (p) {
          _registeredPlugins[name] = p;
          return p;
        }
      } catch (e) {}
    }
    return null;
  }

  function isNativeAndroid() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  // (v12 sec 2 removed — replaced by NativeStepPlugin)

  // ---------- 3. NATIVE ANDROID JSON EXPORT & SHARE (FILESYSTEM + SHARE) ----------
  async function saveOrShareFileNative(fileName, textContent, shareTitle) {
    if (isNativeAndroid()) {
      const Filesystem = getCapPlugin("Filesystem");
      const Share = getCapPlugin("Share");
      if (Filesystem) {
        // First try writing to Documents so it stays on device, then offer Share sheet from Cache
        let savedPath = "";
        try {
          await Filesystem.writeFile({
            path: fileName,
            data: textContent,
            directory: "DOCUMENTS",
            encoding: "utf8"
          });
          savedPath = "Документы/" + fileName;
        } catch (docErr) {}

        if (Share) {
          try {
            const cacheRes = await Filesystem.writeFile({
              path: fileName,
              data: textContent,
              directory: "CACHE",
              encoding: "utf8"
            });
            const fileUri = cacheRes && cacheRes.uri ? cacheRes.uri : null;
            if (fileUri) {
              await Share.share({
                title: shareTitle || fileName,
                text: savedPath ? `Сохранено в ${savedPath}` : fileName,
                url: fileUri,
                dialogTitle: shareTitle || "Сохранить или отправить файл"
              });
              if (savedPath) showToast(`Копия сохранена в ${savedPath}`);
              return true;
            }
          } catch (shErr) {}
        }

        if (savedPath) {
          showToast(`Файл сохранён в ${savedPath}`);
          return true;
        }
      }
    }

    // Browser / fallback
    try {
      const blob = new Blob([textContent], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
      showToast(`Файл ${fileName} скачан`);
      return true;
    } catch (e) {
      uiAlert("Не удалось сохранить файл: " + (e && e.message ? e.message : String(e)));
      return false;
    }
  }

  window.exportBackup = async function() {
    state.lastBackupDate = todayStr();
    saveState();
    updateBackupStatusUI();
    const fileName = `tracker2000_backup_${todayStr()}.json`;
    const jsonStr = JSON.stringify(state, null, 2);
    await saveOrShareFileNative(fileName, jsonStr, "Резервная копия Трекер2000");
  };

  window.shareBackupToGoogleDrive = async function() {
    state.lastBackupDate = todayStr();
    saveState();
    updateBackupStatusUI();
    const fileName = `tracker2000_backup_${todayStr()}.json`;
    const jsonStr = JSON.stringify(state, null, 2);
    if (!isNativeAndroid()) {
      try {
        const file = new File([jsonStr], fileName, { type: "application/json" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Резервная копия Трекер2000" });
          return;
        }
      } catch (e) {}
    }
    await saveOrShareFileNative(fileName, jsonStr, "Поделиться копией Трекер2000");
  };

  // ---------- 4. CALORIE PROGRESS BAR (REPLACING INTERACTIVE RANGE SLIDER) ----------
  function updateTodayKcalBarV12() {
    const bar = document.getElementById("kcal-day-bar");
    if (!bar || typeof getKbzhuTargets !== "function") return;
    const td = todayStr();
    const tgt = getKbzhuTargets(td);
    const list = (state.foodLog || []).filter(e => e.date === td);
    const eatenK = list.reduce((s, it) => s + (it.kcal || 0), 0);
    const targetK = Math.max(1, tgt.targetKcal || 1500);
    const pct = Math.min(100, Math.max(0, Math.round((eatenK / targetK) * 100)));
    bar.style.width = pct + "%";
    bar.style.background = eatenK > targetK * 1.05
      ? "var(--danger)"
      : "linear-gradient(90deg, var(--accent-btn), var(--accent-mid))";
  }

  if (typeof window.renderTodayKcalWidget === "function") {
    const _origKcalW = window.renderTodayKcalWidget;
    window.renderTodayKcalWidget = function() {
      _origKcalW();
      updateTodayKcalBarV12();
    };
  }
  TodayScreen.after(updateTodayKcalBarV12);
  setTimeout(updateTodayKcalBarV12, 300);
})();

/**
 * Счёт шагов через свой Java-плагин NativeStep, без стороннего педометра.
 */
// ===== EXTRACTED: v13-native-step-patch =====
// ==================== 27. V13: DIRECT JAVA NATIVE STEP COUNTER PLUGIN (NO 3RD-PARTY PEDOMETER) ====================
(function() {
  let nativeStepListenerBound = false;
  let nativeStepPollTimer = null;
  const diag = {
    found: false,
    hasSensor: null,
    sensorType: "не проверено",
    permGranted: null,
    listening: false,
    lastRaw: null,
    lastTime: null,
    lastError: ""
  };

  function getNativeStep() {
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeStep) {
      return window.Capacitor.Plugins.NativeStep;
    }
    return null;
  }

  function renderNativeDiag() {
    const el = document.getElementById("ped-diag-text");
    if (!el) return;
    const sensorStr = diag.hasSensor === false
      ? "датчик шагов отсутствует на устройстве"
      : diag.sensorType;
    const permStr = diag.permGranted === true
      ? "выдано"
      : (diag.permGranted === false ? "не выдано" : "не проверено");
    const stateStr = diag.listening ? "слушает" : "остановлен";
    const rawStr = diag.lastRaw !== null
      ? `${diag.lastRaw} (в ${diag.lastTime})`
      : "ожидание шагов (пройди 10+ шагов)";
    el.innerHTML =
      `Модуль: <b>${diag.found ? "NativeStep (встроенный Android)" : "не найден (браузер)"}</b><br>` +
      `Датчик: ${escapeHtml(sensorStr)} · Права: ${escapeHtml(permStr)} · Статус: ${escapeHtml(stateStr)}<br>` +
      `Сырой датчик: ${escapeHtml(rawStr)}` +
      (diag.lastError ? `<br><span style="color:var(--danger);">Ошибка: ${escapeHtml(diag.lastError)}</span>` : "");
  }

  function applyDirectSteps(rawCount, sensorType) {
    if (typeof rawCount !== "number" || isNaN(rawCount) || rawCount < 0) return;
    diag.lastRaw = rawCount;
    diag.lastTime = new Date().toLocaleTimeString().slice(0, 8);
    if (sensorType) diag.sensorType = sensorType;
    if (!state || !state.body) { renderNativeDiag(); return; }
    const td = todayStr();

    if (state.body.pedPaused) {
      state.body.pedLastRaw = rawCount;
      renderNativeDiag();
      return;
    }

    if (state.body.pedBaseDate !== td) {
      state.body.pedBaseDate = td;
      state.body.pedBaseRaw = rawCount;
      state.body.pedLastRaw = rawCount;
      state.body.pedDayOffset = state.body.stepsDate === td ? (state.body.steps || 0) : 0;
      state.body.stepsDate = td;
      if (!state.body.stepsLog) state.body.stepsLog = {};
      saveState();
      renderNativeDiag();
      return;
    }

    const lastRaw = typeof state.body.pedLastRaw === "number" ? state.body.pedLastRaw : rawCount;
    if (rawCount < lastRaw) {
      state.body.pedDayOffset = state.body.steps || 0;
      state.body.pedBaseRaw = rawCount;
    }
    state.body.pedLastRaw = rawCount;
    const baseRaw = typeof state.body.pedBaseRaw === "number" ? state.body.pedBaseRaw : rawCount;
    const dayOffset = typeof state.body.pedDayOffset === "number" ? state.body.pedDayOffset : 0;
    const computedToday = Math.max(0, Math.round(dayOffset + (rawCount - baseRaw)));

    if (computedToday > (state.body.steps || 0) || state.body.stepsDate !== td) {
      state.body.steps = computedToday;
      state.body.stepsDate = td;
      if (!state.body.stepsLog) state.body.stepsLog = {};
      state.body.stepsLog[td] = computedToday;
      const earnedBlocks = Math.floor(computedToday / 1000);
      const targetPts = formatPts(earnedBlocks * 1.5);
      const already = state.body.stepsPtsClaimed || 0;
      if (targetPts > already) {
        const delta = formatPts(targetPts - already);
        state.body.stepsPtsClaimed = targetPts;
        earnAction(delta, `Шагомер: ${computedToday} шагов`);
      } else {
        saveState();
        if (typeof renderBody === "function") renderBody();
      }
      if (document.getElementById("modal-pedometer")?.classList.contains("show")) {
        renderPedometerModal();
      }
    }
    renderNativeDiag();
  }

  window.syncNativeSteps = async function(interactive = false) {
    const ns = getNativeStep();
    diag.found = !!ns;
    if (!ns) { renderNativeDiag(); return; }
    try {
      if (!nativeStepListenerBound && typeof ns.addListener === "function") {
        nativeStepListenerBound = true;
        await ns.addListener("stepUpdate", (data) => {
          if (data && typeof data.steps === "number") {
            applyDirectSteps(data.steps, data.sensorType);
          }
        });
      }
      const st = await ns.getStatus();
      if (st) {
        diag.hasSensor = !!st.hasSensor;
        diag.sensorType = st.sensorType || "unknown";
        diag.permGranted = !!st.permissionGranted;
        diag.listening = !!st.listening;
        if (typeof st.steps === "number" && st.steps > 0) {
          applyDirectSteps(st.steps, st.sensorType);
        }
      }
      if (interactive || (diag.permGranted && !diag.listening)) {
        const res = await ns.start();
        if (res) {
          diag.hasSensor = !!res.hasSensor;
          diag.sensorType = res.sensorType || diag.sensorType;
          diag.permGranted = !!res.permissionGranted;
          diag.listening = !!res.started;
          if (typeof res.steps === "number" && res.steps > 0) {
            applyDirectSteps(res.steps, res.sensorType);
          }
        }
      }
      diag.lastError = "";
    } catch (e) {
      diag.lastError = e && e.message ? e.message : String(e);
    }
    renderNativeDiag();
  };

  window.restartPedometerSensor = async function() {
    diag.lastError = "";
    await window.syncNativeSteps(true);
    showToast(diag.listening ? "Шагомер Android запущен" : "Проверь статус датчика внизу");
  };

  const _origRenderPedModalV13 = window.renderPedometerModal;
  window.renderPedometerModal = function() {
    if (typeof _origRenderPedModalV13 === "function") _origRenderPedModalV13();
    renderNativeDiag();
  };

  // Soft auto-connect after boot (only starts listener if permission is already granted)
  setTimeout(() => {
    window.syncNativeSteps(false);
    if (!nativeStepPollTimer) {
      nativeStepPollTimer = setInterval(() => {
        if (document.visibilityState === "visible") window.syncNativeSteps(false);
      }, 15000);
    }
  }, 1500);
})();

/**
 * Карточка шагов за 7 дней, заметки вуза, редактор тем, подписи сейфа, вкладки профиля и фикс зарплаты за смены.
 */
// ===== EXTRACTED: v14-ux-polish-patch =====
// ==================== 28. V14: STEPS CARD 7D, VUZ NOTES SAVE, THEME EDITOR, VAULT LABELS, PROFILE TABS, SHIFT SALARY FIX ====================
(function() {
  // ---------- 1. STEPS CARD: LAST 7 CALENDAR DAYS, REAL AVG, FIXED POINTS BADGE, CLEAR OLD MANUAL ----------
  function renderStepsCardV14() {
    if (!state || !state.body) return;
    const b = state.body;
    const td = todayStr();
    const todaySteps = b.stepsDate === td ? (b.steps || 0) : ((b.stepsLog && b.stepsLog[td]) || 0);
    const log = b.stepsLog || {};
    const legacy = state.stepsHistory || {};

    const pts7 = [];
    let sum7 = 0;
    for (let i = 6; i >= 0; i--) {
      const ds = addDaysToStr(td, -i);
      let v = 0;
      if (ds === td) {
        v = Math.max(todaySteps, log[ds] || 0);
      } else if (typeof log[ds] === "number") {
        v = log[ds];
      } else if (typeof legacy[ds] === "number") {
        v = legacy[ds];
      }
      sum7 += v;
      pts7.push([ds, v]);
    }
    const avg7 = Math.round(sum7 / 7);

    const disp = document.getElementById("steps-display");
    if (disp) disp.textContent = `${todaySteps.toLocaleString("ru-RU")} шагов`;

    const badge = document.getElementById("steps-points-badge");
    if (badge) badge.textContent = `+${formatPts(b.stepsPtsClaimed || 0)} б.`;

    const avgLbl = document.getElementById("steps-avg-label");
    if (avgLbl) avgLbl.textContent = `Среднее за 7 дн.: ${avg7.toLocaleString("ru-RU")} шаг. · 15 б. за 10 000`;

    const svg = document.getElementById("steps-chart");
    if (svg) {
      const maxS = Math.max(4000, ...pts7.map(x => x[1]));
      const W = 320, stepX = (W - 24) / 7, bw = 24;
      svg.innerHTML = pts7.map(([ds, cnt], i) => {
        const x = Math.round(12 + i * stepX + (stepX - bw) / 2);
        const bh = cnt > 0 ? Math.max(5, Math.round((cnt / maxS) * 40)) : 4;
        const y = 46 - bh;
        const fill = ds === td ? "var(--accent-btn)" : "var(--accent-main)";
        const op = cnt > 0 ? 0.92 : 0.22;
        return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${fill}" opacity="${op}"/>
                <text x="${x + bw/2}" y="60" text-anchor="middle" fill="var(--text-muted)" font-size="9">${ds.slice(5)}</text>`;
      }).join("");
    }
  }

  const _origRenderBodyV14 = window.renderBody;
  window.renderBody = function() {
    if (typeof _origRenderBodyV14 === "function") _origRenderBodyV14();
    renderStepsCardV14();
  };

  window.clearOldManualSteps = async function() {
    if (!await uiConfirm("Удалить старые ручные записи шагов за прошлые дни? Сегодняшние шаги с датчика сохранятся.")) return;
    const td = todayStr();
    const curToday = state.body.stepsDate === td ? (state.body.steps || 0) : 0;
    state.stepsHistory = {};
    state.body.stepsLog = curToday > 0 ? { [td]: curToday } : {};
    saveState();
    renderBody();
    if (typeof renderPedometerModal === "function") renderPedometerModal();
    showToast("Старые ручные записи шагов очищены");
  };

  // ---------- 2. VUZ: CLEAN SAVED NOTE VIEW + EXPLICIT SAVE BUTTON ----------
  const _vuzEditingNoteIds = {};

  window.toggleVuzNoteEdit = function(id, editing) {
    _vuzEditingNoteIds[id] = !!editing;
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
  };

  window.saveVuzNoteExplicit = function(id) {
    const ta = document.getElementById("vuz-note-input-" + id);
    const v = (state.vuz || []).find(x => x.id === id);
    if (!v || !ta) return;
    v.notes = ta.value.trim();
    _vuzEditingNoteIds[id] = false;
    saveState();
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
    showToast(v.notes ? "Заметка по предмету сохранена" : "Заметка очищена");
  };

  const _origRenderVuzV14 = window.renderVuz;
  window.renderVuz = function() {
    const openIds = new Set();
    document.querySelectorAll('[id^="vuz-card-"].open').forEach(el => openIds.add(el.id));
    _origRenderVuzV14();
    (state.vuz || []).forEach(v => {
      const card = document.getElementById("vuz-card-" + v.id);
      if (!card) return;
      if (openIds.has(card.id)) card.classList.add("open");
      const drawer = card.querySelector(".drawer-body");
      if (!drawer) return;
      const oldTa = drawer.querySelector("textarea");
      const oldLbl = drawer.querySelector("label.label");
      if (!oldTa) return;
      const hasNote = !!(v.notes && v.notes.trim());
      const isEditing = !!_vuzEditingNoteIds[v.id] || !hasNote;
      const wrap = document.createElement("div");
      wrap.style.marginBottom = "10px";
      if (!isEditing && hasNote) {
        wrap.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span class="label" style="margin:0;">Заметка по предмету / преподавателю</span>
            <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="toggleVuzNoteEdit(${v.id}, true)">Редактировать</button>
          </div>
          <div class="vuz-note-saved">${escapeHtml(v.notes)}</div>
        `;
      } else {
        wrap.innerHTML = `
          <label class="label">Заметка по предмету / преподавателю</label>
          <textarea id="vuz-note-input-${v.id}" class="textarea" style="min-height:68px; margin-bottom:6px;" placeholder="Досье, требования, задолженности...">${escapeHtml(v.notes || "")}</textarea>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" style="flex:1;" onclick="saveVuzNoteExplicit(${v.id})">Сохранить заметку</button>
            ${hasNote ? `<button class="btn btn-ghost btn-sm" onclick="toggleVuzNoteEdit(${v.id}, false)">Отмена</button>` : ""}
          </div>
        `;
      }
      if (oldLbl) oldLbl.remove();
      oldTa.replaceWith(wrap);
    });
  };

  // ---------- 3. VAULT: CLEAR TEXT LABELS ON PASSWORD BUTTONS ----------
  const _origRenderVaultV14 = window.renderVaultItems;
  window.renderVaultItems = function() {
    const box = document.getElementById("vault-items-list");
    if (!box) return;
    if (!state.vaultItems || !state.vaultItems.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">Сейф пуст. Добавь пароли, важные коды или личные заметки.</div>`;
      return;
    }
    box.innerHTML = state.vaultItems.map(item => {
      const isRev = !item.masked || !!revealedVaultIds[item.id];
      const displaySecret = isRev ? escapeHtml(item.secret) : "••••••••••••";
      return `
        <div class="sub-card" style="padding:10px 11px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
            <div style="min-width:0;">
              <span class="tag-pill">${escapeHtml(item.cat || "Запись")}</span>
              <strong style="font-size:13px; margin-left:4px;">${escapeHtml(item.title)}</strong>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button class="mini-icon" onclick="openVaultItemModal(${item.id})" title="Редактировать">✎</button>
              <button class="mini-icon" onclick="deleteVaultItem(${item.id})" title="Удалить">✕</button>
            </div>
          </div>
          <div style="font-size:13px; font-family:monospace; white-space:pre-wrap; word-break:break-all; background:rgba(128,128,128,0.06); padding:7px 9px; border-radius:8px; margin-bottom:8px;">${displaySecret}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${item.masked ? `<button class="vault-act-btn" onclick="toggleVaultReveal(${item.id})">${isRev ? "Скрыть" : "Показать"}</button>` : ""}
            <button class="vault-act-btn" onclick="copyVaultSecret(${item.id})">Скопировать</button>
          </div>
        </div>
      `;
    }).join("");
  };

  // ---------- 4. PROFILE TABS: RESET SCROLL POSITION ON TAB SWITCH ----------
  const _origSwitchSetTabV14 = window.switchSettingsTab;
  window.switchSettingsTab = function(tab) {
    _origSwitchSetTabV14(tab);
    const pane = document.getElementById("set-pane-" + tab);
    if (pane) pane.scrollTop = 0;
    if (tab === "themes") syncInputsFromComputedTheme();
  };

  // ---------- 5. THEMES: EDIT BUILT-IN THEMES, PRESERVE COLOR ON REOPEN, CURATED PALETTES ----------
  const CURATED_PRESETS_V14 = {
    graphite:  { name: "Графит",        bg: "#121316", card: "#1b1d22", input: "#0d0e11", btn: "#6e7b8f", shift: "#8f9eb3", text: "#eceef2" },
    linen:     { name: "Тёплый лён",    bg: "#f7f4ee", card: "#efeae0", input: "#e5ded1", btn: "#7a6652", shift: "#b69f88", text: "#2b241d" },
    dustyrose: { name: "Пыльная роза",  bg: "#161114", card: "#221a1f", input: "#100c0e", btn: "#a86f7c", shift: "#cfa0ab", text: "#f2eaec" },
    pine:      { name: "Хвойный туман", bg: "#0f1715", card: "#182421", input: "#0a100f", btn: "#5a8274", shift: "#8ab3a4", text: "#e7efec" },
    indigo:    { name: "Ночной индиго", bg: "#0f1220", card: "#191e33", input: "#0a0c17", btn: "#6776b8", shift: "#9aa7df", text: "#eaeef9" },
    cocoa:     { name: "Какао",         bg: "#171311", card: "#241e1b", input: "#110e0c", btn: "#9c765c", shift: "#c4a088", text: "#f2ebe6" }
  };

  function cssColorToHex(col, fallback) {
    if (!col) return fallback;
    const s = col.trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      return "#" + s.slice(1).split("").map(c => c + c).join("").toLowerCase();
    }
    const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      return "#" + [m[1], m[2], m[3]].map(n => Math.min(255, Math.max(0, parseInt(n, 10))).toString(16).padStart(2, "0")).join("");
    }
    return fallback;
  }

  function readComputedThemeHexes() {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg:    cssColorToHex(cs.getPropertyValue("--bg-main"), "#121316"),
      card:  cssColorToHex(cs.getPropertyValue("--bg-card-solid"), "#1b1d22"),
      input: cssColorToHex(cs.getPropertyValue("--bg-input"), "#0d0e11"),
      btn:   cssColorToHex(cs.getPropertyValue("--accent-btn"), "#6e7b8f"),
      shift: cssColorToHex(cs.getPropertyValue("--shift-border") || cs.getPropertyValue("--accent-soft"), "#8f9eb3"),
      text:  cssColorToHex(cs.getPropertyValue("--text-primary"), "#eceef2")
    };
  }

  function setColorInputVal(id, hex) {
    const el = document.getElementById(id);
    if (!el || !hex) return;
    el.value = hex;
    el.setAttribute("value", hex);
  }

  function syncInputsFromComputedTheme() {
    const cur = readComputedThemeHexes();
    setColorInputVal("cth-bg", cur.bg);
    setColorInputVal("cth-card", cur.card);
    setColorInputVal("cth-input", cur.input);
    setColorInputVal("cth-btn", cur.btn);
    setColorInputVal("cth-shift", cur.shift);
    setColorInputVal("cth-text", cur.text);
  }

  // Keep input value attribute synced on change too so Android color picker never resets to old value
  ["cth-bg", "cth-card", "cth-input", "cth-btn", "cth-shift", "cth-text"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const keepSync = () => {
      el.setAttribute("value", el.value);
      if (typeof window.previewCustomTheme === "function") window.previewCustomTheme();
    };
    el.addEventListener("input", keepSync);
    el.addEventListener("change", keepSync);
  });

  window.editBuiltinThemeInBuilder = function(id) {
    applyTheme(id);
    setTimeout(() => {
      const cols = readComputedThemeHexes();
      state.customTheme = { ...cols };
      syncInputsFromComputedTheme();
      const meta = (typeof THEMES_META !== "undefined") ? THEMES_META.find(x => x.id === id) : null;
      const nameEl = document.getElementById("cth-name");
      if (nameEl) nameEl.value = meta ? (meta.name + " (моя)") : "Моя тема";
      if (nameEl) nameEl.scrollIntoView({ behavior: "smooth", block: "center" });
      showToast("Цвета темы загружены в конструктор — можно править оттенки");
    }, 60);
  };

  window.applyCustomThemePreset = function(key) {
    const p = CURATED_PRESETS_V14[key] || CURATED_PRESETS_V14.graphite;
    state.customTheme = { bg: p.bg, card: p.card, input: p.input, btn: p.btn, shift: p.shift, text: p.text };
    const nameEl = document.getElementById("cth-name");
    if (nameEl && !nameEl.value.trim()) nameEl.value = p.name;
    setColorInputVal("cth-bg", p.bg);
    setColorInputVal("cth-card", p.card);
    setColorInputVal("cth-input", p.input);
    setColorInputVal("cth-btn", p.btn);
    setColorInputVal("cth-shift", p.shift);
    setColorInputVal("cth-text", p.text);
    if (typeof window.previewCustomTheme === "function") window.previewCustomTheme();
    showToast(`Палитра «${p.name}» загружена (нажми «+ Сохранить как тему»)`);
  };

  window.resetCustomThemeDefaults = function() {
    window.applyCustomThemePreset("graphite");
  };

  const _origRenderThemeGalleryV14 = window.renderThemeGallery;
  window.renderThemeGallery = function() {
    _origRenderThemeGalleryV14();
    const grid = document.getElementById("theme-gallery-grid");
    if (!grid) return;
    // Add an edit (✎) button on every built-in theme card next to the hide (✕) button
    grid.querySelectorAll(".theme-preview-card").forEach(card => {
      const oc = card.getAttribute("onclick") || "";
      const m = oc.match(/applyTheme\('([^']+)'\)/);
      if (!m) return;
      const tid = m[1];
      if (tid.startsWith("ct_")) return; // custom themes already editable
      if (card.querySelector(".btn-edit-builtin-theme")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-edit-builtin-theme";
      btn.title = "Редактировать цвета этой темы";
      btn.textContent = "✎";
      btn.style.cssText = "position:absolute; top:6px; right:30px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;";
      btn.onclick = (e) => { e.stopPropagation(); window.editBuiltinThemeInBuilder(tid); };
      card.appendChild(btn);
    });
  };

  const _origApplyThemeV14 = window.applyTheme;
  window.applyTheme = function(t) {
    _origApplyThemeV14(t);
    setTimeout(syncInputsFromComputedTheme, 40);
  };

  // ---------- 6. FINANCIAL PLANNING: FIX SHIFT-BASED WEEKLY PAY RULE CREATION ----------
  window.addSalaryRuleFromForm = function() {
    const nameEl = document.getElementById("sr-name");
    const periodEl = document.getElementById("sr-period");
    const calcEl = document.getElementById("sr-calc");
    const amtEl = document.getElementById("sr-amount");
    const dowEl = document.getElementById("sr-paydow");
    const domEl = document.getElementById("sr-paydom");
    const name = (nameEl && nameEl.value ? nameEl.value.trim() : "") || "Зарплата за неделю";
    const period = periodEl ? periodEl.value : "weekly";
    const calc = calcEl ? calcEl.value : "per_shift";
    const rawAmt = (amtEl && amtEl.value ? String(amtEl.value) : "").replace(",", ".").replace(/\s+/g, "");
    const amount = parseFloat(rawAmt) || 0;
    const payDow = dowEl ? parseInt(dowEl.value, 10) : 5;
    const payDom = Math.min(28, Math.max(1, parseInt(domEl ? domEl.value : "10", 10) || 10));
    if (amount <= 0) {
      uiAlert("Укажи сумму или ставку за смену больше нуля.");
      return false;
    }
    if (!Array.isArray(state.salaryRules)) state.salaryRules = [];
    state.salaryRules.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      name,
      period,
      calc,
      amount,
      payDow: isNaN(payDow) ? 5 : payDow,
      payDom
    });
    if (nameEl) nameEl.value = "";
    if (amtEl) amtEl.value = "";
    saveState();
    if (typeof renderSalaryRulesList === "function") renderSalaryRulesList();
    if (typeof renderFinance === "function") renderFinance();
    showToast(`Правило «${name}» добавлено`);
    return true;
  };

  window.saveSalaryConfig = function() {
    const amtEl = document.getElementById("sr-amount");
    const rawAmt = (amtEl && amtEl.value ? String(amtEl.value) : "").replace(",", ".").replace(/\s+/g, "");
    if (parseFloat(rawAmt) > 0) {
      window.addSalaryRuleFromForm();
    }
    saveState();
    closeModal("modal-salary-config");
    if (typeof renderFinance === "function") renderFinance();
    showToast("Правила выплат сохранены");
  };

  // Run initial steps card refresh
  setTimeout(renderStepsCardV14, 250);
})();
