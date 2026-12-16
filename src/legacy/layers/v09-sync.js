/**
 * Вход через Supabase и фоновая отправка состояния.
 * Решение pull/push и состав JSON делегирует SyncPolicy. Книги и медфайлы в облако не кладёт.
 */
// ===== EXTRACTED: v9-t2000-patch =====
// ==================== 23. V9: TREKER2000 (SUPABASE AUTH + SYNC, UPDATES, 320+ MOVIES, FOOD PORTIONS, PEDOMETER) ====================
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

  const _origOpenFoodItemV9 = window.openFoodItemEntry;
  window.openFoodItemEntry = function(matchIdx) {
    _origOpenFoodItemV9(matchIdx);
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const savedG = getSavedPortionGrams(name);
    if (savedG) {
      const gEl = document.getElementById("fm-grams");
      if (gEl) gEl.value = String(savedG);
      if (window.updateFoodCalcPreview) updateFoodCalcPreview();
    }
  };

  const _origCommitFoodV9 = window.commitFoodEntry;
  window.commitFoodEntry = function() {
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const grams = parseFloat(document.getElementById("fm-grams")?.value);
    if (name && !isNaN(grams) && grams > 0) {
      savePortionGrams(name, grams);
    }
    _origCommitFoodV9();
  };

  // ---------- 4. MOVIES OVERHAUL (310+ DB, GENRES/AGE/YEAR IN MY LIST, STRICT SORT, BATCH IMPORT) ----------
  const ALL_MV_GENRES = ["Драма","Комедия","Триллер","Фантастика","Криминал","Детектив","Приключения","Боевик","Анимация","Мелодрама","Военный","Биография","Фэнтези","Ужасы","Авторское"];
  let activeMyMovieGenre = "Все";
  let modalPickedGenres = new Set();

  // Retrieve full curated catalog (v8 140 + v9 170 = 310+)
  // Note: v8's CURATED_MOVIES is scoped inside v8 IIFE, so we combine cleanly by overriding renderMovieRecs & actOnMovieRec with our complete list!
  // Let's also keep the first 140 movies accessible by capturing them or storing full 310 directly?
  // Wait: let's inject EXTRA_MOVIES_V9 directly into v8's CURATED_MOVIES via string merge below!

  function renderMovieModalGenres() {
    const box = document.getElementById("mv-modal-genres");
    if (!box) return;
    box.innerHTML = ALL_MV_GENRES.map(g => `
      <span class="genre-chip ${modalPickedGenres.has(g) ? "active" : ""}" onclick="toggleMovieModalGenre('${g}')">${g}</span>
    `).join("");
  }
  window.toggleMovieModalGenre = function(g) {
    if (modalPickedGenres.has(g)) modalPickedGenres.delete(g);
    else modalPickedGenres.add(g);
    renderMovieModalGenres();
  };

  window.openMovieModal = function(editId = null) {
    document.getElementById("mv-edit-id").value = editId || "";
    modalPickedGenres = new Set();
    if (editId) {
      const m = (state.movies || []).find(x => String(x.id) === String(editId));
      if (!m) return;
      document.getElementById("mv-modal-title").textContent = "Редактировать фильм";
      document.getElementById("mv-title").value = m.title || "";
      document.getElementById("mv-year").value = m.year || "";
      document.getElementById("mv-status").value = m.watched ? "watched" : (m.status || "want");
      document.getElementById("mv-age").value = m.age || "";
      document.getElementById("mv-rating").value = m.rating || "";
      document.getElementById("mv-note").value = m.note || "";
      document.getElementById("mv-is-ru").checked = !!m.ru;
      (m.genres || []).forEach(g => modalPickedGenres.add(g));
    } else {
      document.getElementById("mv-modal-title").textContent = "Новый фильм или сериал";
      document.getElementById("mv-title").value = "";
      document.getElementById("mv-year").value = "";
      document.getElementById("mv-status").value = "want";
      document.getElementById("mv-age").value = "";
      document.getElementById("mv-rating").value = "";
      document.getElementById("mv-note").value = "";
      document.getElementById("mv-is-ru").checked = false;
    }
    renderMovieModalGenres();
    openModal("modal-movie");
  };

  window.saveMovieModal = function() {
    const editId = document.getElementById("mv-edit-id").value;
    const title = document.getElementById("mv-title").value.trim();
    if (!title) return uiAlert("Введи название фильма.");
    const year = document.getElementById("mv-year").value.trim();
    const status = document.getElementById("mv-status").value;
    const age = document.getElementById("mv-age").value;
    const rating = document.getElementById("mv-rating").value.trim();
    const note = document.getElementById("mv-note").value.trim();
    const ru = !!document.getElementById("mv-is-ru").checked;
    const genres = [...modalPickedGenres];
    const watched = status === "watched";
    if (!Array.isArray(state.movies)) state.movies = [];
    if (editId) {
      const m = state.movies.find(x => String(x.id) === String(editId));
      if (m) Object.assign(m, { title, year, status, watched, age, rating, note, genres, ru });
    } else {
      state.movies.unshift({ id: Date.now(), title, year, status, watched, age, rating, note, genres, ru });
    }
    saveState(); closeModal("modal-movie"); renderMoviesList();
    showToast("Фильм сохранён");
  };

  window.setMyMovieGenre = function(g) {
    activeMyMovieGenre = g;
    renderMoviesList();
  };

  function renderOneMovieRow(m) {
    const statusLabels = { want: "В планах", watching: "Смотрю", watched: "Просмотрено" };
    const st = m.watched ? "watched" : (m.status || "want");
    return `
      <div class="task-row">
        <div class="task-left" style="cursor:pointer;" onclick="toggleMovieWatched(${m.id})">
          <div class="chk ${m.watched ? 'done' : ''}">${m.watched ? '✓' : ''}</div>
          <div style="min-width:0;">
            <div class="task-name ${m.watched ? 'done' : ''}">${escapeHtml(m.title)}${m.year ? ` <span style="font-size:11px; color:var(--text-muted);">(${escapeHtml(String(m.year))})</span>` : ""}</div>
            <div class="task-meta">
              <span class="tag-pill">${statusLabels[st]}</span>
              ${m.age ? `<span class="tag-pill">${escapeHtml(m.age)}</span>` : ""}
              ${m.ru ? `<span class="tag-pill tag-green">Русское</span>` : ""}
              ${(m.genres || []).map(g => `<span class="tag-pill">${escapeHtml(g)}</span>`).join("")}
              ${m.rating ? `<span class="tag-pill">★ ${escapeHtml(m.rating)}/10</span>` : ""}
              ${m.note ? `<span>${escapeHtml(m.note)}</span>` : ""}
            </div>
          </div>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="openMovieModal(${m.id})">✎</button>
          <button class="mini-icon" onclick="deleteMovie(${m.id})">✕</button>
        </div>
      </div>`;
  }

  window.renderMoviesList = function() {
    const box = document.getElementById("movies-list");
    const pillsBox = document.getElementById("mv-my-genre-pills");
    if (!box) return;
    const all = state.movies || [];
    if (pillsBox) {
      const usedGenres = ["Все", ...ALL_MV_GENRES.filter(g => all.some(m => (m.genres || []).includes(g) || (m.note || "").includes(g)))];
      pillsBox.innerHTML = usedGenres.map(g => `<button class="seg-pill ${activeMyMovieGenre === g ? "active" : ""}" onclick="setMyMovieGenre('${g}')">${g}</button>`).join("");
    }
    const q = (document.getElementById("mv-my-search")?.value || "").trim().toLowerCase();
    const filtered = all.filter(m => {
      if (activeMyMovieGenre !== "Все") {
        const hasG = (m.genres || []).includes(activeMyMovieGenre) || (m.note || "").includes(activeMyMovieGenre);
        if (!hasG) return false;
      }
      if (q && !(m.title || "").toLowerCase().includes(q) && !(m.note || "").toLowerCase().includes(q)) return false;
      return true;
    });
    if (!filtered.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Фильмов по фильтру нет. Нажми «+ Фильм» или загляни в «Рекомендации».</div>`;
      return;
    }
    // Strict sorting: watching -> want -> watched!
    const watching = filtered.filter(m => !m.watched && m.status === "watching");
    const want = filtered.filter(m => !m.watched && m.status !== "watching");
    const watched = filtered.filter(m => m.watched || m.status === "watched");

    let out = "";
    const activePart = [...watching, ...want];
    if (activePart.length) {
      out += activePart.map(renderOneMovieRow).join("");
    }
    if (watched.length) {
      out += `<div class="mv-section-divider">Просмотрено (${watched.length})</div>`;
      out += watched.map(renderOneMovieRow).join("");
    }
    box.innerHTML = out;
  };

  window.openMovieImportModal = function() {
    document.getElementById("mvi-text").value = "";
    openModal("modal-movie-import");
  };

  function parseMoviesTextAndAdd(rawText, defStatus, defGenre) {
    if (!Array.isArray(state.movies)) state.movies = [];
    const trimmed = (rawText || "").trim();
    if (!trimmed) return 0;
    let added = 0;
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        const arr = Array.isArray(parsed) ? parsed : (parsed.movies || []);
        arr.forEach(item => {
          if (!item || !item.title) return;
          const st = item.status || defStatus;
          state.movies.unshift({
            id: Date.now() + Math.random(),
            title: String(item.title).trim(),
            year: item.year ? String(item.year) : "",
            status: st, watched: st === "watched" || !!item.watched,
            age: item.age || "", rating: item.rating || "", note: item.note || "",
            genres: Array.isArray(item.genres) && item.genres.length ? item.genres : (defGenre ? [defGenre] : []),
            ru: !!item.ru
          });
          added++;
        });
        return added;
      } catch (e) {}
    }
    trimmed.split(/\r?\n/).map(s => s.trim()).filter(Boolean).forEach(line => {
      const parts = line.split("|").map(p => p.trim());
      let titleRaw = parts[0] || "";
      let year = "";
      const ym = titleRaw.match(/\((\d{4})\)\s*$/);
      if (ym) { year = ym[1]; titleRaw = titleRaw.replace(/\(\d{4}\)\s*$/, "").trim(); }
      if (!titleRaw) return;
      const genres = parts[1] ? parts[1].split(/[,;]/).map(s => s.trim()).filter(Boolean) : (defGenre ? [defGenre] : []);
      const age = parts[2] || "";
      const note = parts[3] || "";
      state.movies.unshift({
        id: Date.now() + Math.random(),
        title: titleRaw, year, status: defStatus, watched: defStatus === "watched",
        age, rating: "", note, genres, ru: false
      });
      added++;
    });
    return added;
  }

  window.runMovieBatchImport = function() {
    const raw = document.getElementById("mvi-text").value;
    const defSt = document.getElementById("mvi-status").value;
    const defG = document.getElementById("mvi-def-genre").value;
    const cnt = parseMoviesTextAndAdd(raw, defSt, defG);
    if (!cnt) return uiAlert("Не удалось распознать ни одного фильма.");
    saveState(); closeModal("modal-movie-import"); renderMoviesList();
    showToast(`Импортировано фильмов: ${cnt}`);
  };

  window.importMoviesFromFile = function(input) {
    const file = input.files[0];
    if (!file) return;
    const defSt = document.getElementById("mvi-status").value;
    const defG = document.getElementById("mvi-def-genre").value;
    const reader = new FileReader();
    reader.onload = (e) => {
      const cnt = parseMoviesTextAndAdd(e.target.result, defSt, defG);
      if (!cnt) return uiAlert("Файл пуст или не распознан.");
      saveState(); closeModal("modal-movie-import"); renderMoviesList();
      showToast(`Загружено фильмов из файла: ${cnt}`);
    };
    reader.readAsText(file);
  };

  // (v9 sec 5 removed — replaced by NativeStepPlugin)

  // ---------- 6. BOOTSTRAP INTEGRATION ----------
  const _origBootV9 = window.bootstrapApp;
  window.bootstrapApp = async function() {
    await _origBootV9();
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
