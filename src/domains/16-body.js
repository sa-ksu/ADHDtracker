// ==================== 16. BODY: WEIGHT, STEPS, FLO-CYCLE (LONG-PRESS + CORNER CYCLE DAY + MONTHLY HISTORY), DOCTORS (FULL CRUD) ====================
function getKbzhuTargets(dateStr = todayStr()) {
  if (state && state.profile && state.profile.dob && typeof window.calcAgeFromDob === "function") {
    state.profile.age = window.calcAgeFromDob(state.profile.dob, state.profile.age);
  }
  const w = parseFloat(state.body.weight) || 62;
  const h = parseFloat(state.profile.height) || 168;
  const age = parseInt(state.profile.age, 10) || 26;
  const genderOffset = (state.profile && state.profile.gender === "male") ? 5 : -161;
  const bmr = 10 * w + 6.25 * h - 5 * age + genderOffset;
  const stepHistVals = Object.values(state.stepsHistory || {}).filter(v => typeof v === "number" && v > 0);
  const avgSteps = (state.body.customAvgSteps && state.body.customAvgSteps > 0)
    ? state.body.customAvgSteps
    : (stepHistVals.length ? Math.round(stepHistVals.reduce((a, b) => a + b, 0) / stepHistVals.length) : (state.body.steps || 7500));
  const gymDays = parseFloat(state.body.gymDaysPerWeek) || 0;
  const gymMin = parseFloat(state.body.gymDurationMin) || 60;
  const stepBonus = (avgSteps / 1000) * 35;
  const workoutMode = (state.body && state.body.kbzhuWorkoutMode) || "manual";
  const gymBonus = workoutMode === "app"
    ? (typeof window.getWorkoutNetKcalForDate === "function" ? window.getWorkoutNetKcalForDate(dateStr) : 0)
    : (((gymDays * gymMin) / 7) * 6.5);
  const tdee = Math.round(bmr + stepBonus + gymBonus);

  const cInfo = getCycleDayAndPhase(dateStr);
  const isPmsWindow = (typeof isPartnerCycleMode === "function" && isPartnerCycleMode()) ? false : !!(cInfo.isPms || cInfo.isPeriod);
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
  if (!b.weight || b.weight <= 0) {
    document.getElementById("stat-weight").textContent = "— кг";
    document.getElementById("stat-goal").textContent = b.goal ? `Цель: ${b.goal} кг` : "Цель: — кг";
    document.getElementById("stat-bmi").textContent = "—";
    document.getElementById("stat-fat").textContent = b.fat ? `${b.fat}%` : "—%";
    document.getElementById("stat-norm-kcal").textContent = "— ккал";
    document.getElementById("stat-target-kcal").textContent = "— ккал";
    document.getElementById("stat-macros-line").textContent = "Нажмите «Расчёт КБЖУ» или «+ Замер», чтобы указать рост и вес";
    document.getElementById("weight-progress-label").textContent = "Нет замеров";
    document.getElementById("weight-bar").style.width = "0%";
    document.getElementById("circumferences-row").innerHTML = "";
    document.getElementById("weight-chart").innerHTML = "";
    document.getElementById("steps-display").textContent = `${(b.steps || 0).toLocaleString("ru-RU")} шагов`;
    renderCycleCalendar();
    renderDoctorsAndMeds();
    if (typeof window.onAfterRenderBodyPedometer === "function") window.onAfterRenderBodyPedometer();
    if (typeof window.renderWorkoutsCard === "function") window.renderWorkoutsCard();
    return;
  }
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
  if (avgLbl) avgLbl.textContent = isFarmModeOn() ? `Среднее: ${tgt.avgSteps.toLocaleString("ru-RU")} шаг. · 15 б. за 10 000` : `Среднее: ${tgt.avgSteps.toLocaleString("ru-RU")} шаг.`;

  const histEntries = Object.entries(state.stepsHistory || {}).sort((a, b) => a[0].localeCompare(b[0])).slice(-7);
  const svg = document.getElementById("steps-chart");
  if (svg) {
    if (!histEntries.length) {
      svg.innerHTML = `<text x="160" y="36" text-anchor="middle" fill="var(--text-muted)" font-size="11">Нет данных для построения графика</text>`;
    } else {
      const maxS = Math.max(10000, ...histEntries.map(x => x[1]));
      const bw = Math.min(28, Math.floor(260 / histEntries.length));
      svg.innerHTML = histEntries.map(([ds, cnt], i) => {
        const x = 25 + i * (300 / Math.max(1, histEntries.length));
        const bh = cnt > 0 ? Math.max(10, Math.round((cnt / maxS) * 42)) : 3;
        const y = 48 - bh;
        return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="var(--accent-main)"/>
                <text x="${x + bw / 2}" y="60" text-anchor="middle" fill="var(--text-muted)" font-size="8.5">${ds.slice(5)}</text>`;
      }).join("");
    }
  }

  const bmiSubEl = document.getElementById("stat-bmi-sub");
  if (bmiSubEl) bmiSubEl.textContent = `ИМТ (${hCm} см)`;
  const wgTitle = document.getElementById("weight-goal-title");
  if (wgTitle) wgTitle.textContent = `Прогресс к цели ${b.goal.toFixed(1)} кг`;
  renderCycleCalendar();
  renderDoctorsAndMeds();
  if (typeof window.onAfterRenderBodyPedometer === "function") window.onAfterRenderBodyPedometer();
  if (typeof window.renderWorkoutsCard === "function") window.renderWorkoutsCard();
}

function openBodyModal() {
  const b = state.body;
  document.getElementById("bm-date").value = todayStr();
  document.getElementById("bm-height").value = state.profile.height || 168;
  document.getElementById("bm-weight").value = b.weight;
  document.getElementById("bm-goal").value = b.goal;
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
  b.fat = parseFloat(document.getElementById("bm-fat").value) || b.fat;
  b.chest = parseFloat(document.getElementById("bm-chest").value) || b.chest;
  b.waist = parseFloat(document.getElementById("bm-waist").value) || b.waist;
  b.thigh = parseFloat(document.getElementById("bm-thigh").value) || b.thigh;
  b.arm = parseFloat(document.getElementById("bm-arm").value) || b.arm;
  b.hips = parseFloat(document.getElementById("bm-hips").value) || b.hips;
  saveState(); closeModal("modal-body"); renderBody(); renderTodayCalorieWidget(todayStr());
  showToast("Замер сохранён");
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
  const val = await uiPrompt("Введите количество шагов за сегодня:", state.body.steps || 0);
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

function recalcAdaptiveCycleLength() {
  if (!state || !state.cycle) return;
  const blocks = getCycleBlocks();
  if (blocks.length) {
    state.cycle.lastStart = blocks[blocks.length - 1].start;
  }
  const realLengths = [];
  for (let i = 1; i < blocks.length; i++) {
    const gap = diffDaysStr(blocks[i - 1].start, blocks[i].start);
    if (gap >= 18 && gap <= 60) realLengths.push(gap);
  }
  if (realLengths.length) {
    const recent = realLengths.slice(-6);
    state.cycle.length = Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
  }
  const realDurs = blocks.map(b => b.duration).filter(d => d >= 2 && d <= 10);
  if (realDurs.length >= 2) {
    const recentD = realDurs.slice(-6);
    state.cycle.duration = Math.round(recentD.reduce((a, b) => a + b, 0) / recentD.length);
  }
}

function _computeBaseCyclePhase(dateStr) {
  const len = Math.max(18, parseInt(state.cycle.length, 10) || 28);
  const dur = Math.max(1, parseInt(state.cycle.duration, 10) || 4);
  const td = todayStr();
  const periodSet = new Set(state.cycle.periodDays || []);
  const blocks = getCycleBlocks();
  const isActualPeriod = periodSet.has(dateStr);

  let cycleDay = 1;
  let isPredictedPeriod = false;
  let isDelay = false;
  let delayDays = 0;

  if (blocks.length > 0) {
    let refIdx = -1;
    for (let i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i].start <= dateStr) {
        refIdx = i;
        break;
      }
    }
    if (refIdx !== -1) {
      const refBlock = blocks[refIdx];
      const nextBlock = refIdx + 1 < blocks.length ? blocks[refIdx + 1] : null;
      const diff = diffDaysStr(refBlock.start, dateStr);

      if (nextBlock) {
        // Completed cycle between two real starts: never wrap around or inject fake 1д/2д
        cycleDay = diff + 1;
      } else {
        // Ongoing cycle after the latest real start
        const todayDiff = diffDaysStr(refBlock.start, td);
        if (dateStr <= td) {
          cycleDay = diff + 1;
          if (!isActualPeriod && cycleDay > len) {
            isDelay = true;
            delayDays = cycleDay - len;
          }
        } else {
          // Future date after today
          if (todayDiff >= len) {
            // Currently in delay: shift forecast to start from tomorrow
            const forecastStart = addDaysToStr(td, 1);
            const fDiff = diffDaysStr(forecastStart, dateStr);
            cycleDay = (fDiff % len) + 1;
            if (!isActualPeriod && cycleDay <= dur) isPredictedPeriod = true;
          } else if (diff < len) {
            cycleDay = diff + 1;
          } else {
            cycleDay = ((diff - len) % len) + 1;
            if (!isActualPeriod && cycleDay <= dur) isPredictedPeriod = true;
          }
        }
      }
    } else {
      const diff = diffDaysStr(blocks[0].start, dateStr);
      cycleDay = (((diff % len) + len) % len) + 1;
    }
  } else {
    const startStr = state.cycle.lastStart || td;
    const diff = diffDaysStr(startStr, dateStr);
    cycleDay = (((diff % len) + len) % len) + 1;
    if (dateStr > td && cycleDay <= dur) isPredictedPeriod = true;
    else if (dateStr <= td && diff >= len) {
      cycleDay = diff + 1;
      isDelay = true;
      delayDays = cycleDay - len;
    }
  }

  const ovulDay = Math.max(10, len - 14);
  const isPms = !isActualPeriod && !isPredictedPeriod && !isDelay && (cycleDay >= len - 2 && cycleDay <= len);

  if (isActualPeriod) {
    return { day: cycleDay, phase: "Менструация", cls: "period", isPeriod: true, isPms: false, isDelay: false, delayDays: 0, hint: "Менструация." };
  }
  if (isDelay) {
    return { day: cycleDay, phase: `Задержка (+${delayDays} дн.)`, cls: "period-pred", isPeriod: false, isPms: true, isDelay: true, delayDays, hint: `Ожидаются месячные (задержка ${delayDays} дн.). Отметьте начало, если они начались.` };
  }
  if (isPredictedPeriod) {
    return { day: cycleDay, phase: "Прогноз месячных", cls: "period-pred", isPeriod: true, isPms: false, isDelay: false, delayDays: 0, hint: "Прогнозируемые дни менструации по средней длине цикла." };
  }
  if (cycleDay < ovulDay - 2) {
    return { day: cycleDay, phase: "Фолликулярная фаза", cls: "", isPeriod: false, isPms: false, isDelay: false, delayDays: 0, hint: "Фолликулярная фаза цикла." };
  }
  if (cycleDay <= ovulDay + 1) {
    return { day: cycleDay, phase: "Овуляция", cls: "ovul", isPeriod: false, isPms: false, isDelay: false, delayDays: 0, hint: "Период овуляции." };
  }
  return { day: cycleDay, phase: "Лютеиновая фаза", cls: "luteal", isPeriod: false, isPms, isDelay: false, delayDays: 0, hint: "Лютеиновая фаза цикла." };
}

function getCycleDayAndPhase(dateStr) {
  let info = _computeBaseCyclePhase(dateStr);
  const ovulDays = Array.isArray(state.cycle && state.cycle.ovulationDays) ? state.cycle.ovulationDays : [];
  if (ovulDays.length && !(info.isPeriod && (state.cycle.periodDays || []).includes(dateStr))) {
    let matchedOvul = null;
    for (let i = ovulDays.length - 1; i >= 0; i--) {
      const diff = diffDaysStr(ovulDays[i], dateStr);
      if (diff >= -2 && diff <= 20) { matchedOvul = { ds: ovulDays[i], diff }; break; }
    }
    if (matchedOvul) {
      const dur = state.cycle.duration || 4;
      if (matchedOvul.diff === 0) info = { ...info, phase: "Овуляция (подтверждена)", cls: "ovul", isPeriod: false, isPms: false, hint: "Отмеченный день овуляции. Следующие месячные ожидаются через ~14 дней." };
      else if (matchedOvul.diff >= -2 && matchedOvul.diff <= 1) info = { ...info, phase: "Фертильное окно (по отметке)", cls: "ovul", isPeriod: false, isPms: false, hint: "Дни вокруг отмеченной овуляции." };
      else if (matchedOvul.diff >= 2 && matchedOvul.diff <= 11) info = { ...info, phase: "Лютеиновая фаза", cls: "luteal", isPeriod: false, isPms: false, hint: `После овуляции (${matchedOvul.diff}-й дпо).` };
      else if (matchedOvul.diff >= 12 && matchedOvul.diff <= 14) info = { ...info, phase: "ПМС (по овуляции)", cls: "luteal", isPeriod: false, isPms: true, hint: "Ожидаются месячные через пару дней после овуляции." };
      else if (matchedOvul.diff >= 15 && matchedOvul.diff < 15 + dur) info = { ...info, phase: "Прогноз месячных (по овуляции)", cls: "period-pred", isPeriod: true, isPms: false, hint: "Сдвинутый прогноз менструации от даты подтверждённой овуляции." };
    }
  }
  if (typeof isPartnerCycleMode === "function" && isPartnerCycleMode()) {
    const pc = state.profile.partnerCycle;
    const pName = pc.partnerName || "Партнёрша";
    const pmsTip = pc.pmsHint || "Проявить заботу";
    if (info.isPeriod) info.hint = `${pName}: дни менструации. Больше тепла и спокойных планов.`;
    else if (info.isPms) info.hint = `У ${pName} начинается ПМС. Подсказка: ${pmsTip}.`;
    else if (info.cls === "ovul") info.hint = `${pName}: период овуляции и высокой энергии.`;
    else info.hint = `${pName}: ${info.phase.toLowerCase()}.`;
  }
  return info;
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
    recalcAdaptiveCycleLength();
    showToast(`Отмечены месячные: ${fmtDdMm(ds)}`);
  } else {
    state.cycle.periodDays.splice(idx, 1);
    recalcAdaptiveCycleLength();
    showToast(`Отметка снята: ${fmtDdMm(ds)}`);
  }
  selectedCycleDayStr = ds;
  saveState();
  renderAll();
}

function cancelPeriodBlock(ds) {
  if (!Array.isArray(state.cycle.periodDays)) return;
  const blocks = getCycleBlocks();
  const blk = blocks.find(b => ds >= b.start && ds <= b.end);
  if (!blk) {
    togglePeriodDay(ds);
    return;
  }
  const rmSet = new Set(blk.days);
  state.cycle.periodDays = state.cycle.periodDays.filter(d => !rmSet.has(d));
  recalcAdaptiveCycleLength();
  saveState();
  renderAll();
  showToast(`Период (${fmtDdMm(blk.start)}–${fmtDdMm(blk.end)}) отменён`);
}

function renderCycleCalendar() {
  const partnerMode = typeof isPartnerCycleMode === "function" && isPartnerCycleMode();
  const titleEl = document.getElementById("cycle-card-title");
  const gynBtn = document.getElementById("btn-gynecologist-summary");
  if (titleEl) {
    titleEl.textContent = partnerMode ? `Цикл: ${state.profile.partnerCycle.partnerName || "Партнёрша"}` : "Календарь цикла";
  }
  if (gynBtn) gynBtn.style.display = partnerMode ? "none" : "inline-flex";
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
  const delayPrompt = document.getElementById("cycle-delay-prompt");
  if (delayPrompt) {
    const td = todayStr();
    const actualToday = (state.cycle.periodDays || []).includes(td);
    if (!partnerMode && !actualToday && (tdInfo.isDelay || tdInfo.day >= (state.cycle.length || 28))) {
      delayPrompt.style.display = "flex";
      delayPrompt.innerHTML = `
        <span style="font-size:12px; flex:1;">${tdInfo.isDelay ? `Задержка +${tdInfo.delayDays} дн. — месячные начались?` : "Сегодня ожидается начало цикла."}</span>
        <button type="button" class="btn btn-pill" style="padding:4px 10px; font-size:11px; flex-shrink:0;" onclick="togglePeriodDay('${td}')">Начались сегодня</button>
      `;
    } else {
      delayPrompt.style.display = "none";
      delayPrompt.innerHTML = "";
    }
  }
  renderCycleDayBar();
  renderCycleHistoryList();
  if (typeof window.enhanceCycleCalendarHero === "function") window.enhanceCycleCalendarHero();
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
  const energyMap = { survival: "Лёгкий", normal: "Обычный", turbo: "Активный" };

  document.getElementById("cycle-selected-day-bar").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
      <strong style="font-size:12.5px;">${ds} · ${info.day}-й день (${info.phase})</strong>
      <div style="display:flex; gap:5px; flex-wrap:wrap;">
        <button type="button" class="btn ${isMarked ? 'btn-danger' : ''} btn-pill" style="padding:4px 10px; font-size:11px;" onclick="togglePeriodDay('${ds}')">
          ${isMarked ? "✕ Убрать день" : (info.isDelay ? "Начались в этот день" : "Отметить месячные")}
        </button>
        ${isMarked ? `<button type="button" class="btn btn-ghost btn-pill" style="padding:4px 9px; font-size:11px; color:var(--danger); border-color:var(--danger);" onclick="cancelPeriodBlock('${ds}')">Отменить период</button>` : ""}
      </div>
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
  const _bar = document.getElementById("cycle-selected-day-bar");
  if (_bar) {
    const _ds = selectedCycleDayStr;
    const _isOvul = (state.cycle.ovulationDays || []).includes(_ds);
    const _headerRow = _bar.querySelector("div");
    if (_headerRow && !document.getElementById("btn-toggle-ovul")) {
      const btn = document.createElement("button");
      btn.id = "btn-toggle-ovul";
      btn.className = `btn ${_isOvul ? "ovul-badge" : "btn-ghost"} btn-pill`;
      btn.style.cssText = "padding:4px 10px; font-size:11px;";
      btn.textContent = _isOvul ? "✕ Убрать овуляцию" : "Отметить овуляцию";
      btn.onclick = () => toggleOvulationDay(_ds);
      _headerRow.appendChild(btn);
    }
    if (typeof isPartnerCycleMode === "function" && isPartnerCycleMode()) {
      const pills = _bar.querySelector(".seg-pill")?.parentElement;
      if (pills) pills.style.display = "none";
    }
  }
  if (typeof window.enhanceCycleDayBarUI === "function") window.enhanceCycleDayBarUI();
}

function renderCycleHistoryList() {
  const box = document.getElementById("cycle-history-list");
  if (!box) return;
  const blocks = getCycleBlocks().slice().reverse();
  const cntBadge = document.getElementById("cycle-hist-count");
  if (cntBadge) cntBadge.textContent = blocks.length;
  if (!blocks.length) {
    box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted);">Отметьте дни менструации в календаре — здесь появится история циклов по месяцам.</div>`;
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
  const medLines = [];
  Object.entries(state.cycle.logs || {}).forEach(([ds, l]) => {
    if (l && Array.isArray(l.unplannedMeds) && l.unplannedMeds.length) {
      medLines.push(`${ds}: ${l.unplannedMeds.map((m) => m.name + (m.dose ? " " + m.dose : "")).join(", ")}`);
    }
  });
  if (medLines.length) {
    const blocks = typeof getCycleBlocks === "function" ? getCycleBlocks() : [];
    const lastBlk = blocks[blocks.length - 1];
    return uiAlert(
      `Сводка для врача:\n• Последние месячные: ${lastBlk ? `${lastBlk.start} — ${lastBlk.end} (${lastBlk.duration} дн.)` : state.cycle.lastStart || "—"}\n• Средняя длина цикла: ${state.cycle.length || 28} дн.\n• Незапланированные лекарства:\n${medLines.slice(-10).join("\n")}`
    );
  }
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
function deleteMedication(id) {
  if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "medications", id);
  const prefix = `${id}_`;
  (state.tasks || []).filter(t => t.medKey && t.medKey.startsWith(prefix) && !t.done).forEach(t => {
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "tasks", t.id);
  });
  state.tasks = (state.tasks || []).filter(t => !(t.medKey && t.medKey.startsWith(prefix) && !t.done));
  state.medications = (state.medications || []).filter(x => x.id !== id);
  saveState();
  renderDoctorsAndMeds();
  renderToday();
  renderProgressCalendar();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("График приёма удалён");
}

function renderDoctorsAndMeds() {
  const schemeNames = { daily: "ежедневно", eod: "через день", alt_dose: "чередование доз", weekdays: "по дням недели", monthly_dates: "по датам" };
  const medBox = document.getElementById("medications-list");
  medBox.innerHTML = (state.medications || []).map(m => `
    <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <div style="font-weight:700; font-size:13px;">${escapeHtml(m.name)} <span class="tag-pill">${escapeHtml(m.meal)}</span></div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
          Курс: с ${m.startDate || todayStr()} (${m.durationDays || 14} дн., ${schemeNames[m.scheme || "daily"]}) · ${m.slots.map(s => `${s.label} ${s.time}`).join(", ")}
        </div>
      </div>
      <div style="display:flex; gap:4px; flex-shrink:0;">
        <button type="button" class="mini-icon" onclick="openMedModal(${m.id})" title="Редактировать график">✎</button>
        <button type="button" class="mini-icon" onclick="deleteMedication(${m.id})" title="Удалить">✕</button>
      </div>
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
  if (typeof window.applyCollapsibleDoctorsUI === "function") window.applyCollapsibleDoctorsUI();
  if (typeof window.renderMedicalFilesList === "function") window.renderMedicalFilesList();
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
  const pts = isFarmModeOn() ? (parseFloat(await uiPrompt("Баллы за выполнение:", "10")) || 10) : 0;
  grp.subitems.push({ id: Date.now(), name: name.trim(), pts, done: false });
  saveState(); renderDoctorsAndMeds();
}

async function editDoctorSubitem(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const sub = d && d.groups && d.groups[gIdx] && d.groups[gIdx].subitems[sIdx];
  if (!sub) return;
  const nn = await uiPrompt("Название подпункта:", sub.name);
  if (nn && nn.trim()) sub.name = nn.trim();
  const np = isFarmModeOn() ? await uiPrompt("Баллы за выполнение:", sub.pts || 10) : String(sub.pts || 0);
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

// --- Видимость калорий, календарь лекарств, ручная овуляция, память порций и сворачиваемые врачи ---
(function() {
  // ---------- 3. CALORIES MODULE TOGGLE + MALE PARTNER CYCLE VISIBILITY ----------
  window.applyCalorieVisibility = function() {
    if (!state.sectionConfig) state.sectionConfig = {};
    const showCal = state.sectionConfig.calories !== false;
    const w = document.getElementById("today-calorie-widget");
    if (w) w.style.display = showCal ? "block" : "none";
    const chk = document.getElementById("chk-show-calories");
    if (chk) chk.checked = showCal;
  };
  window.toggleCaloriesModule = function(on) {
    if (!state.sectionConfig) state.sectionConfig = {};
    state.sectionConfig.calories = !!on;
    saveState();
    applyCalorieVisibility();
  };

  window.syncMaleCycleVisibility = function() {
    const g = state.profile && state.profile.gender;
    const partnerOn = !!(state.profile && state.profile.partnerCycle && state.profile.partnerCycle.enabled);
    const cycCard = document.getElementById("body-mod-cycle");
    const calLayerCyc = document.getElementById("cal-layer-cycle");
    if (g === "male" && !partnerOn) {
      if (cycCard) cycCard.style.display = "none";
      if (calLayerCyc) calLayerCyc.style.display = "none";
    } else if (state.sectionConfig && state.sectionConfig.body && state.sectionConfig.body.cycle !== false) {
      if (cycCard) cycCard.style.display = "block";
      if (calLayerCyc) calLayerCyc.style.display = "inline-flex";
    }
  };


  // ---------- 6. MEDICATIONS: MONTHLY DATE CALENDAR + OPTIONAL POINTS (DEFAULT 0) ----------
  let medCalYear = new Date().getFullYear();
  let medCalMonth = new Date().getMonth();
  let medPickedDates = new Set();

  window.renderMedCalendarPicker = function() {
    const lbl = document.getElementById("med-cal-month-lbl");
    const grid = document.getElementById("med-cal-grid");
    const cnt = document.getElementById("med-cal-picked-cnt");
    if (!lbl || !grid) return;
    const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
    lbl.textContent = `${months[medCalMonth]} ${medCalYear}`;
    const firstDow = (new Date(medCalYear, medCalMonth, 1).getDay() + 6) % 7;
    const daysInM = new Date(medCalYear, medCalMonth + 1, 0).getDate();
    let htmlStr = "";
    for (let i = 0; i < firstDow; i++) htmlStr += `<div></div>`;
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${medCalYear}-${String(medCalMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const picked = medPickedDates.has(ds);
      htmlStr += `<div class="med-cal-day ${picked ? "picked" : ""}" onclick="toggleMedCalDate('${ds}')">${d}</div>`;
    }
    grid.innerHTML = htmlStr;
    if (cnt) cnt.textContent = `Выбрано дат: ${medPickedDates.size}`;
  };
  window.shiftMedCalMonth = function(delta) {
    medCalMonth += delta;
    if (medCalMonth < 0) { medCalMonth = 11; medCalYear--; }
    if (medCalMonth > 11) { medCalMonth = 0; medCalYear++; }
    renderMedCalendarPicker();
  };
  window.toggleMedCalDate = function(ds) {
    if (medPickedDates.has(ds)) medPickedDates.delete(ds);
    else medPickedDates.add(ds);
    renderMedCalendarPicker();
  };
  window.clearMedCalDates = function() {
    medPickedDates.clear();
    renderMedCalendarPicker();
  };

  window.onMedSchemeChange = function() {
    const sc = document.getElementById("med-scheme").value;
    const mCal = document.getElementById("med-monthly-cal-wrap");
    const rWrap = document.getElementById("med-range-wrap");
    const altWrap = document.getElementById("med-alt-dose-wrap");
    const wdWrap = document.getElementById("med-weekdays-wrap");
    if (mCal) mCal.style.display = sc === "monthly_dates" ? "block" : "none";
    if (rWrap) rWrap.style.display = sc === "monthly_dates" ? "none" : "grid";
    if (altWrap) altWrap.style.display = sc === "alt_dose" ? "grid" : "none";
    if (wdWrap) wdWrap.style.display = sc === "weekdays" ? "block" : "none";
    if (sc === "monthly_dates") renderMedCalendarPicker();
  };

  window.openMedModal = function(editId = null) {
    const editInp = document.getElementById("med-edit-id");
    const titleEl = document.getElementById("med-modal-title");
    const saveBtn = document.getElementById("med-save-btn");
    const existing = editId ? (state.medications || []).find(m => String(m.id) === String(editId)) : null;

    if (editInp) editInp.value = existing ? String(existing.id) : "";
    if (titleEl) titleEl.textContent = existing ? "Редактировать график приёма" : "Лекарство и схема приёма";
    if (saveBtn) saveBtn.textContent = existing ? "Сохранить изменения" : "Сохранить препарат";

    document.getElementById("med-name").value = existing ? (existing.name || "") : "";
    document.getElementById("med-meal").value = existing ? (existing.meal || "После еды") : "После еды";
    document.getElementById("med-start").value = existing ? (existing.startDate || todayStr()) : todayStr();
    document.getElementById("med-days").value = existing ? (existing.durationDays || 30) : 30;
    document.getElementById("med-scheme").value = existing ? (existing.scheme || "monthly_dates") : "monthly_dates";
    document.getElementById("med-dose-a").value = existing ? (existing.doseA || "") : "";
    document.getElementById("med-dose-b").value = existing ? (existing.doseB || "") : "";

    const allowedWds = new Set(existing && Array.isArray(existing.weekdays) ? existing.weekdays : [1, 3, 5]);
    document.querySelectorAll(".med-wd").forEach(el => {
      el.checked = allowedWds.has(parseInt(el.value, 10));
    });

    const slots = existing && Array.isArray(existing.slots) ? existing.slots : [{ label: "Утро", time: "09:00" }];
    const sMorn = slots.find(s => s.label === "Утро");
    const sDay = slots.find(s => s.label === "День");
    const sEve = slots.find(s => s.label === "Вечер");
    document.getElementById("med-t-morn").checked = !!sMorn;
    document.getElementById("med-time-morn").value = (sMorn && sMorn.time) || "09:00";
    document.getElementById("med-t-day").checked = !!sDay;
    document.getElementById("med-time-day").value = (sDay && sDay.time) || "14:00";
    document.getElementById("med-t-eve").checked = !!sEve;
    document.getElementById("med-time-eve").value = (sEve && sEve.time) || "21:00";

    const ptsChk = document.getElementById("med-pts-enabled");
    const ptsWrap = document.getElementById("med-pts-val-wrap");
    const ptsVal = document.getElementById("med-pts-val");
    const hasPts = existing && (parseFloat(existing.pts) || 0) > 0;
    if (ptsChk) ptsChk.checked = !!hasPts;
    if (ptsWrap) ptsWrap.style.display = hasPts ? "block" : "none";
    if (ptsVal) ptsVal.value = hasPts ? String(existing.pts) : "2";

    if (existing && Array.isArray(existing.customDates) && existing.customDates.length) {
      medPickedDates = new Set(existing.customDates);
      const [cy, cm] = existing.customDates[0].split("-").map(Number);
      medCalYear = cy || new Date().getFullYear();
      medCalMonth = (cm ? cm - 1 : new Date().getMonth());
    } else {
      medCalYear = new Date().getFullYear();
      medCalMonth = new Date().getMonth();
      medPickedDates = new Set([todayStr()]);
    }

    onMedSchemeChange();
    openModal("modal-med");
  };

  window.isMedicationActiveOnDate = function(m, ds) {
    const scheme = m.scheme || "daily";
    if (scheme === "monthly_dates") {
      const dates = Array.isArray(m.customDates) ? m.customDates : [];
      const idx = dates.indexOf(ds);
      if (idx === -1) return { active: false };
      return { active: true, dayNum: idx + 1, durDays: dates.length, doseLabel: "" };
    }
    const startD = m.startDate || ds;
    const durDays = Math.max(1, parseInt(m.durationDays, 10) || 30);
    const endD = addDaysToStr(startD, durDays - 1);
    if (ds < startD || ds > endD) return { active: false };
    const dayOffset = diffDaysStr(startD, ds);
    const dayNum = dayOffset + 1;
    if (scheme === "eod" && (dayOffset % 2 !== 0)) return { active: false };
    if (scheme === "weekdays") {
      const [yy, mm, dd] = ds.split("-").map(Number);
      const dw = new Date(yy, mm - 1, dd).getDay();
      const allowed = Array.isArray(m.weekdays) ? m.weekdays : [1, 3, 5];
      if (!allowed.includes(dw)) return { active: false };
    }
    let doseLabel = "";
    if (scheme === "alt_dose") {
      doseLabel = (dayOffset % 2 === 0) ? (m.doseA || "День 1") : (m.doseB || "День 2");
    }
    return { active: true, dayNum, durDays, doseLabel };
  };

  window.saveMedication = function() {
    const editId = document.getElementById("med-edit-id")?.value || "";
    const name = document.getElementById("med-name").value.trim();
    if (!name) return uiAlert("Введите название препарата.");
    const meal = document.getElementById("med-meal").value;
    const scheme = document.getElementById("med-scheme").value || "monthly_dates";
    const startDate = document.getElementById("med-start").value || todayStr();
    const durationDays = Math.max(1, parseInt(document.getElementById("med-days").value, 10) || 30);
    const doseA = document.getElementById("med-dose-a").value.trim();
    const doseB = document.getElementById("med-dose-b").value.trim();
    const weekdays = [...document.querySelectorAll(".med-wd:checked")].map(el => parseInt(el.value, 10));
    const customDates = [...medPickedDates].sort();
    if (scheme === "monthly_dates" && !customDates.length) {
      return uiAlert("Отметьте хотя бы одну дату приёма в календаре.");
    }

    const slots = [];
    if (document.getElementById("med-t-morn").checked) slots.push({ label: "Утро", time: document.getElementById("med-time-morn").value || "09:00" });
    if (document.getElementById("med-t-day").checked) slots.push({ label: "День", time: document.getElementById("med-time-day").value || "14:00" });
    if (document.getElementById("med-t-eve").checked) slots.push({ label: "Вечер", time: document.getElementById("med-time-eve").value || "21:00" });
    if (!slots.length) return uiAlert("Выберите хотя бы одно время приёма.");

    const awardPts = !!document.getElementById("med-pts-enabled")?.checked;
    const ptsPerDose = awardPts ? Math.max(0, parseFloat(document.getElementById("med-pts-val")?.value) || 1) : 0;

    const payload = {
      name,
      meal,
      startDate,
      durationDays: scheme === "monthly_dates" ? customDates.length : durationDays,
      scheme,
      doseA,
      doseB,
      weekdays,
      customDates,
      slots,
      pts: ptsPerDose
    };

    if (editId) {
      const existing = (state.medications || []).find(m => String(m.id) === String(editId));
      if (existing) {
        Object.assign(existing, payload);
        // Remove stale unfinished tasks for this medication so new times/dates regenerate cleanly
        const prefix = `${existing.id}_`;
        state.tasks = (state.tasks || []).filter(t => !(t.medKey && t.medKey.startsWith(prefix) && !t.done));
      }
    } else {
      state.medications.push({ id: Date.now(), ...payload });
    }

    checkNewDayRollover();
    saveState();
    closeModal("modal-med");
    renderDoctorsAndMeds();
    renderToday();
    renderProgressCalendar();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(editId ? `График «${name}» обновлён` : `График «${name}» добавлен`);
  };






  // ---------- 7. MANUAL OVULATION MARKING + PARTNER PHASE TRANSITION NOTIFICATIONS ----------
  window.toggleOvulationDay = function(ds) {
    if (!Array.isArray(state.cycle.ovulationDays)) state.cycle.ovulationDays = [];
    const idx = state.cycle.ovulationDays.indexOf(ds);
    if (idx !== -1) state.cycle.ovulationDays.splice(idx, 1);
    else state.cycle.ovulationDays.push(ds);
    state.cycle.ovulationDays.sort();
    saveState();
    renderCycleCalendar();
    renderCycleDayBar();
    renderProgressCalendar();
    showToast(idx !== -1 ? "Отметка овуляции убрана" : `Овуляция отмечена на ${ds} — прогноз сдвинут`);
  };





  window.checkPartnerPhaseTransition = function() {
    if (!isPartnerCycleMode() || !(state.cycle.periodDays && state.cycle.periodDays.length)) return false;
    const td = todayStr();
    const yest = addDaysToStr(td, -1);
    const cur = getCycleDayAndPhase(td);
    const prev = getCycleDayAndPhase(yest);
    const pc = state.profile.partnerCycle;
    const pName = pc.partnerName || "партнёрши";
    if (cur.phase !== prev.phase || cur.isPms) {
      const tip = cur.isPms ? (pc.pmsHint ? ` Подсказка: ${pc.pmsHint}.` : " Пора проявить особую заботу.") : ` ${cur.hint || ""}`;
      summonButler(`Цикл ${pName}: переход в фазу «${cur.phase}» (${cur.day}-й день).${tip}`);
      return true;
    }
    return false;
  };


  // ---------- 3. CALORIE CALCULATOR: REMEMBER DEFAULT PORTION GRAMS ----------
  function getSavedPortionGrams(foodName) {
    if (!foodName || !state || !state.foodDefaultGrams) return null;
    const key = foodName.trim().toLowerCase();
    const val = state.foodDefaultGrams[key];
    return (typeof val === "number" && val > 0) ? val : null;
  }
  function savePortionGrams(foodName, grams) {
    if (!foodName || !grams || grams <= 0) return;
    if (!state.foodDefaultGrams) state.foodDefaultGrams = {};
    state.foodDefaultGrams[foodName.trim().toLowerCase()] = Math.round(grams);
  }

  window.applySavedPortionToFoodModal = function() {
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const savedG = getSavedPortionGrams(name);
    const hintEl = document.getElementById("fm-default-portion-hint");
    const chkEl = document.getElementById("fm-save-default-portion");
    if (savedG) {
      const gEl = document.getElementById("fm-grams");
      if (gEl) gEl.value = String(savedG);
      if (hintEl) {
        hintEl.textContent = `Подставлена сохранённая порция: ${savedG} г`;
        hintEl.style.display = "block";
      }
      if (chkEl) chkEl.checked = false;
      if (window.updateFoodCalcPreview) updateFoodCalcPreview();
    } else {
      if (hintEl) hintEl.style.display = "none";
      if (chkEl) chkEl.checked = true;
    }
  };

  window.rememberPortionFromFoodModal = function() {
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const grams = parseFloat(document.getElementById("fm-grams")?.value);
    const chkEl = document.getElementById("fm-save-default-portion");
    const shouldSave = !chkEl || chkEl.checked || !getSavedPortionGrams(name);
    if (shouldSave && name && !isNaN(grams) && grams > 0) {
      savePortionGrams(name, grams);
    }
  };


  // ---------- 6. INDIVIDUAL COLLAPSIBLE DOCTORS ----------
  const expandedDoctorIds = new Set();

  window.toggleDoctorCard = function(docId) {
    const key = String(docId);
    if (expandedDoctorIds.has(key)) expandedDoctorIds.delete(key);
    else expandedDoctorIds.add(key);
    const el = document.getElementById("doc-card-" + key);
    if (el) el.classList.toggle("acc-collapsed", !expandedDoctorIds.has(key));
  };

  window.applyCollapsibleDoctorsUI = function() {
    const listBox = document.getElementById("doctors-list");
    if (!listBox || !Array.isArray(state.doctors)) return;
    const cards = [...listBox.children];
    state.doctors.forEach((d, idx) => {
      const card = cards[idx];
      if (!card) return;
      const key = String(d.id);
      card.id = "doc-card-" + key;
      const isExpanded = expandedDoctorIds.has(key);
      if (!isExpanded) card.classList.add("acc-collapsed");

      // Compute progress count
      let total = 0, done = 0;
      (d.groups || []).forEach(g => {
        if (g.items && g.items.length) {
          g.items.forEach(it => { total++; if (it.done) done++; });
        } else {
          total++; if (g.done) done++;
        }
      });

      const firstHeader = card.firstElementChild;
      if (!firstHeader) return;
      const restNodes = [...card.children].slice(1);
      const bodyWrap = document.createElement("div");
      bodyWrap.className = "acc-body";
      restNodes.forEach(n => bodyWrap.appendChild(n));
      card.appendChild(bodyWrap);

      firstHeader.style.cursor = "pointer";
      firstHeader.style.marginBottom = "0";
      firstHeader.onclick = (e) => {
        if (e.target.closest("button")) return;
        toggleDoctorCard(d.id);
      };
      const titleEl = firstHeader.querySelector("strong");
      if (titleEl) {
        titleEl.innerHTML = `${escapeHtml(d.name)} <span class="tag-pill" style="margin-left:4px; font-weight:600;">${done}/${total}</span> <span style="font-size:11px; color:var(--text-muted);">▾</span>`;
      }
    });
  };

})();


// --- Отдельное окно «Расчёт КБЖУ» внутри раздела «Тело» ---
function openKbzhuModal() {
  const b = state.body || {};
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setV("kb-height", state.profile.height || 168);
  setV("kb-weight", b.weight || 62);
  setV("kb-goal", b.goal || 58);
  setV("kb-mode", b.goalMode || "lose");
  setV("kb-deficit", (typeof b.deficitPct === "number") ? b.deficitPct : 15);
  setV("kb-steps", b.customAvgSteps || 0);
  setV("kb-gym-days", b.gymDaysPerWeek !== undefined ? b.gymDaysPerWeek : 3);
  setV("kb-gym-min", b.gymDurationMin || 60);
  setV("kb-workout-mode", b.kbzhuWorkoutMode || "manual");
  updateKbzhuModalPreview();
  openModal("modal-kbzhu");
}

function updateKbzhuModalPreview() {
  const h = parseFloat(document.getElementById("kb-height")?.value) || parseFloat(state.profile.height) || 168;
  const w = parseFloat(document.getElementById("kb-weight")?.value) || parseFloat(state.body.weight) || 62;
  const age = parseInt(state.profile.age, 10) || 26;
  const gender = (state.profile && state.profile.gender) || "female";
  const bmr = gender === "male"
    ? (10 * w + 6.25 * h - 5 * age + 5)
    : (10 * w + 6.25 * h - 5 * age - 161);

  const customSteps = parseInt(document.getElementById("kb-steps")?.value, 10) || 0;
  const stepHistVals = Object.values(state.stepsHistory || {}).filter(v => typeof v === "number" && v > 0);
  const avgSteps = customSteps > 0
    ? customSteps
    : (stepHistVals.length ? Math.round(stepHistVals.reduce((a, b) => a + b, 0) / stepHistVals.length) : (state.body.steps || 7500));

  const wkMode = document.getElementById("kb-workout-mode")?.value || "manual";
  const manualGymRow = document.getElementById("kb-manual-gym-row");
  const appHintEl = document.getElementById("kb-app-workout-hint");
  if (manualGymRow) manualGymRow.style.display = wkMode === "app" ? "none" : "grid";
  const todayWkKcal = typeof window.getWorkoutNetKcalForDate === "function" ? window.getWorkoutNetKcalForDate(todayStr()) : 0;
  if (appHintEl) {
    appHintEl.style.display = wkMode === "app" ? "block" : "none";
    appHintEl.textContent = todayWkKcal > 0
      ? `Сегодня учтено тренировок: +${todayWkKcal} ккал (чистый расход MET−1)`
      : "Сегодня тренировок пока нет — учтётся базовый обмен и шаги.";
  }
  const gymDays = parseFloat(document.getElementById("kb-gym-days")?.value) || 0;
  const gymMin = parseFloat(document.getElementById("kb-gym-min")?.value) || 60;
  const wkBonus = wkMode === "app" ? todayWkKcal : (((gymDays * gymMin) / 7) * 6.5);
  const tdee = Math.round(bmr + (avgSteps / 1000) * 35 + wkBonus);

  const mode = document.getElementById("kb-mode")?.value || "lose";
  const pct = parseFloat(document.getElementById("kb-deficit")?.value);
  const pctVal = !isNaN(pct) && pct >= 0 ? pct : 15;
  let target = tdee;
  if (mode === "lose") target = Math.round(tdee * Math.max(0.5, 1 - pctVal / 100));
  else if (mode === "gain") target = Math.round(tdee * (1 + pctVal / 100));

  const pG = Math.round(w * 1.8);
  const fG = Math.round(w * 0.9);
  const cG = Math.max(40, Math.round((target - pG * 4 - fG * 9) / 4));

  const tdeeEl = document.getElementById("kb-preview-tdee");
  const tgtEl = document.getElementById("kb-preview-target");
  const macEl = document.getElementById("kb-preview-macros");
  if (tdeeEl) tdeeEl.textContent = `${tdee} ккал`;
  if (tgtEl) tgtEl.textContent = `${target} ккал`;
  if (macEl) macEl.textContent = `Б: ${pG}г · Ж: ${fG}г · У: ${cG}г`;
}

function saveKbzhuModal() {
  const h = parseInt(document.getElementById("kb-height")?.value, 10);
  const w = parseFloat(document.getElementById("kb-weight")?.value);
  const g = parseFloat(document.getElementById("kb-goal")?.value);
  const mode = document.getElementById("kb-mode")?.value || "lose";
  const def = parseFloat(document.getElementById("kb-deficit")?.value);
  const steps = parseInt(document.getElementById("kb-steps")?.value, 10);
  const gd = parseFloat(document.getElementById("kb-gym-days")?.value);
  const gm = parseInt(document.getElementById("kb-gym-min")?.value, 10);

  if (!isNaN(h) && h > 50) state.profile.height = h;
  if (!isNaN(w) && w > 20) state.body.weight = w;
  if (!isNaN(g) && g > 20) state.body.goal = g;
  state.body.goalMode = mode;
  if (!isNaN(def) && def >= 0) state.body.deficitPct = def;
  state.body.customAvgSteps = !isNaN(steps) && steps >= 0 ? steps : 0;
  if (!isNaN(gd) && gd >= 0) state.body.gymDaysPerWeek = gd;
  if (!isNaN(gm) && gm > 0) state.body.gymDurationMin = gm;
  state.body.kbzhuWorkoutMode = document.getElementById("kb-workout-mode")?.value || "manual";

  saveState();
  closeModal("modal-kbzhu");
  renderAll();
  showToast("Расчёт КБЖУ сохранён");
}
