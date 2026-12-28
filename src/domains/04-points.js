// ==================== 4. POINTS ENGINE, TOAST SWIPE & WORKING UNDO ====================
function recordHistoryDay(ptsDelta, taskDelta) {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  if (!state.history[td]) state.history[td] = { pts: 0, tasksDone: 0 };
  state.history[td].pts = formatPts(Math.max(0, state.history[td].pts + ptsDelta));
  state.history[td].tasksDone = Math.max(0, state.history[td].tasksDone + taskDelta);
}

function advanceLinkedQuests(habitId, doctorId, delta = 1) {
  state.quests.forEach(q => {
    const hMatch = habitId && q.linkedHabits && q.linkedHabits.includes(habitId);
    const dMatch = doctorId && q.linkedDoctors && q.linkedDoctors.includes(doctorId);
    if (hMatch || dMatch) q.cur = Math.max(0, Math.min(q.target, q.cur + delta));
  });
}

let toastSwipeStartX = 0;
function toastTouchStart(e) { toastSwipeStartX = e.changedTouches[0].screenX; }
function toastTouchEnd(e) {
  const dx = e.changedTouches[0].screenX - toastSwipeStartX;
  if (Math.abs(dx) > 35) dismissToast();
}
function dismissToast() {
  clearTimeout(window._toastTimer);
  document.getElementById("toast").style.display = "none";
}

function showToast(msg, undoObj = null) {
  lastUndo = undoObj || null;
  document.getElementById("toast-msg").textContent = msg;
  const undoBtn = document.getElementById("btn-toast-undo");
  if (undoBtn) undoBtn.style.display = lastUndo && lastUndo.logId ? "inline-flex" : "none";
  const t = document.getElementById("toast");
  t.style.display = "flex";
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { t.style.display = "none"; }, 2500);
}

function undoLast() {
  if (!lastUndo || !lastUndo.logId) {
    dismissToast();
    return;
  }
  const targetLogId = lastUndo.logId;
  lastUndo = null;
  dismissToast();
  rollbackPointsLog(targetLogId, true);
}

function actionAlreadyEarnedToday(dupKey) {
  if (!dupKey) return false;
  const td = todayStr();
  return (state.pointsLog || []).some(l => l.date === td && l.type === "earn" && l.dupKey === dupKey);
}

function earnAction(pts, label, opts = {}) {
  const p = formatPts(pts);
  state.points = formatPts(state.points + p);
  recordHistoryDay(p, opts.taskId ? 1 : 0);
  advanceLinkedQuests(opts.habitId, opts.doctorId, 1);

  const logId = Date.now() + Math.random();
  state.pointsLog.unshift({
    id: logId, date: todayStr(), time: new Date().toTimeString().slice(0, 5),
    type: "earn", pts: p, label, dupKey: opts.dupKey || null,
    taskId: opts.taskId || null,
    habitId: opts.habitId || null,
    doctorId: opts.doctorId || null,
    doctorLink: opts.doctorLink || null,
    vuzLink: opts.vuzLink || null
  });
  if (state.pointsLog.length > 250) state.pointsLog.length = 250;

  haptic(20);
  saveState(); renderAll();
  showToast(`+${p} б. · ${label}`, { logId, pts: p, taskId: opts.taskId });

  if (opts.checkDayComplete) {
    const todayTasks = state.tasks.filter(t => t.date === todayStr());
    if (todayTasks.length > 0 && todayTasks.every(t => t.done) && state.dailyBonusClaimedDate !== todayStr()) {
      state.dailyBonusClaimedDate = todayStr();
      const b = formatPts(state.dailyBonus);
      state.points = formatPts(state.points + b);
      recordHistoryDay(b, 0);
      const bLogId = Date.now() + 1;
      state.pointsLog.unshift({ id: bLogId, date: todayStr(), time: new Date().toTimeString().slice(0, 5), type: "earn", pts: b, label: "Бонус за 100% плана дня" });
      saveState(); renderAll();
      setTimeout(() => showToast(`День закрыт на 100%! +${b} б.`, { logId: bLogId }), 600);
    }
  }
}

function spendAction(pts, label, habitId = null) {
  const p = formatPts(pts);
  if (state.points < p) {
    uiAlert(`Недостаточно баллов (нужно ${p} б., доступно ${formatPts(state.points)} б.).`);
    return false;
  }
  state.points = formatPts(state.points - p);
  const logId = Date.now() + Math.random();
  state.pointsLog.unshift({
    id: logId, date: todayStr(), time: new Date().toTimeString().slice(0, 5),
    type: "spend", pts: p, label, habitId
  });
  if (state.pointsLog.length > 250) state.pointsLog.length = 250;

  haptic(15);
  saveState(); renderAll();
  showToast(`−${p} б. · ${label}`, { logId, pts: -p });
  return true;
}

function rollbackPointsLog(logId, silent = false) {
  const idx = state.pointsLog.findIndex(x => String(x.id) === String(logId));
  if (idx === -1) return;
  const entry = state.pointsLog[idx];
  if (entry.type === "earn") {
    state.points = formatPts(Math.max(0, state.points - entry.pts));
    recordHistoryDay(-entry.pts, entry.taskId ? -1 : 0);
    advanceLinkedQuests(entry.habitId, entry.doctorId, -1);
  } else {
    state.points = formatPts(state.points + entry.pts);
  }
  if (entry.taskId) {
    const t = state.tasks.find(x => String(x.id) === String(entry.taskId));
    if (t) {
      t.done = false;
      if (t.doctorLink) {
        const doc = state.doctors.find(d => d.id === t.doctorLink.docId);
        const grp = doc && doc.groups && doc.groups[t.doctorLink.gIdx];
        if (grp && grp.subitems[t.doctorLink.sIdx]) grp.subitems[t.doctorLink.sIdx].done = false;
      }
      if (t.vuzLink) {
        const subj = state.vuz.find(v => v.id === t.vuzLink.subjId);
        if (subj && subj.subtasks[t.vuzLink.sIdx]) subj.subtasks[t.vuzLink.sIdx].done = false;
      }
    }
  }
  if (entry.doctorLink) {
    const doc = state.doctors.find(d => d.id === entry.doctorLink.docId);
    const grp = doc && doc.groups && doc.groups[entry.doctorLink.gIdx];
    if (grp && grp.subitems[entry.doctorLink.sIdx]) grp.subitems[entry.doctorLink.sIdx].done = false;
  }
  if (entry.vuzLink) {
    const subj = state.vuz.find(v => v.id === entry.vuzLink.subjId);
    if (subj && subj.subtasks[entry.vuzLink.sIdx]) subj.subtasks[entry.vuzLink.sIdx].done = false;
  }
  state.pointsLog.splice(idx, 1);
  saveState(); renderAll();
  if (document.getElementById("modal-pts-history").classList.contains("show")) renderPointsHistoryModal();
  if (!silent) showToast(`Отменено: ${entry.label}`);
}

function openPointsHistoryModal() {
  renderPointsHistoryModal();
  openModal("modal-pts-history");
}

function renderPointsHistoryModal() {
  const td = todayStr();
  const monthPrefix = td.slice(0, 7);
  let earnedToday = 0, earnedMonth = 0, spentMonth = 0;
  state.pointsLog.forEach(l => {
    if (l.date === td && l.type === "earn") earnedToday += l.pts;
    if (l.date.startsWith(monthPrefix)) {
      if (l.type === "earn") earnedMonth += l.pts;
      else spentMonth += l.pts;
    }
  });
  document.getElementById("pts-stats-grid").innerHTML = `
    <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--success);">+${formatPts(earnedToday)}</div><div style="font-size:10px; color:var(--text-muted);">За сегодня</div></div>
    <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--accent-soft);">+${formatPts(earnedMonth)}</div><div style="font-size:10px; color:var(--text-muted);">За месяц</div></div>
    <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--danger);">−${formatPts(spentMonth)}</div><div style="font-size:10px; color:var(--text-muted);">Потрачено</div></div>
  `;
  const list = document.getElementById("pts-history-list");
  if (!state.pointsLog.length) {
    list.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">История операций пока пуста.</div>`;
    return;
  }
  list.innerHTML = state.pointsLog.map(l => `
    <div class="task-row" style="padding:7px 2px;">
      <div style="min-width:0; flex:1;">
        <div style="font-size:12px; font-weight:600;">${escapeHtml(l.label)}</div>
        <div style="font-size:10px; color:var(--text-muted);">${l.date} ${l.time || ""}</div>
      </div>
      <span style="font-size:12px; font-weight:700; color:${l.type === 'earn' ? 'var(--success)' : 'var(--danger)'};">${l.type === 'earn' ? '+' : '−'}${l.pts} б.</span>
      <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10px;" onclick="rollbackPointsLog(${l.id})">Отменить</button>
    </div>
  `).join("");
}

function applyManualPts(dir) {
  const val = parseFloat(document.getElementById("mp-val").value);
  if (isNaN(val) || val <= 0) return uiAlert("Введите число больше 0.");
  const reason = document.getElementById("mp-reason").value.trim() || "Ручная корректировка";
  document.getElementById("mp-val").value = "";
  document.getElementById("mp-reason").value = "";
  if (dir === "earn") earnAction(val, reason);
  else spendAction(val, reason);
  renderPointsHistoryModal();
}
