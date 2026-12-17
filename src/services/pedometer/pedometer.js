/**
 * Единый сервис шагомера: встроенный Java-плагин NativeStep, пауза, графики 7/30 дней,
 * калории/дистанция и карточка шагов за последние 7 календарных дней.
 */
(function() {
  let pedChartRange = 7;

  let nativeStepListenerBound = false;
  let nativeStepPollTimer = null;
  const diag = {
    found: false,
    hasSensor: null,
    sensorType: "не проверено",
    permGranted: null,
    listening: false,
    lastRaw: null,
    lastTime: null,
    lastError: ""
  };

  function getNativeStep() {
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeStep) {
      return window.Capacitor.Plugins.NativeStep;
    }
    return null;
  }

  function renderNativeDiag() {
    const el = document.getElementById("ped-diag-text");
    if (!el) return;
    const sensorStr = diag.hasSensor === false
      ? "датчик шагов отсутствует на устройстве"
      : diag.sensorType;
    const permStr = diag.permGranted === true
      ? "выдано"
      : (diag.permGranted === false ? "не выдано" : "не проверено");
    const stateStr = diag.listening ? "слушает" : "остановлен";
    const rawStr = diag.lastRaw !== null
      ? `${diag.lastRaw} (в ${diag.lastTime})`
      : "ожидание шагов (пройди 10+ шагов)";
    el.innerHTML =
      `Модуль: <b>${diag.found ? "NativeStep (встроенный Android)" : "не найден (браузер)"}</b><br>` +
      `Датчик: ${escapeHtml(sensorStr)} · Права: ${escapeHtml(permStr)} · Статус: ${escapeHtml(stateStr)}<br>` +
      `Сырой датчик: ${escapeHtml(rawStr)}` +
      (diag.lastError ? `<br><span style="color:var(--danger);">Ошибка: ${escapeHtml(diag.lastError)}</span>` : "");
  }

  function applyDirectSteps(rawCount, sensorType) {
    if (typeof rawCount !== "number" || isNaN(rawCount) || rawCount < 0) return;
    diag.lastRaw = rawCount;
    diag.lastTime = new Date().toLocaleTimeString().slice(0, 8);
    if (sensorType) diag.sensorType = sensorType;
    if (!state || !state.body) { renderNativeDiag(); return; }
    const td = todayStr();

    if (state.body.pedPaused) {
      state.body.pedLastRaw = rawCount;
      renderNativeDiag();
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
      renderNativeDiag();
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
    }
    renderNativeDiag();
  }

  window.syncNativeSteps = async function(interactive = false) {
    const ns = getNativeStep();
    diag.found = !!ns;
    if (!ns) { renderNativeDiag(); return; }
    try {
      if (!nativeStepListenerBound && typeof ns.addListener === "function") {
        nativeStepListenerBound = true;
        await ns.addListener("stepUpdate", (data) => {
          if (data && typeof data.steps === "number") {
            applyDirectSteps(data.steps, data.sensorType);
          }
        });
      }
      const st = await ns.getStatus();
      if (st) {
        diag.hasSensor = !!st.hasSensor;
        diag.sensorType = st.sensorType || "unknown";
        diag.permGranted = !!st.permissionGranted;
        diag.listening = !!st.listening;
        if (typeof st.steps === "number" && st.steps > 0) {
          applyDirectSteps(st.steps, st.sensorType);
        }
      }
      if (interactive || (diag.permGranted && !diag.listening)) {
        const res = await ns.start();
        if (res) {
          diag.hasSensor = !!res.hasSensor;
          diag.sensorType = res.sensorType || diag.sensorType;
          diag.permGranted = !!res.permissionGranted;
          diag.listening = !!res.started;
          if (typeof res.steps === "number" && res.steps > 0) {
            applyDirectSteps(res.steps, res.sensorType);
          }
        }
      }
      diag.lastError = "";
    } catch (e) {
      diag.lastError = e && e.message ? e.message : String(e);
    }
    renderNativeDiag();
  };

  window.restartPedometerSensor = async function() {
    diag.lastError = "";
    await window.syncNativeSteps(true);
    showToast(diag.listening ? "Шагомер Android запущен" : "Проверь статус датчика внизу");
  };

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
    if (!state.body.pedPaused && typeof diag.lastRaw === "number") {
      // Resuming: anchor baseline to current raw hardware count so steps accumulated during pause are NOT added!
      state.body.pedBaseDate = todayStr();
      state.body.pedBaseRaw = diag.lastRaw;
      state.body.pedLastRaw = diag.lastRaw;
      state.body.pedDayOffset = state.body.steps || 0;
    }
    saveState();
    updatePedPauseButtonsUI();
    showToast(state.body.pedPaused ? "Шагомер поставлен на паузу" : "Шагомер снова считает шаги");
  };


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
        const bh = it.v > 0 ? Math.max(10, Math.round(((H - padB - padT) * it.v) / maxV)) : 3;
        const x = Math.round(8 + idx * stepX + (stepX - barW) / 2);
        const y = H - padB - bh;
        const showLbl = data.length <= 7 || idx % 5 === 0 || idx === data.length - 1;
        return `
          <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="${data.length > 10 ? 2 : 4}" fill="${it.ds === td ? 'var(--accent-btn)' : 'var(--accent-soft)'}" opacity="${it.v > 0 ? 0.92 : 0.25}"></rect>
          ${showLbl ? `<text x="${x + barW/2}" y="${H - 4}" text-anchor="middle" font-size="8.5" fill="var(--text-muted)">${it.ds.slice(8)}</text>` : ''}
        `;
      }).join("");
    }
    renderNativeDiag();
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

  function renderStepsCardV14() {
    if (!state || !state.body) return;
    const b = state.body;
    const td = todayStr();
    const todaySteps = b.stepsDate === td ? (b.steps || 0) : ((b.stepsLog && b.stepsLog[td]) || 0);
    const log = b.stepsLog || {};
    const legacy = state.stepsHistory || {};

    const pts7 = [];
    let sum7 = 0;
    for (let i = 6; i >= 0; i--) {
      const ds = addDaysToStr(td, -i);
      let v = 0;
      if (ds === td) {
        v = Math.max(todaySteps, log[ds] || 0);
      } else if (typeof log[ds] === "number") {
        v = log[ds];
      } else if (typeof legacy[ds] === "number") {
        v = legacy[ds];
      }
      sum7 += v;
      pts7.push([ds, v]);
    }
    const avg7 = Math.round(sum7 / 7);

    const disp = document.getElementById("steps-display");
    if (disp) disp.textContent = `${todaySteps.toLocaleString("ru-RU")} шагов`;

    const badge = document.getElementById("steps-points-badge");
    if (badge) badge.textContent = `+${formatPts(b.stepsPtsClaimed || 0)} б.`;

    const avgLbl = document.getElementById("steps-avg-label");
    if (avgLbl) avgLbl.textContent = `Среднее за 7 дн.: ${avg7.toLocaleString("ru-RU")} шаг. · 15 б. за 10 000`;

    const svg = document.getElementById("steps-chart");
    if (svg) {
      const maxS = Math.max(4000, ...pts7.map(x => x[1]));
      const W = 320, stepX = (W - 24) / 7, bw = 24;
      svg.innerHTML = pts7.map(([ds, cnt], i) => {
        const x = Math.round(12 + i * stepX + (stepX - bw) / 2);
        const bh = cnt > 0 ? Math.max(10, Math.round((cnt / maxS) * 40)) : 3;
        const y = 46 - bh;
        const fill = ds === td ? "var(--accent-btn)" : "var(--accent-main)";
        const op = cnt > 0 ? 0.92 : 0.22;
        return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${fill}" opacity="${op}"/>
                <text x="${x + bw/2}" y="60" text-anchor="middle" fill="var(--text-muted)" font-size="9">${ds.slice(5)}</text>`;
      }).join("");
    }
  }

  window.clearOldManualSteps = async function() {
    if (!await uiConfirm("Удалить старые ручные записи шагов за прошлые дни? Сегодняшние шаги с датчика сохранятся.")) return;
    const td = todayStr();
    const curToday = state.body.stepsDate === td ? (state.body.steps || 0) : 0;
    state.stepsHistory = {};
    state.body.stepsLog = curToday > 0 ? { [td]: curToday } : {};
    saveState();
    renderBody();
    if (typeof renderPedometerModal === "function") renderPedometerModal();
    showToast("Старые ручные записи шагов очищены");
  };


  const _origRenderBodyPed = window.renderBody;
  window.renderBody = function() {
    if (typeof _origRenderBodyPed === "function") _origRenderBodyPed();
    updatePedPauseButtonsUI();
    renderStepsCardV14();
  };

  setTimeout(renderStepsCardV14, 250);

  // Soft auto-connect after boot (only starts listener if permission is already granted)
  setTimeout(() => {
    window.syncNativeSteps(false);
    if (!nativeStepPollTimer) {
      nativeStepPollTimer = setInterval(() => {
        if (document.visibilityState === "visible") window.syncNativeSteps(false);
      }, 15000);
    }
  }, 1500);
})();

// --- Кликабельные дни на графике 7/30 дней и объединение хранилищ шагов ---
(function() {
  // ---------- 2. CLICKABLE DAYS IN PEDOMETER CHART (7D & 30D) ----------
  let pedSelectedDate = null;

  window.selectPedometerDay = function(ds) {
    pedSelectedDate = ds;
    if (typeof window.renderPedometerModal === "function") {
      window.renderPedometerModal();
    }
  };

  function formatShortRuDate(ds) {
    if (!ds) return "сегодня";
    const td = todayStr();
    if (ds === td) return "сегодня";
    const parts = ds.split("-");
    return parts.length === 3 ? `${parts[2]}.${parts[1]}` : ds;
  }

  const _origRenderPedModalV207 = window.renderPedometerModal;
  window.renderPedometerModal = function() {
    if (typeof _origRenderPedModalV207 === "function") _origRenderPedModalV207();
    if (!state || !state.body) return;
    const td = todayStr();
    if (!pedSelectedDate) pedSelectedDate = td;

    const log = state.body.stepsLog || {};
    const legacy = state.stepsHistory || {};
    const todaySteps = state.body.stepsDate === td ? (state.body.steps || 0) : (log[td] || 0);

    function getStepsForDate(ds) {
      if (ds === td) return Math.max(todaySteps, log[ds] || 0);
      if (typeof log[ds] === "number") return log[ds];
      if (typeof legacy[ds] === "number") return legacy[ds];
      return 0;
    }

    const selSteps = getStepsForDate(pedSelectedDate);
    const weightKg = parseFloat(state.body.weight) || 62;
    const heightCm = parseFloat(state.profile && state.profile.height) || 168;
    const strideM = (heightCm * 0.415) / 100;
    const km = (selSteps * strideM) / 1000;
    const kcal = Math.round(selSteps * 0.04 * (weightKg / 65));

    const elToday = document.getElementById("ped-today-val");
    const elKcal = document.getElementById("ped-kcal-val");
    const elKm = document.getElementById("ped-km-val");
    if (elToday) {
      elToday.textContent = selSteps.toLocaleString("ru-RU");
      const lbl = elToday.nextElementSibling;
      if (lbl) lbl.textContent = `Шагов (${formatShortRuDate(pedSelectedDate)})`;
    }
    if (elKcal) elKcal.textContent = `${kcal} ккал`;
    if (elKm) elKm.textContent = `${km.toFixed(2)} км`;

    // Re-render clickable chart bars
    const svg = document.getElementById("ped-modal-chart");
    if (svg) {
      const is30 = document.getElementById("ped-range-30")?.classList.contains("active");
      const n = is30 ? 30 : 7;
      const data = [];
      for (let i = n - 1; i >= 0; i--) {
        const ds = addDaysToStr(td, -i);
        data.push({ ds, v: getStepsForDate(ds) });
      }
      const maxV = Math.max(3000, ...data.map(x => x.v));
      const W = 320, H = 90, padB = 18, padT = 8;
      const barW = Math.max(5, Math.floor((W - 16) / data.length) - (data.length > 10 ? 2 : 8));
      const stepX = (W - 16) / data.length;
      svg.innerHTML = data.map((it, idx) => {
        const bh = it.v > 0 ? Math.max(10, Math.round(((H - padB - padT) * it.v) / maxV)) : 3;
        const x = Math.round(8 + idx * stepX + (stepX - barW) / 2);
        const y = H - padB - bh;
        const isSel = it.ds === pedSelectedDate;
        const fill = isSel ? "var(--accent-btn)" : (it.ds === td ? "var(--accent-main)" : "var(--accent-soft)");
        const showLbl = data.length <= 7 || idx % 5 === 0 || idx === data.length - 1;
        return `
          <g class="ped-bar-hit" onclick="selectPedometerDay('${it.ds}')">
            <rect x="${Math.round(8 + idx * stepX)}" y="0" width="${Math.ceil(stepX)}" height="${H}" fill="transparent"></rect>
            <rect x="${x}" y="${y}" width="${barW}" height="${bh}" rx="${data.length > 10 ? 2 : 4}" fill="${fill}" opacity="${it.v > 0 || isSel ? 0.96 : 0.25}" ${isSel ? 'stroke="var(--text-primary)" stroke-width="1.2"' : ''}></rect>
            ${showLbl ? `<text x="${x + barW/2}" y="${H - 4}" text-anchor="middle" font-size="8.5" font-weight="${isSel ? '800' : '400'}" fill="${isSel ? 'var(--text-primary)' : 'var(--text-muted)'}">${it.ds.slice(8)}</text>` : ''}
          </g>
        `;
      }).join("");
    }
  };

  const _origOpenPedV207 = window.openPedometerModal;
  window.openPedometerModal = function() {
    pedSelectedDate = todayStr();
    if (typeof _origOpenPedV207 === "function") _origOpenPedV207();
  };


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

  setTimeout(unifyStepsStores, 550);
})();
