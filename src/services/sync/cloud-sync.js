/**
 * Облачная синхронизация через Supabase (автоматическая двусторонняя синхронизация между устройствами),
 * проверка обновлений и единая точка старта приложения (bootstrapApp).
 */
(function() {
  const APP_VERSION = "2.13.7";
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
