// ==================== 8. PROGRESS CALENDAR (FUTURE SCHEDULE + PAST DONE/MISSED REPORT) ====================
function shiftCalMonth(delta) {
  calViewDate = new Date(calViewDate.getFullYear(), calViewDate.getMonth() + delta, 1);
  renderProgressCalendar();
}

function getScheduledItemsForDate(ds) {
  const explicitTasks = state.tasks.filter(t => t.date === ds);
  const [y, m, d] = ds.split("-").map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const recForDow = state.recurring.filter(r => r.days.includes(dow));

  const merged = explicitTasks.map(t => ({
    name: t.name, time: t.time || "", pts: t.pts, done: !!t.done, isRecurring: !!t.recId
  }));
  recForDow.forEach(r => {
    const alreadyPresent = explicitTasks.some(t => t.recId === r.id || t.name === r.name);
    if (!alreadyPresent) {
      merged.push({ name: r.name, time: r.time || "", pts: r.pts, done: false, isRecurring: true });
    }
  });

  // Repeating tasks for future dates
  (state.tasks || []).forEach(t => {
    if (!t.repeat || t.repeat === "none") return;
    let hit = false;
    if (t.repeat === "daily") hit = true;
    else if (t.repeat === "weekly" && typeof t.repeatDow === "number") hit = (dow === t.repeatDow);
    else if (t.repeat === "monthly" && typeof t.repeatDom === "number") hit = (d === t.repeatDom);
    if (hit && !merged.some(x => x.name === t.name)) {
      merged.push({ name: t.name, time: t.time || "", pts: t.pts || 3, done: false, isRecurring: true });
    }
  });

  // Reminders (monthly / weekly / once)
  (state.reminders || []).forEach(r => {
    let hit = false;
    if (r.freq === "once") hit = (r.when === ds);
    else if (r.freq === "weekly") hit = (parseInt(r.when, 10) % 7 === dow);
    else if (r.freq === "monthly") hit = (parseInt(r.when, 10) === d);
    if (hit) {
      const lbl = ` Напоминание: ${r.title}`;
      if (!merged.some(x => x.name === lbl)) {
        merged.push({ name: lbl, time: "", pts: 2, done: false, isReminder: true });
      }
    }
  });

  // Active medication courses on ds
  (state.medications || []).forEach(med => {
    const inf = isMedicationActiveOnDate(med, ds);
    if (!inf.active) return;
    (med.slots || []).forEach(slot => {
      const medKey = `${med.id}_${slot.time}_${ds}`;
      if (!explicitTasks.some(t => t.medKey === medKey)) {
        const dPart = inf.doseLabel ? ` · ${inf.doseLabel}` : "";
        merged.push({
          name: `${med.name}${dPart} [день ${inf.dayNum}/${inf.durDays}] (${slot.label})`,
          time: slot.time, pts: 2, done: false, isMed: true
        });
      }
    });
  });

  return merged;
}

function toggleCalLayer(layer) {
  if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
  state.calLayers[layer] = !state.calLayers[layer];
  saveState();
  renderProgressCalendar();
}

function renderProgressCalendar() {
  const layers = state.calLayers || { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
  ["tasks", "shifts", "cycle", "rhythms", "birthdays"].forEach(k => {
    const btn = document.getElementById("cal-layer-" + k);
    if (btn) btn.classList.toggle("active", layers[k] !== false);
  });

  const months = ["Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"];
  const y = calViewDate.getFullYear(), m = calViewDate.getMonth();
  document.getElementById("cal-month-label").textContent = `${months[m]} ${y}`;
  const firstDay = new Date(y, m, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const shiftSet = new Set(state.workShifts || []);

  let html = "";
  for (let i = 0; i < offset; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayTasks = state.tasks.filter(t => t.date === ds);
    const total = dayTasks.length;
    const done = dayTasks.filter(t => t.done).length;
    const ratio = (layers.tasks !== false && total > 0) ? (done / total) : 0;
    const dashOffset = 69.11 * (1 - ratio);
    const fullCls = (layers.tasks !== false && total > 0 && done === total) ? "day-100" : "";
    const isShift = (layers.shifts !== false) && shiftSet.has(ds);
    const shiftCls = isShift ? "is-shift" : "";
    const selCls = selectedCalDay === ds ? "selected-day" : "";

    let cycleBarHtml = "";
    if (layers.cycle !== false) {
      const cInfo = getCycleDayAndPhase(ds);
      if (cInfo.cls) cycleBarHtml = `<span class="cal-cycle-bar ${cInfo.cls}"></span>`;
    }

    let rhythmDotsHtml = "";
    if (layers.rhythms !== false && typeof window.getCalendarRhythmMarkersForDate === "function") {
      const rMarks = window.getCalendarRhythmMarkersForDate(ds);
      if (rMarks.length) {
        rhythmDotsHtml = `<span class="cal-rhythm-dots">` + rMarks.slice(0, 3).map(rm => {
          const col = escapeAttr(rm.rhythm.color || "#5b8def");
          return rm.kind === "done"
            ? `<span class="cal-rhythm-dot done" style="background:${col};"></span>`
            : `<span class="cal-rhythm-dot forecast" style="border-color:${col};"></span>`;
        }).join("") + `</span>`;
      }
    }

    let bdayDotHtml = "";
    if (layers.birthdays !== false && typeof window.getBirthdaysForDate === "function") {
      const bds = window.getBirthdaysForDate(ds);
      if (bds.length) bdayDotHtml = `<span class="cal-bday-dot" title="${escapeAttr(bds.map(x => x.name).join(', '))}"></span>`;
    }

    html += `
      <div class="cal-cell ${fullCls} ${shiftCls} ${selCls}" onclick="selectCalendarDay('${ds}')">
        ${layers.tasks !== false ? `
          <svg class="cal-ring-svg" viewBox="0 0 28 28">
            <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(128,128,128,0.18)" stroke-width="2.5"/>
            <circle cx="14" cy="14" r="11" fill="none" stroke="${isShift ? 'var(--shift-border)' : 'var(--accent-main)'}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="69.11" stroke-dashoffset="${dashOffset}"/>
          </svg>
        ` : ""}
        <span class="cal-ring-num">${d}</span>
        ${rhythmDotsHtml}
        ${bdayDotHtml}
        ${cycleBarHtml}
      </div>
    `;
  }
  document.getElementById("progress-calendar").innerHTML = html;
  if (typeof window.renderCalMarksDrawer === "function") window.renderCalMarksDrawer();
  if (selectedCalDay) {
    selectCalendarDay(selectedCalDay, true);
  } else {
    const det = document.getElementById("calendar-day-detail");
    if (det) { det.innerHTML = ""; det.style.display = "none"; }
  }
  if (typeof window.enhanceSummaryCalendar === "function") window.enhanceSummaryCalendar();
}

function selectCalendarDay(ds, silent = false) {
  if (!silent && selectedCalDay === ds) {
    selectedCalDay = null;
    renderProgressCalendar();
    return;
  }
  selectedCalDay = ds;
  if (!silent) {
    renderProgressCalendar();
    return;
  }
  const detEl = document.getElementById("calendar-day-detail");
  if (!detEl || !ds) return;
  detEl.style.display = "block";
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const h = state.history[ds] || { pts: 0, tasksDone: 0 };
  const items = getScheduledItemsForDate(ds);
  const doneItems = items.filter(x => x.done);
  const missedOrTodoItems = items.filter(x => !x.done);
  const isShiftDay = (state.workShifts || []).includes(ds);
  const cInfo = getCycleDayAndPhase(ds);

  const activeMeds = (state.medications || []).map(m => ({ m, inf: isMedicationActiveOnDate(m, ds) })).filter(x => x.inf.active);
  const heavyTasks = state.tasks.filter(t => t.date === ds && !t.done && (t.pts >= 6 || /генеральн|полы|холодильник|обувь/i.test(t.name)));
  const hasOverload = isShiftDay && (cInfo.isPeriod || cInfo.isPms) && heavyTasks.length > 0;

  let statusLabel = ds > td ? "План" : ds < td ? "Архив" : "Сегодня";
  const virtualOnly = items.filter(it => !(state.tasks || []).some(t => t.date === ds && t.name === it.name));
  let bodyHtml = "";
  if (virtualOnly.length) {
    bodyHtml = virtualOnly.map(it => `<div style="padding:2px 0; font-size:12px; color:var(--text-muted);">• ${it.time ? `<strong>${it.time}</strong> — ` : ""}${escapeHtml(it.name)}</div>`).join("");
  } else if (!(state.tasks || []).some(t => t.date === ds)) {
    bodyHtml = `<div style="font-size:12px; color:var(--text-muted);">${ds > td ? "На этот день дел пока не запланировано." : "За этот день дел нет."}</div>`;
  }

  const medsHtml = activeMeds.length
    ? `<div style="font-size:11px; color:var(--info); margin-top:4px;">Курс: ${activeMeds.map(x => `${escapeHtml(x.m.name)} (день ${x.inf.dayNum}/${x.inf.durDays}${x.inf.doseLabel ? ", " + x.inf.doseLabel : ""})`).join("; ")}</div>`
    : "";

  const conflictHtml = hasOverload
    ? `<div class="micro-hint" style="margin-top:6px; margin-bottom:0; border-color:var(--danger); color:var(--danger);">
         <span>⚠️ Перегруз: рабочая смена + ${cInfo.phase.toLowerCase()} + «${escapeHtml(heavyTasks[0].name)}»</span>
         <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="rescheduleHeavyTaskToFreeDay(${heavyTasks[0].id}, '${ds}')">На свободный день</button>
       </div>`
    : "";

  document.getElementById("calendar-day-detail").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; gap:6px; flex-wrap:wrap;">
      <strong>${fmtDdMm(ds)} · ${statusLabel}</strong>
      <div style="display:flex; gap:4px; flex-wrap:wrap;">
        ${isShiftDay ? `<span class="tag-pill" style="border-color:var(--shift-border); color:var(--shift-text); background:var(--shift-bg);">Смена</span>` : ""}
        <span class="tag-pill">${cInfo.day}д · ${cInfo.phase}</span>
        ${isFarmModeOn() ? `<span class="tag-pill pts-hide-when-no-farm">${h.pts || 0} б.</span>` : ""}
      </div>
    </div>
    ${bodyHtml}
    ${medsHtml}
    ${conflictHtml}
    ${typeof window.renderCalendarExtrasForDay === "function" ? window.renderCalendarExtrasForDay(ds) : ""}
    <div style="margin-top:8px; display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
      <button class="btn btn-ghost btn-pill" onclick="toggleWorkShift('${ds}')">${isShiftDay ? "Убрать смену" : "Отметить смену"}</button>
      <button class="btn btn-ghost btn-pill" onclick="openTaskModal(null, '', 5, null, '${ds}')">+ Задача на ${fmtDdMm(ds)}</button>
    </div>
  `;
}

function rescheduleHeavyTaskToFreeDay(taskId, fromDs) {
  const t = state.tasks.find(x => x.id === taskId);
  if (!t) return;
  const shiftSet = new Set(state.workShifts || []);
  for (let i = 1; i <= 14; i++) {
    const cand = addDaysToStr(fromDs, i);
    const cInf = getCycleDayAndPhase(cand);
    if (!shiftSet.has(cand) && !cInf.isPeriod) {
      t.date = cand;
      saveState(); renderToday();
      showToast(`Перенесено на свободный день: ${cand}`);
      return;
    }
  }
  t.date = addDaysToStr(fromDs, 1);
  saveState(); renderToday();
}

function renderWeeklyStats() {
  const days = [];
  let sumPts = 0, sumTasks = 0, sumExp = 0;
  for (let i = 6; i >= 0; i--) {
    const ds = addDaysToStr(todayStr(), -i);
    const h = state.history[ds] || { pts: 0, tasksDone: 0 };
    const exp = state.transactions.filter(t => t.date === ds && t.type === "expense").reduce((s, t) => s + t.amount, 0);
    sumPts += h.pts; sumTasks += h.tasksDone; sumExp += exp;
    days.push({ label: ds.slice(8), pts: h.pts });
  }
  document.getElementById("weekly-mini-summary").textContent = isFarmModeOn() ? `+${formatPts(sumPts)} б. · Дел: ${sumTasks} ▾` : `Дел: ${sumTasks} ▾`;
  const maxP = Math.max(25, ...days.map(x => x.pts));
  document.getElementById("weekly-stats-box").innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; text-align:center; margin-bottom:10px;">
      <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--accent-soft);">+${formatPts(sumPts)}</div><div style="font-size:10px; color:var(--text-muted);">Баллов</div></div>
      <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800;">${sumTasks}</div><div style="font-size:10px; color:var(--text-muted);">Дел закрыто</div></div>
      <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800;">${sumExp} ₽</div><div style="font-size:10px; color:var(--text-muted);">Расходы</div></div>
    </div>
    <div style="display:grid; grid-template-columns:repeat(7,1fr); gap:6px; align-items:end; height:64px; padding-top:8px;">
      ${days.map(x => `<div style="display:flex; flex-direction:column; align-items:center; gap:4px; height:100%; justify-content:flex-end;">
        <div style="width:100%; background:var(--accent-main); border-radius:6px; height:${Math.max(8, (x.pts / maxP) * 46)}px; opacity:0.85;"></div>
        <span style="font-size:10px; color:var(--text-muted);">${x.label}</span>
      </div>`).join("")}
    </div>
  `;
}

// --- Сводный календарь: подсветка сегодня, удаление задач и скрытие смен ---
(function() {
  const MONTHS_SHORT_RU = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];

  function formatShortDateRu(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const parts = ds.split("-");
    const mIdx = parseInt(parts[1], 10) - 1;
    const dNum = parseInt(parts[2], 10);
    return `${dNum} ${MONTHS_SHORT_RU[mIdx] || parts[1]}`;
  }
  // ---------- 3. SUMMARY CALENDAR: HIGHLIGHT TODAY, DELETE TASKS (SINGLE OR SERIES), HIDE SHIFTS WHEN OFF ----------
  window.deleteTaskFromCalendar = async function(taskId, ds) {
    const t = (state.tasks || []).find(x => String(x.id) === String(taskId));
    if (!t) return;
    const isRepeating = (t.repeat && t.repeat !== "none") || !!t.repKey || !!t.recId;
    if (isRepeating) {
      const delAll = await uiConfirm(`«${t.name}» — это повторяющаяся задача. Удалить все её повторы? (Нажмите «Отмена», чтобы удалить только за ${formatShortDateRu(ds)}.)`);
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
    if (typeof selectedCalDay !== "undefined") selectedCalDay = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    if (typeof renderProgressCalendar === "function") renderProgressCalendar();
  };

  function formatShortDdMm(ds) {
    if (!ds || ds.length < 10) return "";
    return `${ds.slice(8, 10)}.${ds.slice(5, 7)}`;
  }

  function enhanceSummaryCalendar() {
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const grid = document.getElementById("progress-calendar");
    if (grid) {
      grid.querySelectorAll(".cal-cell").forEach(cell => {
        const oc = cell.getAttribute("onclick") || "";
        if (oc.includes(`'${td}'`)) cell.classList.add("is-today-cell");
      });
    }

    // Dynamic current-date button (e.g. "23.12") instead of "Сегодня"
    const calLbl = document.getElementById("cal-month-label");
    if (calLbl && calLbl.parentNode) {
      let btn = document.getElementById("btn-sumcal-today");
      if (!btn) {
        btn = document.createElement("button");
        btn.id = "btn-sumcal-today";
        btn.type = "button";
        btn.className = "btn btn-ghost btn-pill";
        btn.style.cssText = "font-size:11.5px; font-weight:700; padding:4px 9px; letter-spacing:0.2px;";
        btn.title = "Перейти к сегодняшнему дню";
        btn.onclick = (e) => { e.stopPropagation(); window.jumpSummaryCalendarToToday(); };
        calLbl.parentNode.appendChild(btn);
      }
      btn.textContent = formatShortDdMm(td);
    }

    const legShiftTop = document.getElementById("cal-leg-shift-item");
    if (legShiftTop && state) {
      const lyr = state.calLayers || {};
      const finEnabled = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
      const hasShiftLayer = finEnabled && lyr.shifts !== false;
      legShiftTop.style.display = hasShiftLayer ? "inline-flex" : "none";
    }
    const box = document.getElementById("calendar-day-detail");
    const ds = (typeof selectedCalDay === "string" && selectedCalDay) ? selectedCalDay : null;
    if (!box || !state || !ds) return;

    const dayTasks = (state.tasks || []).filter(t => t.date === ds);
    const layers = state.calLayers || {};
    const finOn = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const shiftsVisible = finOn && layers.shifts !== false;
    const legShift = document.getElementById("cal-leg-shift-item");
    if (legShift) legShift.style.display = shiftsVisible ? "inline-flex" : "none";

    box.querySelectorAll("button").forEach(b => {
      const oc = b.getAttribute("onclick") || "";
      if (oc.includes("toggleWorkShift") && !shiftsVisible) {
        b.style.display = "none";
      }
    });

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
        const isFailed = !!t.failed && !t.done;
        const repBadge = ((t.repeat && t.repeat !== "none") || t.repKey || t.recId) ? ` <span class="tag-pill" style="font-size:9.5px;">повтор</span>` : "";
        return `
          <div class="cal-day-task-row">
            <div style="display:flex; align-items:center; gap:7px; flex:1; min-width:0; cursor:pointer;" onclick="toggleTask(${t.id})">
              <div class="chk ${t.done ? "done" : (isFailed ? "failed" : "")}" style="width:18px; height:18px; font-size:11px; flex-shrink:0;">${t.done ? "✓" : (isFailed ? "✕" : "")}</div>
              <span style="flex:1; min-width:0; ${(t.done || isFailed) ? "text-decoration:line-through; color:var(--text-muted);" : ""}">
                ${t.time ? `<strong style="font-size:11px;">${t.time}</strong> ` : ""}${escapeHtml(t.name)}${repBadge}
              </span>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" class="mini-icon" style="width:26px; height:26px; font-size:11px;" title="Перенести" onclick="openTaskRescheduleModal('${t.id}', '${ds}')">→</button>
              <button type="button" class="mini-icon" style="width:26px; height:26px; font-size:11px;" title="Редактировать" onclick="openTaskModal(${t.id})">✎</button>
              <button type="button" class="mini-icon" style="width:26px; height:26px; font-size:11px;" title="Удалить задачу" onclick="deleteTaskFromCalendar('${t.id}', '${ds}')">✕</button>
            </div>
          </div>
        `;
      }).join("");
    } else {
      listEl.innerHTML = "";
    }

    if (typeof window.syncModuleVisibility === "function") window.syncModuleVisibility();
  }

  // Collapse selected calendar day when tapping outside the calendar card (ignoring scroll drags)
  let _calTapStartX = 0, _calTapStartY = 0;
  document.addEventListener("pointerdown", (e) => {
    _calTapStartX = e.clientX;
    _calTapStartY = e.clientY;
  }, { passive: true });
  document.addEventListener("click", (e) => {
    if (!selectedCalDay) return;
    // If innerHTML re-render inside the calendar detached e.target before bubble, do NOT close!
    if (!e.target || !document.contains(e.target)) return;
    if (Math.hypot(e.clientX - _calTapStartX, e.clientY - _calTapStartY) > 10) return;
    if (document.querySelector(".modal-backdrop.show")) return;
    const calCard = document.getElementById("acc-progress-cal");
    if (!calCard) return;
    if (typeof e.composedPath === "function" && e.composedPath().includes(calCard)) return;
    if (!calCard.contains(e.target)) {
      selectedCalDay = null;
      const det = document.getElementById("calendar-day-detail");
      if (det) { det.innerHTML = ""; det.style.display = "none"; }
      document.querySelectorAll("#progress-calendar .cal-cell.selected-day").forEach((el) => el.classList.remove("selected-day"));
    }
  });

  // Variable reschedule modal (Next Day OR Specific Date & Time)
  let _reschedTaskId = null;
  let _reschedFromDs = null;

  window.openTaskRescheduleModal = function (taskId, fromDs) {
    const t = (state.tasks || []).find(x => String(x.id) === String(taskId));
    if (!t) return;
    _reschedTaskId = t.id;
    _reschedFromDs = fromDs || t.date || todayStr();

    const nextDs = addDaysToStr(_reschedFromDs, 1);
    const titleEl = document.getElementById("rs-task-name");
    const nextBtn = document.getElementById("rs-btn-next-day");
    const dInp = document.getElementById("rs-date-input");
    const tWrap = document.getElementById("rs-time-wrap");
    const tInp = document.getElementById("rs-time-input");

    if (titleEl) titleEl.textContent = t.name;
    if (nextBtn) nextBtn.textContent = `На следующий день (${formatShortDdMm(nextDs)})`;
    if (dInp) dInp.value = nextDs;
    if (tInp) tInp.value = t.time || "";
    if (tWrap) tWrap.style.display = "block";
    openModal("modal-reschedule-task");
  };

  window.confirmRescheduleNextDay = function () {
    const t = (state.tasks || []).find(x => String(x.id) === String(_reschedTaskId));
    if (!t) return closeModal("modal-reschedule-task");
    const nextDs = addDaysToStr(_reschedFromDs || t.date || todayStr(), 1);
    t.date = nextDs;
    t.failed = false;
    t.postpones = (t.postpones || 0) + 1;
    saveState();
    closeModal("modal-reschedule-task");
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(`Перенесено на ${formatShortDdMm(nextDs)}`);
  };

  window.confirmRescheduleCustom = function () {
    const t = (state.tasks || []).find(x => String(x.id) === String(_reschedTaskId));
    if (!t) return closeModal("modal-reschedule-task");
    const newDate = (document.getElementById("rs-date-input")?.value || "").trim();
    const newTime = (document.getElementById("rs-time-input")?.value || "").trim();
    if (!newDate) return uiAlert("Выберите дату переноса.");
    t.date = newDate;
    t.time = newTime;
    t.failed = false;
    t.postpones = (t.postpones || 0) + 1;
    saveState();
    closeModal("modal-reschedule-task");
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(`Перенесено на ${formatShortDdMm(newDate)}${newTime ? " в " + newTime : ""}`);
  };


  TodayScreen.after(function () {
    if (typeof window.updateTodayDateBadge === "function") window.updateTodayDateBadge();
    enhanceSummaryCalendar();
    if (typeof window.syncModuleVisibility === "function") window.syncModuleVisibility();
  });

  window.enhanceSummaryCalendar = enhanceSummaryCalendar;
})();
