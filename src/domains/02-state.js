// ==================== 3. 3-TIER PERSISTENT MEMORY & STATE INITIALIZATION ====================
const DB_NAME = "PersonalLifeTrackerFriendsV1";
const STORE_NAME = "app_state";
const LS_BACKUP_KEY = "personal_life_tracker_friends_v1";

let dbInstance = null;
let state = null;
let lastUndo = null;
let farmMode = "earn";
let openHabitCats = {};
let expandedBundles = {};
let expandedQuests = {};
let bndFilterCat = "Все";
let curTxType = "expense";
let selectedTxCat = "Продукты";
let calViewDate = new Date();
let selectedCalDay = null;
let cycleViewDate = new Date();
let selectedCycleDayStr = todayStr();
let finViewDate = new Date();
let selectedFinCalDay = todayStr();
let recViewMode = "all";
let singleFocusMode = false;
let singleFocusIdx = 0;
let templateDraftItems = [];
let pendingWordImgData = "";
let fcmActiveType = "expense";
let openWishCats = {};
let vaultBioEditing = false;

let activeStudyTab = "lang:en";
let activeCustomTrackerId = null;
let activeLangId = "en";
let activeLangMainTab = "words";
let activeWordsSubTab = "learn";
let wordSessionMode = "new";
let wordCatLevelFilter = "ALL";
let wordStatusFilter = "ALL";
let srsCurWordId = null;
let srsRevealed = false;
let srsMatchState = null;
let verbsCurId = null;
let verbsRevealed = false;

let gramLvlFilter = "ALL";
let activeGramTopicId = null;
let gramGameMode = "choice";
let gramSessionSize = 10;
let gramSessionQueue = [];
let gramSessionIdx = 0;
let gramSessionScore = 0;
let gramCurAnswered = null;
let gramBuilderPicked = [];
let gramMatchState = null;
let gramErrorPickedIdx = null;

let activeReaderFolder = "unread";
let activeReaderBookId = null;
let activeReaderChapterIdx = 0;
let readerFlowMode = "pages";
let readerFontSize = 15;
let readerTimerPresetMin = 15;
let readerTimerRemSec = 900;
let readerTimerInterval = null;
let activeBookDetailSub = "chapters";
let lastSelectedReaderText = "";

function curSym() {
  return (state && state.profile && state.profile.currency) ? state.profile.currency : "₽";
}

(async function requestPersistentStorage() {
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
})();

function compressImageDataURL(file, maxDim = 260, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(ev.target.result);
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function hydrateBundledWords(rawList) {
  return (rawList || []).map(row => ({
    id: row[0], f: row[1], b: row[2], cat: row[3] || "Базовое", lvl: row[4] || "A1",
    ex: "", img: "", status: "NEW", exposuresCount: 0, stepIndex: 0, nextReviewAt: 0, lastReviewedAt: 0, mistakesCount: 0
  }));
}

function defaultState() {
  const enWords = hydrateBundledWords(BUNDLED_DATA.dicts.en);
  const itWords = hydrateBundledWords(BUNDLED_DATA.dicts.it);
  const frWords = hydrateBundledWords(BUNDLED_DATA.dicts.fr);
  const deWords = hydrateBundledWords(BUNDLED_DATA.dicts.de);

  return {
    schemaVersion: SCHEMA_VERSION,
    onboardingCompleted: false,
    theme: "oatmeal",
    profile: {
      name: "",
      age: "",
      gender: "female",
      currency: "₽",
      addressForm: "",
      height: "",
      aspirations: "",
      bio: "",
      partnerCycle: {
        enabled: false,
        partnerName: "",
        pmsHint: "Купить любимых сладостей, обнять и не спорить по пустякам"
      }
    },
    vaultItems: [],
    uiPrefs: { showNotesFab: true, showHelperFab: true, dismissedHints: {} },
    calLayers: { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true },
    sectionConfig: {
      nav: { farm: true, study: true, body: true, finance: true },
      study: { vuz: false, vocab: true, reader: true, books: true, movies: true },
      body: { weight: true, steps: true, workouts: true, cycle: true, doctors: true },
      finance: { forecast: true, wishlists: true, analytics: true, plans: true }
    },
    customTrackers: [],
    points: 0,
    pointsLog: [],
    dailyBudget: 500,
    dailyBonus: 15,
    lastActiveDate: todayStr(),
    lastBackupDate: "",
    dayMode: "normal",
    dailyBonusClaimedDate: "",
    budgetBonusClaimedDate: "",
    kcalBonusClaimedDate: "",
    quoteIdx: Math.floor(Math.random() * DEFAULT_QUOTES.length),
    quotes: JSON.parse(JSON.stringify(DEFAULT_QUOTES)),
    brainDump: [],
    dayTemplates: [],
    helpers: JSON.parse(JSON.stringify(DEFAULT_HELPERS)),
    activeHelperId: "h_alfred",
    habits: [],
    bundles: [],
    tasks: [],
    recurring: [],
    vuz: [],
    languages: {
      en: { id: "en", name: "Английский", tts: "en-US", enabled: true, dailyGoal: 10, masteryDays: 60, dir: "mixed", shuffle: true, learnedToday: { date: todayStr(), count: 0 }, activeTopics: [...new Set(enWords.map(w => w.cat))], words: enWords },
      it: { id: "it", name: "Итальянский", tts: "it-IT", enabled: true, dailyGoal: 10, masteryDays: 60, dir: "mixed", shuffle: true, learnedToday: { date: todayStr(), count: 0 }, activeTopics: [...new Set(itWords.map(w => w.cat))], words: itWords },
      fr: { id: "fr", name: "Французский", tts: "fr-FR", enabled: true, dailyGoal: 10, masteryDays: 60, dir: "mixed", shuffle: true, learnedToday: { date: todayStr(), count: 0 }, activeTopics: [...new Set(frWords.map(w => w.cat))], words: frWords },
      de: { id: "de", name: "Немецкий", tts: "de-DE", enabled: true, dailyGoal: 10, masteryDays: 60, dir: "mixed", shuffle: true, learnedToday: { date: todayStr(), count: 0 }, activeTopics: [...new Set(deWords.map(w => w.cat))], words: deWords }
    },
    verbsSrs: IRREGULAR_VERBS_130.map((v, i) => ({ id: 5000 + i, f: v[0], full: v[1], b: v[2], status: "NEW", exposuresCount: 0, nextReviewAt: 0 })),
    gramProgress: {},
    ruVocab: [],
    books: [],
    movies: [],
    readerFolders: [
      { id: "unread", name: "Непрочитанное", system: true },
      { id: "read", name: "Прочитано", system: true }
    ],
    readerBooks: [],
    body: {
      weight: 0, goal: 0, fat: 0, goalMode: "maintain", deficitPct: 15,
      customAvgSteps: 0, gymDaysPerWeek: 3, gymDurationMin: 60, kbzhuWorkoutMode: "manual",
      chest: 0, waist: 0, thigh: 0, arm: 0, hips: 0,
      history: [],
      steps: 0, stepsDate: todayStr(), stepsPtsClaimed: 0
    },
    cycle: {
      lastStart: "",
      periodDays: [],
      length: 28,
      duration: 5,
      logs: {}
    },
    doctors: [],
    medications: [],
    finCategories: JSON.parse(JSON.stringify(DEFAULT_FIN_CATS)),
    transactions: [],
    finForecast: [],
    finPlans: [],
    finGoals: { monthlyExpenseLimit: 20000, monthlyInvestGoal: 10000 },
    wishCategories: ["Основное", "Техника и дом", "Книги и учёба"],
    wishlists: [],
    savingsBank: 0,
    quests: [],
    orientirs: [],
    reminders: [],
    workShifts: [],
    salaryConfig: { mode: "free", shiftBaseRate: 0, dayRate: 0, weekPayDow: 5, bonusPayDay: 5, advanceAmt: 0, advanceDay: 20, salaryAmt: 0, salaryDay: 5 },
    initialBalance: 0,
    foodLog: [],
    customFoods: [],
    customDishes: [],
    recentFoods: [],
    workouts: [],
    customWorkouts: [],
    recentWorkouts: [],
    calendarRhythms: [],
    birthdays: [],
    stepsHistory: {},
    pmsNormMode: false,
    history: {},
    energyLog: {},
    snapshots: {}
  };
}

function initDB() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
      };
      req.onsuccess = (e) => { dbInstance = e.target.result; resolve(); };
      req.onerror = () => resolve();
    } catch (e) { resolve(); }
  });
}

function loadStateFromDB() {
  return new Promise((resolve) => {
    if (!dbInstance) return resolve(null);
    try {
      const tx = dbInstance.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get("main");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}

function reportPersistFailure(message) {
  if (typeof showToast === "function") showToast(message);
  else console.error(message);
}

function saveState() {
  if (!state) return;
  Persist.run(function () {
    try {
      state.snapshots = StateStore.retainSnapshots(state, todayStr(), 7);
    } catch (err) {
      console.error(err);
      reportPersistFailure("Снимок дня не сохранился");
    }

    if (dbInstance) {
      try {
        const tx = dbInstance.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(state, "main");
        tx.onerror = function () { reportPersistFailure("Не удалось записать данные в память устройства"); };
        tx.onabort = tx.onerror;
      } catch (err) {
        console.error(err);
        reportPersistFailure("Не удалось записать данные в память устройства");
      }
    }
    try {
      localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(StateStore.localMirror(state)));
    } catch (err) {
      console.error(err);
      reportPersistFailure("Не удалось сохранить резервную копию в браузере");
    }
  });
}

function mergeWithDefaults(raw) {
  const base = defaultState();
  const m = Object.assign({}, base, raw || {});
  m.schemaVersion = SCHEMA_VERSION;
  if (raw && raw.onboardingCompleted !== undefined) m.onboardingCompleted = !!raw.onboardingCompleted;
  else if (raw) m.onboardingCompleted = true;

  m.profile = Object.assign({}, base.profile, (raw && raw.profile) || {});
  m.profile.partnerCycle = Object.assign({}, base.profile.partnerCycle, (raw && raw.profile && raw.profile.partnerCycle) || {});
  m.uiPrefs = Object.assign({}, base.uiPrefs, (raw && raw.uiPrefs) || {});
  m.uiPrefs.dismissedHints = Object.assign({}, base.uiPrefs.dismissedHints, (raw && raw.uiPrefs && raw.uiPrefs.dismissedHints) || {});
  m.calLayers = Object.assign({}, base.calLayers, (raw && raw.calLayers) || {});
  m.sectionConfig = {
    nav: Object.assign({}, base.sectionConfig.nav, (raw && raw.sectionConfig && raw.sectionConfig.nav) || {}),
    study: Object.assign({}, base.sectionConfig.study, (raw && raw.sectionConfig && raw.sectionConfig.study) || {}),
    body: Object.assign({}, base.sectionConfig.body, (raw && raw.sectionConfig && raw.sectionConfig.body) || {}),
    finance: Object.assign({}, base.sectionConfig.finance, (raw && raw.sectionConfig && raw.sectionConfig.finance) || {})
  };
  if (!Array.isArray(m.customTrackers)) m.customTrackers = [];
  m.body = Object.assign({}, base.body, (raw && raw.body) || {});
  if (!Array.isArray(m.body.history)) m.body.history = [];
  m.cycle = Object.assign({}, base.cycle, (raw && raw.cycle) || {});
  if (!Array.isArray(m.cycle.periodDays)) m.cycle.periodDays = [];
  if (!m.cycle.logs || typeof m.cycle.logs !== "object") m.cycle.logs = {};
  m.finCategories = {
    expense: Array.isArray(raw && raw.finCategories && raw.finCategories.expense) ? raw.finCategories.expense : base.finCategories.expense,
    income: Array.isArray(raw && raw.finCategories && raw.finCategories.income) ? raw.finCategories.income : base.finCategories.income,
    transfer: Array.isArray(raw && raw.finCategories && raw.finCategories.transfer) ? raw.finCategories.transfer : base.finCategories.transfer
  };
  m.finGoals = Object.assign({}, base.finGoals, (raw && raw.finGoals) || {});
  m.salaryConfig = Object.assign({}, base.salaryConfig, (raw && raw.salaryConfig) || {});
  m.initialBalance = (raw && typeof raw.initialBalance === "number") ? raw.initialBalance : 0;
  if (m.theme === "espresso") m.theme = "oatmeal";
  ["movies","reminders","workShifts","foodLog","customFoods","customDishes","recentFoods","workouts","customWorkouts","recentWorkouts","calendarRhythms","birthdays","salaryRules","finForecast","finPlans","wishlists","vaultItems","brainDump","dayTemplates","medications","transactions","habits","bundles","tasks","recurring","vuz","ruVocab","books","doctors","quests","orientirs"].forEach(arrKey => {
    if (!Array.isArray(m[arrKey])) m[arrKey] = [];
  });
  if (!m.stepsHistory || typeof m.stepsHistory !== "object") m.stepsHistory = {};
  if (m.body.stepsDate && m.body.steps > 0 && !m.stepsHistory[m.body.stepsDate]) {
    m.stepsHistory[m.body.stepsDate] = m.body.steps;
  }
  if (raw && raw.languages) {
    Object.keys(raw.languages).forEach(lid => {
      if (m.languages[lid]) {
        m.languages[lid] = Object.assign({}, m.languages[lid], raw.languages[lid]);
        if (Array.isArray(raw.languages[lid].words)) m.languages[lid].words = raw.languages[lid].words;
      } else {
        m.languages[lid] = raw.languages[lid];
      }
    });
  }
  return m;
}

function applyTheme(t) {
  if (t === "espresso") t = "oatmeal";
  if (!THEMES_META.find(x => x.id === t)) t = "oatmeal";
  state.theme = t;
  document.documentElement.setAttribute("theme", t);
  const meta = THEMES_META.find(x => x.id === t);
  if (meta) document.getElementById("meta-theme-color").setAttribute("content", meta.bg);
  saveState();
  renderThemeGallery();
}

function renderThemeGallery() {
  const grid = document.getElementById("theme-gallery-grid");
  if (!grid) return;
  grid.innerHTML = THEMES_META.map(t => `
    <div class="theme-preview-card ${state.theme === t.id ? "active" : ""}" style="background:${t.bg}; color:${t.light ? '#2d251d' : '#f4f5f7'};" onclick="applyTheme('${t.id}')">
      <div style="display:flex; gap:5px; margin-bottom:7px;">
        <span style="width:16px; height:16px; border-radius:50%; background:${t.card}; border:1px solid rgba(128,128,128,0.35);"></span>
        <span style="width:16px; height:16px; border-radius:50%; background:${t.acc};"></span>
      </div>
      <div style="font-size:12.5px; font-weight:700;">${t.name}</div>
      <div style="font-size:10px; opacity:0.75; margin-top:2px;">${t.sub}</div>
    </div>
  `).join("");
}

function isMedicationActiveOnDate(m, ds) {
  const startD = m.startDate || ds;
  const durDays = Math.max(1, parseInt(m.durationDays, 10) || 30);
  const endD = addDaysToStr(startD, durDays - 1);
  if (ds < startD || ds > endD) return { active: false };
  const dayOffset = diffDaysStr(startD, ds);
  const dayNum = dayOffset + 1;
  const scheme = m.scheme || "daily";
  if (scheme === "eod" && (dayOffset % 2 !== 0)) return { active: false };
  if (scheme === "weekdays") {
    const [yy, mm, dd] = ds.split("-").map(Number);
    const dw = new Date(yy, mm - 1, dd).getDay();
    const allowed = Array.isArray(m.weekdays) ? m.weekdays : [1, 3, 5];
    if (!allowed.includes(dw)) return { active: false };
  }
  let doseLabel = "";
  if (scheme === "alt_dose") {
    doseLabel = (dayOffset % 2 === 0) ? (m.doseA || "День 1") : (m.doseB || "День 2");
  }
  return { active: true, dayNum, durDays, doseLabel };
}

function checkNewDayRollover() {
  const td = todayStr();
  Object.values(state.languages).forEach(lang => {
    if (!lang.learnedToday || lang.learnedToday.date !== td) lang.learnedToday = { date: td, count: 0 };
  });
  if (state.body.stepsDate && state.body.stepsDate !== td) {
    const prevDate = state.body.stepsDate;
    const prevSteps = state.body.steps || 0;
    if (prevSteps > 0) {
      if (!state.body.stepsLog) state.body.stepsLog = {};
      if (!state.stepsHistory) state.stepsHistory = {};
      state.body.stepsLog[prevDate] = Math.max(state.body.stepsLog[prevDate] || 0, prevSteps);
      state.stepsHistory[prevDate] = Math.max(state.stepsHistory[prevDate] || 0, prevSteps);
    }
    state.body.steps = 0;
    state.body.stepsDate = td;
    state.body.stepsPtsClaimed = 0;
    state.body.pedDayOffset = 0;
  } else if (!state.body.stepsDate) {
    state.body.stepsDate = td;
  }
  if (state.lastActiveDate !== td) {
    state.tasks.forEach(t => { if (t.date && t.date < td && !t.done && !t.failed && !t.highEnergy && !t.recId) t.date = td; });
    state.lastActiveDate = td;
    state.dayMode = "normal";
  }
  const dow = new Date().getDay();
  state.recurring.forEach(r => {
    if (r.days.includes(dow)) {
      const exists = state.tasks.some(t => t.date === td && t.recId === r.id);
      if (!exists) {
        state.tasks.push({ id: Date.now() + Math.random(), recId: r.id, name: r.name, pts: r.pts, done: false, date: td, time: "", highEnergy: false, postpones: 0 });
      }
    }
  });

  (state.tasks || []).forEach(t => {
    if (!t.repeat || t.repeat === "none") return;
    let shouldSpawn = false;
    if (t.repeat === "daily") shouldSpawn = true;
    else if (t.repeat === "weekly" && typeof t.repeatDow === "number") shouldSpawn = (dow === t.repeatDow);
    else if (t.repeat === "monthly" && typeof t.repeatDom === "number") shouldSpawn = (new Date().getDate() === t.repeatDom);
    if (shouldSpawn) {
      const repKey = `rep_${t.id}`;
      if (!state.tasks.some(x => x.date === td && x.repKey === repKey)) {
        state.tasks.push({
          id: Date.now() + Math.random(), repKey, name: t.name, pts: t.pts || 3,
          done: false, date: td, time: t.time || "", highEnergy: !!t.highEnergy, postpones: 0
        });
      }
    }
  });

  (state.medications || []).forEach(m => {
    const info = isMedicationActiveOnDate(m, td);
    if (!info.active) return;
    (m.slots || []).forEach(slot => {
      const medKey = `${m.id}_${slot.time}_${td}`;
      if (!state.tasks.some(t => t.date === td && t.medKey === medKey)) {
        const dPart = info.doseLabel ? ` · ${info.doseLabel}` : "";
        state.tasks.push({
          id: Date.now() + Math.random(), medKey,
          name: `${m.name}${dPart} [день ${info.dayNum}/${info.durDays}] (${slot.label}, ${m.meal})`,
          pts: 2, done: false, date: td, time: slot.time, highEnergy: false, postpones: 0
        });
      }
    });
  });

  const domNow = new Date().getDate();
  (state.reminders || []).forEach(r => {
    let hit = false;
    if (r.freq === "once") hit = (r.when === td);
    else if (r.freq === "weekly") hit = (parseInt(r.when, 10) === dow);
    else if (r.freq === "monthly") hit = (parseInt(r.when, 10) === domNow);
    if (hit) {
      const remKey = `rem_${r.id}`;
      if (!state.tasks.some(t => t.date === td && t.remKey === remKey)) {
        state.tasks.push({
          id: Date.now() + Math.random(), remKey, name: ` Напоминание: ${r.title}`,
          pts: 2, done: false, date: td, time: "", highEnergy: false, postpones: 0
        });
      }
    }
  });
  const medById = {};
  (state.medications || []).forEach(m => { medById[String(m.id)] = m; });
  (state.tasks || []).forEach(t => {
    if (t.medKey) {
      const mid = String(t.medKey).split("_")[0];
      const m = medById[mid];
      t.pts = (m && typeof m.pts === "number") ? m.pts : 0;
    }
  });
}
