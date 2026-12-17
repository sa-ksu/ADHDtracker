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
