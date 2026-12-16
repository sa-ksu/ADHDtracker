/**
 * Переключатели блоков «Сегодня», план на 7 дней, напоминания на главном, обильность цикла и склейка шагов из двух старых хранилищ.
 */
// ==================== V2.10.3: TODAY WIDGET TOGGLES, WEEKLY TASKS VIEW, REMINDERS ON TODAY, CYCLE FLOW INTENSITY, FULL DATA SYNC ====================
(function() {
  const MONTHS_SHORT_RU = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
  const DAYS_SHORT_RU = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];

  function fmtRuDate(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const p = ds.split("-");
    return `${parseInt(p[2], 10)} ${MONTHS_SHORT_RU[parseInt(p[1], 10) - 1] || p[1]}`;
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

  // ---------- 4. SHOW REPEATING TASKS (t.repeat) INSIDE "РЕГУЛЯРНЫЕ ДЕЛА" ----------
  const _origRenderRecV2103 = window.renderRecurringList;
  if (typeof _origRenderRecV2103 === "function") {
    window.renderRecurringList = function() {
      _origRenderRecV2103();
      const box = document.getElementById("recurring-list");
      if (!box || !state) return;
      const repTasks = (state.tasks || []).filter(t => t.repeat && t.repeat !== "none");
      // Deduplicate by name+repeat
      const seen = new Set();
      const uniqRep = [];
      repTasks.forEach(t => {
        const key = `${t.name}|${t.repeat}`;
        if (!seen.has(key)) { seen.add(key); uniqRep.push(t); }
      });
      const badge = document.getElementById("rec-count-badge");
      if (badge) badge.textContent = (state.recurring || []).length + uniqRep.length;
      if (!uniqRep.length) return;

      const repLbls = { daily: "Каждый день", weekly: "Каждую неделю", monthly: "Каждый месяц" };
      const sec = document.createElement("div");
      sec.style.marginTop = "8px";
      sec.innerHTML = `<div style="font-size:11px; font-weight:700; color:var(--text-muted); margin-bottom:5px;">Повторяющиеся задачи из плана:</div>` +
        uniqRep.map(t => `
          <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:12.5px;">${escapeHtml(t.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">${repLbls[t.repeat] || t.repeat}</div>
            </div>
            <button type="button" class="mini-icon" title="Удалить серию повторов" onclick="deleteRepeatingTaskSeries('${escapeAttr(t.name)}')">✕</button>
          </div>
        `).join("");
      box.appendChild(sec);
    };
  }

  window.deleteRepeatingTaskSeries = async function(name) {
    if (!await uiConfirm(`Удалить все повторы задачи «${name}»?`)) return;
    (state.tasks || []).filter(t => t.name === name && ((t.repeat && t.repeat !== "none") || t.repKey || !t.done)).forEach(t => SyncPolicy.noteDeleted(state, "tasks", t.id));
    state.tasks = (state.tasks || []).filter(t => !(t.name === name && ((t.repeat && t.repeat !== "none") || t.repKey || !t.done)));
    saveState();
    if (typeof renderAll === "function") renderAll();
    showToast(`Повторы «${name}» удалены`);
  };

  // ---------- 5. CYCLE FLOW INTENSITY (СКУДНЫЕ / УМЕРЕННЫЕ / ОБИЛЬНЫЕ) ----------
  window.setCycleFlowLevel = function(ds, level) {
    if (!state.cycle.logs) state.cycle.logs = {};
    if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "" };
    state.cycle.logs[ds].flow = state.cycle.logs[ds].flow === level ? "" : level;
    saveState();
    if (typeof renderCycleCalendar === "function") renderCycleCalendar();
  };

  const _origRenderCycleBarV2103 = window.renderCycleDayBar;
  if (typeof _origRenderCycleBarV2103 === "function") {
    window.renderCycleDayBar = function() {
      _origRenderCycleBarV2103();
      const bar = document.getElementById("cycle-selected-day-bar");
      if (!bar || !state) return;
      const ds = selectedCycleDayStr || todayStr();
      const log = (state.cycle && state.cycle.logs && state.cycle.logs[ds]) || {};
      const curFlow = log.flow || "";
      const levels = [
        ["light", "Скудные"],
        ["medium", "Умеренные"],
        ["heavy", "Обильные"]
      ];
      const flowDiv = document.createElement("div");
      flowDiv.style.cssText = "display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:8px;";
      flowDiv.innerHTML = `<span style="font-size:11px; color:var(--text-muted); margin-right:2px;">Обильность:</span>` +
        levels.map(([k, lbl]) => `
          <button type="button" class="seg-pill ${curFlow === k ? 'active' : ''}" style="padding:3px 9px; font-size:11px;" onclick="setCycleFlowLevel('${ds}', '${k}')">${lbl}</button>
        `).join("");
      const inp = bar.querySelector("input");
      if (inp) bar.insertBefore(flowDiv, inp);
      else bar.appendChild(flowDiv);
    };
  }

  // ---------- 6. SYNC BOOKS <-> READERBOOKS & STEPSLOG <-> STEPSHISTORY ----------
  const _origToggleBookReadV2103 = window.toggleCurrentBookReadStatus;
  if (typeof _origToggleBookReadV2103 === "function") {
    window.toggleCurrentBookReadStatus = function() {
      _origToggleBookReadV2103();
      const rb = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
      if (rb && Array.isArray(state.books)) {
        const linked = state.books.find(b => b.readerBookId === rb.id || (b.title && b.title.toLowerCase() === (rb.title || "").toLowerCase()));
        if (linked) {
          linked.shelf = rb.isRead ? "read" : "reading";
          saveState();
          if (typeof renderBooks === "function") renderBooks();
        }
      }
    };
  }

  const _origDelReaderBookV2103 = window.deleteCurrentReaderBook;
  if (typeof _origDelReaderBookV2103 === "function") {
    window.deleteCurrentReaderBook = async function() {
      const delId = activeReaderBookId;
      await _origDelReaderBookV2103();
      const stillExists = (state.readerBooks || []).some(x => x.id === delId);
      if (!stillExists && Array.isArray(state.books)) {
        state.books.forEach(b => {
          if (b.readerBookId === delId) delete b.readerBookId;
        });
        saveState();
        if (typeof renderBooks === "function") renderBooks();
      }
    };
  }

  function unifyStepsStores() {
    if (!state || !state.body) return;
    if (!state.body.stepsLog) state.body.stepsLog = {};
    if (!state.stepsHistory) state.stepsHistory = {};
    const allDates = new Set([...Object.keys(state.body.stepsLog), ...Object.keys(state.stepsHistory)]);
    allDates.forEach(ds => {
      const v1 = Number(state.body.stepsLog[ds]) || 0;
      const v2 = Number(state.stepsHistory[ds]) || 0;
      const best = Math.max(v1, v2);
      if (best > 0) {
        state.body.stepsLog[ds] = best;
        state.stepsHistory[ds] = best;
      }
    });
  }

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
    unifyStepsStores();
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
  }, 550);
})();
