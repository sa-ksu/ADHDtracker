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
