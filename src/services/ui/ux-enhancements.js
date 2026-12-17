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

  function injectEnergySettingsInProfile() {
    const pane = document.getElementById("set-pane-general");
    if (!pane || document.getElementById("energy-prompt-settings-card")) return;
    const prefs = ensureEnergyPrefs();
    const card = document.createElement("div");
    card.id = "energy-prompt-settings-card";
    card.className = "sub-card";
    card.style.marginBottom = "10px";
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <div>
          <div style="font-weight:700; font-size:12.5px;">Утренний выбор энергии</div>
          <div style="font-size:11px; color:var(--text-muted);">Спрашивать состояние при первом входе после указанного часа</div>
        </div>
        <input type="checkbox" id="chk-energy-prompt" ${prefs.enabled ? "checked" : ""} onchange="updateEnergyPromptPrefs()">
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span style="font-size:11.5px; color:var(--text-muted);">Начало дня (час):</span>
        <select id="sel-energy-wake-hour" class="select" style="width:auto; margin:0; padding:4px 8px; font-size:12px;" onchange="updateEnergyPromptPrefs()">
          ${[4,5,6,7,8,9,10,11,12].map(h => `<option value="${h}" ${prefs.wakeHour === h ? "selected" : ""}>с ${String(h).padStart(2,"0")}:00</option>`).join("")}
        </select>
      </div>
      <div style="margin-top:8px; display:flex; gap:6px;">
        <button type="button" class="btn btn-ghost btn-sm" style="flex:1; font-size:11px;" onclick="resetContextualHints()">Показать подсказки снова</button>
      </div>
    `;
    const updCard = document.getElementById("app-update-status")?.closest(".sub-card");
    if (updCard && updCard.nextSibling) pane.insertBefore(card, updCard.nextSibling);
    else pane.appendChild(card);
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
      survival: "Режим «Выживание»: оставь только главное на сегодня",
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
    today: "Здесь твой день: сверху ориентир и режим энергии, ниже бюджет, калории и план задач. Нажми «Одно дело», если глаза разбегаются.",
    farm: "Тут регулярные привычки и баллы. За выполненные дела и шаги капают баллы — их можно тратить на свои награды.",
    study: "В «Учёбе» собраны предметы ВУЗа, словари, грамматика и читалка. В книгах с полки «На иностранном» работает перевод по нажатию на слово.",
    body: "Вкладка «Тело»: замеры, автоматический шагомер и календарь цикла. Нажми на любой день в календаре цикла или на столбик шагов, чтобы увидеть детали.",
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

  const _origSwitchViewV210 = window.switchView;
  if (typeof _origSwitchViewV210 === "function") {
    window.switchView = function(viewName) {
      _origSwitchViewV210(viewName);
      renderHintForTab(viewName);
    };
  }

  const _origOpenModalV210 = window.openModal;
  if (typeof _origOpenModalV210 === "function") {
    window.openModal = function(id) {
      if (id === "modal-settings") injectEnergySettingsInProfile();
      _origOpenModalV210(id);
    };
  }

  setTimeout(() => {
    injectEnergySettingsInProfile();
    renderHintForTab("today");
    window.checkMorningEnergyPrompt();
  }, 1200);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      setTimeout(() => window.checkMorningEnergyPrompt(), 500);
    }
  });


  const _origInjectEnergyV210 = injectEnergySettingsInProfile;
  injectEnergySettingsInProfile = function() {
    _origInjectEnergyV210();
    const card = document.getElementById("energy-prompt-settings-card");
    if (!card || document.getElementById("btn-reopen-onboarding-v210")) return;
    const row = card.querySelector("button")?.parentNode;
    if (row) {
      const btn = document.createElement("button");
      btn.id = "btn-reopen-onboarding-v210";
      btn.type = "button";
      btn.className = "btn btn-ghost btn-sm";
      btn.style.cssText = "flex:1; font-size:11px;";
      btn.textContent = "Анкета разделов";
      btn.onclick = () => {
        closeModal("modal-settings");
        if (typeof openOnboardingModal === "function") {
          openOnboardingModal(true);
          setTimeout(() => {
            if (typeof goObStep === "function") goObStep(2);
          }, 50);
        }
      };
      row.appendChild(btn);
    }
  };

  const _origSwitchSetTabV2101 = window.switchSettingsTab;
  window.switchSettingsTab = function(tab) {
    if (typeof _origSwitchSetTabV2101 === "function") {
      _origSwitchSetTabV2101(tab);
    }
    const allTabs = ["general", "reminders", "themes", "vault", "data"];
    allTabs.forEach(k => {
      const btn = document.getElementById("set-tab-" + k);
      const pane = document.getElementById("set-pane-" + k);
      if (btn) btn.classList.toggle("active", k === tab);
      if (pane) pane.style.display = k === tab ? "block" : "none";
    });
    const activePane = document.getElementById("set-pane-" + tab);
    if (activePane) activePane.scrollTop = 0;
    if (tab === "data" && typeof renderSnapshotsList === "function") {
      renderSnapshotsList();
    }
  };

  // ---------- 1. SYNC FINANCE (BUDGET) & FARM (POINTS) VISIBILITY ----------
  function syncModuleVisibilityV2102() {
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

  const _origApplySecVis = window.applySectionVisibility;
  window.applySectionVisibility = function() {
    if (typeof _origApplySecVis === "function") _origApplySecVis();
    syncModuleVisibilityV2102();
  };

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

  const _origSwitchViewV2102 = window.switchView;
  if (typeof _origSwitchViewV2102 === "function") {
    window.switchView = function(v) {
      _origSwitchViewV2102(v);
      updateTodayDateBadge();
    };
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

  function injectTodayWidgetsSettings() {
    const pane = document.getElementById("set-pane-general");
    if (!pane || document.getElementById("today-widgets-settings-card")) return;
    const cfg = ensureTodayWidgetsCfg();
    const card = document.createElement("div");
    card.id = "today-widgets-settings-card";
    card.className = "sub-card";
    card.style.marginBottom = "10px";
    card.innerHTML = `
      <div style="font-weight:700; font-size:12.5px; margin-bottom:8px;">Блоки на экране «Сегодня»</div>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:7px; cursor:pointer;">
        <span>Бюджет дня</span>
        <input type="checkbox" id="tw-chk-budget" ${cfg.budget !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:7px; cursor:pointer;">
        <span>Рабочие смены в календаре</span>
        <input type="checkbox" id="tw-chk-shifts" ${cfg.shifts !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:7px; cursor:pointer;">
        <span>Цитата дня</span>
        <input type="checkbox" id="tw-chk-quotes" ${cfg.quotes !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:8px; cursor:pointer;">
        <span>Блок недели (сводка / план на 7 дней)</span>
        <input type="checkbox" id="tw-chk-weekly" ${cfg.weekly !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span style="font-size:11.5px; color:var(--text-muted);">Формат блока недели:</span>
        <select id="tw-sel-weekly-mode" class="select" style="width:auto; margin:0; padding:4px 8px; font-size:11.5px;" onchange="saveTodayWidgetPrefs()">
          <option value="tasks" ${cfg.weeklyMode === "tasks" ? "selected" : ""}>Задачи на 7 дней</option>
          <option value="stats" ${cfg.weeklyMode !== "tasks" ? "selected" : ""}>Сводка баллов</option>
        </select>
      </div>
    `;
    const anchor = document.getElementById("energy-prompt-settings-card");
    if (anchor && anchor.nextSibling) pane.insertBefore(card, anchor.nextSibling);
    else pane.appendChild(card);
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

    const td = todayStr();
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
        <div class="week-plan-day-row">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:${names.length ? '3px' : '0'};">
            <strong style="font-size:12px; color:${i === 0 ? 'var(--accent-soft)' : 'var(--text-primary)'};">${dayLbl}</strong>
            <span style="font-size:10.5px; color:var(--text-muted);">${names.length ? names.length + ' дел' : 'свободно'}</span>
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
    if (!title || !when) return uiAlert("Укажи текст напоминания и число/дату.");
    if (!Array.isArray(state.reminders)) state.reminders = [];
    state.reminders.push({ id: Date.now(), title, freq, when });
    if (tEl) tEl.value = "";
    if (wEl) wEl.value = "";
    const f = document.getElementById("today-rem-form");
    if (f) f.style.display = "none";
    saveState();
    renderTodayReminders();
    if (typeof renderRemindersList === "function") renderRemindersList();
    showToast("Напоминание добавлено");
  };

  window.renderTodayReminders = function() {
    const list = (state && Array.isArray(state.reminders)) ? state.reminders : [];
    const cnt = document.getElementById("today-rem-count");
    if (cnt) cnt.textContent = list.length;
    const box = document.getElementById("today-reminders-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px;">Напоминаний пока нет. Добавь оплату связи, коммуналку или разовые дела.</div>`;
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
  const _origSyncGlobalNav = window.syncGlobalNavigation;
  if (typeof _origSyncGlobalNav === "function") {
    window.syncGlobalNavigation = function() {
      _origSyncGlobalNav();
      applyTodayWidgetToggles();
    };
  }

  TodayScreen.after(function () {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
    const mp = document.getElementById("mode-pill-btn");
    if (mp && state) {
      const mMap = { survival: "Выживание", normal: "Обычный", turbo: "Турбо" };
      mp.textContent = mMap[state.dayMode] || "Обычный";
    }
  });

  const _origOpenModalV2103 = window.openModal;
  if (typeof _origOpenModalV2103 === "function") {
    window.openModal = function(id) {
      if (id === "modal-settings") injectTodayWidgetsSettings();
      _origOpenModalV2103(id);
    };
  }

  setTimeout(() => {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
  }, 550);

  // ---------- 2. SCROLL TOP ON VIEW SWITCH ----------
  const _origSwitchView = window.switchView;
  window.switchView = function (viewId, navEl) {
    if (typeof _origSwitchView === "function") _origSwitchView(viewId, navEl);
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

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
      const bonusInp = document.getElementById("set-daily-bonus")?.parentElement;
      if (bonusInp) bonusInp.classList.add("pts-hide-when-no-farm");
    }

    // Separate Finance module toggle from Today budget widget toggle
    const finOn = !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const budgetWidgetOn = !(state && state.todayWidgets && state.todayWidgets.budget === false);
    document.body.classList.toggle("no-finance-mode", !finOn);
    document.body.classList.toggle("no-budget-widget", !(finOn && budgetWidgetOn));
  }


  // ---------- 10. PROFILE SETTINGS GEAR BLOCK (BOTTOM OF PROFILE) ----------
  function injectSettingsGearInProfile() {
    const pane = document.getElementById("set-pane-general");
    if (!pane || document.getElementById("v2105-settings-gear")) return;
    const farmOn = isFarmEnabled();
    const card = document.createElement("div");
    card.id = "v2105-settings-gear";
    card.className = "sub-card settings-gear-card";
    card.innerHTML = `
      <div style="display:flex; align-items:center; gap:7px; font-weight:800; font-size:13.5px; margin-bottom:10px;">
        <span>⚙ Настройки и разделы</span>
      </div>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; margin-bottom:10px; cursor:pointer;">
        <span>Система баллов и вкладка «Фарм»</span>
        <input type="checkbox" id="v2105-chk-farm" ${farmOn ? "checked" : ""} onchange="toggleFarmModuleTotal(this.checked)">
      </label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('modal-settings'); openSectionConfig('all');">Вкладки и модули</button>
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('modal-settings'); openOnboardingWizard(true);">Анкета разделов</button>
      </div>
    `;
    pane.appendChild(card);

    // Fix broken v210 button if present
    const brokenObBtn = document.getElementById("btn-reopen-onboarding-v210");
    if (brokenObBtn) {
      brokenObBtn.onclick = () => {
        closeModal("modal-settings");
        if (typeof openOnboardingWizard === "function") openOnboardingWizard(true);
      };
    }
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
  const _origSaveSettingsUx = window.saveSettings;
  window.saveSettings = function () {
    const dobEl = document.getElementById("prof-dob");
    if (dobEl && dobEl.value && typeof window.calcAgeFromDob === "function") {
      state.profile.dob = dobEl.value;
      state.profile.age = window.calcAgeFromDob(dobEl.value, state.profile.age);
    }
    if (typeof _origSaveSettingsUx === "function") _origSaveSettingsUx();
    if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
    scrubPointsUI();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  };

  if (window.TodayScreen && typeof TodayScreen.after === "function") {
    TodayScreen.after(function () {
      fixTodayPlanHeader();
      scrubPointsUI();
    });
  }

  const _origRenderFinanceUx = window.renderFinance;
  window.renderFinance = function () {
    if (typeof _origRenderFinanceUx === "function") _origRenderFinanceUx();
    const chartBox = document.getElementById("fin-chart-bars");
    if (chartBox && typeof curSym === "function" && curSym() !== "₽") {
      chartBox.innerHTML = chartBox.innerHTML.replace(/₽/g, curSym());
    }
    scrubPointsUI();
  };

  const _origOpenModalUx = window.openModal;
  window.openModal = function (id) {
    if (id === "modal-settings") {
      if (typeof window.injectDobInProfile === "function") window.injectDobInProfile();
      injectSettingsGearInProfile();
    } else if (id === "modal-compass-item") {
      if (typeof window.upgradeOrientirModal === "function") window.upgradeOrientirModal();
    } else if (id === "modal-butler-chat") {
      if (typeof window.enhanceHelperChatModal === "function") window.enhanceHelperChatModal();
    }
    if (typeof _origOpenModalUx === "function") _origOpenModalUx(id);
    scrubPointsUI();
  };

  window.isFarmEnabled = isFarmEnabled;
  window.scrubPointsUI = scrubPointsUI;
  window.syncModuleVisibilityV2102 = syncModuleVisibilityV2102;
  window.updateTodayDateBadge = updateTodayDateBadge;
  window.injectEnergySettingsInProfile = injectEnergySettingsInProfile;

  function initUxEnhancements() {
    fixTodayPlanHeader();
    if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
    scrubPointsUI();
    syncModuleVisibilityV2102();
    updateTodayDateBadge();
    if (typeof window.enhanceSummaryCalendarV2102 === "function") window.enhanceSummaryCalendarV2102();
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

})();
