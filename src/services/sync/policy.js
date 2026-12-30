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
