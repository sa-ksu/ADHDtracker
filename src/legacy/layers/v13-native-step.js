/**
 * Счёт шагов через свой Java-плагин NativeStep, без стороннего педометра.
 */
// ===== EXTRACTED: v13-native-step-patch =====
// ==================== 27. V13: DIRECT JAVA NATIVE STEP COUNTER PLUGIN (NO 3RD-PARTY PEDOMETER) ====================
(function() {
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

  const _origRenderPedModalV13 = window.renderPedometerModal;
  window.renderPedometerModal = function() {
    if (typeof _origRenderPedModalV13 === "function") _origRenderPedModalV13();
    renderNativeDiag();
  };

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
