/**
 * Утренний чек-ин энергии, подсказки первого входа, вкладка «Данные» и шестерёнка в профиле,
 * настройка виджетов «Сегодня», напоминания, 7-дневный план и полное скрытие баллов.
 */
(function() {
  const MONTHS_SHORT_RU = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];

  function formatShortDateRu(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const parts = ds.split("-");
    const mIdx = parseInt(parts[1], 10) - 1;
    const dNum = parseInt(parts[2], 10);
    return `${dNum} ${MONTHS_SHORT_RU[mIdx] || parts[1]}`;
  }
    const DAYS_SHORT_RU = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];

  function fmtRuDate(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const p = ds.split("-");
    return `${parseInt(p[2], 10)} ${MONTHS_SHORT_RU[parseInt(p[1], 10) - 1] || p[1]}`;
  }


  // ---------- 3. MORNING ENERGY CHECK-IN (CONFIGURABLE HOUR + TOGGLE) ----------
  function ensureEnergyPrefs() {
    if (!state) return { enabled: true, wakeHour: 6 };
    if (!state.energyPrompt) {
      state.energyPrompt = { enabled: true, wakeHour: 6, lastDate: "" };
    }
    return state.energyPrompt;
  }

  function syncEnergySettingsUI() {
    const prefs = ensureEnergyPrefs();
    const chk = document.getElementById("chk-energy-prompt");
    const sel = document.getElementById("sel-energy-wake-hour");
    if (chk) chk.checked = !!prefs.enabled;
    if (sel) sel.value = String(prefs.wakeHour || 6);
  }

  window.updateEnergyPromptPrefs = function() {
    const prefs = ensureEnergyPrefs();
    const chk = document.getElementById("chk-energy-prompt");
    const sel = document.getElementById("sel-energy-wake-hour");
    if (chk) prefs.enabled = !!chk.checked;
    if (sel) prefs.wakeHour = parseInt(sel.value, 10) || 6;
    saveState();
    showToast("Настройки утренней энергии сохранены");
  };

  window.checkMorningEnergyPrompt = function() {
    if (!state || state.onboardingCompleted === false) return;
    const prefs = ensureEnergyPrefs();
    if (!prefs.enabled) return;
    const td = todayStr();
    if (prefs.lastDate === td) return;
    const nowHour = new Date().getHours();
    const wakeH = prefs.wakeHour || 6;
    if (nowHour < wakeH || nowHour >= 20) return;
    // Don't interrupt if another modal is already open
    if (document.querySelector(".modal-backdrop.show")) return;
    openModal("modal-morning-energy");
  };

  window.selectMorningEnergy = function(mode) {
    const prefs = ensureEnergyPrefs();
    const td = todayStr();
    prefs.lastDate = td;
    closeModal("modal-morning-energy");
    if (typeof selectMorningMode === "function") {
      selectMorningMode(mode);
    } else {
      state.dayMode = mode;
      if (!state.energyLog) state.energyLog = {};
      state.energyLog[td] = mode;
      saveState();
      if (typeof renderAll === "function") renderAll();
    }
    const labels = {
      survival: "Лёгкий режим: только основное на сегодня",
      normal: "Обычный режим на день включён",
      turbo: "Турбо-режим: можно брать сложные задачи"
    };
    showToast(labels[mode] || "Энергия отмечена");
  };

  window.dismissMorningEnergyToday = function() {
    const prefs = ensureEnergyPrefs();
    prefs.lastDate = todayStr();
    saveState();
    closeModal("modal-morning-energy");
  };

  window.disableMorningEnergyPrompt = function() {
    const prefs = ensureEnergyPrefs();
    prefs.enabled = false;
    prefs.lastDate = todayStr();
    saveState();
    closeModal("modal-morning-energy");
    const chk = document.getElementById("chk-energy-prompt");
    if (chk) chk.checked = false;
    showToast("Утренний вопрос отключён (можно вернуть в Профиле)");
  };

  // ---------- 4. CONTEXTUAL FIRST-VISIT HINTS FOR NEW USERS ----------
  const TAB_HINTS = {
    today: "Экран дня: ориентир, бюджет, калории и список задач. Кнопка «Одно дело» оставляет одну задачу.",
    farm: "Тут регулярные привычки и баллы. За выполненные дела и шаги капают баллы — их можно тратить на свои награды.",
    study: "В «Учёбе» собраны предметы ВУЗа, словари, грамматика и читалка. В книгах с полки «На иностранном» работает перевод по нажатию на слово.",
    body: "Вкладка «Тело»: замеры, автоматический шагомер и календарь цикла. Нажмите на любой день в календаре цикла или на столбик шагов, чтобы увидеть детали.",
    finance: "Здесь учёт чеков, смены и прогноз баланса. Правила зарплаты настраиваются внутри прогноза."
  };

  function renderHintForTab(tabId) {
    if (!state) return;
    if (!state.seenHints) state.seenHints = {};
    if (state.seenHints[tabId]) return;
    const text = TAB_HINTS[tabId];
    if (!text) return;
    const view = document.getElementById("view-" + tabId);
    if (!view || document.getElementById("tab-hint-" + tabId)) return;
    const box = document.createElement("div");
    box.id = "tab-hint-" + tabId;
    box.className = "sub-card";
    box.style.cssText = "margin-bottom:10px; padding:10px 12px; display:flex; justify-content:space-between; align-items:flex-start; gap:8px; border-left:3px solid var(--accent-btn);";
    box.innerHTML = `
      <div style="font-size:12px; line-height:1.45; color:var(--text-primary);">${escapeHtml(text)}</div>
      <button type="button" class="btn btn-ghost btn-pill" style="font-size:11px; padding:4px 9px; flex-shrink:0;" onclick="dismissTabHint('${tabId}')">Понятно</button>
    `;
    view.insertBefore(box, view.firstChild);
  }

  window.dismissTabHint = function(tabId) {
    if (!state.seenHints) state.seenHints = {};
    state.seenHints[tabId] = true;
    saveState();
    const el = document.getElementById("tab-hint-" + tabId);
    if (el) el.remove();
  };

  window.resetContextualHints = function() {
    state.seenHints = {};
    if (state.uiPrefs) state.uiPrefs.dismissedHints = {};
    saveState();
    showToast("Подсказки снова включены");
    const activeView = document.querySelector(".view.active");
    if (activeView && activeView.id.startsWith("view-")) {
      renderHintForTab(activeView.id.replace("view-", ""));
    }
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      setTimeout(() => window.checkMorningEnergyPrompt(), 500);
    }
  });

  // ---------- 1. SYNC FINANCE (BUDGET) & FARM (POINTS) VISIBILITY ----------
  function syncModuleVisibility() {
    if (!state || !state.sectionConfig) return;
    const nav = state.sectionConfig.nav || {};
    const farmOn = nav.farm !== false;
    const finOn = nav.finance !== false;

    document.body.classList.toggle("no-farm-mode", !farmOn);
    document.body.classList.toggle("no-finance-mode", !finOn);

    // Mark the daily budget column on Today so CSS hides it cleanly when Finance is off
    const bNum = document.getElementById("budget-numbers");
    if (bNum && bNum.parentElement) {
      bNum.parentElement.classList.add("today-budget-col");
      if (bNum.parentElement.parentElement) {
        bNum.parentElement.parentElement.classList.toggle("today-ring-grid-single", !finOn);
      }
    }

    // Mark the points input wrapper in #modal-task so it hides when Farm is off
    const ntPts = document.getElementById("nt-pts");
    if (ntPts && ntPts.parentElement && !ntPts.parentElement.id) {
      ntPts.parentElement.id = "nt-pts-wrap";
    }

    // Hide points spans on task cards when Farm is off
    if (!farmOn) {
      document.querySelectorAll("#today-tasks-list span, #calendar-day-detail .tag-pill").forEach(sp => {
        if (/^[+\-−]?\d+(?:[.,]\d+)?\s*б\.?$/.test(sp.textContent.trim())) {
          sp.classList.add("pts-hide-when-no-farm");
        }
      });
    }

    // If Finance is disabled, also default shifts layer off in calendar
    if (!finOn && state.calLayers && state.calLayers.shifts !== false) {
      state.calLayers.shifts = false;
      const shBtn = document.getElementById("cal-layer-shifts");
      if (shBtn) shBtn.classList.remove("active");
    }
  }



  // ---------- 2. TODAY'S DATE ON HEADER + "СЕГОДНЯ" BUTTON IN SUMMARY CALENDAR ----------
  function updateTodayDateBadge() {
    const heading = document.getElementById("page-heading");
    if (!heading) return;
    let chip = document.getElementById("header-today-date-chip");
    if (!chip) {
      chip = document.createElement("span");
      chip.id = "header-today-date-chip";
      chip.className = "today-date-chip";
      heading.parentNode.appendChild(chip);
    }
    const isTodayView = document.getElementById("view-today")?.classList.contains("active");
    chip.textContent = formatShortDateRu(todayStr());
    chip.style.display = isTodayView ? "inline-block" : "none";
  }




  // ---------- 1. TODAY WIDGET VISIBILITY PREFS (SHIFTS, BUDGET, QUOTES, WEEKLY SUMMARY / WEEK TASKS) ----------
  function ensureTodayWidgetsCfg() {
    if (!state) return { shifts: true, budget: true, quotes: true, weekly: true, weeklyMode: "tasks" };
    if (!state.todayWidgets) {
      state.todayWidgets = { shifts: true, budget: true, quotes: true, weekly: true, weeklyMode: "tasks" };
    }
    return state.todayWidgets;
  }

  function applyTodayWidgetToggles() {
    if (!state) return;
    const cfg = ensureTodayWidgetsCfg();
    const finOn = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);

    // Budget widget
    const showBudget = finOn && cfg.budget !== false;
    document.body.classList.toggle("no-finance-mode", !showBudget);
    const bNum = document.getElementById("budget-numbers");
    if (bNum && bNum.parentElement) {
      bNum.parentElement.classList.add("today-budget-col");
      if (bNum.parentElement.parentElement) {
        bNum.parentElement.parentElement.classList.toggle("today-ring-grid-single", !showBudget);
      }
    }

    // Shifts layer & toggle button in calendar
    const showShifts = cfg.shifts !== false;
    const shPill = document.getElementById("cal-layer-shifts");
    if (shPill) shPill.style.display = showShifts ? "inline-flex" : "none";
    if (!showShifts && state.calLayers) {
      state.calLayers.shifts = false;
    }

    // Quotes card
    const qCard = document.getElementById("acc-quotes");
    if (qCard) qCard.style.display = cfg.quotes !== false ? "block" : "none";

    // Weekly summary / tasks card
    const wCard = document.getElementById("acc-weekly");
    if (wCard) wCard.style.display = cfg.weekly !== false ? "block" : "none";
  }

  function syncTodayWidgetsUI() {
    const cfg = ensureTodayWidgetsCfg();
    const b = document.getElementById("tw-chk-budget");
    const s = document.getElementById("tw-chk-shifts");
    const q = document.getElementById("tw-chk-quotes");
    const w = document.getElementById("tw-chk-weekly");
    const m = document.getElementById("tw-sel-weekly-mode");
    if (b) b.checked = cfg.budget !== false;
    if (s) s.checked = cfg.shifts !== false;
    if (q) q.checked = cfg.quotes !== false;
    if (w) w.checked = cfg.weekly !== false;
    if (m) m.value = cfg.weeklyMode === "tasks" ? "tasks" : "stats";
  }

  window.saveTodayWidgetPrefs = function() {
    const cfg = ensureTodayWidgetsCfg();
    const b = document.getElementById("tw-chk-budget");
    const s = document.getElementById("tw-chk-shifts");
    const q = document.getElementById("tw-chk-quotes");
    const w = document.getElementById("tw-chk-weekly");
    const wm = document.getElementById("tw-sel-weekly-mode");
    if (b) cfg.budget = !!b.checked;
    if (s) cfg.shifts = !!s.checked;
    if (q) cfg.quotes = !!q.checked;
    if (w) cfg.weekly = !!w.checked;
    if (wm) cfg.weeklyMode = wm.value || "tasks";
    if (state.calLayers) state.calLayers.shifts = cfg.shifts;
    saveState();
    applyTodayWidgetToggles();
    if (typeof renderAll === "function") renderAll();
  };

  // ---------- 2. WEEKLY BLOCK: COMPACT 7-DAY UPCOMING TASKS MODE ----------
  function renderWeeklyUpcomingTasks() {
    const cfg = ensureTodayWidgetsCfg();
    const wCard = document.getElementById("acc-weekly");
    if (!wCard || cfg.weeklyMode !== "tasks") {
      const tEl = wCard?.querySelector(".card-title");
      if (tEl) tEl.textContent = "Сводка за 7 дней";
      return;
    }
    const titleEl = wCard.querySelector(".card-title");
    if (titleEl) titleEl.textContent = "План на неделю";

    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const box = document.getElementById("weekly-stats-box");
    const mini = document.getElementById("weekly-mini-summary");
    if (!box) return;

    let totalUpcoming = 0;
    const rows = [];
    for (let i = 0; i < 7; i++) {
      const ds = addDaysToStr(td, i);
      const dt = new Date(ds + "T12:00:00");
      const dow = dt.getDay();
      const tasks = (state.tasks || []).filter(t => t.date === ds);
      const recs = (state.recurring || []).filter(r => (r.days || []).includes(dow));
      const names = [];
      tasks.forEach(t => names.push((t.done ? "✓ " : "• ") + t.name));
      recs.forEach(r => {
        if (!tasks.some(t => t.recId === r.id || t.name === r.name)) {
          names.push("↻ " + r.name);
        }
      });
      totalUpcoming += names.length;
      const dayLbl = i === 0 ? "Сегодня" : i === 1 ? "Завтра" : `${DAYS_SHORT_RU[dow]}, ${fmtRuDate(ds)}`;
      rows.push(`
        <div class="week-plan-day-row" style="cursor:pointer;" onclick="openDayPlanModal('${ds}')">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:${names.length ? '3px' : '0'};">
            <strong style="font-size:12px; color:${i === 0 ? 'var(--accent-soft)' : 'var(--text-primary)'};">${dayLbl}</strong>
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="font-size:10.5px; color:var(--text-muted);">${names.length ? names.length + ' дел' : 'свободно'}</span>
              <span class="week-add-pill" title="Добавить задачу" onclick="event.stopPropagation(); openTaskModal(null, '', 5, null, '${ds}')">+</span>
            </div>
          </div>
          ${names.length ? `<div style="font-size:11.5px; color:var(--text-muted); line-height:1.4;">${names.map(n => escapeHtml(n)).join(" · ")}</div>` : ""}
        </div>
      `);
    }
    box.innerHTML = rows.join("");
    if (mini) mini.textContent = `На 7 дн.: ${totalUpcoming}`;
  }

  // ---------- 3. REMINDERS ON TODAY SCREEN ----------
  window.toggleTodayRemForm = function() {
    const card = document.getElementById("acc-reminders");
    if (card && card.classList.contains("acc-collapsed")) {
      card.classList.remove("acc-collapsed");
    }
    const f = document.getElementById("today-rem-form");
    if (f) f.style.display = f.style.display === "none" ? "block" : "none";
  };

  window.addReminderFromToday = function() {
    const tEl = document.getElementById("tr-title");
    const fEl = document.getElementById("tr-freq");
    const wEl = document.getElementById("tr-when");
    const title = (tEl?.value || "").trim();
    const freq = fEl?.value || "monthly";
    const when = (wEl?.value || "").trim();
    if (!title || !when) return uiAlert("Укажите текст напоминания и дату.");
    if (!Array.isArray(state.reminders)) state.reminders = [];
    state.reminders.push({ id: Date.now(), title, freq, when });
    if (tEl) tEl.value = "";
    if (wEl) wEl.value = "";
    const f = document.getElementById("today-rem-form");
    if (f) f.style.display = "none";
    saveState();
    renderTodayReminders();
    showToast("Напоминание добавлено");
  };

  window.renderTodayReminders = function() {
    const list = (state && Array.isArray(state.reminders)) ? state.reminders : [];
    const cnt = document.getElementById("today-rem-count");
    if (cnt) cnt.textContent = list.length;
    const box = document.getElementById("today-reminders-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px;">Напоминаний нет. Добавьте оплату связи, коммуналку или разовые дела.</div>`;
      return;
    }
    box.innerHTML = list.map(r => {
      const fLbl = r.freq === "monthly" ? `Ежемесячно (${r.when}-е)` : r.freq === "weekly" ? `Еженедельно (день ${r.when})` : `Дата: ${r.when}`;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:12.5px;">${escapeHtml(r.title)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(fLbl)}</div>
          </div>
          <button type="button" class="mini-icon" onclick="deleteReminder(${r.id}); renderTodayReminders();" title="Удалить">✕</button>
        </div>
      `;
    }).join("");
  };


  // ---------- 7. HOOK GLOBAL NAVIGATION, RENDERALL & MODALS ----------


  TodayScreen.after(function () {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
    const mp = document.getElementById("mode-pill-btn");
    if (mp && state) {
      const mMap = { survival: "Лёгкий", normal: "Обычный", turbo: "Активный" };
      mp.textContent = mMap[state.dayMode] || "Обычный";
    }
  });



  setTimeout(() => {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
  }, 550);



  // ---------- 3. CLEAN TODAY PLAN HEADER ----------
  function fixTodayPlanHeader() {
    const modeBtn = document.getElementById("mode-pill-btn");
    const focusBtn = document.getElementById("btn-adhd-focus");
    if (!modeBtn || !focusBtn) return;
    const hdr = modeBtn.closest(".card-header");
    if (!hdr || hdr.dataset.v2105Fixed === "1") return;
    hdr.dataset.v2105Fixed = "1";
    const titleEl = hdr.querySelector(".card-title");
    const btns = [...hdr.querySelectorAll("button")].filter((b) => b.id !== "mode-pill-btn");
    hdr.className = "today-plan-hdr";
    hdr.removeAttribute("style");
    const r1 = document.createElement("div");
    r1.className = "today-plan-row1";
    if (titleEl) r1.appendChild(titleEl);
    r1.appendChild(modeBtn);
    const r2 = document.createElement("div");
    r2.className = "today-plan-row2";
    btns.forEach((b) => r2.appendChild(b));
    hdr.innerHTML = "";
    hdr.appendChild(r1);
    hdr.appendChild(r2);
  }

  // ---------- 4. TOTAL POINTS / FARM HIDING & BUDGET WIDGET DECOUPLING ----------
  function isFarmEnabled() {
    return !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.farm === false);
  }

  function scrubPointsUI() {
    const farmOn = isFarmEnabled();
    document.body.classList.toggle("no-farm-mode", !farmOn);
    if (!farmOn) {
      document.querySelectorAll("#today-list span, #single-focus-pane div, #calendar-day-detail .tag-pill, #recurring-list span, #doctors-list span, #bl-pane-list div, #bl-pane-energy div, #gram-catalog-view button").forEach((el) => {
        const txt = (el.textContent || "").trim();
        if (/^[+\-−]?\s*\d+(?:[.,]\d+)?\s*б\.?$/.test(txt) || /^\(\+\d+(?:[.,]\d+)?\s*б\.\)$/.test(txt)) {
          el.classList.add("pts-hide-when-no-farm");
        }
      });
      const savLine = document.getElementById("savings-progress-txt")?.parentElement;
      if (savLine) savLine.classList.add("pts-hide-when-no-farm");
      const avgLbl = document.getElementById("steps-avg-label");
      if (avgLbl && avgLbl.textContent.includes("б.")) {
        avgLbl.textContent = avgLbl.textContent.replace(/\s*·\s*15 б\. за 10 000.*$/, "");
      }
    }

    // Separate Finance module toggle from Today budget widget toggle
    const finOn = !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const budgetWidgetOn = !(state && state.todayWidgets && state.todayWidgets.budget === false);
    document.body.classList.toggle("no-finance-mode", !finOn);
    document.body.classList.toggle("no-budget-widget", !(finOn && budgetWidgetOn));
  }


  function syncSettingsGearUI() {
    const chk = document.getElementById("chk-farm-module");
    if (chk) chk.checked = isFarmEnabled();
  }

  window.toggleFarmModuleTotal = function (on) {
    if (!state.sectionConfig) state.sectionConfig = {};
    if (!state.sectionConfig.nav) state.sectionConfig.nav = {};
    state.sectionConfig.nav.farm = !!on;
    saveState();
    if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
    if (typeof renderAll === "function") renderAll();
    scrubPointsUI();
    showToast(on ? "Баллы и Фарм включены" : "Баллы скрыты везде (вернуть можно в Настройках)");
  };



  // ---------- ИНТЕГРАЦИЯ НАСТРОЕК, ФИНАНСОВ, МОДАЛОК И ЗАПУСКА ----------


  if (window.TodayScreen && typeof TodayScreen.after === "function") {
    TodayScreen.after(function () {
      fixTodayPlanHeader();
      scrubPointsUI();
    });
  }



  window.onBeforeOpenModal = function (id) {
    if (id === "modal-settings" || id === "modal-app-settings") {
      if (typeof window.syncDobInProfile === "function") window.syncDobInProfile();
      syncEnergySettingsUI();
      syncTodayWidgetsUI();
      syncSettingsGearUI();
    } else if (id === "modal-compass-item") {
      if (typeof window.upgradeOrientirModal === "function") window.upgradeOrientirModal();
    } else if (id === "modal-butler-chat") {
      if (typeof window.enhanceHelperChatModal === "function") window.enhanceHelperChatModal();
    }
  };
  window.renderHintForTab = renderHintForTab;
  window.applyTodayWidgetToggles = applyTodayWidgetToggles;

  window.isFarmEnabled = isFarmEnabled;
  window.scrubPointsUI = scrubPointsUI;
  window.syncModuleVisibility = syncModuleVisibility;
  window.updateTodayDateBadge = updateTodayDateBadge;
  window.syncEnergySettingsUI = syncEnergySettingsUI;

  function initUxEnhancements() {
    fixTodayPlanHeader();
    if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
    scrubPointsUI();
    syncModuleVisibility();
    updateTodayDateBadge();
    if (typeof window.enhanceSummaryCalendar === "function") window.enhanceSummaryCalendar();
    renderHintForTab("today");
    setTimeout(() => window.checkMorningEnergyPrompt(), 800);
    setTimeout(() => {
      if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    }, 2500);
    if (window.Persist && typeof Persist.afterSave === "function") {
      let _notifTimer = null;
      Persist.afterSave(function () {
        clearTimeout(_notifTimer);
        _notifTimer = setTimeout(() => {
          if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
        }, 1500);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initUxEnhancements);
  } else {
    setTimeout(initUxEnhancements, 450);
  }


  // ---------- 12. REORDERABLE MODULES ON "СЕГОДНЯ" SCREEN ----------
  const DEFAULT_TODAY_ORDER = [
    "today-mod-hero",
    "today-mod-tasks",
    "acc-progress-cal",
    "acc-weekly",
    "acc-recurring",
    "acc-reminders",
    "acc-quotes"
  ];
  const TODAY_BLOCK_LABELS = {
    "today-mod-hero": "Прогресс дня, бюджет и калории",
    "today-mod-tasks": "Задачи на сегодня",
    "acc-progress-cal": "Календарь",
    "acc-recurring": "Регулярные дела",
    "acc-reminders": "Напоминания",
    "acc-weekly": "План на неделю / Сводка",
    "acc-quotes": "Цитата дня"
  };

  function getTodayBlockOrder() {
    const saved = (state && state.uiPrefs && Array.isArray(state.uiPrefs.todayBlockOrder))
      ? state.uiPrefs.todayBlockOrder
      : [];
    const valid = saved.filter((id) => DEFAULT_TODAY_ORDER.includes(id));
    DEFAULT_TODAY_ORDER.forEach((id) => {
      if (!valid.includes(id)) valid.push(id);
    });
    return valid;
  }

  window.applyTodayBlockOrder = function () {
    const view = document.getElementById("view-today");
    if (!view) return;
    const order = getTodayBlockOrder();
    order.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.parentNode === view) {
        view.appendChild(el);
      }
    });

  };

  let _dragOrderId = null;

  window.openTodayOrderModal = function () {
    closeModal("modal-app-settings");
    renderTodayOrderModalList();
    openModal("modal-today-order");
  };

  window.moveTodayBlock = function (id, delta) {
    const order = getTodayBlockOrder();
    const idx = order.indexOf(id);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return;
    const [moved] = order.splice(idx, 1);
    order.splice(nextIdx, 0, moved);
    if (!state.uiPrefs) state.uiPrefs = {};
    state.uiPrefs.todayBlockOrder = order;
    saveState();
    window.applyTodayBlockOrder();
    renderTodayOrderModalList();
  };

  window.resetTodayBlockOrder = function () {
    if (!state.uiPrefs) state.uiPrefs = {};
    state.uiPrefs.todayBlockOrder = DEFAULT_TODAY_ORDER.slice();
    saveState();
    window.applyTodayBlockOrder();
    renderTodayOrderModalList();
    showToast("Порядок блоков сброшен");
  };

  function renderTodayOrderModalList() {
    const box = document.getElementById("today-order-list");
    if (!box) return;
    const order = getTodayBlockOrder();
    box.innerHTML = order.map((id, idx) => `
      <div class="today-order-row" data-block-id="${id}">
        <span class="today-order-handle" title="Перетащите">≡</span>
        <span style="flex:1; font-size:13px; font-weight:600;">${TODAY_BLOCK_LABELS[id] || id}</span>
        <div style="display:flex; gap:4px;">
          <button type="button" class="mini-icon" ${idx === 0 ? "disabled style='opacity:0.35;'" : ""} onclick="moveTodayBlock('${id}', -1)">↑</button>
          <button type="button" class="mini-icon" ${idx === order.length - 1 ? "disabled style='opacity:0.35;'" : ""} onclick="moveTodayBlock('${id}', 1)">↓</button>
        </div>
      </div>
    `).join("");

    box.querySelectorAll(".today-order-row").forEach((row) => {
      const handle = row.querySelector(".today-order-handle");
      if (!handle) return;

      const startModalDrag = (ev) => {
        if (ev.type === "mousedown" && ev.button !== 0) return;
        if (ev.cancelable) ev.preventDefault();
        _dragOrderId = row.dataset.blockId;
        row.classList.add("dragging");

        const onMove = (e) => {
          if (e.cancelable) e.preventDefault();
          const pt = (e.touches && e.touches.length) ? e.touches[0] : e;
          const elUnder = document.elementFromPoint(pt.clientX, pt.clientY);
          const targetRow = elUnder && elUnder.closest ? elUnder.closest(".today-order-row") : null;
          if (!targetRow || targetRow === row) return;
          const targetId = targetRow.dataset.blockId;
          const curOrder = getTodayBlockOrder();
          const fromI = curOrder.indexOf(_dragOrderId);
          const toI = curOrder.indexOf(targetId);
          if (fromI === -1 || toI === -1 || fromI === toI) return;
          const [m] = curOrder.splice(fromI, 1);
          curOrder.splice(toI, 0, m);
          if (!state.uiPrefs) state.uiPrefs = {};
          state.uiPrefs.todayBlockOrder = curOrder;
          if (fromI < toI) targetRow.after(row);
          else targetRow.before(row);
        };

        const onUp = () => {
          row.classList.remove("dragging");
          window.removeEventListener("touchmove", onMove);
          window.removeEventListener("touchend", onUp);
          window.removeEventListener("touchcancel", onUp);
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          _dragOrderId = null;
          saveState();
          window.applyTodayBlockOrder();
          renderTodayOrderModalList();
        };

        window.addEventListener("touchmove", onMove, { passive: false });
        window.addEventListener("touchend", onUp, { passive: true });
        window.addEventListener("touchcancel", onUp, { passive: true });
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      };

      handle.addEventListener("touchstart", startModalDrag, { passive: false });
      handle.addEventListener("mousedown", startModalDrag);
    });
  }

  let _directDragBound = false;
  function bindTodayDirectLongPressDrag() {
    if (_directDragBound) return;
    const view = document.getElementById("view-today");
    if (!view) return;
    _directDragBound = true;

    let holdTimer = null;
    let draggingCard = null;
    let startX = 0, startY = 0;
    let suppressNextClick = false;

    const cancelHold = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    };

    const getPoint = (ev) => {
      if (ev.touches && ev.touches.length) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      if (ev.changedTouches && ev.changedTouches.length) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
      return { x: ev.clientX, y: ev.clientY };
    };

    const startHold = (ev) => {
      if (ev.type === "mousedown" && ev.button !== 0) return;
      if (ev.touches && ev.touches.length > 1) return;
      if (ev.target.closest("button, input, select, textarea, a, .cal-cell, .task-row, .week-plan-day-row, .chk")) return;
      const card = ev.target.closest("#today-mod-hero, #today-mod-tasks, #acc-progress-cal, #acc-weekly, #acc-recurring, #acc-reminders, #acc-quotes");
      if (!card || card.parentNode !== view) return;
      const inHeader = !!ev.target.closest(".card-header") || card.id === "today-mod-hero";
      if (!inHeader) return;

      const pt = getPoint(ev);
      startX = pt.x;
      startY = pt.y;
      cancelHold();

      holdTimer = setTimeout(() => {
        holdTimer = null;
        draggingCard = card;
        suppressNextClick = true;
        card.classList.add("today-block-dragging");
        view.classList.add("today-dragging-active");
        try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
      }, 340);
    };

    const onMove = (ev) => {
      if (!holdTimer && !draggingCard) return;
      const pt = getPoint(ev);
      if (holdTimer) {
        if (Math.hypot(pt.x - startX, pt.y - startY) > 10) {
          cancelHold();
        }
        return;
      }
      if (!draggingCard) return;
      if (ev.cancelable) ev.preventDefault();

      if (pt.y < 95) window.scrollBy(0, -12);
      else if (pt.y > window.innerHeight - 105) window.scrollBy(0, 12);

      const cards = DEFAULT_TODAY_ORDER
        .map((id) => document.getElementById(id))
        .filter((el) => el && el.parentNode === view && el.style.display !== "none" && el !== draggingCard);

      for (const target of cards) {
        const rect = target.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (pt.y >= rect.top - 10 && pt.y <= rect.bottom + 10) {
          if (pt.y < midY) {
            if (target.previousElementSibling !== draggingCard) target.before(draggingCard);
          } else {
            if (target.nextElementSibling !== draggingCard) target.after(draggingCard);
          }
          break;
        }
      }
    };

    const finishDrag = () => {
      cancelHold();
      if (!draggingCard) return;
      draggingCard.classList.remove("today-block-dragging");
      view.classList.remove("today-dragging-active");
      draggingCard = null;

      const newOrder = [...view.children]
        .map((el) => el.id)
        .filter((id) => DEFAULT_TODAY_ORDER.includes(id));
      DEFAULT_TODAY_ORDER.forEach((id) => {
        if (!newOrder.includes(id)) newOrder.push(id);
      });
      if (!state.uiPrefs) state.uiPrefs = {};
      state.uiPrefs.todayBlockOrder = newOrder;
      saveState();
      showToast("Порядок блоков сохранён");
      setTimeout(() => { suppressNextClick = false; }, 160);
    };

    view.addEventListener("click", (ev) => {
      if (suppressNextClick) {
        ev.preventDefault();
        ev.stopPropagation();
        suppressNextClick = false;
      }
    }, true);

    view.addEventListener("contextmenu", (ev) => {
      if (holdTimer || draggingCard) ev.preventDefault();
    });

    view.addEventListener("touchstart", startHold, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", finishDrag, { passive: true });
    window.addEventListener("touchcancel", finishDrag, { passive: true });

    view.addEventListener("mousedown", startHold);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", finishDrag);
  }

  TodayScreen.after(function () {
    window.applyTodayBlockOrder();
    bindTodayDirectLongPressDrag();
  });
})();
