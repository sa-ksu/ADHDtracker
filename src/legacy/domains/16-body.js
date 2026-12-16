// ==================== 16. BODY: WEIGHT, STEPS, FLO-CYCLE (LONG-PRESS + CORNER CYCLE DAY + MONTHLY HISTORY), DOCTORS (FULL CRUD) ====================
function getKbzhuTargets(dateStr = todayStr()) {
  const w = parseFloat(state.body.weight) || 62;
  const h = parseFloat(state.profile.height) || 168;
  const age = parseInt(state.profile.age, 10) || 26;
  const bmr = 10 * w + 6.25 * h - 5 * age - 161;
  const stepHistVals = Object.values(state.stepsHistory || {}).filter(v => typeof v === "number" && v > 0);
  const avgSteps = (state.body.customAvgSteps && state.body.customAvgSteps > 0)
    ? state.body.customAvgSteps
    : (stepHistVals.length ? Math.round(stepHistVals.reduce((a, b) => a + b, 0) / stepHistVals.length) : (state.body.steps || 7500));
  const gymDays = parseFloat(state.body.gymDaysPerWeek) || 0;
  const gymMin = parseFloat(state.body.gymDurationMin) || 60;
  const stepBonus = (avgSteps / 1000) * 35;
  const gymBonus = ((gymDays * gymMin) / 7) * 6.5;
  const tdee = Math.round(bmr + stepBonus + gymBonus);

  const cInfo = getCycleDayAndPhase(dateStr);
  const isPmsWindow = !!(cInfo.isPms || cInfo.isPeriod);
  const pctVal = (typeof state.body.deficitPct === "number" && !isNaN(state.body.deficitPct)) ? state.body.deficitPct : 15;
  let targetKcal = tdee;
  const goalMode = state.body.goalMode || "lose";
  if (goalMode !== "maintain" && !(isPmsWindow && state.pmsNormMode)) {
    if (goalMode === "lose") targetKcal = Math.round(tdee * Math.max(0.5, 1 - pctVal / 100));
    else if (goalMode === "gain") targetKcal = Math.round(tdee * (1 + pctVal / 100));
  }
  const proteinG = Math.round(w * 1.8);
  const fatG = Math.round(w * 0.9);
  const carbsG = Math.max(40, Math.round((targetKcal - proteinG * 4 - fatG * 9) / 4));
  return { bmr: Math.round(bmr), tdee, targetKcal, proteinG, fatG, carbsG, avgSteps, gymDays, gymMin, isPmsWindow };
}

function renderBody() {
  const b = state.body;
  const hCm = parseFloat(state.profile.height) || 168;
  const h = hCm / 100;
  const bmi = (b.weight / (h * h)).toFixed(1);
  document.getElementById("stat-weight").textContent = `${b.weight.toFixed(1)} кг`;
  document.getElementById("stat-goal").textContent = `Цель: ${b.goal.toFixed(1)} кг`;
  document.getElementById("stat-bmi").textContent = bmi;
  const bmiSub = document.querySelector("#stat-bmi + div");
  if (bmiSub) bmiSub.textContent = `ИМТ (${hCm} см)`;
  document.getElementById("stat-fat").textContent = `${b.fat.toFixed(1)}%`;

  const tgt = getKbzhuTargets(todayStr());
  const nEl = document.getElementById("stat-norm-kcal");
  const tEl = document.getElementById("stat-target-kcal");
  const mEl = document.getElementById("stat-macros-line");
  if (nEl) nEl.textContent = `${tgt.tdee} ккал`;
  if (tEl) tEl.textContent = `${tgt.targetKcal} ккал`;
  if (mEl) mEl.textContent = `Б: ${tgt.proteinG}г · Ж: ${tgt.fatG}г · У: ${tgt.carbsG}г · Ср. шаги: ${tgt.avgSteps} · Зал: ${tgt.gymDays}×${tgt.gymMin}м`;

  const startW = b.history.length ? b.history[0].w : b.weight;
  const totalToLose = Math.max(0.5, Math.abs(startW - b.goal));
  const lostSoFar = Math.max(0, Math.abs(startW - b.weight));
  const pct = Math.min(100, Math.max(5, Math.round((lostSoFar / totalToLose) * 100)));
  const diff = Math.abs(b.weight - b.goal).toFixed(1);
  document.getElementById("weight-progress-label").textContent = diff > 0.1 ? `До цели: ${diff} кг` : "Цель достигнута!";
  document.getElementById("weight-bar").style.width = pct + "%";

  const circ = [
    { l: "Грудь", v: b.chest }, { l: "Талия", v: b.waist },
    { l: "Бедро", v: b.thigh }, { l: "Рука", v: b.arm }, { l: "Бёдра", v: b.hips }
  ];
  document.getElementById("circumferences-row").innerHTML = circ.map(c => `
    <div class="sub-card" style="padding:6px 2px; margin-bottom:0;">
      <div style="font-weight:700;">${c.v}</div>
      <div style="font-size:9px; color:var(--text-muted);">${c.l}</div>
    </div>
  `).join("");

  const pts = b.history.slice(-10);
  if (pts.length > 1) {
    const minW = Math.min(...pts.map(p => p.w)) - 0.5;
    const maxW = Math.max(...pts.map(p => p.w)) + 0.5;
    const coords = pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * 300 + 10;
      const y = 65 - ((p.w - minW) / Math.max(0.1, maxW - minW)) * 55;
      return `${x},${y}`;
    }).join(" ");
    document.getElementById("weight-chart").innerHTML = `<polyline fill="none" stroke="var(--accent-main)" stroke-width="2.5" stroke-linecap="round" points="${coords}"/>` +
      pts.map((p, i) => {
        const x = (i / (pts.length - 1)) * 300 + 10;
        const y = 65 - ((p.w - minW) / Math.max(0.1, maxW - minW)) * 55;
        return `<circle cx="${x}" cy="${y}" r="3.5" fill="var(--accent-soft)"/>`;
      }).join("");
  }

  document.getElementById("steps-display").textContent = `${(b.steps || 0).toLocaleString("ru-RU")} шагов`;
  document.getElementById("steps-points-badge").textContent = `+${(b.stepsPtsClaimed || 0) * 15} б.`;
  const avgLbl = document.getElementById("steps-avg-label");
  if (avgLbl) avgLbl.textContent = `Среднее: ${tgt.avgSteps.toLocaleString("ru-RU")} шаг. · 15 б. за 10 000`;

  const histEntries = Object.entries(state.stepsHistory || {}).sort((a, b) => a[0].localeCompare(b[0])).slice(-7);
  const svg = document.getElementById("steps-chart");
  if (svg) {
    if (!histEntries.length) {
      svg.innerHTML = `<text x="160" y="36" text-anchor="middle" fill="var(--text-muted)" font-size="11">Добавь шаги за дни, чтобы увидеть график</text>`;
    } else {
      const maxS = Math.max(10000, ...histEntries.map(x => x[1]));
      const bw = Math.min(28, Math.floor(260 / histEntries.length));
      svg.innerHTML = histEntries.map(([ds, cnt], i) => {
        const x = 25 + i * (300 / Math.max(1, histEntries.length));
        const bh = Math.max(4, Math.round((cnt / maxS) * 42));
        const y = 48 - bh;
        return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="var(--accent-main)"/>
                <text x="${x + bw / 2}" y="60" text-anchor="middle" fill="var(--text-muted)" font-size="8.5">${ds.slice(5)}</text>`;
      }).join("");
    }
  }

  renderCycleCalendar();
  renderDoctorsAndMeds();
}

function openBodyModal() {
  const b = state.body;
  document.getElementById("bm-date").value = todayStr();
  document.getElementById("bm-height").value = state.profile.height || 168;
  document.getElementById("bm-weight").value = b.weight;
  document.getElementById("bm-goal").value = b.goal;
  document.getElementById("bm-mode").value = b.goalMode || "lose";
  document.getElementById("bm-deficit-pct").value = (typeof b.deficitPct === "number") ? b.deficitPct : 15;
  document.getElementById("bm-steps-avg").value = b.customAvgSteps || 0;
  document.getElementById("bm-gym-days").value = b.gymDaysPerWeek !== undefined ? b.gymDaysPerWeek : 3;
  document.getElementById("bm-gym-min").value = b.gymDurationMin || 60;
  document.getElementById("bm-fat").value = b.fat;
  document.getElementById("bm-chest").value = b.chest;
  document.getElementById("bm-waist").value = b.waist;
  document.getElementById("bm-thigh").value = b.thigh;
  document.getElementById("bm-arm").value = b.arm;
  document.getElementById("bm-hips").value = b.hips;
  openModal("modal-body");
}

function saveBody() {
  const b = state.body;
  const dt = document.getElementById("bm-date").value || todayStr();
  const nh = parseFloat(document.getElementById("bm-height").value);
  if (!isNaN(nh) && nh > 100) state.profile.height = nh;
  const nw = parseFloat(document.getElementById("bm-weight").value);
  if (!isNaN(nw) && nw > 20) {
    b.weight = nw;
    const existing = b.history.find(x => x.date === dt);
    if (existing) existing.w = nw;
    else b.history.push({ id: Date.now(), date: dt, w: nw });
    b.history.sort((a, c) => a.date.localeCompare(c.date));
  }
  b.goal = parseFloat(document.getElementById("bm-goal").value) || b.goal;
  b.goalMode = document.getElementById("bm-mode").value || "lose";
  const bDef = parseFloat(document.getElementById("bm-deficit-pct").value);
  if (!isNaN(bDef) && bDef >= 0) b.deficitPct = bDef;
  b.customAvgSteps = parseInt(document.getElementById("bm-steps-avg").value, 10) || 0;
  b.gymDaysPerWeek = parseFloat(document.getElementById("bm-gym-days").value);
  if (isNaN(b.gymDaysPerWeek)) b.gymDaysPerWeek = 3;
  b.gymDurationMin = parseInt(document.getElementById("bm-gym-min").value, 10) || 60;
  b.fat = parseFloat(document.getElementById("bm-fat").value) || b.fat;
  b.chest = parseFloat(document.getElementById("bm-chest").value) || b.chest;
  b.waist = parseFloat(document.getElementById("bm-waist").value) || b.waist;
  b.thigh = parseFloat(document.getElementById("bm-thigh").value) || b.thigh;
  b.arm = parseFloat(document.getElementById("bm-arm").value) || b.arm;
  b.hips = parseFloat(document.getElementById("bm-hips").value) || b.hips;
  saveState(); closeModal("modal-body"); renderBody(); renderTodayCalorieWidget(todayStr());
  const tgt = getKbzhuTargets(todayStr());
  showToast(`Норма: ${tgt.tdee} ккал · Цель: ${tgt.targetKcal} ккал`);
}

function openWeightHistoryModal() {
  document.getElementById("weight-history-list").innerHTML = state.body.history.slice().reverse().map(item => `
    <div class="task-row">
      <span><strong>${item.date}</strong> — ${item.w.toFixed(1)} кг</span>
      <button class="mini-icon" onclick="deleteWeightEntry(${item.id})">✕</button>
    </div>
  `).join("");
  openModal("modal-weight-history");
}

function deleteWeightEntry(id) {
  state.body.history = state.body.history.filter(x => x.id !== id);
  if (state.body.history.length) state.body.weight = state.body.history[state.body.history.length - 1].w;
  saveState(); openWeightHistoryModal(); renderBody();
}

function openStepsModal(presetDate = null) {
  const ds = presetDate || todayStr();
  document.getElementById("st-date").value = ds;
  document.getElementById("st-input").value = (state.stepsHistory && state.stepsHistory[ds]) ? state.stepsHistory[ds] : "";
  openModal("modal-steps");
}

function saveSteps() {
  const ds = document.getElementById("st-date").value || todayStr();
  const num = parseInt(document.getElementById("st-input").value, 10);
  if (isNaN(num) || num < 0) return;
  if (!state.stepsHistory) state.stepsHistory = {};
  state.stepsHistory[ds] = num;
  if (ds === todayStr()) {
    state.body.steps = num;
    state.body.stepsDate = ds;
    const blocks = Math.floor(num / 10000);
    const diff = blocks - (state.body.stepsPtsClaimed || 0);
    if (diff > 0) {
      state.body.stepsPtsClaimed = blocks;
      closeModal("modal-steps");
      saveState(); renderBody();
      earnAction(diff * 15, `Шаги: ${num.toLocaleString("ru-RU")}`, { habitId: 404 });
      return;
    }
  }
  closeModal("modal-steps");
  saveState(); renderBody();
  showToast(`Шаги за ${ds}: ${num.toLocaleString("ru-RU")}`);
}

function openStepsHistoryModal() {
  const entries = Object.entries(state.stepsHistory || {}).sort((a, b) => b[0].localeCompare(a[0]));
  document.getElementById("steps-history-list").innerHTML = entries.length ? entries.map(([ds, cnt]) => `
    <div class="task-row" style="padding:7px 4px;">
      <span><strong>${ds}</strong> — ${Number(cnt).toLocaleString("ru-RU")} шагов</span>
      <div style="display:flex; gap:4px;">
        <button class="mini-icon" onclick="closeModal('modal-steps-history'); openStepsModal('${ds}')" title="Изменить">✎</button>
        <button class="mini-icon" onclick="deleteStepsDay('${ds}')" title="Удалить">✕</button>
      </div>
    </div>
  `).join("") : `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Записей шагов пока нет.</div>`;
  openModal("modal-steps-history");
}

function deleteStepsDay(ds) {
  delete state.stepsHistory[ds];
  if (ds === todayStr()) { state.body.steps = 0; state.body.stepsPtsClaimed = 0; }
  saveState(); openStepsHistoryModal(); renderBody();
}

async function editTodaySteps() {
  const val = await uiPrompt("Введи точное количество шагов за сегодня:", state.body.steps || 0);
  if (val === null) return;
  const num = Math.max(0, parseInt(val) || 0);
  state.body.steps = num;
  state.body.stepsDate = todayStr();
  saveState(); renderBody();
}

// Flo-Style Cycle Calendar (Long-Press Period Toggle + Corner Cycle Day + Monthly Cycle History)
const CYCLE_SYMPTOMS = ["Головная боль", "Тянет живот", "Отёки", "Усталость", "Прилив сил", "Перепады настроения"];

function getCycleBlocks() {
  const days = [...new Set(state.cycle.periodDays || [])].sort();
  const blocks = [];
  days.forEach(ds => {
    const last = blocks[blocks.length - 1];
    if (!last) {
      blocks.push({ start: ds, end: ds, days: [ds] });
    } else {
      const gap = diffDaysStr(last.end, ds);
      if (gap <= 2) {
        last.end = ds;
        last.days.push(ds);
      } else {
        blocks.push({ start: ds, end: ds, days: [ds] });
      }
    }
  });
  for (let i = 0; i < blocks.length; i++) {
    blocks[i].duration = diffDaysStr(blocks[i].start, blocks[i].end) + 1;
    blocks[i].cycleLength = (i + 1 < blocks.length) ? diffDaysStr(blocks[i].start, blocks[i + 1].start) : null;
  }
  return blocks;
}

function getCycleDayAndPhase(dateStr) {
  const len = state.cycle.length || 28;
  const dur = state.cycle.duration || 4;
  const periodSet = new Set(state.cycle.periodDays || []);
  const blocks = getCycleBlocks();
  const isActualPeriod = periodSet.has(dateStr);

  let cycleDay = 1;
  let isPredictedPeriod = false;

  if (blocks.length > 0) {
    // Find latest block starting on or before dateStr
    let refBlock = null;
    for (let i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i].start <= dateStr) {
        refBlock = blocks[i];
        break;
      }
    }
    if (refBlock) {
      const diff = diffDaysStr(refBlock.start, dateStr);
      if (diff < len) {
        cycleDay = diff + 1;
      } else {
        cycleDay = (diff % len) + 1;
        if (!isActualPeriod && cycleDay <= dur) isPredictedPeriod = true;
      }
    } else {
      // Before earliest recorded block
      const diff = diffDaysStr(blocks[0].start, dateStr);
      cycleDay = (((diff % len) + len) % len) + 1;
    }
  } else {
    const startStr = state.cycle.lastStart || todayStr();
    const diff = diffDaysStr(startStr, dateStr);
    cycleDay = (((diff % len) + len) % len) + 1;
    if (cycleDay <= dur) isPredictedPeriod = true;
  }

  const ovulDay = Math.max(10, len - 14);
  const isPms = !isActualPeriod && !isPredictedPeriod && (cycleDay >= len - 2);

  if (isActualPeriod) {
    return { day: cycleDay, phase: "Менструация", cls: "period", isPeriod: true, isPms: false, hint: "Менструация: снизь нагрузку по самочувствию." };
  }
  if (isPredictedPeriod) {
    return { day: cycleDay, phase: "Прогноз месячных", cls: "period-pred", isPeriod: true, isPms: false, hint: "Ожидаемые дни менструации по средней длине цикла." };
  }
  if (cycleDay < ovulDay - 2) {
    return { day: cycleDay, phase: "Фолликулярная фаза", cls: "", isPeriod: false, isPms: false, hint: "Обычно больше сил — удобно закрывать сложные задачи." };
  }
  if (cycleDay <= ovulDay + 1) {
    return { day: cycleDay, phase: "Овуляция", cls: "ovul", isPeriod: false, isPms: false, hint: "Пик активности в цикле." };
  }
  return { day: cycleDay, phase: "Лютеиновая фаза", cls: "luteal", isPeriod: false, isPms, hint: "Во второй половине фазы силы могут падать, планируй с запасом." };
}

function shiftCycleMonth(delta) {
  cycleViewDate = new Date(cycleViewDate.getFullYear(), cycleViewDate.getMonth() + delta, 1);
  renderCycleCalendar();
}

function jumpCycleToMonth(ds) {
  const [y, m] = ds.split("-").map(Number);
  cycleViewDate = new Date(y, m - 1, 1);
  selectedCycleDayStr = ds;
  renderCycleCalendar();
}

let cyclePressTimer = null;
let cycleLongPressed = false;
function startCycleDayPress(ds) {
  cycleLongPressed = false;
  clearTimeout(cyclePressTimer);
  cyclePressTimer = setTimeout(() => {
    cycleLongPressed = true;
    haptic(28);
    togglePeriodDay(ds);
  }, 420);
}
function cancelCycleDayPress() {
  clearTimeout(cyclePressTimer);
}
function handleCycleCellClick(ds) {
  if (cycleLongPressed) {
    cycleLongPressed = false;
    return;
  }
  selectCycleDay(ds);
}

function togglePeriodDay(ds) {
  if (!Array.isArray(state.cycle.periodDays)) state.cycle.periodDays = [];
  const idx = state.cycle.periodDays.indexOf(ds);
  if (idx === -1) {
    state.cycle.periodDays.push(ds);
    state.cycle.periodDays.sort();
    const blocks = getCycleBlocks();
    if (blocks.length) state.cycle.lastStart = blocks[blocks.length - 1].start;
    showToast(`Отмечены месячные: ${ds}`);
  } else {
    state.cycle.periodDays.splice(idx, 1);
    const blocks = getCycleBlocks();
    if (blocks.length) state.cycle.lastStart = blocks[blocks.length - 1].start;
    showToast(`Снята отметка: ${ds}`);
  }
  selectedCycleDayStr = ds;
  saveState();
  renderCycleCalendar();
}

function renderCycleCalendar() {
  const tdInfo = getCycleDayAndPhase(todayStr());
  document.getElementById("flo-day-num").textContent = tdInfo.day;
  document.getElementById("flo-phase-title").textContent = `${tdInfo.phase} · ${tdInfo.day}-й день цикла`;
  document.getElementById("flo-phase-hint").textContent = tdInfo.hint;

  const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  const y = cycleViewDate.getFullYear(), m = cycleViewDate.getMonth();
  document.getElementById("cycle-month-label").textContent = `${months[m]} ${y}`;

  const firstDay = new Date(y, m, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(y, m + 1, 0).getDate();

  let html = "";
  for (let i = 0; i < offset; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const info = getCycleDayAndPhase(ds);
    const log = state.cycle.logs[ds];
    const hasSymp = log && ((log.symptoms && log.symptoms.length) || log.note);
    const isSel = selectedCycleDayStr === ds;
    html += `<div class="cycle-cell ${info.cls} ${isSel ? 'selected-day' : ''}"
      oncontextmenu="return false;"
      ontouchstart="startCycleDayPress('${ds}')"
      ontouchend="cancelCycleDayPress()"
      ontouchmove="cancelCycleDayPress()"
      onmousedown="startCycleDayPress('${ds}')"
      onmouseup="cancelCycleDayPress()"
      onmouseleave="cancelCycleDayPress()"
      onclick="handleCycleCellClick('${ds}')">
      <span class="cycle-day-corner">${info.day}д</span>
      <span class="cycle-date-num">${d}</span>
      ${hasSymp ? `<span class="symp-dot"></span>` : ""}
    </div>`;
  }
  document.getElementById("cycle-calendar").innerHTML = html;
  renderCycleDayBar();
  renderCycleHistoryList();
}

function selectCycleDay(ds) {
  selectedCycleDayStr = ds;
  renderCycleCalendar();
}

function renderCycleDayBar() {
  const ds = selectedCycleDayStr;
  const info = getCycleDayAndPhase(ds);
  const isMarked = (state.cycle.periodDays || []).includes(ds);
  const log = state.cycle.logs[ds] || { symptoms: [], note: "" };
  const energyOnDay = state.energyLog[ds];
  const energyMap = { survival: "Выживание", normal: "Обычный", turbo: "Турбо" };

  document.getElementById("cycle-selected-day-bar").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
      <strong style="font-size:12.5px;">${ds} · ${info.day}-й день (${info.phase})</strong>
      <button class="btn ${isMarked ? 'btn-danger' : ''} btn-pill" style="padding:4px 10px; font-size:11px;" onclick="togglePeriodDay('${ds}')">
        ${isMarked ? "✕ Убрать месячные" : "Отметить месячные"}
      </button>
    </div>
    ${energyOnDay ? `<div style="font-size:11px; color:var(--accent-soft); margin-bottom:6px;">Режим энергии в этот день: <strong>${energyMap[energyOnDay]}</strong></div>` : ""}
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:8px;">
      ${CYCLE_SYMPTOMS.map(s => {
        const active = (log.symptoms || []).includes(s);
        return `<span class="seg-pill ${active ? 'active' : ''}" style="padding:4px 9px; font-size:11px;" onclick="toggleCycleSymptom('${ds}', '${escapeAttr(s)}')">${s}</span>`;
      }).join("")}
    </div>
    <input type="text" class="input" style="margin-bottom:0; font-size:12px; padding:6px 10px;" value="${escapeAttr(log.note || "")}" placeholder="Заметка по самочувствию за день..." onchange="saveCycleDayNote('${ds}', this.value)">
  `;
}

function renderCycleHistoryList() {
  const box = document.getElementById("cycle-history-list");
  if (!box) return;
  const blocks = getCycleBlocks().slice().reverse();
  const cntBadge = document.getElementById("cycle-hist-count");
  if (cntBadge) cntBadge.textContent = blocks.length;
  if (!blocks.length) {
    box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted);">Отметь дни месячных в календаре — здесь появится история циклов по месяцам.</div>`;
    return;
  }
  const monthNames = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  box.innerHTML = blocks.map(blk => {
    const [y, m] = blk.start.split("-").map(Number);
    const mTitle = `${monthNames[m - 1]} ${y}`;
    const cycleInfo = blk.cycleLength ? `Цикл: ${blk.cycleLength} дн.` : `Текущий цикл (${diffDaysStr(blk.start, todayStr()) + 1}-й дн.)`;
    return `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:pointer; padding:9px 11px;" onclick="jumpCycleToMonth('${blk.start}')">
        <div>
          <div style="font-weight:700; font-size:12.5px;">${mTitle} <span style="font-weight:400; color:var(--text-muted);">(${blk.start.slice(5)} — ${blk.end.slice(5)})</span></div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Месячные: <strong>${blk.duration} дн.</strong> · ${cycleInfo}</div>
        </div>
        <span class="tag-pill">Открыть ▸</span>
      </div>
    `;
  }).join("");
}

function toggleCycleSymptom(ds, symp) {
  if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "" };
  const arr = state.cycle.logs[ds].symptoms;
  const idx = arr.indexOf(symp);
  if (idx === -1) arr.push(symp);
  else arr.splice(idx, 1);
  saveState(); renderCycleCalendar();
}

function saveCycleDayNote(ds, val) {
  if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "" };
  state.cycle.logs[ds].note = val.trim();
  saveState();
}

function openCycleModal() {
  document.getElementById("cy-len").value = state.cycle.length || 28;
  document.getElementById("cy-dur").value = state.cycle.duration || 4;
  openModal("modal-cycle");
}

function saveCycle() {
  state.cycle.length = parseInt(document.getElementById("cy-len").value) || 28;
  state.cycle.duration = parseInt(document.getElementById("cy-dur").value) || 4;
  saveState(); closeModal("modal-cycle"); renderCycleCalendar();
}

function showGynecologistSummary() {
  const blocks = getCycleBlocks();
  const completedLens = blocks.filter(b => b.cycleLength).map(b => b.cycleLength);
  const avgLen = completedLens.length ? Math.round(completedLens.reduce((a, b) => a + b, 0) / completedLens.length) : (state.cycle.length || 28);
  const sympCount = {};
  Object.values(state.cycle.logs || {}).forEach(l => {
    (l.symptoms || []).forEach(s => { sympCount[s] = (sympCount[s] || 0) + 1; });
  });
  const topSymp = Object.entries(sympCount).sort((a, b) => b[1] - a[1]).map(x => `${x[0]} (${x[1]} дн.)`).join(", ") || "не отмечались";
  const lastBlk = blocks[blocks.length - 1];
  uiAlert(`Сводка для врача:\n• Последние месячные: ${lastBlk ? `${lastBlk.start} — ${lastBlk.end} (${lastBlk.duration} дн.)` : state.cycle.lastStart}\n• Средняя длина цикла: ${avgLen} дн.\n• Частые симптомы: ${topSymp}`);
}

// Doctors & Medications (Full Edit/Delete of Doctor, Groups like Ортодонт/Хирург, and Subitems)
function onMedSchemeChange() {
  const sc = document.getElementById("med-scheme").value;
  document.getElementById("med-alt-dose-wrap").style.display = sc === "alt_dose" ? "grid" : "none";
  document.getElementById("med-weekdays-wrap").style.display = sc === "weekdays" ? "block" : "none";
}

function openMedModal() {
  document.getElementById("med-name").value = "";
  document.getElementById("med-start").value = todayStr();
  document.getElementById("med-days").value = 30;
  document.getElementById("med-scheme").value = "daily";
  document.getElementById("med-dose-a").value = "";
  document.getElementById("med-dose-b").value = "";
  onMedSchemeChange();
  openModal("modal-med");
}

function saveMedication() {
  const name = document.getElementById("med-name").value.trim();
  if (!name) return uiAlert("Введи название препарата.");
  const meal = document.getElementById("med-meal").value;
  const startDate = document.getElementById("med-start").value || todayStr();
  const durationDays = Math.max(1, parseInt(document.getElementById("med-days").value, 10) || 30);
  const scheme = document.getElementById("med-scheme").value || "daily";
  const doseA = document.getElementById("med-dose-a").value.trim();
  const doseB = document.getElementById("med-dose-b").value.trim();
  const weekdays = [...document.querySelectorAll(".med-wd:checked")].map(el => parseInt(el.value, 10));

  const slots = [];
  if (document.getElementById("med-t-morn").checked) slots.push({ label: "Утро", time: "09:00" });
  if (document.getElementById("med-t-day").checked) slots.push({ label: "День", time: "14:00" });
  if (document.getElementById("med-t-eve").checked) slots.push({ label: "Вечер", time: "21:00" });
  if (!slots.length) return uiAlert("Выбери хотя бы одно время приёма.");

  state.medications.push({ id: Date.now(), name, meal, startDate, durationDays, scheme, doseA, doseB, weekdays, slots });
  checkNewDayRollover();
  saveState(); closeModal("modal-med"); renderDoctorsAndMeds(); renderToday();
  showToast(`Курс «${name}» (${durationDays} дн.) добавлен в расписание`);
}

function deleteMedication(id) {
  state.medications = state.medications.filter(x => x.id !== id);
  saveState(); renderDoctorsAndMeds();
}

function renderDoctorsAndMeds() {
  const schemeNames = { daily: "ежедневно", eod: "через день", alt_dose: "чередование доз", weekdays: "по дням недели" };
  const medBox = document.getElementById("medications-list");
  medBox.innerHTML = (state.medications || []).map(m => `
    <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <div style="font-weight:700; font-size:13px;">${escapeHtml(m.name)} <span class="tag-pill">${escapeHtml(m.meal)}</span></div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
          Курс: с ${m.startDate || todayStr()} (${m.durationDays || 14} дн., ${schemeNames[m.scheme || "daily"]}) · ${m.slots.map(s => `${s.label} ${s.time}`).join(", ")}
        </div>
      </div>
      <button class="mini-icon" onclick="deleteMedication(${m.id})">✕</button>
    </div>
  `).join("");

  document.getElementById("doctors-list").innerHTML = state.doctors.map(d => `
    <div class="sub-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:6px;">
        <strong style="font-size:14px;">${escapeHtml(d.name)}</strong>
        <div style="display:flex; gap:4px;">
          <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10.5px;" onclick="editDoctorMeta(${d.id})">+ Заметка</button>
          <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10.5px;" onclick="addDoctorGroup(${d.id})">+ Пункт</button>
          <button class="mini-icon" onclick="deleteDoctor(${d.id})" title="Удалить врача">✕</button>
        </div>
      </div>
      ${d.prep ? `<div style="font-size:11px; color:var(--accent-soft); background:var(--banner-bg); padding:5px 8px; border-radius:8px; margin-bottom:8px; cursor:pointer;" onclick="editDoctorMeta(${d.id})"> Подготовка: ${escapeHtml(d.prep)}</div>` : ""}
      ${(d.groups || []).map((grp, gIdx) => `
        <div style="margin-top:6px; padding:7px 9px; border-radius:11px; background:rgba(128,128,128,0.05); border:1px solid var(--border-color);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
            <strong style="font-size:12.5px; color:var(--accent-soft);">${escapeHtml(grp.title)}</strong>
            <div style="display:flex; gap:4px;">
              <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="addDoctorSubitem(${d.id}, ${gIdx})">+ Подпункт</button>
              <button class="mini-icon" style="width:23px; height:23px; font-size:11px;" onclick="editDoctorGroup(${d.id}, ${gIdx})">✎</button>
              <button class="mini-icon" style="width:23px; height:23px; font-size:11px;" onclick="deleteDoctorGroup(${d.id}, ${gIdx})">✕</button>
            </div>
          </div>
          ${(grp.subitems || []).map((sub, sIdx) => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:5px 0; border-top:1px solid var(--border-color); font-size:12px;">
              <div style="display:flex; align-items:center; gap:7px; flex:1; min-width:0; cursor:pointer;" onclick="toggleDoctorSubitem(${d.id}, ${gIdx}, ${sIdx})">
                <div class="chk ${sub.done ? "done" : ""}" style="width:18px; height:18px; font-size:11px;">${sub.done ? "✓" : ""}</div>
                <span style="${sub.done ? "text-decoration:line-through; color:var(--text-muted);" : ""}">${escapeHtml(sub.name)} <span style="color:var(--text-muted); font-size:10.5px;">(+${sub.pts || 10} б.)</span></span>
              </div>
              <div style="display:flex; gap:3px; align-items:center;">
                <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="pushSubitemToToday(${d.id}, ${gIdx}, ${sIdx})">В план</button>
                <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="editDoctorSubitem(${d.id}, ${gIdx}, ${sIdx})">✎</button>
                <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteDoctorSubitem(${d.id}, ${gIdx}, ${sIdx})">✕</button>
              </div>
            </div>
          `).join("")}
        </div>
      `).join("")}
    </div>
  `).join("");
}

async function editDoctorMeta(docId) {
  const d = state.doctors.find(x => x.id === docId);
  if (!d) return;
  const nn = await uiPrompt("Название врача или направления:", d.name);
  if (nn && nn.trim()) d.name = nn.trim();
  const p = await uiPrompt("Памятка подготовки к приёму / анализу:", d.prep || "");
  if (p !== null) d.prep = p.trim();
  saveState(); renderDoctorsAndMeds();
}

async function addDoctorGroup(docId) {
  const d = state.doctors.find(x => x.id === docId);
  if (!d) return;
  const title = await uiPrompt("Название пункта (например: Ортодонт или Анализы):");
  if (!title || !title.trim()) return;
  if (!d.groups) d.groups = [];
  d.groups.push({ id: Date.now(), title: title.trim(), subitems: [{ id: Date.now() + 1, name: "Приём / процедура", pts: 10, done: false }] });
  saveState(); renderDoctorsAndMeds();
}

async function editDoctorGroup(docId, gIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  if (!grp) return;
  const nn = await uiPrompt("Новое название пункта:", grp.title);
  if (nn && nn.trim()) {
    grp.title = nn.trim();
    saveState(); renderDoctorsAndMeds();
  }
}

function deleteDoctorGroup(docId, gIdx) {
  const d = state.doctors.find(x => x.id === docId);
  if (!d || !d.groups) return;
  d.groups.splice(gIdx, 1);
  saveState(); renderDoctorsAndMeds();
}

async function addDoctorSubitem(docId, gIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  if (!grp) return;
  const name = await uiPrompt("Название подпункта (процедуры или анализа):");
  if (!name || !name.trim()) return;
  const pts = parseFloat(await uiPrompt("Баллы за выполнение:", "10")) || 10;
  grp.subitems.push({ id: Date.now(), name: name.trim(), pts, done: false });
  saveState(); renderDoctorsAndMeds();
}

async function editDoctorSubitem(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const sub = d && d.groups && d.groups[gIdx] && d.groups[gIdx].subitems[sIdx];
  if (!sub) return;
  const nn = await uiPrompt("Название подпункта:", sub.name);
  if (nn && nn.trim()) sub.name = nn.trim();
  const np = await uiPrompt("Баллы за выполнение:", sub.pts || 10);
  if (np !== null && !isNaN(parseFloat(np))) sub.pts = parseFloat(np);
  saveState(); renderDoctorsAndMeds();
}

function deleteDoctorSubitem(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  if (!grp) return;
  grp.subitems.splice(sIdx, 1);
  saveState(); renderDoctorsAndMeds();
}

function addDoctor() {
  const name = document.getElementById("doc-name").value.trim();
  const items = document.getElementById("doc-items").value.split(",").map(s => s.trim()).filter(Boolean);
  const prep = document.getElementById("doc-prep").value.trim();
  if (!name) return;
  const groups = (items.length ? items : ["Приём"]).map((v, i) => ({
    id: Date.now() + i + 1,
    title: v,
    subitems: [{ id: Date.now() + i * 10 + 2, name: v, pts: 10, done: false }]
  }));
  state.doctors.push({ id: Date.now(), name, prep, groups });
  document.getElementById("doc-name").value = "";
  document.getElementById("doc-items").value = "";
  document.getElementById("doc-prep").value = "";
  saveState(); closeModal("modal-doctor"); renderDoctorsAndMeds();
}

function toggleDoctorSubitem(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  const sub = grp && grp.subitems[sIdx];
  if (!sub) return;
  sub.done = !sub.done;
  if (sub.done) {
    earnAction(sub.pts || 10, `${d.name} (${grp.title}): ${sub.name}`, {
      habitId: 510, doctorId: docId, doctorLink: { docId, gIdx, sIdx }
    });
  } else {
    saveState(); renderDoctorsAndMeds();
  }
}

function pushSubitemToToday(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  const sub = grp && grp.subitems[sIdx];
  if (!sub) return;
  openTaskModal(null, `${d.name} (${grp.title}): ${sub.name}`, sub.pts || 10, { doctorLink: { docId, gIdx, sIdx } });
}

async function deleteDoctor(id) {
  if (!await uiConfirm("Удалить карточку врача?")) return;
  state.doctors = state.doctors.filter(x => x.id !== id);
  saveState(); renderDoctorsAndMeds();
}
