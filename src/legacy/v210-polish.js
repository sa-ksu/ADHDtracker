/**
 * Утренний выбор энергии, таймер читалки, который помнит длительность, и подсказки онбординга.
 */
// ==================== V2.1.0: MORNING ENERGY CHECK-IN, PERSISTENT READER TIMER, INTERACTIVE CYCLE HERO, ONBOARDING HINTS ====================
(function() {
  // ---------- 1. PERSISTENT READER TIMER ----------
  function restoreReaderTimerFromState() {
    if (!state) return;
    const savedMin = parseInt(state.readerTimerPresetMin, 10);
    if (!isNaN(savedMin) && savedMin >= 1 && savedMin <= 240) {
      if (typeof readerTimerPresetMin !== "undefined") {
        readerTimerPresetMin = savedMin;
        if (!readerTimerInterval) {
          readerTimerRemSec = savedMin * 60;
        }
      }
      if (typeof updateTimeTimerUI === "function") updateTimeTimerUI();
    }
  }

  const _origSetTimerV210 = window.setCustomReaderTimerMinutes;
  window.setCustomReaderTimerMinutes = async function() {
    if (typeof _origSetTimerV210 === "function") {
      await _origSetTimerV210();
    }
    if (state && typeof readerTimerPresetMin === "number" && readerTimerPresetMin >= 1) {
      state.readerTimerPresetMin = readerTimerPresetMin;
      saveState();
    }
  };

  const _origShowRdrScreenV210 = window.showReaderScreen;
  if (typeof _origShowRdrScreenV210 === "function") {
    window.showReaderScreen = function(screen) {
      if (screen === "read") restoreReaderTimerFromState();
      _origShowRdrScreenV210(screen);
    };
  }
  setTimeout(restoreReaderTimerFromState, 400);

  // ---------- 2. INTERACTIVE CYCLE HERO (SHOW SELECTED DAY + "СЕГОДНЯ" BUTTON) ----------
  const _origRenderCycleV210 = window.renderCycleCalendar;
  window.renderCycleCalendar = function() {
    if (typeof _origRenderCycleV210 === "function") _origRenderCycleV210();
    if (typeof getCycleDayAndPhase !== "function") return;

    const td = todayStr();
    const activeDs = (typeof selectedCycleDayStr === "string" && selectedCycleDayStr) ? selectedCycleDayStr : td;
    const info = getCycleDayAndPhase(activeDs);
    if (!info) return;

    const dayNumEl = document.getElementById("flo-day-num");
    const titleEl = document.getElementById("flo-phase-title");
    const hintEl = document.getElementById("flo-phase-hint");
    const circle = document.querySelector(".flo-circle");

    const isToday = activeDs === td;
    const shortDate = isToday ? "Сегодня" : `${activeDs.slice(8,10)}.${activeDs.slice(5,7)}`;

    if (dayNumEl) dayNumEl.textContent = info.day;
    if (titleEl) {
      titleEl.innerHTML = `${escapeHtml(info.phase)} · ${info.day}-й день` +
        (!isToday ? ` <span style="font-size:11px; opacity:0.8;">(${shortDate})</span>` : "");
    }

    const log = (state && state.cycle && state.cycle.logs && state.cycle.logs[activeDs]) || null;
    const symps = (log && Array.isArray(log.symptoms) && log.symptoms.length) ? log.symptoms.join(", ") : "";
    const note = (log && log.note) ? log.note.trim() : "";

    if (hintEl) {
      let extra = [];
      if (symps) extra.push(`Симптомы: ${symps}`);
      if (note) extra.push(`Заметка: ${note}`);
      hintEl.textContent = extra.length ? extra.join(" · ") : (info.hint || "");
    }

    if (circle) {
      let borderCol = "#4ec9a0";
      let bgCol = "rgba(78, 201, 160, 0.14)";
      if (info.isPeriod || info.cls === "period") {
        borderCol = "#e47a9e";
        bgCol = "rgba(214, 96, 134, 0.16)";
      } else if (info.cls === "ovul") {
        borderCol = "#e6b35c";
        bgCol = "rgba(230, 179, 92, 0.16)";
      } else if (info.cls === "luteal") {
        borderCol = "#9b8fe8";
        bgCol = "rgba(155, 143, 232, 0.15)";
      }
      circle.style.borderColor = borderCol;
      circle.style.background = bgCol;
      if (titleEl) titleEl.style.color = borderCol;
    }

    // Add or toggle compact "Сегодня" button right inside .flo-hero
    const hero = document.querySelector(".flo-hero");
    if (hero) {
      let btn = document.getElementById("btn-cycle-jump-today");
      if (!btn) {
        btn = document.createElement("button");
        btn.id = "btn-cycle-jump-today";
        btn.type = "button";
        btn.className = "btn btn-ghost btn-pill";
        btn.style.cssText = "font-size:10.5px; padding:4px 9px; flex-shrink:0; align-self:flex-start;";
        btn.textContent = "Сегодня";
        btn.onclick = () => {
          if (typeof jumpCycleToMonth === "function") jumpCycleToMonth(todayStr());
          else if (typeof selectCycleDay === "function") selectCycleDay(todayStr());
        };
        hero.appendChild(btn);
      }
      btn.style.display = isToday ? "none" : "inline-flex";
    }
  };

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

  // ---------- 5. INTUITIVE ONBOARDING QUESTIONNAIRE (PLANNER / ALL / CUSTOM PRIORITIES) ----------
  let obQuickMode = "all";

  window.syncObFitnessCheck = function(isOn) {
    const calChk = document.getElementById("ob-mod-calories");
    if (calChk) calChk.checked = !!isOn;
  };

  window.selectObQuickMode = function(mode) {
    obQuickMode = mode;
    ["planner", "all", "custom"].forEach(m => {
      const btn = document.getElementById("ob-mode-" + m);
      if (btn) btn.classList.toggle("active", m === mode);
    });
    const customBox = document.getElementById("ob-custom-priorities");
    if (customBox) customBox.style.display = mode === "custom" ? "block" : "none";

    const setChk = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!val;
    };

    if (mode === "planner") {
      setChk("ob-mod-farm", true);
      setChk("ob-mod-study", false);
      setChk("ob-mod-vuz", false);
      setChk("ob-mod-body", false);
      setChk("ob-mod-cycle", false);
      setChk("ob-mod-finance", false);
      setChk("ob-mod-calories", false);
    } else if (mode === "all") {
      const isMale = typeof obSelectedGender !== "undefined" && obSelectedGender === "male";
      const partnerOn = !!(document.getElementById("ob-partner-enabled")?.checked);
      setChk("ob-mod-farm", true);
      setChk("ob-mod-study", true);
      setChk("ob-mod-vuz", false);
      setChk("ob-mod-body", true);
      setChk("ob-mod-cycle", isMale ? partnerOn : true);
      setChk("ob-mod-finance", true);
      setChk("ob-mod-calories", true);
    }
  };

  const _origFinishObV210 = window.finishOnboarding;
  window.finishOnboarding = function() {
    const bodyFitnessOn = !!(document.getElementById("ob-mod-body")?.checked);
    const cycleHealthOn = !!(document.getElementById("ob-mod-cycle")?.checked);
    const vuzOn = !!(document.getElementById("ob-mod-vuz")?.checked);
    const studyOn = !!(document.getElementById("ob-mod-study")?.checked) || vuzOn;

    // If user enabled health/cycle without fitness, keep body tab visible but hide weight/steps
    if (cycleHealthOn && !bodyFitnessOn) {
      const bEl = document.getElementById("ob-mod-body");
      if (bEl) bEl.checked = true;
    }
    if (vuzOn) {
      const sEl = document.getElementById("ob-mod-study");
      if (sEl) sEl.checked = true;
    }

    if (typeof _origFinishObV210 === "function") _origFinishObV210();

    if (state && state.sectionConfig) {
      if (!state.sectionConfig.body) state.sectionConfig.body = {};
      state.sectionConfig.body.weight = bodyFitnessOn;
      state.sectionConfig.body.steps = bodyFitnessOn;
      state.sectionConfig.body.doctors = cycleHealthOn || bodyFitnessOn;
      state.sectionConfig.calories = bodyFitnessOn && !!(document.getElementById("ob-mod-calories")?.checked);
      if (!state.sectionConfig.nav) state.sectionConfig.nav = {};
      state.sectionConfig.nav.body = bodyFitnessOn || cycleHealthOn;
      state.sectionConfig.nav.study = studyOn;
      saveState();
      if (typeof applySectionVisibility === "function") applySectionVisibility();
      if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
      if (typeof applyCalorieVisibility === "function") applyCalorieVisibility();
      if (typeof renderAll === "function") renderAll();
    }
  };

  // Add "Пройти анкету настройки" button into Profile card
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

})();
