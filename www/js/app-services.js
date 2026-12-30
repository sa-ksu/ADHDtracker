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
  const sensorState = {
    permGranted: null,
    listening: false,
    lastRaw: null
  };

  function getNativeStep() {
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeStep) {
      return window.Capacitor.Plugins.NativeStep;
    }
    return null;
  }

  function applyDirectSteps(rawCount, sensorType) {
    if (typeof rawCount !== "number" || isNaN(rawCount) || rawCount < 0) return;
    sensorState.lastRaw = rawCount;
    if (!state || !state.body) return;
    const td = todayStr();

    if (state.body.pedPaused) {
      state.body.pedLastRaw = rawCount;
      return;
    }

    if (state.body.pedBaseDate !== td) {
      if (!state.body.stepsLog) state.body.stepsLog = {};
      if (!state.stepsHistory) state.stepsHistory = {};
      if (state.body.stepsDate && state.body.stepsDate !== td) {
        const prevDate = state.body.stepsDate;
        const prevSteps = state.body.steps || 0;
        if (prevSteps > 0) {
          state.body.stepsLog[prevDate] = Math.max(state.body.stepsLog[prevDate] || 0, prevSteps);
          state.stepsHistory[prevDate] = Math.max(state.stepsHistory[prevDate] || 0, prevSteps);
        }
        state.body.steps = 0;
        state.body.stepsPtsClaimed = 0;
        state.body.stepsDate = td;
        state.body.pedDayOffset = 0;
      } else {
        state.body.stepsDate = td;
        state.body.pedDayOffset = state.body.steps || 0;
      }
      state.body.pedBaseDate = td;
      state.body.pedBaseRaw = rawCount;
      state.body.pedLastRaw = rawCount;
      saveState();
      if (typeof renderBody === "function") renderBody();
      if (document.getElementById("modal-pedometer")?.classList.contains("show")) {
        renderPedometerModal();
      }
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
      if (!state.stepsHistory) state.stepsHistory = {};
      state.body.stepsLog[td] = computedToday;
      state.stepsHistory[td] = computedToday;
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
  }

  window.syncNativeSteps = async function(interactive = false) {
    const ns = getNativeStep();
    if (!ns) return;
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
        sensorState.permGranted = !!st.permissionGranted;
        sensorState.listening = !!st.listening;
        if (typeof st.steps === "number" && st.steps > 0) {
          applyDirectSteps(st.steps, st.sensorType);
        }
      }
      if (interactive || (sensorState.permGranted && !sensorState.listening)) {
        const res = await ns.start();
        if (res) {
          sensorState.permGranted = !!res.permissionGranted;
          sensorState.listening = !!res.started;
          if (typeof res.steps === "number" && res.steps > 0) {
            applyDirectSteps(res.steps, res.sensorType);
          }
        }
      }
    } catch (e) {}
  };

  window.restartPedometerSensor = async function() {
    await window.syncNativeSteps(true);
    showToast(sensorState.listening ? "Шагомер Android запущен" : "Разрешите доступ к физической активности в настройках телефона");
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
    if (sub) sub.textContent = paused ? "Тряска и поездки в машине игнорируются" : "Приостановите подсчёт в транспорте";
    if (mBtn) mBtn.textContent = paused ? "Включить" : "Пауза";
  }

  window.togglePedometerPause = function() {
    if (!state || !state.body) return;
    state.body.pedPaused = !state.body.pedPaused;
    if (!state.body.pedPaused && typeof sensorState.lastRaw === "number") {
      // Resuming: anchor baseline to current raw hardware count so steps accumulated during pause are NOT added!
      state.body.pedBaseDate = todayStr();
      state.body.pedBaseRaw = sensorState.lastRaw;
      state.body.pedLastRaw = sensorState.lastRaw;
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
    if (state && state.body && state.body.stepsDate && state.body.stepsDate !== todayStr() && typeof checkNewDayRollover === "function") {
      checkNewDayRollover();
      saveState();
    }
    window._pedSelectedDate = todayStr();
    const dEl = document.getElementById("ped-man-date");
    const vEl = document.getElementById("ped-man-val");
    if (dEl) dEl.value = todayStr();
    if (vEl) vEl.value = "";
    renderPedometerModal();
    openModal("modal-pedometer");
    if (!sensorState.listening) window.syncNativeSteps(true);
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
    if (typeof window.enhancePedometerClickableChart === "function") window.enhancePedometerClickableChart();
  };

  window.applyManualSteps = function(mode) {
    const ds = document.getElementById("ped-man-date")?.value || todayStr();
    const val = parseInt(document.getElementById("ped-man-val")?.value, 10);
    if (isNaN(val) || val < 0) return uiAlert("Введите корректное число шагов.");
    if (!state.body.stepsLog) state.body.stepsLog = {};
    const prev = ds === todayStr() ? (state.body.steps || 0) : (state.body.stepsLog[ds] || 0);
    const next = mode === "add" ? prev + val : val;
    if (!state.stepsHistory) state.stepsHistory = {};
    state.body.stepsLog[ds] = next;
    state.stepsHistory[ds] = next;
    if (ds === todayStr()) {
      state.body.steps = next;
      state.body.stepsDate = ds;
      state.body.pedDayOffset = next;
      if (typeof sensorState.lastRaw === "number") {
        state.body.pedBaseDate = ds;
        state.body.pedBaseRaw = sensorState.lastRaw;
        state.body.pedLastRaw = sensorState.lastRaw;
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
    if (avgLbl) avgLbl.textContent = isFarmModeOn() ? `Среднее за 7 дн.: ${avg7.toLocaleString("ru-RU")} шаг. · 15 б. за 10 000` : `Среднее за 7 дн.: ${avg7.toLocaleString("ru-RU")} шаг.`;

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


  window.onAfterRenderBodyPedometer = function() {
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
  window._pedSelectedDate = null;

  window.selectPedometerDay = function(ds) {
    window._pedSelectedDate = ds;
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

  window.enhancePedometerClickableChart = function() {
    if (!state || !state.body) return;
    const td = todayStr();
    if (!window._pedSelectedDate) window._pedSelectedDate = td;

    const log = state.body.stepsLog || {};
    const legacy = state.stepsHistory || {};
    const todaySteps = state.body.stepsDate === td ? (state.body.steps || 0) : (log[td] || 0);

    function getStepsForDate(ds) {
      if (ds === td) return Math.max(todaySteps, log[ds] || 0);
      if (typeof log[ds] === "number") return log[ds];
      if (typeof legacy[ds] === "number") return legacy[ds];
      return 0;
    }

    const selSteps = getStepsForDate(window._pedSelectedDate);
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
      if (lbl) lbl.textContent = `Шагов (${formatShortRuDate(window._pedSelectedDate)})`;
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
        const isSel = it.ds === window._pedSelectedDate;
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
 * Облачная синхронизация через Supabase (автоматическая двусторонняя синхронизация между устройствами),
 * проверка обновлений и единая точка старта приложения (bootstrapApp).
 */
(function() {
  const APP_VERSION = "2.13.6";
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
  let isSyncInFlight = false;
  let lastKnownCloudTs = 0;
  let lastAutoPullCheckAt = 0;
  let realtimeChannel = null;
  let autoSyncBound = false;

  // ---------- 1. SUPABASE INIT (SINGLE SHARED INSTANCE) ----------
  function initSupabaseClient() {
    if (sbClient) return sbClient;
    if (window.__t2000Supabase) {
      sbClient = window.__t2000Supabase;
      return sbClient;
    }
    if (window.supabase && typeof window.supabase.createClient === "function") {
      sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: window.localStorage
        }
      });
      window.__t2000Supabase = sbClient;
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
      if (statusEl) statusEl.textContent = statusMsg || "Автосинхронизация активна";
      if (syncBtn) syncBtn.style.display = "inline-flex";
      actBtn.textContent = "Выйти";
      actBtn.className = "btn btn-ghost btn-pill";
      actBtn.onclick = signOutCloud;
    } else {
      emailEl.textContent = "Аккаунт не подключён";
      if (statusEl) statusEl.textContent = statusMsg || "Войдите, чтобы синхронизировать данные между устройствами";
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
      ? "Войдите по почте и паролю, чтобы восстановить и синхронизировать данные на всех устройствах."
      : "Создайте личный аккаунт — текущие локальные данные автоматически перенесутся в облако.";
  };

  function showAuthError(msg) {
    const err = document.getElementById("auth-error-box");
    if (err) { err.textContent = msg; err.style.display = "block"; }
  }

  window.submitAuthForm = async function() {
    const sb = initSupabaseClient();
    if (!sb) return showAuthError("Нет подключения к облачному модулю (проверьте интернет).");
    const email = (document.getElementById("auth-email")?.value || "").trim().toLowerCase();
    const password = (document.getElementById("auth-password")?.value || "");
    if (!email || !email.includes("@")) return showAuthError("Введите корректный Email.");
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
        const msg = typeof window.translateAuthError === "function"
          ? window.translateAuthError(res.error.message)
          : (res.error.message || "Ошибка входа.");
        showAuthError(msg);
      } else if (res.data && res.data.user) {
        sbUser = res.data.user;
        lastKnownCloudTs = 0;
        closeModal("modal-auth");
        updateCloudAccountUI("Синхронизация...");
        await syncCloudOnLogin(false);
        subscribeRealtimeSync();
        showToast(authMode === "register" ? "Аккаунт создан и синхронизирован" : "Вход выполнен");
      } else {
        showAuthError("Проверьте почту для подтверждения или попробуйте войти.");
      }
    } catch (e) {
      showAuthError("Ошибка сети. Проверьте подключение к интернету.");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = oldTxt; }
    }
  };


  window.signOutCloud = async function() {
    if (!await uiConfirm("Выйти из облачного аккаунта на этом устройстве? Локальная копия останется в памяти.")) return;
    unsubscribeRealtimeSync();
    const sb = initSupabaseClient();
    if (sb) await sb.auth.signOut();
    sbUser = null;
    lastKnownCloudTs = 0;
    updateCloudAccountUI();
    showToast("Выход из аккаунта выполнен");
  };

  window.isCloudLoggedIn = function() {
    return !!(sbUser && sbClient);
  };

  window.resetCloudForPersonalWipe = async function(cleanState, wipeCloudToo) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
    unsubscribeRealtimeSync();
    const sb = initSupabaseClient();
    if (wipeCloudToo && sb && sbUser) {
      isApplyingCloudState = true;
      try {
        const nowMs = Math.max(Date.now(), lastKnownCloudTs + 1);
        const payload = SyncPolicy.sanitizeCloudPayload(cleanState, nowMs);
        await sb.from("user_states").upsert({
          user_id: sbUser.id,
          email: sbUser.email || "",
          state: payload,
          updated_at: new Date(nowMs).toISOString()
        }, { onConflict: "user_id" });
      } catch (e) {} finally {
        isApplyingCloudState = false;
      }
    }
    if (sb) {
      try { await sb.auth.signOut(); } catch (e) {}
    }
    sbUser = null;
    lastKnownCloudTs = 0;
    updateCloudAccountUI();
  };

  function hasMeaningfulLocalData() {
    return SyncPolicy.hasMeaningfulLocalData(state);
  }

  function buildCloudStatePayload(ts) {
    return SyncPolicy.sanitizeCloudPayload(state, ts);
  }

  function applyMergedOrPulledState(nextState, cloudTs, isPullOnly) {
    isApplyingCloudState = true;
    try {
      const localBooks = Array.isArray(state.readerBooks) ? state.readerBooks : [];
      const localMedFiles = Array.isArray(state.medicalFiles) ? state.medicalFiles : [];
      state = mergeWithDefaults(nextState);
      if (localBooks.length && (!Array.isArray(state.readerBooks) || !state.readerBooks.length)) {
        state.readerBooks = localBooks;
      }
      if (localMedFiles.length && (!Array.isArray(state.medicalFiles) || !state.medicalFiles.length)) {
        state.medicalFiles = localMedFiles;
      }
      if (cloudTs > 0) {
        state._updatedAt = isPullOnly ? cloudTs : Math.max(state._updatedAt || 0, cloudTs);
        lastKnownCloudTs = Math.max(lastKnownCloudTs, cloudTs);
      }
      applyTheme(state.theme);
      saveState();
      renderAll();
    } finally {
      isApplyingCloudState = false;
    }
  }

  async function pushStateToCloud(silent = true, skipPreCheck = false) {
    if (!sbUser || !sbClient || isApplyingCloudState) return;
    if (isSyncInFlight && !skipPreCheck) return;

    const ownLock = !isSyncInFlight;
    if (ownLock) isSyncInFlight = true;
    try {
      // Перед отправкой проверяем, не обновило ли облако другое устройство
      if (!skipPreCheck && lastKnownCloudTs > 0) {
        try {
          const { data: head } = await sbClient
            .from("user_states")
            .select("updated_at")
            .eq("user_id", sbUser.id)
            .maybeSingle();
          const remoteTs = head && head.updated_at ? new Date(head.updated_at).getTime() : 0;
          if (remoteTs > lastKnownCloudTs) {
            await syncCloudOnLogin(true, true);
            return;
          }
        } catch (e) {}
      }

      const nowMs = Math.max(Date.now(), lastKnownCloudTs + 1);
      const nowIso = new Date(nowMs).toISOString();
      const payload = buildCloudStatePayload(nowMs);
      const { error } = await sbClient.from("user_states").upsert({
        user_id: sbUser.id,
        email: sbUser.email || "",
        state: payload,
        updated_at: nowIso
      }, { onConflict: "user_id" });

      if (!error) {
        lastKnownCloudTs = nowMs;
        if (state) state._updatedAt = nowMs;
        updateCloudAccountUI("Синхронизировано: " + new Date(nowMs).toLocaleTimeString().slice(0, 5));
        if (!silent) showToast("Данные синхронизированы с облаком");
      } else {
        const msg = (error.message || "").toLowerCase().includes("jwt")
          ? "Сессия истекла — войдите заново"
          : ("Ошибка записи: " + (error.message || error.code || "сбой"));
        updateCloudAccountUI(msg);
        if (!silent) showToast(msg);
      }
    } catch (e) {
      const em = (e && e.message) ? e.message : "нет сети";
      updateCloudAccountUI("Нет связи с облаком: " + em);
      if (!silent) showToast("Нет связи с облаком: " + em);
    } finally {
      if (ownLock) isSyncInFlight = false;
    }
  }

  async function syncCloudOnLogin(silent = true, holdLock = false) {
    if (!sbUser || !sbClient) return;
    if (isSyncInFlight && !holdLock) return;

    const ownLock = !holdLock;
    if (ownLock) isSyncInFlight = true;
    try {
      const { data, error } = await sbClient
        .from("user_states")
        .select("state, updated_at")
        .eq("user_id", sbUser.id)
        .maybeSingle();
      if (error) {
        updateCloudAccountUI("Ошибка облака: " + (error.message || error.code || "нет ответа"));
        return;
      }
      if (!data || !data.state) {
        await pushStateToCloud(true, true);
        if (hasMeaningfulLocalData()) updateCloudAccountUI("Локальные данные перенесены в облако");
        return;
      }

      const cloudTs = data.updated_at ? new Date(data.updated_at).getTime() : 0;
      const localTs = (state && state._updatedAt) || 0;

      // Если облако не менялось с нашей последней синхронизации и локальных новых правок нет — ничего не делаем
      if (silent && lastKnownCloudTs > 0 && cloudTs <= lastKnownCloudTs && localTs <= lastKnownCloudTs) {
        return;
      }

      const cloudDecision = SyncPolicy.decide({
        cloudHasState: true,
        cloudTs: cloudTs,
        localTs: localTs,
        localHasData: hasMeaningfulLocalData()
      });

      if (cloudDecision === "pull") {
        applyMergedOrPulledState(data.state, cloudTs, true);
        updateCloudAccountUI("Загружено из облака: " + new Date().toLocaleTimeString().slice(0, 5));
      } else if (cloudDecision === "merge") {
        const prevKnownCloudTs = lastKnownCloudTs;
        const merged = SyncPolicy.mergeStates(state, data.state, localTs, cloudTs);
        let mergedDiffersFromCloud = false;
        try {
          const remoteSnap = JSON.stringify(SyncPolicy.sanitizeCloudPayload(data.state, 0));
          const mergedSnap = JSON.stringify(SyncPolicy.sanitizeCloudPayload(merged, 0));
          mergedDiffersFromCloud = remoteSnap !== mergedSnap;
        } catch (e) {
          mergedDiffersFromCloud = localTs > prevKnownCloudTs;
        }
        applyMergedOrPulledState(merged, cloudTs, false);
        // Если после склейки итог отличается от облака (включая офлайн-правки) — сразу отправляем обратно
        if (mergedDiffersFromCloud || localTs > prevKnownCloudTs || localTs > cloudTs) {
          await pushStateToCloud(true, true);
        } else {
          lastKnownCloudTs = Math.max(lastKnownCloudTs, cloudTs);
          updateCloudAccountUI("Синхронизировано: " + new Date().toLocaleTimeString().slice(0, 5));
        }
      } else {
        await pushStateToCloud(true, true);
      }
    } catch (e) {
      if (!silent) updateCloudAccountUI("Нет связи с облаком: " + ((e && e.message) || "проверьте сеть"));
    } finally {
      if (ownLock) isSyncInFlight = false;
    }
  }

  // Лёгкая фоновая проверка: сначала читаем только updated_at, и только если другое устройство сохранило новее — тянем state
  async function checkAndPullRemoteChanges(force = false) {
    if (!sbUser || !sbClient || isApplyingCloudState || isSyncInFlight) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const now = Date.now();
    if (!force && now - lastAutoPullCheckAt < 4000) return;
    lastAutoPullCheckAt = now;

    try {
      const { data: head, error } = await sbClient
        .from("user_states")
        .select("updated_at")
        .eq("user_id", sbUser.id)
        .maybeSingle();
      if (error || !head || !head.updated_at) return;
      const remoteTs = new Date(head.updated_at).getTime();
      if (remoteTs > lastKnownCloudTs) {
        await syncCloudOnLogin(true);
      } else if (state && (state._updatedAt || 0) > lastKnownCloudTs) {
        // Если локально были офлайн-правки, которые ещё не ушли — доотправляем
        await pushStateToCloud(true);
      }
    } catch (e) {}
  }

  function unsubscribeRealtimeSync() {
    if (realtimeChannel && sbClient) {
      try { sbClient.removeChannel(realtimeChannel); } catch (e) {}
    }
    realtimeChannel = null;
  }

  function subscribeRealtimeSync() {
    unsubscribeRealtimeSync();
    if (!sbClient || !sbUser || typeof sbClient.channel !== "function") return;
    try {
      realtimeChannel = sbClient
        .channel("t2000_user_state_" + sbUser.id)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "user_states", filter: "user_id=eq." + sbUser.id },
          (payload) => {
            const newRow = payload && payload.new;
            const remoteTs = newRow && newRow.updated_at ? new Date(newRow.updated_at).getTime() : 0;
            if (!remoteTs || remoteTs > lastKnownCloudTs) {
              checkAndPullRemoteChanges(true);
            }
          }
        )
        .subscribe();
    } catch (e) {}
  }

  function bindAutoSyncLifecycle() {
    if (autoSyncBound) return;
    autoSyncBound = true;

    // 1. Возврат во вкладку / сворачивание
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        checkAndPullRemoteChanges(false);
      } else if (cloudSyncTimer) {
        clearTimeout(cloudSyncTimer);
        cloudSyncTimer = null;
        pushStateToCloud(true);
      }
    });

    // 2. Фокус окна и восстановление сети
    window.addEventListener("focus", () => checkAndPullRemoteChanges(false));
    window.addEventListener("online", () => checkAndPullRemoteChanges(true));
    window.addEventListener("pagehide", () => {
      if (cloudSyncTimer) {
        clearTimeout(cloudSyncTimer);
        cloudSyncTimer = null;
        pushStateToCloud(true);
      }
    });

    // 3. Нативный возврат из фона в Android (Capacitor App plugin)
    try {
      const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (CapApp && typeof CapApp.addListener === "function") {
        CapApp.addListener("appStateChange", (st) => {
          if (st && st.isActive) {
            checkAndPullRemoteChanges(true);
          } else if (cloudSyncTimer) {
            clearTimeout(cloudSyncTimer);
            cloudSyncTimer = null;
            pushStateToCloud(true);
          }
        });
      }
    } catch (e) {}

    // 4. Фоновый лёгкий опрос каждые 20 секунд, пока приложение открыто
    setInterval(() => {
      if (document.visibilityState === "visible") {
        checkAndPullRemoteChanges(false);
      }
    }, 20000);
  }

  window.syncCloudNow = async function(manual = false) {
    if (!sbUser) return openAuthModal("login");
    await syncCloudOnLogin(!manual);
    if (manual) await pushStateToCloud(false);
  };

  // Метка времени и автоматическая отправка при каждом изменении
  Persist.beforeSave(function () {
    if (state && !isApplyingCloudState && !window.__t2000Booting) {
      state._updatedAt = Math.max(Date.now(), lastKnownCloudTs + 1);
    }
  });
  Persist.afterSave(function () {
    if (sbUser && !isApplyingCloudState && !window.__t2000Booting) {
      clearTimeout(cloudSyncTimer);
      cloudSyncTimer = setTimeout(() => {
        cloudSyncTimer = null;
        pushStateToCloud(true);
      }, 1500);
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

  const UPD_CHECK_KEY = "t2000_last_upd_check_ts";
  const DAY_MS = 24 * 60 * 60 * 1000;

  function syncHeaderUpdateBtn() {
    const banner = document.getElementById("app-update-banner");
    const link = document.getElementById("upd-banner-link");
    const hdrBtn = document.getElementById("header-update-btn");
    if (hdrBtn && banner && banner.classList.contains("show")) {
      if (link && link.href) hdrBtn.href = link.href;
      hdrBtn.classList.add("show");
    }
  }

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

  window.checkForAppUpdate = async function(manual = false) {
    try { localStorage.setItem(UPD_CHECK_KEY, String(Date.now())); } catch (e) {}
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
          window._hasAppUpdateAvailable = true;
          syncHeaderUpdateBtn();
          if (typeof updateBackupStatusUI === "function") updateBackupStatusUI();
          if (statusEl) statusEl.innerHTML = `Доступна v${escapeHtml(info.version)} — <a href="${escapeHtml(dlUrl)}" target="_blank" rel="noopener" style="color:var(--accent-soft); font-weight:700; display:inline-flex; align-items:center; gap:5px;"><span>Скачать APK</span><span class="inline-alert-dot" style="display:inline-block;"></span></a>`;
          try {
            if (localStorage.getItem("t2000_notified_ver") !== info.version) {
              localStorage.setItem("t2000_notified_ver", info.version);
              const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
              if (LN) {
                const perm = await LN.checkPermissions();
                if (perm && perm.display === "granted") {
                  await LN.schedule({ notifications: [{ id: 9899, title: "Доступно обновление Трекер2000", body: `Вышла версия v${info.version}. Откройте Профиль для загрузки APK.`, smallIcon: "ic_stat_cat", schedule: { at: new Date(Date.now() + 2500) } }] });
                }
              }
            }
          } catch (e) {}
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
      showToast("Не удалось проверить обновления — проверьте интернет");
    }
  };

  // ---------- 3. ЕДИНАЯ ИНИЦИАЛИЗАЦИЯ ПРИЛОЖЕНИЯ ----------
  window.setBootProgress = function(pct) {
    const bar = document.getElementById("boot-progress-fill");
    const cat = document.getElementById("boot-cat-runner");
    const clamped = Math.max(0, Math.min(100, pct));
    if (bar) bar.style.width = clamped + "%";
    if (cat) cat.style.left = clamped + "%";
  };

  window.hideBootLoader = function() {
    const el = document.getElementById("boot-loader");
    if (!el || el.dataset.hidden === "1") return;
    el.dataset.hidden = "1";
    window.setBootProgress(100);
    setTimeout(() => {
      el.classList.add("fade-out");
      setTimeout(() => { el.style.display = "none"; }, 220);
    }, 120);
  };

  window.bootstrapApp = async function() {
    window.__t2000Booting = true;
    window.setBootProgress(22);
    try {
      if (typeof bootstrapBaseApp === "function") await bootstrapBaseApp();
      window.setBootProgress(78);
      if (typeof window.initThemeEngineOnBoot === "function") window.initThemeEngineOnBoot();
      if (typeof window.applyCalorieVisibility === "function") window.applyCalorieVisibility();
      if (typeof window.syncMaleCycleVisibility === "function") window.syncMaleCycleVisibility();
      if (typeof window.ensureSalaryRules === "function") window.ensureSalaryRules();
      window.setBootProgress(96);
    } finally {
      window.__t2000Booting = false;
      window.hideBootLoader();
    }

    bindAutoSyncLifecycle();

    const sb = initSupabaseClient();
    if (sb) {
      try {
        const { data } = await sb.auth.getSession();
        if (data && data.session && data.session.user) {
          sbUser = data.session.user;
          updateCloudAccountUI("Подключено");
          await syncCloudOnLogin(true);
          subscribeRealtimeSync();
          if (state && !state.onboardingCompleted) {
            state.onboardingCompleted = true;
            saveState();
          }
          closeModal("modal-onboarding");
        } else {
          updateCloudAccountUI();
          if (!state.onboardingCompleted && !hasMeaningfulLocalData() && !sessionStorage.getItem("t2000_auth_prompted")) {
            sessionStorage.setItem("t2000_auth_prompted", "1");
            setTimeout(() => { openAuthModal("login"); }, 450);
          }
        }
        sb.auth.onAuthStateChange((event, session) => {
          const prevId = sbUser && sbUser.id;
          sbUser = session && session.user ? session.user : null;
          updateCloudAccountUI();
          if (sbUser && (sbUser.id !== prevId || event === "SIGNED_IN" || event === "USER_UPDATED" || event === "PASSWORD_RECOVERY")) {
            lastKnownCloudTs = 0;
            subscribeRealtimeSync();
            syncCloudOnLogin(true);
          } else if (!sbUser) {
            unsubscribeRealtimeSync();
          }
        });
      } catch (e) {
        updateCloudAccountUI("Офлайн-режим");
      }
    }

    if (state && !state.onboardingCompleted && (sbUser || hasMeaningfulLocalData())) {
      state.onboardingCompleted = true;
      saveState();
    }

    setTimeout(() => {
      if (!state.onboardingCompleted && !sbUser && !hasMeaningfulLocalData()) {
        const obEl = document.getElementById("modal-onboarding");
        if (obEl && !obEl.classList.contains("show")) openOnboardingWizard(false);
      } else {
        if (typeof window.checkPartnerPhaseTransition === "function" && !window.checkPartnerPhaseTransition()) {
          if (typeof window.triggerButlerEvent === "function") window.triggerButlerEvent("greet_auto");
        }
      }
    }, 600);

    checkForAppUpdate(false);
  };
})();

// ==================== V2.10.4: AUTH PASSWORD EYE + DEEP-LINK PASSWORD RESET ====================
(function () {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const DEEP_LINK_RESET = "tracker2000://reset-password";

  let authSb = null;
  function getAuthSb() {
    if (window.__t2000Supabase) return window.__t2000Supabase;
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
      window.__t2000Supabase = authSb;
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
    if (m.includes("email not confirmed")) return "Электронная почта не подтверждена. Проверьте входящие сообщения.";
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
        if (typeof window.syncCloudNow === "function") {
          await window.syncCloudNow(false);
        }
        if (typeof showToast === "function") showToast("Пароль обновлён, данные синхронизированы");
      }
    } catch (e) {
      showErr("Ошибка сети. Проверьте подключение и повторите попытку.");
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
    const emailInput = (document.getElementById("auth-email")?.value || "").trim().toLowerCase();
    const email = emailInput || (await uiPrompt("Введите адрес электронной почты аккаунта:", "", "Восстановление пароля"));
    if (!email || !email.includes("@")) return uiAlert("Введите корректный адрес электронной почты.");

    const redirectTo = isNativeApp()
      ? DEEP_LINK_RESET
      : window.location.origin + window.location.pathname;

    try {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
      if (error) return uiAlert(translateAuthError(error.message));
      uiAlert(
        "Письмо отправлено на " +
          email +
          ". Откройте письмо на устройстве и перейдите по ссылке для смены пароля. При отсутствии письма проверьте папку «Спам»."
      );
    } catch (e) {
      uiAlert("Не удалось отправить письмо. Проверьте подключение к сети.");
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
        if (!error) { if (typeof window.syncCloudNow === "function") window.syncCloudNow(false); window.openNewPasswordModal(); }
        else uiAlert(translateAuthError(error.message));
      } else if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (!error) { if (typeof window.syncCloudNow === "function") window.syncCloudNow(false); window.openNewPasswordModal(); }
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
          <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:12px;">Введите мастер-пароль для расшифровки данных сейфа.</div>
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
    if (!pass) return uiAlert("Введите мастер-пароль.");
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

  window.syncVaultEncryptionIfUnlocked = async function() {
    if (isVaultEncrypted() && _vaultUnlocked) {
      await reEncryptInMemoryVault();
      saveState();
    }
  };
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
    if (typeof window.ensureReaderCategoryFolders === "function") window.ensureReaderCategoryFolders();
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
      if (typeof window.onBookFileLoadedForeignMeta === "function") window.onBookFileLoadedForeignMeta(newBook);
      else if (typeof renderReaderLibrary === "function") renderReaderLibrary();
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
  window.ensureReaderCategoryFolders = ensureReaderCategoryFolders;
  window.enhanceReaderLibraryForeignUI = function() {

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
        htmlOut += `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px; margin-bottom:10px;">Пока нет книг под выбранный фильтр. Нажмите «+ Загрузить файл» выше — в книгах с этой полки работает перевод по нажатию на слово и озвучка.</div>`;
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
  window.enhanceReaderBookDetailForeignUI = function() {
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

  window.onBookFileLoadedForeignMeta = function(added) {
    if (!added) return;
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

  window.pushReaderPageStack = function() {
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
    if (wsBox) wsBox.classList.toggle("scroll-mode", readerFlowMode === "scroll");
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
    const fsTitle = document.getElementById("rdr-fs-topbar-title");
    if (fsTitle) fsTitle.textContent = `${b.title || "Книга"} · ${ch.title || ""}`;
    const fsPct = document.getElementById("rdr-fs-topbar-pct");
    if (fsPct) fsPct.textContent = pct + "%";
    if (typeof applyActiveReaderTheme === "function") applyActiveReaderTheme();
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

  window.restoreReaderTimerFromState = restoreReaderTimerFromState;
  setTimeout(restoreReaderTimerFromState, 400);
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

  // ---------- 1. CYCLE CALENDAR: PHASE COLORS + INTERACTIVE HERO ----------
  window.enhanceCycleCalendarHero = function() {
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
      if (info.isPeriod || info.isDelay || info.cls === "period" || info.cls === "period-pred") {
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
        btn.textContent = typeof fmtDdMm === "function" ? fmtDdMm(todayStr()) : "Сегодня";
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

  window.enhanceCycleDayBarUI = function() {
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

      if (!state.cycle.logs) state.cycle.logs = {};
      if (!log.symptoms) log.symptoms = [];
      if (!log.unplannedMeds) log.unplannedMeds = [];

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




  // ---------- 8. DATE OF BIRTH + MALE/FEMALE BMR FIX + CLOUD HEALTH TEMPLATES ----------
  function calcAgeFromDob(dobStr, fallbackAge) {
    if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return parseInt(fallbackAge, 10) || 26;
    const [y, m, d] = dobStr.split("-").map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
    return Math.max(0, age);
  }

  function syncDobInProfile() {
    const dob = document.getElementById("prof-dob");
    const ageInp = document.getElementById("prof-age");
    if (!dob) return;
    dob.value = (state && state.profile && state.profile.dob) || "";
    dob.onchange = () => {
      if (dob.value && ageInp) {
        ageInp.value = calcAgeFromDob(dob.value, ageInp.value);
      }
    };
  }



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
  function normalizeHealthTemplates(rawJson) {
    if (rawJson && Array.isArray(rawJson.packs)) {
      rawJson.groups = rawJson.packs.map((p) => ({
        ...p,
        groups: (p.groups || []).map((g) => ({
          title: g.title,
          subitems: (g.items || g.subitems || []).map((it) =>
            typeof it === "string" ? { name: it } : { ...it, name: it.name || "" }
          )
        }))
      }));
    } else if (rawJson && Array.isArray(rawJson.groups)) {
      rawJson.groups = rawJson.groups.map((p) => ({
        ...p,
        groups: (p.groups || []).map((g) => ({
          title: g.title,
          subitems: (g.subitems || g.items || []).map((it) =>
            typeof it === "string" ? { name: it } : { ...it, name: it.name || "" }
          )
        }))
      }));
    }
    return rawJson;
  }

  async function loadHealthTemplates() {
    if (cachedHealthTpls) return cachedHealthTpls;
    const urls = ["data/health-templates.json", HEALTH_TPL_URL + "?t=" + Date.now()];
    for (const url of urls) {
      try {
        const r = await fetch(url, { cache: "no-store" });
        if (r.ok) {
          const rawJson = await r.json();
          cachedHealthTpls = normalizeHealthTemplates(rawJson);
          return cachedHealthTpls;
        }
      } catch (e) {}
    }
    cachedHealthTpls = normalizeHealthTemplates(FALLBACK_HEALTH_TEMPLATES);
    return cachedHealthTpls;
  }

  function itemMatchesProfile(item, userAge, userGender) {
    const txt = typeof item === "string" ? item : (item && item.name) || "";
    const minA = typeof item === "object" && typeof item.minAge === "number" ? item.minAge : null;
    const maxA = typeof item === "object" && typeof item.maxAge === "number" ? item.maxAge : null;
    const gReq = typeof item === "object" && item.gender ? item.gender : "all";
    if (minA !== null && userAge < minA) return false;
    if (maxA !== null && userAge > maxA) return false;
    if (gReq !== "all" && userGender && userGender !== "other" && gReq !== userGender) return false;
    if (userGender === "male" && /маммограф|гинеколог|шейки матки|молочных жел|краснуха \(женщинам|менопауз/i.test(txt)) return false;
    if (userGender === "female" && /анализ крови на пса|\bпса\b|простат/i.test(txt)) return false;
    return true;
  }

  window.openHealthTemplatesModal = async function () {
    const data = await loadHealthTemplates();
    const hasDob = !!(state.profile && state.profile.dob);
    const userAge = calcAgeFromDob(state.profile?.dob, state.profile?.age);
    const userGender = (state.profile && state.profile.gender) || "other";
    let modal = document.getElementById("modal-health-tpls");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-health-tpls";
      modal.className = "modal-backdrop";
      modal.innerHTML = `<div class="modal-sheet"><div class="modal-title"><span>Шаблоны чекапов и прививок</span><button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-health-tpls')">✕</button></div><div id="htpl-body"></div></div>`;
      document.body.appendChild(modal);
    }
    const renderBody = (onlyMyAge) => {
      const importedIds = new Set((state.doctors || []).filter((d) => d.templateId).map((d) => d.templateId));
      const list = (data.groups || []).filter((g) => {
        if (!onlyMyAge) return true;
        const ageOk = userAge >= g.minAge && userAge <= g.maxAge;
        const genderOk = !g.gender || g.gender === "all" || userGender === "other" || g.gender === userGender;
        return ageOk && genderOk;
      });
      document.getElementById("htpl-body").innerHTML = `
        <div class="pill-row" style="margin-bottom:8px;">
          <button type="button" class="seg-pill ${onlyMyAge ? "active" : ""}" id="htpl-f-my">Под мой возраст (${userAge} лет)</button>
          <button type="button" class="seg-pill ${!onlyMyAge ? "active" : ""}" id="htpl-f-all">Все возрасты</button>
        </div>
        ${!hasDob ? `<div style="font-size:11px; color:var(--text-muted); margin-bottom:8px;">Дата рождения не указана в Профиле — показан подбор на ${userAge} лет.</div>` : ""}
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
    const userAge = calcAgeFromDob(state.profile?.dob, state.profile?.age);
    const userGender = (state.profile && state.profile.gender) || "other";
    const filterByAge = userAge >= tpl.minAge && userAge <= tpl.maxAge;
    const groups = (tpl.groups || []).map((gr, gi) => {
      const subitems = (gr.subitems || [])
        .filter((it) => filterByAge ? itemMatchesProfile(it, userAge, userGender) : itemMatchesProfile({ name: typeof it === "string" ? it : it.name, gender: it.gender }, userAge, userGender))
        .map((it, si) => ({ id: Date.now() + gi * 100 + si + 50, name: typeof it === "string" ? it : it.name, pts: 0, done: false }));
      return { id: Date.now() + gi + 10, title: gr.title, subitems };
    }).filter((gr) => gr.subitems.length > 0);

    const doc = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      templateId: tplId,
      name: tpl.title,
      prep: tpl.prep || "",
      groups
    };
    state.doctors.unshift(doc);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон загружен под ваш возраст и пол");
  };

  window.removeHealthTemplate = function (tplId) {
    state.doctors = (state.doctors || []).filter((d) => d.templateId !== tplId);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон удалён целиком");
  };


  window.calcAgeFromDob = calcAgeFromDob;
  window.syncDobInProfile = syncDobInProfile;
  window.injectDobInProfile = syncDobInProfile;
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

  // ---------- 2. CLEAN SVG ICONS & STATE ----------
  const SVG_FOLDER = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  const SVG_SUBFOLDER = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 10 20 15 15 20"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/></svg>';
  const SVG_FILE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  const SVG_IMG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
  const SVG_MOVE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><polyline points="12 11 15 14 12 17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>';
  const SVG_UPLOAD = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const SVG_CHEV_DOWN = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  const SVG_CHEV_RIGHT = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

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
      opts += `<option value="${escapeHtml(fol.id)}"${selectedId === fol.id ? " selected" : ""}>${escapeHtml(fol.name)}</option>`;
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      subs.forEach((sf) => {
        opts += `<option value="${escapeHtml(sf.id)}"${selectedId === sf.id ? " selected" : ""}>— ${escapeHtml(sf.name)}</option>`;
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
          <label class="label">Название</label>
          <input type="text" id="mu-title" class="input" placeholder="Например: Общий анализ крови">
          <label class="label">Дата</label>
          <input type="date" id="mu-date" class="input">
          <label class="label">Папка</label>
          <select id="mu-folder" class="select" onchange="onMedUploadFolderChange()"></select>
          <div id="mu-new-folder-wrap" style="display:none;">
            <label class="label">Название новой папки</label>
            <input type="text" id="mu-new-folder-name" class="input" placeholder="Например: Терапевт или УЗИ">
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;">
            <button type="button" class="btn btn-ghost" onclick="closeMedUploadModal()">Отмена</button>
            <button type="button" class="btn" onclick="confirmMedFileUpload()">Сохранить</button>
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
          <label class="label" id="mfc-label">Название папки</label>
          <input type="text" id="mfc-name" class="input" placeholder="Например: Стоматолог, Гинеколог">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;">
            <button type="button" class="btn btn-ghost" onclick="closeModal('modal-med-folder-create')">Отмена</button>
            <button type="button" class="btn" onclick="confirmCreateMedicalFolder()">Создать</button>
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
          <div id="mm-file-name" style="font-size:13px; font-weight:700; margin-bottom:10px;"></div>
          <label class="label">Папка назначения</label>
          <select id="mm-folder" class="select" onchange="onMedMoveFolderChange()"></select>
          <div id="mm-new-folder-wrap" style="display:none;">
            <label class="label">Название новой папки</label>
            <input type="text" id="mm-new-folder-name" class="input" placeholder="Например: Кардиолог">
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;">
            <button type="button" class="btn btn-ghost" onclick="closeModal('modal-med-move')">Отмена</button>
            <button type="button" class="btn" onclick="confirmMoveMedicalFile()">Переместить</button>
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
          ? `<label class="label">Быстрый выбор</label>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${presets.map((p) => `<button type="button" class="seg-pill" style="padding:5px 11px; font-size:11.5px;" onclick="quickCreateMedFolder('${escapeAttr(p)}')">+ ${escapeHtml(p)}</button>`).join("")}
             </div>`
          : "";
      }
    } else {
      if (titleEl) titleEl.textContent = "Новая папка врача";
      if (labelEl) labelEl.textContent = "Своё название";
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
          ? `<label class="label">Создать из списка врачей</label>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${doctorNames.map((nm) => `<button type="button" class="seg-pill" style="padding:5px 11px; font-size:11.5px;" onclick="quickCreateMedFolder('${escapeAttr(nm)}')">+ ${escapeHtml(nm)}</button>`).join("")}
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

  // ---------- 4. UPLOAD MODAL (SINGLE WINDOW, NATIVE SELECT) ----------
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

  // ---------- 6. CLEAN RENDER LIST ----------
  window.renderMedicalFilesList = function () {
    ensureMedFolders();
    const files = [...state.medicalFiles].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const cntEl = document.getElementById("med-files-cnt");
    const box = document.getElementById("med-files-list");
    if (cntEl) cntEl.textContent = files.length;
    if (!box) return;

    const renderFileRow = (f) => {
      const icon = f.mime && f.mime.startsWith("image/") ? SVG_IMG : SVG_FILE;
      return `
        <div class="med-file-row">
          <div class="med-file-main" onclick="openMedicalFileViewer(${f.id})">
            <span class="med-file-icon">${icon}</span>
            <div style="min-width:0; flex:1;">
              <div class="med-file-title">${escapeHtml(f.title)}</div>
              <div class="med-file-meta">${escapeHtml(f.date || "")} · ${escapeHtml(f.sizeLabel || "")}</div>
            </div>
          </div>
          <div class="med-folder-actions">
            <button type="button" class="mini-icon" title="Переместить в папку" onclick="openMoveMedFileModal(${f.id})">${SVG_MOVE}</button>
            <button type="button" class="mini-icon" title="Удалить" onclick="deleteMedicalFile(${f.id})">✕</button>
          </div>
        </div>`;
    };

    const topFolders = state.medFolders.filter((f) => !f.parentId);
    let html = `
      <div class="med-toolbar">
        <button type="button" class="btn btn-ghost btn-pill" onclick="createMedicalFolder('')">+ Папка врача</button>
        <button type="button" class="btn btn-ghost btn-pill" onclick="openHealthTemplatesModal()">Шаблоны чекапов</button>
      </div>`;

    topFolders.forEach((fol) => {
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      const folFiles = files.filter((f) => f.folderId === fol.id);
      const totalInFolder = folFiles.length + subs.reduce((acc, sf) => acc + files.filter((f) => f.folderId === sf.id).length, 0);
      const isCollapsed = collapsedMedFolders.has(fol.id);

      html += `
        <div class="med-folder-card">
          <div class="med-folder-head">
            <div class="med-folder-toggle" onclick="toggleMedFolderCollapse('${fol.id}')">
              <span style="color:var(--text-muted); display:inline-flex;">${isCollapsed ? SVG_CHEV_RIGHT : SVG_CHEV_DOWN}</span>
              <span class="med-folder-icon">${SVG_FOLDER}</span>
              <span class="med-folder-name">${escapeHtml(fol.name)}</span>
              <span class="med-count-pill">${totalInFolder}</span>
            </div>
            <div class="med-folder-actions">
              <button type="button" class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px;" title="Загрузить файл в эту папку" onclick="triggerUploadToMedFolder('${fol.id}')">+ Файл</button>
              <button type="button" class="mini-icon" title="Создать подпапку" onclick="createMedicalFolder('${fol.id}')">${SVG_SUBFOLDER}</button>
              <button type="button" class="mini-icon" title="Удалить папку" onclick="deleteMedicalFolder('${fol.id}')">✕</button>
            </div>
          </div>
          ${isCollapsed ? "" : `
            <div class="med-folder-body">
              ${folFiles.length ? folFiles.map(renderFileRow).join("") : (!subs.length ? `<div class="med-empty-hint">В папке пока нет файлов</div>` : "")}
              ${subs.map((sf) => {
                const sfFiles = files.filter((f) => f.folderId === sf.id);
                return `
                  <div class="med-subfolder-card">
                    <div class="med-subfolder-head">
                      <span class="med-subfolder-name">${SVG_SUBFOLDER} ${escapeHtml(sf.name)} <span class="med-count-pill">${sfFiles.length}</span></span>
                      <div class="med-folder-actions">
                        <button type="button" class="mini-icon" style="width:24px; height:24px;" title="Добавить файл в подпапку" onclick="triggerUploadToMedFolder('${sf.id}')">${SVG_UPLOAD}</button>
                        <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:10px;" title="Удалить подпапку" onclick="deleteMedicalFolder('${sf.id}')">✕</button>
                      </div>
                    </div>
                    ${sfFiles.length ? sfFiles.map(renderFileRow).join("") : `<div class="med-empty-hint">Пусто</div>`}
                  </div>`;
              }).join("")}
            </div>
          `}
        </div>`;
    });

    const unfiled = files.filter((f) => !f.folderId || !state.medFolders.some((fol) => fol.id === f.folderId));
    if (unfiled.length) {
      html += `<div class="med-section-label">Без папки</div>` + unfiled.map(renderFileRow).join("");
    } else if (!topFolders.length) {
      html += `<div class="med-empty-hint" style="text-align:center; padding:10px 4px;">Создайте папку врача или загрузите фото или PDF анализа.</div>`;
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



  setTimeout(() => {
    if (typeof window.renderMedicalFilesList === "function") window.renderMedicalFilesList();
  }, 450);
})();

/**
 * Модуль тренировок и силового прогресса:
 * база из 244 MET-активностей с поправкой на дополнительный вес (ext_load_coeff)
 * и плотность отдыха, дневник за день, график прогресса по упражнениям и связка с КБЖУ.
 */
(function () {
  let wkActiveScreen = "diary"; // diary | search | entry | history | custom
  let wkSearchTab = "RECENT";   // RECENT | CUSTOM | CATEGORIES
  let wkExpandedCat = null;
  let wkExpandedSub = null;
  let wkHistoryMode = "exercises"; // exercises | log | detail
  let wkDetailActivityKey = null;
  let wkSelectedActivity = null;
  let wkEditingId = null;
  let wkMinutesManualLocked = false;
  let wkLastPickerList = [];

  const REST_META = {
    short:  { label: "Короткий (до 45 с)", mult: 1.15, restMin: 0.75 },
    normal: { label: "Обычный (1–2 мин)",  mult: 1.00, restMin: 1.50 },
    long:   { label: "Длинный (3–4 мин)",  mult: 0.85, restMin: 3.00 }
  };

  function getBodyWeightKg() {
    const w = parseFloat(state && state.body && state.body.weight);
    return (!isNaN(w) && w > 20) ? w : 65;
  }

  function getAllWorkoutCatalog() {
    const custom = ((state && state.customWorkouts) || []).map((x) => ({
      ...x,
      cat: x.cat || "Мои упражнения",
      sub: x.sub || "",
      ext: typeof x.ext === "number" ? x.ext : (x.str ? 0.2 : 0),
      str: x.str ? 1 : (x.ext > 0 ? 1 : 0),
      _isCustom: true
    }));
    const base = (typeof WORKOUT_ACTIVITIES !== "undefined" && Array.isArray(WORKOUT_ACTIVITIES))
      ? WORKOUT_ACTIVITIES
      : [];
    return custom.concat(base);
  }

  function estimateStrengthMinutes(sets, restMode) {
    const s = Math.max(1, parseInt(sets, 10) || 3);
    const rm = (REST_META[restMode] || REST_META.normal).restMin;
    // ~40 sec active set + rest between sets
    return Math.max(1, Math.round(s * 0.65 + Math.max(0, s - 1) * rm));
  }

  function calcWorkoutEnergy({ met, ext, isStrength, weightKg, minutes, restMode }) {
    const bodyW = getBodyWeightKg();
    const m = Math.max(1, parseFloat(met) || 4.0);
    const mins = Math.max(1, parseFloat(minutes) || 1);
    const addW = isStrength ? Math.max(0, parseFloat(weightKg) || 0) : 0;
    const extCoeff = isStrength ? Math.max(0, parseFloat(ext) || 0) : 0;
    const density = isStrength ? ((REST_META[restMode] || REST_META.normal).mult) : 1.0;
    const effW = bodyW + extCoeff * addW;
    const kcalTotal = Math.round(m * 0.0175 * effW * mins * density);
    const kcalNet = Math.max(0, Math.round((m - 1) * 0.0175 * effW * mins * density));
    return { kcalTotal, kcalNet, effW: Math.round(effW * 10) / 10, density };
  }

  function getWorkoutDiaryDate() {
    const inp = document.getElementById("wk-diary-date");
    return (inp && inp.value) ? inp.value : todayStr();
  }

  window.getWorkoutNetKcalForDate = function (ds) {
    if (!state || !Array.isArray(state.workouts)) return 0;
    const target = ds || todayStr();
    return state.workouts
      .filter((w) => w.date === target)
      .reduce((sum, w) => sum + (Number(w.kcalNet) || 0), 0);
  };

  window.renderWorkoutsCard = function () {
    const sumEl = document.getElementById("workouts-today-summary");
    const subEl = document.getElementById("workouts-week-sub");
    const listEl = document.getElementById("workouts-today-mini-list");
    if (!sumEl || !state) return;

    const td = todayStr();
    const all = Array.isArray(state.workouts) ? state.workouts : [];
    const todayList = all.filter((w) => w.date === td);
    const todayMin = todayList.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const todayNet = todayList.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);

    if (todayList.length) {
      sumEl.textContent = `${todayNet} ккал · ${todayMin} мин`;
    } else {
      sumEl.textContent = "Нет тренировок сегодня";
    }

    const weekAgo = addDaysToStr(td, -6);
    const weekList = all.filter((w) => w.date >= weekAgo && w.date <= td);
    const weekDays = new Set(weekList.map((w) => w.date)).size;
    const weekNet = weekList.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);
    if (subEl) {
      subEl.textContent = weekList.length
        ? `За 7 дней: ${weekDays} дн. · ${weekList.length} упр. · ${weekNet} ккал (чистых)`
        : "Нет записей за последние 7 дней";
    }

    if (listEl) {
      if (!todayList.length) {
        listEl.innerHTML = "";
      } else {
        listEl.innerHTML = todayList.slice(0, 4).map((w) => {
          const meta = w.isStrength
            ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""} · ${w.minutes} мин`
            : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
          return `
            <div class="wk-mini-row" onclick="openWorkoutExerciseProgress('${escapeAttr(w.activityId || w.name)}')">
              <div style="min-width:0; flex:1;">
                <div style="font-size:12.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(w.name)}</div>
                <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(meta)}</div>
              </div>
              <span class="tag-pill" style="flex-shrink:0;">−${w.kcalNet || 0} ккал</span>
            </div>`;
        }).join("") + (todayList.length > 4
          ? `<div style="font-size:11px; color:var(--text-muted); text-align:center; margin-top:4px;">И ещё ${todayList.length - 4}…</div>`
          : "");
      }
    }
  };

  window.showWorkoutScreen = function (screen) {
    wkActiveScreen = screen;
    ["diary", "search", "entry", "history", "custom"].forEach((s) => {
      const el = document.getElementById("wk-screen-" + s);
      if (el) el.style.display = s === screen ? "block" : "none";
    });
    const navDiary = document.getElementById("wk-nav-diary");
    const navHist = document.getElementById("wk-nav-history");
    const navWrap = document.getElementById("wk-top-nav");
    if (navWrap) navWrap.style.display = (screen === "diary" || screen === "history") ? "flex" : "none";
    if (navDiary) navDiary.classList.toggle("active", screen === "diary");
    if (navHist) navHist.classList.toggle("active", screen === "history");

    if (screen === "diary") renderWorkoutDiaryScreen();
    else if (screen === "search") renderWorkoutSearchScreen();
    else if (screen === "history") renderWorkoutHistoryScreen();
  };

  window.openWorkoutsModal = function (startScreen = "diary") {
    const dInp = document.getElementById("wk-diary-date");
    if (dInp && !dInp.value) dInp.value = todayStr();
    const sInp = document.getElementById("wk-search-input");
    if (sInp) sInp.value = "";
    wkSearchTab = "RECENT";
    wkExpandedCat = null;
    wkExpandedSub = null;
    if (startScreen === "history") wkHistoryMode = "exercises";
    showWorkoutScreen(startScreen);
    openModal("modal-workouts");
  };

  window.openWorkoutExerciseProgress = function (activityKey) {
    wkDetailActivityKey = activityKey;
    wkHistoryMode = "detail";
    const dInp = document.getElementById("wk-diary-date");
    if (dInp && !dInp.value) dInp.value = todayStr();
    showWorkoutScreen("history");
    openModal("modal-workouts");
  };

  window.shiftWorkoutDiaryDate = function (delta) {
    const cur = getWorkoutDiaryDate();
    const inp = document.getElementById("wk-diary-date");
    if (inp) inp.value = addDaysToStr(cur, delta);
    renderWorkoutDiaryScreen();
  };

  window.renderWorkoutDiaryScreen = function () {
    const ds = getWorkoutDiaryDate();
    const list = ((state && state.workouts) || []).filter((w) => w.date === ds);
    const totalMin = list.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const totalNet = list.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);
    const totalFull = list.reduce((s, w) => s + (Number(w.kcalTotal) || 0), 0);

    const kEl = document.getElementById("wk-day-kcal-net");
    const mEl = document.getElementById("wk-day-min");
    const fEl = document.getElementById("wk-day-kcal-full");
    if (kEl) kEl.textContent = `${totalNet} ккал`;
    if (mEl) mEl.textContent = `${totalMin} мин`;
    if (fEl) fEl.textContent = `Общий расход с базовым обменом: ${totalFull} ккал · Упражнений: ${list.length}`;

    const box = document.getElementById("wk-diary-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">За этот день тренировок нет. Нажмите «+ Добавить», чтобы выбрать упражнение из базы или создать своё.</div>`;
      return;
    }

    box.innerHTML = list.map((w) => {
      const meta = w.isStrength
        ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""} · ${w.minutes} мин`
        : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
      const key = w.activityId || w.name;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:9px 10px;">
          <div style="min-width:0; flex:1; cursor:pointer;" onclick="openWorkoutExerciseProgress('${escapeAttr(key)}')">
            <div style="font-size:13px; font-weight:700;">${escapeHtml(w.name)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
              <strong style="color:var(--accent-soft);">−${w.kcalNet || 0} ккал</strong> · ${escapeHtml(meta)}
            </div>
            ${w.note ? `<div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${escapeHtml(w.note)}</div>` : ""}
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button type="button" class="mini-icon" onclick="openWorkoutExerciseProgress('${escapeAttr(key)}')" title="Прогресс">↗</button>
            <button type="button" class="mini-icon" onclick="editWorkoutEntry(${w.id})" title="Редактировать">✎</button>
            <button type="button" class="mini-icon" onclick="deleteWorkoutEntry(${w.id})" title="Удалить">✕</button>
          </div>
        </div>`;
    }).join("");
  };

  window.selectWorkoutSearchTab = function (tabId) {
    wkSearchTab = tabId;
    const inp = document.getElementById("wk-search-input");
    if (inp && inp.value) inp.value = "";
    renderWorkoutSearchScreen();
  };

  window.toggleWorkoutCatAcc = function (catName) {
    if (wkExpandedCat === catName) {
      wkExpandedCat = null;
      wkExpandedSub = null;
    } else {
      wkExpandedCat = catName;
      wkExpandedSub = null;
    }
    renderWorkoutSearchScreen();
  };

  window.toggleWorkoutSubAcc = function (subName) {
    wkExpandedSub = wkExpandedSub === subName ? null : subName;
    renderWorkoutSearchScreen();
  };

  window.renderWorkoutSearchScreen = function () {
    const catalog = getAllWorkoutCatalog();
    const rawQ = (document.getElementById("wk-search-input")?.value || "").trim().toLowerCase().replace(/ё/g, "е");
    const tokens = rawQ.split(/\s+/).filter(Boolean);

    const tabs = [
      { id: "RECENT", label: "Недавнее" },
      { id: "CUSTOM", label: "Мои упражнения" },
      { id: "CATEGORIES", label: "Категории" }
    ];
    const pillsBox = document.getElementById("wk-cat-pills");
    if (pillsBox) {
      pillsBox.innerHTML = tabs.map((t) => `
        <button type="button" class="seg-pill ${wkSearchTab === t.id ? "active" : ""}" onclick="selectWorkoutSearchTab('${t.id}')">${t.label}</button>
      `).join("");
    }

    const listBox = document.getElementById("wk-search-list");
    if (!listBox) return;

    const renderActRow = (act, idx) => `
      <div class="task-row" style="padding:8px 4px; cursor:pointer;" onclick="pickWorkoutActivity(${idx})">
        <div style="min-width:0; flex:1;">
          <div style="font-size:13px; font-weight:700;">${escapeHtml(act.name)}</div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
            ${act.sub ? `<span class="tag-pill">${escapeHtml(act.sub)}</span> ` : ""}
            <span>MET ${act.met}${act.ext > 0 ? " · с весом" : ""}${act.params ? " · " + escapeHtml(act.params) : ""}</span>
          </div>
        </div>
        <span class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px; flex-shrink:0;">+ Выбрать</span>
      </div>`;

    if (tokens.length) {
      const matches = catalog.filter((a) => {
        const hay = `${a.name || ""} ${a.cat || ""} ${a.sub || ""} ${a.params || ""}`.toLowerCase().replace(/ё/g, "е");
        return tokens.every((tok) => hay.includes(tok));
      }).slice(0, 60);
      wkLastPickerList = matches;
      if (!matches.length) {
        listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">Ничего не найдено. Нажмите «+ Своё» справа сверху, чтобы добавить своё упражнение.</div>`;
        return;
      }
      listBox.innerHTML = matches.map((a, idx) => renderActRow(a, idx)).join("");
      return;
    }

    if (wkSearchTab === "CATEGORIES") {
      const byCat = new Map();
      catalog.forEach((item) => {
        if (item._isCustom) return;
        const cat = item.cat || "Другое";
        if (!byCat.has(cat)) byCat.set(cat, []);
        byCat.get(cat).push(item);
      });

      const chevDown = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
      const chevRight = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

      const catNames = [...byCat.keys()];
      let activePickerItems = [];
      if (wkExpandedCat && byCat.has(wkExpandedCat)) {
        const catItems = byCat.get(wkExpandedCat);
        if (wkExpandedCat === "Силовые") {
          activePickerItems = wkExpandedSub ? catItems.filter((x) => (x.sub || "Другое") === wkExpandedSub) : [];
        } else {
          activePickerItems = catItems;
        }
      }
      wkLastPickerList = activePickerItems;

      listBox.innerHTML = catNames.map((cat) => {
        const isOpen = wkExpandedCat === cat;
        let bodyHtml = "";
        if (isOpen) {
          if (cat === "Силовые") {
            const subNames = [...new Set(byCat.get(cat).map((x) => x.sub || "Другое"))];
            bodyHtml = `<div class="food-cat-acc-body" style="padding-top:8px;">` +
              subNames.map((sub) => {
                const subOpen = wkExpandedSub === sub;
                return `
                  <div class="wk-sub-acc">
                    <div class="wk-sub-acc-head" onclick="toggleWorkoutSubAcc('${escapeAttr(sub)}')">
                      <span>${escapeHtml(sub)}</span>
                      <span style="color:var(--text-muted); display:inline-flex;">${subOpen ? chevDown : chevRight}</span>
                    </div>
                    ${subOpen ? `<div class="wk-sub-acc-body">${activePickerItems.map((a, idx) => renderActRow(a, idx)).join("")}</div>` : ""}
                  </div>`;
              }).join("") + `</div>`;
          } else {
            bodyHtml = `<div class="food-cat-acc-body">${activePickerItems.map((a, idx) => renderActRow(a, idx)).join("")}</div>`;
          }
        }
        return `
          <div class="food-cat-acc">
            <div class="food-cat-acc-head" onclick="toggleWorkoutCatAcc('${escapeAttr(cat)}')">
              <span>${escapeHtml(cat)}</span>
              <span style="color:var(--text-muted); display:inline-flex;">${isOpen ? chevDown : chevRight}</span>
            </div>
            ${bodyHtml}
          </div>`;
      }).join("");
      return;
    }

    let pool = [];
    if (wkSearchTab === "RECENT") {
      pool = (state && Array.isArray(state.recentWorkouts)) ? state.recentWorkouts : [];
    } else if (wkSearchTab === "CUSTOM") {
      pool = catalog.filter((x) => x._isCustom);
    }
    wkLastPickerList = pool;

    if (!pool.length) {
      const msg = wkSearchTab === "RECENT"
        ? "Недавних упражнений пока нет. Воспользуйтесь поиском или откройте вкладку «Категории»."
        : "Своих упражнений пока нет. Нажмите «+ Своё» справа сверху, чтобы добавить.";
      listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">${msg}</div>`;
      return;
    }
    listBox.innerHTML = pool.map((a, idx) => renderActRow(a, idx)).join("");
  };

  function getLastLoggedForActivity(activityId, name) {
    const all = ((state && state.workouts) || []);
    for (let i = 0; i < all.length; i++) {
      const w = all[i];
      if ((activityId && w.activityId === activityId) || (!activityId && w.name === name)) {
        return w;
      }
    }
    return null;
  }

  window.pickWorkoutActivity = function (idx) {
    const act = wkLastPickerList[idx];
    if (!act) return;
    wkEditingId = null;
    wkSelectedActivity = { ...act };
    wkMinutesManualLocked = false;

    const isStr = !!(act.str || act.ext > 0 || act.cat === "Силовые");
    const prev = getLastLoggedForActivity(act.id, act.name);

    document.getElementById("wk-entry-title").textContent = "Записать упражнение";
    document.getElementById("wk-entry-name").textContent = act.name;
    document.getElementById("wk-entry-meta").textContent = `${act.cat || ""}${act.sub ? " · " + act.sub : ""} · MET ${act.met}`;

    document.getElementById("wk-strength-fields").style.display = isStr ? "block" : "none";
    document.getElementById("wk-cardio-fields").style.display = isStr ? "none" : "block";

    if (isStr) {
      const sets = (prev && prev.sets) ? prev.sets : 3;
      const reps = (prev && prev.reps) ? prev.reps : 12;
      const wKg = (prev && typeof prev.weightKg === "number") ? prev.weightKg : 0;
      const rest = (prev && prev.restMode) ? prev.restMode : "normal";
      document.getElementById("wk-sets").value = sets;
      document.getElementById("wk-reps").value = reps;
      document.getElementById("wk-weight").value = wKg;
      document.getElementById("wk-rest").value = rest;
      document.getElementById("wk-minutes").value = estimateStrengthMinutes(sets, rest);
    } else {
      const mins = (prev && prev.minutes) ? prev.minutes : 30;
      document.getElementById("wk-minutes").value = mins;
      document.getElementById("wk-distance").value = (prev && prev.distanceKm) ? prev.distanceKm : "";
    }
    document.getElementById("wk-note").value = "";
    document.getElementById("wk-submit-btn").textContent = "Сохранить в дневник";

    updateWorkoutEntryPreview();
    showWorkoutScreen("entry");
  };

  window.editWorkoutEntry = function (id) {
    const w = ((state && state.workouts) || []).find((x) => x.id === id);
    if (!w) return;
    wkEditingId = id;
    wkSelectedActivity = {
      id: w.activityId,
      name: w.name,
      cat: w.cat,
      sub: w.sub,
      met: w.met,
      ext: w.ext,
      str: w.isStrength ? 1 : 0
    };
    wkMinutesManualLocked = true;

    const isStr = !!w.isStrength;
    document.getElementById("wk-entry-title").textContent = "Редактировать запись";
    document.getElementById("wk-entry-name").textContent = w.name;
    document.getElementById("wk-entry-meta").textContent = `${w.cat || ""}${w.sub ? " · " + w.sub : ""} · MET ${w.met}`;

    document.getElementById("wk-strength-fields").style.display = isStr ? "block" : "none";
    document.getElementById("wk-cardio-fields").style.display = isStr ? "none" : "block";

    if (isStr) {
      document.getElementById("wk-sets").value = w.sets || 3;
      document.getElementById("wk-reps").value = w.reps || 12;
      document.getElementById("wk-weight").value = w.weightKg || 0;
      document.getElementById("wk-rest").value = w.restMode || "normal";
    } else {
      document.getElementById("wk-distance").value = w.distanceKm || "";
    }
    document.getElementById("wk-minutes").value = w.minutes || 15;
    document.getElementById("wk-note").value = w.note || "";
    document.getElementById("wk-submit-btn").textContent = "Сохранить изменения";

    updateWorkoutEntryPreview();
    showWorkoutScreen("entry");
  };

  window.onWorkoutStrengthParamsChange = function () {
    if (!wkMinutesManualLocked) {
      const sets = parseInt(document.getElementById("wk-sets")?.value, 10) || 3;
      const rest = document.getElementById("wk-rest")?.value || "normal";
      const minEl = document.getElementById("wk-minutes");
      if (minEl) minEl.value = estimateStrengthMinutes(sets, rest);
    }
    updateWorkoutEntryPreview();
  };

  window.onWorkoutMinutesManualInput = function () {
    wkMinutesManualLocked = true;
    updateWorkoutEntryPreview();
  };

  window.setWorkoutMinutesPreset = function (mins) {
    wkMinutesManualLocked = true;
    const minEl = document.getElementById("wk-minutes");
    if (minEl) minEl.value = mins;
    updateWorkoutEntryPreview();
  };

  window.updateWorkoutEntryPreview = function () {
    if (!wkSelectedActivity) return;
    const isStr = !!(wkSelectedActivity.str || wkSelectedActivity.ext > 0 || wkSelectedActivity.cat === "Силовые");
    const mins = Math.max(1, parseFloat(document.getElementById("wk-minutes")?.value) || 1);
    const weightKg = isStr ? (parseFloat(document.getElementById("wk-weight")?.value) || 0) : 0;
    const restMode = isStr ? (document.getElementById("wk-rest")?.value || "normal") : "normal";

    const res = calcWorkoutEnergy({
      met: wkSelectedActivity.met,
      ext: wkSelectedActivity.ext,
      isStrength: isStr,
      weightKg,
      minutes: mins,
      restMode
    });

    const netEl = document.getElementById("wk-prev-net");
    const totEl = document.getElementById("wk-prev-total");
    if (netEl) netEl.textContent = `${res.kcalNet} ккал`;
    if (totEl) totEl.textContent = `Общий расход с покоем: ${res.kcalTotal} ккал (вес тела: ${getBodyWeightKg()} кг)`;
  };

  window.commitWorkoutEntry = function () {
    if (!wkSelectedActivity) return;
    const isStr = !!(wkSelectedActivity.str || wkSelectedActivity.ext > 0 || wkSelectedActivity.cat === "Силовые");
    const ds = getWorkoutDiaryDate();
    const sets = isStr ? Math.max(1, parseInt(document.getElementById("wk-sets")?.value, 10) || 3) : 0;
    const reps = isStr ? Math.max(1, parseInt(document.getElementById("wk-reps")?.value, 10) || 12) : 0;
    const weightKg = isStr ? Math.max(0, parseFloat(document.getElementById("wk-weight")?.value) || 0) : 0;
    const restMode = isStr ? (document.getElementById("wk-rest")?.value || "normal") : "normal";
    const minutes = Math.max(1, Math.round(parseFloat(document.getElementById("wk-minutes")?.value) || 15));
    const distanceKm = !isStr ? Math.max(0, parseFloat(document.getElementById("wk-distance")?.value) || 0) : 0;
    const note = (document.getElementById("wk-note")?.value || "").trim();

    const res = calcWorkoutEnergy({
      met: wkSelectedActivity.met,
      ext: wkSelectedActivity.ext,
      isStrength: isStr,
      weightKg,
      minutes,
      restMode
    });

    if (!Array.isArray(state.workouts)) state.workouts = [];
    if (wkEditingId) {
      const existing = state.workouts.find((x) => x.id === wkEditingId);
      if (existing) {
        Object.assign(existing, {
          sets, reps, weightKg, restMode, minutes, distanceKm, note,
          kcalTotal: res.kcalTotal, kcalNet: res.kcalNet
        });
      }
    } else {
      state.workouts.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        date: ds,
        activityId: wkSelectedActivity.id || "",
        name: wkSelectedActivity.name,
        cat: wkSelectedActivity.cat || "",
        sub: wkSelectedActivity.sub || "",
        met: wkSelectedActivity.met,
        ext: wkSelectedActivity.ext || 0,
        isStrength: isStr,
        sets, reps, weightKg, restMode, minutes, distanceKm,
        kcalTotal: res.kcalTotal,
        kcalNet: res.kcalNet,
        note
      });
    }

    // Update recentWorkouts (deduplicated, max 20)
    const recObj = {
      id: wkSelectedActivity.id,
      name: wkSelectedActivity.name,
      cat: wkSelectedActivity.cat || "",
      sub: wkSelectedActivity.sub || "",
      params: wkSelectedActivity.params || "",
      met: wkSelectedActivity.met,
      ext: wkSelectedActivity.ext || 0,
      str: isStr ? 1 : 0
    };
    state.recentWorkouts = [recObj].concat(
      (state.recentWorkouts || []).filter((x) => x.name.toLowerCase() !== recObj.name.toLowerCase())
    ).slice(0, 20);

    saveState();
    renderAll();
    showWorkoutScreen("diary");
    showToast(wkEditingId ? "Запись обновлена" : `Добавлено: −${res.kcalNet} ккал`);
  };

  window.deleteWorkoutEntry = async function (id) {
    if (!await uiConfirm("Удалить эту запись о тренировке?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "workouts", id);
    state.workouts = (state.workouts || []).filter((w) => w.id !== id);
    saveState();
    renderAll();
    if (wkActiveScreen === "diary") renderWorkoutDiaryScreen();
    else if (wkActiveScreen === "history") renderWorkoutHistoryScreen();
  };

  // ---------- CUSTOM EXERCISE CREATION ----------
  window.openCustomWorkoutForm = function () {
    document.getElementById("wk-c-name").value = "";
    document.getElementById("wk-c-type").value = "strength";
    document.getElementById("wk-c-met").value = "5.0";
    document.getElementById("wk-c-ext").value = "0.2";
    onCustomWorkoutTypeChange();
    showWorkoutScreen("custom");
  };

  window.onCustomWorkoutTypeChange = function () {
    const isStr = document.getElementById("wk-c-type")?.value === "strength";
    const extWrap = document.getElementById("wk-c-ext-wrap");
    if (extWrap) extWrap.style.display = isStr ? "block" : "none";
    const metEl = document.getElementById("wk-c-met");
    if (metEl && (!metEl.value || metEl.value === "5.0" || metEl.value === "6.0")) {
      metEl.value = isStr ? "5.0" : "6.0";
    }
  };

  window.saveCustomWorkoutExercise = function () {
    const name = (document.getElementById("wk-c-name")?.value || "").trim();
    if (!name) return uiAlert("Введите название упражнения.");
    const isStr = document.getElementById("wk-c-type")?.value === "strength";
    const met = Math.max(1.2, Math.min(20, parseFloat(document.getElementById("wk-c-met")?.value) || (isStr ? 5.0 : 6.0)));
    const ext = isStr ? Math.max(0, Math.min(0.35, parseFloat(document.getElementById("wk-c-ext")?.value) || 0.2)) : 0;

    if (!Array.isArray(state.customWorkouts)) state.customWorkouts = [];
    const customObj = {
      id: "custom_" + Date.now(),
      name,
      cat: "Мои упражнения",
      sub: isStr ? "Силовое" : "Кардио / другое",
      params: "",
      met,
      ext,
      str: isStr ? 1 : 0
    };
    state.customWorkouts.unshift(customObj);
    saveState();

    wkLastPickerList = [customObj];
    pickWorkoutActivity(0);
    showToast("Упражнение сохранено в «Мои упражнения»");
  };

  // ---------- PROGRESS & HISTORY SCREEN ----------
  window.setWorkoutHistoryMode = function (mode) {
    wkHistoryMode = mode;
    renderWorkoutHistoryScreen();
  };

  window.renderWorkoutHistoryScreen = function () {
    const box = document.getElementById("wk-history-body");
    if (!box) return;
    const all = ((state && state.workouts) || []).slice().sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.id - a.id));

    if (wkHistoryMode === "detail" && wkDetailActivityKey) {
      const items = all
        .filter((w) => (w.activityId && w.activityId === wkDetailActivityKey) || w.name === wkDetailActivityKey)
        .sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.id - b.id));

      if (!items.length) {
        wkHistoryMode = "exercises";
      } else {
        const last = items[items.length - 1];
        const isStr = !!last.isStrength;
        const metricLabel = isStr ? "Рабочий вес (кг)" : "Длительность (мин)";
        const vals = items.map((x) => isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0));
        const maxVal = Math.max(1, ...vals);
        const minVal = Math.min(...vals);
        const bestVal = Math.max(...vals);
        const totalSessions = items.length;

        // Build SVG line chart (up to last 14 entries)
        const chartPts = items.slice(-14);
        const W = 320, H = 96, padL = 14, padR = 14, padT = 14, padB = 22;
        const cMax = Math.max(1, ...chartPts.map((x) => isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0)));
        const cMin = Math.min(...chartPts.map((x) => isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0)));
        const span = Math.max(1, cMax - cMin);

        const coords = chartPts.map((x, idx) => {
          const v = isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0);
          const cx = chartPts.length === 1 ? W / 2 : padL + (idx * (W - padL - padR)) / (chartPts.length - 1);
          const cy = H - padB - ((v - cMin) / span) * (H - padT - padB);
          return { cx: Math.round(cx), cy: Math.round(cy), v, ds: (x.date || "").slice(5).split("-").reverse().join(".") };
        });

        const polyline = coords.map((p) => `${p.cx},${p.cy}`).join(" ");
        const svgHtml = `
          <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:96px; overflow:visible;">
            ${coords.length > 1 ? `<polyline fill="none" stroke="var(--accent-btn)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${polyline}"/>` : ""}
            ${coords.map((p, idx) => `
              <circle cx="${p.cx}" cy="${p.cy}" r="3.5" fill="var(--accent-btn)"/>
              ${(idx === 0 || idx === coords.length - 1 || coords.length <= 6) ? `<text x="${p.cx}" y="${p.cy - 6}" text-anchor="middle" font-size="8.5" font-weight="700" fill="var(--text-primary)">${p.v}</text>` : ""}
              ${(idx === 0 || idx === coords.length - 1 || idx === Math.floor(coords.length / 2)) ? `<text x="${p.cx}" y="${H - 4}" text-anchor="middle" font-size="8" fill="var(--text-muted)">${p.ds}</text>` : ""}
            `).join("")}
          </svg>`;

        box.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <button type="button" class="btn btn-ghost btn-pill" onclick="setWorkoutHistoryMode('exercises')">← К упражнениям</button>
            <span style="font-size:11px; color:var(--text-muted);">Записей: ${totalSessions}</span>
          </div>
          <div class="sub-card" style="margin-bottom:10px;">
            <div style="font-size:14px; font-weight:800; margin-bottom:4px;">${escapeHtml(last.name)}</div>
            <div style="display:flex; justify-content:space-between; font-size:11.5px; color:var(--text-muted); margin-bottom:8px;">
              <span>${metricLabel}</span>
              <span>Макс.: <strong style="color:var(--accent-soft);">${bestVal} ${isStr ? "кг" : "мин"}</strong></span>
            </div>
            ${svgHtml}
          </div>
          ${items.slice().reverse().map((w) => {
            const det = w.isStrength
              ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""} · ${w.minutes} мин`
              : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
            return `
              <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px;">
                <div>
                  <div style="font-size:12.5px; font-weight:700;">${escapeHtml(w.date)}</div>
                  <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(det)}${w.note ? " · " + escapeHtml(w.note) : ""}</div>
                </div>
                <span class="tag-pill">−${w.kcalNet || 0} ккал</span>
              </div>`;
          }).join("")}
        `;
        return;
      }
    }

    const modeTabs = `
      <div class="pill-row" style="margin-bottom:10px;">
        <button type="button" class="seg-pill ${wkHistoryMode === "exercises" ? "active" : ""}" onclick="setWorkoutHistoryMode('exercises')">Прогресс по упражнениям</button>
        <button type="button" class="seg-pill ${wkHistoryMode === "log" ? "active" : ""}" onclick="setWorkoutHistoryMode('log')">Лента тренировок</button>
      </div>`;

    if (!all.length) {
      box.innerHTML = modeTabs + `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">История тренировок пока пуста. Запишите первую тренировку в дневнике.</div>`;
      return;
    }

    if (wkHistoryMode === "exercises") {
      const grouped = new Map();
      all.forEach((w) => {
        const key = w.activityId || w.name;
        if (!grouped.has(key)) {
          grouped.set(key, { key, name: w.name, isStrength: !!w.isStrength, count: 0, maxWeight: 0, maxMin: 0, lastDate: w.date });
        }
        const g = grouped.get(key);
        g.count++;
        if ((Number(w.weightKg) || 0) > g.maxWeight) g.maxWeight = Number(w.weightKg) || 0;
        if ((Number(w.minutes) || 0) > g.maxMin) g.maxMin = Number(w.minutes) || 0;
        if ((w.date || "") > (g.lastDate || "")) g.lastDate = w.date;
      });

      const list = [...grouped.values()].sort((a, b) => (b.lastDate || "").localeCompare(a.lastDate || ""));
      box.innerHTML = modeTabs + list.map((g) => `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:pointer;" onclick="openWorkoutExerciseProgress('${escapeAttr(g.key)}')">
          <div style="min-width:0; flex:1;">
            <div style="font-size:13px; font-weight:700;">${escapeHtml(g.name)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
              Тренировок: ${g.count} · Последняя: ${escapeHtml(g.lastDate)}
            </div>
          </div>
          <div style="text-align:right; flex-shrink:0;">
            <div style="font-size:12px; font-weight:800; color:var(--accent-soft);">
              ${g.isStrength ? (g.maxWeight > 0 ? `${g.maxWeight} кг` : `${g.maxMin} мин`) : `${g.maxMin} мин`}
            </div>
            <div style="font-size:10px; color:var(--text-muted);">график ▸</div>
          </div>
        </div>
      `).join("");
      return;
    }

    // Chronological log grouped by date
    const byDate = new Map();
    all.slice(0, 60).forEach((w) => {
      if (!byDate.has(w.date)) byDate.set(w.date, []);
      byDate.get(w.date).push(w);
    });

    box.innerHTML = modeTabs + [...byDate.entries()].map(([ds, items]) => {
      const dayNet = items.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);
      const dayMin = items.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
      return `
        <div class="sub-card" style="margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:12.5px;">${escapeHtml(ds)}</strong>
            <span style="font-size:11px; color:var(--accent-soft); font-weight:700;">−${dayNet} ккал · ${dayMin} мин</span>
          </div>
          ${items.map((w) => {
            const det = w.isStrength
              ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""}`
              : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 0; border-top:1px solid var(--border-color); font-size:12px; cursor:pointer;" onclick="openWorkoutExerciseProgress('${escapeAttr(w.activityId || w.name)}')">
                <span style="min-width:0; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(w.name)}</span>
                <span style="font-size:11px; color:var(--text-muted); flex-shrink:0;">${escapeHtml(det)}</span>
              </div>`;
          }).join("")}
        </div>`;
    }).join("");
  };
})();

/**
 * Конструктор блюд и рецептов для счётчика калорий:
 * сборка из ингредиентов, итоговый вес готового блюда (с учётом уварки/разварки),
 * деление на порции, редактирование сохранённых блюд и запись в дневник порциями или граммами.
 */
(function () {
  let dishDraft = null; // { id, name, ingredients: [], portions, cookedWeightG }
  let dishLogTarget = null; // dish object being logged to diary
  let dishLogMode = "portion"; // portion | grams
  let dishIngPickerResults = [];

  function ensureDishes() {
    if (!state) return [];
    if (!Array.isArray(state.customDishes)) state.customDishes = [];
    return state.customDishes;
  }

  function calcDishNutrition(ingredients, portions, cookedWeightG) {
    const list = Array.isArray(ingredients) ? ingredients : [];
    let rawWeight = 0, totK = 0, totP = 0, totF = 0, totC = 0;
    list.forEach((ing) => {
      const g = Math.max(0, parseFloat(ing.grams) || 0);
      rawWeight += g;
      const f = g / 100;
      totK += (parseFloat(ing.kcal100) || 0) * f;
      totP += (parseFloat(ing.p100) || 0) * f;
      totF += (parseFloat(ing.f100) || 0) * f;
      totC += (parseFloat(ing.c100) || 0) * f;
    });
    const effCooked = (cookedWeightG && cookedWeightG > 0) ? cookedWeightG : (rawWeight > 0 ? rawWeight : 100);
    const effPortions = Math.max(0.1, parseFloat(portions) || 1);
    const r1 = (v) => Math.round(v * 10) / 10;

    return {
      rawWeightG: Math.round(rawWeight),
      cookedWeightG: Math.round(effCooked),
      portions: effPortions,
      total: { kcal: Math.round(totK), p: r1(totP), f: r1(totF), c: r1(totC) },
      per100: {
        kcal: Math.round((totK / effCooked) * 100),
        p: r1((totP / effCooked) * 100),
        f: r1((totF / effCooked) * 100),
        c: r1((totC / effCooked) * 100)
      },
      perPortion: {
        grams: Math.round(effCooked / effPortions),
        kcal: Math.round(totK / effPortions),
        p: r1(totP / effPortions),
        f: r1(totF / effPortions),
        c: r1(totC / effPortions)
      }
    };
  }

  window.renderDishesTabHtml = function () {
    const list = ensureDishes();
    const topBtn = `
      <button type="button" class="btn btn-sm" style="width:100%; margin-bottom:10px;" onclick="openDishBuilder(null)">+ Создать блюдо</button>
    `;
    if (!list.length) {
      return topBtn + `
        <div class="sub-card" style="text-align:center; padding:18px; font-size:12px; color:var(--text-muted); line-height:1.45;">
          Сохранённых блюд пока нет. Нажмите «+ Создать блюдо», соберите его из ингредиентов, укажите порции или итоговый вес после готовки — рецепт сохранится для повторного использования и редактирования.
        </div>`;
    }
    return topBtn + list.map((d) => {
      const calc = calcDishNutrition(d.ingredients, d.portions, d.cookedWeightG);
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px; margin-bottom:7px;">
          <div style="min-width:0; flex:1; cursor:pointer;" onclick="openDishLogScreen(${d.id})">
            <div style="font-size:13.5px; font-weight:700;">${escapeHtml(d.name)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
              1 из ${calc.portions} порц. (${calc.perPortion.grams} г): <strong style="color:var(--accent-soft);">${calc.perPortion.kcal} ккал</strong> · Б:${calc.perPortion.p} Ж:${calc.perPortion.f} У:${calc.perPortion.c}
            </div>
            <div style="font-size:10.5px; color:var(--text-muted); margin-top:1px;">
              На 100 г готового: ${calc.per100.kcal} ккал · Вес выхода: ${calc.cookedWeightG} г
            </div>
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button type="button" class="mini-icon" onclick="openDishBuilder(${d.id})" title="Редактировать блюдо">✎</button>
            <button type="button" class="mini-icon" onclick="deleteCustomDish(${d.id})" title="Удалить блюдо">✕</button>
          </div>
        </div>`;
    }).join("");
  };

  window.openDishBuilder = function (editId) {
    if (editId) {
      const existing = ensureDishes().find((x) => String(x.id) === String(editId));
      if (!existing) return;
      dishDraft = {
        id: existing.id,
        name: existing.name || "",
        ingredients: JSON.parse(JSON.stringify(existing.ingredients || [])),
        portions: existing.portions || 1,
        cookedWeightG: existing.cookedWeightG || ""
      };
    } else {
      dishDraft = {
        id: null,
        name: "",
        ingredients: [],
        portions: 4,
        cookedWeightG: ""
      };
    }

    const titleEl = document.getElementById("db-screen-title");
    if (titleEl) titleEl.textContent = dishDraft.id ? "Редактировать блюдо" : "Новое блюдо";
    const nameEl = document.getElementById("db-name");
    const portEl = document.getElementById("db-portions");
    const cookEl = document.getElementById("db-cooked-weight");
    const srchEl = document.getElementById("db-ing-search");
    if (nameEl) nameEl.value = dishDraft.name;
    if (portEl) portEl.value = String(dishDraft.portions);
    if (cookEl) cookEl.value = dishDraft.cookedWeightG ? String(dishDraft.cookedWeightG) : "";
    if (srchEl) srchEl.value = "";
    const resBox = document.getElementById("db-ing-results");
    if (resBox) resBox.innerHTML = "";

    renderDishBuilderIngredients();
    updateDishBuilderSummary();
    if (typeof showFoodScreen === "function") showFoodScreen("dish-builder");
  };

  window.searchDishIngredients = function () {
    const q = (document.getElementById("db-ing-search")?.value || "").trim().toLowerCase().replace(/ё/g, "е");
    const box = document.getElementById("db-ing-results");
    if (!box) return;
    if (q.length < 2) {
      box.innerHTML = "";
      dishIngPickerResults = [];
      return;
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const catalog = typeof getAllFoodCatalog === "function" ? getAllFoodCatalog() : [];
    const matches = catalog.filter((f) => {
      const hay = `${f.name || ""} ${f.brand || ""} ${f.category || ""}`.toLowerCase().replace(/ё/g, "е");
      return tokens.every((t) => hay.includes(t));
    }).slice(0, 12);
    dishIngPickerResults = matches;

    if (!matches.length) {
      box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); padding:6px 2px;">Ингредиент не найден в базе.</div>`;
      return;
    }
    box.innerHTML = matches.map((f, idx) => `
      <div class="task-row" style="padding:6px 4px; cursor:pointer;" onclick="addIngredientToDish(${idx})">
        <div style="min-width:0; flex:1;">
          <div style="font-size:12.5px; font-weight:700;">${escapeHtml(f.name)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${f.kcal} ккал · Б:${f.p} Ж:${f.f} У:${f.c}</div>
        </div>
        <span class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;">+ 100 г</span>
      </div>`).join("");
  };

  window.addIngredientToDish = function (idx) {
    if (!dishDraft) return;
    const f = dishIngPickerResults[idx];
    if (!f) return;
    dishDraft.ingredients.push({
      name: f.name,
      grams: 100,
      kcal100: parseFloat(f.kcal) || 0,
      p100: parseFloat(f.p) || 0,
      f100: parseFloat(f.f) || 0,
      c100: parseFloat(f.c) || 0
    });
    const srchEl = document.getElementById("db-ing-search");
    if (srchEl) srchEl.value = "";
    const box = document.getElementById("db-ing-results");
    if (box) box.innerHTML = "";
    renderDishBuilderIngredients();
    updateDishBuilderSummary();
  };

  window.updateDishIngredientGrams = function (idx, val) {
    if (!dishDraft || !dishDraft.ingredients[idx]) return;
    dishDraft.ingredients[idx].grams = Math.max(0, parseFloat(val) || 0);
    updateDishBuilderSummary();
  };

  window.removeDishIngredient = function (idx) {
    if (!dishDraft) return;
    dishDraft.ingredients.splice(idx, 1);
    renderDishBuilderIngredients();
    updateDishBuilderSummary();
  };

  function renderDishBuilderIngredients() {
    const box = document.getElementById("db-ing-list");
    if (!box || !dishDraft) return;
    if (!dishDraft.ingredients.length) {
      box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); padding:6px 0;">Ингредиенты ещё не добавлены — найдите продукты в строке выше.</div>`;
      return;
    }
    box.innerHTML = dishDraft.ingredients.map((ing, idx) => `
      <div style="display:flex; align-items:center; gap:6px; padding:5px 0; border-bottom:1px solid var(--border-color);">
        <div style="min-width:0; flex:1;">
          <div style="font-size:12.5px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(ing.name)}</div>
          <div style="font-size:10px; color:var(--text-muted);">${ing.kcal100} ккал / 100 г</div>
        </div>
        <input type="number" min="0" step="any" class="input" style="width:74px; margin:0; padding:4px 6px; font-size:12px; text-align:right;" value="${ing.grams}" oninput="updateDishIngredientGrams(${idx}, this.value)">
        <span style="font-size:11px; color:var(--text-muted);">г</span>
        <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="removeDishIngredient(${idx})">✕</button>
      </div>`).join("");
  }

  window.applyDishYieldFactor = function (factor) {
    if (!dishDraft) return;
    const rawW = dishDraft.ingredients.reduce((s, x) => s + (parseFloat(x.grams) || 0), 0);
    if (rawW <= 0) return showToast("Сначала добавьте ингредиенты");
    const nextW = Math.round(rawW * factor);
    const cookEl = document.getElementById("db-cooked-weight");
    if (cookEl) cookEl.value = String(nextW);
    updateDishBuilderSummary();
  };

  window.updateDishBuilderSummary = function () {
    if (!dishDraft) return;
    const portions = parseFloat(document.getElementById("db-portions")?.value) || 1;
    const cookedVal = parseFloat(document.getElementById("db-cooked-weight")?.value);
    const calc = calcDishNutrition(dishDraft.ingredients, portions, isNaN(cookedVal) ? 0 : cookedVal);

    const rawEl = document.getElementById("db-raw-summary");
    if (rawEl) {
      rawEl.textContent = `Сырой вес: ${calc.rawWeightG} г · Всего: ${calc.total.kcal} ккал (Б:${calc.total.p} Ж:${calc.total.f} У:${calc.total.c})`;
    }
    const cookEl = document.getElementById("db-cooked-weight");
    if (cookEl) cookEl.placeholder = calc.rawWeightG > 0 ? `${calc.rawWeightG} (как сырое)` : "Авто по сырым";

    const prevEl = document.getElementById("db-calc-preview");
    if (prevEl) {
      prevEl.innerHTML = `
        <div style="font-size:12px; margin-bottom:3px;">
          <strong>1 порция (${calc.perPortion.grams} г):</strong>
          <span style="color:var(--accent-soft); font-weight:800;">${calc.perPortion.kcal} ккал</span> · Б:${calc.perPortion.p} Ж:${calc.perPortion.f} У:${calc.perPortion.c}
        </div>
        <div style="font-size:11px; color:var(--text-muted);">
          На 100 г готового: <strong>${calc.per100.kcal} ккал</strong> · Б:${calc.per100.p} Ж:${calc.per100.f} У:${calc.per100.c}
        </div>`;
    }
  };

  window.saveCustomDish = function () {
    if (!dishDraft) return;
    const name = (document.getElementById("db-name")?.value || "").trim();
    if (!name) return uiAlert("Введите название блюда.");
    if (!dishDraft.ingredients.length) return uiAlert("Добавьте хотя бы один ингредиент.");

    const portions = Math.max(0.1, parseFloat(document.getElementById("db-portions")?.value) || 1);
    const rawCooked = parseFloat(document.getElementById("db-cooked-weight")?.value);
    const calc = calcDishNutrition(dishDraft.ingredients, portions, (!isNaN(rawCooked) && rawCooked > 0) ? rawCooked : 0);

    const dishObj = {
      id: dishDraft.id || Date.now(),
      name,
      ingredients: dishDraft.ingredients,
      rawWeightG: calc.rawWeightG,
      cookedWeightG: calc.cookedWeightG,
      portions: calc.portions,
      per100: calc.per100,
      perPortion: calc.perPortion
    };

    const list = ensureDishes();
    if (dishDraft.id) {
      const idx = list.findIndex((x) => String(x.id) === String(dishDraft.id));
      if (idx !== -1) list[idx] = dishObj;
      else list.unshift(dishObj);
    } else {
      list.unshift(dishObj);
    }

    saveState();
    if (typeof selectFoodCatTab === "function") activeFoodCatFilter = "DISHES";
    if (typeof showFoodScreen === "function") showFoodScreen("search");
    showToast(dishDraft.id ? `Блюдо «${name}» обновлено` : `Блюдо «${name}» сохранено`);
  };

  window.deleteCustomDish = async function (dishId) {
    if (!await uiConfirm("Удалить это блюдо из сохранённых?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "customDishes", dishId);
    state.customDishes = ensureDishes().filter((x) => String(x.id) !== String(dishId));
    saveState();
    if (typeof renderFoodSearchScreen === "function") renderFoodSearchScreen();
  };

  // ---------- LOGGING A SAVED DISH (BY PORTIONS OR BY GRAMS) ----------
  window.openDishLogScreen = function (dishId) {
    const d = ensureDishes().find((x) => String(x.id) === String(dishId));
    if (!d) return;
    dishLogTarget = d;
    dishLogMode = "portion";
    const calc = calcDishNutrition(d.ingredients, d.portions, d.cookedWeightG);

    document.getElementById("dl-dish-name").textContent = d.name;
    document.getElementById("dl-dish-meta").textContent =
      `Выход: ${calc.portions} порц. (${calc.cookedWeightG} г) · 1 порция ≈ ${calc.perPortion.grams} г`;
    document.getElementById("dl-portions-val").value = "1";
    document.getElementById("dl-grams-val").value = String(calc.perPortion.grams || 150);
    setDishLogMode("portion");
    if (typeof showFoodScreen === "function") showFoodScreen("dish-log");
  };

  window.setDishLogMode = function (mode) {
    dishLogMode = mode;
    document.getElementById("dl-mode-portion")?.classList.toggle("active", mode === "portion");
    document.getElementById("dl-mode-grams")?.classList.toggle("active", mode === "grams");
    const pBox = document.getElementById("dl-portion-box");
    const gBox = document.getElementById("dl-grams-box");
    if (pBox) pBox.style.display = mode === "portion" ? "block" : "none";
    if (gBox) gBox.style.display = mode === "grams" ? "block" : "none";
    updateDishLogPreview();
  };

  window.setDishPortionPreset = function (val) {
    const el = document.getElementById("dl-portions-val");
    if (el) el.value = String(val);
    updateDishLogPreview();
  };

  window.updateDishLogPreview = function () {
    if (!dishLogTarget) return;
    const calc = calcDishNutrition(dishLogTarget.ingredients, dishLogTarget.portions, dishLogTarget.cookedWeightG);
    let grams = 0, kcal = 0, p = 0, f = 0, c = 0;
    if (dishLogMode === "portion") {
      const cnt = Math.max(0.05, parseFloat(document.getElementById("dl-portions-val")?.value) || 1);
      grams = Math.round(calc.perPortion.grams * cnt);
      kcal = calc.perPortion.kcal * cnt;
      p = calc.perPortion.p * cnt;
      f = calc.perPortion.f * cnt;
      c = calc.perPortion.c * cnt;
    } else {
      grams = Math.max(1, parseFloat(document.getElementById("dl-grams-val")?.value) || 100);
      const factor = grams / 100;
      kcal = calc.per100.kcal * factor;
      p = calc.per100.p * factor;
      f = calc.per100.f * factor;
      c = calc.per100.c * factor;
    }
    const prev = document.getElementById("dl-calc-preview");
    if (prev) {
      prev.textContent = `${Math.round(kcal)} ккал (${grams} г) · Б: ${p.toFixed(1)}г · Ж: ${f.toFixed(1)}г · У: ${c.toFixed(1)}г`;
    }
  };

  window.commitDishLogEntry = function () {
    if (!dishLogTarget) return;
    const calc = calcDishNutrition(dishLogTarget.ingredients, dishLogTarget.portions, dishLogTarget.cookedWeightG);
    let grams = 0, kcal = 0, p = 0, f = 0, c = 0, label = dishLogTarget.name;
    if (dishLogMode === "portion") {
      const cnt = Math.max(0.05, parseFloat(document.getElementById("dl-portions-val")?.value) || 1);
      grams = Math.round(calc.perPortion.grams * cnt);
      kcal = calc.perPortion.kcal * cnt;
      p = calc.perPortion.p * cnt;
      f = calc.perPortion.f * cnt;
      c = calc.perPortion.c * cnt;
      label = `${dishLogTarget.name} (${cnt} из ${calc.portions} порц.)`;
    } else {
      grams = Math.max(1, parseFloat(document.getElementById("dl-grams-val")?.value) || 100);
      const factor = grams / 100;
      kcal = calc.per100.kcal * factor;
      p = calc.per100.p * factor;
      f = calc.per100.f * factor;
      c = calc.per100.c * factor;
    }

    if (!Array.isArray(state.foodLog)) state.foodLog = [];
    const ds = typeof getFoodDiaryDate === "function" ? getFoodDiaryDate() : todayStr();
    state.foodLog.unshift({
      id: Date.now(),
      date: ds,
      name: label,
      grams,
      kcal, p, f, c,
      dishId: dishLogTarget.id
    });

    const per100 = { name: dishLogTarget.name, kcal: calc.per100.kcal, p: calc.per100.p, f: calc.per100.f, c: calc.per100.c, _dishId: dishLogTarget.id };
    state.recentFoods = [per100].concat(
      (state.recentFoods || []).filter((x) => x.name.toLowerCase() !== dishLogTarget.name.toLowerCase())
    ).slice(0, 12);

    saveState();
    if (typeof renderTodayCalorieWidget === "function") renderTodayCalorieWidget(todayStr());
    if (typeof showFoodScreen === "function") showFoodScreen("diary");
    showToast(`Записано: ${label} (${Math.round(kcal)} ккал)`);
  };
})();

/**
 * Свои ритмы календаря (прогноз от последней реальной отметки) и Дни рождения
 * с пакетным импортом и двусторонней связью с категориями вишлистов.
 */
(function () {
  const RHYTHM_COLORS = [
    "#5b8def", "#d97757", "#6abf8a", "#c084fc", "#e5a93c", "#e879a8", "#38bdf8", "#94a3b8"
  ];
  const MONTHS_GEN_RU = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря"
  ];

  // ---------- 1. CUSTOM CALENDAR RHYTHMS ----------
  function ensureRhythms() {
    if (!state) return [];
    if (!Array.isArray(state.calendarRhythms)) state.calendarRhythms = [];
    return state.calendarRhythms;
  }

  function getRhythmStatusForDate(rhythm, ds) {
    if (!rhythm || rhythm.enabled === false) return null;
    const dates = Array.isArray(rhythm.dates) ? rhythm.dates : [];
    if (dates.includes(ds)) return { kind: "done", rhythm };
    const interval = Math.max(1, parseInt(rhythm.intervalDays, 10) || 3);
    if (!dates.length) return null;
    const sorted = dates.slice().sort();
    const lastMark = sorted[sorted.length - 1];
    if (ds > lastMark) {
      const diff = diffDaysStr(lastMark, ds);
      if (diff > 0 && diff % interval === 0) {
        return { kind: "forecast", rhythm, daysSince: diff };
      }
    }
    return null;
  }

  window.getCalendarRhythmMarkersForDate = function (ds) {
    const layers = (state && state.calLayers) || {};
    if (layers.rhythms === false) return [];
    const res = [];
    ensureRhythms().forEach((r) => {
      const st = getRhythmStatusForDate(r, ds);
      if (st) res.push(st);
    });
    return res;
  };

  window.toggleRhythmMarkForDate = function (rhythmId, ds) {
    const r = ensureRhythms().find((x) => String(x.id) === String(rhythmId));
    if (!r) return;
    if (!Array.isArray(r.dates)) r.dates = [];
    const idx = r.dates.indexOf(ds);
    if (idx !== -1) {
      r.dates.splice(idx, 1);
      showToast(`Метка «${r.name}» убрана`);
    } else {
      r.dates.push(ds);
      r.dates.sort();
      showToast(`«${r.name}» отмечено — прогноз сдвинут от ${ds}`);
    }
    saveState();
    renderProgressCalendar();
  };

  let editingRhythmId = null;
  let pickedRhythmColor = RHYTHM_COLORS[0];

  window.openRhythmsModal = function () {
    editingRhythmId = null;
    pickedRhythmColor = RHYTHM_COLORS[0];
    resetRhythmForm();
    renderRhythmsModalList();
    openModal("modal-rhythms");
  };

  function resetRhythmForm() {
    editingRhythmId = null;
    const nEl = document.getElementById("rh-name");
    const iEl = document.getElementById("rh-interval");
    const bEl = document.getElementById("rh-save-btn");
    if (nEl) nEl.value = "";
    if (iEl) iEl.value = "3";
    if (bEl) bEl.textContent = "Добавить метку";
    renderRhythmColorSwatches();
  }

  function renderRhythmColorSwatches() {
    const box = document.getElementById("rh-color-swatches");
    if (!box) return;
    box.innerHTML = RHYTHM_COLORS.map((c) => `
      <button type="button" class="rh-color-dot ${pickedRhythmColor === c ? "active" : ""}" style="background:${c};" onclick="pickRhythmColor('${c}')"></button>
    `).join("");
  }

  window.pickRhythmColor = function (hex) {
    pickedRhythmColor = hex;
    renderRhythmColorSwatches();
  };

  window.applyRhythmPreset = function (name, intervalDays, color) {
    const nEl = document.getElementById("rh-name");
    const iEl = document.getElementById("rh-interval");
    if (nEl) nEl.value = name;
    if (iEl) iEl.value = String(intervalDays);
    pickedRhythmColor = color || RHYTHM_COLORS[0];
    renderRhythmColorSwatches();
  };

  window.editRhythm = function (id) {
    const r = ensureRhythms().find((x) => String(x.id) === String(id));
    if (!r) return;
    editingRhythmId = r.id;
    const nEl = document.getElementById("rh-name");
    const iEl = document.getElementById("rh-interval");
    const bEl = document.getElementById("rh-save-btn");
    if (nEl) nEl.value = r.name || "";
    if (iEl) iEl.value = String(r.intervalDays || 3);
    if (bEl) bEl.textContent = "Сохранить изменения";
    pickedRhythmColor = r.color || RHYTHM_COLORS[0];
    renderRhythmColorSwatches();
  };

  window.saveRhythmForm = function () {
    const name = (document.getElementById("rh-name")?.value || "").trim();
    const intervalDays = Math.max(1, Math.min(365, parseInt(document.getElementById("rh-interval")?.value, 10) || 3));
    if (!name) return uiAlert("Введите название метки.");
    const list = ensureRhythms();
    if (editingRhythmId) {
      const r = list.find((x) => String(x.id) === String(editingRhythmId));
      if (r) {
        r.name = name;
        r.intervalDays = intervalDays;
        r.color = pickedRhythmColor;
      }
    } else {
      list.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        name,
        intervalDays,
        color: pickedRhythmColor,
        enabled: true,
        dates: []
      });
    }
    if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
    state.calLayers.rhythms = true;
    saveState();
    resetRhythmForm();
    renderRhythmsModalList();
    renderProgressCalendar();
    showToast(editingRhythmId ? "Метка обновлена" : `Метка «${name}» добавлена`);
  };

  window.toggleRhythmEnabled = function (id, enabled) {
    const r = ensureRhythms().find((x) => String(x.id) === String(id));
    if (!r) return;
    r.enabled = !!enabled;
    saveState();
    renderProgressCalendar();
  };

  window.deleteRhythm = async function (id) {
    if (!await uiConfirm("Удалить эту метку и её отметки?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "calendarRhythms", id);
    state.calendarRhythms = ensureRhythms().filter((x) => String(x.id) !== String(id));
    saveState();
    renderRhythmsModalList();
    renderProgressCalendar();
  };

  function renderRhythmsModalList() {
    const box = document.getElementById("rh-list");
    if (!box) return;
    const list = ensureRhythms();
    if (!list.length) {
      box.innerHTML = `<div class="sub-card" style="text-align:center; padding:14px; font-size:12px; color:var(--text-muted);">Своих меток пока нет. Выберите готовый вариант ниже или добавьте свой — прогноз в календаре будет строиться от вашей последней отметки.</div>`;
      return;
    }
    box.innerHTML = list.map((r) => {
      const sorted = Array.isArray(r.dates) ? r.dates.slice().sort() : [];
      const last = sorted.length ? sorted[sorted.length - 1] : null;
      const next = last ? addDaysToStr(last, Math.max(1, r.intervalDays || 3)) : null;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
          <div style="display:flex; align-items:center; gap:8px; min-width:0; flex:1;">
            <span style="width:11px; height:11px; border-radius:50%; background:${escapeAttr(r.color || "#5b8def")}; flex-shrink:0;"></span>
            <div style="min-width:0;">
              <div style="font-size:13px; font-weight:700;">${escapeHtml(r.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">
                Каждые ${r.intervalDays} дн.${last ? ` · посл.: ${last.slice(5).split("-").reverse().join(".")}` : ""}${next ? ` · след.: ${next.slice(5).split("-").reverse().join(".")}` : ""}
              </div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
            <input type="checkbox" ${r.enabled !== false ? "checked" : ""} onchange="toggleRhythmEnabled(${r.id}, this.checked)" title="Показывать в календаре">
            <button type="button" class="mini-icon" onclick="editRhythm(${r.id})" title="Редактировать">✎</button>
            <button type="button" class="mini-icon" onclick="deleteRhythm(${r.id})" title="Удалить">✕</button>
          </div>
        </div>`;
    }).join("");
  }

  // ---------- 2. BIRTHDAYS + BATCH IMPORT + TWO-WAY WISHLIST LINK ----------
  function ensureBirthdays() {
    if (!state) return [];
    if (!Array.isArray(state.birthdays)) state.birthdays = [];
    return state.birthdays;
  }

  function daysUntilBirthday(day, month, fromDs) {
    const base = fromDs || todayStr();
    const [y] = base.split("-").map(Number);
    const pad = (n) => String(n).padStart(2, "0");
    let cand = `${y}-${pad(month)}-${pad(day)}`;
    if (cand < base) cand = `${y + 1}-${pad(month)}-${pad(day)}`;
    return diffDaysStr(base, cand);
  }

  window.getBirthdaysForDate = function (ds) {
    if (!ds || ds.length < 10) return [];
    const [y, m, d] = ds.split("-").map(Number);
    return ensureBirthdays().filter((b) => b.day === d && b.month === m).map((b) => ({
      ...b,
      turningAge: b.year ? Math.max(0, y - b.year) : null
    }));
  };

  window.getUpcomingBirthdayReminders = function (ds) {
    const base = ds || todayStr();
    const [y] = base.split("-").map(Number);
    const res = [];
    ensureBirthdays().forEach((b) => {
      const rem = daysUntilBirthday(b.day, b.month, base);
      const before = typeof b.remindBeforeDays === "number" ? b.remindBeforeDays : 3;
      if (rem >= 0 && rem <= before) {
        const targetYear = (b.month < Number(base.slice(5, 7)) || (b.month === Number(base.slice(5, 7)) && b.day < Number(base.slice(8, 10)))) ? y + 1 : y;
        res.push({
          ...b,
          daysLeft: rem,
          turningAge: b.year ? Math.max(0, targetYear - b.year) : null
        });
      }
    });
    return res.sort((a, b) => a.daysLeft - b.daysLeft);
  };

  window.getBirthdaysLinkedToWishCat = function (catName) {
    if (!catName) return [];
    return ensureBirthdays().filter((b) => b.wishCat === catName);
  };

  window.openWishlistForBirthday = function (wishCat, wishItemId) {
    if (!wishCat) return;
    if (!state.wishCategories.includes(wishCat)) state.wishCategories.push(wishCat);
    if (typeof openWishCats !== "undefined") openWishCats[wishCat] = true;
    document.querySelectorAll(".modal-backdrop.show").forEach((el) => el.classList.remove("show"));
    const finBtn = document.querySelector('.nav-btn[data-view="finance"]') || document.querySelectorAll(".nav-btn")[4];
    if (typeof switchView === "function") switchView("finance", finBtn);
    if (typeof renderWishlists === "function") renderWishlists();
    setTimeout(() => {
      const el = document.getElementById("fin-mod-wishlists");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  };

  let activeBdayTab = "list"; // list | form | import
  let editingBdayId = null;

  window.openBirthdaysModal = function (tab = "list", editId = null) {
    activeBdayTab = tab;
    editingBdayId = editId;
    if (tab === "form") fillBirthdayForm(editId);
    renderBirthdaysModal();
    openModal("modal-birthdays");
  };

  window.switchBirthdaysTab = function (tab) {
    activeBdayTab = tab;
    if (tab === "form" && !editingBdayId) fillBirthdayForm(null);
    renderBirthdaysModal();
  };

  function populateBdayWishSelects(selectedCat, selectedItemId) {
    const catSel = document.getElementById("bd-wish-cat");
    if (!catSel) return;
    const cats = Array.isArray(state.wishCategories) ? state.wishCategories : [];
    catSel.innerHTML =
      `<option value="">Не привязывать</option>` +
      cats.map((c) => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("") +
      `<option value="__new__">+ Создать новую категорию для этого человека</option>`;
    catSel.value = (selectedCat && cats.includes(selectedCat)) ? selectedCat : "";
    populateBdayWishItems(selectedItemId);
  }

  window.populateBdayWishItems = function (selectedItemId = null) {
    const catVal = document.getElementById("bd-wish-cat")?.value || "";
    const wrap = document.getElementById("bd-wish-item-wrap");
    const itemSel = document.getElementById("bd-wish-item");
    if (!wrap || !itemSel) return;
    if (!catVal || catVal === "__new__") {
      wrap.style.display = "none";
      itemSel.innerHTML = `<option value="">Вся категория</option>`;
      return;
    }
    const items = (state.wishlists || []).filter((w) => w.cat === catVal && !w.bought);
    wrap.style.display = "block";
    itemSel.innerHTML = `<option value="">Вся категория (${items.length} шт.)</option>` +
      items.map((w) => `<option value="${w.id}">${escapeHtml(w.title)}${w.price ? ` (${w.price} ${curSym()})` : ""}</option>`).join("");
    if (selectedItemId) itemSel.value = String(selectedItemId);
  };

  function fillBirthdayForm(editId) {
    editingBdayId = editId || null;
    const b = editId ? ensureBirthdays().find((x) => String(x.id) === String(editId)) : null;
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV("bd-name", b ? b.name : "");
    setV("bd-day", b ? b.day : "");
    setV("bd-month", b ? b.month : (new Date().getMonth() + 1));
    setV("bd-year", (b && b.year) ? b.year : "");
    setV("bd-remind", b ? (typeof b.remindBeforeDays === "number" ? b.remindBeforeDays : 3) : 3);
    setV("bd-note", (b && b.note) ? b.note : "");
    const btn = document.getElementById("bd-save-btn");
    if (btn) btn.textContent = b ? "Сохранить изменения" : "Сохранить день рождения";
    populateBdayWishSelects(b ? b.wishCat : "", b ? b.wishItemId : null);
  }

  window.saveBirthdayForm = function () {
    const name = (document.getElementById("bd-name")?.value || "").trim();
    const day = parseInt(document.getElementById("bd-day")?.value, 10);
    const month = parseInt(document.getElementById("bd-month")?.value, 10);
    const rawYear = (document.getElementById("bd-year")?.value || "").trim();
    const year = rawYear ? parseInt(rawYear, 10) : null;
    const remindBeforeDays = Math.max(0, parseInt(document.getElementById("bd-remind")?.value, 10) || 0);
    const note = (document.getElementById("bd-note")?.value || "").trim();
    let wishCat = document.getElementById("bd-wish-cat")?.value || "";
    const rawItemId = document.getElementById("bd-wish-item")?.value || "";
    const wishItemId = rawItemId ? Number(rawItemId) : null;

    if (!name) return uiAlert("Введите имя.");
    if (isNaN(day) || day < 1 || day > 31 || isNaN(month) || month < 1 || month > 12) {
      return uiAlert("Укажите корректный день и месяц.");
    }
    if (year !== null && (isNaN(year) || year < 1900 || year > 2100)) {
      return uiAlert("Год рождения должен быть в формате ГГГГ (например, 1998).");
    }

    if (wishCat === "__new__") {
      wishCat = `Подарки: ${name}`;
      if (!Array.isArray(state.wishCategories)) state.wishCategories = ["Общее"];
      if (!state.wishCategories.includes(wishCat)) state.wishCategories.push(wishCat);
    }

    const list = ensureBirthdays();
    if (editingBdayId) {
      const existing = list.find((x) => String(x.id) === String(editingBdayId));
      if (existing) {
        Object.assign(existing, { name, day, month, year, remindBeforeDays, wishCat, wishItemId, note });
      }
    } else {
      list.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        name, day, month, year, remindBeforeDays, wishCat, wishItemId, note
      });
    }
    if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
    state.calLayers.birthdays = true;

    editingBdayId = null;
    activeBdayTab = "list";
    saveState();
    renderAll();
    renderBirthdaysModal();
    showToast("День рождения сохранён");
  };

  window.deleteBirthday = async function (id) {
    if (!await uiConfirm("Удалить этот день рождения?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "birthdays", id);
    state.birthdays = ensureBirthdays().filter((x) => String(x.id) !== String(id));
    saveState();
    renderAll();
    renderBirthdaysModal();
  };

  window.importBirthdaysBatch = function () {
    const ta = document.getElementById("bd-import-text");
    const raw = ta ? ta.value : "";
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return uiAlert("Вставьте хотя бы одну строку вида «Мама 14.03» или «Саша 05.11.1998».");

    const list = ensureBirthdays();
    let added = 0;
    let skipped = 0;

    lines.forEach((line) => {
      // Match DD.MM.YYYY or DD.MM or DD/MM(/YYYY)
      const m = line.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
      if (!m) { skipped++; return; }
      const day = parseInt(m[1], 10);
      const month = parseInt(m[2], 10);
      let year = null;
      if (m[3]) {
        const yNum = parseInt(m[3], 10);
        year = yNum < 100 ? (yNum > 30 ? 1900 + yNum : 2000 + yNum) : yNum;
      }
      if (day < 1 || day > 31 || month < 1 || month > 12) { skipped++; return; }
      const name = line
        .replace(m[0], " ")
        .replace(/^[\s—–\-:,•*]+|[\s—–\-:,•*]+$/g, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      if (!name) { skipped++; return; }

      const exists = list.some((b) => b.name.toLowerCase() === name.toLowerCase() && b.day === day && b.month === month);
      if (exists) { skipped++; return; }

      list.push({
        id: Date.now() + Math.floor(Math.random() * 10000) + added,
        name, day, month, year,
        remindBeforeDays: 3,
        wishCat: "",
        wishItemId: null,
        note: ""
      });
      added++;
    });

    if (added > 0) {
      if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
      state.calLayers.birthdays = true;
      if (ta) ta.value = "";
      saveState();
      renderAll();
      activeBdayTab = "list";
      renderBirthdaysModal();
      showToast(`Добавлено: ${added}${skipped ? `, пропущено: ${skipped}` : ""}`);
    } else {
      uiAlert("Не удалось распознать даты. Используйте формат «Имя ДД.ММ» или «Имя ДД.ММ.ГГГГ».");
    }
  };

  function renderBirthdaysModal() {
    ["list", "form", "import"].forEach((t) => {
      const btn = document.getElementById("bd-tab-" + t);
      const pane = document.getElementById("bd-pane-" + t);
      if (btn) btn.classList.toggle("active", activeBdayTab === t);
      if (pane) pane.style.display = activeBdayTab === t ? "block" : "none";
    });
    if (activeBdayTab !== "list") return;

    const box = document.getElementById("bd-list-body");
    if (!box) return;
    const td = todayStr();
    const list = ensureBirthdays().map((b) => ({
      ...b,
      daysLeft: daysUntilBirthday(b.day, b.month, td)
    })).sort((a, b) => a.daysLeft - b.daysLeft);

    if (!list.length) {
      box.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">Дней рождения пока нет. Добавьте по одному или загрузите сразу списком во вкладке «Импорт».</div>`;
      return;
    }

    const curY = Number(td.slice(0, 4));
    box.innerHTML = list.map((b) => {
      const dateTxt = `${b.day} ${MONTHS_GEN_RU[b.month - 1] || b.month}`;
      const whenTxt = b.daysLeft === 0 ? "Сегодня" : b.daysLeft === 1 ? "Завтра" : `через ${b.daysLeft} дн.`;
      const targetY = (b.month < Number(td.slice(5, 7)) || (b.month === Number(td.slice(5, 7)) && b.day < Number(td.slice(8, 10)))) ? curY + 1 : curY;
      const ageTxt = b.year ? ` · исполнится ${Math.max(0, targetY - b.year)}` : "";
      const linkedItem = (b.wishItemId && Array.isArray(state.wishlists))
        ? state.wishlists.find((w) => w.id === b.wishItemId)
        : null;
      return `
        <div class="sub-card" style="margin-bottom:7px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="min-width:0; flex:1;">
              <div style="font-size:13px; font-weight:700;">${escapeHtml(b.name)}</div>
              <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
                ${dateTxt}${ageTxt} · <strong style="color:${b.daysLeft <= 3 ? "var(--accent-soft)" : "var(--text-muted)"};">${whenTxt}</strong>
              </div>
              ${b.wishCat ? `
                <div style="margin-top:5px;">
                  <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="openWishlistForBirthday('${escapeAttr(b.wishCat)}', ${b.wishItemId || "null"})">
                    Вишлист: ${escapeHtml(linkedItem ? linkedItem.title : b.wishCat)} ▸
                  </button>
                </div>` : ""}
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" class="mini-icon" onclick="openBirthdaysModal('form', ${b.id})" title="Редактировать">✎</button>
              <button type="button" class="mini-icon" onclick="deleteBirthday(${b.id})" title="Удалить">✕</button>
            </div>
          </div>
        </div>`;
    }).join("");
  }

  // ---------- 3. CALENDAR DAY DETAIL RENDER HELPER ----------
  window.renderCalendarExtrasForDay = function (ds) {
    const rhythms = ensureRhythms().filter((r) => r.enabled !== false);
    const bdays = window.getBirthdaysForDate(ds);
    const upcomingBdays = ds === todayStr() ? window.getUpcomingBirthdayReminders(ds).filter((b) => b.daysLeft > 0) : [];

    let out = "";

    if (bdays.length) {
      out += `<div class="cal-extra-block">` + bdays.map((b) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:3px 0;">
          <span style="font-size:12px; font-weight:700; color:var(--accent-soft);">День рождения: ${escapeHtml(b.name)}${b.turningAge !== null ? ` (${b.turningAge})` : ""}</span>
          ${b.wishCat ? `<button type="button" class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="openWishlistForBirthday('${escapeAttr(b.wishCat)}', ${b.wishItemId || "null"})">Вишлист ▸</button>` : ""}
        </div>`).join("") + `</div>`;
    }

    if (upcomingBdays.length) {
      out += `<div style="font-size:11px; color:var(--text-muted); margin-top:4px;">Скоро ДР: ` +
        upcomingBdays.map((b) => {
          const lbl = `${escapeHtml(b.name)} (через ${b.daysLeft} дн.)`;
          return b.wishCat
            ? `<a href="javascript:void(0)" style="color:var(--accent-soft); text-decoration:underline;" onclick="openWishlistForBirthday('${escapeAttr(b.wishCat)}', ${b.wishItemId || "null"})">${lbl}</a>`
            : lbl;
        }).join(", ") + `</div>`;
    }

    if (rhythms.length) {
      out += `<div class="cal-rhythm-bar">` + rhythms.map((r) => {
        const st = getRhythmStatusForDate(r, ds);
        const isDone = st && st.kind === "done";
        const isForecast = st && st.kind === "forecast";
        return `
          <button type="button" class="cal-rhythm-chip ${isDone ? "done" : (isForecast ? "forecast" : "")}" style="--rh-col:${escapeAttr(r.color || "#5b8def")};" onclick="toggleRhythmMarkForDate(${r.id}, '${ds}')">
            <span class="cal-rhythm-chip-dot"></span>
            <span>${escapeHtml(r.name)}${isDone ? " ✓" : (isForecast ? " · прогноз" : "")}</span>
          </button>`;
      }).join("") + `</div>`;
    }

    return out;
  };

  // ---------- 4. COLLAPSIBLE CUSTOM MARKS DRAWER BELOW BASE LAYERS ----------
  let calMarksDrawerOpen = false;

  window.toggleCalMarksDrawer = function () {
    calMarksDrawerOpen = !calMarksDrawerOpen;
    renderCalMarksDrawer();
  };

  window.renderCalMarksDrawer = function () {
    const drawer = document.getElementById("cal-marks-drawer");
    const toggleBtn = document.getElementById("btn-cal-marks-toggle");
    const rhythms = ensureRhythms();
    const layers = (state && state.calLayers) || {};
    const bdaysOn = layers.birthdays !== false;

    if (toggleBtn) {
      const activeCount = rhythms.filter((r) => r.enabled !== false).length + (bdaysOn ? 1 : 0);
      toggleBtn.textContent = calMarksDrawerOpen
        ? `Свои метки ▴`
        : `Свои метки${activeCount ? " (" + activeCount + ")" : ""} ▾`;
    }
    if (!drawer) return;
    drawer.style.display = calMarksDrawerOpen ? "block" : "none";
    if (!calMarksDrawerOpen) return;

    const markPills = rhythms.map((r) => {
      const on = r.enabled !== false;
      const col = escapeAttr(r.color || "#5b8def");
      return `
        <button type="button" class="cal-mark-pill ${on ? "active" : ""}" style="--rh-col:${col};" onclick="toggleRhythmEnabled(${r.id}, ${!on})">
          <span class="cal-mark-pill-dot" style="background:${col};"></span>
          <span>${escapeHtml(r.name)}</span>
        </button>`;
    }).join("");

    drawer.innerHTML = `
      <div class="cal-marks-drawer-inner">
        <div class="pill-row" style="margin-bottom:0;">
          <button type="button" class="cal-mark-pill ${bdaysOn ? "active" : ""}" style="--rh-col:var(--warning, #e5a93c);" onclick="toggleCalLayer('birthdays'); renderCalMarksDrawer();">
            <span class="cal-mark-pill-dot" style="background:var(--warning, #e5a93c);"></span>
            <span>Дни рождения</span>
          </button>
          ${markPills}
        </div>
        <div style="display:flex; gap:6px; margin-top:7px; flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 9px; font-size:10.5px;" onclick="openRhythmsModal()">Настроить метки</button>
          <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 9px; font-size:10.5px;" onclick="openBirthdaysModal('list')">Список ДР</button>
        </div>
      </div>`;
  };

})();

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

/**
 * Помощники (Акакий, Альфред, Джарвис): отмена задач из чата, ИИ-чат через Supabase Edge Function и локальные пуши.
 */
(function() {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const HELPER_CHAT_URL = SUPABASE_URL + "/functions/v1/helper-chat";

  function tryHandleCancelIntent(raw) {
    const low = raw.toLowerCase().replace(/ё/g, "е");
    if (!/(отмен|удал|убер|убра|вычерк|не буду|уничтож)/.test(low)) return false;

    const stopWords = new Set(["отмени", "отменить", "удали", "удалить", "убери", "убрать", "дела", "дело", "задачу", "задачи", "пожалуйста", "сегодня", "все", "эти", "эту", "это", "не", "буду", "надо", "нужно", "мне", "просто"]);
    const stems = low.split(/[^а-яa-z0-9]+/)
      .filter(w => w.length >= 3 && !stopWords.has(w))
      .map(w => w.length > 5 ? w.slice(0, w.length - 1) : w);

    const td = todayStr();
    const removedNames = [];
    if (stems.length === 0 && /(все|эти)/.test(low)) {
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

    const msg = removedNames.length
      ? `Убрано из плана: ${[...new Set(removedNames)].join(", ")}.`
      : "Не нашёл подходящих невыполненных дел для отмены. Назовите ключевое слово из названия задачи.";
    if (removedNames.length) {
      saveState();
      if (typeof renderAll === "function") renderAll();
      showToast(msg);
    }
    if (typeof appendButlerChatBubble === "function") {
      appendButlerChatBubble("user", raw);
      appendButlerChatBubble("bot", msg);
    } else {
      const rb = document.getElementById("bc-reply-box");
      if (rb) rb.textContent = msg;
    }
    return true;
  }

  // ---------- ПОМОЩНИК: ИИ-ЧАТ, ДЕЙСТВИЯ И УМНЫЕ УВЕДОМЛЕНИЯ ---------- / ALFRED / JARVIS: HEADER RESTORE, AI CHAT, ACTIONS & LOCAL NOTIFICATIONS ----------
  function ensureHelperVisibleInHeader() {
    if (!state || !state.uiPrefs) return;
    const wrap = document.getElementById("corner-helper-wrap");
    if (!wrap) return;
    const show = state.uiPrefs.showHelperFab !== false;
    wrap.classList.toggle("dismissed", !show);
    wrap.style.display = show ? "inline-flex" : "none";
  }

  // Fix broken v11 buildContextualHelperPhrase (t.title -> t.name, t.isMed -> t.medKey, g.items -> g.subitems)
  window.buildContextualHelperPhrase = function () {
    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Помощник", persona: "alfred" };
    const p = (h && h.persona) || "alfred";
    const hName = (h && h.name) || "Помощник";
    const addr = (state.profile && state.profile.addressForm && state.profile.addressForm.trim()) || (state.profile && state.profile.name) || "";
    const addrSuf = addr ? `, ${addr}` : "";
    const hr = new Date().getHours();
    const td = todayStr();
    const openTasks = (state.tasks || []).filter((t) => !t.done && !t.failed && t.date === td && !t.medKey);
    const dueMeds = (state.tasks || []).filter((t) => !t.done && !t.failed && t.date === td && !!t.medKey);

    if (p === "cat") {
      if (dueMeds.length) return `Пора выпить «${dueMeds[0].name}». Не тяни.`;
      if (!openTasks.length) return hr >= 18 ? `На сегодня всё закрыто. Можно сворачиваться и спать.` : `Задач на сегодня нет. Тишина и покой.`;
      if (openTasks.length === 1) return `Осталось одно дело: «${openTasks[0].name}». Добей и отдыхай.`;
      return `Дел на сегодня: ${openTasks.length}. Начни с «${openTasks[0].name}».`;
    }

    if (dueMeds.length) {
      if (p === "akakiy") return `Напоминание: пора принять «${dueMeds[0].name}».`;
      if (p === "jarvis") return `${addr ? addr + ", а" : "А"}ктивное напоминание о приёме препарата: ${dueMeds[0].name}.`;
      return `Позвольте напомнить${addrSuf}: пора принять «${dueMeds[0].name}».`;
    }
    if (hr >= 18) {
      if (!openTasks.length) {
        if (p === "akakiy") return `Все дела на сегодня выполнены.`;
        if (p === "jarvis") return `Добрый вечер${addrSuf}. План дня выполнен полностью.`;
        return `Добрый вечер${addrSuf}. Безупречный день — все задачи закрыты.`;
      }
      const names = openTasks.slice(0, 3).map((t) => `«${t.name}»`).join(", ");
      if (p === "akakiy") return `Добрый вечер${addrSuf}! Осталось совсем чуть-чуть: ${names}. Может, закроем хоть одно?`;
      if (p === "jarvis") return `Добрый вечер${addrSuf}. Незакрытых задач: ${openTasks.length} (${names}).`;
      return `Добрый вечер${addrSuf}. На сегодня ещё значатся: ${names}.`;
    }
    if (openTasks.length) {
      if (p === "akakiy") return `В плане ${openTasks.length} дел. Следующее: «${openTasks[0].name}».`;
      if (p === "jarvis") return `${addr ? addr + ", а" : "А"}ктивных задач: ${openTasks.length}. Приоритет: «${openTasks[0].name}».`;
      return `К вашим услугам${addrSuf}. В плане на сегодня ${openTasks.length} дел, ближайшее — «${openTasks[0].name}».`;
    }
    return p === "akakiy" ? `${hName} на посту${addrSuf}! План чист.` : `На данный момент все задачи закрыты${addrSuf}.`;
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

  // Clean helper chat modal (no analysis attachment clutter)
  function enhanceHelperChatModal() {
    const stray = document.getElementById("bc-attach-analysis-btn");
    if (stray && stray.parentNode) stray.parentNode.remove();
  }

  window.processButlerInput = async function () {
    const inp = document.getElementById("bc-user-msg");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return;

    if (typeof appendButlerChatBubble === "function") {
      appendButlerChatBubble("user", raw, { persist: true });
    }
    if (inp) inp.value = "";

    if (tryHandleCancelIntent(raw)) return;

    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const addr = (state.profile && state.profile.addressForm) || (state.profile && state.profile.name) || "";
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const ctx = {
      today: td,
      time: new Date().toTimeString().slice(0, 5),
      tasksToday: (state.tasks || []).filter((t) => t.date === td).map((t) => ({ name: t.name, done: t.done, failed: !!t.failed, time: t.time })),
      reminders: (state.reminders || []).slice(0, 10)
    };
    const recentHistory = (typeof getActiveHelperChatList === "function" ? getActiveHelperChatList() : [])
      .slice(-11, -1)
      .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.text }));

    const thinkingBubble = typeof appendButlerChatBubble === "function"
      ? appendButlerChatBubble("bot", "Думаю...", { persist: false })
      : null;

    try {
      const res = await fetch(HELPER_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
        body: JSON.stringify({
          message: raw,
          history: recentHistory,
          helperName: h.name || "Помощник",
          persona: h.persona || "alfred",
          addressForm: addr,
          context: ctx
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.reply) {
          if (thinkingBubble) thinkingBubble.textContent = data.reply;
          else if (typeof appendButlerChatBubble === "function") appendButlerChatBubble("bot", data.reply, { persist: false });
          if (typeof recordHelperChatMessage === "function") {
            recordHelperChatMessage("bot", data.reply);
            saveState();
          }
          executeHelperActions(data.actions || []);
          return;
        }
      }
    } catch (e) {}

    // Offline fallback
    if (thinkingBubble) thinkingBubble.remove();
    if (inp) inp.value = raw;
    if (typeof processButlerInputOffline === "function") processButlerInputOffline();
  };

  // Smart Native Local Notifications: cancel stale, fire ONLY for unfinished timed tasks & optional unfinished-tasks check-in, with cat icon
  function resolveNotifAt(logicalDs, timeStr) {
    if (!logicalDs || !timeStr) return null;
    const hNum = parseInt(String(timeStr).split(":")[0], 10);
    const wakeH = typeof getWakeHour === "function" ? getWakeHour() : 6;
    const wallDs = (!isNaN(hNum) && hNum < wakeH) ? addDaysToStr(logicalDs, 1) : logicalDs;
    const dt = new Date(`${wallDs}T${timeStr}:00`);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function formatAdvanceBody(remindBefore, timeStr, name) {
    const m = parseInt(remindBefore, 10) || 0;
    if (m >= 1440) return `Завтра в ${timeStr}: ${name}`;
    if (m === 60) return `Через 1 час (в ${timeStr}): ${name}`;
    if (m === 120) return `Через 2 часа (в ${timeStr}): ${name}`;
    if (m === 180) return `Через 3 часа (в ${timeStr}): ${name}`;
    if (m > 60) return `Через ${Math.round(m / 60)} ч (в ${timeStr}): ${name}`;
    return `Через ${m} мин (в ${timeStr}): ${name}`;
  }

  async function scheduleNativeHelperNotifications() {
    try {
      const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN || !state) return;

      try {
        const pending = await LN.getPending();
        if (pending && Array.isArray(pending.notifications) && pending.notifications.length) {
          await LN.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
        }
      } catch (e) {}

      if (state.uiPrefs && state.uiPrefs.showHelperFab === false) return;
      const perm = await LN.requestPermissions();
      if (!perm || perm.display !== "granted") return;

      const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Трекер2000", persona: "alfred" };
      const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
      const horizonEnd = addDaysToStr(td, 14);
      const now = Date.now();
      const notifs = [];
      const seenKeys = new Set();
      let tid = 9100;

      // 1. Explicit unfinished timed tasks (today + up to 14 days ahead) with advance reminders
      const upcomingTimed = (state.tasks || []).filter((t) =>
        t.date && t.date >= td && t.date <= horizonEnd && !t.done && !t.failed && !t.hidden && t.time
      );
      upcomingTimed.forEach((t) => {
        const at = resolveNotifAt(t.date, t.time);
        if (!at) return;
        const advMin = parseInt(t.remindBefore, 10) || 0;
        if (advMin > 0) {
          const advAt = new Date(at.getTime() - advMin * 60000);
          const advKey = `adv|${t.date}|${t.time}|${advMin}|${t.name}`;
          if (advAt.getTime() > now && !seenKeys.has(advKey)) {
            seenKeys.add(advKey);
            notifs.push({
              id: tid++,
              title: h.name || "Трекер2000",
              body: formatAdvanceBody(advMin, t.time, t.name),
              smallIcon: "ic_stat_cat",
              schedule: { at: advAt }
            });
          }
        }
        // Fire exact-time reminder when no advance reminder is set, OR when reminded a full day ahead
        if (advMin === 0 || advMin >= 1440) {
          const key = `${t.date}|${t.time}|${t.name}`;
          if (at.getTime() > now && !seenKeys.has(key)) {
            seenKeys.add(key);
            notifs.push({
              id: tid++,
              title: h.name || "Трекер2000",
              body: `${t.medKey ? "Приём препарата" : "По расписанию"} (${t.time}): ${t.name}`,
              smallIcon: "ic_stat_cat",
              schedule: { at }
            });
          }
        }
      });

      // 2. Recurring & repeating tasks with time + daily check-in for today + next 3 days
      const eveningEnabled = !state.uiPrefs || state.uiPrefs.helperEveningNotif !== false;
      const targetHour = (state.uiPrefs && parseInt(state.uiPrefs.helperNotifHour, 10)) || 19;
      const hh = String(targetHour).padStart(2, "0");

      for (let offset = 0; offset <= 3; offset++) {
        const ds = addDaysToStr(td, offset);
        const dObj = new Date(ds + "T12:00:00");
        const dow = dObj.getDay();
        const dom = dObj.getDate();

        const dayExplicitOpen = (state.tasks || []).filter((t) => t.date === ds && !t.done && !t.failed && !t.hidden && !t.medKey);
        const dayRecOpen = [];

        (state.recurring || []).forEach((r) => {
          if (!(r.days || []).includes(dow)) return;
          const explicit = (state.tasks || []).find((t) => t.date === ds && (t.recId === r.id || t.name === r.name));
          if (explicit && (explicit.done || explicit.failed || explicit.hidden)) return;
          if (!explicit) dayRecOpen.push(r.name);
          if (!r.time) return;
          const key = `${ds}|${r.time}|${r.name}`;
          if (seenKeys.has(key)) return;
          const at = resolveNotifAt(ds, r.time);
          if (at && at.getTime() > now) {
            seenKeys.add(key);
            notifs.push({
              id: tid++,
              title: h.name || "Трекер2000",
              body: `Регулярная задача (${r.time}): ${r.name}`,
              smallIcon: "ic_stat_cat",
              schedule: { at }
            });
          }
        });

        if (offset > 0) {
          (state.tasks || []).forEach((t) => {
            if (!t.time || !t.repeat || t.repeat === "none") return;
            let hit = false;
            if (t.repeat === "daily") hit = true;
            else if (t.repeat === "weekly" && typeof t.repeatDow === "number") hit = (dow === t.repeatDow);
            else if (t.repeat === "monthly" && typeof t.repeatDom === "number") hit = (dom === t.repeatDom);
            if (!hit) return;
            const at = resolveNotifAt(ds, t.time);
            if (!at) return;
            const advMin = parseInt(t.remindBefore, 10) || 0;
            if (advMin > 0) {
              const advAt = new Date(at.getTime() - advMin * 60000);
              const advKey = `adv|${ds}|${t.time}|${advMin}|${t.name}`;
              if (advAt.getTime() > now && !seenKeys.has(advKey)) {
                seenKeys.add(advKey);
                notifs.push({
                  id: tid++,
                  title: h.name || "Трекер2000",
                  body: formatAdvanceBody(advMin, t.time, t.name),
                  smallIcon: "ic_stat_cat",
                  schedule: { at: advAt }
                });
              }
            }
            if (advMin === 0 || advMin >= 1440) {
              const key = `${ds}|${t.time}|${t.name}`;
              if (at.getTime() > now && !seenKeys.has(key)) {
                seenKeys.add(key);
                notifs.push({
                  id: tid++,
                  title: h.name || "Трекер2000",
                  body: `По расписанию (${t.time}): ${t.name}`,
                  smallIcon: "ic_stat_cat",
                  schedule: { at }
                });
              }
            }
          });
        }

        const totalOpenNames = dayExplicitOpen.map((x) => x.name).concat(dayRecOpen);
        if (eveningEnabled && totalOpenNames.length > 0) {
          const checkAt = new Date(`${ds}T${hh}:00:00`);
          if (!isNaN(checkAt.getTime()) && checkAt.getTime() > now) {
            notifs.push({
              id: 9001 + offset,
              title: h.name || "Трекер2000",
              body: totalOpenNames.length === 1
                ? `Незавершённая задача: ${totalOpenNames[0]}`
                : `Незавершённых задач: ${totalOpenNames.length}. Ближайшая: ${totalOpenNames[0]}`,
              smallIcon: "ic_stat_cat",
              schedule: { at: checkAt }
            });
          }
        }
      }

      if (notifs.length) {
        notifs.sort((a, b) => a.schedule.at.getTime() - b.schedule.at.getTime());
        await LN.schedule({ notifications: notifs.slice(0, 48) });
      }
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

  function syncEnergySettingsUI() {
    const prefs = ensureEnergyPrefs();
    const chk = document.getElementById("chk-energy-prompt");
    const sel = document.getElementById("sel-energy-wake-hour");
    const bSel = document.getElementById("sel-day-boundary-hour");
    if (chk) chk.checked = !!prefs.enabled;
    if (sel) sel.value = String(prefs.wakeHour || 6);
    if (bSel) {
      const bh = prefs.dayBoundaryHour !== undefined && prefs.dayBoundaryHour !== null ? prefs.dayBoundaryHour : (prefs.wakeHour || 5);
      bSel.value = String(Math.min(8, Math.max(0, parseInt(bh, 10) || 0)));
    }
  }

  window.updateEnergyPromptPrefs = function() {
    const prefs = ensureEnergyPrefs();
    const chk = document.getElementById("chk-energy-prompt");
    const sel = document.getElementById("sel-energy-wake-hour");
    const bSel = document.getElementById("sel-day-boundary-hour");
    if (chk) prefs.enabled = !!chk.checked;
    if (sel) prefs.wakeHour = parseInt(sel.value, 10) || 6;
    if (bSel) prefs.dayBoundaryHour = parseInt(bSel.value, 10);
    saveState();
    if (typeof renderAll === "function") renderAll();
    showToast("Настройки времени дня сохранены");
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
      survival: "Лёгкий режим: только основное на сегодня",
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
    today: "Экран дня: ориентир, бюджет, калории и список задач. Кнопка «Одно дело» оставляет одну задачу.",
    farm: "Тут регулярные привычки и баллы. За выполненные дела и шаги капают баллы — их можно тратить на свои награды.",
    study: "В «Учёбе» собраны предметы ВУЗа, словари, грамматика и читалка. В книгах с полки «На иностранном» работает перевод по нажатию на слово.",
    body: "Вкладка «Тело»: замеры, автоматический шагомер и календарь цикла. Нажмите на любой день в календаре цикла или на столбик шагов, чтобы увидеть детали.",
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

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      setTimeout(() => window.checkMorningEnergyPrompt(), 500);
    }
  });

  // ---------- 1. SYNC FINANCE (BUDGET) & FARM (POINTS) VISIBILITY ----------
  function syncModuleVisibility() {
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

  function syncTodayWidgetsUI() {
    const cfg = ensureTodayWidgetsCfg();
    const b = document.getElementById("tw-chk-budget");
    const s = document.getElementById("tw-chk-shifts");
    const q = document.getElementById("tw-chk-quotes");
    const w = document.getElementById("tw-chk-weekly");
    const m = document.getElementById("tw-sel-weekly-mode");
    if (b) b.checked = cfg.budget !== false;
    if (s) s.checked = cfg.shifts !== false;
    if (q) q.checked = cfg.quotes !== false;
    if (w) w.checked = cfg.weekly !== false;
    if (m) m.value = cfg.weeklyMode === "tasks" ? "tasks" : "stats";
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

    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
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
        <div class="week-plan-day-row" style="cursor:pointer;" onclick="openDayPlanModal('${ds}')">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:${names.length ? '3px' : '0'};">
            <strong style="font-size:12px; color:${i === 0 ? 'var(--accent-soft)' : 'var(--text-primary)'};">${dayLbl}</strong>
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="font-size:10.5px; color:var(--text-muted);">${names.length ? names.length + ' дел' : 'свободно'}</span>
              <span class="week-add-pill" title="Добавить задачу" onclick="event.stopPropagation(); openTaskModal(null, '', 5, null, '${ds}')">+</span>
            </div>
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
    if (!title || !when) return uiAlert("Укажите текст напоминания и дату.");
    if (!Array.isArray(state.reminders)) state.reminders = [];
    state.reminders.push({ id: Date.now(), title, freq, when });
    if (tEl) tEl.value = "";
    if (wEl) wEl.value = "";
    const f = document.getElementById("today-rem-form");
    if (f) f.style.display = "none";
    saveState();
    renderTodayReminders();
    showToast("Напоминание добавлено");
  };

  window.renderTodayReminders = function() {
    const list = (state && Array.isArray(state.reminders)) ? state.reminders : [];
    const cnt = document.getElementById("today-rem-count");
    if (cnt) cnt.textContent = list.length;
    const box = document.getElementById("today-reminders-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px;">Напоминаний нет. Добавьте оплату связи, коммуналку или разовые дела.</div>`;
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


  TodayScreen.after(function () {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
    const mp = document.getElementById("mode-pill-btn");
    if (mp && state) {
      const mMap = { survival: "Лёгкий", normal: "Обычный", turbo: "Активный" };
      mp.textContent = mMap[state.dayMode] || "Обычный";
    }
  });



  setTimeout(() => {
    applyTodayWidgetToggles();
    renderWeeklyUpcomingTasks();
    renderTodayReminders();
  }, 550);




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
    }

    // Separate Finance module toggle from Today budget widget toggle
    const finOn = !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const budgetWidgetOn = !(state && state.todayWidgets && state.todayWidgets.budget === false);
    document.body.classList.toggle("no-finance-mode", !finOn);
    document.body.classList.toggle("no-budget-widget", !(finOn && budgetWidgetOn));
  }


  function syncSettingsGearUI() {
    const chk = document.getElementById("chk-farm-module");
    if (chk) chk.checked = isFarmEnabled();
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


  if (window.TodayScreen && typeof TodayScreen.after === "function") {
    TodayScreen.after(function () {
      scrubPointsUI();
    });
  }



  window.onBeforeOpenModal = function (id) {
    if (id === "modal-settings" || id === "modal-app-settings") {
      if (typeof window.syncDobInProfile === "function") window.syncDobInProfile();
      syncEnergySettingsUI();
      syncTodayWidgetsUI();
      syncSettingsGearUI();
    } else if (id === "modal-compass-item") {
      if (typeof window.upgradeOrientirModal === "function") window.upgradeOrientirModal();
    } else if (id === "modal-butler-chat") {
      if (typeof window.enhanceHelperChatModal === "function") window.enhanceHelperChatModal();
    }
  };
  window.renderHintForTab = renderHintForTab;
  window.applyTodayWidgetToggles = applyTodayWidgetToggles;

  window.isFarmEnabled = isFarmEnabled;
  window.scrubPointsUI = scrubPointsUI;
  window.syncModuleVisibility = syncModuleVisibility;
  window.updateTodayDateBadge = updateTodayDateBadge;
  window.syncEnergySettingsUI = syncEnergySettingsUI;

  function initUxEnhancements() {
    if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
    scrubPointsUI();
    syncModuleVisibility();
    updateTodayDateBadge();
    if (typeof window.enhanceSummaryCalendar === "function") window.enhanceSummaryCalendar();
    renderHintForTab("today");
    setTimeout(() => window.checkMorningEnergyPrompt(), 800);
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


  // ---------- 12. REORDERABLE MODULES ON "СЕГОДНЯ" SCREEN ----------
  const DEFAULT_TODAY_ORDER = [
    "today-mod-hero",
    "today-mod-tasks",
    "acc-progress-cal",
    "acc-weekly",
    "acc-recurring",
    "acc-reminders",
    "acc-quotes"
  ];
  const TODAY_BLOCK_LABELS = {
    "today-mod-hero": "Прогресс дня, бюджет и калории",
    "today-mod-tasks": "Задачи на сегодня",
    "acc-progress-cal": "Календарь",
    "acc-recurring": "Регулярные дела",
    "acc-reminders": "Напоминания",
    "acc-weekly": "План на неделю / Сводка",
    "acc-quotes": "Цитата дня"
  };

  function getTodayBlockOrder() {
    const saved = (state && state.uiPrefs && Array.isArray(state.uiPrefs.todayBlockOrder))
      ? state.uiPrefs.todayBlockOrder
      : [];
    const valid = saved.filter((id) => DEFAULT_TODAY_ORDER.includes(id));
    DEFAULT_TODAY_ORDER.forEach((id) => {
      if (!valid.includes(id)) valid.push(id);
    });
    return valid;
  }

  window.applyTodayBlockOrder = function () {
    const view = document.getElementById("view-today");
    if (!view) return;
    const order = getTodayBlockOrder();
    order.forEach((id) => {
      const el = document.getElementById(id);
      if (el && el.parentNode === view) {
        view.appendChild(el);
      }
    });

  };

  let _dragOrderId = null;

  window.openTodayOrderModal = function () {
    closeModal("modal-app-settings");
    renderTodayOrderModalList();
    openModal("modal-today-order");
  };

  window.moveTodayBlock = function (id, delta) {
    const order = getTodayBlockOrder();
    const idx = order.indexOf(id);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= order.length) return;
    const [moved] = order.splice(idx, 1);
    order.splice(nextIdx, 0, moved);
    if (!state.uiPrefs) state.uiPrefs = {};
    state.uiPrefs.todayBlockOrder = order;
    saveState();
    window.applyTodayBlockOrder();
    renderTodayOrderModalList();
  };

  window.resetTodayBlockOrder = function () {
    if (!state.uiPrefs) state.uiPrefs = {};
    state.uiPrefs.todayBlockOrder = DEFAULT_TODAY_ORDER.slice();
    saveState();
    window.applyTodayBlockOrder();
    renderTodayOrderModalList();
    showToast("Порядок блоков сброшен");
  };

  function renderTodayOrderModalList() {
    const box = document.getElementById("today-order-list");
    if (!box) return;
    const order = getTodayBlockOrder();
    box.innerHTML = order.map((id, idx) => `
      <div class="today-order-row" data-block-id="${id}">
        <span class="today-order-handle" title="Перетащите">≡</span>
        <span style="flex:1; font-size:13px; font-weight:600;">${TODAY_BLOCK_LABELS[id] || id}</span>
        <div style="display:flex; gap:4px;">
          <button type="button" class="mini-icon" ${idx === 0 ? "disabled style='opacity:0.35;'" : ""} onclick="moveTodayBlock('${id}', -1)">↑</button>
          <button type="button" class="mini-icon" ${idx === order.length - 1 ? "disabled style='opacity:0.35;'" : ""} onclick="moveTodayBlock('${id}', 1)">↓</button>
        </div>
      </div>
    `).join("");

    box.querySelectorAll(".today-order-row").forEach((row) => {
      const handle = row.querySelector(".today-order-handle");
      if (!handle) return;

      const startModalDrag = (ev) => {
        if (ev.type === "mousedown" && ev.button !== 0) return;
        if (ev.cancelable) ev.preventDefault();
        _dragOrderId = row.dataset.blockId;
        row.classList.add("dragging");

        const onMove = (e) => {
          if (e.cancelable) e.preventDefault();
          const pt = (e.touches && e.touches.length) ? e.touches[0] : e;
          const elUnder = document.elementFromPoint(pt.clientX, pt.clientY);
          const targetRow = elUnder && elUnder.closest ? elUnder.closest(".today-order-row") : null;
          if (!targetRow || targetRow === row) return;
          const targetId = targetRow.dataset.blockId;
          const curOrder = getTodayBlockOrder();
          const fromI = curOrder.indexOf(_dragOrderId);
          const toI = curOrder.indexOf(targetId);
          if (fromI === -1 || toI === -1 || fromI === toI) return;
          const [m] = curOrder.splice(fromI, 1);
          curOrder.splice(toI, 0, m);
          if (!state.uiPrefs) state.uiPrefs = {};
          state.uiPrefs.todayBlockOrder = curOrder;
          if (fromI < toI) targetRow.after(row);
          else targetRow.before(row);
        };

        const onUp = () => {
          row.classList.remove("dragging");
          window.removeEventListener("touchmove", onMove);
          window.removeEventListener("touchend", onUp);
          window.removeEventListener("touchcancel", onUp);
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          _dragOrderId = null;
          saveState();
          window.applyTodayBlockOrder();
          renderTodayOrderModalList();
        };

        window.addEventListener("touchmove", onMove, { passive: false });
        window.addEventListener("touchend", onUp, { passive: true });
        window.addEventListener("touchcancel", onUp, { passive: true });
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      };

      handle.addEventListener("touchstart", startModalDrag, { passive: false });
      handle.addEventListener("mousedown", startModalDrag);
    });
  }

  let _directDragBound = false;
  function bindTodayDirectLongPressDrag() {
    if (_directDragBound) return;
    const view = document.getElementById("view-today");
    if (!view) return;
    _directDragBound = true;

    let holdTimer = null;
    let draggingCard = null;
    let startX = 0, startY = 0;
    let suppressNextClick = false;

    const cancelHold = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    };

    const getPoint = (ev) => {
      if (ev.touches && ev.touches.length) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      if (ev.changedTouches && ev.changedTouches.length) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
      return { x: ev.clientX, y: ev.clientY };
    };

    const startHold = (ev) => {
      if (ev.type === "mousedown" && ev.button !== 0) return;
      if (ev.touches && ev.touches.length > 1) return;
      if (ev.target.closest("button, input, select, textarea, a, .cal-cell, .task-row, .week-plan-day-row, .chk")) return;
      const card = ev.target.closest("#today-mod-hero, #today-mod-tasks, #acc-progress-cal, #acc-weekly, #acc-recurring, #acc-reminders, #acc-quotes");
      if (!card || card.parentNode !== view) return;
      const inHeader = !!ev.target.closest(".card-header") || card.id === "today-mod-hero";
      if (!inHeader) return;

      const pt = getPoint(ev);
      startX = pt.x;
      startY = pt.y;
      cancelHold();

      holdTimer = setTimeout(() => {
        holdTimer = null;
        draggingCard = card;
        suppressNextClick = true;
        card.classList.add("today-block-dragging");
        view.classList.add("today-dragging-active");
        try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
      }, 340);
    };

    const onMove = (ev) => {
      if (!holdTimer && !draggingCard) return;
      const pt = getPoint(ev);
      if (holdTimer) {
        if (Math.hypot(pt.x - startX, pt.y - startY) > 10) {
          cancelHold();
        }
        return;
      }
      if (!draggingCard) return;
      if (ev.cancelable) ev.preventDefault();

      if (pt.y < 95) window.scrollBy(0, -12);
      else if (pt.y > window.innerHeight - 105) window.scrollBy(0, 12);

      const cards = DEFAULT_TODAY_ORDER
        .map((id) => document.getElementById(id))
        .filter((el) => el && el.parentNode === view && el.style.display !== "none" && el !== draggingCard);

      for (const target of cards) {
        const rect = target.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (pt.y >= rect.top - 10 && pt.y <= rect.bottom + 10) {
          if (pt.y < midY) {
            if (target.previousElementSibling !== draggingCard) target.before(draggingCard);
          } else {
            if (target.nextElementSibling !== draggingCard) target.after(draggingCard);
          }
          break;
        }
      }
    };

    const finishDrag = () => {
      cancelHold();
      if (!draggingCard) return;
      draggingCard.classList.remove("today-block-dragging");
      view.classList.remove("today-dragging-active");
      draggingCard = null;

      const newOrder = [...view.children]
        .map((el) => el.id)
        .filter((id) => DEFAULT_TODAY_ORDER.includes(id));
      DEFAULT_TODAY_ORDER.forEach((id) => {
        if (!newOrder.includes(id)) newOrder.push(id);
      });
      if (!state.uiPrefs) state.uiPrefs = {};
      state.uiPrefs.todayBlockOrder = newOrder;
      saveState();
      showToast("Порядок блоков сохранён");
      setTimeout(() => { suppressNextClick = false; }, 160);
    };

    view.addEventListener("click", (ev) => {
      if (suppressNextClick) {
        ev.preventDefault();
        ev.stopPropagation();
        suppressNextClick = false;
      }
    }, true);

    view.addEventListener("contextmenu", (ev) => {
      if (holdTimer || draggingCard) ev.preventDefault();
    });

    view.addEventListener("touchstart", startHold, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", finishDrag, { passive: true });
    window.addEventListener("touchcancel", finishDrag, { passive: true });

    view.addEventListener("mousedown", startHold);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", finishDrag);
  }

  TodayScreen.after(function () {
    window.applyTodayBlockOrder();
    bindTodayDirectLongPressDrag();
  });
})();
