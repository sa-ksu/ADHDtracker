// ==================== 6. TODAY SCREEN, PLANNER DAY SWITCHER & TASK DRAG REORDER ====================
let plannerViewDate = null;

function getPlannerDate() {
  const lTd = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  return plannerViewDate || lTd;
}

function shiftPlannerDay(delta) {
  const cur = getPlannerDate();
  const lTd = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const next = addDaysToStr(cur, delta);
  plannerViewDate = (next === lTd) ? null : next;
  renderToday();
}

function resetPlannerDayToToday() {
  plannerViewDate = null;
  renderToday();
}

function openTaskModalForPlannerDate() {
  openTaskModal(null, "", 5, null, getPlannerDate());
}

function sortPlannerTasks(list) {
  return list.slice().sort((a, b) => {
    const aHasOrd = typeof a.sortOrder === "number";
    const bHasOrd = typeof b.sortOrder === "number";
    if (aHasOrd && bHasOrd && a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (aHasOrd && !bHasOrd) return -1;
    if (!aHasOrd && bHasOrd) return 1;
    const aClosed = !!(a.done || a.failed);
    const bClosed = !!(b.done || b.failed);
    if (aClosed !== bClosed) return aClosed ? 1 : -1;
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time && !b.time) return -1;
    if (!a.time && b.time) return 1;
    return 0;
  });
}

// ==================== 6. MICRO-HINTS & TODAY ====================
function renderMicroHint(containerId, hintKey, text) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (state.uiPrefs.dismissedHints && state.uiPrefs.dismissedHints[hintKey]) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = `<div class="micro-hint"><span>${text}</span><span style="cursor:pointer; font-weight:800;" onclick="dismissMicroHint('${hintKey}', '${containerId}')">✕</span></div>`;
}

function dismissMicroHint(hintKey, containerId) {
  if (!state.uiPrefs.dismissedHints) state.uiPrefs.dismissedHints = {};
  state.uiPrefs.dismissedHints[hintKey] = true;
  saveState();
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = "";
}

function resetMicroHints() {
  state.uiPrefs.dismissedHints = {};
  saveState();
  renderAll();
  showToast("Подсказки по интерфейсу возвращены");
}

function startTwoMinuteQuickWin() {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const candidates = state.tasks.filter(t => t.date === td && !t.done).sort((a, b) => a.pts - b.pts);
  const pick = candidates[0] || state.habits.filter(h => h.type === "earn" && h.pts <= 3)[0];
  if (!pick) return uiAlert("Все дела закрыты!");
  singleFocusMode = true;
  if (!candidates.length) {
    state.tasks.push({ id: Date.now(), name: pick.name, pts: pick.pts, done: false, date: td, time: "", highEnergy: false, postpones: 0 });
    saveState();
  }
  singleFocusIdx = 0;
  renderToday();
  renderTodayCalorieWidget(todayStr());
  summonButler(`Старт на 2 минуты: просто начни «${pick.name}» (+${pick.pts} б.).`);
}

function openMorningCheckin() {
  const tdInfo = getCycleDayAndPhase(todayStr());
  const hintEl = document.getElementById("morning-cycle-hint");
  if (tdInfo.isPeriod || tdInfo.isPms) {
    hintEl.textContent = `Сегодня ${tdInfo.day}-й день цикла (${tdInfo.phase}). Можно включить «Лёгкий» режим и сократить норму новых слов вдвое.`;
  } else {
    hintEl.textContent = `Сегодня ${tdInfo.day}-й день цикла (${tdInfo.phase}). Выберите режим дня:`;
  }
  openModal("modal-morning");
}

function renderToday() {
  const focusQuest = state.quests.find(q => q.focus) || state.quests[0];
  document.getElementById("today-main-focus").textContent = focusQuest
    ? `${focusQuest.title} (${Math.round((focusQuest.cur / Math.max(1, focusQuest.target)) * 100)}%)`
    : "Выбрать цель в разделе «Ориентиры»";

  const modeLabels = { survival: "Лёгкий", normal: "Обычный", turbo: "Активный" };
  document.getElementById("mode-pill-btn").textContent = modeLabels[state.dayMode] || "Обычный";
  document.getElementById("btn-adhd-focus").classList.toggle("active", singleFocusMode);

  renderMicroHint("hint-today-swipe", "today_swipe", "Свайп вправо по делу — выполнить, влево — перенести на завтра без лишних кликов.");

  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const pDate = getPlannerDate();
  const isPlannerToday = (pDate === td);

  const pTitleEl = document.getElementById("planner-day-title");
  if (pTitleEl) {
    if (isPlannerToday) {
      const nightOn = typeof isNightOverlapNow === "function" && isNightOverlapNow();
      if (nightOn) {
        const bh = String(getDayBoundaryHour()).padStart(2, "0");
        pTitleEl.textContent = `План за ${fmtDdMm(td)} (до ${bh}:00)`;
      } else {
        pTitleEl.textContent = "План на сегодня";
      }
    } else if (pDate === addDaysToStr(td, 1)) pTitleEl.textContent = `План на завтра (${fmtDdMm(pDate)})`;
    else if (pDate === addDaysToStr(td, -1)) pTitleEl.textContent = `План за ${fmtDdMm(pDate)}`;
    else pTitleEl.textContent = `План на ${fmtDdMm(pDate)}`;
  }

  const nowTime = new Date().toTimeString().slice(0, 5);
  const allTodayTasks = state.tasks.filter(t => t.date === td);
  const allPlannerTasks = state.tasks.filter(t => t.date === pDate);
  const todayTasks = allPlannerTasks.filter(t => !t.hidden);
  todayTasks.splice(0, todayTasks.length, ...sortPlannerTasks(todayTasks));

  const done = allTodayTasks.filter(t => t.done).length;
  const total = allTodayTasks.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  document.getElementById("day-pct").textContent = pct + "%";
  document.getElementById("day-count").textContent = `${done} / ${total}`;
  document.getElementById("day-ring").style.strokeDashoffset = 226.19 * (1 - pct / 100);

  const budgetCats = new Set((state.finCategories.expense || []).filter(c => c.countsBudget !== false).map(c => c.name));
  const todayExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
  const budget = state.dailyBudget || 300;
  document.getElementById("budget-numbers").textContent = `${todayExp} / ${budget} ₽`;
  document.getElementById("budget-bar").style.width = Math.min(100, (todayExp / budget) * 100) + "%";
  document.getElementById("budget-bar").style.background = todayExp > budget ? "var(--danger)" : "linear-gradient(90deg,var(--accent-btn),var(--accent-main))";

  const bBtn = document.getElementById("btn-claim-budget");
  if (state.budgetBonusClaimedDate === td) {
    bBtn.textContent = "Бонус получен"; bBtn.disabled = true;
  } else if (todayExp === 0) {
    document.getElementById("budget-badge").textContent = "+25 б. за 0 ₽";
    bBtn.textContent = "Забрать +25 б."; bBtn.disabled = false;
  } else if (todayExp <= budget) {
    document.getElementById("budget-badge").textContent = `+10 б. (≤${budget} ₽)`;
    bBtn.textContent = "Забрать +10 б."; bBtn.disabled = false;
  } else {
    document.getElementById("budget-badge").textContent = "Лимит превышен";
    bBtn.textContent = "Лимит превышен"; bBtn.disabled = true;
  }

  const focusPane = document.getElementById("single-focus-pane");
  const listEl = document.getElementById("today-list");

  if (singleFocusMode) {
    listEl.style.display = "none";
    focusPane.style.display = "block";
    const pending = todayTasks.filter(t => !t.done && !t.failed);
    if (!pending.length) {
      focusPane.innerHTML = `<div class="sub-card" style="text-align:center; padding:18px;"><strong>Все дела на сегодня выполнены!</strong><br><button class="btn btn-sm" style="margin-top:8px;" onclick="toggleSingleFocusMode()">Вернуться к списку</button></div>`;
    } else {
      const cur = pending[singleFocusIdx % pending.length];
      focusPane.innerHTML = `
        <div class="sub-card" style="text-align:center; padding:18px; border-color:var(--accent-soft);">
          <div style="font-size:11px; color:var(--text-muted); margin-bottom:6px;">В фокусе 1 задача из ${pending.length}</div>
          <div style="font-size:17px; font-weight:800; margin-bottom:6px;">${escapeHtml(cur.name)}</div>
          <div style="font-size:12px; color:var(--accent-soft); margin-bottom:14px;">Награда: +${cur.pts} б. ${cur.time ? `· В ${cur.time}` : ""}</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <button class="btn btn-ghost" onclick="singleFocusIdx++; renderToday();">Не сейчас →</button>
            <button class="btn" onclick="toggleTask(${cur.id})">✓ Выполнено</button>
          </div>
        </div>
      `;
    }
  } else {
    focusPane.style.display = "none";
    listEl.style.display = "block";
    const pDow = new Date(pDate + "T12:00:00").getDay();
    const virtualRecs = !isPlannerToday
      ? (state.recurring || []).filter(r => (r.days || []).includes(pDow) && !allPlannerTasks.some(t => t.recId === r.id || t.name === r.name))
      : [];

    if (!todayTasks.length && !virtualRecs.length) {
      listEl.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px 0;">${isPlannerToday ? "На сегодня задач нет." : `На ${fmtDdMm(pDate)} задач нет.`}</div>`;
    } else {
      const explicitHtml = todayTasks.map(t => {
        const isFailed = !!t.failed && !t.done;
        const overdue = isPlannerToday && !t.done && !isFailed && t.time && t.time < nowTime;
        return `
        <div class="task-row" id="trow-${t.id}" data-task-id="${t.id}" ontouchstart="tTouchStart(event,${t.id})" ontouchend="tTouchEnd(event,${t.id})">
          <span class="task-drag-handle" title="Перетащить">⋮⋮</span>
          <div class="task-left" onclick="toggleTask(${t.id})">
            <div class="chk ${t.done ? "done" : (isFailed ? "failed" : "")}">${t.done ? "✓" : (isFailed ? "✕" : "")}</div>
            <div style="min-width:0;">
              <div class="task-name ${t.done ? "done" : (isFailed ? "failed" : "")}">${escapeHtml(t.name)}</div>
              <div class="task-meta">
                ${t.time ? `<span class="tag-pill ${overdue ? 'time-overdue' : ''}">${t.time}${t.remindBefore > 0 ? " (" + formatRemindShort(t.remindBefore) + ")" : ""}</span>` : ""}
                ${isFailed ? `<span class="tag-pill" style="color:var(--danger); border-color:var(--danger);">не выполнено</span>` : (isFarmModeOn() ? `<span class="pts-hide-when-no-farm">+${t.pts} б.</span>` : "")}
                ${t.highEnergy ? `<span class="tag-pill">⚡ На высокую энергию</span>` : ""}
                ${t.postpones ? `<span class="tag-pill">перенос: ${t.postpones}</span>` : ""}
              </div>
            </div>
          </div>
          <div style="display:flex; gap:5px;">
            <button class="mini-icon" onclick="openTaskModal(${t.id})" title="Редактировать">✎</button>
            <button class="mini-icon" onclick="postponeTask(${t.id})" title="Перенести на завтра">→</button>
            <button class="mini-icon" style="${isFailed ? "border-color:var(--danger); color:var(--danger);" : ""}" onclick="dismissOrDeleteTask(${t.id})" title="${t.highEnergy ? "Убрать в запас" : (isFailed ? "Скрыть из списка" : "Отметить как невыполненное")}">✕</button>
          </div>
        </div>
      `}).join("");
      const recHtml = virtualRecs.map(r => `
        <div class="task-row" data-rec-id="${r.id}" data-rec-date="${pDate}">
          <span class="task-drag-handle" title="Перетащить">⋮⋮</span>
          <div class="task-left" onclick="completeRecurringForDate(${r.id}, '${pDate}')">
            <div class="chk"></div>
            <div style="min-width:0;">
              <div class="task-name">↻ ${escapeHtml(r.name)}</div>
              <div class="task-meta">
                ${r.time ? `<span class="tag-pill">${r.time}</span>` : ""}
                ${isFarmModeOn() ? `<span class="pts-hide-when-no-farm">+${r.pts || 3} б. · </span>` : ""}<span>регулярное</span>
              </div>
            </div>
          </div>
          <div style="display:flex; gap:5px;">
            <button class="mini-icon" onclick="openRecurringModal(${r.id})" title="Редактировать">✎</button>
            <button class="mini-icon" onclick="skipRecurringForDate(${r.id}, '${pDate}')" title="Пропустить на этот день">✕</button>
          </div>
        </div>`).join("");
      listEl.innerHTML = explicitHtml + recHtml;
    }
  }

  renderTodayCalorieWidget(td);
  renderRecurringList();
  renderProgressCalendar();
  renderWeeklyStats();
  renderQuote();
  if (window.TodayScreen) TodayScreen.flush();
}

let tSwipeX = 0;
function toggleTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  if (!t.done && (!t.pts || t.pts <= 0)) {
    t.done = true;
    t.failed = false;
    t.hidden = false;
    recordHistoryDay(0, 1);
    saveState(); renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const left = state.tasks.filter(x => x.date === td && !x.done).length;
    if (left === 0 && typeof window.triggerButlerEvent === "function") window.triggerButlerEvent("day_complete");
    else showToast(`Выполнено: ${t.name}`);
    return;
  }
  const _wasDone = t.done;
  if (!t.done) {
    t.done = true;
    t.failed = false;
    t.hidden = false;
    if (t.doctorLink) {
      const doc = state.doctors.find(d => d.id === t.doctorLink.docId);
      const grp = doc && doc.groups && doc.groups[t.doctorLink.gIdx];
      if (grp && grp.subitems[t.doctorLink.sIdx]) grp.subitems[t.doctorLink.sIdx].done = true;
    }
    if (t.vuzLink) {
      const subj = state.vuz.find(v => v.id === t.vuzLink.subjId);
      if (subj && subj.subtasks[t.vuzLink.sIdx]) subj.subtasks[t.vuzLink.sIdx].done = true;
    }
    earnAction(t.pts, t.name, {
      taskId: t.id, checkDayComplete: true,
      doctorId: t.doctorLink ? t.doctorLink.docId : null,
      doctorLink: t.doctorLink || null,
      vuzLink: t.vuzLink || null
    });
  } else {
    t.done = false;
    state.points = formatPts(Math.max(0, state.points - t.pts));
    recordHistoryDay(-t.pts, -1);
    saveState(); renderAll();
  }
  if (!_wasDone && typeof window.triggerButlerEvent === "function") {
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const left = state.tasks.filter(x => x.date === td && !x.done).length;
    if (left === 0) window.triggerButlerEvent("day_complete");
  }
}

function dismissOrDeleteTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  if (t.highEnergy) {
    t.date = "";
    t.failed = false;
    t.hidden = false;
    saveState(); renderToday();
    showToast("Задача убрана в запас");
    return;
  }
  if (!t.failed) {
    t.failed = true;
    t.done = false;
    t.hidden = false;
    saveState();
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast("Отмечено как невыполненное (повторный ✕ скроет из списка)");
  } else {
    t.hidden = true;
    saveState();
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast("Скрыто из списка на сегодня (осталось в календаре)");
  }
}

function deleteTaskFromModal() {
  const editId = document.getElementById("tsk-edit-id")?.value;
  if (!editId) return;
  const idNum = isNaN(Number(editId)) ? editId : Number(editId);
  if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "tasks", idNum);
  state.tasks = (state.tasks || []).filter(x => String(x.id) !== String(editId));
  saveState();
  closeModal("modal-task");
  renderAll();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("Задача удалена");
}

function postponeTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t || t.done) return;
  const curPostpones = t.postpones || 0;
  if (t.highEnergy || (state.dayMode === "survival" && !t.survivalProtected)) {
    if (!t.highEnergy) t.survivalProtected = true;
    t.postpones = curPostpones + 1;
    t.date = addDaysToStr(t.date || (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()), 1);
    saveState(); renderToday();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(`Перенесено на завтра (переносов: ${t.postpones})`);
    return;
  }
  t.postpones = curPostpones + 1;
  t.pts = formatPts(Math.max(0.5, t.pts / 2));
  t.date = addDaysToStr(t.date || (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()), 1);
  saveState(); renderToday();
  showToast(isFarmModeOn() ? `Перенесено на завтра (награда ${t.pts} б.)` : "Перенесено на завтра");
  const _pt = state.tasks.find(x => x.id === id);
  if (_pt && typeof window.triggerButlerEvent === "function") window.triggerButlerEvent("task_postponed", { name: _pt.name, targetDate: _pt.date });
}

function formatRemindShort(mins) {
  const m = parseInt(mins, 10) || 0;
  if (m <= 0) return "";
  if (m >= 1440) return "−1 д";
  if (m >= 60) return `−${Math.round(m / 60)} ч`;
  return `−${m} м`;
}

function onTaskTimeInputChange() {
  const tVal = (document.getElementById("nt-time")?.value || "").trim();
  const wrap = document.getElementById("nt-remind-wrap");
  if (wrap) wrap.style.display = tVal ? "block" : "none";
}

let taskEntryMode = "single";

function setTaskEntryMode(mode) {
  taskEntryMode = mode === "bulk" ? "bulk" : "single";
  const singlePane = document.getElementById("nt-single-pane");
  const bulkPane = document.getElementById("nt-bulk-pane");
  const bSingle = document.getElementById("nt-mode-single");
  const bBulk = document.getElementById("nt-mode-bulk");
  const moreBtn = document.getElementById("btn-save-task-more");
  const saveBtn = document.getElementById("btn-save-task-main");
  const isEdit = !!(document.getElementById("tsk-edit-id")?.value);
  if (singlePane) singlePane.style.display = taskEntryMode === "single" ? "block" : "none";
  if (bulkPane) bulkPane.style.display = taskEntryMode === "bulk" ? "block" : "none";
  if (bSingle) bSingle.classList.toggle("active", taskEntryMode === "single");
  if (bBulk) bBulk.classList.toggle("active", taskEntryMode === "bulk");
  if (moreBtn) moreBtn.style.display = (!isEdit && taskEntryMode === "single") ? "inline-flex" : "none";
  if (saveBtn) saveBtn.textContent = taskEntryMode === "bulk" ? "Добавить список" : "Сохранить";
  const rWrap = document.getElementById("nt-remind-wrap");
  if (rWrap) {
    if (taskEntryMode === "bulk") rWrap.style.display = "block";
    else onTaskTimeInputChange();
  }
}

function renderTaskQuickDateChips() {
  const box = document.getElementById("nt-quick-dates");
  const dateInp = document.getElementById("nt-date");
  if (!box || !dateInp) return;
  const lTd = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const calTd = todayStr();
  const nextD = addDaysToStr(lTd, 1);
  const curVal = dateInp.value;
  const chips = [
    { ds: lTd, label: lTd !== calTd ? `Текущий день (${fmtDdMm(lTd)})` : `Сегодня (${fmtDdMm(lTd)})` },
    { ds: nextD, label: lTd !== calTd ? `Новый день (${fmtDdMm(nextD)})` : `Завтра (${fmtDdMm(nextD)})` },
    { ds: "", label: "Без даты (список)" }
  ];
  box.innerHTML = chips.map(c => `
    <button type="button" class="seg-pill ${curVal === c.ds ? "active" : ""}" style="padding:3px 9px; font-size:11px;" onclick="pickTaskQuickDate('${c.ds}')">${c.label}</button>
  `).join("");
}

function pickTaskQuickDate(ds) {
  const dateInp = document.getElementById("nt-date");
  if (dateInp) dateInp.value = ds;
  renderTaskQuickDateChips();
}

function openTaskModal(editId = null, presetName = "", presetPts = 5, presetMeta = null, presetDate = null) {
  window._pendingTaskMeta = presetMeta;
  document.getElementById("tsk-edit-id").value = editId || "";
  const delTaskBtn = document.getElementById("btn-del-task");
  if (delTaskBtn) delTaskBtn.style.display = editId ? "inline-flex" : "none";
  const moreBtn = document.getElementById("btn-save-task-more");
  if (moreBtn) moreBtn.style.display = editId ? "none" : "inline-flex";
  if (editId) {
    const t = state.tasks.find(x => x.id === editId);
    if (!t) return;
    document.getElementById("tsk-modal-title").textContent = "Редактировать задачу";
    document.getElementById("nt-name").value = t.name;
    document.getElementById("nt-pts").value = t.pts;
    document.getElementById("nt-date").value = t.date || "";
    document.getElementById("nt-time").value = t.time || "";
    const rb = document.getElementById("nt-remind-before"); if (rb) rb.value = String(t.remindBefore || 0);
    document.getElementById("nt-repeat").value = t.repeat || "none";
    document.getElementById("nt-month-day").value = t.repeatDom || 1;
    document.getElementById("nt-high-energy").checked = !!t.highEnergy;
  } else {
    document.getElementById("tsk-modal-title").textContent = "Новая задача";
    document.getElementById("nt-name").value = presetName;
    document.getElementById("nt-pts").value = presetPts;
    document.getElementById("nt-date").value = presetDate !== null ? presetDate : (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr());
    document.getElementById("nt-time").value = "";
    const rb = document.getElementById("nt-remind-before"); if (rb) rb.value = "0";
    document.getElementById("nt-repeat").value = "none";
    document.getElementById("nt-month-day").value = new Date().getDate();
    document.getElementById("nt-high-energy").checked = false;
  }
  const modeRow = document.getElementById("nt-mode-row");
  if (modeRow) modeRow.style.display = editId ? "none" : "flex";
  const bulkTa = document.getElementById("nt-bulk-text");
  if (bulkTa) bulkTa.value = "";
  setTaskEntryMode("single");
  onTaskRepeatSelectChange();
  onTaskTimeInputChange();
  renderTaskQuickDateChips();
  openModal("modal-task");
}

function saveTask(keepOpen = false) {
  const editId = document.getElementById("tsk-edit-id").value;
  const pts = parseFloat(document.getElementById("nt-pts").value) || 3;
  const date = document.getElementById("nt-date").value;
  const highEnergyChk = document.getElementById("nt-high-energy").checked;

  if (!editId && taskEntryMode === "bulk") {
    const rawLines = (document.getElementById("nt-bulk-text")?.value || "")
      .split(/\r?\n/)
      .map(s => s.trim().replace(/^(?:[-•*]+\s*|\d+[.)]\s+)/, "").trim())
      .filter(Boolean);
    if (!rawLines.length) return uiAlert("Введите хотя бы одну задачу (по одной на строку).");
    const advMin = parseInt(document.getElementById("nt-remind-before")?.value, 10) || 0;
    let added = 0;
    rawLines.forEach((line, idx) => {
      let itemTime = "";
      let itemName = line;
      const tm = line.match(/^(\d{1,2}:\d{2})\s*[-—–:]?\s*(.+)$/);
      if (tm) {
        const [hh, mm] = tm[1].split(":").map(Number);
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
          itemTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
          itemName = tm[2].trim();
        }
      }
      if (!itemName) return;
      state.tasks.push({
        id: Date.now() + idx + Math.random(),
        name: itemName,
        pts,
        done: false,
        date,
        time: itemTime,
        remindBefore: itemTime ? advMin : 0,
        repeat: "none",
        repeatDom: 1,
        repeatDow: date ? new Date(date + "T12:00:00").getDay() : new Date().getDay(),
        highEnergy: highEnergyChk,
        postpones: 0
      });
      added++;
    });
    if (!added) return uiAlert("Введите корректные названия задач.");
    saveState();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    renderAll();
    closeModal("modal-task");
    showToast(`Добавлено задач: ${added}${date ? " на " + fmtDdMm(date) : ""}`);
    return;
  }

  const name = document.getElementById("nt-name").value.trim();
  if (!name) return uiAlert("Введите название задачи.");
  const time = document.getElementById("nt-time").value;
  const remindBefore = time ? (parseInt(document.getElementById("nt-remind-before")?.value, 10) || 0) : 0;
  const repeat = document.getElementById("nt-repeat").value || "none";
  const repeatDom = Math.min(31, Math.max(1, parseInt(document.getElementById("nt-month-day").value, 10) || 1));
  const repeatDow = date ? new Date(date + "T12:00:00").getDay() : new Date().getDay();
  const highEnergy = document.getElementById("nt-high-energy").checked;

  if (time) requestPhoneNotifications();

  if (editId) {
    const t = state.tasks.find(x => String(x.id) === String(editId));
    if (t) Object.assign(t, { name, pts, date, time, remindBefore, repeat, repeatDom, repeatDow, highEnergy });
  } else {
    const newT = { id: Date.now() + Math.random(), name, pts, done: false, date, time, remindBefore, repeat, repeatDom, repeatDow, highEnergy, postpones: 0 };
    if (window._pendingTaskMeta) Object.assign(newT, window._pendingTaskMeta);
    state.tasks.push(newT);
    window._pendingTaskMeta = null;
  }
  saveState();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  renderAll();
  if (keepOpen && !editId) {
    document.getElementById("nt-name").value = "";
    document.getElementById("nt-time").value = "";
    const rb = document.getElementById("nt-remind-before"); if (rb) rb.value = "0";
    onTaskTimeInputChange();
    document.getElementById("nt-name").focus();
    showToast(`Добавлено: ${name}`);
    return;
  }
  closeModal("modal-task");
  showToast(date ? `Запланировано на ${date}${time ? " в " + time : ""}` : "Добавлено в общий список");
  if (window._returnToEnergyModal) { window._returnToEnergyModal = false; openBacklogAndTemplates("energy"); }
}

function selectMorningMode(mode) {
  state.dayMode = mode;
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  state.energyLog[td] = mode;
  if (mode === "turbo") {
    let added = 0;
    state.tasks.forEach(t => {
      if (!t.date && t.highEnergy && !t.done) { t.date = td; added++; }
    });
    state.habits.filter(h => h.type === "earn" && h.highEnergy).forEach(h => {
      if (!state.tasks.some(t => t.date === td && t.name === h.name)) {
        state.tasks.push({ id: Date.now() + Math.random(), name: h.name, pts: h.pts, done: false, date: td, time: "", highEnergy: true, postpones: 0 });
        added++;
      }
    });
    if (added) showToast(`Турбо: добавлено ${added} дел для высокой энергии`);
    else showToast("Активный режим включён");
  }
  saveState(); closeModal("modal-morning"); renderToday();
}

function openBacklogAndTemplates(tab = "list") {
  switchBlTab(tab);
  openModal("modal-backlog");
}

function switchBlTab(tab) {
  ["list", "energy", "tpl"].forEach(k => {
    document.getElementById("bl-tab-" + k).classList.toggle("active", tab === k);
    document.getElementById("bl-pane-" + k).style.display = tab === k ? "block" : "none";
  });
  if (tab === "list") renderBacklogList();
  else if (tab === "energy") renderHighEnergyPool();
  else renderTemplatesList();
}

function renderBacklogList() {
  const backlog = state.tasks.filter(t => !t.date && !t.highEnergy);
  const el = document.getElementById("bl-pane-list");
  if (!backlog.length) {
    el.innerHTML = `<p style="font-size:12px; color:var(--text-muted);">Общий список пуст.</p>`;
  } else {
    el.innerHTML = backlog.map(t => `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="min-width:0; flex:1;"><div style="font-weight:600; font-size:13px;">${escapeHtml(t.name)}</div><div style="font-size:11px; color:var(--text-muted);">+${t.pts} б.</div></div>
        <div style="display:flex; gap:4px;">
          <button class="btn btn-pill" onclick="moveBacklogToToday(${t.id})">На сегодня</button>
          <button class="mini-icon" onclick="closeModal('modal-backlog'); openTaskModal(${t.id})"></button>
          <button class="mini-icon" onclick="deleteBacklogItem(${t.id})">✕</button>
        </div>
      </div>
    `).join("");
  }
}

function addHabitToTodayPlan(hid, highEnergy = false) {
  const h = state.habits.find(x => x.id === hid);
  if (!h) return;
  state.tasks.push({ id: Date.now() + Math.random(), name: h.name, pts: h.pts, done: false, date: (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()), time: "", highEnergy, postpones: 0 });
  saveState(); renderToday();
  showToast(`«${h.name}» добавлено на сегодня`);
}

function moveBacklogToToday(id) {
  const t = state.tasks.find(x => x.id === id);
  if (t) { t.date = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr(); saveState(); renderToday(); renderBacklogList(); renderHighEnergyPool(); }
}

function openTemplateBuilder() {
  templateDraftItems = [];
  document.getElementById("tpl-b-title").value = "";
  document.getElementById("tpl-b-name").value = "";
  document.getElementById("tpl-b-pts").value = 4;
  const catSel = document.getElementById("tpl-b-cat");
  const cats = [...new Set(state.habits.filter(h => h.type === "earn").map(h => h.cat))];
  catSel.innerHTML = `<option value="__manual__">— Ввести вручную —</option>` + cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");
  onTplCatChange();
  renderTemplateDraftList();
  document.getElementById("tpl-builder-box").style.display = "block";
}

function onTplCatChange() {
  const cat = document.getElementById("tpl-b-cat").value;
  const wrap = document.getElementById("tpl-b-item-wrap");
  if (cat === "__manual__") { wrap.style.display = "none"; return; }
  wrap.style.display = "block";
  const items = state.habits.filter(h => h.type === "earn" && h.cat === cat).sort((a, b) => a.pts - b.pts);
  document.getElementById("tpl-b-item").innerHTML = `<option value="">— Выберите задачу —</option>` + items.map(h => `<option value="${h.id}">${escapeHtml(h.name)} (+${h.pts} б.)</option>`).join("");
}

function onTplItemChange() {
  const id = parseInt(document.getElementById("tpl-b-item").value);
  const h = state.habits.find(x => x.id === id);
  if (h) {
    document.getElementById("tpl-b-name").value = h.name;
    document.getElementById("tpl-b-pts").value = h.pts;
  }
}

function addStepToTemplateDraft() {
  const name = document.getElementById("tpl-b-name").value.trim();
  const pts = parseFloat(document.getElementById("tpl-b-pts").value) || 3;
  if (!name) return;
  templateDraftItems.push({ name, pts, time: "" });
  document.getElementById("tpl-b-name").value = "";
  renderTemplateDraftList();
}

function renderTemplateDraftList() {
  const box = document.getElementById("tpl-b-draft-list");
  box.innerHTML = templateDraftItems.map((it, idx) => `
    <div style="display:flex; justify-content:space-between; font-size:12px; padding:4px 0; border-bottom:1px solid var(--border-color);">
      <span>• ${escapeHtml(it.name)} (+${it.pts} б.)</span>
      <span style="cursor:pointer; color:var(--danger);" onclick="templateDraftItems.splice(${idx},1); renderTemplateDraftList();">✕</span>
    </div>
  `).join("");
}

function commitTemplateDraft() {
  const title = document.getElementById("tpl-b-title").value.trim();
  if (!title || !templateDraftItems.length) return uiAlert("Введите название шаблона и добавьте хотя бы одну задачу.");
  state.dayTemplates.push({ id: Date.now(), title, items: [...templateDraftItems] });
  document.getElementById("tpl-builder-box").style.display = "none";
  saveState(); renderTemplatesList();
  showToast("Шаблон дня сохранён");
}

async function saveTodayAsTemplate() {
  const tdTasks = state.tasks.filter(t => t.date === (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()));
  if (!tdTasks.length) return uiAlert("На сегодня нет задач для сохранения в шаблон.");
  const title = await uiPrompt("Название шаблона дня:");
  if (!title || !title.trim()) return;
  state.dayTemplates.push({ id: Date.now(), title: title.trim(), items: tdTasks.map(t => ({ name: t.name, pts: t.pts, time: t.time || "" })) });
  saveState(); renderTemplatesList();
  showToast("Шаблон сохранён");
}

function renderTemplatesList() {
  const el = document.getElementById("tpl-list");
  if (!state.dayTemplates.length) {
    el.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:10px;">Сохранённых шаблонов пока нет.</div>`;
    return;
  }
  el.innerHTML = state.dayTemplates.map(tpl => `
    <div class="sub-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700; font-size:13px;">${escapeHtml(tpl.title)}</div>
          <div style="font-size:11px; color:var(--text-muted);">${tpl.items.map(x => x.name).join(", ")}</div>
        </div>
        <div style="display:flex; gap:5px;">
          <button class="btn btn-pill" onclick="applyDayTemplate(${tpl.id})">На сегодня</button>
          <button class="mini-icon" onclick="deleteDayTemplate(${tpl.id})">✕</button>
        </div>
      </div>
    </div>
  `).join("");
}

function applyDayTemplate(id) {
  const tpl = state.dayTemplates.find(x => x.id === id);
  if (!tpl) return;
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  tpl.items.forEach(it => {
    state.tasks.push({ id: Date.now() + Math.random(), name: it.name, pts: it.pts, done: false, date: td, time: it.time || "", highEnergy: false, postpones: 0 });
  });
  saveState(); closeModal("modal-backlog"); renderToday();
  showToast(`Шаблон «${tpl.title}» загружен в план дня`);
}

function deleteDayTemplate(id) {
  state.dayTemplates = state.dayTemplates.filter(x => x.id !== id);
  saveState(); renderTemplatesList();
}

function claimBudgetBonus() {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  if (state.budgetBonusClaimedDate === td) return;
  const budgetCats = new Set((state.finCategories.expense || []).filter(c => c.countsBudget !== false).map(c => c.name));
  const todayExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
  if (todayExp === 0) {
    state.budgetBonusClaimedDate = td;
    earnAction(25, "Не потратила деньги за день", { habitId: 602 });
  } else if (todayExp <= (state.dailyBudget || 300)) {
    state.budgetBonusClaimedDate = td;
    earnAction(10, `Уложилась в бюджет ${state.dailyBudget || 300} ₽`);
  }
}

// --- Режим «Одно дело», горизонтальный свайп задач и полоска калорий ---
(function() {
  // ---------- 5. "ОДНО ДЕЛО" (TOP-FIRST PRIORITY ORDER FROM USER'S LIST) ----------
  let currentFocusIdx = 0;

  function getOrderedFocusPool() {
    const pDate = typeof getPlannerDate === "function" ? getPlannerDate() : (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr());
    const dayTasks = (state.tasks || []).filter(t => t.date === pDate && !t.done && !t.failed && !t.hidden && !t.medKey);
    return typeof sortPlannerTasks === "function" ? sortPlannerTasks(dayTasks) : dayTasks;
  }

  window.toggleSingleFocusMode = function() {
    singleFocusMode = !singleFocusMode;
    if (singleFocusMode) currentFocusIdx = 0;
    renderToday();
  };

  window.rerollSingleFocusTask = function(resetToTop = false) {
    const pool = getOrderedFocusPool();
    if (!pool.length || resetToTop) {
      currentFocusIdx = 0;
    } else {
      currentFocusIdx = (currentFocusIdx + 1) % pool.length;
    }
    renderToday();
  };

  TodayScreen.after(function () {
    applyCalorieVisibility();
    syncMaleCycleVisibility();

    const btn = document.getElementById("btn-adhd-focus");
    if (btn) btn.textContent = singleFocusMode ? "Весь список" : "Одно дело";

    if (singleFocusMode) {
      const nonMedPending = getOrderedFocusPool();
      const focusPane = document.getElementById("single-focus-pane");
      if (!focusPane) return;

      if (!nonMedPending.length) {
        currentFocusIdx = 0;
        focusPane.innerHTML = `
          <div class="sub-card" style="text-align:center; padding:18px;">
            <div style="font-size:15px; font-weight:800; margin-bottom:4px;">Свободных дел нет</div>
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Все обычные задачи закрыты.</div>
            <button type="button" class="btn btn-ghost btn-sm" onclick="toggleSingleFocusMode()">Открыть список</button>
          </div>`;
      } else {
        if (currentFocusIdx >= nonMedPending.length) currentFocusIdx = 0;
        const chosen = nonMedPending[currentFocusIdx];
        focusPane.innerHTML = `
          <div class="sub-card" style="padding:16px; border-color:var(--accent-soft);">
            <div style="font-size:10.5px; color:var(--accent-soft); font-weight:700; text-transform:uppercase; margin-bottom:6px;">Задача ${currentFocusIdx + 1} из ${nonMedPending.length}</div>
            <div style="font-size:16px; font-weight:800; margin-bottom:6px;">${escapeHtml(chosen.name)}</div>
            <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:12px;">${chosen.time ? "Ко времени: " + chosen.time : ""}${isFarmModeOn() && chosen.pts ? (chosen.time ? " · " : "") + "+" + formatPts(chosen.pts) + " б." : ""}</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <button type="button" class="btn" onclick="toggleTask(${chosen.id}); rerollSingleFocusTask(true);">Выполнить</button>
              <button type="button" class="btn btn-ghost" onclick="rerollSingleFocusTask(false)">Следующее →</button>
            </div>
          </div>`;
      }
    }
  });

  window.tTouchStart = function(e, id) {
    if (!e.changedTouches || !e.changedTouches.length) return;
    _tSwipeX = e.changedTouches[0].clientX;
    _tSwipeY = e.changedTouches[0].clientY;
  };
  window.tTouchEnd = function(e, id) {
    if (window._taskDragActive) return;
    if (!e.changedTouches || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - _tSwipeX;
    const dy = e.changedTouches[0].clientY - _tSwipeY;
    // Trigger ONLY on a deliberate, almost-flat horizontal swipe (>= 110px sideways, <= 30px vertically)
    if (Math.abs(dy) > 30 || Math.abs(dx) < 110 || Math.abs(dx) < Math.abs(dy) * 3) return;
    if (dx > 110) toggleTask(id);
    else if (dx < -110) postponeTask(id);
  };


  // ---------- 4. CALORIE PROGRESS BAR (REPLACING INTERACTIVE RANGE SLIDER) ----------
  function updateTodayKcalBar() {
    const bar = document.getElementById("kcal-day-bar");
    if (!bar || typeof getKbzhuTargets !== "function") return;
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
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


  TodayScreen.after(updateTodayKcalBar);
  setTimeout(updateTodayKcalBar, 300);
})();

// --- Пул ресурсных задач (высокая энергия) и быстрое удаление из бэклога ---
(function() {
  window.renderHighEnergyPool = function() {
    const el = document.getElementById("bl-pane-energy");
    if (!el || !state) return;
    const allHeTasks = (state.tasks || []).filter(t => t.highEnergy && !t.done);
    const poolHabits = (state.habits || []).filter(h => h.type === "earn" && h.highEnergy);

    let out = `
      <button type="button" class="btn btn-sm" style="width:100%; margin-bottom:10px;" onclick="openNewHighEnergyTask()">+ Добавить дело для высокой энергии</button>
    `;

    if (!allHeTasks.length && !poolHabits.length) {
      out += `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Список пуст. Добавьте задачи, которые удобно брать в дни с высокой энергией.</div>`;
    } else {
      out += allHeTasks.map(t => {
        const isInPlan = !!t.date;
        return `
          <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:13px;">${escapeHtml(t.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">
                ${isInPlan ? `В плане: ${formatShortDateRu(t.date)}` : "В запасе (для активного дня)"}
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


  // ---------- 5. HIGH-ENERGY / RESOURCE TASKS FIX (NO KICKOUT + INSTANT DELETE) ----------
  window._returnToEnergyModal = false;

  window.openNewHighEnergyTask = function () {
    window._returnToEnergyModal = true;
    closeModal("modal-backlog");
    if (typeof openTaskModal === "function") {
      openTaskModal(null, "", 5, null, "");
      const chk = document.getElementById("nt-high-energy");
      if (chk) chk.checked = true;
    }
  };



  window.deleteBacklogItem = function (id) {
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "tasks", id);
    state.tasks = (state.tasks || []).filter((x) => String(x.id) !== String(id));
    saveState();
    if (typeof renderBacklogList === "function") renderBacklogList();
    if (typeof renderHighEnergyPool === "function") renderHighEnergyPool();
    if (typeof renderToday === "function") renderToday();
    showToast("Дело удалено");
  };

})();

// --- Прямое перетаскивание любых задач в «Плане на сегодня» (без ограничений) ---
(function () {
  let _taskDragBound = false;

  function bindTodayTaskLongPressDrag() {
    if (_taskDragBound) return;
    const listEl = document.getElementById("today-list");
    if (!listEl) return;
    _taskDragBound = true;

    let holdTimer = null;
    let draggingRow = null;
    let startX = 0, startY = 0;
    let suppressClick = false;

    const cancelHold = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    };

    const getPoint = (ev) => {
      if (ev.touches && ev.touches.length) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      if (ev.changedTouches && ev.changedTouches.length) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
      return { x: ev.clientX, y: ev.clientY };
    };

    const activateDrag = (row) => {
      holdTimer = null;
      draggingRow = row;
      suppressClick = true;
      window._taskDragActive = true;
      row.classList.add("task-row-dragging");
      listEl.classList.add("task-list-dragging");
      try { if (navigator.vibrate) navigator.vibrate(20); } catch (e) {}
    };

    const startHold = (ev) => {
      if (ev.type === "mousedown" && ev.button !== 0) return;
      if (ev.touches && ev.touches.length > 1) return;
      if (ev.target.closest("button, .chk, input, a")) return;
      const row = ev.target.closest(".task-row");
      if (!row || (!row.dataset.taskId && !row.dataset.recId)) return;

      const pt = getPoint(ev);
      startX = pt.x;
      startY = pt.y;
      cancelHold();

      if (ev.target.closest(".task-drag-handle")) {
        if (ev.cancelable) ev.preventDefault();
        activateDrag(row);
        return;
      }

      holdTimer = setTimeout(() => activateDrag(row), 280);
    };

    const onMove = (ev) => {
      if (!holdTimer && !draggingRow) return;
      const pt = getPoint(ev);
      if (holdTimer) {
        if (Math.hypot(pt.x - startX, pt.y - startY) > 10) {
          cancelHold();
        }
        return;
      }
      if (!draggingRow) return;
      if (ev.cancelable) ev.preventDefault();

      if (pt.y < 90) window.scrollBy(0, -10);
      else if (pt.y > window.innerHeight - 100) window.scrollBy(0, 10);

      const rows = [...listEl.querySelectorAll(".task-row")].filter((r) => r !== draggingRow);
      for (const target of rows) {
        const rect = target.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (pt.y >= rect.top - 8 && pt.y <= rect.bottom + 8) {
          if (pt.y < midY) {
            if (target.previousElementSibling !== draggingRow) target.before(draggingRow);
          } else {
            if (target.nextElementSibling !== draggingRow) target.after(draggingRow);
          }
          break;
        }
      }
    };

    const finishDrag = () => {
      cancelHold();
      if (!draggingRow) return;
      draggingRow.classList.remove("task-row-dragging");
      listEl.classList.remove("task-list-dragging");
      draggingRow = null;
      window._taskDragActive = false;

      const allRows = [...listEl.querySelectorAll(".task-row")];
      const pDate = typeof getPlannerDate === "function" ? getPlannerDate() : todayStr();

      allRows.forEach((row, idx) => {
        const ord = idx + 1;
        if (row.dataset.taskId) {
          const t = (state.tasks || []).find((x) => String(x.id) === row.dataset.taskId);
          if (t) t.sortOrder = ord;
        } else if (row.dataset.recId) {
          // Materialize virtual recurring task for this date so its custom position persists!
          const r = (state.recurring || []).find((x) => String(x.id) === row.dataset.recId);
          const ds = row.dataset.recDate || pDate;
          if (r) {
            let t = (state.tasks || []).find((x) => x.date === ds && x.recId === r.id);
            if (!t) {
              t = {
                id: Date.now() + Math.random(),
                recId: r.id,
                name: r.name,
                pts: r.pts || 3,
                done: false,
                date: ds,
                time: r.time || "",
                highEnergy: false,
                postpones: 0,
                sortOrder: ord
              };
              state.tasks.push(t);
            } else {
              t.sortOrder = ord;
            }
            row.dataset.taskId = String(t.id);
            delete row.dataset.recId;
          }
        }
      });

      saveState();
      renderToday();
      showToast("Порядок задач сохранён");
      setTimeout(() => { suppressClick = false; }, 160);
    };

    listEl.addEventListener("click", (ev) => {
      if (suppressClick) {
        ev.preventDefault();
        ev.stopPropagation();
        suppressClick = false;
      }
    }, true);

    listEl.addEventListener("contextmenu", (ev) => {
      if (holdTimer || draggingRow) ev.preventDefault();
    });

    listEl.addEventListener("touchstart", startHold, { passive: false });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", finishDrag, { passive: true });
    window.addEventListener("touchcancel", finishDrag, { passive: true });

    listEl.addEventListener("mousedown", startHold);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", finishDrag);
  }

  if (typeof TodayScreen !== "undefined" && typeof TodayScreen.after === "function") {
    TodayScreen.after(bindTodayTaskLongPressDrag);
  }
})();
