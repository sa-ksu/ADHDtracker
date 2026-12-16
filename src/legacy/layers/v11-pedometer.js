/**
 * Пауза шагомера, калории и дистанция, график 7/30 дней и помощник, который смотрит на время суток.
 */
// ===== EXTRACTED: v11-pedometer-helpers-patch =====
// ==================== 25. V11: FULL PEDOMETER + PAUSE + STATS + SVG PIN + TIME-AWARE HELPERS ====================
(function() {
  const PIN_SVG_INLINE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';

  // ---------- 1. QUOTE MODAL: REPLACE RED PIN EMOJI WITH CLEAN SVG ----------
  const _origRenderQuotesModalV11 = window.renderQuotesModalList;
  window.renderQuotesModalList = function() {
    _origRenderQuotesModalV11();
    const box = document.getElementById("quotes-full-list");
    if (box) {
      box.innerHTML = box.innerHTML.replace(/📌/g, PIN_SVG_INLINE);
    }
  };

  // ---------- 2. FULL PEDOMETER WITH PAUSE, CALORIES, DISTANCE, 7/30D STATS & DIAGNOSTICS ----------
  let pedChartRange = 7;
  let pedDiagState = {
    pluginName: "не найден (браузер/веб)",
    permStatus: "не запрашивалось",
    lastRaw: null,
    lastEventTime: null,
    lastError: ""
  };
  let pedListenerBound = false;
  let pedPermRequestedV11 = false;

  function getPedPlugin() {
    if (!window.Capacitor || !window.Capacitor.Plugins) return null;
    const P = window.Capacitor.Plugins;
    if (P.CapacitorPedometer) { pedDiagState.pluginName = "CapacitorPedometer"; return P.CapacitorPedometer; }
    if (P.Pedometer) { pedDiagState.pluginName = "Pedometer"; return P.Pedometer; }
    pedDiagState.pluginName = "плагин не зарегистрирован (" + Object.keys(P).join(", ") + ")";
    return null;
  }

  function updatePedPauseButtonsUI() {
    const paused = !!(state && state.body && state.body.pedPaused);
    const qBtn = document.getElementById("btn-steps-quick-pause");
    if (qBtn) {
      qBtn.textContent = paused ? "На паузе" : "Пауза";
      qBtn.style.borderColor = paused ? "var(--danger)" : "";
      qBtn.style.color = paused ? "var(--danger)" : "";
    }
    const banner = document.getElementById("ped-pause-banner");
    const title = document.getElementById("ped-status-title");
    const sub = document.getElementById("ped-status-sub");
    const mBtn = document.getElementById("btn-ped-toggle-pause");
    if (banner) banner.classList.toggle("paused", paused);
    if (title) title.textContent = paused ? "Шагомер на паузе" : "Шагомер активен";
    if (sub) sub.textContent = paused ? "Тряска и поездки в машине игнорируются" : "Поставь на паузу в машине или при тряске";
    if (mBtn) mBtn.textContent = paused ? "Включить" : "Пауза";
  }

  window.togglePedometerPause = function() {
    if (!state || !state.body) return;
    state.body.pedPaused = !state.body.pedPaused;
    if (!state.body.pedPaused && typeof pedDiagState.lastRaw === "number") {
      // Resuming: anchor baseline to current raw hardware count so steps accumulated during pause are NOT added!
      state.body.pedBaseDate = todayStr();
      state.body.pedBaseRaw = pedDiagState.lastRaw;
      state.body.pedLastRaw = pedDiagState.lastRaw;
      state.body.pedDayOffset = state.body.steps || 0;
    }
    saveState();
    updatePedPauseButtonsUI();
    showToast(state.body.pedPaused ? "Шагомер поставлен на паузу" : "Шагомер снова считает шаги");
  };

  function handleHardwareStepsV11(rawCount) {
    if (typeof rawCount !== "number" || isNaN(rawCount) || rawCount < 0) return;
    pedDiagState.lastRaw = rawCount;
    pedDiagState.lastEventTime = new Date().toLocaleTimeString().slice(0, 8);
    if (!state || !state.body) return;
    const td = todayStr();

    // If paused, just track raw value so resume has a clean baseline
    if (state.body.pedPaused) {
      state.body.pedLastRaw = rawCount;
      renderPedometerDiag();
      return;
    }

    if (state.body.pedBaseDate !== td) {
      state.body.pedBaseDate = td;
      state.body.pedBaseRaw = rawCount;
      state.body.pedLastRaw = rawCount;
      state.body.pedDayOffset = state.body.stepsDate === td ? (state.body.steps || 0) : 0;
      state.body.stepsDate = td;
      if (!state.body.stepsLog) state.body.stepsLog = {};
      saveState();
      renderPedometerDiag();
      return;
    }

    const lastRaw = typeof state.body.pedLastRaw === "number" ? state.body.pedLastRaw : rawCount;
    if (rawCount < lastRaw) {
      state.body.pedDayOffset = state.body.steps || 0;
      state.body.pedBaseRaw = rawCount;
    }
    state.body.pedLastRaw = rawCount;
    const baseRaw = typeof state.body.pedBaseRaw === "number" ? state.body.pedBaseRaw : rawCount;
    const dayOffset = typeof state.body.pedDayOffset === "number" ? state.body.pedDayOffset : 0;
    const computedToday = Math.max(0, Math.round(dayOffset + (rawCount - baseRaw)));

    if (computedToday > (state.body.steps || 0) || state.body.stepsDate !== td) {
      state.body.steps = computedToday;
      state.body.stepsDate = td;
      if (!state.body.stepsLog) state.body.stepsLog = {};
      state.body.stepsLog[td] = computedToday;
      const earnedBlocks = Math.floor(computedToday / 1000);
      const targetPts = formatPts(earnedBlocks * 1.5);
      const already = state.body.stepsPtsClaimed || 0;
      if (targetPts > already) {
        const delta = formatPts(targetPts - already);
        state.body.stepsPtsClaimed = targetPts;
        earnAction(delta, `Шагомер: ${computedToday} шагов`);
      } else {
        saveState();
        if (typeof renderBody === "function") renderBody();
      }
      if (document.getElementById("modal-pedometer")?.classList.contains("show")) {
        renderPedometerModal();
      }
    } else {
      renderPedometerDiag();
    }
  }

  window.syncNativeSteps = async function() {
    const ped = getPedPlugin();
    if (!ped) { renderPedometerDiag(); return; }
    try {
      // checkPermissions removed to avoid Android 15 native crash
      if (!pedPermRequestedV11 && typeof ped.requestPermissions === "function") {
        pedPermRequestedV11 = true;
        try {
          const req = await ped.requestPermissions();
          pedDiagState.permStatus = JSON.stringify(req);
        } catch (pe) { pedDiagState.lastError = String(pe); }
      }
      if (!pedListenerBound) {
        pedListenerBound = true;
        if (typeof ped.addListener === "function") {
          try {
            ped.addListener("measurement", (data) => {
              if (data && typeof data.numberOfSteps === "number") handleHardwareStepsV11(data.numberOfSteps);
              else if (data && typeof data.steps === "number") handleHardwareStepsV11(data.steps);
            });
          } catch (le) { pedDiagState.lastError = String(le); }
        }
        if (typeof ped.startMeasurementUpdates === "function") {
          try { await ped.startMeasurementUpdates(); } catch (se) { pedDiagState.lastError = String(se); }
        }
      }
      if (typeof ped.getMeasurement === "function") {
        const m = await ped.getMeasurement();
        if (m && typeof m.numberOfSteps === "number") handleHardwareStepsV11(m.numberOfSteps);
      } else if (typeof ped.getStepCount === "function") {
        const m = await ped.getStepCount();
        if (m && typeof m.steps === "number") handleHardwareStepsV11(m.steps);
      }
    } catch (e) {
      pedDiagState.lastError = String(e);
    }
    renderPedometerDiag();
  };

  window.restartPedometerSensor = async function() {
    pedPermRequestedV11 = false;
    pedListenerBound = false;
    pedDiagState.lastError = "";
    await syncNativeSteps();
    showToast("Датчик шагомера проверен");
  };

  function renderPedometerDiag() {
    const el = document.getElementById("ped-diag-text");
    if (!el) return;
    const rawStr = pedDiagState.lastRaw !== null ? `${pedDiagState.lastRaw} (в ${pedDiagState.lastEventTime})` : "нет данных (нужна ходьба 10+ шагов)";
    el.innerHTML = `Плагин: <b>${escapeHtml(pedDiagState.pluginName)}</b><br>Права: ${escapeHtml(pedDiagState.permStatus)}<br>Сырой датчик: ${escapeHtml(rawStr)}${pedDiagState.lastError ? `<br><span style="color:var(--danger);">Ошибка: ${escapeHtml(pedDiagState.lastError)}</span>` : ""}`;
  }

  window.setPedChartRange = function(days) {
    pedChartRange = days;
    document.getElementById("ped-range-7")?.classList.toggle("active", days === 7);
    document.getElementById("ped-range-30")?.classList.toggle("active", days === 30);
    renderPedometerModal();
  };

  window.openPedometerModal = function() {
    const dEl = document.getElementById("ped-man-date");
    const vEl = document.getElementById("ped-man-val");
    if (dEl) dEl.value = todayStr();
    if (vEl) vEl.value = "";
    renderPedometerModal();
    openModal("modal-pedometer");
  };

  window.renderPedometerModal = function() {
    if (!state || !state.body) return;
    updatePedPauseButtonsUI();
    const td = todayStr();
    const todaySteps = state.body.stepsDate === td ? (state.body.steps || 0) : ((state.body.stepsLog && state.body.stepsLog[td]) || 0);
    const weightKg = parseFloat(state.body.weight) || 62;
    const heightCm = parseFloat(state.profile && state.profile.height) || 168;
    const strideM = (heightCm * 0.415) / 100;
    const km = (todaySteps * strideM) / 1000;
    const kcal = Math.round(todaySteps * 0.04 * (weightKg / 65));

    const elToday = document.getElementById("ped-today-val");
    const elKcal = document.getElementById("ped-kcal-val");
    const elKm = document.getElementById("ped-km-val");
    if (elToday) elToday.textContent = todaySteps.toLocaleString("ru-RU");
    if (elKcal) elKcal.textContent = `${kcal} ккал`;
    if (elKm) elKm.textContent = `${km.toFixed(2)} км`;

    const log = state.body.stepsLog || {};
    function calcPeriod(n) {
      let sum = 0, activeDays = 0;
      const pts = [];
      for (let i = n - 1; i >= 0; i--) {
        const ds = addDaysToStr(td, -i);
        const v = ds === td ? Math.max(todaySteps, log[ds] || 0) : (log[ds] || 0);
        sum += v;
        if (v > 0) activeDays++;
        pts.push({ ds, v });
      }
      return { sum, avg: Math.round(sum / n), pts };
    }

    const w7 = calcPeriod(7);
    const w30 = calcPeriod(30);
    const wEl = document.getElementById("ped-week-summary");
    const mEl = document.getElementById("ped-month-summary");
    if (wEl) wEl.textContent = `${w7.sum.toLocaleString("ru-RU")} (ср. ${w7.avg.toLocaleString("ru-RU")})`;
    if (mEl) mEl.textContent = `${w30.sum.toLocaleString("ru-RU")} (ср. ${w30.avg.toLocaleString("ru-RU")})`;

    const svg = document.getElementById("ped-modal-chart");
    if (svg) {
      const data = pedChartRange === 30 ? w30.pts : w7.pts;
      const maxV = Math.max(3000, ...data.map(x => x.v));
      const W = 320, H = 90, padB = 18, padT = 8;
      const barW = Math.max(4, Math.floor((W - 16) / data.length) - (data.length > 10 ? 2 : 8));
      const stepX = (W - 16) / data.length;
      svg.innerHTML = data.map((it, idx) => {
        const bh = Math.max(3, Math.round(((H - padB - padT) * it.v) / maxV));
        const x = Math.round(8 + idx * stepX + (stepX - barW) / 2);
        const y = H - padB - bh;
        const showLbl = data.length <= 7 || idx % 5 === 0 || idx === data.length - 1;
        return `
          <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="${data.length > 10 ? 2 : 4}" fill="${it.ds === td ? 'var(--accent-btn)' : 'var(--accent-soft)'}" opacity="${it.v > 0 ? 0.92 : 0.25}"></rect>
          ${showLbl ? `<text x="${x + barW/2}" y="${H - 4}" text-anchor="middle" font-size="8.5" fill="var(--text-muted)">${it.ds.slice(8)}</text>` : ''}
        `;
      }).join("");
    }
    renderPedometerDiag();
  };

  window.applyManualSteps = function(mode) {
    const ds = document.getElementById("ped-man-date")?.value || todayStr();
    const val = parseInt(document.getElementById("ped-man-val")?.value, 10);
    if (isNaN(val) || val < 0) return uiAlert("Введи корректное число шагов.");
    if (!state.body.stepsLog) state.body.stepsLog = {};
    const prev = ds === todayStr() ? (state.body.steps || 0) : (state.body.stepsLog[ds] || 0);
    const next = mode === "add" ? prev + val : val;
    state.body.stepsLog[ds] = next;
    if (ds === todayStr()) {
      state.body.steps = next;
      state.body.stepsDate = ds;
      // Anchor pedometer offset so hardware sensor doesn't overwrite manual entry
      if (typeof pedDiagState.lastRaw === "number") {
        state.body.pedBaseDate = ds;
        state.body.pedBaseRaw = pedDiagState.lastRaw;
        state.body.pedDayOffset = next;
      }
      const earnedBlocks = Math.floor(next / 1000);
      const targetPts = formatPts(earnedBlocks * 1.5);
      const already = state.body.stepsPtsClaimed || 0;
      if (targetPts > already) {
        const delta = formatPts(targetPts - already);
        state.body.stepsPtsClaimed = targetPts;
        earnAction(delta, `Шаги: ${next}`);
      }
    }
    saveState();
    if (typeof renderBody === "function") renderBody();
    renderPedometerModal();
    document.getElementById("ped-man-val").value = "";
    showToast(`Шаги за ${ds}: ${next.toLocaleString("ru-RU")}`);
  };

  const _origRenderBodyV11 = window.renderBody;
  window.renderBody = function() {
    _origRenderBodyV11();
    updatePedPauseButtonsUI();
  };

  // ---------- 3. TIME-AWARE, MEDICATION & DOCTOR AWARE HELPERS (ALFRED & OTHERS) ----------
  window.buildContextualHelperPhrase = function() {
    const now = new Date();
    const hr = now.getHours();
    const minsNow = hr * 60 + now.getMinutes();
    const td = todayStr();

    // 1. Time-of-day greeting
    let greet = "Добрый день";
    if (hr >= 6 && hr < 12) greet = "Доброе утро";
    else if (hr >= 18 && hr < 23) greet = "Добрый вечер";
    else if (hr >= 23 || hr < 6) greet = "Уже поздно";

    // 2. Priority check: due / overdue medication today
    const dueMedTasks = (state.tasks || []).filter(t => !t.done && t.date === td && (t.isMed || t.cat === "Лекарства" || (t.title || "").toLowerCase().includes("приём:")));
    if (dueMedTasks.length) {
      const overdue = dueMedTasks.find(t => {
        if (!t.time) return true;
        const [mh, mm] = t.time.split(":").map(Number);
        return (mh * 60 + (mm || 0)) <= minsNow + 30;
      });
      if (overdue) {
        return `${greet}. Напоминаю про лекарство: «${overdue.title}»${overdue.time ? ` (${overdue.time})` : ""}. Не забудь отметить приём.`;
      }
    }

    // 3. Open doctor items / appointments
    const openDocs = (state.doctors || []).filter(d => (d.groups || []).some(g => (g.items && g.items.length) ? g.items.some(i => !i.done) : !g.done));
    const openTasks = (state.tasks || []).filter(t => !t.done && (!t.date || t.date === td) && !t.isMed);

    // 4. Late night: gentle wind-down
    if (hr >= 23 || hr < 6) {
      if (openTasks.length) return `${greet}. Осталось дел: ${openTasks.length}, но сейчас лучше отдохнуть — перенесём на утро.`;
      return `${greet}. На сегодня всё закрыто, пора отдыхать.`;
    }

    // 5. Morning (06:00 - 11:59)
    if (hr >= 6 && hr < 12) {
      if (openTasks.length) {
        const first = openTasks[0].title;
        return `${greet}! На сегодня запланировано дел: ${openTasks.length}. Можно начать с «${first}».`;
      }
      if (openDocs.length) {
        return `${greet}! Список дел пока пуст, но есть незакрытые пункты у врача: ${openDocs[0].name}.`;
      }
      return `${greet}! План на сегодня пока свободен — добавь пару главных задач на день.`;
    }

    // 6. Evening (18:00 - 22:59)
    if (hr >= 18 && hr < 23) {
      if (openTasks.length) {
        return `${greet}. До конца дня осталось ${openTasks.length} дел(а), например «${openTasks[0].title}». Закроем хотя бы одно?`;
      }
      return `${greet}. Все сегодняшние дела закрыты — отличный результат, можно спокойно выдохнуть.`;
    }

    // 7. Daytime (12:00 - 17:59)
    if (openTasks.length) {
      return `${greet}. В плане на сегодня ещё ${openTasks.length} дел(а). Следующее по списку: «${openTasks[0].title}».`;
    }
    if (openDocs.length) {
      return `${greet}. Основные дела сделаны. Напоминаю, что у врача «${openDocs[0].name}» ещё есть открытые пункты.`;
    }
    return `${greet}. На сегодня всё выполнено, идём строго по графику.`;
  };
})();
