/**
 * Интерактивное окно дня (открывается по нажатию на день в «Плане на неделю»):
 * позволяет отмечать, переносить, редактировать, удалять и добавлять задачи,
 * управлять регулярными делами, сменой и своими метками с полной синхронизацией с календарём.
 */
(function () {
  const DAYS_FULL_RU = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
  let activeDayPlanDate = null;

  window.openDayPlanModal = function (ds) {
    activeDayPlanDate = ds || (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr());
    renderDayPlanModal();
    openModal("modal-day-plan");
  };

  window.shiftDayPlanModalDate = function (delta) {
    if (!activeDayPlanDate) activeDayPlanDate = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    activeDayPlanDate = addDaysToStr(activeDayPlanDate, delta);
    renderDayPlanModal();
  };

  window.completeRecurringForDate = function (recId, ds) {
    const r = (state.recurring || []).find((x) => String(x.id) === String(recId));
    if (!r) return;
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
        postpones: 0
      };
      state.tasks.push(t);
    }
    toggleTask(t.id);
    renderDayPlanModal();
  };

  window.skipRecurringForDate = function (recId, ds) {
    const r = (state.recurring || []).find((x) => String(x.id) === String(recId));
    if (!r) return;
    let t = (state.tasks || []).find((x) => x.date === ds && x.recId === r.id);
    if (!t) {
      t = {
        id: Date.now() + Math.random(),
        recId: r.id,
        name: r.name,
        pts: r.pts || 3,
        done: false,
        failed: true,
        hidden: true,
        date: ds,
        time: r.time || "",
        highEnergy: false,
        postpones: 0
      };
      state.tasks.push(t);
    } else {
      t.done = false;
      t.failed = true;
      t.hidden = true;
    }
    saveState();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    renderAll();
    renderDayPlanModal();
    showToast(`Пропущено на ${fmtDdMm(ds)}: ${r.name}`);
  };

  window.renderDayPlanModal = function () {
    const modal = document.getElementById("modal-day-plan");
    if (!modal || !activeDayPlanDate || !state) return;
    const ds = activeDayPlanDate;
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const dtObj = new Date(ds + "T12:00:00");
    const dow = dtObj.getDay();

    const titleEl = document.getElementById("dp-modal-title");
    if (titleEl) {
      const prefix = ds === td ? "Сегодня · " : ds === addDaysToStr(td, 1) ? "Завтра · " : "";
      titleEl.textContent = `${prefix}${fmtDdMm(ds)} (${DAYS_FULL_RU[dow]})`;
    }

    const bodyEl = document.getElementById("dp-modal-body");
    if (!bodyEl) return;

    const layers = state.calLayers || {};
    const finOn = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const shiftsVisible = finOn && layers.shifts !== false;
    const isShiftDay = (state.workShifts || []).includes(ds);
    const cInfo = typeof getCycleDayAndPhase === "function" ? getCycleDayAndPhase(ds) : null;
    const cycleVisible = !(state.sectionConfig && state.sectionConfig.body && state.sectionConfig.body.cycle === false) && layers.cycle !== false;

    const badges = [];
    if (isShiftDay && shiftsVisible) {
      badges.push(`<span class="tag-pill" style="border-color:var(--shift-border); color:var(--shift-text); background:var(--shift-bg);">Смена</span>`);
    }
    if (cInfo && cycleVisible) {
      badges.push(`<span class="tag-pill">${cInfo.day}д · ${escapeHtml(cInfo.phase)}</span>`);
    }

    const dayTasks = (state.tasks || []).filter((t) => t.date === ds);
    const virtualRecs = (state.recurring || []).filter((r) => (r.days || []).includes(dow) && !dayTasks.some((t) => t.recId === r.id || t.name === r.name));

    let tasksHtml = "";
    if (dayTasks.length) {
      tasksHtml += dayTasks.map((t) => {
        const isFailed = !!t.failed && !t.done;
        const repBadge = ((t.repeat && t.repeat !== "none") || t.repKey || t.recId) ? ` <span class="tag-pill" style="font-size:9.5px;">повтор</span>` : "";
        return `
          <div class="cal-day-task-row" style="padding:7px 0;">
            <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0; cursor:pointer;" onclick="toggleTask(${t.id}); renderDayPlanModal();">
              <div class="chk ${t.done ? "done" : (isFailed ? "failed" : "")}" style="width:19px; height:19px; font-size:11px; flex-shrink:0;">${t.done ? "✓" : (isFailed ? "✕" : "")}</div>
              <span style="flex:1; min-width:0; font-size:13px; ${(t.done || isFailed) ? "text-decoration:line-through; color:var(--text-muted);" : ""}">
                ${t.time ? `<strong style="font-size:11px;">${t.time}</strong> ` : ""}${escapeHtml(t.name)}${repBadge}
              </span>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" class="mini-icon" style="width:27px; height:27px; font-size:11px;" title="Перенести" onclick="openTaskRescheduleModal('${t.id}', '${ds}')">→</button>
              <button type="button" class="mini-icon" style="width:27px; height:27px; font-size:11px;" title="Редактировать" onclick="openTaskModal(${t.id})">✎</button>
              <button type="button" class="mini-icon" style="width:27px; height:27px; font-size:11px;" title="Удалить" onclick="deleteTaskFromCalendar('${t.id}', '${ds}')">✕</button>
            </div>
          </div>`;
      }).join("");
    }

    if (virtualRecs.length) {
      tasksHtml += `<div style="font-size:11px; font-weight:700; color:var(--text-muted); margin-top:8px; margin-bottom:4px;">Регулярные по расписанию:</div>`;
      tasksHtml += virtualRecs.map((r) => `
        <div class="cal-day-task-row" style="padding:6px 0;">
          <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0; cursor:pointer;" onclick="completeRecurringForDate(${r.id}, '${ds}')">
            <div class="chk" style="width:19px; height:19px; font-size:11px; flex-shrink:0;"></div>
            <span style="flex:1; min-width:0; font-size:13px;">
              ${r.time ? `<strong style="font-size:11px;">${r.time}</strong> ` : ""}↻ ${escapeHtml(r.name)}
            </span>
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button type="button" class="mini-icon" style="width:27px; height:27px; font-size:11px;" title="Редактировать расписание" onclick="openRecurringModal(${r.id})">✎</button>
            <button type="button" class="mini-icon" style="width:27px; height:27px; font-size:11px;" title="Убрать на этот день" onclick="skipRecurringForDate(${r.id}, '${ds}')">✕</button>
          </div>
        </div>`).join("");
    }

    if (!dayTasks.length && !virtualRecs.length) {
      tasksHtml = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">На этот день задач нет.</div>`;
    }

    const extrasHtml = typeof window.renderCalendarExtrasForDay === "function"
      ? window.renderCalendarExtrasForDay(ds)
      : "";

    bodyEl.innerHTML = `
      ${badges.length ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">${badges.join("")}</div>` : ""}
      <div style="margin-bottom:10px;">${tasksHtml}</div>
      ${extrasHtml}
      <div style="display:flex; gap:8px; margin-top:14px; flex-wrap:wrap;">
        ${shiftsVisible ? `<button type="button" class="btn btn-ghost" style="flex:1;" onclick="toggleWorkShift('${ds}'); renderDayPlanModal();">${isShiftDay ? "Убрать смену" : "Отметить смену"}</button>` : ""}
        <button type="button" class="btn" style="flex:1;" onclick="openTaskModal(null, '', 5, null, '${ds}')">+ Задача</button>
      </div>
    `;
  };

  // Auto-refresh day plan modal whenever TodayScreen / Calendar re-renders
  if (typeof TodayScreen !== "undefined" && typeof TodayScreen.after === "function") {
    TodayScreen.after(function () {
      const m = document.getElementById("modal-day-plan");
      if (m && m.classList.contains("show")) {
        window.renderDayPlanModal();
      }
    });
  }
})();
