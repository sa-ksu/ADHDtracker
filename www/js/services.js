/**
 * Снимки состояния и облегчённая копия для localStorage.
 * Книги, медицинские файлы и вложенные снимки в копии не попадают.
 * Функции не меняют переданный state.
 * @namespace StateStore
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.StateStore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * Кладёт снимок текущего дня и оставляет не больше maxDays дат.
   * Ключи — строки `YYYY-MM-DD`, лишние удаляются с самой старой.
   * @param {object} state Полное состояние приложения.
   * @param {string} today Дата снимка, `YYYY-MM-DD`.
   * @param {number} [maxDays=7] Сколько снимков хранить.
   * @returns {Object<string, object>} Новая карта снимков.
   */
  function retainSnapshots(state, today, maxDays) {
    const limit = maxDays || 7;
    const snapshots = Object.assign({}, (state && state.snapshots) || {});
    const snapCopy = clone(state);
    delete snapCopy.snapshots;
    delete snapCopy.readerBooks;
    delete snapCopy.medicalFiles;
    snapshots[today] = snapCopy;
    const keys = Object.keys(snapshots).sort();
    while (keys.length > limit) delete snapshots[keys.shift()];
    return snapshots;
  }

  /**
   * Копия состояния для localStorage: без книг, медфайлов и снимков.
   * @param {object} state Полное состояние приложения.
   * @returns {object}
   */
  function localMirror(state) {
    const mirror = clone(state);
    delete mirror.readerBooks;
    delete mirror.medicalFiles;
    delete mirror.snapshots;
    return mirror;
  }

  return { retainSnapshots, localMirror };
});

/**
 * Одна точка записи состояния.
 * Слои подписываются на beforeSave / afterSave и не подменяют saveState.
 * beforeSave может вернуть функцию, она вызовется после записи даже если запись упала.
 * @namespace Persist
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Persist = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const befores = [];
  const afters = [];

  /**
   * @param {function(): (function(): void)|void} fn
   */
  function beforeSave(fn) {
    befores.push(fn);
  }

  /**
   * @param {function(): void} fn
   */
  function afterSave(fn) {
    afters.push(fn);
  }

  /**
   * @param {function(): void} write
   */
  function run(write) {
    const restores = [];
    befores.forEach((fn) => {
      const restore = fn();
      if (typeof restore === "function") restores.push(restore);
    });
    try {
      write();
    } finally {
      restores.reverse().forEach((fn) => {
        try { fn(); } catch (err) { console.error(err); }
      });
    }
    afters.forEach((fn) => {
      try { fn(); } catch (err) { console.error(err); }
    });
  }

  return { beforeSave, afterSave, run };
});

/**
 * Правила облачной синхронизации.
 * Пустое облако уезжает с устройства, пустое устройство забирает облако.
 * Если данные есть с обеих сторон, списки с id склеиваются, а не затираются целиком.
 * @namespace SyncPolicy
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.SyncPolicy = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  /**
   * Есть ли на устройстве данные, которые нельзя затереть пустым облаком.
   * Считаются пройденный онбординг, задачи, операции и ненулевые баллы.
   * @param {object|null|undefined} state
   * @returns {boolean}
   */
  function hasMeaningfulLocalData(state) {
    if (!state) return false;
    return !!(
      state.onboardingCompleted ||
      (state.tasks && state.tasks.length > 0) ||
      (state.transactions && state.transactions.length > 0) ||
      (state.points && state.points > 0)
    );
  }

  const ID_LISTS = [
    "tasks", "transactions", "habits", "bundles", "recurring", "reminders",
    "brainDump", "movies", "books", "pointsLog", "foodLog", "medications",
    "quests", "wishlists", "vaultItems", "medFolders", "doctors", "workouts", "customWorkouts", "calendarRhythms", "birthdays", "salaryRules", "customDishes"
  ];

  /**
   * Куда деть две копии при входе.
   * Пустое облако — push. На устройстве нет своих данных — pull.
   * Иначе merge: списки склеиваются.
   * @param {{ cloudHasState?: boolean, cloudTs?: number, localTs?: number, localHasData?: boolean }} input
   * @returns {"push"|"pull"|"merge"}
   */
  function decide(input) {
    if (!input || !input.cloudHasState) return "push";
    if (!input.localHasData) return "pull";
    return "merge";
  }

  /**
   * Помечает удалённую запись, чтобы второе устройство не вернуло её при склейке.
   * @param {object} state
   * @param {string} bucket Имя списка, например "tasks".
   * @param {string|number} id
   * @param {number} [now]
   * @returns {object}
   */
  function noteDeleted(state, bucket, id, now) {
    if (!state || id == null || id === "" || !bucket) return state;
    if (!state.tombstones || typeof state.tombstones !== "object") state.tombstones = {};
    if (!state.tombstones[bucket]) state.tombstones[bucket] = {};
    state.tombstones[bucket][String(id)] = typeof now === "number" ? now : Date.now();
    return state;
  }

  function mergeTombstones(localTombs, remoteTombs) {
    const out = {};
    [localTombs, remoteTombs].forEach((src) => {
      if (!src) return;
      Object.keys(src).forEach((bucket) => {
        if (!out[bucket]) out[bucket] = {};
        const ids = src[bucket] || {};
        Object.keys(ids).forEach((id) => {
          const ts = Number(ids[id]) || 0;
          if (!out[bucket][id] || ts > out[bucket][id]) out[bucket][id] = ts;
        });
      });
    });
    return out;
  }

  function mergeIdList(localList, remoteList, localTs, remoteTs, tombs) {
    const local = Array.isArray(localList) ? localList : [];
    const remote = Array.isArray(remoteList) ? remoteList : [];
    const sample = local.concat(remote).find((item) => item && typeof item === "object" && item.id != null);
    if (!sample) return (remoteTs >= localTs ? remote : local).slice();
    const map = new Map();
    function add(list, ts) {
      list.forEach((item) => {
        if (!item || item.id == null) return;
        const id = String(item.id);
        if (tombs && tombs[id] && tombs[id] >= ts) return;
        const prev = map.get(id);
        if (!prev || ts >= prev.ts) map.set(id, { item: item, ts: ts });
      });
    }
    add(local, localTs);
    add(remote, remoteTs);
    const latest = Math.max(localTs || 0, remoteTs || 0);
    return Array.from(map.values())
      .filter(({ item }) => !(tombs && tombs[String(item.id)] && tombs[String(item.id)] >= latest))
      .map(({ item }) => item);
  }

  function mergePoints(local, remote, localTs, remoteTs) {
    const remoteNewer = (remoteTs || 0) >= (localTs || 0);
    const newer = remoteNewer ? remote : local;
    const older = remoteNewer ? local : remote;
    const seen = new Set((newer.pointsLog || []).map((entry) => String(entry.id)));
    let delta = 0;
    (older.pointsLog || []).forEach((entry) => {
      if (!entry || entry.id == null || seen.has(String(entry.id))) return;
      const pts = Number(entry.pts) || 0;
      delta += entry.type === "spend" ? -pts : pts;
    });
    return (Number(newer.points) || 0) + delta;
  }

  /**
   * Склеивает две полные копии состояния.
   * Скаляры берутся у более свежей копии. Списки с id объединяются.
   * Книги и медфайлы остаются с устройства: в облаке их нет.
   * @param {object} local
   * @param {object} remote
   * @param {number} localTs
   * @param {number} remoteTs
   * @returns {object}
   */
  function mergeStates(local, remote, localTs, remoteTs) {
    const remoteNewer = (remoteTs || 0) >= (localTs || 0);
    const base = JSON.parse(JSON.stringify(remoteNewer ? remote : local));
    const tombs = mergeTombstones(local && local.tombstones, remote && remote.tombstones);
    base.tombstones = tombs;
    ID_LISTS.forEach((key) => {
      base[key] = mergeIdList(local && local[key], remote && remote[key], localTs || 0, remoteTs || 0, tombs[key]);
    });
    base.points = mergePoints(local || {}, remote || {}, localTs || 0, remoteTs || 0);
    base.readerBooks = local && Array.isArray(local.readerBooks) ? local.readerBooks : (base.readerBooks || []);
    base.medicalFiles = local && Array.isArray(local.medicalFiles) ? local.medicalFiles : (base.medicalFiles || []);
    const capTombs = (tombs && tombs.committedAutoPayouts) || {};
    const capSet = new Set([
      ...(Array.isArray(local && local.committedAutoPayouts) ? local.committedAutoPayouts : []),
      ...(Array.isArray(remote && remote.committedAutoPayouts) ? remote.committedAutoPayouts : [])
    ]);
    Object.keys(capTombs).forEach((k) => capSet.delete(k));
    base.committedAutoPayouts = [...capSet];
    base.uiPrefs = Object.assign({}, remoteNewer ? (local && local.uiPrefs) : (remote && remote.uiPrefs), remoteNewer ? (remote && remote.uiPrefs) : (local && local.uiPrefs));
    base.energyPrompt = Object.assign({}, remoteNewer ? (local && local.energyPrompt) : (remote && remote.energyPrompt), remoteNewer ? (remote && remote.energyPrompt) : (local && local.energyPrompt));
    base.helperChats = Object.assign({}, remoteNewer ? (local && local.helperChats) : (remote && remote.helperChats), remoteNewer ? (remote && remote.helperChats) : (local && local.helperChats));
    base._updatedAt = Math.max(localTs || 0, remoteTs || 0);
    return base;
  }

  /**
   * Копия состояния для строки user_states.
   * Снимает снимки, книги и медфайлы. При включённом шифровании сейфа
   * обнуляет vaultItems и profile.bio, шифроблок vaultEncrypted оставляет.
   * @param {object} state
   * @param {number} [now] Метка _updatedAt. Без аргумента берётся Date.now().
   * @returns {object}
   */
  function sanitizeCloudPayload(state, now) {
    const copy = JSON.parse(JSON.stringify(state));
    delete copy.snapshots;
    delete copy.readerBooks;
    delete copy.medicalFiles;
    if (copy.vaultEncrypted && copy.vaultEncrypted.ct) {
      copy.vaultItems = [];
      if (copy.profile) copy.profile.bio = "";
    }
    copy._updatedAt = typeof now === "number" ? now : Date.now();
    return copy;
  }

  return { hasMeaningfulLocalData, decide, noteDeleted, mergeStates, sanitizeCloudPayload };
});

/**
 * Дорисовка экрана «Сегодня» после основного рендера.
 * Слои регистрируют шаг через after, а не подменяют renderToday.
 * @namespace TodayScreen
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TodayScreen = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const steps = [];

  /**
   * @param {function(): void} fn
   */
  function after(fn) {
    steps.push(fn);
  }

  function flush() {
    steps.forEach((fn) => {
      try { fn(); } catch (err) { console.error(err); }
    });
  }

  return { after, flush };
});

/**
 * Кастомные модальные диалоги (uiAlert, uiConfirm, uiPrompt) вместо системных alert/confirm/prompt.
 */
(function() {
  // ---------- 1. CUSTOM DIALOGS ----------
  let _uidResolve = null;
  function _closeUiDialog(val) {
    const bd = document.getElementById("modal-ui-dialog");
    if (bd) bd.classList.remove("show");
    const r = _uidResolve;
    _uidResolve = null;
    if (r) r(val);
  }
  function _openUiDialog(mode, msg, defVal, title) {
    return new Promise(resolve => {
      _uidResolve = resolve;
      const bd = document.getElementById("modal-ui-dialog");
      const tEl = document.getElementById("uid-title");
      const mEl = document.getElementById("uid-msg");
      const inp = document.getElementById("uid-input");
      const bCancel = document.getElementById("uid-btn-cancel");
      const bOk = document.getElementById("uid-btn-ok");

      tEl.textContent = title || (mode === "confirm" ? "Подтверждение" : mode === "prompt" ? "Ввод данных" : "Уведомление");
      mEl.textContent = String(msg || "");
      inp.style.display = mode === "prompt" ? "block" : "none";
      bCancel.style.display = mode === "alert" ? "none" : "inline-flex";
      bOk.textContent = mode === "confirm" ? "Да" : "Готово";

      if (mode === "prompt") {
        inp.value = defVal !== undefined && defVal !== null ? String(defVal) : "";
        setTimeout(() => { inp.focus(); inp.select(); }, 40);
      }

      bOk.onclick = () => _closeUiDialog(mode === "prompt" ? inp.value : true);
      bCancel.onclick = () => _closeUiDialog(mode === "prompt" ? null : false);
      inp.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); bOk.click(); }
        if (e.key === "Escape") { e.preventDefault(); bCancel.click(); }
      };
      bd.classList.add("show");
    });
  }
  window.uiAlert = function(msg, title) { return _openUiDialog("alert", msg, "", title || "Уведомление"); };
  window.uiConfirm = function(msg, title) { return _openUiDialog("confirm", msg, "", title || "Подтверждение"); };
  window.uiPrompt = function(msg, defVal, title) { return _openUiDialog("prompt", msg, defVal || "", title || "Ввод"); };

})();
