/**
 * Мост Capacitor 7: доступ к нативным плагинам, экспорт и отправка резервных копий на Android.
 */
(function() {
  // ---------- 1. HELPER TO GET CAPACITOR 7 NATIVE PLUGINS WITHOUT BUNDLER ----------
  const _registeredPlugins = {};
  function getCapPlugin(name) {
    if (!window.Capacitor) return null;
    if (window.Capacitor.Plugins && window.Capacitor.Plugins[name]) {
      return window.Capacitor.Plugins[name];
    }
    if (_registeredPlugins[name]) return _registeredPlugins[name];
    if (typeof window.Capacitor.registerPlugin === "function") {
      try {
        const p = window.Capacitor.registerPlugin(name);
        if (p) {
          _registeredPlugins[name] = p;
          return p;
        }
      } catch (e) {}
    }
    return null;
  }

  function isNativeAndroid() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  // (v12 sec 2 removed — replaced by NativeStepPlugin)

  // ---------- 3. NATIVE ANDROID JSON EXPORT & SHARE (FILESYSTEM + SHARE) ----------
  async function saveOrShareFileNative(fileName, textContent, shareTitle) {
    if (isNativeAndroid()) {
      const Filesystem = getCapPlugin("Filesystem");
      const Share = getCapPlugin("Share");
      if (Filesystem) {
        // First try writing to Documents so it stays on device, then offer Share sheet from Cache
        let savedPath = "";
        try {
          await Filesystem.writeFile({
            path: fileName,
            data: textContent,
            directory: "DOCUMENTS",
            encoding: "utf8"
          });
          savedPath = "Документы/" + fileName;
        } catch (docErr) {}

        if (Share) {
          try {
            const cacheRes = await Filesystem.writeFile({
              path: fileName,
              data: textContent,
              directory: "CACHE",
              encoding: "utf8"
            });
            const fileUri = cacheRes && cacheRes.uri ? cacheRes.uri : null;
            if (fileUri) {
              await Share.share({
                title: shareTitle || fileName,
                text: savedPath ? `Сохранено в ${savedPath}` : fileName,
                url: fileUri,
                dialogTitle: shareTitle || "Сохранить или отправить файл"
              });
              if (savedPath) showToast(`Копия сохранена в ${savedPath}`);
              return true;
            }
          } catch (shErr) {}
        }

        if (savedPath) {
          showToast(`Файл сохранён в ${savedPath}`);
          return true;
        }
      }
    }

    // Browser / fallback
    try {
      const blob = new Blob([textContent], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
      showToast(`Файл ${fileName} скачан`);
      return true;
    } catch (e) {
      uiAlert("Не удалось сохранить файл: " + (e && e.message ? e.message : String(e)));
      return false;
    }
  }

  window.exportBackup = async function() {
    state.lastBackupDate = todayStr();
    saveState();
    updateBackupStatusUI();
    const fileName = `tracker2000_backup_${todayStr()}.json`;
    const jsonStr = JSON.stringify(state, null, 2);
    await saveOrShareFileNative(fileName, jsonStr, "Резервная копия Трекер2000");
  };

  window.shareBackupToGoogleDrive = async function() {
    state.lastBackupDate = todayStr();
    saveState();
    updateBackupStatusUI();
    const fileName = `tracker2000_backup_${todayStr()}.json`;
    const jsonStr = JSON.stringify(state, null, 2);
    if (!isNativeAndroid()) {
      try {
        const file = new File([jsonStr], fileName, { type: "application/json" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Резервная копия Трекер2000" });
          return;
        }
      } catch (e) {}
    }
    await saveOrShareFileNative(fileName, jsonStr, "Поделиться копией Трекер2000");
  };

})();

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
        const bh = cnt > 0 ? Math.max(5, Math.round((cnt / maxS) * 40)) : 4;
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
        const bh = Math.max(4, Math.round(((H - padB - padT) * it.v) / maxV));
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

/**
 * Облачная синхронизация через Supabase, проверка обновлений и единая точка старта приложения (bootstrapApp).
 */
(function() {
  const APP_VERSION = "2.10.5";
  const VERSION_JSON_URLS = [
    "https://raw.githubusercontent.com/sa-ksu/ADHDtracker/main/version.json",
    "https://raw.githubusercontent.com/sa-ksu/AHDHtracker/main/version.json"
  ];
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";

  let sbClient = null;
  let sbUser = null;
  let authMode = "login";
  let cloudSyncTimer = null;
  let isApplyingCloudState = false;

  // ---------- 1. SUPABASE INIT (PERSISTENT SESSION + AUTO REFRESH) ----------
  function initSupabaseClient() {
    if (sbClient) return sbClient;
    if (window.supabase && typeof window.supabase.createClient === "function") {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: window.localStorage
        }
      });
    }
    return sbClient;
  }

  function updateCloudAccountUI(statusMsg) {
    const emailEl = document.getElementById("cloud-user-email");
    const statusEl = document.getElementById("cloud-sync-status");
    const syncBtn = document.getElementById("btn-cloud-sync-now");
    const actBtn = document.getElementById("btn-cloud-auth-action");
    if (!emailEl || !actBtn) return;

    if (sbUser) {
      emailEl.textContent = sbUser.email || "Аккаунт подключён";
      if (statusEl) statusEl.textContent = statusMsg || "Синхронизация активна";
      if (syncBtn) syncBtn.style.display = "inline-flex";
      actBtn.textContent = "Выйти";
      actBtn.className = "btn btn-ghost btn-pill";
      actBtn.onclick = signOutCloud;
    } else {
      emailEl.textContent = "Локальный режим (без входа)";
      if (statusEl) statusEl.textContent = statusMsg || "Войди, чтобы данные сохранялись в облаке";
      if (syncBtn) syncBtn.style.display = "none";
      actBtn.textContent = "Войти";
      actBtn.className = "btn btn-pill";
      actBtn.onclick = () => openAuthModal("login");
    }
  }

  window.openAuthModal = function(mode = "login") {
    switchAuthTab(mode);
    const err = document.getElementById("auth-error-box");
    if (err) { err.style.display = "none"; err.textContent = ""; }
    openModal("modal-auth");
  };

  window.switchAuthTab = function(mode) {
    authMode = mode;
    const tL = document.getElementById("auth-tab-login");
    const tR = document.getElementById("auth-tab-register");
    const btn = document.getElementById("btn-auth-submit");
    const desc = document.getElementById("auth-desc");
    if (tL) tL.classList.toggle("active", mode === "login");
    if (tR) tR.classList.toggle("active", mode === "register");
    if (btn) btn.textContent = mode === "login" ? "Войти в аккаунт" : "Создать аккаунт";
    if (desc) desc.textContent = mode === "login"
      ? "Войди по почте и паролю, чтобы восстановить и синхронизировать данные на всех устройствах."
      : "Создай свой личный аккаунт — текущие локальные данные трекера автоматически перенесутся в облако.";
  };

  function showAuthError(msg) {
    const err = document.getElementById("auth-error-box");
    if (err) { err.textContent = msg; err.style.display = "block"; }
  }

  window.submitAuthForm = async function() {
    const sb = initSupabaseClient();
    if (!sb) return showAuthError("Нет подключения к облачному модулю (проверь интернет).");
    const email = (document.getElementById("auth-email")?.value || "").trim();
    const password = (document.getElementById("auth-password")?.value || "");
    if (!email || !email.includes("@")) return showAuthError("Введи корректный Email.");
    if (password.length < 6) return showAuthError("Пароль должен быть не короче 6 символов.");

    const btn = document.getElementById("btn-auth-submit");
    const oldTxt = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Подключаемся..."; }
    try {
      let res;
      if (authMode === "register") {
        res = await sb.auth.signUp({ email, password });
      } else {
        res = await sb.auth.signInWithPassword({ email, password });
      }
      if (res.error) {
        showAuthError(res.error.message || "Ошибка входа.");
      } else if (res.data && res.data.user) {
        sbUser = res.data.user;
        closeModal("modal-auth");
        updateCloudAccountUI("Синхронизация...");
        await syncCloudOnLogin();
        showToast(authMode === "register" ? "Аккаунт создан и синхронизирован" : "Вход выполнен");
      } else {
        showAuthError("Проверь почту для подтверждения или попробуй войти.");
      }
    } catch (e) {
      showAuthError("Ошибка сети. Проверь подключение к интернету.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = oldTxt; }
    }
  };

  window.sendPasswordReset = async function() {
    const sb = initSupabaseClient();
    if (!sb) return uiAlert("Нет подключения к сети.");
    const email = (document.getElementById("auth-email")?.value || "").trim() || await uiPrompt("Введи почту, на которую зарегистрирован аккаунт:", "", "Восстановление пароля");
    if (!email || !email.includes("@")) return uiAlert("Введи корректный Email.");
    try {
      const { error } = await sb.auth.resetPasswordForEmail(email);
      if (error) return uiAlert("Ошибка: " + error.message);
      uiAlert("Письмо для сброса пароля отправлено на " + email + ". Проверь входящие и папку «Спам».");
    } catch (e) {
      uiAlert("Не удалось отправить письмо. Проверь интернет.");
    }
  };

  window.signOutCloud = async function() {
    if (!await uiConfirm("Выйти из облачного аккаунта на этом устройстве? Локальная копия останется в памяти.")) return;
    const sb = initSupabaseClient();
    if (sb) await sb.auth.signOut();
    sbUser = null;
    updateCloudAccountUI("Выход выполнен (локальный режим)");
    showToast("Выход из аккаунта выполнен");
  };

  function hasMeaningfulLocalData() {
    return SyncPolicy.hasMeaningfulLocalData(state);
  }

  function buildCloudStatePayload() {
    return SyncPolicy.sanitizeCloudPayload(state);
  }

  async function pushStateToCloud(silent = true) {
    if (!sbUser || !sbClient || isApplyingCloudState) return;
    try {
      const payload = buildCloudStatePayload();
      const { error } = await sbClient.from("user_states").upsert({
        user_id: sbUser.id,
        email: sbUser.email || "",
        state: payload,
        updated_at: new Date().toISOString()
      }, { onConflict: "user_id" });
      if (!error) {
        updateCloudAccountUI("Сохранено в облаке: " + new Date().toLocaleTimeString().slice(0,5));
        if (!silent) showToast("Данные синхронизированы с облаком");
      } else {
        const msg = (error.message || "").toLowerCase().includes("jwt")
          ? "Сессия истекла — войди заново"
          : ("Ошибка записи: " + (error.message || error.code || "сбой"));
        updateCloudAccountUI(msg);
        if (!silent) showToast(msg);
      }
    } catch (e) {
      const em = (e && e.message) ? e.message : "нет сети";
      updateCloudAccountUI("Нет связи с облаком: " + em);
      if (!silent) showToast("Нет связи с облаком: " + em);
    }
  }

  async function syncCloudOnLogin() {
    if (!sbUser || !sbClient) return;
    try {
      const { data, error } = await sbClient.from("user_states").select("state, updated_at").eq("user_id", sbUser.id).maybeSingle();
      if (error) {
        updateCloudAccountUI("Ошибка облака: " + (error.message || error.code || "нет ответа"));
        return;
      }
      if (!data || !data.state) {
        // Cloud is empty! Safely preserve & upload existing local data (Section 7)
        if (hasMeaningfulLocalData()) {
          await pushStateToCloud(true);
          updateCloudAccountUI("Локальные данные перенесены в облако");
        } else {
          await pushStateToCloud(true);
        }
        return;
      }
      const cloudTs = data.updated_at ? new Date(data.updated_at).getTime() : 0;
      const localTs = (state && state._updatedAt) || 0;
      const cloudDecision = SyncPolicy.decide({
        cloudHasState: true,
        cloudTs: cloudTs,
        localTs: localTs,
        localHasData: hasMeaningfulLocalData()
      });
      if (cloudDecision === "pull") {
        isApplyingCloudState = true;
        const localBooks = Array.isArray(state.readerBooks) ? state.readerBooks : [];
        const localMedFiles = Array.isArray(state.medicalFiles) ? state.medicalFiles : [];
        state = mergeWithDefaults(data.state);
        if (localBooks.length && (!Array.isArray(state.readerBooks) || !state.readerBooks.length)) {
          state.readerBooks = localBooks;
        }
        if (localMedFiles.length && (!Array.isArray(state.medicalFiles) || !state.medicalFiles.length)) {
          state.medicalFiles = localMedFiles;
        }
        state._updatedAt = cloudTs || Date.now();
        applyTheme(state.theme);
        saveState();
        renderAll();
        isApplyingCloudState = false;
        updateCloudAccountUI("Загружено из облака");
      } else if (cloudDecision === "merge") {
        isApplyingCloudState = true;
        const merged = SyncPolicy.mergeStates(state, data.state, localTs, cloudTs);
        state = mergeWithDefaults(merged);
        if (Array.isArray(merged.readerBooks)) state.readerBooks = merged.readerBooks;
        if (Array.isArray(merged.medicalFiles)) state.medicalFiles = merged.medicalFiles;
        applyTheme(state.theme);
        renderAll();
        isApplyingCloudState = false;
        saveState();
        updateCloudAccountUI("Облако и это устройство сведены");
      } else {
        await pushStateToCloud(true);
      }
    } catch (e) {
      updateCloudAccountUI("Нет связи с облаком: " + ((e && e.message) || "проверь сеть"));
    }
  }

  window.syncCloudNow = async function(manual = false) {
    if (!sbUser) return openAuthModal("login");
    await syncCloudOnLogin();
    if (manual) await pushStateToCloud(false);
  };

  // Метка времени и отложенная отправка. Саму запись делает Persist.
  Persist.beforeSave(function () {
    if (state) state._updatedAt = Date.now();
  });
  Persist.afterSave(function () {
    if (sbUser && !isApplyingCloudState) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = setTimeout(() => pushStateToCloud(true), 2200);
    }
  });

  // ---------- 2. AUTO-UPDATE CHECKER (version.json ON GITHUB) ----------
  function compareSemver(a, b) {
    const pa = String(a || "0").split(".").map(Number);
    const pb = String(b || "0").split(".").map(Number);
    for (let i = 0; i < 3; i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d !== 0) return d;
    }
    return 0;
  }

  window.checkForAppUpdate = async function(manual = false) {
    const statusEl = document.getElementById("app-update-status");
    if (manual && statusEl) statusEl.textContent = "Проверяю...";
    let checked = false;
    for (const url of VERSION_JSON_URLS) {
      try {
        const res = await fetch(url + "?t=" + Date.now(), { cache: "no-store" });
        if (!res.ok) continue;
        const info = await res.json();
        checked = true;
        const dlUrl = (info && info.apkUrl) || "https://github.com/sa-ksu/ADHDtracker/releases/latest/download/Tracker2000-latest.apk";
        if (info && info.version && compareSemver(info.version, APP_VERSION) > 0) {
          const b = document.getElementById("app-update-banner");
          const t = document.getElementById("upd-banner-title");
          const n = document.getElementById("upd-banner-notes");
          const l = document.getElementById("upd-banner-link");
          if (t) t.textContent = `Доступно обновление v${info.version}`;
          if (n) n.textContent = info.notes || "Новая версия Трекер2000 готова к установке";
          if (l) l.href = dlUrl;
          if (b) b.classList.add("show");
          if (statusEl) statusEl.innerHTML = `Есть v${escapeHtml(info.version)} — <a href="${escapeHtml(dlUrl)}" target="_blank" rel="noopener" style="color:var(--accent-soft); font-weight:700;">скачать APK</a>`;
          if (manual) showToast(`Доступна версия v${info.version}`);
        } else {
          if (statusEl) statusEl.textContent = `Версия v${APP_VERSION} (актуальная)`;
          if (manual) showToast(`Установлена последняя версия v${APP_VERSION}`);
        }
        break;
      } catch (e) {}
    }
    if (!checked && manual) {
      if (statusEl) statusEl.textContent = `Версия v${APP_VERSION} (нет сети)`;
      showToast("Не удалось проверить обновления — проверь интернет");
    }
  };


  // ---------- ЕДИНАЯ ИНИЦИАЛИЗАЦИЯ ПРИЛОЖЕНИЯ ----------
  const _origBootstrapBase = window.bootstrapApp;
  window.bootstrapApp = async function() {
    if (typeof _origBootstrapBase === "function") await _origBootstrapBase();

    if (typeof window.initThemeEngineOnBoot === "function") window.initThemeEngineOnBoot();
    if (typeof window.applyCalorieVisibility === "function") window.applyCalorieVisibility();
    if (typeof window.syncMaleCycleVisibility === "function") window.syncMaleCycleVisibility();
    if (typeof window.ensureSalaryRules === "function") window.ensureSalaryRules();

    setTimeout(() => {
      if (!state.onboardingCompleted) {
        const obEl = document.getElementById("modal-onboarding");
        if (obEl && !obEl.classList.contains("show")) openOnboardingWizard(false);
      } else {
        if (typeof window.checkPartnerPhaseTransition === "function" && !window.checkPartnerPhaseTransition()) {
          if (typeof window.triggerButlerEvent === "function") window.triggerButlerEvent("greet_auto");
        }
      }
    }, 950);

    const sb = initSupabaseClient();
    if (sb) {
      try {
        const { data } = await sb.auth.getSession();
        if (data && data.session && data.session.user) {
          sbUser = data.session.user;
          updateCloudAccountUI("Подключено");
          await syncCloudOnLogin();
        } else {
          updateCloudAccountUI();
          if (!state.onboardingCompleted && !sessionStorage.getItem("t2000_auth_prompted")) {
            sessionStorage.setItem("t2000_auth_prompted", "1");
            setTimeout(() => { openAuthModal("login"); }, 450);
          }
        }
        sb.auth.onAuthStateChange((event, session) => {
          sbUser = session && session.user ? session.user : null;
          updateCloudAccountUI();
        });
      } catch (e) {
        updateCloudAccountUI("Офлайн-режим");
      }
    }
    checkForAppUpdate(false);
  };
})();

// --- Суточный интервал проверки обновлений и кнопка «Обновить» в шапке ---
(function() {
  // ---------- 1. 24-HOUR AUTOMATIC UPDATE CHECK + HEADER "ОБНОВИТЬ" BUTTON ----------
  const UPD_CHECK_KEY = "t2000_last_upd_check_ts";
  const DAY_MS = 24 * 60 * 60 * 1000;

  const _origCheckForAppUpdate = window.checkForAppUpdate;
  window.checkForAppUpdate = async function(manual = false) {
    try { localStorage.setItem(UPD_CHECK_KEY, String(Date.now())); } catch (e) {}
    if (typeof _origCheckForAppUpdate === "function") {
      await _origCheckForAppUpdate(manual);
    }
    const banner = document.getElementById("app-update-banner");
    const link = document.getElementById("upd-banner-link");
    const hdrBtn = document.getElementById("header-update-btn");
    if (hdrBtn && banner && banner.classList.contains("show")) {
      if (link && link.href) hdrBtn.href = link.href;
      hdrBtn.classList.add("show");
    }
  };

  function maybeRunDailyUpdateCheck() {
    let last = 0;
    try { last = parseInt(localStorage.getItem(UPD_CHECK_KEY) || "0", 10) || 0; } catch (e) {}
    if (Date.now() - last >= DAY_MS) {
      window.checkForAppUpdate(false);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") maybeRunDailyUpdateCheck();
  });
  setInterval(maybeRunDailyUpdateCheck, 60 * 60 * 1000);

})();

// ==================== V2.10.4: AUTH PASSWORD EYE + DEEP-LINK PASSWORD RESET ====================
(function () {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const DEEP_LINK_RESET = "tracker2000://reset-password";

  let authSb = null;
  function getAuthSb() {
    if (authSb) return authSb;
    if (window.supabase && typeof window.supabase.createClient === "function") {
      authSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: window.localStorage,
        },
      });
    }
    return authSb;
  }

  function isNativeApp() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  window.translateAuthError = function translateAuthError(raw) {
    const m = String(raw || "").toLowerCase();
    if (m.includes("rate limit") || m.includes("over_email_send_rate_limit") || m.includes("too many requests")) {
      return "Слишком много писем за час (лимит Supabase). Подожди 15–30 минут и попробуй снова.";
    }
    if (m.includes("invalid login credentials")) return "Неверная почта или пароль.";
    if (m.includes("email not confirmed")) return "Почта ещё не подтверждена — проверь входящие.";
    if (m.includes("redirect") && m.includes("not allowed")) {
      return "В Supabase не добавлен Redirect URL: tracker2000://reset-password";
    }
    if (m.includes("password should be at least")) return "Пароль должен быть не короче 6 символов.";
    return raw || "Неизвестная ошибка авторизации.";
  }

  function attachPasswordEye(inputEl) {
    if (!inputEl || inputEl.dataset.eyeAttached === "1") return;
    inputEl.dataset.eyeAttached = "1";

    const wrap = document.createElement("div");
    wrap.style.cssText = "position:relative; width:100%; margin-bottom:10px;";
    inputEl.parentNode.insertBefore(wrap, inputEl);
    wrap.appendChild(inputEl);
    inputEl.style.marginBottom = "0";
    inputEl.style.paddingRight = "40px";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", "Показать или скрыть пароль");
    btn.style.cssText =
      "position:absolute; right:6px; top:50%; transform:translateY(-50%); width:30px; height:30px; border:none; background:transparent; color:var(--text-muted); cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0;";

    const eyeOpen =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    const eyeOff =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

    btn.innerHTML = eyeOpen;
    btn.onclick = () => {
      const hidden = inputEl.type === "password";
      inputEl.type = hidden ? "text" : "password";
      btn.innerHTML = hidden ? eyeOff : eyeOpen;
    };
    wrap.appendChild(btn);
  }

  function ensureNewPasswordModal() {
    if (document.getElementById("modal-new-password")) return;
    const div = document.createElement("div");
    div.id = "modal-new-password";
    div.className = "modal-backdrop";
    div.style.cssText = "align-items:center; z-index:4900;";
    div.innerHTML = `
      <div class="modal-sheet" style="max-width:400px;">
        <div class="modal-title">
          <span>Новый пароль</span>
          <button class="btn btn-ghost btn-pill" type="button" onclick="closeModal('modal-new-password')">✕</button>
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px; line-height:1.45;">
          Придумай новый пароль для аккаунта Трекер2000 (минимум 6 символов).
        </div>
        <label class="label">Новый пароль</label>
        <input type="password" id="np-pass-1" class="input" placeholder="Минимум 6 символов" autocomplete="new-password">
        <label class="label">Повтори новый пароль</label>
        <input type="password" id="np-pass-2" class="input" placeholder="Повтори пароль" autocomplete="new-password">
        <div id="np-error-box" style="display:none; font-size:11.5px; color:var(--danger); margin-bottom:10px;"></div>
        <button class="btn" id="btn-np-submit" type="button" onclick="submitNewPassword()">Сохранить новый пароль</button>
      </div>
    `;
    document.body.appendChild(div);
    attachPasswordEye(document.getElementById("np-pass-1"));
    attachPasswordEye(document.getElementById("np-pass-2"));
  }

  window.openNewPasswordModal = function () {
    ensureNewPasswordModal();
    const p1 = document.getElementById("np-pass-1");
    const p2 = document.getElementById("np-pass-2");
    const err = document.getElementById("np-error-box");
    if (p1) p1.value = "";
    if (p2) p2.value = "";
    if (err) {
      err.style.display = "none";
      err.textContent = "";
    }
    if (typeof closeModal === "function") closeModal("modal-auth");
    if (typeof openModal === "function") openModal("modal-new-password");
  };

  window.submitNewPassword = async function () {
    const sb = getAuthSb();
    const p1 = (document.getElementById("np-pass-1")?.value || "").trim();
    const p2 = (document.getElementById("np-pass-2")?.value || "").trim();
    const err = document.getElementById("np-error-box");
    const btn = document.getElementById("btn-np-submit");

    const showErr = (t) => {
      if (err) {
        err.textContent = t;
        err.style.display = "block";
      }
    };

    if (!sb) return showErr("Нет подключения к облаку.");
    if (p1.length < 6) return showErr("Пароль должен быть не короче 6 символов.");
    if (p1 !== p2) return showErr("Пароли не совпадают.");

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Сохраняю...";
    }
    try {
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) {
        showErr(translateAuthError(error.message));
      } else {
        if (typeof closeModal === "function") closeModal("modal-new-password");
        if (typeof showToast === "function") showToast("Пароль успешно изменён");
      }
    } catch (e) {
      showErr("Ошибка сети. Проверь интернет и попробуй ещё раз.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Сохранить новый пароль";
      }
    }
  };

  window.sendPasswordReset = async function () {
    const sb = getAuthSb();
    if (!sb) return uiAlert("Нет подключения к сети.");
    const emailInput = (document.getElementById("auth-email")?.value || "").trim();
    const email = emailInput || (await uiPrompt("Введи почту, на которую зарегистрирован аккаунт:", "", "Восстановление пароля"));
    if (!email || !email.includes("@")) return uiAlert("Введи корректный Email.");

    const redirectTo = isNativeApp()
      ? DEEP_LINK_RESET
      : window.location.origin + window.location.pathname;

    try {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) return uiAlert(translateAuthError(error.message));
      uiAlert(
        "Письмо отправлено на " +
          email +
          ". Открой его на телефоне и нажми на ссылку — приложение откроется и предложит ввести новый пароль. Если письма нет, проверь папку «Спам»."
      );
    } catch (e) {
      uiAlert("Не удалось отправить письмо. Проверь интернет.");
    }
  };

  async function handleRecoveryUrl(rawUrl) {
    if (!rawUrl || !rawUrl.includes("reset-password")) return;
    const sb = getAuthSb();
    if (!sb) return;
    try {
      const hashIdx = rawUrl.indexOf("#");
      const queryIdx = rawUrl.indexOf("?");
      const hashParams = hashIdx >= 0 ? new URLSearchParams(rawUrl.slice(hashIdx + 1)) : new URLSearchParams();
      const queryStr = queryIdx >= 0 ? rawUrl.slice(queryIdx + 1, hashIdx >= 0 ? hashIdx : undefined) : "";
      const queryParams = new URLSearchParams(queryStr);

      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      const code = queryParams.get("code");

      if (accessToken && refreshToken) {
        const { error } = await sb.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (!error) window.openNewPasswordModal();
        else uiAlert(translateAuthError(error.message));
      } else if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (!error) window.openNewPasswordModal();
        else uiAlert(translateAuthError(error.message));
      }
    } catch (e) {
      uiAlert("Не удалось обработать ссылку сброса пароля.");
    }
  }

  function initAuthFix() {
    attachPasswordEye(document.getElementById("auth-password"));
    ensureNewPasswordModal();

    const sb = getAuthSb();
    if (sb) {
      sb.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") {
          window.openNewPasswordModal();
        }
      });
    }

    if (window.location.hash && window.location.hash.includes("type=recovery")) {
      window.openNewPasswordModal();
    }

    try {
      const CapApp =
        (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) ||
        (window.Capacitor && typeof window.Capacitor.registerPlugin === "function" && window.Capacitor.registerPlugin("App"));
      if (CapApp && typeof CapApp.getLaunchUrl === "function") {
        CapApp.getLaunchUrl().then((res) => { if (res && res.url) handleRecoveryUrl(res.url); }).catch(() => {});
      }
      if (CapApp && typeof CapApp.addListener === "function") {
        CapApp.addListener("appUrlOpen", (data) => {
          if (data && data.url) handleRecoveryUrl(data.url);
        });
      }
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAuthFix);
  } else {
    initAuthFix();
  }
})();

// --- Проверка ссылки сброса пароля при холодном старте приложения ---
(function() {
  // Cold-start deep link check for password reset
  async function checkColdStartRecoveryLink() {
    try {
      const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (CapApp && typeof CapApp.getLaunchUrl === "function") {
        const res = await CapApp.getLaunchUrl();
        if (res && res.url && res.url.includes("reset-password") && typeof window.openNewPasswordModal === "function") {
          window.openNewPasswordModal();
        }
      }
    } catch (e) {}
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", checkColdStartRecoveryLink);
  } else {
    setTimeout(checkColdStartRecoveryLink, 400);
  }
})();

/**
 * Шифрование сейфа в браузере: AES-256-GCM, ключ из пароля через PBKDF2 (150000 итераций, SHA-256).
 * Пароль и CryptoKey живут только в памяти, пока сейф открыт. saveState при включённом шифре записывает пустые vaultItems и bio.
 */
// ==================== V2.0.8: CLIENT-SIDE AES-256-GCM VAULT ENCRYPTION (WEB CRYPTO API) ====================
(function() {
  let _vaultCryptoKey = null; // In-memory CryptoKey while unlocked
  let _vaultUnlocked = false;
  let _vaultPassCache = null; // Only in RAM during current unlocked session

  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function deriveAesKey(password, saltBytes) {
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 150000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptVaultPayload(password, payloadObj) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(payloadObj));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    return {
      blob: { v: 1, salt: bufToB64(salt), iv: bufToB64(iv), ct: bufToB64(ct) },
      key
    };
  }

  async function decryptVaultPayload(password, encBlob) {
    const salt = b64ToBuf(encBlob.salt);
    const iv = b64ToBuf(encBlob.iv);
    const ct = b64ToBuf(encBlob.ct);
    const key = await deriveAesKey(password, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
    const jsonStr = new TextDecoder().decode(plainBuf);
    return { data: JSON.parse(jsonStr), key };
  }

  function isVaultEncrypted() {
    return !!(state && state.vaultEncrypted && state.vaultEncrypted.ct);
  }

  async function reEncryptInMemoryVault() {
    if (!isVaultEncrypted() || !_vaultUnlocked || !_vaultPassCache) return;
    try {
      const payload = {
        vaultItems: Array.isArray(state.vaultItems) ? state.vaultItems : [],
        bio: (state.profile && state.profile.bio) ? state.profile.bio : ""
      };
      const res = await encryptVaultPayload(_vaultPassCache, payload);
      state.vaultEncrypted = res.blob;
      _vaultCryptoKey = res.key;
    } catch (e) {}
  }

  // Перед записью прячем открытый текст сейфа. Persist вернёт его в память после saveState.
  Persist.beforeSave(function () {
    if (!isVaultEncrypted()) return;
    const savedItems = state.vaultItems;
    const savedBio = state.profile ? state.profile.bio : "";
    state.vaultItems = [];
    if (state.profile) state.profile.bio = "";
    return function () {
      if (_vaultUnlocked) {
        state.vaultItems = savedItems;
        if (state.profile) state.profile.bio = savedBio;
      }
    };
  });

  // Sanitize both exportBackup AND shareBackupToGoogleDrive when vault is encrypted
  function wrapBackupSanitizer(fnName) {
    const orig = window[fnName];
    if (typeof orig !== "function") return;
    window[fnName] = async function() {
      if (isVaultEncrypted()) {
        const savedItems = state.vaultItems;
        const savedBio = state.profile ? state.profile.bio : "";
        state.vaultItems = [];
        if (state.profile) state.profile.bio = "";
        try {
          return await orig.apply(this, arguments);
        } finally {
          if (_vaultUnlocked) {
            state.vaultItems = savedItems;
            if (state.profile) state.profile.bio = savedBio;
          }
        }
      }
      return await orig.apply(this, arguments);
    };
  }
  wrapBackupSanitizer("exportBackup");
  wrapBackupSanitizer("shareBackupToGoogleDrive");

  function ensureVaultSecurityContainer() {
    const pane = document.getElementById("set-pane-vault");
    if (!pane) return null;
    let bar = document.getElementById("vault-security-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "vault-security-bar";
      bar.style.marginBottom = "12px";
      pane.insertBefore(bar, pane.firstChild);
    }
    return bar;
  }

  function setVaultContentVisible(visible) {
    const pane = document.getElementById("set-pane-vault");
    if (!pane) return;
    Array.from(pane.children).forEach(ch => {
      if (ch.id === "vault-security-bar") return;
      if (visible) {
        ch.style.display = ch.dataset.origDisplay || "";
      } else {
        if (ch.dataset.origDisplay === undefined) ch.dataset.origDisplay = ch.style.display || "";
        ch.style.display = "none";
      }
    });
  }

  window.renderVaultSecurityUI = function() {
    const bar = ensureVaultSecurityContainer();
    if (!bar) return;
    const hasWebCrypto = !!(window.crypto && window.crypto.subtle);

    if (!hasWebCrypto) {
      bar.innerHTML = `<div class="sub-card" style="font-size:11.5px; color:var(--text-muted);">Шифрование Web Crypto недоступно в этом браузере.</div>`;
      setVaultContentVisible(true);
      return;
    }

    if (!isVaultEncrypted()) {
      setVaultContentVisible(true);
      bar.innerHTML = `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:12.5px;">Защита сейфа (AES-256)</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Сейчас пароли хранятся без шифрования. Задай мастер-пароль, чтобы в облако улетал только шифр.</div>
          </div>
          <button class="btn btn-pill" onclick="setupVaultMasterPassword()">Защитить</button>
        </div>
      `;
      return;
    }

    if (!_vaultUnlocked) {
      setVaultContentVisible(false);
      bar.innerHTML = `
        <div class="sub-card" style="padding:14px; text-align:center;">
          <div style="font-weight:800; font-size:14px; margin-bottom:4px;">Сейф зашифрован (AES-256)</div>
          <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:12px;">Введи мастер-пароль, чтобы расшифровать анкету и пароли.</div>
          <input type="password" id="vault-unlock-input" class="input" placeholder="Мастер-пароль или PIN" onkeydown="if(event.key==='Enter') unlockVaultWithPassword()">
          <button class="btn" style="width:100%; margin-bottom:8px;" onclick="unlockVaultWithPassword()">Разблокировать</button>
          <button class="btn btn-ghost btn-sm" style="width:100%; font-size:11px; color:var(--text-muted);" onclick="resetLockedVault()">Забыла пароль — очистить сейф</button>
        </div>
      `;
      return;
    }

    setVaultContentVisible(true);
    bar.innerHTML = `
      <div class="sub-card" style="padding:10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
          <div>
            <div style="font-weight:700; font-size:12.5px; color:var(--success);">Сейф защищён (AES-256) · Открыт</div>
            <div style="font-size:11px; color:var(--text-muted);">В память и облако данные сохраняются в зашифрованном виде.</div>
          </div>
          <button class="btn btn-ghost btn-pill" onclick="lockVaultNow()">Закрыть</button>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-ghost btn-sm" style="flex:1; font-size:11px;" onclick="setupVaultMasterPassword()">Сменить пароль</button>
          <button class="btn btn-ghost btn-sm" style="flex:1; font-size:11px;" onclick="disableVaultEncryption()">Снять защиту</button>
        </div>
      </div>
    `;
  };

  window.setupVaultMasterPassword = async function() {
    const p1 = await uiPrompt("Придумай мастер-пароль (или PIN от 4 символов) для шифрования Сейфа. Запомни его — восстановить его невозможно:");
    if (!p1 || p1.trim().length < 4) {
      if (p1 !== null) uiAlert("Пароль должен быть не короче 4 символов.");
      return;
    }
    const p2 = await uiPrompt("Повтори мастер-пароль для проверки:");
    if (p2 !== p1) return uiAlert("Пароли не совпали.");

    try {
      const payload = {
        vaultItems: Array.isArray(state.vaultItems) ? state.vaultItems : [],
        bio: (state.profile && state.profile.bio) ? state.profile.bio : ""
      };
      const res = await encryptVaultPayload(p1, payload);
      state.vaultEncrypted = res.blob;
      _vaultCryptoKey = res.key;
      _vaultPassCache = p1;
      _vaultUnlocked = true;
      saveState();
      renderVaultSecurityUI();
      showToast("Сейф зашифрован (AES-256)");
    } catch (e) {
      uiAlert("Ошибка шифрования: " + (e && e.message ? e.message : String(e)));
    }
  };

  window.unlockVaultWithPassword = async function() {
    const inp = document.getElementById("vault-unlock-input");
    const pass = inp ? inp.value : "";
    if (!pass) return uiAlert("Введи мастер-пароль.");
    try {
      const res = await decryptVaultPayload(pass, state.vaultEncrypted);
      state.vaultItems = Array.isArray(res.data.vaultItems) ? res.data.vaultItems : [];
      if (state.profile) state.profile.bio = res.data.bio || "";
      _vaultCryptoKey = res.key;
      _vaultPassCache = pass;
      _vaultUnlocked = true;
      renderVaultSecurityUI();
      if (typeof renderVaultItems === "function") renderVaultItems();
      const bioEl = document.getElementById("vault-bio-text");
      if (bioEl && state.profile) bioEl.value = state.profile.bio || "";
      if (typeof toggleVaultBioEdit === "function") toggleVaultBioEdit(!(state.profile && state.profile.bio));
      showToast("Сейф разблокирован");
    } catch (e) {
      uiAlert("Неверный мастер-пароль.");
    }
  };

  window.lockVaultNow = function() {
    _vaultCryptoKey = null;
    _vaultPassCache = null;
    _vaultUnlocked = false;
    if (isVaultEncrypted()) {
      state.vaultItems = [];
      if (state.profile) state.profile.bio = "";
    }
    renderVaultSecurityUI();
    showToast("Сейф заблокирован");
  };

  window.disableVaultEncryption = async function() {
    if (!await uiConfirm("Снять шифрование с Сейфа? Записи снова будут храниться в обычном виде.")) return;
    delete state.vaultEncrypted;
    _vaultCryptoKey = null;
    _vaultPassCache = null;
    _vaultUnlocked = false;
    saveState();
    renderVaultSecurityUI();
    showToast("Шифрование сейфа отключено");
  };

  window.resetLockedVault = async function() {
    if (!await uiConfirm("Удалить зашифрованный сейф и все записи в нём без возможности восстановления?")) return;
    delete state.vaultEncrypted;
    state.vaultItems = [];
    if (state.profile) state.profile.bio = "";
    _vaultCryptoKey = null;
    _vaultPassCache = null;
    _vaultUnlocked = false;
    saveState();
    renderVaultSecurityUI();
    if (typeof renderVaultItems === "function") renderVaultItems();
    showToast("Сейф очищен");
  };

  // Hook vault mutators to re-encrypt before saving
  const _origSaveVaultItemV208 = window.saveVaultItem;
  if (typeof _origSaveVaultItemV208 === "function") {
    window.saveVaultItem = async function() {
      _origSaveVaultItemV208();
      if (isVaultEncrypted() && _vaultUnlocked) {
        await reEncryptInMemoryVault();
        saveState();
      }
    };
  }

  const _origDeleteVaultItemV208 = window.deleteVaultItem;
  if (typeof _origDeleteVaultItemV208 === "function") {
    window.deleteVaultItem = async function(id) {
      await _origDeleteVaultItemV208(id);
      if (isVaultEncrypted() && _vaultUnlocked) {
        await reEncryptInMemoryVault();
        saveState();
      }
    };
  }

  const _origSaveVaultBioV208 = window.saveVaultBio;
  if (typeof _origSaveVaultBioV208 === "function") {
    window.saveVaultBio = async function() {
      _origSaveVaultBioV208();
      if (isVaultEncrypted() && _vaultUnlocked) {
        await reEncryptInMemoryVault();
        saveState();
      }
    };
  }

  // Refresh vault security UI when opening Vault tab
  const _origSwitchTabV208 = window.switchSettingsTab;
  if (typeof _origSwitchTabV208 === "function") {
    window.switchSettingsTab = function(tab) {
      _origSwitchTabV208(tab);
      if (tab === "vault") renderVaultSecurityUI();
    };
  }
})();

/**
 * Разбор книги в главы: FB2 (включая windows-1251 и zip), EPUB, DOCX, RTF, PDF, DOC, TXT, MD, HTML.
 */
// ==================== V2.0.8: UNIVERSAL BOOK PARSER (FB2+CP1251, FB2.ZIP, EPUB, DOCX, RTF, PDF, DOC, TXT, MD, HTML) ====================
(function() {
  // ---------- 1. SMART ENCODING DETECTION (UTF-8 / WINDOWS-1251 / UTF-16 / KOI8-R) ----------
  function decodeBytesSmart(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (!bytes.length) return "";

    // Check BOM
    if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      return new TextDecoder("utf-8").decode(bytes.subarray(3));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return new TextDecoder("utf-16le").decode(bytes.subarray(2));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return new TextDecoder("utf-16be").decode(bytes.subarray(2));
    }

    // Peek ASCII head for XML encoding="..."
    const headLen = Math.min(bytes.length, 512);
    let headAscii = "";
    for (let i = 0; i < headLen; i++) headAscii += String.fromCharCode(bytes[i]);
    const encMatch = headAscii.match(/encoding\s*=\s*["']([^"']+)["']/i);
    if (encMatch) {
      const rawEnc = encMatch[1].trim().toLowerCase();
      let normEnc = rawEnc;
      if (rawEnc === "cp1251" || rawEnc === "win-1251" || rawEnc === "windows-1251") normEnc = "windows-1251";
      else if (rawEnc === "koi8-r" || rawEnc === "koi8r") normEnc = "koi8-r";
      try {
        return new TextDecoder(normEnc).decode(bytes);
      } catch (e) {}
    }

    // Try strict UTF-8 first; if invalid bytes exist, fallback to windows-1251
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (e) {
      try {
        return new TextDecoder("windows-1251").decode(bytes);
      } catch (e2) {
        return new TextDecoder("utf-8").decode(bytes);
      }
    }
  }

  function decodeHtmlEntities(str) {
    return str
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }

  function splitLongTextToChapters(text, defaultTitle) {
    const clean = (text || "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!clean) return [];
    const CHUNK = 18000;
    if (clean.length <= CHUNK) {
      return [{ title: defaultTitle || "Текст", text: clean, charOffset: 0 }];
    }
    const chapters = [];
    let pos = 0, idx = 1;
    while (pos < clean.length) {
      let end = Math.min(clean.length, pos + CHUNK);
      if (end < clean.length) {
        const nl = clean.lastIndexOf("\n\n", end);
        if (nl > pos + 4000) end = nl;
      }
      chapters.push({ title: `Часть ${idx++}`, text: clean.slice(pos, end).trim(), charOffset: pos });
      pos = end;
    }
    return chapters;
  }

  // ---------- 2. RESILIENT FB2 PARSER (DOM + REGEX FALLBACK FOR BROKEN XML) ----------
  function parseFb2Smart(xmlStr, fallbackTitle) {
    let bookTitle = fallbackTitle;
    let chapters = [];

    // Strip invalid XML control chars
    const safeXml = (xmlStr || "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");

    try {
      const doc = new DOMParser().parseFromString(safeXml, "text/xml");
      const parseErr = doc.querySelector("parsererror");
      if (!parseErr) {
        const tEl = doc.querySelector("book-title");
        if (tEl && tEl.textContent.trim()) bookTitle = tEl.textContent.trim();
        const bodies = [...doc.querySelectorAll("body")];
        const mainBody = bodies.find(b => !b.getAttribute("name")) || bodies[0];
        if (mainBody) {
          const sections = [...mainBody.querySelectorAll(":scope > section")];
          if (sections.length) {
            let offset = 0;
            sections.forEach((sec, idx) => {
              const stEl = sec.querySelector(":scope > title");
              const chTitle = stEl ? stEl.textContent.replace(/\s+/g, " ").trim() : `Глава ${idx + 1}`;
              const paras = [...sec.querySelectorAll("p, v, subtitle, text-author")]
                .map(p => p.textContent.replace(/\s+/g, " ").trim())
                .filter(Boolean);
              if (paras.length) {
                const txt = paras.join("\n\n");
                chapters.push({ title: chTitle, text: txt, charOffset: offset });
                offset += txt.length;
              }
            });
          } else {
            const paras = [...mainBody.querySelectorAll("p, v, subtitle")]
              .map(p => p.textContent.replace(/\s+/g, " ").trim())
              .filter(Boolean);
            if (paras.length) chapters = splitLongTextToChapters(paras.join("\n\n"), bookTitle);
          }
        }
      }
    } catch (e) {}

    // Regex fallback if XML had broken tags (very common in Russian FB2 libraries)
    if (!chapters.length) {
      const btM = safeXml.match(/<book-title[^>]*>([\s\S]*?)<\/book-title>/i);
      if (btM && btM[1]) bookTitle = decodeHtmlEntities(btM[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) || fallbackTitle;
      const bodyM = safeXml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const bodyChunk = bodyM ? bodyM[1] : safeXml;
      const pMatches = bodyChunk.match(/<(?:p|v|subtitle)[^>]*>([\s\S]*?)<\/(?:p|v|subtitle)>/gi) || [];
      const paras = pMatches
        .map(m => decodeHtmlEntities(m.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()))
        .filter(Boolean);
      if (paras.length) {
        chapters = splitLongTextToChapters(paras.join("\n\n"), bookTitle);
      }
    }

    return { title: bookTitle, chapters };
  }

  // ---------- 3. RTF PARSER WITH CP1251 HEX ESCAPES ----------
  const cp1251Decoder = (() => {
    try { return new TextDecoder("windows-1251"); } catch (e) { return null; }
  })();

  function parseRtfSmart(rtfStr, fallbackTitle) {
    let s = rtfStr || "";
    // Remove header groups like fonttbl, colortbl, stylesheet
    s = s.replace(/\{\\\*(?:[^{}]|\{[^{}]*\})*\}/g, "");
    s = s.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict)(?:[^{}]|\{[^{}]*\})*\}/g, "");
    // Decode \'xx hex bytes as windows-1251
    s = s.replace(/(?:\\'[0-9a-f]{2})+/gi, (seq) => {
      const hexes = seq.match(/[0-9a-f]{2}/gi) || [];
      const arr = new Uint8Array(hexes.map(h => parseInt(h, 16)));
      return cp1251Decoder ? cp1251Decoder.decode(arr) : String.fromCharCode(...arr);
    });
    // Decode \uNNNN?
    s = s.replace(/\\u(-?\d+)\??/g, (_, n) => {
      let code = parseInt(n, 10);
      if (code < 0) code += 65536;
      return String.fromCharCode(code);
    });
    s = s.replace(/\\par\b|\\line\b/g, "\n");
    s = s.replace(/\\tab\b/g, "  ");
    s = s.replace(/\\[a-z]+-?\d* ?/gi, "");
    s = s.replace(/[{}]/g, "");
    return { title: fallbackTitle, chapters: splitLongTextToChapters(s, fallbackTitle) };
  }

  // ---------- 4. PDF PARSER (LAZY PDF.JS WHEN ONLINE + OFFLINE FALLBACK) ----------
  let pdfJsPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;
    pdfJsPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";
      sc.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
          resolve(window.pdfjsLib);
        } else reject(new Error("pdfjsLib not loaded"));
      };
      sc.onerror = () => reject(new Error("offline"));
      document.head.appendChild(sc);
    });
    return pdfJsPromise;
  }

  async function parsePdfSmart(arrayBuffer, fallbackTitle) {
    try {
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      const pages = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const txt = content.items.map(it => it.str).join(" ").replace(/\s+/g, " ").trim();
        if (txt) pages.push(txt);
      }
      if (pages.length) {
        return { title: fallbackTitle, chapters: splitLongTextToChapters(pages.join("\n\n"), fallbackTitle) };
      }
    } catch (e) {}

    // Offline fallback: extract readable text strings from uncompressed streams
    const raw = decodeBytesSmart(arrayBuffer);
    const parts = [];
    const re = /\(([^()]{3,300})\)\s*Tj/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const cleaned = m[1].replace(/\\([()\\])/g, "$1").trim();
      if (cleaned) parts.push(cleaned);
    }
    return {
      title: fallbackTitle,
      chapters: parts.length
        ? splitLongTextToChapters(parts.join(" "), fallbackTitle)
        : [{ title: fallbackTitle, text: "Не удалось извлечь текст из PDF (возможно, это скан или нет интернета для загрузки PDF-модуля).", charOffset: 0 }]
    };
  }

  // ---------- 5. LEGACY BINARY .DOC BEST-EFFORT TEXT EXTRACTOR ----------
  function parseLegacyDocSmart(arrayBuffer, fallbackTitle) {
    const bytes = new Uint8Array(arrayBuffer);
    // Try scanning UTF-16LE runs (Word 97-2003 stores Cyrillic in UTF-16LE)
    let runs = [];
    let cur = "";
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = bytes[i] | (bytes[i + 1] << 8);
      const isOk = (code >= 0x0410 && code <= 0x044F) || code === 0x0401 || code === 0x0451 ||
                   (code >= 0x0020 && code <= 0x007E) || code === 0x000D || code === 0x000A ||
                   code === 0x00AB || code === 0x00BB || code === 0x2014;
      if (isOk) {
        cur += code === 0x000D ? "\n" : String.fromCharCode(code);
      } else {
        if (cur.trim().length >= 25) runs.push(cur.trim());
        cur = "";
      }
    }
    if (cur.trim().length >= 25) runs.push(cur.trim());
    const text = runs.join("\n\n");
    return {
      title: fallbackTitle,
      chapters: text.length > 40
        ? splitLongTextToChapters(text, fallbackTitle)
        : [{ title: fallbackTitle, text: "Старый бинарный .doc содержит мало читаемого текста. Лучше пересохранить файл в .docx или .fb2.", charOffset: 0 }]
    };
  }

  // ---------- 6. UNIFIED FILE PARSER ----------
  window.parseAnyBookFileV208 = async function(file) {
    const fname = file.name || "Книга";
    const low = fname.toLowerCase();
    const baseTitle = fname.replace(/\.(fb2\.zip|fb2|zip|epub|docx|doc|rtf|txt|pdf|md|html|htm)$/i, "");
    const buf = await file.arrayBuffer();

    if (low.endsWith(".fb2")) {
      return parseFb2Smart(decodeBytesSmart(buf), baseTitle);
    }

    if (low.endsWith(".fb2.zip") || low.endsWith(".zip") || low.endsWith(".epub") || low.endsWith(".docx")) {
      const entries = await extractZipEntries(buf);
      if (low.endsWith(".docx")) {
        const docEnt = entries.find(e => e.name.toLowerCase() === "word/document.xml");
        if (docEnt) {
          const xml = decodeBytesSmart(docEnt.buffer);
          const paras = xml.split(/<\/w:p>/i)
            .map(p => decodeHtmlEntities(p.replace(/<[^>]+>/g, "").trim()))
            .filter(Boolean);
          return { title: baseTitle, chapters: splitLongTextToChapters(paras.join("\n\n"), baseTitle) };
        }
      }
      if (low.endsWith(".epub")) {
        const htmlEntries = entries
          .filter(e => /\.(xhtml|html|htm)$/i.test(e.name) && !e.name.toLowerCase().includes("toc") && !e.name.toLowerCase().includes("nav"))
          .sort((a, b) => a.name.localeCompare(b.name));
        let chapters = [];
        let offset = 0;
        htmlEntries.forEach((ent, idx) => {
          const raw = decodeBytesSmart(ent.buffer);
          const bodyM = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
          const chunk = bodyM ? bodyM[1] : raw;
          const txt = decodeHtmlEntities(
            chunk
              .replace(/<script[\s\S]*?<\/script>/gi, "")
              .replace(/<style[\s\S]*?<\/style>/gi, "")
              .replace(/<\/(?:p|div|h[1-6]|li|br)>/gi, "\n\n")
              .replace(/<[^>]+>/g, " ")
              .replace(/[ \t]+/g, " ")
              .replace(/\n{3,}/g, "\n\n")
              .trim()
          );
          if (txt.length > 30) {
            chapters.push({ title: `Глава ${idx + 1}`, text: txt, charOffset: offset });
            offset += txt.length;
          }
        });
        return { title: baseTitle, chapters };
      }
      // Generic .zip / .fb2.zip
      const fb2Ent = entries.find(e => e.name.toLowerCase().endsWith(".fb2"));
      if (fb2Ent) return parseFb2Smart(decodeBytesSmart(fb2Ent.buffer), baseTitle);
      const txtEnt = entries.find(e => /\.(txt|md|html|htm)$/i.test(e.name));
      if (txtEnt) return { title: baseTitle, chapters: splitLongTextToChapters(decodeBytesSmart(txtEnt.buffer), baseTitle) };
    }

    if (low.endsWith(".rtf")) {
      return parseRtfSmart(decodeBytesSmart(buf), baseTitle);
    }
    if (low.endsWith(".pdf")) {
      return await parsePdfSmart(buf, baseTitle);
    }
    if (low.endsWith(".doc")) {
      return parseLegacyDocSmart(buf, baseTitle);
    }
    if (low.endsWith(".html") || low.endsWith(".htm")) {
      const raw = decodeBytesSmart(buf);
      const txt = decodeHtmlEntities(
        raw.replace(/<script[\s\S]*?<\/script>/gi, "")
           .replace(/<style[\s\S]*?<\/style>/gi, "")
           .replace(/<\/(?:p|div|h[1-6]|li|br)>/gi, "\n\n")
           .replace(/<[^>]+>/g, " ")
           .replace(/[ \t]+/g, " ")
           .trim()
      );
      return { title: baseTitle, chapters: splitLongTextToChapters(txt, baseTitle) };
    }

    // Default: TXT / MD / unknown text (also check if it's actually an FB2 without extension)
    const text = decodeBytesSmart(buf);
    if (text.includes("<FictionBook") || text.includes("<fictionbook")) {
      return parseFb2Smart(text, baseTitle);
    }
    return { title: baseTitle, chapters: splitLongTextToChapters(text, baseTitle) };
  };

  // Override loadBookFile to use the new universal parser
  window.loadBookFile = async function(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    try {
      showToast("Читаю файл...");
      const parsed = await window.parseAnyBookFileV208(file);
      const chapters = (parsed && parsed.chapters && parsed.chapters.length)
        ? parsed.chapters
        : [{ title: "Текст", text: "Не удалось извлечь текст из файла.", charOffset: 0 }];
      const targetFolder = (typeof activeReaderFolder !== "undefined" && activeReaderFolder && activeReaderFolder !== "read")
        ? activeReaderFolder
        : "unread";
      const newBook = {
        id: Date.now(),
        title: (parsed && parsed.title) || file.name,
        folderId: targetFolder,
        isRead: false,
        lastChapterIdx: 0,
        chapters,
        quotes: [],
        addedAt: todayStr()
      };
      if (!Array.isArray(state.readerBooks)) state.readerBooks = [];
      state.readerBooks.unshift(newBook);
      saveState();
      if (typeof renderReaderLibrary === "function") renderReaderLibrary();
      showToast(`Книга «${newBook.title}» загружена (${chapters.length} гл.)`);
    } catch (e) {
      uiAlert("Не удалось разобрать файл: " + (e && e.message ? e.message : String(e)));
    } finally {
      if (input) input.value = "";
    }
  };
})();

/**
 * Полка книг на иностранном, постраничный режим и перевод с озвучкой по нажатию на слово.
 */
// ==================== V2.0.9: FULL-HEIGHT READER PAGINATION, CATEGORY FOLDERS, FOREIGN SHELF, WORD TAP TRANSLATE & TTS ====================
(function() {
  // ---------- 1. BUILT-IN CATEGORY FOLDERS (FICTION, SCIENCE, FOREIGN) ----------
  const BUILTIN_CAT_FOLDERS = [
    { id: "fiction", name: "Художественная", system: false, preset: true },
    { id: "science", name: "Научная / Нон-фикшн", system: false, preset: true },
    { id: "foreign", name: "На иностранном", system: false, preset: true }
  ];

  function ensureReaderCategoryFolders() {
    if (!state) return;
    if (!Array.isArray(state.readerFolders)) {
      state.readerFolders = [
        { id: "unread", name: "Непрочитанное", system: true },
        { id: "read", name: "Прочитано", system: true }
      ];
    }
    BUILTIN_CAT_FOLDERS.forEach(cf => {
      if (!state.readerFolders.find(f => f.id === cf.id)) {
        state.readerFolders.push({ ...cf });
      }
    });
  }

  // ---------- 2. CURATED FOREIGN BOOK RECOMMENDATIONS BY LEVEL ----------
  const FOREIGN_BOOK_RECS = [
    { title: "The Big Picture", author: "Sue Leather", lang: "en", level: "A1", desc: "Адаптированный детектив в Токио (Cambridge Readers, A1–A2). Короткие главы и базовая лексика." },
    { title: "The Little Prince", author: "Antoine de Saint-Exupéry", lang: "en", level: "A2", desc: "Простой, образный язык и короткие диалоги. Отличный мост от A2 к B1." },
    { title: "Harry Potter and the Philosopher's Stone", author: "J. K. Rowling", lang: "en", level: "B1", desc: "Знакомый сюжет помогает угадывать слова из контекста. Уровень растёт от B1 к B2 по ходу серии." },
    { title: "The Curious Incident of the Dog in the Night-Time", author: "Mark Haddon / Simon Stephens", lang: "en", level: "B1", desc: "Живой современный британский разговорный английский, прямая речь и детективы (B1–B2)." },
    { title: "Around the World in Eighty Days", author: "Jules Verne", lang: "en", level: "B2", desc: "Приключенческая классика XIX века, богатая описательная лексика (B2–C1)." },
    { title: "The Complete Sherlock Holmes", author: "Arthur Conan Doyle", lang: "en", level: "C1", desc: "Классический британский детектив, сложные конструкции и викторианская лексика (B2–C1)." },
    { title: "Café in Berlin", author: "André Klein", lang: "de", level: "A1", desc: "Короткие истории про жизнь в Берлине с живыми диалогами для начинающих (A1–A2)." },
    { title: "Momo", author: "Michael Ende", lang: "de", level: "B1", desc: "Философская сказка с ясным, красивым немецким языком (B1–B2)." },
    { title: "Le Petit Prince", author: "Antoine de Saint-Exupéry", lang: "fr", level: "A2", desc: "Оригинал на французском: короткие главы, базовая грамматика и понятные диалоги (A2–B1)." },
    { title: "L'Étranger", author: "Albert Camus", lang: "fr", level: "B2", desc: "Лаконичные короткие фразы, отличный вход в оригинальную французскую прозу (B1–B2)." },
    { title: "Short Stories in Spanish", author: "Olly Richards", lang: "es", level: "A2", desc: "Сборник коротких рассказов с повторяющейся повседневной лексикой (A2–B1)." },
    { title: "Il bar sotto il mare", author: "Stefano Benni", lang: "it", level: "B2", desc: "Ироничные итальянские рассказы с живой разговорной речью (B1–B2)." }
  ];

  let foreignFilterLang = "all";
  let foreignFilterLevel = "all";
  let showForeignRecs = false;

  window.setForeignFilter = function(kind, val) {
    if (kind === "lang") foreignFilterLang = val;
    if (kind === "level") foreignFilterLevel = val;
    renderReaderLibrary();
  };


  window.hideForeignRecItem = function(title) {
    if (!Array.isArray(state.hiddenForeignRecs)) state.hiddenForeignRecs = [];
    if (!state.hiddenForeignRecs.includes(title)) state.hiddenForeignRecs.push(title);
    saveState();
    renderReaderLibrary();
  };

  window.toggleHideForeignRecsBlock = function(hide) {
    state.hideForeignRecsBlock = !!hide;
    saveState();
    renderReaderLibrary();
  };

  window.toggleForeignRecsPanel = function() {
    showForeignRecs = !showForeignRecs;
    renderReaderLibrary();
  };

  // ---------- 3. ENHANCED RENDER READER LIBRARY (FOLDERS + FOREIGN FILTERS + RECS + BADGES) ----------
  const _origRenderRdrLibV209 = window.renderReaderLibrary;
  window.renderReaderLibrary = function() {
    ensureReaderCategoryFolders();
    if (typeof _origRenderRdrLibV209 === "function") _origRenderRdrLibV209();

    const grid = document.getElementById("rdr-books-grid");
    if (!grid) return;

    const isForeignShelf = (typeof activeReaderFolder !== "undefined" && activeReaderFolder === "foreign");

    // Re-render book cards on foreign shelf with filters, or enhance badges on all shelves
    if (isForeignShelf) {
      let books = (state.readerBooks || []).filter(b => b.folderId === "foreign" || b.lang);
      if (foreignFilterLang !== "all") books = books.filter(b => (b.lang || "en") === foreignFilterLang);
      if (foreignFilterLevel !== "all") books = books.filter(b => (b.level || "B1") === foreignFilterLevel);

      const langs = [["all", "Все языки"], ["en", "EN"], ["de", "DE"], ["fr", "FR"], ["es", "ES"], ["it", "IT"]];
      const lvls = ["all", "A1", "A2", "B1", "B2", "C1"];

      const hiddenRecsSet = new Set(Array.isArray(state.hiddenForeignRecs) ? state.hiddenForeignRecs : []);
      const filteredRecs = FOREIGN_BOOK_RECS.filter(r =>
        !hiddenRecsSet.has(r.title) &&
        (foreignFilterLang === "all" || r.lang === foreignFilterLang) &&
        (foreignFilterLevel === "all" || r.level === foreignFilterLevel)
      );

      let htmlOut = `
        <div class="foreign-filter-bar">
          <div class="pill-row" style="margin-bottom:0;">
            ${langs.map(([code, lbl]) => `<button class="seg-pill ${foreignFilterLang === code ? 'active' : ''}" onclick="setForeignFilter('lang','${code}')">${lbl}</button>`).join("")}
          </div>
          <div class="pill-row" style="margin-bottom:0;">
            ${lvls.map(lv => `<button class="seg-pill ${foreignFilterLevel === lv ? 'active' : ''}" onclick="setForeignFilter('level','${lv}')">${lv === 'all' ? 'Все уровни' : lv}</button>`).join("")}
          </div>
        </div>
      `;

      if (!books.length) {
        htmlOut += `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px; margin-bottom:10px;">Пока нет книг под выбранный фильтр. Нажми «+ Загрузить файл» выше — в книгах с этой полки работает перевод по нажатию на слово и озвучка.</div>`;
      } else {
        htmlOut += books.map(b => {
          const pct = typeof calcBookOverallPct === "function" ? calcBookOverallPct(b) : 0;
          const langTag = (b.lang || "en").toUpperCase();
          const lvlTag = b.level || "B1";
          return `
            <div class="sub-card" style="cursor:pointer; margin-bottom:8px;" onclick="openReaderBookDetail(${b.id})">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
                <strong style="font-size:13.5px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(b.title)}</strong>
                <div style="display:flex; gap:4px; flex-shrink:0;">
                  <span class="tag-pill" style="background:var(--accent-btn); color:#fff;">${langTag} · ${lvlTag}</span>
                  <span class="tag-pill">${pct}%</span>
                </div>
              </div>
              <div style="font-size:11px; color:var(--text-muted); margin-bottom:5px;">Глав: ${(b.chapters || []).length} · Тап по слову: перевод и озвучка</div>
              <div class="bar-track" style="height:5px;"><div class="bar-fill" style="width:${pct}%;"></div></div>
            </div>
          `;
        }).join("");
      }

      if (!state.hideForeignRecsBlock) {
        htmlOut += `
          <div class="sub-card" style="margin-top:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; cursor:pointer;" onclick="toggleForeignRecsPanel()">
              <strong style="font-size:12.5px;">Подборка книг по уровням (${filteredRecs.length})</strong>
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-size:11px; color:var(--text-muted);">${showForeignRecs ? 'Свернуть ▲' : 'Показать ▼'}</span>
                <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" title="Скрыть блок рекомендаций" onclick="event.stopPropagation(); toggleHideForeignRecsBlock(true)">✕</button>
              </div>
            </div>
            ${showForeignRecs ? `
              <div style="margin-top:8px;">
                ${filteredRecs.length ? filteredRecs.map(r => `
                  <div class="foreign-rec-card">
                    <div style="min-width:0; flex:1;">
                      <div style="font-weight:700; font-size:12.5px;">${escapeHtml(r.title)}</div>
                      <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(r.author)}</div>
                      <div style="font-size:11px; color:var(--text-muted); margin-top:3px; line-height:1.35;">${escapeHtml(r.desc)}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:5px; flex-shrink:0;">
                      <span class="tag-pill">${r.lang.toUpperCase()} · ${r.level}</span>
                      <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" title="Убрать из списка" onclick="hideForeignRecItem('${escapeHtml(r.title).replace(/'/g, "\\'")}')">✕</button>
                    </div>
                  </div>
                `).join("") : `<div style="font-size:11.5px; color:var(--text-muted);">Нет рекомендаций для этого фильтра.</div>`}
              </div>
            ` : ''}
          </div>
        `;
      } else {
        htmlOut += `
          <div style="text-align:center; margin-top:8px;">
            <button type="button" class="btn btn-ghost btn-pill" style="font-size:11px; color:var(--text-muted);" onclick="toggleHideForeignRecsBlock(false)">Показать подборку книг</button>
          </div>
        `;
      }

      grid.innerHTML = htmlOut;
    }
  };

  // ---------- 4. BOOK LANGUAGE & LEVEL METADATA MODAL ----------
  window.onBlmFolderChange = function() {
    const fSel = document.getElementById("blm-folder");
    const box = document.getElementById("blm-foreign-fields");
    if (fSel && box) {
      box.style.display = fSel.value === "foreign" ? "grid" : "none";
    }
  };

  window.openBookLangMetaModal = function(bookId) {
    ensureReaderCategoryFolders();
    const b = (state.readerBooks || []).find(x => x.id === bookId);
    if (!b) return;
    document.getElementById("blm-book-id").value = b.id;
    document.getElementById("blm-title").value = b.title || "";
    const fSel = document.getElementById("blm-folder");
    fSel.innerHTML = `<option value="unread">Общая полка</option>` +
      state.readerFolders.filter(f => !f.system).map(f => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join("");
    fSel.value = b.folderId || "unread";
    document.getElementById("blm-lang").value = b.lang || "en";
    document.getElementById("blm-level").value = b.level || "B1";
    onBlmFolderChange();
    openModal("modal-book-lang-meta");
  };

  window.saveBookLangMeta = function() {
    const id = parseInt(document.getElementById("blm-book-id").value, 10);
    const b = (state.readerBooks || []).find(x => x.id === id);
    if (!b) return closeModal("modal-book-lang-meta");
    const t = document.getElementById("blm-title").value.trim();
    if (t) b.title = t;
    b.folderId = document.getElementById("blm-folder").value || "unread";
    if (b.folderId === "foreign") {
      b.lang = document.getElementById("blm-lang").value || "en";
      b.level = document.getElementById("blm-level").value || "B1";
    } else {
      delete b.lang;
      delete b.level;
    }
    saveState();
    closeModal("modal-book-lang-meta");
    renderReaderLibrary();
    if (typeof renderReaderBookDetail === "function" && document.getElementById("rdr-screen-book")?.style.display !== "none") {
      renderReaderBookDetail();
    }
    showToast("Параметры книги сохранены");
  };

  // Add "Язык / полка" button on Book Detail screen
  const _origRenderBookDetailV209 = window.renderReaderBookDetail;
  window.renderReaderBookDetail = function() {
    ensureReaderCategoryFolders();
    if (typeof _origRenderBookDetailV209 === "function") _origRenderBookDetailV209();
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (!b) return;
    const metaEl = document.getElementById("rdr-bk-detail-meta");
    if (metaEl && b.folderId === "foreign") {
      const tag = `${(b.lang || "en").toUpperCase()} · ${b.level || "B1"}`;
      if (!metaEl.textContent.includes(tag)) {
        metaEl.textContent += ` · ${tag}`;
      }
    }
    const fSel = document.getElementById("rdr-bk-folder-select");
    if (fSel && !document.getElementById("btn-bk-lang-meta")) {
      const btn = document.createElement("button");
      btn.id = "btn-bk-lang-meta";
      btn.className = "btn btn-ghost btn-pill";
      btn.style.cssText = "font-size:10.5px; padding:3px 8px; margin-left:4px;";
      btn.textContent = "Язык / уровень";
      btn.onclick = () => window.openBookLangMetaModal(activeReaderBookId);
      fSel.parentNode.appendChild(btn);
    }
  };

  // Hook loadBookFile so uploaded books respect current folder & open language/level modal if on foreign shelf
  const _origLoadBookV209 = window.loadBookFile;
  window.loadBookFile = async function(input) {
    ensureReaderCategoryFolders();
    const beforeIds = new Set((state.readerBooks || []).map(b => b.id));
    await _origLoadBookV209(input);
    const added = (state.readerBooks || []).find(b => !beforeIds.has(b.id));
    if (added) {
      const curF = typeof activeReaderFolder !== "undefined" ? activeReaderFolder : "unread";
      if (curF !== "read" && curF !== "unread") {
        added.folderId = curF;
      }
      if (curF === "foreign") {
        added.lang = foreignFilterLang !== "all" ? foreignFilterLang : "en";
        added.level = foreignFilterLevel !== "all" ? foreignFilterLevel : "B1";
        saveState();
        renderReaderLibrary();
        window.openBookLangMetaModal(added.id);
      } else {
        saveState();
        renderReaderLibrary();
      }
    }
  };

  // ---------- 5. BINARY-SEARCH FULL-VIEWPORT PAGINATION + INTERACTIVE FOREIGN WORDS ----------
  function isForeignBook(book) {
    return !!(book && (book.folderId === "foreign" || book.lang));
  }

  function snapToWordBoundary(text, startIdx, idx) {
    if (idx >= text.length) return text.length;
    if (idx <= startIdx + 40) return idx;
    // Step back to nearest whitespace so we never cut a word in half
    let pos = idx;
    while (pos > startIdx + 40 && !/\s/.test(text[pos - 1])) {
      pos--;
    }
    return pos > startIdx + 40 ? pos : idx;
  }

  function renderForeignInteractiveHtml(area, sliceText, fullText, startIdx) {
    // Split into word tokens and non-word delimiters preserving newlines/punctuation
    const parts = sliceText.split(/([A-Za-zÀ-ÖØ-öø-ÿÄÖÜäöüß'-]{2,})/g);
    let offsetInSlice = 0;
    const htmlParts = parts.map(part => {
      const curPos = startIdx + offsetInSlice;
      offsetInSlice += part.length;
      if (/^[A-Za-zÀ-ÖØ-öø-ÿÄÖÜäöüß'-]{2,}$/.test(part)) {
        const cleanW = part.replace(/^['-]+|['-]+$/g, "");
        if (cleanW.length >= 2) {
          return `<span class="rdr-word" data-pos="${curPos}" data-w="${escapeHtml(cleanW)}">${escapeHtml(part)}</span>`;
        }
      }
      return escapeHtml(part);
    });
    area.innerHTML = htmlParts.join("");
  }

  function extractSentenceAround(fullText, pos) {
    if (!fullText) return "";
    let s = pos;
    while (s > 0 && !/[.!?\n]/.test(fullText[s - 1])) s--;
    let e = pos;
    while (e < fullText.length && !/[.!?\n]/.test(fullText[e])) e++;
    if (e < fullText.length && /[.!?]/.test(fullText[e])) e++;
    return fullText.slice(s, e).replace(/\s+/g, " ").trim().slice(0, 320);
  }

  // Exact binary search to fill 95-99% of area.clientHeight cleanly
  window.fitPageSliceToViewport = function(area, text, startIdx) {
    const rem = text.length - startIdx;
    if (rem <= 0) return text.length;
    const maxAvailH = Math.max(120, area.clientHeight);

    // Quick check: does the rest of the chapter fit entirely?
    area.textContent = text.slice(startIdx);
    if (area.scrollHeight <= maxAvailH + 1) {
      return text.length;
    }

    // Binary search for max character count that fits inside maxAvailH
    let lo = 40;
    let hi = Math.min(rem, 4800);
    // Ensure hi actually overflows; if not, expand hi
    area.textContent = text.slice(startIdx, startIdx + hi);
    while (area.scrollHeight <= maxAvailH + 1 && hi < rem) {
      lo = hi;
      hi = Math.min(rem, hi + 2000);
      area.textContent = text.slice(startIdx, startIdx + hi);
    }

    let best = lo;
    for (let iter = 0; iter < 14 && lo <= hi; iter++) {
      const mid = (lo + hi) >> 1;
      area.textContent = text.slice(startIdx, startIdx + mid);
      if (area.scrollHeight <= maxAvailH + 1) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    let endIdx = snapToWordBoundary(text, startIdx, startIdx + best);
    area.textContent = text.slice(startIdx, endIdx);
    // Safety guard if snapping slightly overflowed
    while (area.scrollHeight > maxAvailH + 1 && endIdx > startIdx + 40) {
      endIdx = snapToWordBoundary(text, startIdx, endIdx - 12);
      area.textContent = text.slice(startIdx, endIdx);
    }
    return endIdx;
  };

  // Page history stack so "Назад" returns to exact previous viewport offset
  const _readerPageStack = {};
  function getPageStackKey() {
    return `${activeReaderBookId}_${activeReaderChapterIdx}`;
  }

  const _origNextPageV209 = window.nextReaderPage;
  window.nextReaderPage = function() {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    const ch = b && b.chapters ? b.chapters[activeReaderChapterIdx] : null;
    if (ch && readerFlowMode === "pages") {
      const k = getPageStackKey();
      if (!_readerPageStack[k]) _readerPageStack[k] = [];
      const cur = ch.charOffset || 0;
      if (_readerPageStack[k][_readerPageStack[k].length - 1] !== cur) {
        _readerPageStack[k].push(cur);
      }
    }
    if (typeof _origNextPageV209 === "function") _origNextPageV209();
  };

  window.prevReaderPage = function() {
    if (typeof hideReaderSelectionBar === "function") hideReaderSelectionBar();
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (!b) return;
    const ch = b.chapters[activeReaderChapterIdx];
    if (!ch) return;
    const curOff = ch.charOffset || 0;
    const k = getPageStackKey();
    const stack = _readerPageStack[k];

    if (curOff > 0) {
      if (stack && stack.length) {
        let prev = stack.pop();
        while (prev >= curOff && stack.length) prev = stack.pop();
        ch.charOffset = Math.max(0, prev < curOff ? prev : 0);
      } else {
        // Fallback when stack is empty (e.g. reopened app mid-chapter): step back using last page length
        const step = Math.max(180, window._lastReaderPageSpan || 850);
        const text = ch.text || "";
        ch.charOffset = curOff <= step ? 0 : snapToWordBoundary(text, 0, curOff - step);
      }
      saveState();
      window.renderReaderActiveChapter();
    } else if (activeReaderChapterIdx > 0) {
      activeReaderChapterIdx--;
      b.lastChapterIdx = activeReaderChapterIdx;
      b.chapters[activeReaderChapterIdx].charOffset = 0;
      saveState();
      window.renderReaderActiveChapter();
      showToast(`Глава: ${b.chapters[activeReaderChapterIdx].title}`);
    }
  };

  // Single-pass renderReaderActiveChapter: exact full-height fit + interactive foreign words
  const _origRenderActiveChV209 = window.renderReaderActiveChapter;
  window.renderReaderActiveChapter = function() {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (!b) return;
    const ch = b.chapters[activeReaderChapterIdx];
    if (!ch) return;

    const titleEl = document.getElementById("rdr-active-ch-title");
    if (titleEl) titleEl.textContent = ch.title;
    const area = document.getElementById("reader-text-area");
    if (!area) return;
    const wsBox = document.getElementById("reader-workspace-box");
    if (wsBox) wsBox.classList.toggle("scroll-mode", wsBox.classList.contains("is-fullscreen") && readerFlowMode === "scroll");
    area.style.fontSize = readerFontSize + "px";

    const text = ch.text || "";
    const totalLen = Math.max(1, text.length);
    const offset = Math.max(0, Math.min(totalLen, ch.charOffset || 0));

    const flowBtn = document.getElementById("btn-reader-flow");
    if (flowBtn) flowBtn.textContent = readerFlowMode === "pages" ? "Страницы" : "Лента";
    const prevBtn = document.getElementById("btn-rdr-prev");
    const nextBtn = document.getElementById("btn-rdr-next");

    let pageEnd = totalLen;
    if (readerFlowMode === "scroll") {
      if (isForeignBook(b) && text.length <= 45000) {
        renderForeignInteractiveHtml(area, text, text, 0);
      } else {
        area.textContent = text;
      }
      if (prevBtn) prevBtn.style.display = "none";
      if (nextBtn) {
        nextBtn.style.display = "inline-flex";
        nextBtn.textContent = activeReaderChapterIdx + 1 < b.chapters.length ? "Следующая глава →" : "Завершить книгу ✓";
      }
      const ratio = offset / totalLen;
      requestAnimationFrame(() => {
        area.scrollTop = Math.max(0, (area.scrollHeight - area.clientHeight) * ratio);
      });
    } else {
      if (prevBtn) prevBtn.style.display = "inline-flex";
      if (nextBtn) {
        nextBtn.style.display = "inline-flex";
        nextBtn.textContent = "Далее →";
      }
      pageEnd = window.fitPageSliceToViewport(area, text, offset);
      window._lastReaderRenderedEnd = pageEnd;
      window._lastReaderPageSpan = Math.max(180, pageEnd - offset);
      const slice = text.slice(offset, pageEnd);
      if (isForeignBook(b)) {
        renderForeignInteractiveHtml(area, slice, text, offset);
      } else {
        area.textContent = slice;
      }
      area.scrollTop = 0;
    }

    const pct = Math.min(100, Math.round(((readerFlowMode === "pages" ? pageEnd : offset) / totalLen) * 100));
    const badge = document.getElementById("reader-pct-badge");
    if (badge) badge.textContent = pct + "%";
    if (typeof updateTimeTimerUI === "function") updateTimeTimerUI();
  };

  // Re-fit on window resize / orientation change
  window.addEventListener("resize", () => {
    if (document.getElementById("rdr-screen-read")?.style.display !== "none" && readerFlowMode === "pages") {
      clearTimeout(window._rdrResizeTimer);
      window._rdrResizeTimer = setTimeout(() => window.renderReaderActiveChapter(), 150);
    }
  });

  // ---------- 6. INTERACTIVE WORD TAP HANDLER, TRANSLATION, PHONETICS, TTS & ADD TO VOCAB ----------
  let currentLookup = { word: "", translation: "", phonetic: "", lang: "en", level: "B1", sentence: "", bookTitle: "" };

  function lookupLocalVocab(word, langId) {
    if (!state || !state.languages) return null;
    const lang = state.languages[langId] || state.languages.en;
    if (!lang || !Array.isArray(lang.words)) return null;
    const low = word.toLowerCase();
    // Exact match or stripped plural/past ending match
    const candidates = [low, low.replace(/s$/, ""), low.replace(/es$/, ""), low.replace(/ed$/, ""), low.replace(/ing$/, "")];
    for (const cand of candidates) {
      const hit = lang.words.find(w => (w.f || "").toLowerCase().trim() === cand);
      if (hit) return hit;
    }
    return null;
  }

  const TR_CACHE_KEY = "t2000_tr_cache_v1";
  let _trCache = null;
  function getTrCache() {
    if (_trCache) return _trCache;
    try { _trCache = JSON.parse(localStorage.getItem(TR_CACHE_KEY) || "{}") || {}; } catch (e) { _trCache = {}; }
    return _trCache;
  }
  function saveTrCache(key, val) {
    const c = getTrCache();
    c[key] = val;
    const keys = Object.keys(c);
    if (keys.length > 1500) {
      keys.slice(0, keys.length - 1200).forEach(k => delete c[k]);
    }
    try { localStorage.setItem(TR_CACHE_KEY, JSON.stringify(c)); } catch (e) {}
  }

  async function fetchOnlineTranslation(text, fromLang) {
    const cKey = `tr:${fromLang}:${text.toLowerCase()}`;
    const cached = getTrCache()[cKey];
    if (cached) return cached;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(fromLang)}|ru`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const tr = data && data.responseData && data.responseData.translatedText ? data.responseData.translatedText.trim() : "";
    if (tr) saveTrCache(cKey, tr);
    return tr;
  }

  async function fetchEnglishPhonetic(word) {
    const low = word.toLowerCase();
    const cKey = `ph:en:${low}`;
    const cached = getTrCache()[cKey];
    if (cached) return cached;
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(low)}`);
      if (!res.ok) return "";
      const arr = await res.json();
      if (!Array.isArray(arr) || !arr[0]) return "";
      let ph = arr[0].phonetic || "";
      if (!ph) {
        const pObj = (arr[0].phonetics || []).find(p => p.text);
        ph = pObj ? pObj.text : "";
      }
      if (ph) saveTrCache(cKey, ph);
      return ph;
    } catch (e) {
      return "";
    }
  }

  async function openWordLookup(word, posInChapter) {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    const ch = b && b.chapters ? b.chapters[activeReaderChapterIdx] : null;
    const langId = (b && b.lang) || "en";
    const lvl = (b && b.level) || "B1";
    const sentence = ch ? extractSentenceAround(ch.text || "", posInChapter) : "";

    currentLookup = { word, translation: "", phonetic: "", lang: langId, level: lvl, sentence, bookTitle: b ? b.title : "" };

    document.getElementById("wl-word-title").textContent = word;
    document.getElementById("wl-lang-badge").textContent = langId.toUpperCase();
    document.getElementById("wl-phonetic").textContent = "";
    document.getElementById("wl-translation").textContent = "Ищу перевод...";
    document.getElementById("wl-source-hint").textContent = "";
    const sBox = document.getElementById("wl-sentence-box");
    if (sBox) sBox.style.display = "none";
    const sBtn = document.getElementById("btn-wl-sentence");
    if (sBtn) sBtn.style.display = sentence ? "inline-flex" : "none";

    openModal("modal-word-lookup");

    // 1. Check built-in local dictionary first (instant, works offline)
    const localHit = lookupLocalVocab(word, langId);
    if (localHit) {
      currentLookup.translation = localHit.b;
      document.getElementById("wl-translation").textContent = localHit.b;
      document.getElementById("wl-source-hint").textContent = `Из встроенного словаря (${localHit.cat || "база"} · ${localHit.lvl || ""})`;
    }

    // 2. Fetch phonetics (for EN) & online translation if not found locally
    if (langId === "en") {
      fetchEnglishPhonetic(word).then(ph => {
        if (ph && currentLookup.word === word) {
          currentLookup.phonetic = ph;
          document.getElementById("wl-phonetic").textContent = ph;
        }
      });
    }

    if (!localHit) {
      try {
        const onlineTr = await fetchOnlineTranslation(word, langId);
        if (currentLookup.word === word) {
          if (onlineTr) {
            currentLookup.translation = onlineTr;
            document.getElementById("wl-translation").textContent = onlineTr;
            document.getElementById("wl-source-hint").textContent = "Онлайн-перевод";
          } else {
            document.getElementById("wl-translation").textContent = "Перевод не найден";
          }
        }
      } catch (e) {
        if (currentLookup.word === word) {
          document.getElementById("wl-translation").textContent = "Нет интернета (слова нет в офлайн-словаре)";
        }
      }
    }
  }

  window.speakLookupWord = function() {
    if (!currentLookup.word || !("speechSynthesis" in window)) {
      return showToast("Озвучка недоступна на этом устройстве");
    }
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(currentLookup.word);
      const ttsMap = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT" };
      utt.lang = ttsMap[currentLookup.lang] || "en-US";
      utt.rate = 0.92;
      window.speechSynthesis.speak(utt);
    } catch (e) {
      showToast("Не удалось озвучить слово");
    }
  };

  window.translateLookupSentence = async function() {
    if (!currentLookup.sentence) return;
    const sBox = document.getElementById("wl-sentence-box");
    const sOrig = document.getElementById("wl-sentence-orig");
    const sTr = document.getElementById("wl-sentence-trans");
    sBox.style.display = "block";
    sOrig.textContent = currentLookup.sentence;
    sTr.textContent = "Перевожу предложение...";
    try {
      const tr = await fetchOnlineTranslation(currentLookup.sentence, currentLookup.lang);
      sTr.textContent = tr || "Не удалось перевести предложение";
    } catch (e) {
      sTr.textContent = "Нет связи с интернетом для перевода предложения";
    }
  };

  window.addLookupWordToVocab = function() {
    if (!currentLookup.word) return;
    if (!currentLookup.translation) {
      return uiAlert("Дождись перевода слова, прежде чем добавлять его в словарь.");
    }
    const langObj = (state.languages && state.languages[currentLookup.lang]) || (state.languages && state.languages.en);
    if (!langObj) return uiAlert("Языковой модуль не найден.");
    const exists = (langObj.words || []).some(w => (w.f || "").toLowerCase() === currentLookup.word.toLowerCase());
    if (exists) {
      showToast(`Слово «${currentLookup.word}» уже есть в словаре`);
      return;
    }
    const catName = "Из книг";
    langObj.words.unshift({
      id: Date.now(),
      f: currentLookup.word,
      b: currentLookup.translation,
      cat: catName,
      lvl: currentLookup.level || "B1",
      ex: currentLookup.sentence || "",
      img: "",
      status: "NEW",
      exposuresCount: 0,
      stepIndex: 0,
      nextReviewAt: 0,
      lastReviewedAt: 0,
      mistakesCount: 0
    });
    if (Array.isArray(langObj.activeTopics) && !langObj.activeTopics.includes(catName)) {
      langObj.activeTopics.push(catName);
    }
    saveState();
    if (typeof renderWordsWorkspace === "function") renderWordsWorkspace();
    showToast(`«${currentLookup.word}» добавлено в словарь (${langObj.name})`);
  };

  // Delegate tap events on #reader-text-area for .rdr-word
  const rdrArea = document.getElementById("reader-text-area");
  if (rdrArea) {
    rdrArea.addEventListener("click", (e) => {
      const sp = e.target.closest(".rdr-word");
      if (!sp) return;
      const sel = window.getSelection ? window.getSelection().toString().trim() : "";
      if (sel.length > 0 && sel.includes(" ")) return; // Let multi-word text selection work normally
      const w = sp.getAttribute("data-w");
      const pos = parseInt(sp.getAttribute("data-pos") || "0", 10) || 0;
      if (w) {
        sp.classList.add("active-tap");
        setTimeout(() => sp.classList.remove("active-tap"), 220);
        openWordLookup(w, pos);
      }
    });
  }

  ensureReaderCategoryFolders();
})();

// --- Сохранение таймера чтения и синхронизация статуса книг с библиотекой ---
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


  // ---------- 6. SYNC BOOKS <-> READERBOOKS & STEPSLOG <-> STEPSHISTORY ----------
  const _origToggleBookReadV2103 = window.toggleCurrentBookReadStatus;
  if (typeof _origToggleBookReadV2103 === "function") {
    window.toggleCurrentBookReadStatus = function() {
      _origToggleBookReadV2103();
      const rb = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
      if (rb && Array.isArray(state.books)) {
        const linked = state.books.find(b => b.readerBookId === rb.id || (b.title && b.title.toLowerCase() === (rb.title || "").toLowerCase()));
        if (linked) {
          linked.shelf = rb.isRead ? "read" : "reading";
          saveState();
          if (typeof renderBooks === "function") renderBooks();
        }
      }
    };
  }

  const _origDelReaderBookV2103 = window.deleteCurrentReaderBook;
  if (typeof _origDelReaderBookV2103 === "function") {
    window.deleteCurrentReaderBook = async function() {
      const delId = activeReaderBookId;
      await _origDelReaderBookV2103();
      const stillExists = (state.readerBooks || []).some(x => x.id === delId);
      if (!stillExists && Array.isArray(state.books)) {
        state.books.forEach(b => {
          if (b.readerBookId === delId) delete b.readerBookId;
        });
        saveState();
        if (typeof renderBooks === "function") renderBooks();
      }
    };
  }
})();

/**
 * Встроенный HSL + HEX пикер цветов для конструктора тем.
 */
(function() {
  // ---------- 4. CUSTOM HSL + HEX COLOR PICKER (REPLACES NATIVE ANDROID COLOR GRID) ----------
  let activeColorInputId = null;

  function hexToHsl(hex) {
    let hStr = (hex || "#121316").replace("#", "").trim();
    if (hStr.length === 3) hStr = hStr.split("").map(c => c + c).join("");
    if (!/^[0-9a-f]{6}$/i.test(hStr)) hStr = "121316";
    const r = parseInt(hStr.slice(0, 2), 16) / 255;
    const g = parseInt(hStr.slice(2, 4), 16) / 255;
    const b = parseInt(hStr.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return "#" + [f(0), f(8), f(4)].map(x => Math.round(255 * x).toString(16).padStart(2, "0")).join("");
  }

  function updateHslPickerUI(h, s, l, pushToInput = true) {
    const hex = hslToHex(h, s, l);
    const prev = document.getElementById("hsl-preview-bar");
    const hexLbl = document.getElementById("hsl-preview-hex");
    const infoLbl = document.getElementById("hsl-preview-info");
    const hVal = document.getElementById("hsl-h-val");
    const sVal = document.getElementById("hsl-s-val");
    const lVal = document.getElementById("hsl-l-val");
    const sRange = document.getElementById("hsl-s");
    const lRange = document.getElementById("hsl-l");
    const hexInp = document.getElementById("hsl-hex-input");

    if (prev) {
      prev.style.background = hex;
      prev.style.color = l > 55 ? "#151515" : "#f5f5f5";
    }
    if (hexLbl) hexLbl.textContent = hex.toUpperCase();
    if (infoLbl) infoLbl.textContent = `H:${h}° S:${s}% L:${l}%`;
    if (hVal) hVal.textContent = `${h}°`;
    if (sVal) sVal.textContent = `${s}%`;
    if (lVal) lVal.textContent = `${l}%`;
    if (sRange) sRange.style.background = `linear-gradient(to right, hsl(${h},0%,${l}%), hsl(${h},100%,${l}%))`;
    if (lRange) lRange.style.background = `linear-gradient(to right, #000, hsl(${h},${s}%,50%), #fff)`;
    if (hexInp && document.activeElement !== hexInp) hexInp.value = hex.toUpperCase();

    if (pushToInput && activeColorInputId) {
      const target = document.getElementById(activeColorInputId);
      if (target) {
        target.value = hex;
        target.setAttribute("value", hex);
        if (typeof window.previewCustomTheme === "function") window.previewCustomTheme();
      }
    }
  }

  window.openHslColorPicker = function(inputId, labelText) {
    const target = document.getElementById(inputId);
    if (!target) return;
    activeColorInputId = inputId;
    const titleEl = document.getElementById("hsl-picker-title");
    if (titleEl) titleEl.textContent = labelText || "Подбор оттенка";
    const { h, s, l } = hexToHsl(target.value);
    const hEl = document.getElementById("hsl-h");
    const sEl = document.getElementById("hsl-s");
    const lEl = document.getElementById("hsl-l");
    if (hEl) hEl.value = h;
    if (sEl) sEl.value = s;
    if (lEl) lEl.value = l;
    updateHslPickerUI(h, s, l, false);
    openModal("modal-hsl-picker");
  };

  function bindHslControls() {
    const hEl = document.getElementById("hsl-h");
    const sEl = document.getElementById("hsl-s");
    const lEl = document.getElementById("hsl-l");
    const hexInp = document.getElementById("hsl-hex-input");
    const onSlide = () => {
      updateHslPickerUI(
        parseInt(hEl.value, 10) || 0,
        parseInt(sEl.value, 10) || 0,
        parseInt(lEl.value, 10) || 0,
        true
      );
    };
    if (hEl) hEl.addEventListener("input", onSlide);
    if (sEl) sEl.addEventListener("input", onSlide);
    if (lEl) lEl.addEventListener("input", onSlide);
    if (hexInp) {
      hexInp.addEventListener("input", () => {
        const v = hexInp.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          const { h, s, l } = hexToHsl(v);
          if (hEl) hEl.value = h;
          if (sEl) sEl.value = s;
          if (lEl) lEl.value = l;
          updateHslPickerUI(h, s, l, true);
        }
      });
    }

    // Intercept clicks on all 6 theme color inputs so Android's ugly grid picker never opens
    const labels = {
      "cth-bg": "Фон экрана",
      "cth-card": "Карточки",
      "cth-input": "Поля ввода",
      "cth-btn": "Кнопки / Акцент",
      "cth-shift": "Выделение задач",
      "cth-text": "Основной текст"
    };
    Object.keys(labels).forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("click", (e) => {
        e.preventDefault();
        window.openHslColorPicker(id, labels[id]);
      });
    });
  }

  bindHslControls();
})();

/**
 * Календарь цикла (индикатор фаз, выбранный день, обильность, сильная боль, внеплановые лекарства),
 * расчёт КБЖУ по дате рождения и облачные шаблоны чекапов.
 */
(function() {
  const HEALTH_TPL_URL = "https://raw.githubusercontent.com/sa-ksu/ADHDtracker/main/www/data/health-templates.json";

  // ---------- 3. CYCLE CALENDAR TOP INDICATOR COLOR BY PHASE ----------
  const _origRenderCycleV207 = window.renderCycleCalendar;
  window.renderCycleCalendar = function() {
    if (typeof _origRenderCycleV207 === "function") _origRenderCycleV207();
    if (typeof getCycleDayAndPhase !== "function") return;
    const tdInfo = getCycleDayAndPhase(todayStr());
    const circle = document.querySelector(".flo-circle");
    const titleEl = document.getElementById("flo-phase-title");
    if (!circle || !tdInfo) return;

    let borderCol = "#4ec9a0"; // Follicular: fresh teal-green
    let bgCol = "rgba(78, 201, 160, 0.14)";
    if (tdInfo.isPeriod || tdInfo.cls === "period") {
      borderCol = "#e47a9e"; // Menstruation: crimson/rose
      bgCol = "rgba(214, 96, 134, 0.16)";
    } else if (tdInfo.cls === "ovul") {
      borderCol = "#e6b35c"; // Ovulation: warm gold
      bgCol = "rgba(230, 179, 92, 0.16)";
    } else if (tdInfo.cls === "luteal") {
      borderCol = "#9b8fe8"; // Luteal: calm lavender
      bgCol = "rgba(155, 143, 232, 0.15)";
    }
    circle.style.borderColor = borderCol;
    circle.style.background = bgCol;
    if (titleEl) titleEl.style.color = borderCol;
  };
  setTimeout(() => { if (typeof window.renderCycleCalendar === "function") window.renderCycleCalendar(); }, 250);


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


  // ---------- 5. CYCLE FLOW INTENSITY (СКУДНЫЕ / УМЕРЕННЫЕ / ОБИЛЬНЫЕ) ----------
  window.setCycleFlowLevel = function(ds, level) {
    if (!state.cycle.logs) state.cycle.logs = {};
    if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "" };
    state.cycle.logs[ds].flow = state.cycle.logs[ds].flow === level ? "" : level;
    saveState();
    if (typeof renderCycleCalendar === "function") renderCycleCalendar();
  };

  const _origRenderCycleBarV2103 = window.renderCycleDayBar;
  if (typeof _origRenderCycleBarV2103 === "function") {
    window.renderCycleDayBar = function() {
      _origRenderCycleBarV2103();
      const bar = document.getElementById("cycle-selected-day-bar");
      if (!bar || !state) return;
      const ds = selectedCycleDayStr || todayStr();
      const log = (state.cycle && state.cycle.logs && state.cycle.logs[ds]) || {};
      const curFlow = log.flow || "";
      const levels = [
        ["light", "Скудные"],
        ["medium", "Умеренные"],
        ["heavy", "Обильные"]
      ];
      const flowDiv = document.createElement("div");
      flowDiv.style.cssText = "display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:8px;";
      flowDiv.innerHTML = `<span style="font-size:11px; color:var(--text-muted); margin-right:2px;">Обильность:</span>` +
        levels.map(([k, lbl]) => `
          <button type="button" class="seg-pill ${curFlow === k ? 'active' : ''}" style="padding:3px 9px; font-size:11px;" onclick="setCycleFlowLevel('${ds}', '${k}')">${lbl}</button>
        `).join("");
      const inp = bar.querySelector("input");
      if (inp) bar.insertBefore(flowDiv, inp);
      else bar.appendChild(flowDiv);
    };
  }


  // ---------- 7. CYCLE: "СИЛЬНАЯ БОЛЬ" + UNPLANNED MEDICATIONS ----------
  const _origRenderCycleBar = window.renderCycleDayBar;
  window.renderCycleDayBar = function () {
    if (typeof _origRenderCycleBar === "function") _origRenderCycleBar();
    const bar = document.getElementById("cycle-selected-day-bar");
    if (!bar || !state) return;
    const ds = typeof selectedCycleDayStr === "string" ? selectedCycleDayStr : todayStr();
    if (!state.cycle.logs) state.cycle.logs = {};
    const log = state.cycle.logs[ds] || { symptoms: [], note: "", unplannedMeds: [] };

    // Add "Сильная боль" chip right after "Тянет живот"
    const chips = [...bar.querySelectorAll(".seg-pill")];
    const hasSevere = chips.some((c) => c.textContent.trim() === "Сильная боль");
    const pullChip = chips.find((c) => c.textContent.trim() === "Тянет живот");
    if (!hasSevere && pullChip && pullChip.parentElement) {
      const sp = document.createElement("span");
      const active = (log.symptoms || []).includes("Сильная боль");
      sp.className = `seg-pill ${active ? "active" : ""}`;
      sp.style.cssText = "padding:4px 9px; font-size:11px; border-color:var(--danger);";
      sp.textContent = "Сильная боль";
      sp.onclick = () => toggleCycleSymptom(ds, "Сильная боль");
      pullChip.parentElement.insertBefore(sp, pullChip.nextSibling);
    }

    // Unplanned medications block
    if (!document.getElementById("cycle-unplanned-meds-box")) {
      const meds = Array.isArray(log.unplannedMeds) ? log.unplannedMeds : [];
      const box = document.createElement("div");
      box.id = "cycle-unplanned-meds-box";
      box.style.cssText = "margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-color);";
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
          <span style="font-size:11.5px; font-weight:700;">Незапланированные лекарства</span>
          <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="addUnplannedMedForDay('${ds}')">+ Лекарство</button>
        </div>
        ${meds.length ? meds.map((m, idx) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:11.5px; padding:3px 0;">
            <span>• <b>${escapeHtml(m.name)}</b>${m.dose ? " (" + escapeHtml(m.dose) + ")" : ""}${m.time ? " в " + escapeHtml(m.time) : ""}</span>
            <button type="button" class="mini-icon" style="width:20px; height:20px; font-size:10px;" onclick="removeUnplannedMedForDay('${ds}', ${idx})">✕</button>
          </div>
        `).join("") : `<div style="font-size:11px; color:var(--text-muted);">Не принимались (полезно фиксировать при сильной боли или для врача).</div>`}
      `;
      bar.appendChild(box);
    }
  };

  window.addUnplannedMedForDay = async function (ds) {
    const name = await uiPrompt("Какое лекарство принимала (например: Ибупрофен, Но-шпа):", "", "Незапланированное лекарство");
    if (!name || !name.trim()) return;
    const dose = await uiPrompt("Дозировка и время (например: 400 мг в 14:30, можно пусто):", "", "Детали приёма");
    if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "", unplannedMeds: [] };
    if (!Array.isArray(state.cycle.logs[ds].unplannedMeds)) state.cycle.logs[ds].unplannedMeds = [];
    state.cycle.logs[ds].unplannedMeds.push({ name: name.trim(), dose: (dose || "").trim(), time: new Date().toTimeString().slice(0, 5) });
    saveState();
    renderCycleCalendar();
  };

  window.removeUnplannedMedForDay = function (ds, idx) {
    if (state.cycle.logs[ds] && Array.isArray(state.cycle.logs[ds].unplannedMeds)) {
      state.cycle.logs[ds].unplannedMeds.splice(idx, 1);
      saveState();
      renderCycleCalendar();
    }
  };

  const _origGynSummary = window.showGynecologistSummary;
  window.showGynecologistSummary = function () {
    const medLines = [];
    Object.entries(state.cycle.logs || {}).forEach(([ds, l]) => {
      if (l && Array.isArray(l.unplannedMeds) && l.unplannedMeds.length) {
        medLines.push(`${ds}: ${l.unplannedMeds.map((m) => m.name + (m.dose ? " " + m.dose : "")).join(", ")}`);
      }
    });
    if (!medLines.length && typeof _origGynSummary === "function") return _origGynSummary();
    const blocks = typeof getCycleBlocks === "function" ? getCycleBlocks() : [];
    const lastBlk = blocks[blocks.length - 1];
    uiAlert(
      `Сводка для врача:\n• Последние месячные: ${lastBlk ? `${lastBlk.start} — ${lastBlk.end} (${lastBlk.duration} дн.)` : state.cycle.lastStart || "—"}\n• Средняя длина цикла: ${state.cycle.length || 28} дн.\n• Незапланированные лекарства:\n${medLines.slice(-10).join("\n")}`
    );
  };


  // ---------- 8. DATE OF BIRTH + MALE/FEMALE BMR FIX + CLOUD HEALTH TEMPLATES ----------
  function calcAgeFromDob(dobStr, fallbackAge) {
    if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return parseInt(fallbackAge, 10) || 26;
    const [y, m, d] = dobStr.split("-").map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
    return Math.max(0, age);
  }

  function injectDobInProfile() {
    const ageInp = document.getElementById("prof-age");
    if (!ageInp || document.getElementById("prof-dob")) return;
    const wrap = ageInp.parentElement;
    const lbl = wrap.querySelector("label");
    if (lbl) lbl.textContent = "Дата рождения";
    const dob = document.createElement("input");
    dob.type = "date";
    dob.id = "prof-dob";
    dob.className = "input";
    dob.value = (state && state.profile && state.profile.dob) || "";
    dob.onchange = () => {
      if (dob.value) {
        ageInp.value = calcAgeFromDob(dob.value, ageInp.value);
      }
    };
    ageInp.style.display = "none";
    wrap.appendChild(dob);
  }

  // Fix BMR gender constant (+5 for male, -161 for female) & use DOB age
  const _origGetKbzhu = window.getKbzhuTargets;
  window.getKbzhuTargets = function (dateStr = todayStr()) {
    if (state && state.profile && state.profile.dob) {
      state.profile.age = calcAgeFromDob(state.profile.dob, state.profile.age);
    }
    const res = typeof _origGetKbzhu === "function" ? _origGetKbzhu(dateStr) : null;
    if (res && state && state.profile && state.profile.gender === "male") {
      // Original formula subtracted 161; male Mifflin-St Jeor adds +5 (diff +166)
      res.bmr += 166;
      res.tdee += 166;
      const pctVal = typeof state.body.deficitPct === "number" ? state.body.deficitPct : 15;
      const gm = state.body.goalMode || "lose";
      res.targetKcal = gm === "lose" ? Math.round(res.tdee * Math.max(0.5, 1 - pctVal / 100)) : gm === "gain" ? Math.round(res.tdee * (1 + pctVal / 100)) : res.tdee;
    }
    return res;
  };

  // Fallback embedded health templates (loaded from cloud JSON first, falls back here if offline)
  const FALLBACK_HEALTH_TEMPLATES = {
    version: 1,
    groups: [
      { id: "v_adult", category: "Прививки (18+)", minAge: 18, maxAge: 120, gender: "all", title: "Прививки для взрослых (18+)", prep: "Нацкалендарь РФ (Приказ № 1122н) + платные рекомендации", groups: [
        { title: "Обязательные по ОМС", subitems: ["Дифтерия и столбняк (АДС-М) — каждые 10 лет (24, 34, 44...)", "Грипп — ежегодно осенью", "Корь (до 35 лет, если нет 2 прививок)", "Краснуха (женщинам до 25 лет)", "Гепатит B (до 55 лет, если не прививались)"] },
        { title: "Платные рекомендации врачей", subitems: ["Пневмококк (60+ или хронические болезни)", "Клещевой энцефалит (при выездах на природу)", "Опоясывающий лишай (после 50 лет)", "Антитела IgG к кори и ветрянке"] }
      ]},
      { id: "c_18_34", category: "Чекапы (18–34)", minAge: 18, maxAge: 34, gender: "all", title: "Чекап и диспансеризация (18–34 года)", prep: "Приказ Минздрава № 404н. Профосмотр ежегодно, диспансеризация раз в 3 года.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["Анкета, рост, вес, ИМТ, талия, давление", "Глюкоза и общий холестерин крови", "Флюорография (раз в 2 года)", "Осмотр кожи, щитовидки, лимфоузлов, терапевт", "ЭКГ и глазное давление (при первом визите)", "Антитела к гепатиту С (с 25 лет раз в 10 лет)", "Гинеколог / уролог и репродуктивный скрининг (ежегодно)", "Онкоцитология шейки матки (раз в 3 года) и ВПЧ (с 21 года раз в 5 лет)"] },
        { title: "Что проверить платно", subitems: ["Стоматолог и профгигиена (раз в 6–12 мес.)", "Кровь: ферритин, витамин D, ТТГ", "ВИЧ, сифилис, гепатиты B и C", "УЗИ брюшной полости, почек, щитовидки (раз в 2–3 года)", "УЗИ молочных желез и малого таза (женщинам раз в год)", "Дерматоскопия родинок"] }
      ]},
      { id: "c_35_39", category: "Чекапы (35–39)", minAge: 35, maxAge: 39, gender: "all", title: "Чекап и диспансеризация (35–39 лет)", prep: "Всё из 18–34 + ежегодное ЭКГ и липидограмма.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["Базовый профосмотр + глюкоза, холестерин, флюорография", "ЭКГ в покое — теперь ежегодно", "Гинеколог / уролог и онкоцитология по графику"] },
        { title: "Что проверить платно", subitems: ["Липидограмма (ЛПНП и ЛПВП)", "УЗИ сосудов шеи (БЦА) ближе к 40 годам", "Ферритин, витамин D, ТТГ, УЗИ органов"] }
      ]},
      { id: "c_40_44", category: "Чекапы (40–44)", minAge: 40, maxAge: 44, gender: "all", title: "Ежегодная диспансеризация (40–44 года)", prep: "С 40 лет диспансеризация по ОМС доступна каждый год + 1 оплачиваемый выходной.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["ОАК, глюкоза, холестерин, глазное давление, ЭКГ ежегодно", "Кал на скрытую кровь (раз в 2 года)", "Маммография (женщинам с 40 лет раз в 2 года)"] },
        { title: "Что проверить платно", subitems: ["Гликированный гемоглобин (HbA1c)", "Биохимия крови (АЛТ, АСТ, билирубин, креатинин, мочевая кислота)", "Колоноскопия (обсудить с врачом с 45 лет)"] }
      ]},
      { id: "c_45_64", category: "Чекапы (45–64)", minAge: 45, maxAge: 64, gender: "all", title: "Диспансеризация (45–64 года)", prep: "Ежегодная диспансеризация + ЭГДС в 45 лет.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["ЭГДС / гастроскопия (однократно в 45 лет)", "ПСА (мужчинам в 45, 50, 55, 60, 64 года)", "УЗИ сосудов шеи при факторах риска", "ОАК, ЭКГ, глазное давление, кал на скрытую кровь, маммография"] },
        { title: "Что проверить платно", subitems: ["УЗИ сердца (ЭхоКГ раз в 2–3 года)", "Денситометрия костей (женщинам в менопаузе)", "Низкодозовая КТ лёгких (для курильщиков)"] }
      ]},
      { id: "c_65_plus", category: "Чекапы (65+)", minAge: 65, maxAge: 120, gender: "all", title: "Диспансеризация (65+ лет)", prep: "Ежегодно: кал на скрытую кровь, скрининг старческой астении, гериатр.", groups: [
        { title: "По ОМС и платно", subitems: ["Кал на скрытую кровь ежегодно", "Анкетирование на астению, память и слух", "Офтальмолог с осмотром глазного дна ежегодно", "Аудиометрия, витамин B12 и фолиевая кислота"] }
      ]},
      { id: "child_all", category: "Детям (0–17 лет)", minAge: 0, maxAge: 17, gender: "all", title: "Детские прививки и профосмотры (0–17 лет)", prep: "Приказы № 1122н и № 514н.", groups: [
        { title: "Прививки по ОМС (0–14 лет)", subitems: ["Роддом: Гепатит B (1), БЦЖ-М (3–7 дн.)", "1–6 мес: Гепатит B, Пневмококк, АКДС, Полиомиелит, ХИБ", "12–20 мес: Корь-краснуха-паротит, ревакцинации", "6–7 и 14 лет: АДС-М, ревакцинация ККП и полиомиелита", "Платно: Ротавирус (до 12 нед.), Менактра, Ветрянка, Гепатит А, ВПЧ (9–13 лет)"] },
        { title: "Профосмотры по ОМС", subitems: ["1 мес: 5 видов УЗИ + специалисты", "1, 3, 6, 7, 10, 15–17 лет: ОАК, ОАМ, профильные врачи, ЭКГ", "Ежегодно 1–17 лет: Манту (до 7) / Диаскинтест (8–17), педиатр, стоматолог"] }
      ]},
      { id: "oms_rights", category: "Памятка ОМС", minAge: 0, maxAge: 120, gender: "all", title: "Права по ОМС и налоговый вычет 13%", prep: "Запись через Госуслуги или номер 122.", groups: [
        { title: "Что положено по закону", subitems: ["Оплачиваемый выходной на диспансеризацию (ст. 185.1 ТК РФ): до 40 лет 1 день раз в 3 года, с 40 лет — ежегодно, предпенсионерам — 2 дня", "Углубленная диспансеризация через 60 дней после COVID-19", "Налоговый вычет 13% за платные анализы, чекапы и вакцины (нужен договор и справка из клиники)"] }
      ]}
    ]
  };

  let cachedHealthTpls = null;
  async function loadHealthTemplates() {
    if (cachedHealthTpls) return cachedHealthTpls;
    try {
      const r = await fetch(HEALTH_TPL_URL + "?t=" + Date.now(), { cache: "no-store" });
      if (r.ok) {
        const rawJson = await r.json();
        if (rawJson && Array.isArray(rawJson.packs)) {
          rawJson.groups = rawJson.packs.map((p) => ({
            ...p,
            groups: (p.groups || []).map((g) => ({
              title: g.title,
              subitems: (g.items || g.subitems || []).map((it) => (typeof it === "string" ? it : it.name))
            }))
          }));
        }
        cachedHealthTpls = rawJson;
        return cachedHealthTpls;
      }
    } catch (e) {}
    cachedHealthTpls = FALLBACK_HEALTH_TEMPLATES;
    return cachedHealthTpls;
  }

  window.openHealthTemplatesModal = async function () {
    const data = await loadHealthTemplates();
    const userAge = calcAgeFromDob(state.profile?.dob, state.profile?.age);
    let modal = document.getElementById("modal-health-tpls");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-health-tpls";
      modal.className = "modal-backdrop";
      modal.innerHTML = `<div class="modal-sheet"><div class="modal-title"><span>Облачные шаблоны здоровья</span><button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-health-tpls')">✕</button></div><div id="htpl-body"></div></div>`;
      document.body.appendChild(modal);
    }
    const renderBody = (onlyMyAge) => {
      const importedIds = new Set((state.doctors || []).filter((d) => d.templateId).map((d) => d.templateId));
      const list = (data.groups || []).filter((g) => !onlyMyAge || (userAge >= g.minAge && userAge <= g.maxAge));
      document.getElementById("htpl-body").innerHTML = `
        <div class="pill-row" style="margin-bottom:10px;">
          <button type="button" class="seg-pill ${onlyMyAge ? "active" : ""}" id="htpl-f-my">Под мой возраст (${userAge} лет)</button>
          <button type="button" class="seg-pill ${!onlyMyAge ? "active" : ""}" id="htpl-f-all">Все возрасты (включая детей)</button>
        </div>
        ${list.map((g) => {
          const added = importedIds.has(g.id);
          return `
            <div class="sub-card" style="margin-bottom:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <div style="min-width:0; flex:1;">
                  <div style="font-weight:700; font-size:13px;">${escapeHtml(g.title)}</div>
                  <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(g.prep || "")}</div>
                </div>
                ${added
                  ? `<button type="button" class="btn btn-danger btn-pill" onclick="removeHealthTemplate('${g.id}')">Убрать</button>`
                  : `<button type="button" class="btn btn-pill" onclick="importHealthTemplate('${g.id}')">Загрузить</button>`}
              </div>
            </div>`;
        }).join("")}
      `;
      document.getElementById("htpl-f-my").onclick = () => renderBody(true);
      document.getElementById("htpl-f-all").onclick = () => renderBody(false);
    };
    window._rerenderHealthTplModal = () => renderBody(true);
    renderBody(true);
    openModal("modal-health-tpls");
  };

  window.importHealthTemplate = async function (tplId) {
    const data = await loadHealthTemplates();
    const tpl = (data.groups || []).find((g) => g.id === tplId);
    if (!tpl) return;
    if ((state.doctors || []).some((d) => d.templateId === tplId)) return;
    const isMale = state.profile && state.profile.gender === "male";
    const doc = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      templateId: tplId,
      name: tpl.title,
      prep: tpl.prep || "",
      groups: (tpl.groups || []).map((gr, gi) => ({
        id: Date.now() + gi + 10,
        title: gr.title,
        subitems: (gr.subitems || [])
          .filter((txt) => !(isMale && /маммограф|гинеколог|шейки матки|молочных желез|краснуха \(женщинам/i.test(txt)))
          .map((txt, si) => ({ id: Date.now() + gi * 100 + si + 50, name: txt, pts: 0, done: false }))
      }))
    };
    state.doctors.unshift(doc);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон загружен во вкладку Врачи");
  };

  window.removeHealthTemplate = function (tplId) {
    state.doctors = (state.doctors || []).filter((d) => d.templateId !== tplId);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон удалён целиком");
  };


  window.calcAgeFromDob = calcAgeFromDob;
  window.injectDobInProfile = injectDobInProfile;
})();

/**
 * Раздел «Анализы и заключения»: папки врачей, подпапки, загрузка прямо в папку,
 * перемещение файлов, полноэкранный зум и хранение тяжёлых файлов в IndexedDB.
 */
(function() {
  // ---------- 1. SEPARATE INDEXEDDB FOR HEAVY MEDICAL FILE BLOBS ----------
  const BLOB_DB_NAME = "Tracker2000MedBlobsV1";
  let blobDb = null;
  function openBlobDb() {
    if (blobDb) return Promise.resolve(blobDb);
    return new Promise((res) => {
      try {
        const req = indexedDB.open(BLOB_DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs");
        };
        req.onsuccess = (e) => { blobDb = e.target.result; res(blobDb); };
        req.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  async function putMedBlob(id, dataUrl) {
    const d = await openBlobDb();
    if (!d) return false;
    return new Promise((res) => {
      const tx = d.transaction("blobs", "readwrite");
      tx.objectStore("blobs").put(dataUrl, String(id));
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
    });
  }
  async function getMedBlob(id) {
    const d = await openBlobDb();
    if (!d) return null;
    return new Promise((res) => {
      const tx = d.transaction("blobs", "readonly");
      const r = tx.objectStore("blobs").get(String(id));
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => res(null);
    });
  }
  async function delMedBlob(id) {
    const d = await openBlobDb();
    if (!d) return;
    try {
      const tx = d.transaction("blobs", "readwrite");
      tx.objectStore("blobs").delete(String(id));
    } catch (e) {}
  }

  // ---------- 2. HELPERS & STATE ----------
  const collapsedMedFolders = new Set();
  let _pendingUploadFile = null;
  let _pendingPresetFolderId = "";
  let _activeMoveFileId = null;
  let _activeFolderParentId = "";

  function ensureMedFolders() {
    if (!Array.isArray(state.medFolders)) state.medFolders = [];
    if (!Array.isArray(state.medicalFiles)) state.medicalFiles = [];
  }

  function buildFolderOptionsHtml(selectedId, allowNewOption) {
    ensureMedFolders();
    const topFolders = state.medFolders.filter((f) => !f.parentId);
    let opts = `<option value=""${!selectedId ? " selected" : ""}>Без папки (общий список)</option>`;
    topFolders.forEach((fol) => {
      opts += `<option value="${escapeHtml(fol.id)}"${selectedId === fol.id ? " selected" : ""}>📁 ${escapeHtml(fol.name)}</option>`;
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      subs.forEach((sf) => {
        opts += `<option value="${escapeHtml(sf.id)}"${selectedId === sf.id ? " selected" : ""}>&nbsp;&nbsp;&nbsp;↳ ${escapeHtml(sf.name)}</option>`;
      });
    });
    if (allowNewOption) {
      opts += `<option value="__new__">+ Создать новую папку…</option>`;
    }
    return opts;
  }

  function ensureMedModals() {
    if (!document.getElementById("modal-med-upload")) {
      const wrap = document.createElement("div");
      wrap.className = "modal-backdrop";
      wrap.id = "modal-med-upload";
      wrap.style.zIndex = "4460";
      wrap.innerHTML = `
        <div class="modal-sheet">
          <div class="modal-title">
            <span>Сохранить анализ</span>
            <button type="button" class="btn btn-ghost btn-pill" onclick="closeMedUploadModal()">✕</button>
          </div>
          <div id="mu-file-meta" style="font-size:11.5px; color:var(--text-muted); margin-bottom:10px;"></div>
          <div class="field">
            <label>Название</label>
            <input type="text" id="mu-title" placeholder="Например: Общий анализ крови">
          </div>
          <div class="field">
            <label>Дата</label>
            <input type="date" id="mu-date">
          </div>
          <div class="field">
            <label>Папка</label>
            <select id="mu-folder" onchange="onMedUploadFolderChange()"></select>
          </div>
          <div class="field" id="mu-new-folder-wrap" style="display:none;">
            <label>Название новой папки</label>
            <input type="text" id="mu-new-folder-name" placeholder="Например: Терапевт или УЗИ">
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button type="button" class="btn btn-ghost" style="flex:1;" onclick="closeMedUploadModal()">Отмена</button>
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="confirmMedFileUpload()">Сохранить</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
    }

    if (!document.getElementById("modal-med-folder-create")) {
      const wrap = document.createElement("div");
      wrap.className = "modal-backdrop";
      wrap.id = "modal-med-folder-create";
      wrap.style.zIndex = "4460";
      wrap.innerHTML = `
        <div class="modal-sheet">
          <div class="modal-title">
            <span id="mfc-title">Новая папка</span>
            <button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-med-folder-create')">✕</button>
          </div>
          <div id="mfc-quick-wrap" style="margin-bottom:10px;"></div>
          <div class="field">
            <label id="mfc-label">Своё название</label>
            <input type="text" id="mfc-name" placeholder="Например: Стоматолог, Гинеколог">
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button type="button" class="btn btn-ghost" style="flex:1;" onclick="closeModal('modal-med-folder-create')">Отмена</button>
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="confirmCreateMedicalFolder()">Создать</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
    }

    if (!document.getElementById("modal-med-move")) {
      const wrap = document.createElement("div");
      wrap.className = "modal-backdrop";
      wrap.id = "modal-med-move";
      wrap.style.zIndex = "4465";
      wrap.innerHTML = `
        <div class="modal-sheet">
          <div class="modal-title">
            <span>Переместить файл</span>
            <button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-med-move')">✕</button>
          </div>
          <div id="mm-file-name" style="font-size:12.5px; font-weight:700; margin-bottom:10px;"></div>
          <div class="field">
            <label>Выберите папку</label>
            <select id="mm-folder" onchange="onMedMoveFolderChange()"></select>
          </div>
          <div class="field" id="mm-new-folder-wrap" style="display:none;">
            <label>Название новой папки</label>
            <input type="text" id="mm-new-folder-name" placeholder="Например: Кардиолог">
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button type="button" class="btn btn-ghost" style="flex:1;" onclick="closeModal('modal-med-move')">Отмена</button>
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="confirmMoveMedicalFile()">Переместить</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
    }

    if (!document.getElementById("med-folder-file-input")) {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.id = "med-folder-file-input";
      inp.accept = "image/*,.pdf,.doc,.docx,.txt";
      inp.style.display = "none";
      inp.onchange = function() {
        window.handleMedicalFileUpload(inp, _pendingPresetFolderId);
      };
      document.body.appendChild(inp);
    }
  }

  // ---------- 3. FOLDERS: CREATE (WITH DOCTOR QUICK-PICK), COLLAPSE, DELETE ----------
  window.toggleMedFolderCollapse = function (folderId) {
    if (collapsedMedFolders.has(folderId)) collapsedMedFolders.delete(folderId);
    else collapsedMedFolders.add(folderId);
    renderMedicalFilesList();
  };

  window.triggerUploadToMedFolder = function (folderId) {
    ensureMedModals();
    _pendingPresetFolderId = folderId || "";
    const inp = document.getElementById("med-folder-file-input");
    if (inp) {
      inp.value = "";
      inp.click();
    }
  };

  window.createMedicalFolder = function (parentId = "") {
    ensureMedFolders();
    ensureMedModals();
    _activeFolderParentId = parentId || "";

    const titleEl = document.getElementById("mfc-title");
    const labelEl = document.getElementById("mfc-label");
    const nameEl = document.getElementById("mfc-name");
    const quickWrap = document.getElementById("mfc-quick-wrap");

    if (nameEl) nameEl.value = "";

    if (_activeFolderParentId) {
      const parent = state.medFolders.find((f) => f.id === _activeFolderParentId);
      if (titleEl) titleEl.textContent = parent ? `Подпапка в «${parent.name}»` : "Новая подпапка";
      if (labelEl) labelEl.textContent = "Название подпапки";
      if (nameEl) nameEl.placeholder = "Например: УЗИ, Кровь, Заключения";

      const existingSubNames = new Set(
        state.medFolders
          .filter((f) => f.parentId === _activeFolderParentId)
          .map((f) => (f.name || "").trim().toLowerCase())
      );
      const presets = ["Анализы крови", "УЗИ", "Заключения", "Снимки", "Рецепты"].filter(
        (p) => !existingSubNames.has(p.toLowerCase())
      );
      if (quickWrap) {
        quickWrap.innerHTML = presets.length
          ? `<div style="font-size:11.5px; color:var(--text-muted); margin-bottom:6px;">Быстрый выбор:</div>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${presets.map((p) => `<button type="button" class="btn btn-ghost btn-pill" style="font-size:11.5px; padding:4px 10px;" onclick="quickCreateMedFolder('${escapeHtml(p).replace(/'/g, "\\'")}')">+ ${escapeHtml(p)}</button>`).join("")}
             </div>`
          : "";
      }
    } else {
      if (titleEl) titleEl.textContent = "Новая папка врача";
      if (labelEl) labelEl.textContent = "Или введите своё название";
      if (nameEl) nameEl.placeholder = "Например: Стоматолог, Гинеколог";

      const existingTopNames = new Set(
        state.medFolders
          .filter((f) => !f.parentId)
          .map((f) => (f.name || "").trim().toLowerCase())
      );
      const doctorNames = [];
      (state.doctors || []).forEach((d) => {
        const nm = (d && d.name ? String(d.name).trim() : "");
        if (nm && !existingTopNames.has(nm.toLowerCase()) && !doctorNames.includes(nm)) {
          doctorNames.push(nm);
        }
      });

      if (quickWrap) {
        quickWrap.innerHTML = doctorNames.length
          ? `<div style="font-size:11.5px; color:var(--text-muted); margin-bottom:6px;">Создать из ваших врачей (в один клик):</div>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${doctorNames.map((nm) => `<button type="button" class="btn btn-ghost btn-pill" style="font-size:11.5px; padding:4px 10px;" onclick="quickCreateMedFolder('${escapeHtml(nm).replace(/'/g, "\\'")}')">📁 ${escapeHtml(nm)}</button>`).join("")}
             </div>`
          : "";
      }
    }

    openModal("modal-med-folder-create");
    if (nameEl) setTimeout(() => nameEl.focus(), 60);
  };

  window.quickCreateMedFolder = function (name) {
    ensureMedFolders();
    const clean = String(name || "").trim();
    if (!clean) return;
    state.medFolders.push({ id: "mf_" + Date.now(), name: clean, parentId: _activeFolderParentId || "" });
    saveState();
    closeModal("modal-med-folder-create");
    renderMedicalFilesList();
    showToast(`Папка «${clean}» создана`);
  };

  window.confirmCreateMedicalFolder = function () {
    const nameEl = document.getElementById("mfc-name");
    const clean = (nameEl && nameEl.value ? nameEl.value : "").trim();
    if (!clean) return uiAlert("Введите название папки.");
    window.quickCreateMedFolder(clean);
  };

  window.deleteMedicalFolder = async function (folderId) {
    if (!await uiConfirm("Удалить папку? Файлы внутри переместятся в общий список.")) return;
    ensureMedFolders();
    const removedIds = new Set([folderId]);
    state.medFolders.forEach((f) => { if (f.parentId === folderId) removedIds.add(f.id); });
    state.medFolders = state.medFolders.filter((f) => !removedIds.has(f.id));
    state.medicalFiles.forEach((f) => { if (removedIds.has(f.folderId)) f.folderId = ""; });
    saveState();
    renderMedicalFilesList();
  };

  // ---------- 4. UPLOAD MODAL (NO MANUAL FOLDER NUMBERS, ONE STEP) ----------
  window.closeMedUploadModal = function () {
    _pendingUploadFile = null;
    closeModal("modal-med-upload");
  };

  window.onMedUploadFolderChange = function () {
    const sel = document.getElementById("mu-folder");
    const wrap = document.getElementById("mu-new-folder-wrap");
    if (wrap && sel) {
      wrap.style.display = sel.value === "__new__" ? "block" : "none";
      if (sel.value === "__new__") {
        const inp = document.getElementById("mu-new-folder-name");
        if (inp) setTimeout(() => inp.focus(), 40);
      }
    }
  };

  window.handleMedicalFileUpload = async function (input, presetFolderId = "") {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      input.value = "";
      return uiAlert("Файл слишком большой (максимум 15 МБ).");
    }
    ensureMedFolders();
    ensureMedModals();

    _pendingUploadFile = file;
    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${kb} КБ`;

    const metaEl = document.getElementById("mu-file-meta");
    if (metaEl) metaEl.textContent = `${file.name} · ${sizeLabel}`;

    const titleEl = document.getElementById("mu-title");
    if (titleEl) titleEl.value = defaultTitle;

    const dateEl = document.getElementById("mu-date");
    if (dateEl) dateEl.value = todayStr();

    const selEl = document.getElementById("mu-folder");
    if (selEl) selEl.innerHTML = buildFolderOptionsHtml(presetFolderId || "", true);

    const newWrap = document.getElementById("mu-new-folder-wrap");
    const newInp = document.getElementById("mu-new-folder-name");
    if (newWrap) newWrap.style.display = "none";
    if (newInp) newInp.value = "";

    input.value = "";
    openModal("modal-med-upload");
  };

  window.confirmMedFileUpload = function () {
    const file = _pendingUploadFile;
    if (!file) return closeMedUploadModal();
    ensureMedFolders();

    const titleEl = document.getElementById("mu-title");
    const dateEl = document.getElementById("mu-date");
    const selEl = document.getElementById("mu-folder");
    const newInp = document.getElementById("mu-new-folder-name");

    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const title = ((titleEl && titleEl.value) || defaultTitle).trim() || defaultTitle;
    const fileDate = ((dateEl && dateEl.value) || todayStr()).trim() || todayStr();

    let folderId = selEl ? selEl.value : "";
    if (folderId === "__new__") {
      const newName = (newInp && newInp.value ? newInp.value : "").trim();
      if (!newName) return uiAlert("Введите название новой папки.");
      const created = { id: "mf_" + Date.now(), name: newName, parentId: "" };
      state.medFolders.push(created);
      folderId = created.id;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const id = Date.now();
      const kb = Math.max(1, Math.round(file.size / 1024));
      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${kb} КБ`;
      const savedInIdb = await putMedBlob(id, reader.result);
      state.medicalFiles.unshift({
        id,
        title,
        folderId,
        fileName: file.name,
        mime: file.type || "application/octet-stream",
        sizeLabel,
        date: fileDate,
        inIdb: savedInIdb,
        dataUrl: savedInIdb ? "" : reader.result
      });
      if (folderId) collapsedMedFolders.delete(folderId);
      saveState();
      closeMedUploadModal();
      renderMedicalFilesList();
      showToast("Анализ сохранён");
    };
    reader.readAsDataURL(file);
  };

  // ---------- 5. MOVE EXISTING FILE BETWEEN FOLDERS ----------
  window.onMedMoveFolderChange = function () {
    const sel = document.getElementById("mm-folder");
    const wrap = document.getElementById("mm-new-folder-wrap");
    if (wrap && sel) {
      wrap.style.display = sel.value === "__new__" ? "block" : "none";
      if (sel.value === "__new__") {
        const inp = document.getElementById("mm-new-folder-name");
        if (inp) setTimeout(() => inp.focus(), 40);
      }
    }
  };

  window.openMoveMedFileModal = function (fileId) {
    ensureMedFolders();
    ensureMedModals();
    const f = state.medicalFiles.find((x) => x.id === fileId);
    if (!f) return;
    _activeMoveFileId = fileId;

    const nameEl = document.getElementById("mm-file-name");
    if (nameEl) nameEl.textContent = f.title || f.fileName || "Файл";

    const selEl = document.getElementById("mm-folder");
    if (selEl) selEl.innerHTML = buildFolderOptionsHtml(f.folderId || "", true);

    const newWrap = document.getElementById("mm-new-folder-wrap");
    const newInp = document.getElementById("mm-new-folder-name");
    if (newWrap) newWrap.style.display = "none";
    if (newInp) newInp.value = "";

    openModal("modal-med-move");
  };

  window.confirmMoveMedicalFile = function () {
    ensureMedFolders();
    const f = state.medicalFiles.find((x) => x.id === _activeMoveFileId);
    if (!f) return closeModal("modal-med-move");

    const selEl = document.getElementById("mm-folder");
    const newInp = document.getElementById("mm-new-folder-name");
    let targetId = selEl ? selEl.value : "";

    if (targetId === "__new__") {
      const newName = (newInp && newInp.value ? newInp.value : "").trim();
      if (!newName) return uiAlert("Введите название новой папки.");
      const created = { id: "mf_" + Date.now(), name: newName, parentId: "" };
      state.medFolders.push(created);
      targetId = created.id;
    }

    f.folderId = targetId;
    if (targetId) collapsedMedFolders.delete(targetId);
    saveState();
    closeModal("modal-med-move");
    renderMedicalFilesList();
    showToast("Файл перемещён");
  };

  // ---------- 6. RENDER LIST WITH DIRECT "+ ФАЙЛ" IN EVERY FOLDER ----------
  window.renderMedicalFilesList = function () {
    ensureMedFolders();
    const files = [...state.medicalFiles].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const cntEl = document.getElementById("med-files-cnt");
    const box = document.getElementById("med-files-list");
    if (cntEl) cntEl.textContent = files.length;
    if (!box) return;

    const renderFileRow = (f) => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:6px 0; border-bottom:1px solid var(--border-color);">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="openMedicalFileViewer(${f.id})">
          <div style="font-weight:700; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(f.title)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(f.date || "")} · ${escapeHtml(f.sizeLabel || "")}</div>
        </div>
        <div style="display:flex; gap:4px; flex-shrink:0;">
          <button type="button" class="btn btn-ghost btn-pill" style="padding:3px 7px; font-size:10px;" title="Переместить в папку" onclick="openMoveMedFileModal(${f.id})">В папку</button>
          <button type="button" class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10.5px;" onclick="openMedicalFileViewer(${f.id})">Открыть</button>
          <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:10.5px;" onclick="deleteMedicalFile(${f.id})">✕</button>
        </div>
      </div>`;

    const topFolders = state.medFolders.filter((f) => !f.parentId);
    let html = `
      <div style="display:flex; gap:6px; margin-bottom:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-ghost btn-pill" style="font-size:11px; padding:4px 9px;" onclick="createMedicalFolder('')">+ Папка врача</button>
        <button type="button" class="btn btn-ghost btn-pill" style="font-size:11px; padding:4px 9px;" onclick="openHealthTemplatesModal()">Шаблоны чекапов и прививок</button>
      </div>`;

    topFolders.forEach((fol) => {
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      const folFiles = files.filter((f) => f.folderId === fol.id);
      const totalInFolder = folFiles.length + subs.reduce((acc, sf) => acc + files.filter((f) => f.folderId === sf.id).length, 0);
      const isCollapsed = collapsedMedFolders.has(fol.id);

      html += `
        <div class="med-folder-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:${isCollapsed ? "0" : "6px"};">
            <div style="display:flex; align-items:center; gap:5px; min-width:0; flex:1; cursor:pointer;" onclick="toggleMedFolderCollapse('${fol.id}')">
              <span style="font-size:11px; color:var(--text-muted);">${isCollapsed ? "▸" : "▾"}</span>
              <strong style="font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📁 ${escapeHtml(fol.name)}</strong>
              <span style="font-size:11px; color:var(--text-muted);">(${totalInFolder})</span>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="triggerUploadToMedFolder('${fol.id}')">+ Файл</button>
              <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="createMedicalFolder('${fol.id}')">+ Подпапка</button>
              <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteMedicalFolder('${fol.id}')">✕</button>
            </div>
          </div>
          ${isCollapsed ? "" : `
            ${folFiles.length ? folFiles.map(renderFileRow).join("") : (!subs.length ? `<div style="font-size:11px; color:var(--text-muted); padding:2px 0;">Пока пусто — нажмите «+ Файл»</div>` : "")}
            ${subs.map((sf) => {
              const sfFiles = files.filter((f) => f.folderId === sf.id);
              return `
                <div class="med-subfolder-card">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; margin-bottom:3px;">
                    <span style="font-size:12px; font-weight:700; color:var(--accent-soft);">↳ ${escapeHtml(sf.name)} <span style="font-weight:400; color:var(--text-muted);">(${sfFiles.length})</span></span>
                    <div style="display:flex; gap:4px; flex-shrink:0;">
                      <button type="button" class="btn btn-ghost btn-pill" style="padding:1px 6px; font-size:9.5px;" onclick="triggerUploadToMedFolder('${sf.id}')">+ Файл</button>
                      <button type="button" class="mini-icon" style="width:20px; height:20px; font-size:9.5px;" onclick="deleteMedicalFolder('${sf.id}')">✕</button>
                    </div>
                  </div>
                  ${sfFiles.length ? sfFiles.map(renderFileRow).join("") : `<div style="font-size:10.5px; color:var(--text-muted);">Пусто</div>`}
                </div>`;
            }).join("")}
          `}
        </div>`;
    });

    const unfiled = files.filter((f) => !f.folderId || !state.medFolders.some((fol) => fol.id === f.folderId));
    if (unfiled.length) {
      html += `<div style="font-size:11px; color:var(--text-muted); margin:6px 0 3px;">Без папки:</div>` + unfiled.map(renderFileRow).join("");
    } else if (!topFolders.length) {
      html += `<div style="font-size:11.5px; color:var(--text-muted); text-align:center; padding:8px;">Создайте папку врача или загрузите фото/PDF анализа.</div>`;
    }
    box.innerHTML = html;
  };

  // ---------- 7. FILE VIEWER & DELETE ----------
  let _mfvZoom = 1;
  window.openMedicalFileViewer = async function (id) {
    ensureMedFolders();
    const f = state.medicalFiles.find((x) => x.id === id);
    if (!f) return;
    const dataUrl = f.inIdb ? (await getMedBlob(f.id)) || f.dataUrl : f.dataUrl;
    if (!dataUrl) return uiAlert("Файл не найден в памяти устройства.");
    _mfvZoom = 1;
    document.getElementById("mfv-title").textContent = f.title;
    document.getElementById("mfv-meta").textContent = `${f.date || ""} · ${f.fileName || ""} · ${f.sizeLabel || ""}`;
    const body = document.getElementById("mfv-body");
    if (f.mime && f.mime.startsWith("image/")) {
      body.innerHTML = `
        <div style="display:flex; justify-content:center; gap:8px; margin-bottom:8px;">
          <button type="button" class="btn btn-ghost btn-pill" onclick="setMfvZoom(-0.25)">−</button>
          <button type="button" class="btn btn-ghost btn-pill" onclick="setMfvZoom(0)">100%</button>
          <button type="button" class="btn btn-ghost btn-pill" onclick="setMfvZoom(0.25)">+</button>
        </div>
        <div class="mfv-zoom-wrap"><img id="mfv-img" class="mfv-zoom-img" src="${dataUrl}" alt="${escapeHtml(f.title)}"></div>`;
    } else {
      body.innerHTML = `<div class="sub-card" style="padding:18px; font-size:13px; color:var(--text-muted);">Документ «${escapeHtml(f.fileName)}» (${escapeHtml(f.sizeLabel)}). Нажмите «Скачать / Открыть» ниже.</div>`;
    }
    const dl = document.getElementById("mfv-download");
    if (dl) {
      dl.href = dataUrl;
      dl.download = f.fileName || f.title + ".bin";
      dl.onclick = async (ev) => {
        try {
          const Cap = window.Capacitor;
          const FS = Cap && Cap.Plugins && Cap.Plugins.Filesystem;
          const Share = Cap && Cap.Plugins && Cap.Plugins.Share;
          if (Cap && typeof Cap.isNativePlatform === "function" && Cap.isNativePlatform() && FS && Share) {
            ev.preventDefault();
            const b64 = String(dataUrl).split(",")[1] || "";
            const safeName = (f.fileName || (f.title + ".pdf")).replace(/[^a-zA-Z0-9а-яА-Я._-]/g, "_");
            const res = await FS.writeFile({ path: safeName, data: b64, directory: "CACHE" });
            await Share.share({ title: f.title, url: res.uri, dialogTitle: "Открыть или отправить анализ" });
          }
        } catch (e) {}
      };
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

  window.setMfvZoom = function (delta) {
    _mfvZoom = delta === 0 ? 1 : Math.max(0.5, Math.min(3, _mfvZoom + delta));
    const img = document.getElementById("mfv-img");
    if (img) img.style.transform = `scale(${_mfvZoom})`;
  };

  window.deleteMedicalFile = async function (id) {
    if (!await uiConfirm("Удалить этот файл из анализов?")) return;
    await delMedBlob(id);
    state.medicalFiles = (state.medicalFiles || []).filter((x) => x.id !== id);
    saveState();
    renderMedicalFilesList();
    showToast("Файл удалён");
  };

  const _origRenderDocsMed = window.renderDoctorsAndMeds;
  if (typeof _origRenderDocsMed === "function") {
    window.renderDoctorsAndMeds = function() {
      _origRenderDocsMed();
      if (typeof window.renderMedicalFilesList === "function") window.renderMedicalFilesList();
    };
  }

  setTimeout(() => {
    if (typeof window.renderMedicalFilesList === "function") window.renderMedicalFilesList();
  }, 450);
})();

/**
 * Помощники (Акакий, Альфред, Джарвис): отмена задач из чата, ИИ-чат через Supabase Edge Function и локальные пуши.
 */
(function() {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const HELPER_CHAT_URL = SUPABASE_URL + "/functions/v1/helper-chat";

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


  // ---------- 11. AKAKIY / ALFRED / JARVIS: HEADER RESTORE, AI CHAT, ACTIONS & LOCAL NOTIFICATIONS ----------
  function ensureHelperVisibleInHeader() {
    if (!state || !state.uiPrefs) return;
    const wrap = document.getElementById("corner-helper-wrap");
    if (wrap && state.uiPrefs.showHelperFab !== false) {
      wrap.classList.remove("dismissed");
      wrap.style.display = "inline-flex";
    }
  }

  // Fix broken v11 buildContextualHelperPhrase (t.title -> t.name, t.isMed -> t.medKey, g.items -> g.subitems)
  window.buildContextualHelperPhrase = function () {
    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const p = (h && h.persona) || "akakiy";
    const addr = (state.profile && state.profile.addressForm && state.profile.addressForm.trim()) || (state.profile && state.profile.name) || "хозяйка";
    const hr = new Date().getHours();
    const td = todayStr();
    const openTasks = (state.tasks || []).filter((t) => !t.done && t.date === td && !t.medKey);
    const dueMeds = (state.tasks || []).filter((t) => !t.done && t.date === td && !!t.medKey);

    if (dueMeds.length) {
      if (p === "akakiy") return `Ой, ${addr}, Акакий на часы глянул — не забудьте принять «${dueMeds[0].name}»!`;
      if (p === "jarvis") return `${addr}, активное напоминание о приёме препарата: ${dueMeds[0].name}.`;
      return `Позвольте напомнить, ${addr}: пора принять «${dueMeds[0].name}».`;
    }
    if (hr >= 18) {
      if (!openTasks.length) {
        if (p === "akakiy") return `Всё-всё закрыто, ${addr}! Акакий счастлив, можно отдыхать со спокойной душой.`;
        if (p === "jarvis") return `Добрый вечер, ${addr}. План дня выполнен полностью.`;
        return `Добрый вечер, ${addr}. Безупречный день — все задачи закрыты.`;
      }
      const names = openTasks.slice(0, 3).map((t) => `«${t.name}»`).join(", ");
      if (p === "akakiy") return `Добрый вечер, ${addr}! Осталось совсем чуть-чуть: ${names}. Может, закроем хоть одно, чтобы хвостов не копить?`;
      if (p === "jarvis") return `Добрый вечер, ${addr}. Незакрытых задач: ${openTasks.length} (${names}).`;
      return `Добрый вечер, ${addr}. На сегодня ещё значатся: ${names}.`;
    }
    if (openTasks.length) {
      if (p === "akakiy") return `${addr}, Акакий всё записал: в плане ${openTasks.length} дел, начнём с «${openTasks[0].name}»?`;
      if (p === "jarvis") return `${addr}, активных задач: ${openTasks.length}. Приоритет: «${openTasks[0].name}».`;
      return `К вашим услугам, ${addr}. В плане на сегодня ${openTasks.length} дел, ближайшее — «${openTasks[0].name}».`;
    }
    return p === "akakiy" ? `Акакий на посту, ${addr}! План чист, как стёклышко.` : `На данный момент все задачи закрыты, ${addr}.`;
  };

  function executeHelperActions(actions) {
    if (!Array.isArray(actions) || !actions.length) return;
    const td = todayStr();
    actions.forEach((act) => {
      if (!act || !act.type) return;
      if (act.type === "add_task" && act.name) {
        state.tasks.push({
          id: Date.now() + Math.random(),
          name: String(act.name).trim(),
          pts: (typeof window.isFarmEnabled === "function" ? window.isFarmEnabled() : true) ? (parseFloat(act.pts) || 5) : 0,
          done: false,
          date: act.date || td,
          time: act.time || "",
          highEnergy: false,
          postpones: 0
        });
      } else if (act.type === "complete_task" && act.query) {
        const q = String(act.query).toLowerCase();
        const t = (state.tasks || []).find((x) => !x.done && (x.name || "").toLowerCase().includes(q));
        if (t && typeof toggleTask === "function") toggleTask(t.id);
      } else if (act.type === "cancel_task" && act.query) {
        const q = String(act.query).toLowerCase();
        if (window.SyncPolicy) (state.tasks || []).filter((x) => !x.done && (x.name || "").toLowerCase().includes(q)).forEach((x) => SyncPolicy.noteDeleted(state, "tasks", x.id));
        state.tasks = (state.tasks || []).filter((x) => x.done || !(x.name || "").toLowerCase().includes(q));
      } else if (act.type === "add_reminder" && act.title) {
        if (!Array.isArray(state.reminders)) state.reminders = [];
        state.reminders.push({ id: Date.now() + Math.random(), title: String(act.title).trim(), freq: act.freq || "once", when: String(act.when || td) });
      } else if (act.type === "start_reader_timer") {
        const mins = Math.max(1, parseInt(act.minutes, 10) || 15);
        if (typeof readerTimerPresetMin !== "undefined") {
          readerTimerPresetMin = mins;
          readerTimerRemSec = mins * 60;
          state.readerTimerPresetMin = mins;
          if (typeof toggleReaderManualTimer === "function" && !readerTimerInterval) toggleReaderManualTimer();
        }
      }
    });
    saveState();
    if (typeof renderAll === "function") renderAll();
    scheduleNativeHelperNotifications();
  }

  // Wire helper chat to Supabase Edge Function helper-chat + paperclip for attaching analyses
  function enhanceHelperChatModal() {
    const msgEl = document.getElementById("bc-user-msg");
    if (!msgEl || document.getElementById("bc-attach-analysis-btn")) return;
    const bar = document.createElement("div");
    bar.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;";
    bar.innerHTML = `
      <label id="bc-attach-analysis-btn" class="btn btn-ghost btn-pill" style="cursor:pointer; font-size:11px; padding:4px 9px;">
        <span>📎 Прикрепить анализ</span>
        <input type="file" accept="image/*,.pdf,.doc,.docx,.txt" style="display:none;" onchange="handleMedicalFileUpload(this)">
      </label>
      <span style="font-size:10.5px; color:var(--text-muted);">ИИ-помощник (OpenRouter)</span>
    `;
    msgEl.parentNode.insertBefore(bar, msgEl);
  }

  const _origProcessButler = window.processButlerInput;
  window.processButlerInput = async function () {
    const inp = document.getElementById("bc-user-msg");
    const replyBox = document.getElementById("bc-reply-box");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return;

    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const addr = (state.profile && state.profile.addressForm) || (state.profile && state.profile.name) || "хозяйка";
    const td = todayStr();
    const ctx = {
      today: td,
      time: new Date().toTimeString().slice(0, 5),
      tasksToday: (state.tasks || []).filter((t) => t.date === td).map((t) => ({ name: t.name, done: t.done, time: t.time })),
      reminders: (state.reminders || []).slice(0, 10)
    };

    if (replyBox) replyBox.textContent = "Думаю...";
    if (inp) inp.value = "";

    try {
      const res = await fetch(HELPER_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
        body: JSON.stringify({ message: raw, persona: h.persona || "akakiy", addressForm: addr, context: ctx })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.reply) {
          if (replyBox) replyBox.textContent = data.reply;
          executeHelperActions(data.actions || []);
          if (typeof summonButler === "function") summonButler(data.reply);
          return;
        }
      }
    } catch (e) {}

    // Offline fallback to local handler
    if (inp) inp.value = raw;
    if (typeof _origProcessButler === "function") _origProcessButler();
  };

  // Native Local Notifications (4 daily check-ins + exact times for tasks/meds)
  async function scheduleNativeHelperNotifications() {
    try {
      const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN || !state || state.uiPrefs?.showHelperFab === false) return;
      const perm = await LN.requestPermissions();
      if (!perm || perm.display !== "granted") return;

      const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Акакий", persona: "akakiy" };
      const addr = (state.profile && state.profile.addressForm) || "хозяйка";
      const notifs = [
        { id: 9001, title: h.name, body: `Доброе утро, ${addr}! Пора взглянуть на план дня.`, schedule: { on: { hour: 9, minute: 0 }, repeats: true } },
        { id: 9002, title: h.name, body: `${addr}, середина дня — проверим, что уже закрыто?`, schedule: { on: { hour: 14, minute: 0 }, repeats: true } },
        { id: 9003, title: h.name, body: `Добрый вечер, ${addr}. Остались дела на сегодня — загляни в трекер.`, schedule: { on: { hour: 18, minute: 0 }, repeats: true } },
        { id: 9004, title: h.name, body: `${addr}, вечерняя сверка: отметим выполненное и можно отдыхать.`, schedule: { on: { hour: 21, minute: 0 }, repeats: true } }
      ];

      const td = todayStr();
      const now = Date.now();
      let tid = 9100;
      (state.tasks || []).filter((t) => t.date === td && !t.done && t.time).forEach((t) => {
        const at = new Date(`${td}T${t.time}:00`);
        if (at.getTime() > now) {
          notifs.push({ id: tid++, title: h.name, body: `${t.medKey ? "Приём лекарства" : "По расписанию"} (${t.time}): ${t.name}`, schedule: { at } });
        }
      });

      await LN.schedule({ notifications: notifs });
    } catch (e) {}
  }


  window.ensureHelperVisibleInHeader = ensureHelperVisibleInHeader;
  window.enhanceHelperChatModal = enhanceHelperChatModal;
  window.scheduleNativeHelperNotifications = scheduleNativeHelperNotifications;
})();

/**
 * Утренний чек-ин энергии, подсказки первого входа, вкладка «Данные» и шестерёнка в профиле,
 * настройка виджетов «Сегодня», напоминания, 7-дневный план и полное скрытие баллов.
 */
(function() {
  const MONTHS_SHORT_RU = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];

  function formatShortDateRu(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const parts = ds.split("-");
    const mIdx = parseInt(parts[1], 10) - 1;
    const dNum = parseInt(parts[2], 10);
    return `${dNum} ${MONTHS_SHORT_RU[mIdx] || parts[1]}`;
  }
    const DAYS_SHORT_RU = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];

  function fmtRuDate(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const p = ds.split("-");
    return `${parseInt(p[2], 10)} ${MONTHS_SHORT_RU[parseInt(p[1], 10) - 1] || p[1]}`;
  }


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

  const _origSwitchSetTabV2101 = window.switchSettingsTab;
  window.switchSettingsTab = function(tab) {
    if (typeof _origSwitchSetTabV2101 === "function") {
      _origSwitchSetTabV2101(tab);
    }
    const allTabs = ["general", "reminders", "themes", "vault", "data"];
    allTabs.forEach(k => {
      const btn = document.getElementById("set-tab-" + k);
      const pane = document.getElementById("set-pane-" + k);
      if (btn) btn.classList.toggle("active", k === tab);
      if (pane) pane.style.display = k === tab ? "block" : "none";
    });
    const activePane = document.getElementById("set-pane-" + tab);
    if (activePane) activePane.scrollTop = 0;
    if (tab === "data" && typeof renderSnapshotsList === "function") {
      renderSnapshotsList();
    }
  };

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


  // ---------- 1. TODAY WIDGET VISIBILITY PREFS (SHIFTS, BUDGET, QUOTES, WEEKLY SUMMARY / WEEK TASKS) ----------
  function ensureTodayWidgetsCfg() {
    if (!state) return { shifts: true, budget: true, quotes: true, weekly: true, weeklyMode: "tasks" };
    if (!state.todayWidgets) {
      state.todayWidgets = { shifts: true, budget: true, quotes: true, weekly: true, weeklyMode: "tasks" };
    }
    return state.todayWidgets;
  }

  function applyTodayWidgetToggles() {
    if (!state) return;
    const cfg = ensureTodayWidgetsCfg();
    const finOn = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);

    // Budget widget
    const showBudget = finOn && cfg.budget !== false;
    document.body.classList.toggle("no-finance-mode", !showBudget);
    const bNum = document.getElementById("budget-numbers");
    if (bNum && bNum.parentElement) {
      bNum.parentElement.classList.add("today-budget-col");
      if (bNum.parentElement.parentElement) {
        bNum.parentElement.parentElement.classList.toggle("today-ring-grid-single", !showBudget);
      }
    }

    // Shifts layer & toggle button in calendar
    const showShifts = cfg.shifts !== false;
    const shPill = document.getElementById("cal-layer-shifts");
    if (shPill) shPill.style.display = showShifts ? "inline-flex" : "none";
    if (!showShifts && state.calLayers) {
      state.calLayers.shifts = false;
    }

    // Quotes card
    const qCard = document.getElementById("acc-quotes");
    if (qCard) qCard.style.display = cfg.quotes !== false ? "block" : "none";

    // Weekly summary / tasks card
    const wCard = document.getElementById("acc-weekly");
    if (wCard) wCard.style.display = cfg.weekly !== false ? "block" : "none";
  }

  function injectTodayWidgetsSettings() {
    const pane = document.getElementById("set-pane-general");
    if (!pane || document.getElementById("today-widgets-settings-card")) return;
    const cfg = ensureTodayWidgetsCfg();
    const card = document.createElement("div");
    card.id = "today-widgets-settings-card";
    card.className = "sub-card";
    card.style.marginBottom = "10px";
    card.innerHTML = `
      <div style="font-weight:700; font-size:12.5px; margin-bottom:8px;">Блоки на экране «Сегодня»</div>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:7px; cursor:pointer;">
        <span>Бюджет дня</span>
        <input type="checkbox" id="tw-chk-budget" ${cfg.budget !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:7px; cursor:pointer;">
        <span>Рабочие смены в календаре</span>
        <input type="checkbox" id="tw-chk-shifts" ${cfg.shifts !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:7px; cursor:pointer;">
        <span>Цитата дня</span>
        <input type="checkbox" id="tw-chk-quotes" ${cfg.quotes !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12px; margin-bottom:8px; cursor:pointer;">
        <span>Блок недели (сводка / план на 7 дней)</span>
        <input type="checkbox" id="tw-chk-weekly" ${cfg.weekly !== false ? "checked" : ""} onchange="saveTodayWidgetPrefs()">
      </label>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span style="font-size:11.5px; color:var(--text-muted);">Формат блока недели:</span>
        <select id="tw-sel-weekly-mode" class="select" style="width:auto; margin:0; padding:4px 8px; font-size:11.5px;" onchange="saveTodayWidgetPrefs()">
          <option value="tasks" ${cfg.weeklyMode === "tasks" ? "selected" : ""}>Задачи на 7 дней</option>
          <option value="stats" ${cfg.weeklyMode !== "tasks" ? "selected" : ""}>Сводка баллов</option>
        </select>
      </div>
    `;
    const anchor = document.getElementById("energy-prompt-settings-card");
    if (anchor && anchor.nextSibling) pane.insertBefore(card, anchor.nextSibling);
    else pane.appendChild(card);
  }

  window.saveTodayWidgetPrefs = function() {
    const cfg = ensureTodayWidgetsCfg();
    const b = document.getElementById("tw-chk-budget");
    const s = document.getElementById("tw-chk-shifts");
    const q = document.getElementById("tw-chk-quotes");
    const w = document.getElementById("tw-chk-weekly");
    const wm = document.getElementById("tw-sel-weekly-mode");
    if (b) cfg.budget = !!b.checked;
    if (s) cfg.shifts = !!s.checked;
    if (q) cfg.quotes = !!q.checked;
    if (w) cfg.weekly = !!w.checked;
    if (wm) cfg.weeklyMode = wm.value || "tasks";
    if (state.calLayers) state.calLayers.shifts = cfg.shifts;
    saveState();
    applyTodayWidgetToggles();
    if (typeof renderAll === "function") renderAll();
  };

  // ---------- 2. WEEKLY BLOCK: COMPACT 7-DAY UPCOMING TASKS MODE ----------
  function renderWeeklyUpcomingTasks() {
    const cfg = ensureTodayWidgetsCfg();
    const wCard = document.getElementById("acc-weekly");
    if (!wCard || cfg.weeklyMode !== "tasks") {
      const tEl = wCard?.querySelector(".card-title");
      if (tEl) tEl.textContent = "Сводка за 7 дней";
      return;
    }
    const titleEl = wCard.querySelector(".card-title");
    if (titleEl) titleEl.textContent = "План на неделю";

    const td = todayStr();
    const box = document.getElementById("weekly-stats-box");
    const mini = document.getElementById("weekly-mini-summary");
    if (!box) return;

    let totalUpcoming = 0;
    const rows = [];
    for (let i = 0; i < 7; i++) {
      const ds = addDaysToStr(td, i);
      const dt = new Date(ds + "T12:00:00");
      const dow = dt.getDay();
      const tasks = (state.tasks || []).filter(t => t.date === ds);
      const recs = (state.recurring || []).filter(r => (r.days || []).includes(dow));
      const names = [];
      tasks.forEach(t => names.push((t.done ? "✓ " : "• ") + t.name));
      recs.forEach(r => {
        if (!tasks.some(t => t.recId === r.id || t.name === r.name)) {
          names.push("↻ " + r.name);
        }
      });
      totalUpcoming += names.length;
      const dayLbl = i === 0 ? "Сегодня" : i === 1 ? "Завтра" : `${DAYS_SHORT_RU[dow]}, ${fmtRuDate(ds)}`;
      rows.push(`
        <div class="week-plan-day-row">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:${names.length ? '3px' : '0'};">
            <strong style="font-size:12px; color:${i === 0 ? 'var(--accent-soft)' : 'var(--text-primary)'};">${dayLbl}</strong>
            <span style="font-size:10.5px; color:var(--text-muted);">${names.length ? names.length + ' дел' : 'свободно'}</span>
          </div>
          ${names.length ? `<div style="font-size:11.5px; color:var(--text-muted); line-height:1.4;">${names.map(n => escapeHtml(n)).join(" · ")}</div>` : ""}
        </div>
      `);
    }
    box.innerHTML = rows.join("");
    if (mini) mini.textContent = `На 7 дн.: ${totalUpcoming}`;
  }

  // ---------- 3. REMINDERS ON TODAY SCREEN ----------
  window.toggleTodayRemForm = function() {
    const card = document.getElementById("acc-reminders");
    if (card && card.classList.contains("acc-collapsed")) {
      card.classList.remove("acc-collapsed");
    }
    const f = document.getElementById("today-rem-form");
    if (f) f.style.display = f.style.display === "none" ? "block" : "none";
  };

  window.addReminderFromToday = function() {
    const tEl = document.getElementById("tr-title");
    const fEl = document.getElementById("tr-freq");
    const wEl = document.getElementById("tr-when");
    const title = (tEl?.value || "").trim();
    const freq = fEl?.value || "monthly";
    const when = (wEl?.value || "").trim();
    if (!title || !when) return uiAlert("Укажи текст напоминания и число/дату.");
    if (!Array.isArray(state.reminders)) state.reminders = [];
    state.reminders.push({ id: Date.now(), title, freq, when });
    if (tEl) tEl.value = "";
    if (wEl) wEl.value = "";
    const f = document.getElementById("today-rem-form");
    if (f) f.style.display = "none";
    saveState();
    renderTodayReminders();
    if (typeof renderRemindersList === "function") renderRemindersList();
    showToast("Напоминание добавлено");
  };

  window.renderTodayReminders = function() {
    const list = (state && Array.isArray(state.reminders)) ? state.reminders : [];
    const cnt = document.getElementById("today-rem-count");
    if (cnt) cnt.textContent = list.length;
    const box = document.getElementById("today-reminders-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px;">Напоминаний пока нет. Добавь оплату связи, коммуналку или разовые дела.</div>`;
      return;
    }
    box.innerHTML = list.map(r => {
      const fLbl = r.freq === "monthly" ? `Ежемесячно (${r.when}-е)` : r.freq === "weekly" ? `Еженедельно (день ${r.when})` : `Дата: ${r.when}`;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:12.5px;">${escapeHtml(r.title)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(fLbl)}</div>
          </div>
          <button type="button" class="mini-icon" onclick="deleteReminder(${r.id}); renderTodayReminders();" title="Удалить">✕</button>
        </div>
      `;
    }).join("");
  };


  // ---------- 7. HOOK GLOBAL NAVIGATION, RENDERALL & MODALS ----------
  const _origSyncGlobalNav = window.syncGlobalNavigation;
  if (typeof _origSyncGlobalNav === "function") {
    window.syncGlobalNavigation = function() {
      _origSyncGlobalNav();
      applyTodayWidgetToggles();
    };
  }

  TodayScreen.after(function () {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
    const mp = document.getElementById("mode-pill-btn");
    if (mp && state) {
      const mMap = { survival: "Выживание", normal: "Обычный", turbo: "Турбо" };
      mp.textContent = mMap[state.dayMode] || "Обычный";
    }
  });

  const _origOpenModalV2103 = window.openModal;
  if (typeof _origOpenModalV2103 === "function") {
    window.openModal = function(id) {
      if (id === "modal-settings") injectTodayWidgetsSettings();
      _origOpenModalV2103(id);
    };
  }

  setTimeout(() => {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
  }, 550);

  // ---------- 2. SCROLL TOP ON VIEW SWITCH ----------
  const _origSwitchView = window.switchView;
  window.switchView = function (viewId, navEl) {
    if (typeof _origSwitchView === "function") _origSwitchView(viewId, navEl);
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  // ---------- 3. CLEAN TODAY PLAN HEADER ----------
  function fixTodayPlanHeader() {
    const modeBtn = document.getElementById("mode-pill-btn");
    const focusBtn = document.getElementById("btn-adhd-focus");
    if (!modeBtn || !focusBtn) return;
    const hdr = modeBtn.closest(".card-header");
    if (!hdr || hdr.dataset.v2105Fixed === "1") return;
    hdr.dataset.v2105Fixed = "1";
    const titleEl = hdr.querySelector(".card-title");
    const btns = [...hdr.querySelectorAll("button")].filter((b) => b.id !== "mode-pill-btn");
    hdr.className = "today-plan-hdr";
    hdr.removeAttribute("style");
    const r1 = document.createElement("div");
    r1.className = "today-plan-row1";
    if (titleEl) r1.appendChild(titleEl);
    r1.appendChild(modeBtn);
    const r2 = document.createElement("div");
    r2.className = "today-plan-row2";
    btns.forEach((b) => r2.appendChild(b));
    hdr.innerHTML = "";
    hdr.appendChild(r1);
    hdr.appendChild(r2);
  }

  // ---------- 4. TOTAL POINTS / FARM HIDING & BUDGET WIDGET DECOUPLING ----------
  function isFarmEnabled() {
    return !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.farm === false);
  }

  function scrubPointsUI() {
    const farmOn = isFarmEnabled();
    document.body.classList.toggle("no-farm-mode", !farmOn);
    if (!farmOn) {
      document.querySelectorAll("#today-list span, #single-focus-pane div, #calendar-day-detail .tag-pill, #recurring-list span, #doctors-list span, #bl-pane-list div, #bl-pane-energy div, #gram-catalog-view button").forEach((el) => {
        const txt = (el.textContent || "").trim();
        if (/^[+\-−]?\s*\d+(?:[.,]\d+)?\s*б\.?$/.test(txt) || /^\(\+\d+(?:[.,]\d+)?\s*б\.\)$/.test(txt)) {
          el.classList.add("pts-hide-when-no-farm");
        }
      });
      const savLine = document.getElementById("savings-progress-txt")?.parentElement;
      if (savLine) savLine.classList.add("pts-hide-when-no-farm");
      const avgLbl = document.getElementById("steps-avg-label");
      if (avgLbl && avgLbl.textContent.includes("б.")) {
        avgLbl.textContent = avgLbl.textContent.replace(/\s*·\s*15 б\. за 10 000.*$/, "");
      }
      const bonusInp = document.getElementById("set-daily-bonus")?.parentElement;
      if (bonusInp) bonusInp.classList.add("pts-hide-when-no-farm");
    }

    // Separate Finance module toggle from Today budget widget toggle
    const finOn = !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const budgetWidgetOn = !(state && state.todayWidgets && state.todayWidgets.budget === false);
    document.body.classList.toggle("no-finance-mode", !finOn);
    document.body.classList.toggle("no-budget-widget", !(finOn && budgetWidgetOn));
  }


  // ---------- 10. PROFILE SETTINGS GEAR BLOCK (BOTTOM OF PROFILE) ----------
  function injectSettingsGearInProfile() {
    const pane = document.getElementById("set-pane-general");
    if (!pane || document.getElementById("v2105-settings-gear")) return;
    const farmOn = isFarmEnabled();
    const card = document.createElement("div");
    card.id = "v2105-settings-gear";
    card.className = "sub-card settings-gear-card";
    card.innerHTML = `
      <div style="display:flex; align-items:center; gap:7px; font-weight:800; font-size:13.5px; margin-bottom:10px;">
        <span>⚙ Настройки и разделы</span>
      </div>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; margin-bottom:10px; cursor:pointer;">
        <span>Система баллов и вкладка «Фарм»</span>
        <input type="checkbox" id="v2105-chk-farm" ${farmOn ? "checked" : ""} onchange="toggleFarmModuleTotal(this.checked)">
      </label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('modal-settings'); openSectionConfig('all');">Вкладки и модули</button>
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('modal-settings'); openOnboardingWizard(true);">Анкета разделов</button>
      </div>
    `;
    pane.appendChild(card);

    // Fix broken v210 button if present
    const brokenObBtn = document.getElementById("btn-reopen-onboarding-v210");
    if (brokenObBtn) {
      brokenObBtn.onclick = () => {
        closeModal("modal-settings");
        if (typeof openOnboardingWizard === "function") openOnboardingWizard(true);
      };
    }
  }

  window.toggleFarmModuleTotal = function (on) {
    if (!state.sectionConfig) state.sectionConfig = {};
    if (!state.sectionConfig.nav) state.sectionConfig.nav = {};
    state.sectionConfig.nav.farm = !!on;
    saveState();
    if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
    if (typeof renderAll === "function") renderAll();
    scrubPointsUI();
    showToast(on ? "Баллы и Фарм включены" : "Баллы скрыты везде (вернуть можно в Настройках)");
  };



  // ---------- ИНТЕГРАЦИЯ НАСТРОЕК, ФИНАНСОВ, МОДАЛОК И ЗАПУСКА ----------
  const _origSaveSettingsUx = window.saveSettings;
  window.saveSettings = function () {
    const dobEl = document.getElementById("prof-dob");
    if (dobEl && dobEl.value && typeof window.calcAgeFromDob === "function") {
      state.profile.dob = dobEl.value;
      state.profile.age = window.calcAgeFromDob(dobEl.value, state.profile.age);
    }
    if (typeof _origSaveSettingsUx === "function") _origSaveSettingsUx();
    if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
    scrubPointsUI();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  };

  if (window.TodayScreen && typeof TodayScreen.after === "function") {
    TodayScreen.after(function () {
      fixTodayPlanHeader();
      scrubPointsUI();
    });
  }

  const _origRenderFinanceUx = window.renderFinance;
  window.renderFinance = function () {
    if (typeof _origRenderFinanceUx === "function") _origRenderFinanceUx();
    const chartBox = document.getElementById("fin-chart-bars");
    if (chartBox && typeof curSym === "function" && curSym() !== "₽") {
      chartBox.innerHTML = chartBox.innerHTML.replace(/₽/g, curSym());
    }
    scrubPointsUI();
  };

  const _origOpenModalUx = window.openModal;
  window.openModal = function (id) {
    if (id === "modal-settings") {
      if (typeof window.injectDobInProfile === "function") window.injectDobInProfile();
      injectSettingsGearInProfile();
    } else if (id === "modal-compass-item") {
      if (typeof window.upgradeOrientirModal === "function") window.upgradeOrientirModal();
    } else if (id === "modal-butler-chat") {
      if (typeof window.enhanceHelperChatModal === "function") window.enhanceHelperChatModal();
    }
    if (typeof _origOpenModalUx === "function") _origOpenModalUx(id);
    scrubPointsUI();
  };

  window.isFarmEnabled = isFarmEnabled;
  window.scrubPointsUI = scrubPointsUI;
  window.syncModuleVisibilityV2102 = syncModuleVisibilityV2102;
  window.updateTodayDateBadge = updateTodayDateBadge;
  window.injectEnergySettingsInProfile = injectEnergySettingsInProfile;

  function initUxEnhancements() {
    fixTodayPlanHeader();
    if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
    scrubPointsUI();
    syncModuleVisibilityV2102();
    updateTodayDateBadge();
    if (typeof window.enhanceSummaryCalendarV2102 === "function") window.enhanceSummaryCalendarV2102();
    setTimeout(() => {
      if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    }, 2500);
    if (window.Persist && typeof Persist.afterSave === "function") {
      let _notifTimer = null;
      Persist.afterSave(function () {
        clearTimeout(_notifTimer);
        _notifTimer = setTimeout(() => {
          if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
        }, 1500);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initUxEnhancements);
  } else {
    setTimeout(initUxEnhancements, 450);
  }

})();
