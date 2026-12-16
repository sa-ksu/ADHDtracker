/**
 * Правки по отзывам: видимость бюджета и баллов, удаление задачи из календаря, отмена дела в чате помощника, пул высокой энергии и папка анализов.
 */
// ==================== V2.10.2: USER FEEDBACK FIXES (BUDGET/FARM TOGGLES, TODAY DATE, CALENDAR DELETE, BUTLER CANCEL, HIGH-ENERGY POOL, MEDICAL FILES) ====================
(function() {
  const MONTHS_SHORT_RU = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];

  function formatShortDateRu(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const parts = ds.split("-");
    const mIdx = parseInt(parts[1], 10) - 1;
    const dNum = parseInt(parts[2], 10);
    return `${dNum} ${MONTHS_SHORT_RU[mIdx] || parts[1]}`;
  }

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

  // ---------- 3. SUMMARY CALENDAR: HIGHLIGHT TODAY, DELETE TASKS (SINGLE OR SERIES), HIDE SHIFTS WHEN OFF ----------
  window.deleteTaskFromCalendar = async function(taskId, ds) {
    const t = (state.tasks || []).find(x => String(x.id) === String(taskId));
    if (!t) return;
    const isRepeating = (t.repeat && t.repeat !== "none") || !!t.repKey || !!t.recId;
    if (isRepeating) {
      const delAll = await uiConfirm(`«${t.name}» — это повторяющаяся задача. Удалить все её повторы? (Нажми «Отмена», чтобы удалить только за ${formatShortDateRu(ds)}.)`);
      if (delAll) {
        const baseName = t.name;
        const recId = t.recId;
        state.tasks.filter(x => {
          if (String(x.id) === String(taskId)) return true;
          if (recId && x.recId === recId && !x.done) return true;
          if (x.name === baseName && ((x.repeat && x.repeat !== "none") || x.repKey)) return true;
          return false;
        }).forEach(x => SyncPolicy.noteDeleted(state, "tasks", x.id));
        if (recId) SyncPolicy.noteDeleted(state, "recurring", recId);
        state.tasks = state.tasks.filter(x => {
          if (String(x.id) === String(taskId)) return false;
          if (recId && x.recId === recId && !x.done) return false;
          if (x.name === baseName && ((x.repeat && x.repeat !== "none") || x.repKey)) return false;
          return true;
        });
        if (recId && Array.isArray(state.recurring)) {
          state.recurring = state.recurring.filter(r => r.id !== recId);
        }
        saveState();
        if (typeof renderAll === "function") renderAll();
        showToast(`Все повторы «${baseName}» удалены`);
        return;
      }
    }
    SyncPolicy.noteDeleted(state, "tasks", taskId);
    state.tasks = state.tasks.filter(x => String(x.id) !== String(taskId));
    saveState();
    if (typeof renderAll === "function") renderAll();
    showToast("Задача удалена");
  };

  window.jumpSummaryCalendarToToday = function() {
    if (typeof calViewDate !== "undefined") calViewDate = new Date();
    if (typeof selectedCalDay !== "undefined") selectedCalDay = todayStr();
    if (typeof renderProgressCalendar === "function") renderProgressCalendar();
  };

  function enhanceSummaryCalendarV2102() {
    const td = todayStr();
    const grid = document.getElementById("progress-calendar");
    if (grid) {
      // Highlight today's cell clearly
      grid.querySelectorAll(".month-day").forEach(cell => {
        const oc = cell.getAttribute("onclick") || "";
        if (oc.includes(`'${td}'`)) cell.classList.add("is-today-cell");
      });
    }

    // Add quick "Сегодня" button in calendar controls if viewing another month/day
    const calLbl = document.getElementById("cal-month-label");
    if (calLbl && calLbl.parentNode && !document.getElementById("btn-sumcal-today")) {
      const btn = document.createElement("button");
      btn.id = "btn-sumcal-today";
      btn.type = "button";
      btn.className = "btn btn-ghost btn-pill";
      btn.style.cssText = "font-size:10px; padding:3px 7px;";
      btn.textContent = "Сегодня";
      btn.onclick = (e) => { e.stopPropagation(); window.jumpSummaryCalendarToToday(); };
      calLbl.parentNode.appendChild(btn);
    }

    // Enhance #calendar-day-detail with interactive task rows + delete buttons + conditional shift button
    const box = document.getElementById("calendar-day-detail");
    const ds = (typeof selectedCalDay === "string" && selectedCalDay) ? selectedCalDay : td;
    if (!box || !state) return;

    const dayTasks = (state.tasks || []).filter(t => t.date === ds);
    const layers = state.calLayers || {};
    const finOn = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const shiftsVisible = finOn && layers.shifts !== false;

    // Hide "Отметить смену" / "Убрать смену" button if shifts layer is off
    box.querySelectorAll("button").forEach(b => {
      const oc = b.getAttribute("onclick") || "";
      if (oc.includes("toggleWorkShift") && !shiftsVisible) {
        b.style.display = "none";
      }
    });

    // Inject interactive list of tasks with delete buttons for the selected day
    let listEl = document.getElementById("cal-day-tasks-interactive");
    if (!listEl) {
      listEl = document.createElement("div");
      listEl.id = "cal-day-tasks-interactive";
      listEl.style.marginTop = "6px";
      const footerBtns = box.querySelector('div[style*="justify-content:space-between"][style*="margin-top:8px"]');
      if (footerBtns) box.insertBefore(listEl, footerBtns);
      else box.appendChild(listEl);
    }

    if (dayTasks.length) {
      listEl.innerHTML = dayTasks.map(t => {
        const repBadge = ((t.repeat && t.repeat !== "none") || t.repKey || t.recId) ? ` <span class="tag-pill" style="font-size:9.5px;">повтор</span>` : "";
        return `
          <div class="cal-day-task-row">
            <span style="flex:1; min-width:0; ${t.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">
              ${t.done ? "✓ " : "• "}${t.time ? t.time + " " : ""}${escapeHtml(t.name)}${repBadge}
            </span>
            <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:11px;" title="Удалить задачу" onclick="deleteTaskFromCalendar('${t.id}', '${ds}')">✕</button>
          </div>
        `;
      }).join("");
    } else {
      listEl.innerHTML = "";
    }

    syncModuleVisibilityV2102();
  }

  const _origRenderProgCal = window.renderProgressCalendar;
  if (typeof _origRenderProgCal === "function") {
    window.renderProgressCalendar = function() {
      _origRenderProgCal();
      enhanceSummaryCalendarV2102();
    };
  }
  TodayScreen.after(function () {
    updateTodayDateBadge();
    enhanceSummaryCalendarV2102();
    syncModuleVisibilityV2102();
  });

  // ---------- 4. FIX BUTLER / AKAKY CANCEL & DELETE INTENT ----------
  const _origProcessButlerV2102 = window.processButlerInput;
  window.processButlerInput = function() {
    const inp = document.getElementById("bc-user-msg");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return;
    const low = raw.toLowerCase().replace(/ё/g, "е");

    const isCancelIntent = /(отмен|удал|убер|убра|вычерк|не буду|уничтож)/.test(low);
    if (!isCancelIntent) {
      if (typeof _origProcessButlerV2102 === "function") _origProcessButlerV2102();
      return;
    }

    const stopWords = new Set(["отмени", "отменить", "удали", "удалить", "убери", "убрать", "дела", "дело", "задачу", "задачи", "пожалуйста", "сегодня", "все", "эти", "эту", "это", "не", "буду", "надо", "нужно", "мне", "просто"]);
    const stems = low.split(/[^а-яa-z0-9]+/)
      .filter(w => w.length >= 3 && !stopWords.has(w))
      .map(w => w.length > 5 ? w.slice(0, w.length - 1) : w);

    const td = todayStr();
    const removedNames = [];
    const beforeCount = (state.tasks || []).length;

    if (stems.length === 0 && /(все|эти)/.test(low)) {
      // Cancel all uncompleted tasks for today
      state.tasks = (state.tasks || []).filter(t => {
        if (t.date === td && !t.done) {
          removedNames.push(t.name);
          return false;
        }
        return true;
      });
    } else {
      state.tasks = (state.tasks || []).filter(t => {
        if (t.done) return true;
        const tLow = (t.name || "").toLowerCase().replace(/ё/g, "е");
        const tWords = tLow.split(/[^а-яa-z0-9]+/).filter(w => w.length >= 3);
        const hit = tWords.some(tw => stems.some(s => tw.includes(s) || s.includes(tw)));
        if (hit) {
          removedNames.push(t.name);
          return false;
        }
        return true;
      });
    }

    const replyBox = document.getElementById("bc-reply-box");
    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Помощник" };
    if (removedNames.length) {
      saveState();
      if (typeof renderAll === "function") renderAll();
      const uniq = [...new Set(removedNames)];
      const msg = `Убрано из плана: ${uniq.join(", ")}.`;
      if (replyBox) { replyBox.style.display = "block"; replyBox.textContent = msg; }
      showToast(msg);
    } else {
      const msg = "Не нашёл подходящих невыполненных дел для отмены. Назови ключевое слово из названия задачи.";
      if (replyBox) { replyBox.style.display = "block"; replyBox.textContent = msg; }
    }
    if (inp) inp.value = "";
  };

  // ---------- 5. FIX HIGH-ENERGY / RESOURCE TASKS POOL (ALWAYS SHOW "+ ДОБАВИТЬ" & SHOW SCHEDULED ONES TOO) ----------
  window.openNewHighEnergyTask = function() {
    closeModal("modal-backlog");
    if (typeof openTaskModal === "function") {
      openTaskModal(null, "", 5, null, "");
      const chk = document.getElementById("nt-high-energy");
      if (chk) chk.checked = true;
    }
  };

  window.renderHighEnergyPool = function() {
    const el = document.getElementById("bl-pane-energy");
    if (!el || !state) return;
    const allHeTasks = (state.tasks || []).filter(t => t.highEnergy && !t.done);
    const poolHabits = (state.habits || []).filter(h => h.type === "earn" && h.highEnergy);

    let out = `
      <button type="button" class="btn btn-sm" style="width:100%; margin-bottom:10px;" onclick="openNewHighEnergyTask()">+ Добавить дело для высокой энергии</button>
    `;

    if (!allHeTasks.length && !poolHabits.length) {
      out += `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Список пока пуст. Добавь сюда дела, которые удобно брать в дни с высокой энергией.</div>`;
    } else {
      out += allHeTasks.map(t => {
        const isInPlan = !!t.date;
        return `
          <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:13px;">${escapeHtml(t.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">
                ${isInPlan ? `В плане: ${formatShortDateRu(t.date)}` : "В запасе (для режима «Турбо»)"}
              </div>
            </div>
            <div style="display:flex; gap:5px; flex-shrink:0;">
              ${!isInPlan ? `<button type="button" class="btn btn-ghost btn-pill" onclick="moveBacklogToToday(${t.id})">+ На сегодня</button>` : ""}
              <button type="button" class="mini-icon" onclick="deleteBacklogItem(${t.id})" title="Удалить">✕</button>
            </div>
          </div>
        `;
      }).join("");

      out += poolHabits.map(h => `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:13px;">${escapeHtml(h.name)}</div>
            <div style="font-size:11px; color:var(--text-muted);">Из привычек</div>
          </div>
          <button type="button" class="btn btn-ghost btn-pill" onclick="addHabitToTodayPlan(${h.id}, true)">+ В план</button>
        </div>
      `).join("");
    }

    el.innerHTML = out;
  };

  // ---------- 6. MEDICAL FILES / ANALYSES & CONCLUSIONS FOLDER ----------
  function ensureMedicalFiles() {
    if (!state) return [];
    if (!Array.isArray(state.medicalFiles)) state.medicalFiles = [];
    return state.medicalFiles;
  }

  window.renderMedicalFilesList = function() {
    const files = ensureMedicalFiles();
    const cntEl = document.getElementById("med-files-cnt");
    const box = document.getElementById("med-files-list");
    if (cntEl) cntEl.textContent = files.length;
    if (!box) return;
    if (!files.length) {
      box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); text-align:center; padding:8px;">Пока нет файлов. Загрузи фото анализов, УЗИ или PDF-заключение врача.</div>`;
      return;
    }
    box.innerHTML = files.map(f => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 0; border-bottom:1px solid var(--border-color);">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="openMedicalFileViewer(${f.id})">
          <div style="font-weight:700; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(f.title)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(f.doctor || "Общее")} · ${formatShortDateRu(f.date)} · ${escapeHtml(f.sizeLabel || "")}</div>
        </div>
        <div style="display:flex; gap:5px; flex-shrink:0;">
          <button type="button" class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10.5px;" onclick="openMedicalFileViewer(${f.id})">Открыть</button>
          <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:10.5px;" onclick="deleteMedicalFile(${f.id})">✕</button>
        </div>
      </div>
    `).join("");
  };

  window.handleMedicalFileUpload = async function(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      input.value = "";
      return uiAlert("Файл слишком большой (максимум 12 МБ).");
    }
    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const title = await uiPrompt("Название анализа или заключения:", defaultTitle);
    if (title === null) { input.value = ""; return; }
    const doctor = await uiPrompt("Врач или категория (например: Терапевт, Анализы крови, УЗИ):", "Анализы");

    const reader = new FileReader();
    reader.onload = () => {
      const files = ensureMedicalFiles();
      const kb = Math.max(1, Math.round(file.size / 1024));
      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${kb} КБ`;
      files.unshift({
        id: Date.now(),
        title: (title || defaultTitle).trim(),
        doctor: (doctor || "Общее").trim(),
        fileName: file.name,
        mime: file.type || "application/octet-stream",
        sizeLabel,
        date: todayStr(),
        dataUrl: reader.result
      });
      saveState();
      renderMedicalFilesList();
      showToast("Файл сохранён в «Анализы и заключения»");
    };
    reader.onerror = () => uiAlert("Не удалось прочитать файл.");
    reader.readAsDataURL(file);
    input.value = "";
  };

  window.openMedicalFileViewer = function(id) {
    const f = ensureMedicalFiles().find(x => x.id === id);
    if (!f) return;
    document.getElementById("mfv-title").textContent = f.title;
    document.getElementById("mfv-meta").textContent = `${f.doctor || "Общее"} · ${formatShortDateRu(f.date)} · ${f.fileName || ""}`;
    const body = document.getElementById("mfv-body");
    if (f.mime && f.mime.startsWith("image/")) {
      body.innerHTML = `<img src="${f.dataUrl}" alt="${escapeHtml(f.title)}" style="max-width:100%; border-radius:10px; border:1px solid var(--border-color);">`;
    } else if (f.mime === "application/pdf") {
      body.innerHTML = `<div class="sub-card" style="padding:16px; font-size:12.5px; color:var(--text-muted);">PDF-документ «${escapeHtml(f.fileName)}» (${escapeHtml(f.sizeLabel)}). Нажми «Скачать / Открыть» ниже, чтобы открыть его на телефоне.</div>`;
    } else {
      body.innerHTML = `<div class="sub-card" style="padding:16px; font-size:12.5px; color:var(--text-muted);">Файл «${escapeHtml(f.fileName)}» (${escapeHtml(f.sizeLabel)}). Нажми «Скачать / Открыть» ниже.</div>`;
    }
    const dl = document.getElementById("mfv-download");
    if (dl) {
      dl.href = f.dataUrl;
      dl.download = f.fileName || (f.title + ".bin");
    }
    const delBtn = document.getElementById("mfv-delete-btn");
    if (delBtn) {
      delBtn.onclick = async () => {
        await window.deleteMedicalFile(f.id);
        closeModal("modal-med-file-view");
      };
    }
    openModal("modal-med-file-view");
  };

  window.deleteMedicalFile = async function(id) {
    if (!await uiConfirm("Удалить этот файл из анализов и заключений?")) return;
    state.medicalFiles = ensureMedicalFiles().filter(x => x.id !== id);
    saveState();
    renderMedicalFilesList();
    showToast("Файл удалён");
  };

  const _origRenderDocsV2102 = window.renderDoctorsAndMeds;
  if (typeof _origRenderDocsV2102 === "function") {
    window.renderDoctorsAndMeds = function() {
      _origRenderDocsV2102();
      renderMedicalFilesList();
    };
  }

  // Initial sync after app boot
  setTimeout(() => {
    syncModuleVisibilityV2102();
    updateTodayDateBadge();
    enhanceSummaryCalendarV2102();
    renderMedicalFilesList();
  }, 450);
})();
