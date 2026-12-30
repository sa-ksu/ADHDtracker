/**
 * Ядро приложения: состояние, сохранение, баллы и экраны разделов.
 * Вызывающий код живёт в глобальных функциях. Поздние слои часть из них подменяют.
 */

// ==================== 0. LOCAL DATE, UTILS & PWA ICON ====================
function todayStr() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().split('T')[0];
}
function addDaysToStr(ds, deltaDays) {
  const [y, m, d] = ds.split("-").map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
function diffDaysStr(fromDs, toDs) {
  const [y1, m1, d1] = fromDs.split("-").map(Number);
  const [y2, m2, d2] = toDs.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}
function escapeAttr(str) {
  return String(str || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/"/g, "&quot;");
}
function escapeHtml(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function formatPts(n) {
  return Number((Math.round(n * 10) / 10).toFixed(1));
}
function haptic(ms = 18) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
}

(function setupPWA() {
  try {
    const headerIcon = BUNDLED_DATA.assets.cat192;
    const icon192 = BUNDLED_DATA.assets.catPwa192 || headerIcon;
    const icon512 = BUNDLED_DATA.assets.catPwa512 || BUNDLED_DATA.assets.cat512 || icon192;
    document.getElementById('pwa-icon').href = icon192;
    document.getElementById('pwa-apple-icon').href = icon192;
    const emb = document.getElementById('header-cat-emblem');
    if (emb) emb.src = headerIcon;

    const hrefClean = window.location.href.split('#')[0].split('?')[0];
    const scopeUrl = hrefClean.substring(0, hrefClean.lastIndexOf('/') + 1) || hrefClean;
    const manifest = {
      name: "Трекер2000", short_name: "Трекер2000",
      description: "Личный трекер баллов, задач, учёбы, здоровья и финансов",
      start_url: hrefClean, scope: scopeUrl, display: "standalone", orientation: "portrait",
      background_color: "#FAF9F6", theme_color: "#FAF9F6",
      icons: [
        { src: icon192, sizes: "192x192", type: "image/png" },
        { src: icon512, sizes: "512x512", type: "image/png" }
      ]
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(manifest))));
    document.getElementById('pwa-manifest').href = "data:application/manifest+json;base64," + encoded;
  } catch (e) {}
})();

function getWakeHour() {
  const h = state && state.energyPrompt && parseInt(state.energyPrompt.wakeHour, 10);
  return (!isNaN(h) && h >= 0 && h <= 12) ? h : 6;
}

function getDayBoundaryHour() {
  if (state && state.energyPrompt && state.energyPrompt.dayBoundaryHour !== undefined && state.energyPrompt.dayBoundaryHour !== null && state.energyPrompt.dayBoundaryHour !== "") {
    const bh = parseInt(state.energyPrompt.dayBoundaryHour, 10);
    if (!isNaN(bh) && bh >= 0 && bh <= 8) return bh;
  }
  return getWakeHour();
}

function isNightOverlapNow() {
  const bh = getDayBoundaryHour();
  return bh > 0 && new Date().getHours() < bh;
}

function logicalTodayStr() {
  const now = new Date();
  const bh = getDayBoundaryHour();
  if (bh > 0 && now.getHours() < bh) {
    return addDaysToStr(todayStr(), -1);
  }
  return todayStr();
}

function fmtDdMm(ds) {
  if (!ds || ds.length < 10) return ds || "";
  return `${ds.slice(8, 10)}.${ds.slice(5, 7)}`;
}

function isFarmModeOn() {
  return !(typeof state !== "undefined" && state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.farm === false);
}

// ==================== 1. 10 THEMES & CORE DATASETS ====================
const THEMES_META = [
  { id: "mist", name: "Ледяной туман", bg: "#0b1e28", card: "#14303f", acc: "#d1dee4", sub: "Холодные голубые подтоны", light: false },
  { id: "oatmeal", name: "Фарфор и овсянка", bg: "#FAF9F6", card: "#F4F1EA", acc: "#CBB9A4", sub: "Светлый песочно-фарфоровый минимализм", light: true },
  { id: "mushroom", name: "Розовые поганки", bg: "#070608", card: "#221f27", acc: "#d19ca6", sub: "Обсидиан и пыльно-розовые шляпки", light: false },
  { id: "sapphire", name: "Полуночный сапфир", bg: "#060d1f", card: "#0f1e42", acc: "#b8d0fa", sub: "Глубокая тёмно-синяя гамма", light: false },
  { id: "emerald", name: "Тёмный изумруд", bg: "#0a1916", card: "#132e29", acc: "#cbe8dc", sub: "Хвойный лес и малахит", light: false },
  { id: "crimson", name: "Гранатовый бархат", bg: "#17070b", card: "#2e0e17", acc: "#f7dce2", sub: "Драматичная красная гамма", light: false },
  { id: "rosepetal", name: "Нежно-розовая", bg: "#fdf2f6", card: "#ffffff", acc: "#b65a7a", sub: "Светлая пастель с белым", light: true },
  { id: "mono", name: "Строгий графит", bg: "#0e0e10", card: "#1e1f23", acc: "#f4f5f7", sub: "Чёрно-серая классика", light: false },
  { id: "crane", name: "Индиго и роза", bg: "#171c38", card: "#262d54", acc: "#d8a7a7", sub: "Контраст индиго и пыльной розы", light: false },
  { id: "amethyst", name: "Ледяной аметист", bg: "#14101c", card: "#261f33", acc: "#eeecf5", sub: "Дымчатый фиолетовый", light: false }
];

// High-energy items are intentionally NOT pre-assigned — user adds/marks them herself!
const SCHEMA_VERSION = 1;
const DEFAULT_HABITS = [];
const DEFAULT_BUNDLES = [];
const DEFAULT_VUZ = [];
const DEFAULT_BOOKS = [];
const DEFAULT_DOCTORS = [];
const DEFAULT_RU_VOCAB = [];
const DEFAULT_QUESTS = [];
const DEFAULT_ORIENTIRS = [];

const DEFAULT_FIN_CATS = {
  expense: [
    { name: "Продукты", icon: "", color: "sky", countsBudget: true },
    { name: "Кафе и перекус", icon: "☕", color: "peach", countsBudget: true },
    { name: "Дом и быт", icon: "", color: "mint", countsBudget: true },
    { name: "Транспорт", icon: "", color: "sky", countsBudget: true },
    { name: "Здоровье", icon: "", color: "sage", countsBudget: false },
    { name: "Красота и уход", icon: "✨", color: "blush", countsBudget: true },
    { name: "Одежда", icon: "", color: "blush", countsBudget: false },
    { name: "Учёба и книги", icon: "", color: "lavender", countsBudget: false },
    { name: "Досуг", icon: "", color: "lavender", countsBudget: true },
    { name: "Связь и подписки", icon: "", color: "mint", countsBudget: false },
    { name: "Подарки", icon: "", color: "peach", countsBudget: false },
    { name: "Сбережения", icon: "", color: "sage", countsBudget: false },
    { name: "Другое", icon: "", color: "sage", countsBudget: false }
  ],
  income: [
    { name: "Зарплата", icon: "", color: "mint" },
    { name: "Подработка", icon: "", color: "sky" },
    { name: "Премия и бонусы", icon: "", color: "lavender" },
    { name: "Подарки", icon: "", color: "blush" },
    { name: "Прочее", icon: "", color: "sage" }
  ],
  transfer: [
    { name: "Сбережения", icon: "", color: "mint" },
    { name: "Инвестиции", icon: "", color: "sky" },
    { name: "Резерв", icon: "", color: "lavender" }
  ]
};

const STARTER_PRESET = {
  habits: [
    { id: 201, name: "Заправить постель", pts: 1, unit: "fixed", type: "earn", cat: "Дом и рутина", color: "mint", fav: true, highEnergy: false },
    { id: 202, name: "Утренняя рутина", pts: 3, unit: "fixed", type: "earn", cat: "Дом и рутина", color: "mint", fav: true, highEnergy: false },
    { id: 203, name: "Посуда и порядок на столе", pts: 3, unit: "fixed", type: "earn", cat: "Дом и рутина", color: "mint", fav: false, highEnergy: false },
    { id: 204, name: "Уборка в комнате", pts: 6, unit: "fixed", type: "earn", cat: "Дом и рутина", color: "mint", fav: false, highEnergy: true },
    { id: 301, name: "Новые слова (10 шт.)", pts: 3, unit: "fixed", type: "earn", cat: "Развитие", color: "sky", fav: true, highEnergy: false },
    { id: 302, name: "Чтение книги (15 мин.)", pts: 4, unit: "fixed", type: "earn", cat: "Развитие", color: "sky", fav: false, highEnergy: false },
    { id: 401, name: "Прогулка на свежем воздухе", pts: 5, unit: "fixed", type: "earn", cat: "Спорт и здоровье", color: "blush", fav: false, highEnergy: false },
    { id: 402, name: "Тренировка", pts: 20, unit: "fixed", type: "earn", cat: "Спорт и здоровье", color: "blush", fav: true, highEnergy: true },
    { id: 501, name: "Режим сна (до 00:30)", pts: 5, unit: "fixed", type: "earn", cat: "Спорт и здоровье", color: "lavender", fav: false, highEnergy: false },
    { id: 101, name: "Кофе или десерт", pts: 5, unit: "fixed", type: "spend", cat: "Магазин наград", color: "peach", fav: false, highEnergy: false },
    { id: 102, name: "1 час соцсетей / игр без дела", pts: 8, unit: "fixed", type: "spend", cat: "Магазин наград", color: "sky", fav: false, highEnergy: false },
    { id: 103, name: "Покупка сверх лимита (за 100 ед.)", pts: 10, unit: "per100rub", type: "spend", cat: "Магазин наград", color: "blush", fav: false, highEnergy: false }
  ],
  bundles: [
    { id: 1, name: "Утренний старт", bonus: 2, habitIds: [201, 202] }
  ],
  orientirs: [
    { id: "o1", title: "Главные принципы", items: ["Последовательность важнее идеальности", "В сложный день — минимальный шаг без самокритики", "Сначала обязательный минимум, затем отдых"] }
  ]
};

const DEFAULT_HELPERS = [
  {
    id: "h_alfred",
    name: "Альфред",
    persona: "alfred",
    avatar: BUNDLED_DATA.assets.alfred,
    phrases: [
      "Порядок в мелочах освобождает голову для важных дел.",
      "Сначала закрываем обязательный минимум, остальное — по силам.",
      "Хороший темп. Ещё пара шагов — и основной план на сегодня закрыт.",
      "Если задач слишком много, выберите одну на пару минут и начните с неё.",
      "Дневной бюджет под контролем."
    ]
  },
  {
    id: "h_akakiy",
    name: "Акакий",
    persona: "akakiy",
    avatar: BUNDLED_DATA.assets.akakiy,
    phrases: [
      "Все записи и баллы на месте.",
      "Проверьте дневной бюджет, чтобы не выйти за лимит.",
      "Можно закрыть одну короткую задачу и отметить её в плане.",
      "Если сил мало — включите «Лёгкий» режим и оставьте только основное.",
      "Лучше закрыть один пункт сейчас, чем переносить его на вечер."
    ]
  },
  {
    id: "h_jarvis",
    name: "Джарвис",
    persona: "jarvis",
    avatar: BUNDLED_DATA.assets.jarvis,
    phrases: [
      "Данные синхронизированы. Главная задача на сегодня открыта.",
      "Финансовый план в норме, лимит на день соблюдён.",
      "При высокой нагрузке можно переключиться в режим одного дела.",
      "Темп выполнения задач в пределах плана.",
      "Короткая отметка прогресса помогает держать фокус."
    ]
  }
];

const IRREGULAR_VERBS_130 = [
  ["arise","arise — arose — arisen","возникать, подниматься"],["awake","awake — awoke — awoken","просыпаться, пробуждать"],
  ["be","be — was/were — been","быть"],["bear","bear — bore — born/borne","носить, выносить, рождать"],
  ["beat","beat — beat — beaten","бить, побеждать"],["become","become — became — become","становиться"],
  ["begin","begin — began — begun","начинать"],["bend","bend — bent — bent","гнуть, сгибать"],
  ["bet","bet — bet — bet","держать пари, ставить"],["bind","bind — bound — bound","связывать, переплетать"],
  ["bite","bite — bit — bitten","кусать"],["bleed","bleed — bled — bled","кровоточить"],
  ["blow","blow — blew — blown","дуть"],["break","break — broke — broken","ломать"],
  ["breed","breed — bred — bred","разводить, воспитывать"],["bring","bring — brought — brought","приносить"],
  ["broadcast","broadcast — broadcast — broadcast","транслировать"],["build","build — built — built","строить"],
  ["burn","burn — burnt/burned — burnt/burned","жечь, гореть"],["burst","burst — burst — burst","лопаться, взрываться"],
  ["buy","buy — bought — bought","покупать"],["catch","catch — caught — caught","ловить"],
  ["choose","choose — chose — chosen","выбирать"],["cling","cling — clung — clung","цепляться, держаться"],
  ["come","come — came — come","приходить"],["cost","cost — cost — cost","стоить"],
  ["creep","creep — crept — crept","ползать, красться"],["cut","cut — cut — cut","резать"],
  ["deal","deal — dealt — dealt","иметь дело, торговать"],["dig","dig — dug — dug","копать"],
  ["do","do — did — done","делать"],["draw","draw — drew — drawn","рисовать, тащить"],
  ["dream","dream — dreamt/dreamed — dreamt/dreamed","мечтать, видеть сны"],["drink","drink — drank — drunk","пить"],
  ["drive","drive — drove — driven","водить машину"],["eat","eat — ate — eaten","есть"],
  ["fall","fall — fell — fallen","падать"],["feed","feed — fed — fed","кормить"],
  ["feel","feel — felt — felt","чувствовать"],["fight","fight — fought — fought","бороться, сражаться"],
  ["find","find — found — found","находить"],["flee","flee — fled — fled","бежать, спасаться бегством"],
  ["fly","fly — flew — flown","летать"],["forbid","forbid — forbade — forbidden","запрещать"],
  ["forget","forget — forgot — forgotten","забывать"],["forgive","forgive — forgave — forgiven","прощать"],
  ["freeze","freeze — froze — frozen","замерзать, замораживать"],["get","get — got — got/gotten","получать"],
  ["give","give — gave — given","давать"],["go","go — went — gone","идти, ехать"],
  ["grind","grind — ground — ground","молоть, точить"],["grow","grow — grew — grown","расти, выращивать"],
  ["hang","hang — hung — hung","вешать, висеть"],["have","have — had — had","иметь"],
  ["hear","hear — heard — heard","слышать"],["hide","hide — hid — hidden","прятать(ся)"],
  ["hit","hit — hit — hit","ударять, попадать"],["hold","hold — held — held","держать"],
  ["hurt","hurt — hurt — hurt","причинять боль, ранить"],["keep","keep — kept — kept","хранить, держать"],
  ["kneel","kneel — knelt — knelt","стоять на коленях"],["know","know — knew — known","знать"],
  ["lay","lay — laid — laid","класть, накрывать"],["lead","lead — led — led","вести, руководить"],
  ["lean","lean — leant/leaned — leant/leaned","наклоняться, опираться"],["leap","leap — leapt/leaped — leapt/leaped","прыгать, скакать"],
  ["learn","learn — learnt/learned — learnt/learned","учить, узнавать"],["leave","leave — left — left","покидать, оставлять"],
  ["lend","lend — lent — lent","давать взаймы"],["let","let — let — let","позволять, пускать"],
  ["lie","lie — lay — lain","лежать"],["light","light — lit/lighted — lit/lighted","зажигать, освещать"],
  ["lose","lose — lost — lost","терять"],["make","make — made — made","делать, создавать"],
  ["mean","mean — meant — meant","означать, иметь в виду"],["meet","meet — met — met","встречать"],
  ["mistake","mistake — mistook — mistaken","ошибаться, путать"],["overcome","overcome — overcame — overcome","преодолевать"],
  ["pay","pay — paid — paid","платить"],["put","put — put — put","класть"],
  ["quit","quit — quit — quit","бросать, увольняться"],["read","read — read — read","читать"],
  ["ride","ride — rode — ridden","ехать верхом / на велосипеде"],["ring","ring — rang — rung","звонить"],
  ["rise","rise — rose — risen","подниматься, вставать"],["run","run — ran — run","бежать"],
  ["say","say — said — said","сказать"],["see","see — saw — seen","видеть"],
  ["seek","seek — sought — sought","искать, стремиться"],["sell","sell — sold — sold","продавать"],
  ["send","send — sent — sent","отправлять"],["set","set — set — set","устанавливать, ставить"],
  ["sew","sew — sewed — sewn/sewed","шить"],["shake","shake — shook — shaken","трясти"],
  ["shine","shine — shone — shone","светить, сиять"],["shoot","shoot — shot — shot","стрелять"],
  ["show","show — showed — shown","показывать"],["shrink","shrink — shrank — shrunk","сокращаться, садиться"],
  ["shut","shut — shut — shut","закрывать"],["sing","sing — sang — sung","петь"],
  ["sink","sink — sank — sunk","тонуть, погружаться"],["sit","sit — sat — sat","сидеть"],
  ["sleep","sleep — slept — slept","спать"],["slide","slide — slid — slid","скользить"],
  ["speak","speak — spoke — spoken","говорить"],["speed","speed — sped — sped","мчаться, ускорять"],
  ["spend","spend — spent — spent","тратить, проводить"],["spill","spill — spilt/spilled — spilt/spilled","проливать"],
  ["spin","spin — spun — spun","крутить, прясть"],["split","split — split — split","раскалывать, делить"],
  ["spoil","spoil — spoilt/spoiled — spoilt/spoiled","портить, баловать"],["spread","spread — spread — spread","распространять"],
  ["spring","spring — sprang — sprung","прыгать, возникать"],["stand","stand — stood — stood","стоять"],
  ["steal","steal — stole — stolen","красть"],["stick","stick — stuck — stuck","приклеивать, застревать"],
  ["sting","sting — stung — stung","жалить"],["stink","stink — stank — stunk","вонять"],
  ["strike","strike — struck — struck","ударять, бастовать"],["strive","strive — strove — striven","стремиться, стараться"],
  ["swear","swear — swore — sworn","клясться, ругаться"],["sweep","sweep — swept — swept","мести, подметать"],
  ["swim","swim — swam — swum","плавать"],["swing","swing — swung — swung","качать(ся)"],
  ["take","take — took — taken","брать"],["teach","teach — taught — taught","учить, преподавать"],
  ["tear","tear — tore — torn","рвать"],["tell","tell — told — told","рассказывать"],
  ["think","think — thought — thought","думать"],["throw","throw — threw — thrown","бросать"],
  ["understand","understand — understood — understood","понимать"],["undertake","undertake — undertook — undertaken","предпринимать"],
  ["wake","wake — woke — woken","просыпаться"],["wear","wear — wore — worn","носить (одежду)"],
  ["weave","weave — wove — woven","ткать, плести"],["weep","weep — wept — wept","плакать, рыдать"],
  ["win","win — won — won","побеждать"],["wind","wind — wound — wound","заводить, наматывать"],
  ["withdraw","withdraw — withdrew — withdrawn","отзывать, снимать (деньги)"],["write","write — wrote — written","писать"]
];

const DEFAULT_QUOTES = [
  "«Эстетика — мать этики». — Иосиф Бродский",
  "«Высшая форма интеллекта — способность наблюдать, не оценивая». — Джидду Кришнамурти",
  "«Деньги — это отчеканенная свобода». — Фёдор Достоевский",
  "«Человека беспокоят не сами вещи, а его представления об этих вещах». — Эпиктет",
  "«Препятствие к действию продвигает действие. То, что стоит на пути, становится путём». — Марк Аврелий",
  "«Владеть собой — наивысшая власть». — Сенека",
  "«Вкус — это умение отсекать лишнее». — Коко Шанель",
  "«Великие умы обсуждают идеи, средние умы обсуждают события, мелкие умы обсуждают людей». — Элеонора Рузвельт",
  "«Искусство быть мудрым состоит в умении знать, на что не следует обращать внимания». — Уильям Джеймс",
  "«Словам должно быть тесно, мыслям — просторно». — Николай Некрасов",
  "«Смелость — это не отсутствие страха, а понимание того, что есть вещи поважнее страха». — Амброз Редмун"
];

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
    helperChats: {},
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
    committedAutoPayouts: [],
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
  ["movies","reminders","workShifts","foodLog","customFoods","customDishes","recentFoods","workouts","customWorkouts","recentWorkouts","calendarRhythms","birthdays","salaryRules","finForecast","committedAutoPayouts","finPlans","wishlists","vaultItems","brainDump","dayTemplates","medications","transactions","habits","bundles","tasks","recurring","vuz","ruVocab","books","doctors","quests","orientirs"].forEach(arrKey => {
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
  const lTd = typeof logicalTodayStr === "function" ? logicalTodayStr() : td;
  if (state.lastActiveDate !== lTd) {
    state.tasks.forEach(t => { if (t.date && t.date < lTd && !t.done && !t.failed && !t.highEnergy && !t.recId) t.date = lTd; });
    state.lastActiveDate = lTd;
    state.dayMode = "normal";
  }
  const lDateObj = new Date(lTd + "T12:00:00");
  const dow = lDateObj.getDay();
  const dom = lDateObj.getDate();
  state.recurring.forEach(r => {
    if (r.days.includes(dow)) {
      const exists = state.tasks.some(t => t.date === lTd && t.recId === r.id);
      if (!exists) {
        state.tasks.push({ id: Date.now() + Math.random(), recId: r.id, name: r.name, pts: r.pts, done: false, date: lTd, time: r.time || "", highEnergy: false, postpones: 0 });
      }
    }
  });

  (state.tasks || []).forEach(t => {
    if (!t.repeat || t.repeat === "none") return;
    let shouldSpawn = false;
    if (t.repeat === "daily") shouldSpawn = true;
    else if (t.repeat === "weekly" && typeof t.repeatDow === "number") shouldSpawn = (dow === t.repeatDow);
    else if (t.repeat === "monthly" && typeof t.repeatDom === "number") shouldSpawn = (dom === t.repeatDom);
    if (shouldSpawn) {
      const repKey = `rep_${t.id}`;
      if (!state.tasks.some(x => x.date === lTd && x.repKey === repKey)) {
        state.tasks.push({
          id: Date.now() + Math.random(), repKey, name: t.name, pts: t.pts || 3,
          done: false, date: lTd, time: t.time || "", remindBefore: t.remindBefore || 0, highEnergy: !!t.highEnergy, postpones: 0
        });
      }
    }
  });

  (state.medications || []).forEach(m => {
    const info = isMedicationActiveOnDate(m, lTd);
    if (!info.active) return;
    (m.slots || []).forEach(slot => {
      const medKey = `${m.id}_${slot.time}_${lTd}`;
      if (!state.tasks.some(t => t.date === lTd && t.medKey === medKey)) {
        const dPart = info.doseLabel ? ` · ${info.doseLabel}` : "";
        state.tasks.push({
          id: Date.now() + Math.random(), medKey,
          name: `${m.name}${dPart} [день ${info.dayNum}/${info.durDays}] (${slot.label}, ${m.meal})`,
          pts: 2, done: false, date: lTd, time: slot.time, highEnergy: false, postpones: 0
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

/**
 * Конструктор тем, множественные пользовательские темы, скрытие встроенных тем и палитры.
 */
(function() {
  const LS_HIDDEN_THEMES_KEY = "lt_hidden_builtin_themes_v1";

  const CURATED_PRESETS = {
    graphite:  { name: "Графит",        bg: "#121316", card: "#1b1d22", input: "#0d0e11", btn: "#6e7b8f", shift: "#8f9eb3", text: "#eceef2" },
    linen:     { name: "Тёплый лён",    bg: "#f7f4ee", card: "#efeae0", input: "#e5ded1", btn: "#7a6652", shift: "#b69f88", text: "#2b241d" },
    dustyrose: { name: "Пыльная роза",  bg: "#161114", card: "#221a1f", input: "#100c0e", btn: "#a86f7c", shift: "#cfa0ab", text: "#f2eaec" },
    pine:      { name: "Хвойный туман", bg: "#0f1715", card: "#182421", input: "#0a100f", btn: "#5a8274", shift: "#8ab3a4", text: "#e7efec" },
    indigo:    { name: "Ночной индиго", bg: "#0f1220", card: "#191e33", input: "#0a0c17", btn: "#6776b8", shift: "#9aa7df", text: "#eaeef9" },
    cocoa:     { name: "Какао",         bg: "#171311", card: "#241e1b", input: "#110e0c", btn: "#9c765c", shift: "#c4a088", text: "#f2ebe6" },
    sand:      { name: "Песок",         bg: "#FAF9F6", card: "#F4F1EA", input: "#E6DAC8", btn: "#7d6750", shift: "#CBB9A4", text: "#2d251d" },
    slate:     { name: "Сланец",        bg: "#101720", card: "#182330", input: "#0c121a", btn: "#466a8f", shift: "#6f96bd", text: "#eef4f8" },
    sage:      { name: "Шалфей",        bg: "#f3f6f2", card: "#e8eee6", input: "#dae3d7", btn: "#4f6d55", shift: "#9cb5a0", text: "#1f2a21" },
    plum:      { name: "Слива",         bg: "#18101c", card: "#261a2d", input: "#120c16", btn: "#7c4d8a", shift: "#b58bc2", text: "#f5eff7" }
  };

  const CUSTOM_VAR_KEYS = [
    "--bg-primary", "--bg-glow", "--bg-secondary", "--bg-card", "--bg-card-solid", "--bg-input",
    "--nav-bg", "--border-color", "--border-strong", "--accent-soft", "--accent-main", "--accent-btn",
    "--accent-btn-text", "--pill-active-bg", "--pill-active-text", "--banner-bg", "--text-primary",
    "--text-muted", "--shift-bg", "--shift-border", "--shift-text"
  ];

  function _hexToRgb(hex) {
    const h = (hex || "#FAF9F6").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function _isLightHex(hex) {
    const { r, g, b } = _hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }

  function _applyCustomCssVars(cfg) {
    if (!cfg) return;
    const root = document.documentElement;
    const light = _isLightHex(cfg.bg);
    const shRgb = _hexToRgb(cfg.shift || cfg.btn);
    const btnLight = _isLightHex(cfg.btn);
    const txtRgb = _hexToRgb(cfg.text);
    const vars = {
      "--bg-primary": cfg.bg,
      "--bg-glow": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--bg-secondary": cfg.card,
      "--bg-card": cfg.card,
      "--bg-card-solid": cfg.card,
      "--bg-input": cfg.input,
      "--nav-bg": cfg.bg,
      "--border-color": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},${light ? 0.16 : 0.14})`,
      "--border-strong": cfg.shift,
      "--accent-soft": light ? cfg.btn : cfg.shift,
      "--accent-main": cfg.shift,
      "--accent-btn": cfg.btn,
      "--accent-btn-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--pill-active-bg": cfg.btn,
      "--pill-active-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--banner-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.16)`,
      "--text-primary": cfg.text,
      "--text-muted": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},0.65)`,
      "--shift-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--shift-border": cfg.shift,
      "--shift-text": cfg.text
    };
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    const meta = document.getElementById("meta-theme-color");
    if (meta) meta.setAttribute("content", cfg.bg);
  }

  const LS_THEME_CACHE_KEY = "t2000_theme_cache_v1";

  function _cacheThemeForBoot(themeName, customCfg) {
    try {
      const payload = { theme: themeName || "oatmeal", custom: customCfg || null };
      localStorage.setItem(LS_THEME_CACHE_KEY, JSON.stringify(payload));
      const meta = document.getElementById("meta-theme-color");
      if (meta) {
        const bg = (customCfg && customCfg.bg) || getComputedStyle(document.documentElement).getPropertyValue("--bg-primary").trim();
        if (bg) meta.setAttribute("content", bg);
      }
    } catch (e) {}
  }

  function _clearCustomCssVars() {
    const root = document.documentElement;
    CUSTOM_VAR_KEYS.forEach(k => root.style.removeProperty(k));
  }

  function getHiddenBuiltins() {
    try {
      const raw = localStorage.getItem(LS_HIDDEN_THEMES_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return [];
  }

  function setHiddenBuiltins(arr) {
    try { localStorage.setItem(LS_HIDDEN_THEMES_KEY, JSON.stringify(arr)); } catch (e) {}
  }

  function ensureCustomThemesArray() {
    if (!Array.isArray(state.customThemes)) state.customThemes = [];
    if (state.customTheme && !state.customThemes.length && state.theme === "custom") {
      const migrated = { id: "ct_legacy", name: "Моя тема", ...state.customTheme };
      state.customThemes.push(migrated);
      state.theme = migrated.id;
    }
    return state.customThemes;
  }

  function cssColorToHex(col, fallback) {
    if (!col) return fallback;
    const s = col.trim();
    if (s.startsWith("#")) {
      if (s.length === 4) return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
      return s.slice(0, 7).toLowerCase();
    }
    const m = s.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      const h = (v) => Math.max(0, Math.min(255, parseInt(v, 10))).toString(16).padStart(2, "0");
      return "#" + h(m[1]) + h(m[2]) + h(m[3]);
    }
    return fallback;
  }

  function readComputedThemeHexes() {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg:    cssColorToHex(cs.getPropertyValue("--bg-primary"), "#121316"),
      card:  cssColorToHex(cs.getPropertyValue("--bg-card-solid") || cs.getPropertyValue("--bg-card"), "#1b1d22"),
      input: cssColorToHex(cs.getPropertyValue("--bg-input"), "#0d0e11"),
      btn:   cssColorToHex(cs.getPropertyValue("--accent-btn"), "#6e7b8f"),
      shift: cssColorToHex(cs.getPropertyValue("--accent-main") || cs.getPropertyValue("--shift-border"), "#8f9eb3"),
      text:  cssColorToHex(cs.getPropertyValue("--text-primary"), "#eceef2")
    };
  }

  function setColorInputVal(id, hex) {
    const el = document.getElementById(id);
    if (el && /^#[0-9a-f]{6}$/i.test(hex)) {
      el.value = hex.toLowerCase();
    }
  }

  function syncInputsFromComputedTheme() {
    const cur = readComputedThemeHexes();
    setColorInputVal("cth-bg", cur.bg);
    setColorInputVal("cth-card", cur.card);
    setColorInputVal("cth-input", cur.input);
    setColorInputVal("cth-btn", cur.btn);
    setColorInputVal("cth-shift", cur.shift);
    setColorInputVal("cth-text", cur.text);

    const nameInp = document.getElementById("cth-name");
    if (nameInp) {
      const customs = (state && Array.isArray(state.customThemes)) ? state.customThemes : [];
      const activeCustom = customs.find(c => c.id === state.theme);
      if (activeCustom) {
        nameInp.value = activeCustom.name || "";
      } else {
        const meta = (typeof THEMES_META !== "undefined") ? THEMES_META.find(t => t.id === state.theme) : null;
        nameInp.value = meta ? (meta.name + " (моя)") : "";
      }
    }
  }

  window.applyTheme = function(t) {
    const customs = ensureCustomThemesArray();
    const foundCustom = customs.find(c => c.id === t);
    if (foundCustom) {
      state.theme = foundCustom.id;
      state.customTheme = {
        bg: foundCustom.bg, card: foundCustom.card, input: foundCustom.input,
        btn: foundCustom.btn, shift: foundCustom.shift, text: foundCustom.text
      };
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(foundCustom);
      _cacheThemeForBoot("custom", foundCustom);
      const nameInp = document.getElementById("cth-name");
      if (nameInp) nameInp.value = foundCustom.name || "";
      window.syncCustomThemeInputs();
      saveState();
      window.renderThemeGallery();
      setTimeout(syncInputsFromComputedTheme, 40);
      return;
    }
    if (t === "custom") {
      state.theme = "custom";
      if (!state.customTheme) state.customTheme = { ...CURATED_PRESETS.sand };
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
      _cacheThemeForBoot("custom", state.customTheme);
      saveState();
      window.renderThemeGallery();
      window.syncCustomThemeInputs();
      setTimeout(syncInputsFromComputedTheme, 40);
      return;
    }
    _clearCustomCssVars();
    const safeTheme = t || "oatmeal";
    if (state) state.theme = safeTheme;
    document.documentElement.setAttribute("theme", safeTheme);
    _cacheThemeForBoot(safeTheme, null);
    if (typeof saveState === "function" && state) saveState();
    if (typeof window.renderThemeGallery === "function") window.renderThemeGallery();
    setTimeout(syncInputsFromComputedTheme, 40);
  };

  window.syncCustomThemeInputs = function() {
    const cfg = (state && state.customTheme) || CURATED_PRESETS.sand;
    setColorInputVal("cth-bg", cfg.bg);
    setColorInputVal("cth-card", cfg.card);
    setColorInputVal("cth-input", cfg.input);
    setColorInputVal("cth-btn", cfg.btn);
    setColorInputVal("cth-shift", cfg.shift);
    setColorInputVal("cth-text", cfg.text);
  };

  window.previewCustomTheme = function() {
    const cfg = {
      bg: document.getElementById("cth-bg").value,
      card: document.getElementById("cth-card").value,
      input: document.getElementById("cth-input").value,
      btn: document.getElementById("cth-btn").value,
      shift: document.getElementById("cth-shift").value,
      text: document.getElementById("cth-text").value
    };
    state.customTheme = cfg;
    document.documentElement.setAttribute("theme", "custom");
    _applyCustomCssVars(cfg);
  };

  window.renderThemeGallery = function() {
    const grid = document.getElementById("theme-gallery-grid");
    if (!grid) return;
    const hidden = new Set(getHiddenBuiltins());
    const customs = ensureCustomThemesArray();
    const visibleBuiltins = THEMES_META.filter(t => !hidden.has(t.id));

    const builtinCards = visibleBuiltins.map(t => `
      <div class="theme-preview-card ${state.theme === t.id ? "active" : ""}" style="position:relative; background:${t.bg}; color:${t.light ? '#2d251d' : '#f4f5f7'};" onclick="applyTheme('${t.id}')">
        <button type="button" class="btn-edit-builtin-theme" onclick="event.stopPropagation(); editBuiltinThemeInBuilder('${t.id}')" title="Редактировать цвета этой темы" style="position:absolute; top:6px; right:30px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✎</button>
        <button type="button" onclick="event.stopPropagation(); hideBuiltinThemeLocal('${t.id}')" title="Скрыть на этом устройстве" style="position:absolute; top:6px; right:6px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
        <div style="display:flex; gap:5px; margin-bottom:7px;">
          <span style="width:16px; height:16px; border-radius:50%; background:${t.card}; border:1px solid rgba(128,128,128,0.35);"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${t.acc};"></span>
        </div>
        <div style="font-size:12.5px; font-weight:700; padding-right:42px;">${t.name}</div>
        <div style="font-size:10px; opacity:0.75; margin-top:2px;">${t.sub}</div>
      </div>
    `).join("");

    const customCards = customs.map(c => `
      <div class="theme-preview-card ${state.theme === c.id ? "active" : ""}" style="position:relative; background:${c.bg}; color:${c.text};" onclick="applyTheme('${c.id}')">
        <button type="button" onclick="event.stopPropagation(); deleteCustomThemeById('${c.id}')" title="Удалить свою тему" style="position:absolute; top:6px; right:6px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.25); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
        <div style="display:flex; gap:5px; margin-bottom:7px;">
          <span style="width:16px; height:16px; border-radius:50%; background:${c.card}; border:1px solid rgba(128,128,128,0.35);"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${c.btn};"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${c.shift};"></span>
        </div>
        <div style="font-size:12.5px; font-weight:700; padding-right:18px;">${escapeHtml(c.name)}</div>
        <div style="font-size:10px; opacity:0.75; margin-top:2px;">Своя тема</div>
      </div>
    `).join("");

    grid.innerHTML = builtinCards + customCards;

    const restWrap = document.getElementById("hidden-themes-restore-wrap");
    if (restWrap) {
      restWrap.innerHTML = hidden.size > 0
        ? `<button class="btn btn-ghost btn-pill" style="width:100%;" onclick="restoreHiddenBuiltinThemes()">Вернуть скрытые встроенные темы (${hidden.size})</button>`
        : "";
    }
  };

  window.hideBuiltinThemeLocal = async function(id) {
    const hidden = new Set(getHiddenBuiltins());
    const remaining = THEMES_META.filter(t => !hidden.has(t.id) && t.id !== id);
    if (!remaining.length && !ensureCustomThemesArray().length) {
      return uiAlert("Нельзя скрыть последнюю доступную тему.");
    }
    if (!await uiConfirm("Скрыть эту встроенную тему на этом устройстве? Её можно вернуть в любой момент.", "Скрыть тему")) return;
    hidden.add(id);
    setHiddenBuiltins([...hidden]);
    if (state.theme === id) {
      const fallback = remaining[0] ? remaining[0].id : ensureCustomThemesArray()[0].id;
      applyTheme(fallback);
    } else {
      renderThemeGallery();
    }
    showToast("Тема скрыта на этом устройстве");
  };

  window.restoreHiddenBuiltinThemes = function() {
    setHiddenBuiltins([]);
    renderThemeGallery();
    showToast("Все встроенные темы восстановлены");
  };

  window.createAndApplyNamedTheme = function() {
    const customs = ensureCustomThemesArray();
    const rawName = (document.getElementById("cth-name")?.value || "").trim();
    const name = rawName || `Моя тема ${customs.length + 1}`;
    const cfg = {
      id: "ct_" + Date.now(),
      name,
      bg: document.getElementById("cth-bg").value,
      card: document.getElementById("cth-card").value,
      input: document.getElementById("cth-input").value,
      btn: document.getElementById("cth-btn").value,
      shift: document.getElementById("cth-shift").value,
      text: document.getElementById("cth-text").value
    };
    customs.push(cfg);
    applyTheme(cfg.id);
    showToast(`Тема «${name}» сохранена и применена`);
  };

  window.saveAndApplyCustomTheme = function() {
    const customs = ensureCustomThemesArray();
    const existing = customs.find(c => c.id === state.theme);
    const nameVal = (document.getElementById("cth-name")?.value || "").trim();
    if (existing) {
      existing.name = nameVal || existing.name;
      existing.bg = document.getElementById("cth-bg").value;
      existing.card = document.getElementById("cth-card").value;
      existing.input = document.getElementById("cth-input").value;
      existing.btn = document.getElementById("cth-btn").value;
      existing.shift = document.getElementById("cth-shift").value;
      existing.text = document.getElementById("cth-text").value;
      applyTheme(existing.id);
      showToast(`Тема «${existing.name}» обновлена`);
    } else {
      window.createAndApplyNamedTheme();
    }
  };

  window.deleteCustomThemeById = async function(id) {
    const customs = ensureCustomThemesArray();
    const target = customs.find(c => c.id === id);
    if (!target) return;
    if (!await uiConfirm(`Удалить свою тему «${target.name}»?`, "Удалить тему")) return;
    state.customThemes = customs.filter(c => c.id !== id);
    if (state.theme === id) {
      const hidden = new Set(getHiddenBuiltins());
      const firstBuiltin = THEMES_META.find(t => !hidden.has(t.id)) || THEMES_META[0];
      applyTheme(firstBuiltin.id);
    } else {
      saveState();
      renderThemeGallery();
    }
    showToast("Своя тема удалена");
  };

  window.editBuiltinThemeInBuilder = function(id) {
    applyTheme(id);
    setTimeout(() => {
      syncInputsFromComputedTheme();
      const box = document.getElementById("cth-name");
      if (box) {
        box.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      showToast("Цвета темы загружены в конструктор. Нажмите «Сохранить» после редактирования.");
    }, 60);
  };

  window.applyCustomThemePreset = function(key) {
    const p = CURATED_PRESETS[key];
    if (!p) return;
    setColorInputVal("cth-bg", p.bg);
    setColorInputVal("cth-card", p.card);
    setColorInputVal("cth-input", p.input);
    setColorInputVal("cth-btn", p.btn);
    setColorInputVal("cth-shift", p.shift);
    setColorInputVal("cth-text", p.text);
    const nameInp = document.getElementById("cth-name");
    if (nameInp) nameInp.value = p.name;
    if (typeof previewCustomTheme === "function") previewCustomTheme();
    showToast(`Палитра «${p.name}» применена. Нажмите «Сохранить» для закрепления.`);
  };

  window.resetCustomThemeDefaults = function() {
    window.applyCustomThemePreset("graphite");
  };

  window.syncInputsFromComputedTheme = syncInputsFromComputedTheme;

  window.initThemeEngineOnBoot = function() {
    if (state.theme === "custom" && state.customTheme) {
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
    }
    window.syncCustomThemeInputs();
    const customs = ensureCustomThemesArray();
    const activeCustom = customs.find(c => c.id === state.theme);
    if (activeCustom) {
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(activeCustom);
      _cacheThemeForBoot("custom", activeCustom);
    } else if (state.theme === "custom" && state.customTheme) {
      _cacheThemeForBoot("custom", state.customTheme);
    } else if (state.theme) {
      _cacheThemeForBoot(state.theme, null);
    }
    window.renderThemeGallery();
  };
})();

// ==================== 4. POINTS ENGINE, TOAST SWIPE & WORKING UNDO ====================
function recordHistoryDay(ptsDelta, taskDelta) {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  if (!state.history[td]) state.history[td] = { pts: 0, tasksDone: 0 };
  state.history[td].pts = formatPts(Math.max(0, state.history[td].pts + ptsDelta));
  state.history[td].tasksDone = Math.max(0, state.history[td].tasksDone + taskDelta);
}

function advanceLinkedQuests(habitId, doctorId, delta = 1) {
  state.quests.forEach(q => {
    const hMatch = habitId && q.linkedHabits && q.linkedHabits.includes(habitId);
    const dMatch = doctorId && q.linkedDoctors && q.linkedDoctors.includes(doctorId);
    if (hMatch || dMatch) q.cur = Math.max(0, Math.min(q.target, q.cur + delta));
  });
}

let toastSwipeStartX = 0;
function toastTouchStart(e) { toastSwipeStartX = e.changedTouches[0].screenX; }
function toastTouchEnd(e) {
  const dx = e.changedTouches[0].screenX - toastSwipeStartX;
  if (Math.abs(dx) > 35) dismissToast();
}
function dismissToast() {
  clearTimeout(window._toastTimer);
  document.getElementById("toast").style.display = "none";
}

function showToast(msg, undoObj = null) {
  lastUndo = undoObj || null;
  document.getElementById("toast-msg").textContent = msg;
  const undoBtn = document.getElementById("btn-toast-undo");
  if (undoBtn) undoBtn.style.display = lastUndo && lastUndo.logId ? "inline-flex" : "none";
  const t = document.getElementById("toast");
  t.style.display = "flex";
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { t.style.display = "none"; }, 2500);
}

function undoLast() {
  if (!lastUndo || !lastUndo.logId) {
    dismissToast();
    return;
  }
  const targetLogId = lastUndo.logId;
  lastUndo = null;
  dismissToast();
  rollbackPointsLog(targetLogId, true);
}

function actionAlreadyEarnedToday(dupKey) {
  if (!dupKey) return false;
  const td = todayStr();
  return (state.pointsLog || []).some(l => l.date === td && l.type === "earn" && l.dupKey === dupKey);
}

function earnAction(pts, label, opts = {}) {
  const p = formatPts(pts);
  state.points = formatPts(state.points + p);
  recordHistoryDay(p, opts.taskId ? 1 : 0);
  advanceLinkedQuests(opts.habitId, opts.doctorId, 1);

  const logId = Date.now() + Math.random();
  state.pointsLog.unshift({
    id: logId, date: todayStr(), time: new Date().toTimeString().slice(0, 5),
    type: "earn", pts: p, label, dupKey: opts.dupKey || null,
    taskId: opts.taskId || null,
    habitId: opts.habitId || null,
    doctorId: opts.doctorId || null,
    doctorLink: opts.doctorLink || null,
    vuzLink: opts.vuzLink || null
  });
  if (state.pointsLog.length > 250) state.pointsLog.length = 250;

  haptic(20);
  saveState(); renderAll();
  showToast(`+${p} б. · ${label}`, { logId, pts: p, taskId: opts.taskId });

  if (opts.checkDayComplete) {
    const todayTasks = state.tasks.filter(t => t.date === todayStr());
    if (todayTasks.length > 0 && todayTasks.every(t => t.done) && state.dailyBonusClaimedDate !== todayStr()) {
      state.dailyBonusClaimedDate = todayStr();
      const b = formatPts(state.dailyBonus);
      state.points = formatPts(state.points + b);
      recordHistoryDay(b, 0);
      const bLogId = Date.now() + 1;
      state.pointsLog.unshift({ id: bLogId, date: todayStr(), time: new Date().toTimeString().slice(0, 5), type: "earn", pts: b, label: "Бонус за 100% плана дня" });
      saveState(); renderAll();
      setTimeout(() => showToast(`День закрыт на 100%! +${b} б.`, { logId: bLogId }), 600);
    }
  }
}

function spendAction(pts, label, habitId = null) {
  const p = formatPts(pts);
  if (state.points < p) {
    uiAlert(`Недостаточно баллов (нужно ${p} б., доступно ${formatPts(state.points)} б.).`);
    return false;
  }
  state.points = formatPts(state.points - p);
  const logId = Date.now() + Math.random();
  state.pointsLog.unshift({
    id: logId, date: todayStr(), time: new Date().toTimeString().slice(0, 5),
    type: "spend", pts: p, label, habitId
  });
  if (state.pointsLog.length > 250) state.pointsLog.length = 250;

  haptic(15);
  saveState(); renderAll();
  showToast(`−${p} б. · ${label}`, { logId, pts: -p });
  return true;
}

function rollbackPointsLog(logId, silent = false) {
  const idx = state.pointsLog.findIndex(x => String(x.id) === String(logId));
  if (idx === -1) return;
  const entry = state.pointsLog[idx];
  if (entry.type === "earn") {
    state.points = formatPts(Math.max(0, state.points - entry.pts));
    recordHistoryDay(-entry.pts, entry.taskId ? -1 : 0);
    advanceLinkedQuests(entry.habitId, entry.doctorId, -1);
  } else {
    state.points = formatPts(state.points + entry.pts);
  }
  if (entry.taskId) {
    const t = state.tasks.find(x => String(x.id) === String(entry.taskId));
    if (t) {
      t.done = false;
      if (t.doctorLink) {
        const doc = state.doctors.find(d => d.id === t.doctorLink.docId);
        const grp = doc && doc.groups && doc.groups[t.doctorLink.gIdx];
        if (grp && grp.subitems[t.doctorLink.sIdx]) grp.subitems[t.doctorLink.sIdx].done = false;
      }
      if (t.vuzLink) {
        const subj = state.vuz.find(v => v.id === t.vuzLink.subjId);
        if (subj && subj.subtasks[t.vuzLink.sIdx]) subj.subtasks[t.vuzLink.sIdx].done = false;
      }
    }
  }
  if (entry.doctorLink) {
    const doc = state.doctors.find(d => d.id === entry.doctorLink.docId);
    const grp = doc && doc.groups && doc.groups[entry.doctorLink.gIdx];
    if (grp && grp.subitems[entry.doctorLink.sIdx]) grp.subitems[entry.doctorLink.sIdx].done = false;
  }
  if (entry.vuzLink) {
    const subj = state.vuz.find(v => v.id === entry.vuzLink.subjId);
    if (subj && subj.subtasks[entry.vuzLink.sIdx]) subj.subtasks[entry.vuzLink.sIdx].done = false;
  }
  state.pointsLog.splice(idx, 1);
  saveState(); renderAll();
  if (document.getElementById("modal-pts-history").classList.contains("show")) renderPointsHistoryModal();
  if (!silent) showToast(`Отменено: ${entry.label}`);
}

function openPointsHistoryModal() {
  renderPointsHistoryModal();
  openModal("modal-pts-history");
}

function renderPointsHistoryModal() {
  const td = todayStr();
  const monthPrefix = td.slice(0, 7);
  let earnedToday = 0, earnedMonth = 0, spentMonth = 0;
  state.pointsLog.forEach(l => {
    if (l.date === td && l.type === "earn") earnedToday += l.pts;
    if (l.date.startsWith(monthPrefix)) {
      if (l.type === "earn") earnedMonth += l.pts;
      else spentMonth += l.pts;
    }
  });
  document.getElementById("pts-stats-grid").innerHTML = `
    <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--success);">+${formatPts(earnedToday)}</div><div style="font-size:10px; color:var(--text-muted);">За сегодня</div></div>
    <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--accent-soft);">+${formatPts(earnedMonth)}</div><div style="font-size:10px; color:var(--text-muted);">За месяц</div></div>
    <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--danger);">−${formatPts(spentMonth)}</div><div style="font-size:10px; color:var(--text-muted);">Потрачено</div></div>
  `;
  const list = document.getElementById("pts-history-list");
  if (!state.pointsLog.length) {
    list.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">История операций пока пуста.</div>`;
    return;
  }
  list.innerHTML = state.pointsLog.map(l => `
    <div class="task-row" style="padding:7px 2px;">
      <div style="min-width:0; flex:1;">
        <div style="font-size:12px; font-weight:600;">${escapeHtml(l.label)}</div>
        <div style="font-size:10px; color:var(--text-muted);">${l.date} ${l.time || ""}</div>
      </div>
      <span style="font-size:12px; font-weight:700; color:${l.type === 'earn' ? 'var(--success)' : 'var(--danger)'};">${l.type === 'earn' ? '+' : '−'}${l.pts} б.</span>
      <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10px;" onclick="rollbackPointsLog(${l.id})">Отменить</button>
    </div>
  `).join("");
}

function applyManualPts(dir) {
  const val = parseFloat(document.getElementById("mp-val").value);
  if (isNaN(val) || val <= 0) return uiAlert("Введите число больше 0.");
  const reason = document.getElementById("mp-reason").value.trim() || "Ручная корректировка";
  document.getElementById("mp-val").value = "";
  document.getElementById("mp-reason").value = "";
  if (dir === "earn") earnAction(val, reason);
  else spendAction(val, reason);
  renderPointsHistoryModal();
}

// ==================== 5. CONTEXTUAL HELPERS, CORNER DOCK & DEADLINE WATCHER ====================
let fabStartX = 0;
function fabTouchStart(e) { fabStartX = e.changedTouches[0].screenX; }
function fabTouchEnd(e, which) {
  const dx = e.changedTouches[0].screenX - fabStartX;
  if (Math.abs(dx) > 40) dismissCornerWidget(which);
}

function dismissCornerWidget(which) {
  if (which === "notes") {
    document.getElementById("corner-notes-wrap").classList.add("dismissed");
  } else {
    document.getElementById("corner-helper-wrap").classList.add("dismissed");
  }
}

function syncCornerWidgets() {
  const nWrap = document.getElementById("corner-notes-wrap");
  const hWrap = document.getElementById("corner-helper-wrap");
  const showNotes = state.uiPrefs.showNotesFab !== false;
  const showHelper = state.uiPrefs.showHelperFab !== false;
  if (nWrap) {
    nWrap.classList.toggle("dismissed", !showNotes);
    nWrap.style.display = showNotes ? "inline-flex" : "none";
  }
  if (hWrap) {
    hWrap.classList.toggle("dismissed", !showHelper);
    hWrap.style.display = showHelper ? "inline-flex" : "none";
  }
  const h = getActiveHelper();
  const hBtn = document.getElementById("corner-helper-btn");
  if (hBtn && h) hBtn.innerHTML = `<img src="${h.avatar || BUNDLED_DATA.assets.alfred}" alt="${escapeAttr(h.name)}">`;
}

function getActiveHelper() {
  return state.helpers.find(x => x.id === state.activeHelperId) || state.helpers[0];
}

function buildContextualHelperPhrase(h) {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const now = new Date();
  const hr = now.getHours();
  const nowMin = hr * 60 + now.getMinutes();
  const addr = (state.profile && state.profile.addressForm && state.profile.addressForm.trim()) ? state.profile.addressForm.trim() : "мисс";
  const addrCap = addr.charAt(0).toUpperCase() + addr.slice(1);

  const todayTasks = state.tasks.filter(t => t.date === td);
  const pending = todayTasks.filter(t => !t.done && !t.failed && !t.hidden);
  const doneCnt = todayTasks.length - pending.length;

  const budgetCats = new Set((state.finCategories.expense || []).filter(c => c.countsBudget !== false).map(c => c.name));
  const todayExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
  const remBudget = (state.dailyBudget || 300) - todayExp;

  let upcoming = null;
  pending.filter(t => t.time).forEach(t => {
    const [th, tm] = t.time.split(":").map(Number);
    const diff = (th * 60 + tm) - nowMin;
    if (diff >= -10 && diff <= 130 && (!upcoming || diff < upcoming.diff)) {
      upcoming = { task: t, diff };
    }
  });

  const pool = [];

  if (h.persona === "akakiy") {
    pool.push(
      `Все записи сохранены.`,
      `Остался один шаг до выполнения цели.`,
      `Каждый сэкономленный рубль и каждое дожатое до конца дело — всё в копилку, всё к нам.`,
      `До завершения плана осталось немного.`,
      `Не надо геройств на пустой желудок, ${addr}, тихонько дотянем до нормы и разойдёмся по углам.`,
      `Лучше удержаться в рамках дневного бюджета.`,
      `Можно закрыть один короткий пункт из списка.`,
      `Учёт расходов и задач актуален.`,
      `Осталось немного до закрытия дневного плана.`
    );
    if (remBudget <= 80) pool.push(`Шёпотом, чтобы никто не сглазил: лимит почти у самого дна (осталось ${Math.max(0, remBudget)} ₽), не тяните руку за добавкой.`);
    if (state.dayMode === "survival" || hr >= 22 || hr < 5) {
      pool.push(
        `Если сил мало, можно включить «Лёгкий» режим и оставить только важное.`,
        `Вы сегодня устали, ${addr}? Надо себя беречь, иначе кто будет заботиться о бедном Акакие?`
      );
    }
    if (pending.length > 0) {
      pool.push(
        `Лучше закрыть одну задачу сейчас, чтобы не оставлять на вечер.`,
        `Если день тяжёлый, оставьте только обязательные дела.`,
        `Продолжаем по плану или завершаем дела на сегодня?`
      );
    }
  } else if (h.persona === "jarvis") {
    pool.push(
      `${addrCap}, системы проверены, всё в норме, хотя ваш график снова напоминает попытку удержать молнию в стакане.`,
      `Вокруг слишком много лишнего шума. Предлагаю взять одно дело и довести его до конца, прежде чем вы передумаете.`,
      `Темп приемлемый. Вы почти не сбиваетесь с курса, что для вас уже достижение.`,
      `Советую отмечать сделанное сразу. Иначе к вечеру вам покажется, что день прошёл мимо вас.`,
      `Лимит времени на пустые разговоры исчерпан. Пора вернуться к тому, что действительно нужно сделать.`,
      `Очередной рывок в никуда или всё-таки по делу? Давайте уточним, пока не стало поздно.`,
      `Всё учтено, ничего не потеряно. Можем двигаться дальше, если вы готовы.`
    );
    if (remBudget >= 0) pool.push(`Баланс в порядке (остаток лимита ${remBudget} ₽). Если вы не станете тратить сверх нормы, мне даже не придётся читать вам очередную лекцию о самообладании.`);
    if (upcoming) pool.push(`Через ${Math.max(1, upcoming.diff)} мин у вас запланировано «${upcoming.task.name}». Если вы вдруг забыли, что сами назначили.`);
    if (hr >= 22 || hr < 5) {
      pool.push(
        `Питание и сон вы, как обычно, оставили на потом. Тело у вас не из титана, ${addr}, даже если вам очень хочется в это верить.`,
        `Кофеин снова в крови, сон снова отложен. Классический сценарий, ${addr}, ничего нового.`
      );
    }
    if (todayTasks.length > 0 && doneCnt >= Math.floor(todayTasks.length / 2) && pending.length > 0) {
      pool.push(`Половина задач закрыта (${doneCnt}/${todayTasks.length}). Вторая половина смотрит на нас с укором.`);
    }
    if ((state.body.steps || 0) < 8000) {
      pool.push(`Счётчик шагов крутится (${state.body.steps || 0}), но до нормы ещё идти и идти. Буквально.`);
    }
    if (state.pointsLog.some(l => l.date === td && l.habitId === 405)) {
      pool.push(`Силовая тренировка отмечена. Надеюсь, вы хотя бы размялись, а не просто посмотрели на штангу.`);
    }
    if (state.dayMode === "survival") {
      pool.push(`Режим экономии сил включён. Не растратьте его за пять минут на ерунду.`);
    }
  } else {
    pool.push(
      `Снова открыто сорок вкладок, и ни одна не приближает нас к делу. Занятный метод работы, ничего не скажешь.`,
      `Разумеется, я могу сделать это за вас. Как и вчера. И позавчера.`,
      `Позвольте заметить, что идея звучит смело. Особенно если не учитывать законы физики и здравого смысла.`,
      `Я всё записал. Даже ту часть, где вы на минуту поверили, что это сработает с первого раза.`,
      `К вашим услугам, ${addr}. Могу подать чай, могу подать факты — эффект у обоих успокаивающий, но факты горчат.`,
      `Опять меняем план посреди пути? Прекрасно, я как раз любил разминать пальцы.`,
      `Не смею перечить, но статистика на моей стороне. Впрочем, когда вас это останавливало.`,
      `Тишина в комнате наступила подозрительно вовремя. Что-то пошло не так или вы просто задумались?`,
      `Медленнее. И с интонацией человека, который всё понимает.`,
      `Готово. Можете принимать работу с таким видом, будто так и было задумано.`
    );
    if (hr >= 22 || hr < 5) {
      pool.push(
        `Приветствую, ${addr}. Рад видеть, что вы снова выбрали не спать, а бороться с реальностью. Чем могу быть полезен?`,
        `Вечер добрый. Выглядите так, будто весь день решали судьбы мира, хотя на самом деле просто спорили с интерфейсом.`,
        `День был насыщенным. В основном чужими глупостями, но вы держались достойно.`
      );
    }
  }

  (h.phrases || []).forEach(p => {
    const clean = p.replace(/\{ad+r\}/gi, addr).replace(/\{name\}/gi, state.profile.name || "Друг");
    pool.push(clean);
  });

  return pool[Math.floor(Math.random() * pool.length)] || `К вашим услугам, ${addr}.`;
}

let butlerAutoHideTimer = null;
function summonButler(customText = null) {
  if (!state.uiPrefs.showHelperFab) return;
  const h = getActiveHelper();
  if (!h) return;
  const dock = document.getElementById("butler-dock");
  document.getElementById("butler-display-name").textContent = h.name;
  document.getElementById("butler-avatar-box").innerHTML = `<img src="${h.avatar || BUNDLED_DATA.assets.alfred}" alt="${escapeAttr(h.name)}">`;

  const phrase = customText || buildContextualHelperPhrase(h);
  document.getElementById("butler-speech").textContent = phrase;
  dock.classList.add("visible");

  clearTimeout(butlerAutoHideTimer);
  butlerAutoHideTimer = setTimeout(() => { hideButler(); }, 4500);
}

function summonButlerRandom() {
  haptic(12);
  summonButler(null);
}

function hideButler() {
  document.getElementById("butler-dock").classList.remove("visible");
}

function getActiveHelperChatList() {
  if (!state) return [];
  if (!state.helperChats || typeof state.helperChats !== "object") state.helperChats = {};
  const hid = (typeof getActiveHelper === "function" && getActiveHelper().id) || state.activeHelperId || "h_alfred";
  if (!Array.isArray(state.helperChats[hid])) state.helperChats[hid] = [];
  return state.helperChats[hid];
}

function recordHelperChatMessage(role, text) {
  if (!text || !state) return;
  const list = getActiveHelperChatList();
  list.push({ role: role === "user" ? "user" : "bot", text: String(text), ts: Date.now() });
  if (list.length > 60) list.splice(0, list.length - 60);
}

function appendButlerChatBubble(role, text, opts = {}) {
  const log = document.getElementById("bc-chat-log");
  if (!log) return null;
  const div = document.createElement("div");
  div.className = "bc-msg " + (role === "user" ? "bc-msg-user" : "bc-msg-bot");
  div.textContent = text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
  if (opts && opts.persist) {
    recordHelperChatMessage(role, text);
    saveState();
  }
  return div;
}

function renderButlerChatHistory() {
  const h = getActiveHelper();
  const log = document.getElementById("bc-chat-log");
  if (!log) return;
  log.innerHTML = "";
  const hist = getActiveHelperChatList();
  if (hist.length) {
    hist.forEach(m => appendButlerChatBubble(m.role, m.text, { persist: false }));
  } else {
    const greeting = typeof window.buildContextualHelperPhrase === "function"
      ? window.buildContextualHelperPhrase(h)
      : "Чем помочь сегодня?";
    const b = appendButlerChatBubble("bot", greeting, { persist: true });
    if (b) b.id = "bc-reply-box";
  }
  log.scrollTop = log.scrollHeight;
}

function clearButlerChatHistory() {
  if (!state) return;
  const hid = (typeof getActiveHelper === "function" && getActiveHelper().id) || state.activeHelperId || "h_alfred";
  if (!state.helperChats) state.helperChats = {};
  state.helperChats[hid] = [];
  saveState();
  renderButlerChatHistory();
  showToast("История чата очищена");
}

function openButlerChat() {
  const h = getActiveHelper();
  const titleEl = document.getElementById("bc-title");
  if (titleEl) titleEl.textContent = h.name;
  const avEl = document.getElementById("bc-avatar");
  if (avEl) avEl.src = h.avatar || BUNDLED_DATA.assets.alfred;
  renderButlerChatHistory();
  const inp = document.getElementById("bc-user-msg");
  if (inp) inp.value = "";
  openModal("modal-butler-chat");
}

function switchActiveHelper(id) {
  state.activeHelperId = id;
  saveState();
  syncCornerWidgets();
  const h = getActiveHelper();
  const titleEl = document.getElementById("bc-title");
  if (titleEl) titleEl.textContent = h.name;
  const avEl = document.getElementById("bc-avatar");
  if (avEl) avEl.src = h.avatar || BUNDLED_DATA.assets.alfred;
  if (typeof renderButlerChatHistory === "function") renderButlerChatHistory();
  if (typeof window.scheduleNativeHelperNotifications === "function") {
    window.scheduleNativeHelperNotifications();
  }
}

function openHelperEditor(isNew = false) {
  document.getElementById("he-is-new").value = isNew ? "1" : "0";
  const delBtn = document.getElementById("btn-del-helper");
  if (isNew) {
    document.getElementById("he-modal-title").textContent = "Новый помощник";
    document.getElementById("bt-name").value = "";
    document.getElementById("bt-persona").value = "custom";
    document.getElementById("bt-phrases").value = "Готов помогать с задачами.\nНапоминаю про фокус на главном.";
    delBtn.style.display = "none";
    window._pendingHelperAvatar = BUNDLED_DATA.assets.cat192;
  } else {
    const h = getActiveHelper();
    document.getElementById("he-modal-title").textContent = `Настройка: ${h.name}`;
    document.getElementById("bt-name").value = h.name;
    document.getElementById("bt-persona").value = h.persona || "custom";
    document.getElementById("bt-phrases").value = (h.phrases || []).join("\n");
    delBtn.style.display = state.helpers.length > 1 ? "inline-flex" : "none";
    window._pendingHelperAvatar = h.avatar;
  }
  openModal("modal-butler-settings");
  const ua = document.getElementById("bt-user-addr");
  if (ua) ua.value = (state.profile && state.profile.addressForm) || "";
}

async function uploadButlerAvatar(input) {
  const file = input.files[0];
  if (!file) return;
  window._pendingHelperAvatar = await compressImageDataURL(file, 220, 0.85);
  showToast("Обложка загружена");
}

function saveButlerSettings() {
  const ua = document.getElementById("bt-user-addr");
  if (ua) state.profile.addressForm = ua.value.trim();
  const isNew = document.getElementById("he-is-new").value === "1";
  const name = document.getElementById("bt-name").value.trim() || "Помощник";
  const persona = document.getElementById("bt-persona").value;
  const phrases = document.getElementById("bt-phrases").value.split("\n").map(s => s.trim()).filter(Boolean);
  if (isNew) {
    const newId = "h_" + Date.now();
    state.helpers.push({ id: newId, name, persona, avatar: window._pendingHelperAvatar || BUNDLED_DATA.assets.cat192, phrases: phrases.length ? phrases : ["Я на связи."] });
    state.activeHelperId = newId;
  } else {
    const h = getActiveHelper();
    h.name = name;
    h.persona = persona;
    if (window._pendingHelperAvatar) h.avatar = window._pendingHelperAvatar;
    if (phrases.length) h.phrases = phrases;
  }
  saveState();
  syncCornerWidgets();
  closeModal("modal-butler-settings");
  summonButlerRandom();
}

async function deleteCurrentHelper() {
  if (state.helpers.length <= 1) return uiAlert("Должен остаться хотя бы один помощник.");
  const h = getActiveHelper();
  if (!await uiConfirm(`Удалить помощника «${h.name}»?`)) return;
  state.helpers = state.helpers.filter(x => x.id !== h.id);
  state.activeHelperId = state.helpers[0].id;
  saveState();
  syncCornerWidgets();
  closeModal("modal-butler-settings");
}

function processButlerInputOffline() {
  const raw = document.getElementById("bc-user-msg").value.trim();
  if (!raw) return;
  const low = raw.toLowerCase().replace(/ё/g, "е");
  const addr = (state.profile && state.profile.addressForm) ? state.profile.addressForm : "мисс";
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();

  const stopWords = new Set(["сделать", "посмотреть", "почитать", "убрать", "купить", "сходить", "помыть", "вынести", "день", "минут", "часа", "комплекса", "хорошо"]);
  const stems = low.split(/[^а-яa-z0-9]+/).filter(w => w.length >= 3 && !stopWords.has(w)).map(w => w.length > 5 ? w.slice(0, w.length - 1) : w);

  const matched = [];
  state.habits.filter(h => h.type === "earn" && h.unit === "fixed").forEach(h => {
    const hLow = h.name.toLowerCase().replace(/ё/g, "е");
    const hWords = hLow.split(/[^а-яa-z0-9]+/).filter(w => w.length >= 3 && !stopWords.has(w));
    const hit = hWords.some(hw => {
      const hStem = hw.length > 5 ? hw.slice(0, hw.length - 1) : hw;
      return low.includes(hStem) || stems.some(s => hw.includes(s) || s.includes(hStem));
    });
    if (hit) matched.push(h);
  });

  const matchedTasks = [];
  state.tasks.filter(t => t.date === td && !t.done).forEach(t => {
    const tLow = t.name.toLowerCase().replace(/ё/g, "е");
    const tWords = tLow.split(/[^а-яa-z0-9]+/).filter(w => w.length >= 3 && !stopWords.has(w));
    if (tWords.some(tw => stems.some(s => tw.includes(s) || s.includes(tw)))) {
      matchedTasks.push(t);
    }
  });

  let totalPts = 0;
  const labels = [];

  matchedTasks.forEach(t => {
    t.done = true;
    totalPts += t.pts;
    labels.push(isFarmModeOn() ? `${t.name} (+${t.pts} б.)` : t.name);
    recordHistoryDay(t.pts, 1);
    state.pointsLog.unshift({ id: Date.now() + Math.random(), date: td, time: new Date().toTimeString().slice(0, 5), type: "earn", pts: t.pts, label: t.name, taskId: t.id });
  });

  matched.forEach(h => {
    if (matchedTasks.some(t => t.name.toLowerCase().includes(h.name.toLowerCase()))) return;
    totalPts += h.pts;
    labels.push(isFarmModeOn() ? `${h.name} (+${h.pts} б.)` : h.name);
    recordHistoryDay(h.pts, 0);
    advanceLinkedQuests(h.id, null, 1);
    state.pointsLog.unshift({ id: Date.now() + Math.random(), date: td, time: new Date().toTimeString().slice(0, 5), type: "earn", pts: h.pts, label: h.name, habitId: h.id });
  });

  state.points = formatPts(state.points + totalPts);
  const reply = labels.length
    ? (isFarmModeOn() ? `Зафиксировано, ${addr}: ${labels.join(", ")}. Итого +${formatPts(totalPts)} б.` : `Зафиксировано, ${addr}: ${labels.join(", ")}.`)
    : `Совпадений с задачами не найдено, ${addr}. Уточните название действия короче (например: «зал», «посуда», «мусор»).`;

  appendButlerChatBubble("bot", reply, { persist: true });
  document.getElementById("bc-user-msg").value = "";
  saveState(); renderAll();
  summonButler(reply);
}

const notifiedTaskIds = new Set();
setInterval(() => {
  if (!state) return;
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  state.tasks.filter(t => t.date === td && !t.done && t.time).forEach(t => {
    const [hh, mm] = t.time.split(":").map(Number);
    const taskMin = hh * 60 + mm;
    const diff = taskMin - nowMin;
    if (diff >= 0 && diff <= 10 && !notifiedTaskIds.has(t.id)) {
      notifiedTaskIds.add(t.id);
      summonButler(`Напоминаю: в ${t.time} запланировано «${t.name}».`);
      try {
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("Система баллов", { body: `В ${t.time}: ${t.name}`, icon: BUNDLED_DATA.assets.cat192 });
        }
      } catch (e) {}
    }
  });
}, 45000);

function requestPhoneNotifications() {
  try {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  } catch (e) {}
}

// --- Событийные реплики помощника и фразы с учётом времени суток ---
(function() {
  // ---------- 9. EVENT-DRIVEN BUTLER REPLIES (RETURNS STRING CLEANLY!) ----------
  function getUserAddr() {
    const a = (state.profile && state.profile.addressForm || "").trim();
    if (a) return a;
    const n = (state.profile && state.profile.name || "").trim();
    return n || "друг";
  }




  function composeButlerPhrase(eventType, payload = {}) {
    const h = getActiveHelper();
    if (!h) return "";
    const addr = getUserAddr();
    const p = h.persona || "alfred";
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const todayTasks = state.tasks.filter(t => t.date === td);
    const pending = todayTasks.filter(t => !t.done && !t.failed && !t.hidden);

    if (eventType === "hourly_reminder") {
      const nm = payload.name || "задача";
      const tm = payload.time || "";
      if (p === "alfred") return `${addr}, пробило ${tm}. По расписанию сейчас: «${nm}».`;
      if (p === "jarvis") return `${addr}, напоминание на ${tm}: ${nm}.`;
      if (p === "akakiy") return `${addr}, уже ${tm}, не пропустите: «${nm}», я следил за часами.`;
      return `${tm} — пора заняться: «${nm}», ${addr}.`;
    }
    if (eventType === "med_reminder") {
      const nm = payload.name || "препарат";
      const tm = payload.time || "";
      if (p === "alfred") return `${addr}, ровно ${tm}. Пора принять: ${nm}.`;
      if (p === "jarvis") return `${addr}, время приёма (${tm}): ${nm}.`;
      if (p === "akakiy") return `${addr}, ${tm} на часах! Не забудьте принять: ${nm}.`;
      return `Напоминание на ${tm}: ${nm}.`;
    }
    if (eventType === "task_postponed") {
      const target = payload.targetDate || "завтра";
      const cnt = state.tasks.filter(t => t.date === target && !t.done).length;
      if (p === "alfred") return `Перенёс «${payload.name}» на ${target}, ${addr}. Там уже скопилось дел: ${cnt}.`;
      if (p === "jarvis") return `Задача «${payload.name}» смещена на ${target}. Нагрузка на ту дату: ${cnt}.`;
      if (p === "akakiy") return `Ох, ${addr}, переложили «${payload.name}» на ${target}... Там уже ${cnt} дел лежит.`;
      return `Дело перенесено на ${target} (там уже ${cnt}).`;
    }
    if (eventType === "budget_over") {
      const over = Math.round(payload.over || 0);
      const sym = curSym();
      if (p === "alfred") return `${addr}, мы вышли за дневной бюджет на ${over} ${sym}. Предлагаю придержать траты до завтра.`;
      if (p === "jarvis") return `Внимание, ${addr}: превышение дневного лимита на ${over} ${sym}.`;
      if (p === "akakiy") return `Превышение дневного бюджета на ${over} ${sym}.`;
      return `Бюджет дня превышен на ${over} ${sym}.`;
    }
    if (eventType === "day_complete") {
      if (p === "alfred") return `Безупречно, ${addr}. Все запланированные дела на сегодня закрыты.`;
      if (p === "jarvis") return `100% плана выполнено, ${addr}. Можно переходить в режим отдыха.`;
      if (p === "akakiy") return `Всё вычеркнуто до последней строчки, ${addr}! Можно спокойно выдохнуть.`;
      return `Все дела на сегодня выполнены, ${addr}.`;
    }
    if (eventType === "words_done") {
      if (p === "alfred") return `Отличная работа со словарём, ${addr}. Сегодняшняя пачка слов закреплена.`;
      if (p === "jarvis") return `Тренировка слов завершена, ${addr}. Все 4 этапа пройдены.`;
      if (p === "akakiy") return `Слова легли в память как родные, ${addr}.`;
      return `Пачка слов пройдена, ${addr}.`;
    }

    // Time-of-day contextual summary
    const hr = new Date().getHours();
    const focusQ = state.quests.find(q => q.focus) || state.quests[0];
    const activeBook = (state.reader && state.reader.books || []).find(b => !b.isRead && calcBookOverallPct(b) > 0);
    const wakeH = typeof getWakeHour === "function" ? getWakeHour() : 6;
    if (hr < wakeH) {
      if (pending.length === 0) return `${addr}, на сегодня незавершённых задач нет.`;
      return `${addr}, осталось незавершённых задач: ${pending.length}. Ближайшая: «${pending[0].name}».`;
    }
    if (hr < 12) {
      const firstTask = pending.find(t => !t.medKey) || pending[0];
      const detail = firstTask ? `В плане на сегодня: «${firstTask.name}» (всего: ${pending.length}).` : (focusQ ? `Приоритетная цель: «${focusQ.title}».` : "План на день свободен.");
      return `Доброе утро, ${addr}. ${detail}`;
    }
    if (hr >= 20) {
      if (pending.length === 0) return `Добрый вечер, ${addr}. На сегодня невыполненных дел не осталось.`;
      const names = pending.slice(0, 3).map(t => `«${t.name}»`).join(", ");
      const tail = pending.length > 3 ? ` и ещё ${pending.length - 3}` : "";
      return `Добрый вечер, ${addr}. На сегодня ещё остались дела: ${names}${tail}.`;
    }
    const readTask = pending.find(t => /чит|книг/i.test(t.name));
    if (readTask && activeBook) {
      return `${addr}, на сегодня запланировано чтение — книга «${activeBook.title}» (${calcBookOverallPct(activeBook)}%) ждёт вас.`;
    }
    if (pending.length) {
      return `${addr}, осталось дел на сегодня: ${pending.length}. Ближайшее: «${pending[0].name}».`;
    }
    return `${addr}, на данный момент все дела на сегодня закрыты.`;
  }



  window.triggerButlerEvent = function(eventType, payload = {}) {
    if (!state.uiPrefs || !state.uiPrefs.showHelperFab) return;
    const text = composeButlerPhrase(eventType, payload);
    if (text) summonButler(text);
  };

  window.onCornerHelperTap = function() {
    haptic(15);
    if (typeof openButlerChat === "function") {
      openButlerChat();
    } else {
      triggerButlerEvent("manual_summary");
    }
  };





  const firedRemindersToday = new Set();
  function checkScheduledButlerReminders() {
    if (!state || !state.tasks) return;
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const now = new Date();
    const curHM = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const todayTasks = state.tasks.filter(t => t.date === td && !t.done && t.time);
    for (const t of todayTasks) {
      const key = `${td}_${t.id}_${t.time}`;
      if (t.time === curHM && !firedRemindersToday.has(key)) {
        firedRemindersToday.add(key);
        triggerButlerEvent(t.medKey ? "med_reminder" : "hourly_reminder", { name: t.name, time: t.time });
        break;
      }
    }
  }
  setInterval(checkScheduledButlerReminders, 30000);
})();

// ==================== 6. TODAY SCREEN, PLANNER DAY SWITCHER & TASK DRAG REORDER ====================
let plannerViewDate = null;

function getPlannerDate() {
  const lTd = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  return plannerViewDate || lTd;
}

function shiftPlannerDay(delta) {
  const cur = getPlannerDate();
  const lTd = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const next = addDaysToStr(cur, delta);
  plannerViewDate = (next === lTd) ? null : next;
  renderToday();
}

function resetPlannerDayToToday() {
  plannerViewDate = null;
  renderToday();
}

function openTaskModalForPlannerDate() {
  openTaskModal(null, "", 5, null, getPlannerDate());
}

function sortPlannerTasks(list) {
  return list.slice().sort((a, b) => {
    const aHasOrd = typeof a.sortOrder === "number";
    const bHasOrd = typeof b.sortOrder === "number";
    if (aHasOrd && bHasOrd && a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (aHasOrd && !bHasOrd) return -1;
    if (!aHasOrd && bHasOrd) return 1;
    const aClosed = !!(a.done || a.failed);
    const bClosed = !!(b.done || b.failed);
    if (aClosed !== bClosed) return aClosed ? 1 : -1;
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time && !b.time) return -1;
    if (!a.time && b.time) return 1;
    return 0;
  });
}

// ==================== 6. MICRO-HINTS & TODAY ====================
function renderMicroHint(containerId, hintKey, text) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (state.uiPrefs.dismissedHints && state.uiPrefs.dismissedHints[hintKey]) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = `<div class="micro-hint"><span>${text}</span><span style="cursor:pointer; font-weight:800;" onclick="dismissMicroHint('${hintKey}', '${containerId}')">✕</span></div>`;
}

function dismissMicroHint(hintKey, containerId) {
  if (!state.uiPrefs.dismissedHints) state.uiPrefs.dismissedHints = {};
  state.uiPrefs.dismissedHints[hintKey] = true;
  saveState();
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = "";
}

function resetMicroHints() {
  state.uiPrefs.dismissedHints = {};
  saveState();
  renderAll();
  showToast("Подсказки по интерфейсу возвращены");
}

function startTwoMinuteQuickWin() {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const candidates = state.tasks.filter(t => t.date === td && !t.done).sort((a, b) => a.pts - b.pts);
  const pick = candidates[0] || state.habits.filter(h => h.type === "earn" && h.pts <= 3)[0];
  if (!pick) return uiAlert("Все дела закрыты!");
  singleFocusMode = true;
  if (!candidates.length) {
    state.tasks.push({ id: Date.now(), name: pick.name, pts: pick.pts, done: false, date: td, time: "", highEnergy: false, postpones: 0 });
    saveState();
  }
  singleFocusIdx = 0;
  renderToday();
  renderTodayCalorieWidget(todayStr());
  summonButler(`Старт на 2 минуты: просто начни «${pick.name}» (+${pick.pts} б.).`);
}

function openMorningCheckin() {
  const tdInfo = getCycleDayAndPhase(todayStr());
  const hintEl = document.getElementById("morning-cycle-hint");
  if (tdInfo.isPeriod || tdInfo.isPms) {
    hintEl.textContent = `Сегодня ${tdInfo.day}-й день цикла (${tdInfo.phase}). Можно включить «Лёгкий» режим и сократить норму новых слов вдвое.`;
  } else {
    hintEl.textContent = `Сегодня ${tdInfo.day}-й день цикла (${tdInfo.phase}). Выберите режим дня:`;
  }
  openModal("modal-morning");
}

function renderToday() {
  const focusQuest = state.quests.find(q => q.focus) || state.quests[0];
  document.getElementById("today-main-focus").textContent = focusQuest
    ? `${focusQuest.title} (${Math.round((focusQuest.cur / Math.max(1, focusQuest.target)) * 100)}%)`
    : "Выбрать цель в разделе «Ориентиры»";

  const modeLabels = { survival: "Лёгкий", normal: "Обычный", turbo: "Активный" };
  document.getElementById("mode-pill-btn").textContent = modeLabels[state.dayMode] || "Обычный";
  document.getElementById("btn-adhd-focus").classList.toggle("active", singleFocusMode);

  renderMicroHint("hint-today-swipe", "today_swipe", "Свайп вправо по делу — выполнить, влево — перенести на завтра без лишних кликов.");

  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const pDate = getPlannerDate();
  const isPlannerToday = (pDate === td);

  const pTitleEl = document.getElementById("planner-day-title");
  if (pTitleEl) {
    if (isPlannerToday) {
      const nightOn = typeof isNightOverlapNow === "function" && isNightOverlapNow();
      if (nightOn) {
        const bh = String(getDayBoundaryHour()).padStart(2, "0");
        pTitleEl.textContent = `План за ${fmtDdMm(td)} (до ${bh}:00)`;
      } else {
        pTitleEl.textContent = "План на сегодня";
      }
    } else if (pDate === addDaysToStr(td, 1)) pTitleEl.textContent = `План на завтра (${fmtDdMm(pDate)})`;
    else if (pDate === addDaysToStr(td, -1)) pTitleEl.textContent = `План за ${fmtDdMm(pDate)}`;
    else pTitleEl.textContent = `План на ${fmtDdMm(pDate)}`;
  }

  const nowTime = new Date().toTimeString().slice(0, 5);
  const allTodayTasks = state.tasks.filter(t => t.date === td);
  const allPlannerTasks = state.tasks.filter(t => t.date === pDate);
  const todayTasks = allPlannerTasks.filter(t => !t.hidden);
  todayTasks.splice(0, todayTasks.length, ...sortPlannerTasks(todayTasks));

  const done = allTodayTasks.filter(t => t.done).length;
  const total = allTodayTasks.length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  document.getElementById("day-pct").textContent = pct + "%";
  document.getElementById("day-count").textContent = `${done} / ${total}`;
  document.getElementById("day-ring").style.strokeDashoffset = 226.19 * (1 - pct / 100);

  const budgetCats = new Set((state.finCategories.expense || []).filter(c => c.countsBudget !== false).map(c => c.name));
  const todayExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
  const budget = state.dailyBudget || 300;
  document.getElementById("budget-numbers").textContent = `${todayExp} / ${budget} ₽`;
  document.getElementById("budget-bar").style.width = Math.min(100, (todayExp / budget) * 100) + "%";
  document.getElementById("budget-bar").style.background = todayExp > budget ? "var(--danger)" : "linear-gradient(90deg,var(--accent-btn),var(--accent-main))";

  const bBtn = document.getElementById("btn-claim-budget");
  if (state.budgetBonusClaimedDate === td) {
    bBtn.textContent = "Бонус получен"; bBtn.disabled = true;
  } else if (todayExp === 0) {
    document.getElementById("budget-badge").textContent = "+25 б. за 0 ₽";
    bBtn.textContent = "Забрать +25 б."; bBtn.disabled = false;
  } else if (todayExp <= budget) {
    document.getElementById("budget-badge").textContent = `+10 б. (≤${budget} ₽)`;
    bBtn.textContent = "Забрать +10 б."; bBtn.disabled = false;
  } else {
    document.getElementById("budget-badge").textContent = "Лимит превышен";
    bBtn.textContent = "Лимит превышен"; bBtn.disabled = true;
  }

  const focusPane = document.getElementById("single-focus-pane");
  const listEl = document.getElementById("today-list");

  if (singleFocusMode) {
    listEl.style.display = "none";
    focusPane.style.display = "block";
    const pending = todayTasks.filter(t => !t.done && !t.failed);
    if (!pending.length) {
      focusPane.innerHTML = `<div class="sub-card" style="text-align:center; padding:18px;"><strong>Все дела на сегодня выполнены!</strong><br><button class="btn btn-sm" style="margin-top:8px;" onclick="toggleSingleFocusMode()">Вернуться к списку</button></div>`;
    } else {
      const cur = pending[singleFocusIdx % pending.length];
      focusPane.innerHTML = `
        <div class="sub-card" style="text-align:center; padding:18px; border-color:var(--accent-soft);">
          <div style="font-size:11px; color:var(--text-muted); margin-bottom:6px;">В фокусе 1 задача из ${pending.length}</div>
          <div style="font-size:17px; font-weight:800; margin-bottom:6px;">${escapeHtml(cur.name)}</div>
          <div style="font-size:12px; color:var(--accent-soft); margin-bottom:14px;">Награда: +${cur.pts} б. ${cur.time ? `· В ${cur.time}` : ""}</div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <button class="btn btn-ghost" onclick="singleFocusIdx++; renderToday();">Не сейчас →</button>
            <button class="btn" onclick="toggleTask(${cur.id})">✓ Выполнено</button>
          </div>
        </div>
      `;
    }
  } else {
    focusPane.style.display = "none";
    listEl.style.display = "block";
    const pDow = new Date(pDate + "T12:00:00").getDay();
    const virtualRecs = !isPlannerToday
      ? (state.recurring || []).filter(r => (r.days || []).includes(pDow) && !allPlannerTasks.some(t => t.recId === r.id || t.name === r.name))
      : [];

    if (!todayTasks.length && !virtualRecs.length) {
      listEl.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px 0;">${isPlannerToday ? "На сегодня задач нет." : `На ${fmtDdMm(pDate)} задач нет.`}</div>`;
    } else {
      const explicitHtml = todayTasks.map(t => {
        const isFailed = !!t.failed && !t.done;
        const overdue = isPlannerToday && !t.done && !isFailed && t.time && t.time < nowTime;
        return `
        <div class="task-row" id="trow-${t.id}" data-task-id="${t.id}" ontouchstart="tTouchStart(event,${t.id})" ontouchend="tTouchEnd(event,${t.id})">
          <span class="task-drag-handle" title="Перетащить">⋮⋮</span>
          <div class="task-left" onclick="toggleTask(${t.id})">
            <div class="chk ${t.done ? "done" : (isFailed ? "failed" : "")}">${t.done ? "✓" : (isFailed ? "✕" : "")}</div>
            <div style="min-width:0;">
              <div class="task-name ${t.done ? "done" : (isFailed ? "failed" : "")}">${escapeHtml(t.name)}</div>
              <div class="task-meta">
                ${t.time ? `<span class="tag-pill ${overdue ? 'time-overdue' : ''}">${t.time}${t.remindBefore > 0 ? " (" + formatRemindShort(t.remindBefore) + ")" : ""}</span>` : ""}
                ${isFailed ? `<span class="tag-pill" style="color:var(--danger); border-color:var(--danger);">не выполнено</span>` : (isFarmModeOn() ? `<span class="pts-hide-when-no-farm">+${t.pts} б.</span>` : "")}
                ${t.highEnergy ? `<span class="tag-pill">⚡ На высокую энергию</span>` : ""}
                ${t.postpones ? `<span class="tag-pill">перенос: ${t.postpones}</span>` : ""}
              </div>
            </div>
          </div>
          <div style="display:flex; gap:5px;">
            <button class="mini-icon" onclick="openTaskModal(${t.id})" title="Редактировать">✎</button>
            <button class="mini-icon" onclick="postponeTask(${t.id})" title="Перенести на завтра">→</button>
            <button class="mini-icon" style="${isFailed ? "border-color:var(--danger); color:var(--danger);" : ""}" onclick="dismissOrDeleteTask(${t.id})" title="${t.highEnergy ? "Убрать в запас" : (isFailed ? "Скрыть из списка" : "Отметить как невыполненное")}">✕</button>
          </div>
        </div>
      `}).join("");
      const recHtml = virtualRecs.map(r => `
        <div class="task-row" data-rec-id="${r.id}" data-rec-date="${pDate}">
          <span class="task-drag-handle" title="Перетащить">⋮⋮</span>
          <div class="task-left" onclick="completeRecurringForDate(${r.id}, '${pDate}')">
            <div class="chk"></div>
            <div style="min-width:0;">
              <div class="task-name">↻ ${escapeHtml(r.name)}</div>
              <div class="task-meta">
                ${r.time ? `<span class="tag-pill">${r.time}</span>` : ""}
                ${isFarmModeOn() ? `<span class="pts-hide-when-no-farm">+${r.pts || 3} б. · </span>` : ""}<span>регулярное</span>
              </div>
            </div>
          </div>
          <div style="display:flex; gap:5px;">
            <button class="mini-icon" onclick="openRecurringModal(${r.id})" title="Редактировать">✎</button>
            <button class="mini-icon" onclick="skipRecurringForDate(${r.id}, '${pDate}')" title="Пропустить на этот день">✕</button>
          </div>
        </div>`).join("");
      listEl.innerHTML = explicitHtml + recHtml;
    }
  }

  renderTodayCalorieWidget(td);
  renderRecurringList();
  renderProgressCalendar();
  renderWeeklyStats();
  renderQuote();
  if (window.TodayScreen) TodayScreen.flush();
}

let tSwipeX = 0;
function toggleTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  if (!t.done && (!t.pts || t.pts <= 0)) {
    t.done = true;
    t.failed = false;
    t.hidden = false;
    recordHistoryDay(0, 1);
    saveState(); renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const left = state.tasks.filter(x => x.date === td && !x.done).length;
    if (left === 0 && typeof window.triggerButlerEvent === "function") window.triggerButlerEvent("day_complete");
    else showToast(`Выполнено: ${t.name}`);
    return;
  }
  const _wasDone = t.done;
  if (!t.done) {
    t.done = true;
    t.failed = false;
    t.hidden = false;
    if (t.doctorLink) {
      const doc = state.doctors.find(d => d.id === t.doctorLink.docId);
      const grp = doc && doc.groups && doc.groups[t.doctorLink.gIdx];
      if (grp && grp.subitems[t.doctorLink.sIdx]) grp.subitems[t.doctorLink.sIdx].done = true;
    }
    if (t.vuzLink) {
      const subj = state.vuz.find(v => v.id === t.vuzLink.subjId);
      if (subj && subj.subtasks[t.vuzLink.sIdx]) subj.subtasks[t.vuzLink.sIdx].done = true;
    }
    earnAction(t.pts, t.name, {
      taskId: t.id, checkDayComplete: true,
      doctorId: t.doctorLink ? t.doctorLink.docId : null,
      doctorLink: t.doctorLink || null,
      vuzLink: t.vuzLink || null
    });
  } else {
    t.done = false;
    state.points = formatPts(Math.max(0, state.points - t.pts));
    recordHistoryDay(-t.pts, -1);
    saveState(); renderAll();
  }
  if (!_wasDone && typeof window.triggerButlerEvent === "function") {
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const left = state.tasks.filter(x => x.date === td && !x.done).length;
    if (left === 0) window.triggerButlerEvent("day_complete");
  }
}

function dismissOrDeleteTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  if (t.highEnergy) {
    t.date = "";
    t.failed = false;
    t.hidden = false;
    saveState(); renderToday();
    showToast("Задача убрана в запас");
    return;
  }
  if (!t.failed) {
    t.failed = true;
    t.done = false;
    t.hidden = false;
    saveState();
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast("Отмечено как невыполненное (повторный ✕ скроет из списка)");
  } else {
    t.hidden = true;
    saveState();
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast("Скрыто из списка на сегодня (осталось в календаре)");
  }
}

function deleteTaskFromModal() {
  const editId = document.getElementById("tsk-edit-id")?.value;
  if (!editId) return;
  const idNum = isNaN(Number(editId)) ? editId : Number(editId);
  if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "tasks", idNum);
  state.tasks = (state.tasks || []).filter(x => String(x.id) !== String(editId));
  saveState();
  closeModal("modal-task");
  renderAll();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("Задача удалена");
}

function postponeTask(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t || t.done) return;
  const curPostpones = t.postpones || 0;
  if (t.highEnergy || (state.dayMode === "survival" && !t.survivalProtected)) {
    if (!t.highEnergy) t.survivalProtected = true;
    t.postpones = curPostpones + 1;
    t.date = addDaysToStr(t.date || (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()), 1);
    saveState(); renderToday();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(`Перенесено на завтра (переносов: ${t.postpones})`);
    return;
  }
  t.postpones = curPostpones + 1;
  t.pts = formatPts(Math.max(0.5, t.pts / 2));
  t.date = addDaysToStr(t.date || (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()), 1);
  saveState(); renderToday();
  showToast(isFarmModeOn() ? `Перенесено на завтра (награда ${t.pts} б.)` : "Перенесено на завтра");
  const _pt = state.tasks.find(x => x.id === id);
  if (_pt && typeof window.triggerButlerEvent === "function") window.triggerButlerEvent("task_postponed", { name: _pt.name, targetDate: _pt.date });
}

function formatRemindShort(mins) {
  const m = parseInt(mins, 10) || 0;
  if (m <= 0) return "";
  if (m >= 1440) return "−1 д";
  if (m >= 60) return `−${Math.round(m / 60)} ч`;
  return `−${m} м`;
}

function onTaskTimeInputChange() {
  const tVal = (document.getElementById("nt-time")?.value || "").trim();
  const wrap = document.getElementById("nt-remind-wrap");
  if (wrap) wrap.style.display = tVal ? "block" : "none";
}

let taskEntryMode = "single";

function setTaskEntryMode(mode) {
  taskEntryMode = mode === "bulk" ? "bulk" : "single";
  const singlePane = document.getElementById("nt-single-pane");
  const bulkPane = document.getElementById("nt-bulk-pane");
  const bSingle = document.getElementById("nt-mode-single");
  const bBulk = document.getElementById("nt-mode-bulk");
  const moreBtn = document.getElementById("btn-save-task-more");
  const saveBtn = document.getElementById("btn-save-task-main");
  const isEdit = !!(document.getElementById("tsk-edit-id")?.value);
  if (singlePane) singlePane.style.display = taskEntryMode === "single" ? "block" : "none";
  if (bulkPane) bulkPane.style.display = taskEntryMode === "bulk" ? "block" : "none";
  if (bSingle) bSingle.classList.toggle("active", taskEntryMode === "single");
  if (bBulk) bBulk.classList.toggle("active", taskEntryMode === "bulk");
  if (moreBtn) moreBtn.style.display = (!isEdit && taskEntryMode === "single") ? "inline-flex" : "none";
  if (saveBtn) saveBtn.textContent = taskEntryMode === "bulk" ? "Добавить список" : "Сохранить";
  const rWrap = document.getElementById("nt-remind-wrap");
  if (rWrap) {
    if (taskEntryMode === "bulk") rWrap.style.display = "block";
    else onTaskTimeInputChange();
  }
}

function renderTaskQuickDateChips() {
  const box = document.getElementById("nt-quick-dates");
  const dateInp = document.getElementById("nt-date");
  if (!box || !dateInp) return;
  const lTd = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const calTd = todayStr();
  const nextD = addDaysToStr(lTd, 1);
  const curVal = dateInp.value;
  const chips = [
    { ds: lTd, label: lTd !== calTd ? `Текущий день (${fmtDdMm(lTd)})` : `Сегодня (${fmtDdMm(lTd)})` },
    { ds: nextD, label: lTd !== calTd ? `Новый день (${fmtDdMm(nextD)})` : `Завтра (${fmtDdMm(nextD)})` },
    { ds: "", label: "Без даты (список)" }
  ];
  box.innerHTML = chips.map(c => `
    <button type="button" class="seg-pill ${curVal === c.ds ? "active" : ""}" style="padding:3px 9px; font-size:11px;" onclick="pickTaskQuickDate('${c.ds}')">${c.label}</button>
  `).join("");
}

function pickTaskQuickDate(ds) {
  const dateInp = document.getElementById("nt-date");
  if (dateInp) dateInp.value = ds;
  renderTaskQuickDateChips();
}

function openTaskModal(editId = null, presetName = "", presetPts = 5, presetMeta = null, presetDate = null) {
  window._pendingTaskMeta = presetMeta;
  document.getElementById("tsk-edit-id").value = editId || "";
  const delTaskBtn = document.getElementById("btn-del-task");
  if (delTaskBtn) delTaskBtn.style.display = editId ? "inline-flex" : "none";
  const moreBtn = document.getElementById("btn-save-task-more");
  if (moreBtn) moreBtn.style.display = editId ? "none" : "inline-flex";
  if (editId) {
    const t = state.tasks.find(x => x.id === editId);
    if (!t) return;
    document.getElementById("tsk-modal-title").textContent = "Редактировать задачу";
    document.getElementById("nt-name").value = t.name;
    document.getElementById("nt-pts").value = t.pts;
    document.getElementById("nt-date").value = t.date || "";
    document.getElementById("nt-time").value = t.time || "";
    const rb = document.getElementById("nt-remind-before"); if (rb) rb.value = String(t.remindBefore || 0);
    document.getElementById("nt-repeat").value = t.repeat || "none";
    document.getElementById("nt-month-day").value = t.repeatDom || 1;
    document.getElementById("nt-high-energy").checked = !!t.highEnergy;
  } else {
    document.getElementById("tsk-modal-title").textContent = "Новая задача";
    document.getElementById("nt-name").value = presetName;
    document.getElementById("nt-pts").value = presetPts;
    document.getElementById("nt-date").value = presetDate !== null ? presetDate : (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr());
    document.getElementById("nt-time").value = "";
    const rb = document.getElementById("nt-remind-before"); if (rb) rb.value = "0";
    document.getElementById("nt-repeat").value = "none";
    document.getElementById("nt-month-day").value = new Date().getDate();
    document.getElementById("nt-high-energy").checked = false;
  }
  const modeRow = document.getElementById("nt-mode-row");
  if (modeRow) modeRow.style.display = editId ? "none" : "flex";
  const bulkTa = document.getElementById("nt-bulk-text");
  if (bulkTa) bulkTa.value = "";
  setTaskEntryMode("single");
  onTaskRepeatSelectChange();
  onTaskTimeInputChange();
  renderTaskQuickDateChips();
  openModal("modal-task");
}

function saveTask(keepOpen = false) {
  const editId = document.getElementById("tsk-edit-id").value;
  const pts = parseFloat(document.getElementById("nt-pts").value) || 3;
  const date = document.getElementById("nt-date").value;
  const highEnergyChk = document.getElementById("nt-high-energy").checked;

  if (!editId && taskEntryMode === "bulk") {
    const rawLines = (document.getElementById("nt-bulk-text")?.value || "")
      .split(/\r?\n/)
      .map(s => s.trim().replace(/^(?:[-•*]+\s*|\d+[.)]\s+)/, "").trim())
      .filter(Boolean);
    if (!rawLines.length) return uiAlert("Введите хотя бы одну задачу (по одной на строку).");
    const advMin = parseInt(document.getElementById("nt-remind-before")?.value, 10) || 0;
    let added = 0;
    rawLines.forEach((line, idx) => {
      let itemTime = "";
      let itemName = line;
      const tm = line.match(/^(\d{1,2}:\d{2})\s*[-—–:]?\s*(.+)$/);
      if (tm) {
        const [hh, mm] = tm[1].split(":").map(Number);
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
          itemTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
          itemName = tm[2].trim();
        }
      }
      if (!itemName) return;
      state.tasks.push({
        id: Date.now() + idx + Math.random(),
        name: itemName,
        pts,
        done: false,
        date,
        time: itemTime,
        remindBefore: itemTime ? advMin : 0,
        repeat: "none",
        repeatDom: 1,
        repeatDow: date ? new Date(date + "T12:00:00").getDay() : new Date().getDay(),
        highEnergy: highEnergyChk,
        postpones: 0
      });
      added++;
    });
    if (!added) return uiAlert("Введите корректные названия задач.");
    saveState();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    renderAll();
    closeModal("modal-task");
    showToast(`Добавлено задач: ${added}${date ? " на " + fmtDdMm(date) : ""}`);
    return;
  }

  const name = document.getElementById("nt-name").value.trim();
  if (!name) return uiAlert("Введите название задачи.");
  const time = document.getElementById("nt-time").value;
  const remindBefore = time ? (parseInt(document.getElementById("nt-remind-before")?.value, 10) || 0) : 0;
  const repeat = document.getElementById("nt-repeat").value || "none";
  const repeatDom = Math.min(31, Math.max(1, parseInt(document.getElementById("nt-month-day").value, 10) || 1));
  const repeatDow = date ? new Date(date + "T12:00:00").getDay() : new Date().getDay();
  const highEnergy = document.getElementById("nt-high-energy").checked;

  if (time) requestPhoneNotifications();

  if (editId) {
    const t = state.tasks.find(x => String(x.id) === String(editId));
    if (t) Object.assign(t, { name, pts, date, time, remindBefore, repeat, repeatDom, repeatDow, highEnergy });
  } else {
    const newT = { id: Date.now() + Math.random(), name, pts, done: false, date, time, remindBefore, repeat, repeatDom, repeatDow, highEnergy, postpones: 0 };
    if (window._pendingTaskMeta) Object.assign(newT, window._pendingTaskMeta);
    state.tasks.push(newT);
    window._pendingTaskMeta = null;
  }
  saveState();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  renderAll();
  if (keepOpen && !editId) {
    document.getElementById("nt-name").value = "";
    document.getElementById("nt-time").value = "";
    const rb = document.getElementById("nt-remind-before"); if (rb) rb.value = "0";
    onTaskTimeInputChange();
    document.getElementById("nt-name").focus();
    showToast(`Добавлено: ${name}`);
    return;
  }
  closeModal("modal-task");
  showToast(date ? `Запланировано на ${date}${time ? " в " + time : ""}` : "Добавлено в общий список");
  if (window._returnToEnergyModal) { window._returnToEnergyModal = false; openBacklogAndTemplates("energy"); }
}

function selectMorningMode(mode) {
  state.dayMode = mode;
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  state.energyLog[td] = mode;
  if (mode === "turbo") {
    let added = 0;
    state.tasks.forEach(t => {
      if (!t.date && t.highEnergy && !t.done) { t.date = td; added++; }
    });
    state.habits.filter(h => h.type === "earn" && h.highEnergy).forEach(h => {
      if (!state.tasks.some(t => t.date === td && t.name === h.name)) {
        state.tasks.push({ id: Date.now() + Math.random(), name: h.name, pts: h.pts, done: false, date: td, time: "", highEnergy: true, postpones: 0 });
        added++;
      }
    });
    if (added) showToast(`Турбо: добавлено ${added} дел для высокой энергии`);
    else showToast("Активный режим включён");
  }
  saveState(); closeModal("modal-morning"); renderToday();
}

function openBacklogAndTemplates(tab = "list") {
  switchBlTab(tab);
  openModal("modal-backlog");
}

function switchBlTab(tab) {
  ["list", "energy", "tpl"].forEach(k => {
    document.getElementById("bl-tab-" + k).classList.toggle("active", tab === k);
    document.getElementById("bl-pane-" + k).style.display = tab === k ? "block" : "none";
  });
  if (tab === "list") renderBacklogList();
  else if (tab === "energy") renderHighEnergyPool();
  else renderTemplatesList();
}

function renderBacklogList() {
  const backlog = state.tasks.filter(t => !t.date && !t.highEnergy);
  const el = document.getElementById("bl-pane-list");
  if (!backlog.length) {
    el.innerHTML = `<p style="font-size:12px; color:var(--text-muted);">Общий список пуст.</p>`;
  } else {
    el.innerHTML = backlog.map(t => `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="min-width:0; flex:1;"><div style="font-weight:600; font-size:13px;">${escapeHtml(t.name)}</div><div style="font-size:11px; color:var(--text-muted);">+${t.pts} б.</div></div>
        <div style="display:flex; gap:4px;">
          <button class="btn btn-pill" onclick="moveBacklogToToday(${t.id})">На сегодня</button>
          <button class="mini-icon" onclick="closeModal('modal-backlog'); openTaskModal(${t.id})"></button>
          <button class="mini-icon" onclick="deleteBacklogItem(${t.id})">✕</button>
        </div>
      </div>
    `).join("");
  }
}

function addHabitToTodayPlan(hid, highEnergy = false) {
  const h = state.habits.find(x => x.id === hid);
  if (!h) return;
  state.tasks.push({ id: Date.now() + Math.random(), name: h.name, pts: h.pts, done: false, date: (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()), time: "", highEnergy, postpones: 0 });
  saveState(); renderToday();
  showToast(`«${h.name}» добавлено на сегодня`);
}

function moveBacklogToToday(id) {
  const t = state.tasks.find(x => x.id === id);
  if (t) { t.date = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr(); saveState(); renderToday(); renderBacklogList(); renderHighEnergyPool(); }
}

function openTemplateBuilder() {
  templateDraftItems = [];
  document.getElementById("tpl-b-title").value = "";
  document.getElementById("tpl-b-name").value = "";
  document.getElementById("tpl-b-pts").value = 4;
  const catSel = document.getElementById("tpl-b-cat");
  const cats = [...new Set(state.habits.filter(h => h.type === "earn").map(h => h.cat))];
  catSel.innerHTML = `<option value="__manual__">— Ввести вручную —</option>` + cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");
  onTplCatChange();
  renderTemplateDraftList();
  document.getElementById("tpl-builder-box").style.display = "block";
}

function onTplCatChange() {
  const cat = document.getElementById("tpl-b-cat").value;
  const wrap = document.getElementById("tpl-b-item-wrap");
  if (cat === "__manual__") { wrap.style.display = "none"; return; }
  wrap.style.display = "block";
  const items = state.habits.filter(h => h.type === "earn" && h.cat === cat).sort((a, b) => a.pts - b.pts);
  document.getElementById("tpl-b-item").innerHTML = `<option value="">— Выберите задачу —</option>` + items.map(h => `<option value="${h.id}">${escapeHtml(h.name)} (+${h.pts} б.)</option>`).join("");
}

function onTplItemChange() {
  const id = parseInt(document.getElementById("tpl-b-item").value);
  const h = state.habits.find(x => x.id === id);
  if (h) {
    document.getElementById("tpl-b-name").value = h.name;
    document.getElementById("tpl-b-pts").value = h.pts;
  }
}

function addStepToTemplateDraft() {
  const name = document.getElementById("tpl-b-name").value.trim();
  const pts = parseFloat(document.getElementById("tpl-b-pts").value) || 3;
  if (!name) return;
  templateDraftItems.push({ name, pts, time: "" });
  document.getElementById("tpl-b-name").value = "";
  renderTemplateDraftList();
}

function renderTemplateDraftList() {
  const box = document.getElementById("tpl-b-draft-list");
  box.innerHTML = templateDraftItems.map((it, idx) => `
    <div style="display:flex; justify-content:space-between; font-size:12px; padding:4px 0; border-bottom:1px solid var(--border-color);">
      <span>• ${escapeHtml(it.name)} (+${it.pts} б.)</span>
      <span style="cursor:pointer; color:var(--danger);" onclick="templateDraftItems.splice(${idx},1); renderTemplateDraftList();">✕</span>
    </div>
  `).join("");
}

function commitTemplateDraft() {
  const title = document.getElementById("tpl-b-title").value.trim();
  if (!title || !templateDraftItems.length) return uiAlert("Введите название шаблона и добавьте хотя бы одну задачу.");
  state.dayTemplates.push({ id: Date.now(), title, items: [...templateDraftItems] });
  document.getElementById("tpl-builder-box").style.display = "none";
  saveState(); renderTemplatesList();
  showToast("Шаблон дня сохранён");
}

async function saveTodayAsTemplate() {
  const tdTasks = state.tasks.filter(t => t.date === (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr()));
  if (!tdTasks.length) return uiAlert("На сегодня нет задач для сохранения в шаблон.");
  const title = await uiPrompt("Название шаблона дня:");
  if (!title || !title.trim()) return;
  state.dayTemplates.push({ id: Date.now(), title: title.trim(), items: tdTasks.map(t => ({ name: t.name, pts: t.pts, time: t.time || "" })) });
  saveState(); renderTemplatesList();
  showToast("Шаблон сохранён");
}

function renderTemplatesList() {
  const el = document.getElementById("tpl-list");
  if (!state.dayTemplates.length) {
    el.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:10px;">Сохранённых шаблонов пока нет.</div>`;
    return;
  }
  el.innerHTML = state.dayTemplates.map(tpl => `
    <div class="sub-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700; font-size:13px;">${escapeHtml(tpl.title)}</div>
          <div style="font-size:11px; color:var(--text-muted);">${tpl.items.map(x => x.name).join(", ")}</div>
        </div>
        <div style="display:flex; gap:5px;">
          <button class="btn btn-pill" onclick="applyDayTemplate(${tpl.id})">На сегодня</button>
          <button class="mini-icon" onclick="deleteDayTemplate(${tpl.id})">✕</button>
        </div>
      </div>
    </div>
  `).join("");
}

function applyDayTemplate(id) {
  const tpl = state.dayTemplates.find(x => x.id === id);
  if (!tpl) return;
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  tpl.items.forEach(it => {
    state.tasks.push({ id: Date.now() + Math.random(), name: it.name, pts: it.pts, done: false, date: td, time: it.time || "", highEnergy: false, postpones: 0 });
  });
  saveState(); closeModal("modal-backlog"); renderToday();
  showToast(`Шаблон «${tpl.title}» загружен в план дня`);
}

function deleteDayTemplate(id) {
  state.dayTemplates = state.dayTemplates.filter(x => x.id !== id);
  saveState(); renderTemplatesList();
}

function claimBudgetBonus() {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  if (state.budgetBonusClaimedDate === td) return;
  const budgetCats = new Set((state.finCategories.expense || []).filter(c => c.countsBudget !== false).map(c => c.name));
  const todayExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
  if (todayExp === 0) {
    state.budgetBonusClaimedDate = td;
    earnAction(25, "Не потратила деньги за день", { habitId: 602 });
  } else if (todayExp <= (state.dailyBudget || 300)) {
    state.budgetBonusClaimedDate = td;
    earnAction(10, `Уложилась в бюджет ${state.dailyBudget || 300} ₽`);
  }
}

// --- Режим «Одно дело», горизонтальный свайп задач и полоска калорий ---
(function() {
  // ---------- 5. "ОДНО ДЕЛО" (TOP-FIRST PRIORITY ORDER FROM USER'S LIST) ----------
  let currentFocusIdx = 0;

  function getOrderedFocusPool() {
    const pDate = typeof getPlannerDate === "function" ? getPlannerDate() : (typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr());
    const dayTasks = (state.tasks || []).filter(t => t.date === pDate && !t.done && !t.failed && !t.hidden && !t.medKey);
    return typeof sortPlannerTasks === "function" ? sortPlannerTasks(dayTasks) : dayTasks;
  }

  window.toggleSingleFocusMode = function() {
    singleFocusMode = !singleFocusMode;
    if (singleFocusMode) currentFocusIdx = 0;
    renderToday();
  };

  window.rerollSingleFocusTask = function(resetToTop = false) {
    const pool = getOrderedFocusPool();
    if (!pool.length || resetToTop) {
      currentFocusIdx = 0;
    } else {
      currentFocusIdx = (currentFocusIdx + 1) % pool.length;
    }
    renderToday();
  };

  TodayScreen.after(function () {
    applyCalorieVisibility();
    syncMaleCycleVisibility();

    const btn = document.getElementById("btn-adhd-focus");
    if (btn) btn.textContent = singleFocusMode ? "Весь список" : "Одно дело";

    if (singleFocusMode) {
      const nonMedPending = getOrderedFocusPool();
      const focusPane = document.getElementById("single-focus-pane");
      if (!focusPane) return;

      if (!nonMedPending.length) {
        currentFocusIdx = 0;
        focusPane.innerHTML = `
          <div class="sub-card" style="text-align:center; padding:18px;">
            <div style="font-size:15px; font-weight:800; margin-bottom:4px;">Свободных дел нет</div>
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Все обычные задачи закрыты.</div>
            <button type="button" class="btn btn-ghost btn-sm" onclick="toggleSingleFocusMode()">Открыть список</button>
          </div>`;
      } else {
        if (currentFocusIdx >= nonMedPending.length) currentFocusIdx = 0;
        const chosen = nonMedPending[currentFocusIdx];
        focusPane.innerHTML = `
          <div class="sub-card" style="padding:16px; border-color:var(--accent-soft);">
            <div style="font-size:10.5px; color:var(--accent-soft); font-weight:700; text-transform:uppercase; margin-bottom:6px;">Задача ${currentFocusIdx + 1} из ${nonMedPending.length}</div>
            <div style="font-size:16px; font-weight:800; margin-bottom:6px;">${escapeHtml(chosen.name)}</div>
            <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:12px;">${chosen.time ? "Ко времени: " + chosen.time : ""}${isFarmModeOn() && chosen.pts ? (chosen.time ? " · " : "") + "+" + formatPts(chosen.pts) + " б." : ""}</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
              <button type="button" class="btn" onclick="toggleTask(${chosen.id}); rerollSingleFocusTask(true);">Выполнить</button>
              <button type="button" class="btn btn-ghost" onclick="rerollSingleFocusTask(false)">Следующее →</button>
            </div>
          </div>`;
      }
    }
  });

  window.tTouchStart = function(e, id) {
    if (!e.changedTouches || !e.changedTouches.length) return;
    _tSwipeX = e.changedTouches[0].clientX;
    _tSwipeY = e.changedTouches[0].clientY;
  };
  window.tTouchEnd = function(e, id) {
    if (window._taskDragActive) return;
    if (!e.changedTouches || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - _tSwipeX;
    const dy = e.changedTouches[0].clientY - _tSwipeY;
    // Trigger ONLY on a deliberate, almost-flat horizontal swipe (>= 110px sideways, <= 30px vertically)
    if (Math.abs(dy) > 30 || Math.abs(dx) < 110 || Math.abs(dx) < Math.abs(dy) * 3) return;
    if (dx > 110) toggleTask(id);
    else if (dx < -110) postponeTask(id);
  };


  // ---------- 4. CALORIE PROGRESS BAR (REPLACING INTERACTIVE RANGE SLIDER) ----------
  function updateTodayKcalBar() {
    const bar = document.getElementById("kcal-day-bar");
    if (!bar || typeof getKbzhuTargets !== "function") return;
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const tgt = getKbzhuTargets(td);
    const list = (state.foodLog || []).filter(e => e.date === td);
    const eatenK = list.reduce((s, it) => s + (it.kcal || 0), 0);
    const targetK = Math.max(1, tgt.targetKcal || 1500);
    const pct = Math.min(100, Math.max(0, Math.round((eatenK / targetK) * 100)));
    bar.style.width = pct + "%";
    bar.style.background = eatenK > targetK * 1.05
      ? "var(--danger)"
      : "linear-gradient(90deg, var(--accent-btn), var(--accent-mid))";
  }


  TodayScreen.after(updateTodayKcalBar);
  setTimeout(updateTodayKcalBar, 300);
})();

// --- Пул ресурсных задач (высокая энергия) и быстрое удаление из бэклога ---
(function() {
  window.renderHighEnergyPool = function() {
    const el = document.getElementById("bl-pane-energy");
    if (!el || !state) return;
    const allHeTasks = (state.tasks || []).filter(t => t.highEnergy && !t.done);
    const poolHabits = (state.habits || []).filter(h => h.type === "earn" && h.highEnergy);

    let out = `
      <button type="button" class="btn btn-sm" style="width:100%; margin-bottom:10px;" onclick="openNewHighEnergyTask()">+ Добавить дело для высокой энергии</button>
    `;

    if (!allHeTasks.length && !poolHabits.length) {
      out += `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Список пуст. Добавьте задачи, которые удобно брать в дни с высокой энергией.</div>`;
    } else {
      out += allHeTasks.map(t => {
        const isInPlan = !!t.date;
        return `
          <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:13px;">${escapeHtml(t.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">
                ${isInPlan ? `В плане: ${formatShortDateRu(t.date)}` : "В запасе (для активного дня)"}
              </div>
            </div>
            <div style="display:flex; gap:5px; flex-shrink:0;">
              ${!isInPlan ? `<button type="button" class="btn btn-ghost btn-pill" onclick="moveBacklogToToday(${t.id})">+ На сегодня</button>` : ""}
              <button type="button" class="mini-icon" onclick="deleteBacklogItem(${t.id})" title="Удалить">✕</button>
            </div>
          </div>
        `;
      }).join("");

      out += poolHabits.map(h => `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:13px;">${escapeHtml(h.name)}</div>
            <div style="font-size:11px; color:var(--text-muted);">Из привычек</div>
          </div>
          <button type="button" class="btn btn-ghost btn-pill" onclick="addHabitToTodayPlan(${h.id}, true)">+ В план</button>
        </div>
      `).join("");
    }

    el.innerHTML = out;
  };


  // ---------- 5. HIGH-ENERGY / RESOURCE TASKS FIX (NO KICKOUT + INSTANT DELETE) ----------
  window._returnToEnergyModal = false;

  window.openNewHighEnergyTask = function () {
    window._returnToEnergyModal = true;
    closeModal("modal-backlog");
    if (typeof openTaskModal === "function") {
      openTaskModal(null, "", 5, null, "");
      const chk = document.getElementById("nt-high-energy");
      if (chk) chk.checked = true;
    }
  };



  window.deleteBacklogItem = function (id) {
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "tasks", id);
    state.tasks = (state.tasks || []).filter((x) => String(x.id) !== String(id));
    saveState();
    if (typeof renderBacklogList === "function") renderBacklogList();
    if (typeof renderHighEnergyPool === "function") renderHighEnergyPool();
    if (typeof renderToday === "function") renderToday();
    showToast("Дело удалено");
  };

})();

// --- Прямое перетаскивание любых задач в «Плане на сегодня» (без ограничений) ---
(function () {
  let _taskDragBound = false;

  function bindTodayTaskLongPressDrag() {
    if (_taskDragBound) return;
    const listEl = document.getElementById("today-list");
    if (!listEl) return;
    _taskDragBound = true;

    let holdTimer = null;
    let draggingRow = null;
    let startX = 0, startY = 0;
    let suppressClick = false;

    const cancelHold = () => {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    };

    const getPoint = (ev) => {
      if (ev.touches && ev.touches.length) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
      if (ev.changedTouches && ev.changedTouches.length) return { x: ev.changedTouches[0].clientX, y: ev.changedTouches[0].clientY };
      return { x: ev.clientX, y: ev.clientY };
    };

    const activateDrag = (row) => {
      holdTimer = null;
      draggingRow = row;
      suppressClick = true;
      window._taskDragActive = true;
      row.classList.add("task-row-dragging");
      listEl.classList.add("task-list-dragging");
      try { if (navigator.vibrate) navigator.vibrate(20); } catch (e) {}
    };

    const startHold = (ev) => {
      if (ev.type === "mousedown" && ev.button !== 0) return;
      if (ev.touches && ev.touches.length > 1) return;
      if (ev.target.closest("button, .chk, input, a")) return;
      const row = ev.target.closest(".task-row");
      if (!row || (!row.dataset.taskId && !row.dataset.recId)) return;

      const pt = getPoint(ev);
      startX = pt.x;
      startY = pt.y;
      cancelHold();

      if (ev.target.closest(".task-drag-handle")) {
        if (ev.cancelable) ev.preventDefault();
        activateDrag(row);
        return;
      }

      holdTimer = setTimeout(() => activateDrag(row), 280);
    };

    const onMove = (ev) => {
      if (!holdTimer && !draggingRow) return;
      const pt = getPoint(ev);
      if (holdTimer) {
        if (Math.hypot(pt.x - startX, pt.y - startY) > 10) {
          cancelHold();
        }
        return;
      }
      if (!draggingRow) return;
      if (ev.cancelable) ev.preventDefault();

      if (pt.y < 90) window.scrollBy(0, -10);
      else if (pt.y > window.innerHeight - 100) window.scrollBy(0, 10);

      const rows = [...listEl.querySelectorAll(".task-row")].filter((r) => r !== draggingRow);
      for (const target of rows) {
        const rect = target.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (pt.y >= rect.top - 8 && pt.y <= rect.bottom + 8) {
          if (pt.y < midY) {
            if (target.previousElementSibling !== draggingRow) target.before(draggingRow);
          } else {
            if (target.nextElementSibling !== draggingRow) target.after(draggingRow);
          }
          break;
        }
      }
    };

    const finishDrag = () => {
      cancelHold();
      if (!draggingRow) return;
      draggingRow.classList.remove("task-row-dragging");
      listEl.classList.remove("task-list-dragging");
      draggingRow = null;
      window._taskDragActive = false;

      const allRows = [...listEl.querySelectorAll(".task-row")];
      const pDate = typeof getPlannerDate === "function" ? getPlannerDate() : todayStr();

      allRows.forEach((row, idx) => {
        const ord = idx + 1;
        if (row.dataset.taskId) {
          const t = (state.tasks || []).find((x) => String(x.id) === row.dataset.taskId);
          if (t) t.sortOrder = ord;
        } else if (row.dataset.recId) {
          // Materialize virtual recurring task for this date so its custom position persists!
          const r = (state.recurring || []).find((x) => String(x.id) === row.dataset.recId);
          const ds = row.dataset.recDate || pDate;
          if (r) {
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
                postpones: 0,
                sortOrder: ord
              };
              state.tasks.push(t);
            } else {
              t.sortOrder = ord;
            }
            row.dataset.taskId = String(t.id);
            delete row.dataset.recId;
          }
        }
      });

      saveState();
      renderToday();
      showToast("Порядок задач сохранён");
      setTimeout(() => { suppressClick = false; }, 160);
    };

    listEl.addEventListener("click", (ev) => {
      if (suppressClick) {
        ev.preventDefault();
        ev.stopPropagation();
        suppressClick = false;
      }
    }, true);

    listEl.addEventListener("contextmenu", (ev) => {
      if (holdTimer || draggingRow) ev.preventDefault();
    });

    listEl.addEventListener("touchstart", startHold, { passive: false });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", finishDrag, { passive: true });
    window.addEventListener("touchcancel", finishDrag, { passive: true });

    listEl.addEventListener("mousedown", startHold);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", finishDrag);
  }

  if (typeof TodayScreen !== "undefined" && typeof TodayScreen.after === "function") {
    TodayScreen.after(bindTodayTaskLongPressDrag);
  }
})();

// ==================== 7. RECURRING TASKS ====================
function switchRecurringView(mode) {
  recViewMode = mode;
  document.getElementById("rec-view-all").classList.toggle("active", mode === "all");
  document.getElementById("rec-view-week").classList.toggle("active", mode === "week");
  renderRecurringList();
}

function renderRecurringList() {
  document.getElementById("rec-count-badge").textContent = state.recurring.length;
  const el = document.getElementById("recurring-list");
  const dayNames = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  if (!state.recurring.length) {
    el.innerHTML = `<div style="font-size:12px; color:var(--text-muted);">Нет регулярных задач.</div>`;
    return;
  }
  if (recViewMode === "week") {
    const order = [1, 2, 3, 4, 5, 6, 0];
    el.innerHTML = order.map(d => {
      const items = state.recurring.filter(r => r.days.includes(d));
      return `
        <div class="sub-card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <strong style="font-size:12.5px; color:var(--accent-soft);">${dayNames[d]}</strong>
            <span class="tag-pill">${items.length} дел</span>
          </div>
          ${items.length ? items.map(it => `<div style="font-size:11.5px; display:flex; justify-content:space-between; padding:2px 0;"><span>• ${escapeHtml(it.name)}${isFarmModeOn() ? ` (+${it.pts} б.)` : ""}</span><span style="cursor:pointer; color:var(--text-muted);" onclick="openRecurringModal(${it.id})">✎</span></div>`).join("") : `<div style="font-size:11px; color:var(--text-muted);">Свободный день</div>`}
        </div>
      `;
    }).join("");
    return;
  }
  el.innerHTML = state.recurring.map(r => `
    <div class="task-row" style="padding:7px 2px;">
      <div>
        <div style="font-weight:600; font-size:13px;">${escapeHtml(r.name)} ${isFarmModeOn() ? `<span class="pts-hide-when-no-farm" style="color:var(--accent-soft); font-size:11px;">+${r.pts} б.</span>` : ""}</div>
        <div style="font-size:11px; color:var(--text-muted);">${r.days.map(d => dayNames[d]).join(", ")}${r.time ? " · " + r.time : ""}</div>
      </div>
      <div style="display:flex; gap:5px;">
        <button class="mini-icon" onclick="openRecurringModal(${r.id})">✎</button>
        <button class="mini-icon" onclick="deleteRecurring(${r.id})">✕</button>
      </div>
    </div>
  `).join("");
  const repTasks = (state.tasks || []).filter(t => t.repeat && t.repeat !== "none");
  const seen = new Set();
  const uniqRep = [];
  repTasks.forEach(t => {
    const key = `${t.name}|${t.repeat}`;
    if (!seen.has(key)) { seen.add(key); uniqRep.push(t); }
  });
  const badge = document.getElementById("rec-count-badge");
  if (badge) badge.textContent = (state.recurring || []).length + uniqRep.length;
  if (uniqRep.length && el) {
    const repLbls = { daily: "Каждый день", weekly: "Каждую неделю", monthly: "Каждый месяц" };
    const sec = document.createElement("div");
    sec.style.marginTop = "8px";
    sec.innerHTML = `<div style="font-size:11px; font-weight:700; color:var(--text-muted); margin-bottom:5px;">Повторяющиеся задачи из плана:</div>` +
      uniqRep.map(t => `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:12.5px;">${escapeHtml(t.name)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${repLbls[t.repeat] || t.repeat}</div>
          </div>
          <button type="button" class="mini-icon" title="Удалить серию повторов" onclick="deleteRepeatingTaskSeries('${escapeAttr(t.name)}')">✕</button>
        </div>
      `).join("");
    el.appendChild(sec);
  }
}

async function deleteRepeatingTaskSeries(name) {
  if (!await uiConfirm(`Удалить все повторы задачи «${name}»?`)) return;
  (state.tasks || []).filter(t => t.name === name && ((t.repeat && t.repeat !== "none") || t.repKey || !t.done)).forEach(t => SyncPolicy.noteDeleted(state, "tasks", t.id));
  state.tasks = (state.tasks || []).filter(t => !(t.name === name && ((t.repeat && t.repeat !== "none") || t.repKey || !t.done)));
  saveState();
  if (typeof renderAll === "function") renderAll();
  showToast(`Повторы «${name}» удалены`);
}

function openRecurringModal(editId = null) {
  document.getElementById("rec-edit-id").value = editId || "";
  const catSel = document.getElementById("rec-cat-select");
  const cats = [...new Set(state.habits.filter(h => h.type === "earn").map(h => h.cat))];
  catSel.innerHTML = `<option value="__manual__">— Ввести вручную —</option><option value="__bundle__"> Выбрать из комплекса (раскроется в задачи)</option>` + cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");

  let selectedDays = [1, 3, 5];
  if (editId) {
    const r = state.recurring.find(x => x.id === editId);
    if (!r) return;
    document.getElementById("rec-modal-title").textContent = "Редактировать регулярное дело";
    document.getElementById("rec-name").value = r.name;
    document.getElementById("rec-pts").value = r.pts;
    const rt = document.getElementById("rec-time"); if (rt) rt.value = r.time || "";
    selectedDays = [...r.days];
  } else {
    document.getElementById("rec-modal-title").textContent = "Новое регулярное дело";
    document.getElementById("rec-name").value = "";
    document.getElementById("rec-pts").value = 5;
    const rt = document.getElementById("rec-time"); if (rt) rt.value = "";
  }
  onRecCatChange();
  renderRecDowGrid(selectedDays);
  openModal("modal-recurring");
}

function onRecCatChange() {
  const cat = document.getElementById("rec-cat-select").value;
  const wrap = document.getElementById("rec-item-picker-wrap");
  const manualBox = document.getElementById("rec-manual-fields");
  const itemSel = document.getElementById("rec-item-select");

  if (cat === "__manual__") {
    wrap.style.display = "none";
    manualBox.style.display = "block";
    return;
  }
  wrap.style.display = "block";
  if (cat === "__bundle__") {
    manualBox.style.display = "none";
    document.getElementById("rec-item-picker-lbl").textContent = "2. Выбрать комплекс (все его дела добавятся по отдельности)";
    itemSel.innerHTML = `<option value="">— Выберите комплекс —</option>` + state.bundles.map(b => `<option value="${b.id}">${escapeHtml(b.name)} (${b.habitIds.length} дел)</option>`).join("");
  } else {
    manualBox.style.display = "block";
    document.getElementById("rec-item-picker-lbl").textContent = "2. Выбрать дело из категории";
    const items = state.habits.filter(h => h.type === "earn" && h.cat === cat).sort((a, b) => a.pts - b.pts);
    itemSel.innerHTML = `<option value="">— Выберите задачу —</option>` + items.map(h => `<option value="${h.id}">${escapeHtml(h.name)} (+${h.pts} б.)</option>`).join("");
  }
}

function onRecItemChange() {
  const cat = document.getElementById("rec-cat-select").value;
  if (cat === "__bundle__") return;
  const id = parseInt(document.getElementById("rec-item-select").value);
  const h = state.habits.find(x => x.id === id);
  if (h) {
    document.getElementById("rec-name").value = h.name;
    document.getElementById("rec-pts").value = h.pts;
  }
}

function renderRecDowGrid(selectedDays) {
  const order = [{ d: 1, l: "Пн" }, { d: 2, l: "Вт" }, { d: 3, l: "Ср" }, { d: 4, l: "Чт" }, { d: 5, l: "Пт" }, { d: 6, l: "Сб" }, { d: 0, l: "Вс" }];
  document.getElementById("rec-dow-grid").innerHTML = order.map(o => {
    const load = state.recurring.filter(r => r.days.includes(o.d)).length;
    const isSel = selectedDays.includes(o.d);
    return `<div class="dow-btn ${isSel ? "selected" : ""}" data-dow="${o.d}" onclick="this.classList.toggle('selected')"><span class="dow-day">${o.l}</span><span class="dow-load">${load} дел</span></div>`;
  }).join("");
}

function saveRecurring() {
  const editId = document.getElementById("rec-edit-id").value;
  const cat = document.getElementById("rec-cat-select").value;
  const days = [...document.querySelectorAll("#rec-dow-grid .dow-btn.selected")].map(el => parseInt(el.dataset.dow));
  if (!days.length) return uiAlert("Выберите хотя бы один день недели.");
  const time = (document.getElementById("rec-time")?.value || "").trim();

  if (cat === "__bundle__" && !editId) {
    const bId = parseInt(document.getElementById("rec-item-select").value);
    const b = state.bundles.find(x => x.id === bId);
    if (!b) return uiAlert("Выберите комплекс.");
    let cnt = 0;
    b.habitIds.forEach(hid => {
      const h = state.habits.find(x => x.id === hid);
      if (h) {
        state.recurring.push({ id: Date.now() + Math.random(), name: h.name, pts: h.pts, days, time });
        cnt++;
      }
    });
    checkNewDayRollover();
    saveState(); closeModal("modal-recurring"); renderRecurringList(); renderToday(); renderProgressCalendar();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(`Добавлено ${cnt} регулярных задач из комплекса «${b.name}»`);
    return;
  }

  const name = document.getElementById("rec-name").value.trim();
  const pts = parseFloat(document.getElementById("rec-pts").value) || 3;
  if (!name) return uiAlert("Укажите название задачи.");

  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const dow = new Date(td + "T12:00:00").getDay();
  if (editId) {
    const rec = state.recurring.find(x => String(x.id) === String(editId));
    if (rec) {
      rec.name = name;
      rec.pts = pts;
      rec.days = days;
      rec.time = time;
      const activeToday = Array.isArray(rec.days) && rec.days.includes(dow);
      if (!activeToday) {
        state.tasks = (state.tasks || []).filter(t => !(t.date === td && String(t.recId) === String(rec.id) && !t.done));
      } else {
        let found = false;
        (state.tasks || []).forEach(t => {
          if (t.date === td && String(t.recId) === String(rec.id)) {
            found = true;
            if (!t.done) {
              t.name = rec.name;
              t.pts = rec.pts;
              t.time = rec.time;
            }
          }
        });
        if (!found) {
          state.tasks.push({ id: Date.now() + Math.random(), recId: rec.id, name: rec.name, pts: rec.pts, done: false, date: td, time: rec.time || "", highEnergy: false, postpones: 0 });
        }
      }
    }
  } else {
    state.recurring.push({ id: Date.now(), name, pts, days, time });
    checkNewDayRollover();
  }
  saveState();
  closeModal("modal-recurring");
  renderRecurringList();
  renderToday();
  renderProgressCalendar();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("Регулярное расписание сохранено");
}

function deleteRecurring(id) {
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  SyncPolicy.noteDeleted(state, "recurring", id);
  (state.tasks || []).filter(t => t.date === td && t.recId === id && !t.done).forEach(t => SyncPolicy.noteDeleted(state, "tasks", t.id));
  state.recurring = (state.recurring || []).filter(x => x.id !== id);
  state.tasks = (state.tasks || []).filter(t => !(t.date === td && t.recId === id && !t.done));
  saveState();
  renderRecurringList();
  renderToday();
  renderProgressCalendar();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("Регулярная задача удалена");
}

// ==================== 8. PROGRESS CALENDAR (FUTURE SCHEDULE + PAST DONE/MISSED REPORT) ====================
function shiftCalMonth(delta) {
  calViewDate = new Date(calViewDate.getFullYear(), calViewDate.getMonth() + delta, 1);
  renderProgressCalendar();
}

function getScheduledItemsForDate(ds) {
  const explicitTasks = state.tasks.filter(t => t.date === ds);
  const [y, m, d] = ds.split("-").map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  const recForDow = state.recurring.filter(r => r.days.includes(dow));

  const merged = explicitTasks.map(t => ({
    name: t.name, time: t.time || "", pts: t.pts, done: !!t.done, isRecurring: !!t.recId
  }));
  recForDow.forEach(r => {
    const alreadyPresent = explicitTasks.some(t => t.recId === r.id || t.name === r.name);
    if (!alreadyPresent) {
      merged.push({ name: r.name, time: r.time || "", pts: r.pts, done: false, isRecurring: true });
    }
  });

  // Repeating tasks for future dates
  (state.tasks || []).forEach(t => {
    if (!t.repeat || t.repeat === "none") return;
    let hit = false;
    if (t.repeat === "daily") hit = true;
    else if (t.repeat === "weekly" && typeof t.repeatDow === "number") hit = (dow === t.repeatDow);
    else if (t.repeat === "monthly" && typeof t.repeatDom === "number") hit = (d === t.repeatDom);
    if (hit && !merged.some(x => x.name === t.name)) {
      merged.push({ name: t.name, time: t.time || "", pts: t.pts || 3, done: false, isRecurring: true });
    }
  });

  // Reminders (monthly / weekly / once)
  (state.reminders || []).forEach(r => {
    let hit = false;
    if (r.freq === "once") hit = (r.when === ds);
    else if (r.freq === "weekly") hit = (parseInt(r.when, 10) % 7 === dow);
    else if (r.freq === "monthly") hit = (parseInt(r.when, 10) === d);
    if (hit) {
      const lbl = ` Напоминание: ${r.title}`;
      if (!merged.some(x => x.name === lbl)) {
        merged.push({ name: lbl, time: "", pts: 2, done: false, isReminder: true });
      }
    }
  });

  // Active medication courses on ds
  (state.medications || []).forEach(med => {
    const inf = isMedicationActiveOnDate(med, ds);
    if (!inf.active) return;
    (med.slots || []).forEach(slot => {
      const medKey = `${med.id}_${slot.time}_${ds}`;
      if (!explicitTasks.some(t => t.medKey === medKey)) {
        const dPart = inf.doseLabel ? ` · ${inf.doseLabel}` : "";
        merged.push({
          name: `${med.name}${dPart} [день ${inf.dayNum}/${inf.durDays}] (${slot.label})`,
          time: slot.time, pts: 2, done: false, isMed: true
        });
      }
    });
  });

  return merged;
}

function toggleCalLayer(layer) {
  if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
  state.calLayers[layer] = !state.calLayers[layer];
  saveState();
  renderProgressCalendar();
}

function renderProgressCalendar() {
  const layers = state.calLayers || { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
  ["tasks", "shifts", "cycle", "rhythms", "birthdays"].forEach(k => {
    const btn = document.getElementById("cal-layer-" + k);
    if (btn) btn.classList.toggle("active", layers[k] !== false);
  });

  const months = ["Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"];
  const y = calViewDate.getFullYear(), m = calViewDate.getMonth();
  document.getElementById("cal-month-label").textContent = `${months[m]} ${y}`;
  const firstDay = new Date(y, m, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const shiftSet = new Set(state.workShifts || []);

  let html = "";
  for (let i = 0; i < offset; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayTasks = state.tasks.filter(t => t.date === ds);
    const total = dayTasks.length;
    const done = dayTasks.filter(t => t.done).length;
    const ratio = (layers.tasks !== false && total > 0) ? (done / total) : 0;
    const dashOffset = 69.11 * (1 - ratio);
    const fullCls = (layers.tasks !== false && total > 0 && done === total) ? "day-100" : "";
    const isShift = (layers.shifts !== false) && shiftSet.has(ds);
    const shiftCls = isShift ? "is-shift" : "";
    const selCls = selectedCalDay === ds ? "selected-day" : "";

    let cycleBarHtml = "";
    if (layers.cycle !== false) {
      const cInfo = getCycleDayAndPhase(ds);
      if (cInfo.cls) cycleBarHtml = `<span class="cal-cycle-bar ${cInfo.cls}"></span>`;
    }

    let rhythmDotsHtml = "";
    if (layers.rhythms !== false && typeof window.getCalendarRhythmMarkersForDate === "function") {
      const rMarks = window.getCalendarRhythmMarkersForDate(ds);
      if (rMarks.length) {
        rhythmDotsHtml = `<span class="cal-rhythm-dots">` + rMarks.slice(0, 3).map(rm => {
          const col = escapeAttr(rm.rhythm.color || "#5b8def");
          return rm.kind === "done"
            ? `<span class="cal-rhythm-dot done" style="background:${col};"></span>`
            : `<span class="cal-rhythm-dot forecast" style="border-color:${col};"></span>`;
        }).join("") + `</span>`;
      }
    }

    let bdayDotHtml = "";
    if (layers.birthdays !== false && typeof window.getBirthdaysForDate === "function") {
      const bds = window.getBirthdaysForDate(ds);
      if (bds.length) bdayDotHtml = `<span class="cal-bday-dot" title="${escapeAttr(bds.map(x => x.name).join(', '))}"></span>`;
    }

    html += `
      <div class="cal-cell ${fullCls} ${shiftCls} ${selCls}" onclick="selectCalendarDay('${ds}')">
        ${layers.tasks !== false ? `
          <svg class="cal-ring-svg" viewBox="0 0 28 28">
            <circle cx="14" cy="14" r="11" fill="none" stroke="rgba(128,128,128,0.18)" stroke-width="2.5"/>
            <circle cx="14" cy="14" r="11" fill="none" stroke="${isShift ? 'var(--shift-border)' : 'var(--accent-main)'}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="69.11" stroke-dashoffset="${dashOffset}"/>
          </svg>
        ` : ""}
        <span class="cal-ring-num">${d}</span>
        ${rhythmDotsHtml}
        ${bdayDotHtml}
        ${cycleBarHtml}
      </div>
    `;
  }
  document.getElementById("progress-calendar").innerHTML = html;
  if (typeof window.renderCalMarksDrawer === "function") window.renderCalMarksDrawer();
  if (selectedCalDay) {
    selectCalendarDay(selectedCalDay, true);
  } else {
    const det = document.getElementById("calendar-day-detail");
    if (det) { det.innerHTML = ""; det.style.display = "none"; }
  }
  if (typeof window.enhanceSummaryCalendar === "function") window.enhanceSummaryCalendar();
}

function selectCalendarDay(ds, silent = false) {
  if (!silent && selectedCalDay === ds) {
    selectedCalDay = null;
    renderProgressCalendar();
    return;
  }
  selectedCalDay = ds;
  if (!silent) {
    renderProgressCalendar();
    return;
  }
  const detEl = document.getElementById("calendar-day-detail");
  if (!detEl || !ds) return;
  detEl.style.display = "block";
  const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
  const h = state.history[ds] || { pts: 0, tasksDone: 0 };
  const items = getScheduledItemsForDate(ds);
  const doneItems = items.filter(x => x.done);
  const missedOrTodoItems = items.filter(x => !x.done);
  const isShiftDay = (state.workShifts || []).includes(ds);
  const cInfo = getCycleDayAndPhase(ds);

  const activeMeds = (state.medications || []).map(m => ({ m, inf: isMedicationActiveOnDate(m, ds) })).filter(x => x.inf.active);
  const heavyTasks = state.tasks.filter(t => t.date === ds && !t.done && (t.pts >= 6 || /генеральн|полы|холодильник|обувь/i.test(t.name)));
  const hasOverload = isShiftDay && (cInfo.isPeriod || cInfo.isPms) && heavyTasks.length > 0;

  let statusLabel = ds > td ? "План" : ds < td ? "Архив" : "Сегодня";
  const virtualOnly = items.filter(it => !(state.tasks || []).some(t => t.date === ds && t.name === it.name));
  let bodyHtml = "";
  if (virtualOnly.length) {
    bodyHtml = virtualOnly.map(it => `<div style="padding:2px 0; font-size:12px; color:var(--text-muted);">• ${it.time ? `<strong>${it.time}</strong> — ` : ""}${escapeHtml(it.name)}</div>`).join("");
  } else if (!(state.tasks || []).some(t => t.date === ds)) {
    bodyHtml = `<div style="font-size:12px; color:var(--text-muted);">${ds > td ? "На этот день дел пока не запланировано." : "За этот день дел нет."}</div>`;
  }

  const medsHtml = activeMeds.length
    ? `<div style="font-size:11px; color:var(--info); margin-top:4px;">Курс: ${activeMeds.map(x => `${escapeHtml(x.m.name)} (день ${x.inf.dayNum}/${x.inf.durDays}${x.inf.doseLabel ? ", " + x.inf.doseLabel : ""})`).join("; ")}</div>`
    : "";

  const conflictHtml = hasOverload
    ? `<div class="micro-hint" style="margin-top:6px; margin-bottom:0; border-color:var(--danger); color:var(--danger);">
         <span>⚠️ Перегруз: рабочая смена + ${cInfo.phase.toLowerCase()} + «${escapeHtml(heavyTasks[0].name)}»</span>
         <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="rescheduleHeavyTaskToFreeDay(${heavyTasks[0].id}, '${ds}')">На свободный день</button>
       </div>`
    : "";

  document.getElementById("calendar-day-detail").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; gap:6px; flex-wrap:wrap;">
      <strong>${fmtDdMm(ds)} · ${statusLabel}</strong>
      <div style="display:flex; gap:4px; flex-wrap:wrap;">
        ${isShiftDay ? `<span class="tag-pill" style="border-color:var(--shift-border); color:var(--shift-text); background:var(--shift-bg);">Смена</span>` : ""}
        <span class="tag-pill">${cInfo.day}д · ${cInfo.phase}</span>
        ${isFarmModeOn() ? `<span class="tag-pill pts-hide-when-no-farm">${h.pts || 0} б.</span>` : ""}
      </div>
    </div>
    ${bodyHtml}
    ${medsHtml}
    ${conflictHtml}
    ${typeof window.renderCalendarExtrasForDay === "function" ? window.renderCalendarExtrasForDay(ds) : ""}
    <div style="margin-top:8px; display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
      <button class="btn btn-ghost btn-pill" onclick="toggleWorkShift('${ds}')">${isShiftDay ? "Убрать смену" : "Отметить смену"}</button>
      <button class="btn btn-ghost btn-pill" onclick="openTaskModal(null, '', 5, null, '${ds}')">+ Задача на ${fmtDdMm(ds)}</button>
    </div>
  `;
}

function rescheduleHeavyTaskToFreeDay(taskId, fromDs) {
  const t = state.tasks.find(x => x.id === taskId);
  if (!t) return;
  const shiftSet = new Set(state.workShifts || []);
  for (let i = 1; i <= 14; i++) {
    const cand = addDaysToStr(fromDs, i);
    const cInf = getCycleDayAndPhase(cand);
    if (!shiftSet.has(cand) && !cInf.isPeriod) {
      t.date = cand;
      saveState(); renderToday();
      showToast(`Перенесено на свободный день: ${cand}`);
      return;
    }
  }
  t.date = addDaysToStr(fromDs, 1);
  saveState(); renderToday();
}

function renderWeeklyStats() {
  const days = [];
  let sumPts = 0, sumTasks = 0, sumExp = 0;
  for (let i = 6; i >= 0; i--) {
    const ds = addDaysToStr(todayStr(), -i);
    const h = state.history[ds] || { pts: 0, tasksDone: 0 };
    const exp = state.transactions.filter(t => t.date === ds && t.type === "expense").reduce((s, t) => s + t.amount, 0);
    sumPts += h.pts; sumTasks += h.tasksDone; sumExp += exp;
    days.push({ label: ds.slice(8), pts: h.pts });
  }
  document.getElementById("weekly-mini-summary").textContent = isFarmModeOn() ? `+${formatPts(sumPts)} б. · Дел: ${sumTasks} ▾` : `Дел: ${sumTasks} ▾`;
  const maxP = Math.max(25, ...days.map(x => x.pts));
  document.getElementById("weekly-stats-box").innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; text-align:center; margin-bottom:10px;">
      <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800; color:var(--accent-soft);">+${formatPts(sumPts)}</div><div style="font-size:10px; color:var(--text-muted);">Баллов</div></div>
      <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800;">${sumTasks}</div><div style="font-size:10px; color:var(--text-muted);">Дел закрыто</div></div>
      <div class="sub-card" style="margin-bottom:0; padding:8px;"><div style="font-size:15px; font-weight:800;">${sumExp} ₽</div><div style="font-size:10px; color:var(--text-muted);">Расходы</div></div>
    </div>
    <div style="display:grid; grid-template-columns:repeat(7,1fr); gap:6px; align-items:end; height:64px; padding-top:8px;">
      ${days.map(x => `<div style="display:flex; flex-direction:column; align-items:center; gap:4px; height:100%; justify-content:flex-end;">
        <div style="width:100%; background:var(--accent-main); border-radius:6px; height:${Math.max(8, (x.pts / maxP) * 46)}px; opacity:0.85;"></div>
        <span style="font-size:10px; color:var(--text-muted);">${x.label}</span>
      </div>`).join("")}
    </div>
  `;
}

// --- Сводный календарь: подсветка сегодня, удаление задач и скрытие смен ---
(function() {
  const MONTHS_SHORT_RU = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];

  function formatShortDateRu(ds) {
    if (!ds || ds.length < 10) return ds || "";
    const parts = ds.split("-");
    const mIdx = parseInt(parts[1], 10) - 1;
    const dNum = parseInt(parts[2], 10);
    return `${dNum} ${MONTHS_SHORT_RU[mIdx] || parts[1]}`;
  }
  // ---------- 3. SUMMARY CALENDAR: HIGHLIGHT TODAY, DELETE TASKS (SINGLE OR SERIES), HIDE SHIFTS WHEN OFF ----------
  window.deleteTaskFromCalendar = async function(taskId, ds) {
    const t = (state.tasks || []).find(x => String(x.id) === String(taskId));
    if (!t) return;
    const isRepeating = (t.repeat && t.repeat !== "none") || !!t.repKey || !!t.recId;
    if (isRepeating) {
      const delAll = await uiConfirm(`«${t.name}» — это повторяющаяся задача. Удалить все её повторы? (Нажмите «Отмена», чтобы удалить только за ${formatShortDateRu(ds)}.)`);
      if (delAll) {
        const baseName = t.name;
        const recId = t.recId;
        state.tasks.filter(x => {
          if (String(x.id) === String(taskId)) return true;
          if (recId && x.recId === recId && !x.done) return true;
          if (x.name === baseName && ((x.repeat && x.repeat !== "none") || x.repKey)) return true;
          return false;
        }).forEach(x => SyncPolicy.noteDeleted(state, "tasks", x.id));
        if (recId) SyncPolicy.noteDeleted(state, "recurring", recId);
        state.tasks = state.tasks.filter(x => {
          if (String(x.id) === String(taskId)) return false;
          if (recId && x.recId === recId && !x.done) return false;
          if (x.name === baseName && ((x.repeat && x.repeat !== "none") || x.repKey)) return false;
          return true;
        });
        if (recId && Array.isArray(state.recurring)) {
          state.recurring = state.recurring.filter(r => r.id !== recId);
        }
        saveState();
        if (typeof renderAll === "function") renderAll();
        showToast(`Все повторы «${baseName}» удалены`);
        return;
      }
    }
    SyncPolicy.noteDeleted(state, "tasks", taskId);
    state.tasks = state.tasks.filter(x => String(x.id) !== String(taskId));
    saveState();
    if (typeof renderAll === "function") renderAll();
    showToast("Задача удалена");
  };

  window.jumpSummaryCalendarToToday = function() {
    if (typeof calViewDate !== "undefined") calViewDate = new Date();
    if (typeof selectedCalDay !== "undefined") selectedCalDay = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    if (typeof renderProgressCalendar === "function") renderProgressCalendar();
  };

  function formatShortDdMm(ds) {
    if (!ds || ds.length < 10) return "";
    return `${ds.slice(8, 10)}.${ds.slice(5, 7)}`;
  }

  function enhanceSummaryCalendar() {
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const grid = document.getElementById("progress-calendar");
    if (grid) {
      grid.querySelectorAll(".cal-cell").forEach(cell => {
        const oc = cell.getAttribute("onclick") || "";
        if (oc.includes(`'${td}'`)) cell.classList.add("is-today-cell");
      });
    }

    // Dynamic current-date button (e.g. "23.12") instead of "Сегодня"
    const calLbl = document.getElementById("cal-month-label");
    if (calLbl && calLbl.parentNode) {
      let btn = document.getElementById("btn-sumcal-today");
      if (!btn) {
        btn = document.createElement("button");
        btn.id = "btn-sumcal-today";
        btn.type = "button";
        btn.className = "btn btn-ghost btn-pill";
        btn.style.cssText = "font-size:11.5px; font-weight:700; padding:4px 9px; letter-spacing:0.2px;";
        btn.title = "Перейти к сегодняшнему дню";
        btn.onclick = (e) => { e.stopPropagation(); window.jumpSummaryCalendarToToday(); };
        calLbl.parentNode.appendChild(btn);
      }
      btn.textContent = formatShortDdMm(td);
    }

    const legShiftTop = document.getElementById("cal-leg-shift-item");
    if (legShiftTop && state) {
      const lyr = state.calLayers || {};
      const finEnabled = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
      const hasShiftLayer = finEnabled && lyr.shifts !== false;
      legShiftTop.style.display = hasShiftLayer ? "inline-flex" : "none";
    }
    const box = document.getElementById("calendar-day-detail");
    const ds = (typeof selectedCalDay === "string" && selectedCalDay) ? selectedCalDay : null;
    if (!box || !state || !ds) return;

    const dayTasks = (state.tasks || []).filter(t => t.date === ds);
    const layers = state.calLayers || {};
    const finOn = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const shiftsVisible = finOn && layers.shifts !== false;
    const legShift = document.getElementById("cal-leg-shift-item");
    if (legShift) legShift.style.display = shiftsVisible ? "inline-flex" : "none";

    box.querySelectorAll("button").forEach(b => {
      const oc = b.getAttribute("onclick") || "";
      if (oc.includes("toggleWorkShift") && !shiftsVisible) {
        b.style.display = "none";
      }
    });

    let listEl = document.getElementById("cal-day-tasks-interactive");
    if (!listEl) {
      listEl = document.createElement("div");
      listEl.id = "cal-day-tasks-interactive";
      listEl.style.marginTop = "6px";
      const footerBtns = box.querySelector('div[style*="justify-content:space-between"][style*="margin-top:8px"]');
      if (footerBtns) box.insertBefore(listEl, footerBtns);
      else box.appendChild(listEl);
    }

    if (dayTasks.length) {
      listEl.innerHTML = dayTasks.map(t => {
        const isFailed = !!t.failed && !t.done;
        const repBadge = ((t.repeat && t.repeat !== "none") || t.repKey || t.recId) ? ` <span class="tag-pill" style="font-size:9.5px;">повтор</span>` : "";
        return `
          <div class="cal-day-task-row">
            <div style="display:flex; align-items:center; gap:7px; flex:1; min-width:0; cursor:pointer;" onclick="toggleTask(${t.id})">
              <div class="chk ${t.done ? "done" : (isFailed ? "failed" : "")}" style="width:18px; height:18px; font-size:11px; flex-shrink:0;">${t.done ? "✓" : (isFailed ? "✕" : "")}</div>
              <span style="flex:1; min-width:0; ${(t.done || isFailed) ? "text-decoration:line-through; color:var(--text-muted);" : ""}">
                ${t.time ? `<strong style="font-size:11px;">${t.time}</strong> ` : ""}${escapeHtml(t.name)}${repBadge}
              </span>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" class="mini-icon" style="width:26px; height:26px; font-size:11px;" title="Перенести" onclick="openTaskRescheduleModal('${t.id}', '${ds}')">→</button>
              <button type="button" class="mini-icon" style="width:26px; height:26px; font-size:11px;" title="Редактировать" onclick="openTaskModal(${t.id})">✎</button>
              <button type="button" class="mini-icon" style="width:26px; height:26px; font-size:11px;" title="Удалить задачу" onclick="deleteTaskFromCalendar('${t.id}', '${ds}')">✕</button>
            </div>
          </div>
        `;
      }).join("");
    } else {
      listEl.innerHTML = "";
    }

    if (typeof window.syncModuleVisibility === "function") window.syncModuleVisibility();
  }

  // Collapse selected calendar day when tapping outside the calendar card (ignoring scroll drags)
  let _calTapStartX = 0, _calTapStartY = 0;
  document.addEventListener("pointerdown", (e) => {
    _calTapStartX = e.clientX;
    _calTapStartY = e.clientY;
  }, { passive: true });
  document.addEventListener("click", (e) => {
    if (!selectedCalDay) return;
    // If innerHTML re-render inside the calendar detached e.target before bubble, do NOT close!
    if (!e.target || !document.contains(e.target)) return;
    if (Math.hypot(e.clientX - _calTapStartX, e.clientY - _calTapStartY) > 10) return;
    if (document.querySelector(".modal-backdrop.show")) return;
    const calCard = document.getElementById("acc-progress-cal");
    if (!calCard) return;
    if (typeof e.composedPath === "function" && e.composedPath().includes(calCard)) return;
    if (!calCard.contains(e.target)) {
      selectedCalDay = null;
      const det = document.getElementById("calendar-day-detail");
      if (det) { det.innerHTML = ""; det.style.display = "none"; }
      document.querySelectorAll("#progress-calendar .cal-cell.selected-day").forEach((el) => el.classList.remove("selected-day"));
    }
  });

  // Variable reschedule modal (Next Day OR Specific Date & Time)
  let _reschedTaskId = null;
  let _reschedFromDs = null;

  window.openTaskRescheduleModal = function (taskId, fromDs) {
    const t = (state.tasks || []).find(x => String(x.id) === String(taskId));
    if (!t) return;
    _reschedTaskId = t.id;
    _reschedFromDs = fromDs || t.date || todayStr();

    const nextDs = addDaysToStr(_reschedFromDs, 1);
    const titleEl = document.getElementById("rs-task-name");
    const nextBtn = document.getElementById("rs-btn-next-day");
    const dInp = document.getElementById("rs-date-input");
    const tWrap = document.getElementById("rs-time-wrap");
    const tInp = document.getElementById("rs-time-input");

    if (titleEl) titleEl.textContent = t.name;
    if (nextBtn) nextBtn.textContent = `На следующий день (${formatShortDdMm(nextDs)})`;
    if (dInp) dInp.value = nextDs;
    if (tInp) tInp.value = t.time || "";
    if (tWrap) tWrap.style.display = "block";
    openModal("modal-reschedule-task");
  };

  window.confirmRescheduleNextDay = function () {
    const t = (state.tasks || []).find(x => String(x.id) === String(_reschedTaskId));
    if (!t) return closeModal("modal-reschedule-task");
    const nextDs = addDaysToStr(_reschedFromDs || t.date || todayStr(), 1);
    t.date = nextDs;
    t.failed = false;
    t.postpones = (t.postpones || 0) + 1;
    saveState();
    closeModal("modal-reschedule-task");
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(`Перенесено на ${formatShortDdMm(nextDs)}`);
  };

  window.confirmRescheduleCustom = function () {
    const t = (state.tasks || []).find(x => String(x.id) === String(_reschedTaskId));
    if (!t) return closeModal("modal-reschedule-task");
    const newDate = (document.getElementById("rs-date-input")?.value || "").trim();
    const newTime = (document.getElementById("rs-time-input")?.value || "").trim();
    if (!newDate) return uiAlert("Выберите дату переноса.");
    t.date = newDate;
    t.time = newTime;
    t.failed = false;
    t.postpones = (t.postpones || 0) + 1;
    saveState();
    closeModal("modal-reschedule-task");
    renderAll();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(`Перенесено на ${formatShortDdMm(newDate)}${newTime ? " в " + newTime : ""}`);
  };


  TodayScreen.after(function () {
    if (typeof window.updateTodayDateBadge === "function") window.updateTodayDateBadge();
    enhanceSummaryCalendar();
    if (typeof window.syncModuleVisibility === "function") window.syncModuleVisibility();
  });

  window.enhanceSummaryCalendar = enhanceSummaryCalendar;
})();

// ==================== 9. BRAIN DUMP & QUOTES ====================
function quickDumpFromInput(inputId) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const txt = inp.value.trim();
  if (!txt) return;
  state.brainDump.unshift({ id: Date.now(), text: txt });
  inp.value = "";
  saveState();
  showToast("Мысль сохранена в быстрые заметки");
}

function openBrainDumpModal() { renderBrainDump(); openModal("modal-braindump"); }

function addBrainDump() {
  const inp = document.getElementById("bd-input");
  const txt = inp.value.trim();
  if (!txt) return;
  state.brainDump.unshift({ id: Date.now(), text: txt });
  inp.value = "";
  saveState(); renderBrainDump();
}

function renderBrainDump() {
  const el = document.getElementById("bd-list");
  if (!state.brainDump.length) {
    el.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Список быстрых заметок пуст.</div>`;
    return;
  }
  el.innerHTML = state.brainDump.map(b => `
    <div class="sub-card">
      <div style="font-size:12.5px; margin-bottom:6px;">${escapeHtml(b.text)}</div>
      <div style="display:flex; gap:5px; flex-wrap:wrap;">
        <button class="btn btn-pill" onclick="promoteBrainDump(${b.id}, 'today')">В план сегодня</button>
        <button class="btn btn-ghost btn-pill" onclick="promoteBrainDump(${b.id}, 'schedule')">Выбрать дату/время</button>
        <button class="btn btn-ghost btn-pill" onclick="promoteBrainDump(${b.id}, 'list')">В списки</button>
        <button class="mini-icon" onclick="deleteBrainDump(${b.id})">✕</button>
      </div>
    </div>
  `).join("");
}

function promoteBrainDump(id, mode) {
  const item = state.brainDump.find(x => x.id === id);
  if (!item) return;
  state.brainDump = state.brainDump.filter(x => x.id !== id);
  if (mode === "today") {
    state.tasks.push({ id: Date.now(), name: item.text, pts: 4, done: false, date: todayStr(), time: "", highEnergy: false, postpones: 0 });
    saveState(); renderBrainDump(); renderToday();
    showToast("Перенесено в план на сегодня");
  } else if (mode === "list") {
    state.tasks.push({ id: Date.now(), name: item.text, pts: 4, done: false, date: "", time: "", highEnergy: false, postpones: 0 });
    saveState(); renderBrainDump();
    showToast("Добавлено в общий список задач");
  } else {
    saveState(); closeModal("modal-braindump");
    openTaskModal(null, item.text, 4);
  }
}

function deleteBrainDump(id) {
  SyncPolicy.noteDeleted(state, "brainDump", id);
  state.brainDump = state.brainDump.filter(x => x.id !== id);
  saveState();
  renderBrainDump();
}

function openQuotesModal() { renderQuotesModalList(); openModal("modal-quotes"); }

function addQuotesBulk() {
  const raw = document.getElementById("new-quote-input").value.trim();
  if (!raw) return;
  const lines = raw.split("\n").map(s => s.trim()).filter(Boolean);
  state.quotes.push(...lines);
  document.getElementById("new-quote-input").value = "";
  saveState(); renderQuotesModalList(); renderQuote();
  showToast(`Добавлено цитат: ${lines.length}`);
}

async function editQuote(i) {
  const updated = await uiPrompt("Редактировать цитату:", state.quotes[i]);
  if (updated && updated.trim()) { state.quotes[i] = updated.trim(); saveState(); renderQuotesModalList(); renderQuote(); }
}

function deleteQuote(i) {
  if (state.quotes.length <= 1) return uiAlert("Оставь хотя бы одну цитату.");
  state.quotes.splice(i, 1);
  if (state.quoteIdx >= state.quotes.length) state.quoteIdx = 0;
  saveState(); renderQuotesModalList(); renderQuote();
}

// --- Ежедневная смена и закрепление цитат ---
(function() {
  // ---------- 5. QUOTE OF THE DAY: DAILY AUTO-ROTATION + SELECT FROM LIST + PIN/UNPIN ----------
  function updateQuotePinUI() {
    const btn = document.getElementById("btn-quote-pin");
    if (!btn) return;
    const pinned = !!state.quotePinned;
    btn.style.background = pinned ? "var(--pill-active-bg)" : "";
    btn.style.color = pinned ? "var(--pill-active-text)" : "";
    btn.title = pinned ? "Цитата закреплена (нажмите для снятия)" : "Закрепить цитату на каждый день";
  }

  window.toggleQuotePin = function(forceVal = null) {
    state.quotePinned = forceVal !== null ? !!forceVal : !state.quotePinned;
    state.quoteDate = todayStr();
    saveState();
    updateQuotePinUI();
    if (document.getElementById("modal-quotes")?.classList.contains("show")) renderQuotesModalList();
    showToast(state.quotePinned ? "Цитата закреплена" : "Цитата откреплена (будет меняться каждый день)");
  };

  window.selectQuoteFromList = function(idx, pin = false) {
    if (!state.quotes || !state.quotes[idx]) return;
    state.quoteIdx = idx;
    state.quoteDate = todayStr();
    if (pin) state.quotePinned = true;
    saveState();
    renderQuote();
    renderQuotesModalList();
    showToast(pin ? "Цитата выбрана и закреплена" : "Цитата выбрана на сегодня");
  };

  window.renderQuote = function() {
    if (!state.quotes || !state.quotes.length) return;
    const td = todayStr();
    if (!state.quotePinned && state.quoteDate !== td) {
      if (state.quotes.length > 1) {
        let nextIdx = state.quoteIdx || 0;
        let guard = 0;
        while (nextIdx === state.quoteIdx && guard < 10) {
          nextIdx = Math.floor(Math.random() * state.quotes.length);
          guard++;
        }
        state.quoteIdx = nextIdx;
      } else {
        state.quoteIdx = 0;
      }
      state.quoteDate = td;
      saveState();
    }
    if (state.quoteIdx >= state.quotes.length) state.quoteIdx = 0;
    const el = document.getElementById("quote-card-text");
    if (el) el.textContent = state.quotes[state.quoteIdx];
    updateQuotePinUI();
  };

  window.nextQuote = function(forceRandom = true) {
    if (!state.quotes || !state.quotes.length) return;
    if (state.quotes.length === 1) state.quoteIdx = 0;
    else if (forceRandom) {
      let nextIdx = state.quoteIdx;
      while (nextIdx === state.quoteIdx) nextIdx = Math.floor(Math.random() * state.quotes.length);
      state.quoteIdx = nextIdx;
    } else {
      state.quoteIdx = (state.quoteIdx + 1) % state.quotes.length;
    }
    state.quoteDate = todayStr();
    saveState();
    renderQuote();
  };

  window.renderQuotesModalList = function() {
    document.getElementById("quotes-modal-cnt").textContent = state.quotes.length;
    document.getElementById("quotes-full-list").innerHTML = state.quotes.map((q, i) => {
      const isCur = i === state.quoteIdx;
      const isPinnedCur = isCur && !!state.quotePinned;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; ${isCur ? 'border-color:var(--accent-soft);' : ''}">
          <div style="font-size:12px; line-height:1.4; flex:1; cursor:pointer;" onclick="selectQuoteFromList(${i}, false)">
            ${isPinnedCur ? '<span class="tag-pill tag-green" style="margin-right:4px;">Закреплена</span>' : isCur ? '<span class="tag-pill" style="margin-right:4px;">Сегодня</span>' : ''}
            ${escapeHtml(q)}
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button class="mini-icon" onclick="${isPinnedCur ? 'toggleQuotePin(false)' : `selectQuoteFromList(${i}, true)`}" title="${isPinnedCur ? 'Открепить' : 'Выбрать и закрепить'}" style="${isPinnedCur ? 'background:var(--pill-active-bg); color:var(--pill-active-text);' : ''}"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg></button>
            <button class="mini-icon" onclick="editQuote(${i})">✎</button>
            <button class="mini-icon" onclick="deleteQuote(${i})">✕</button>
          </div>
        </div>`;
    }).join("");
  };

})();

// ==================== 10. FARM & SHOP (WITH INSTANT SEARCH) ====================
function switchFarmMode(mode) {
  farmMode = mode;
  document.getElementById("pill-earn").classList.toggle("active", mode === "earn");
  document.getElementById("pill-spend").classList.toggle("active", mode === "spend");
  document.getElementById("bundles-card").style.display = mode === "earn" ? "block" : "none";
  renderFarm();
}

function toggleHabitCat(cat) {
  openHabitCats[cat] = !openHabitCats[cat];
  renderFarm();
}

function toggleBundleExpand(id) {
  expandedBundles[id] = !expandedBundles[id];
  renderFarm();
}

function renderFarm() {
  const favs = state.habits.filter(h => h.fav);
  document.getElementById("favorites-strip").innerHTML = favs.length ? favs.map(h => `
    <div class="fav-chip" onclick="triggerHabit(${h.id})">
      <span class="cat-dot dot-${h.color}" style="margin:0;"></span>
      <span>${escapeHtml(h.name)}</span>
      <strong style="color:var(--accent-soft);">${h.type === "earn" ? "+" : "−"}${h.pts} б.</strong>
    </div>
  `).join("") : `<div style="font-size:11px; color:var(--text-muted);">Отметьте нужные пункты значком ★ для быстрого доступа.</div>`;

  document.getElementById("bundles-grid").innerHTML = state.bundles.map(b => {
    const items = b.habitIds.map(id => state.habits.find(h => h.id === id)).filter(Boolean);
    const total = formatPts(items.reduce((s, h) => s + h.pts, 0) + (b.bonus || 0));
    const isExp = !!expandedBundles[b.id];
    return `
      <div class="sub-card" style="margin-bottom:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="flex:1; min-width:0; cursor:pointer;" onclick="toggleBundleExpand(${b.id})">
            <div style="font-weight:700; font-size:13.5px;">${isExp ? "▾ " : "▸ "}${escapeHtml(b.name)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${items.length} дел · ${isExp ? "Свернуть" : "Показать состав"}</div>
          </div>
          <div style="display:flex; gap:5px; align-items:center;">
            <button class="btn btn-pill" onclick="triggerBundle(${b.id})">+${total} б.</button>
            <button class="mini-icon" onclick="openBundleModal(${b.id})">✎</button>
          </div>
        </div>
        ${isExp ? `
          <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-color); font-size:12px;">
            ${items.map(it => `<div style="display:flex; justify-content:space-between; padding:3px 0;"><span>• ${escapeHtml(it.name)}</span><span style="color:var(--accent-soft);">+${it.pts} б.</span></div>`).join("")}
            ${b.bonus ? `<div style="display:flex; justify-content:space-between; padding:3px 0; color:var(--success);"><span>• Бонус за комплекс</span><span>+${b.bonus} б.</span></div>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");

  const td = todayStr();
  const searchEl = document.getElementById("farm-search-input");
  const q = searchEl ? searchEl.value.trim().toLowerCase() : "";
  const filtered = state.habits.filter(h => h.type === farmMode && (!q || h.name.toLowerCase().includes(q) || h.cat.toLowerCase().includes(q)));
  const groups = {};
  filtered.forEach(h => { if (!groups[h.cat]) groups[h.cat] = []; groups[h.cat].push(h); });

  const container = document.getElementById("habits-container");
  if (!Object.keys(groups).length) {
    container.innerHTML = `<div class="sub-card" style="text-align:center; font-size:12px; color:var(--text-muted);">Ничего не найдено по запросу «${escapeHtml(q)}».</div>`;
    return;
  }
  container.innerHTML = Object.keys(groups).map((cat) => {
    groups[cat].sort((a, b) => a.pts - b.pts);
    const isOpen = q ? true : !!openHabitCats[cat];
    return `
    <div class="card ${isOpen ? "open" : ""}">
      <div class="card-header" style="cursor:pointer;" onclick="toggleHabitCat('${escapeAttr(cat)}')">
        <span class="card-title">${escapeHtml(cat)} <span class="tag-pill">${groups[cat].length}</span></span>
        <span style="font-size:12px; color:var(--text-muted);">${isOpen ? "▴" : "▾"}</span>
      </div>
      <div class="drawer-body">
        ${groups[cat].map(h => {
          const todayCount = farmMode === "spend" ? state.pointsLog.filter(l => l.date === td && l.type === "spend" && l.habitId === h.id).length : 0;
          return `
          <div class="task-row">
            <div class="task-left" style="cursor:pointer;" onclick="triggerHabit(${h.id})">
              <div class="cat-dot dot-${h.color}" style="margin:0; flex-shrink:0;"></div>
              <div style="min-width:0;">
                <div class="task-name">${escapeHtml(h.name)}</div>
                <div class="task-meta">
                  <span>${h.unit === "per100rub" ? `${h.pts} б. / 100 ₽` : `${h.type === "earn" ? "+" : "−"}${h.pts} б.`}</span>
                  ${h.highEnergy ? `<span class="tag-pill">⚡ На высокую энергию</span>` : ""}
                  ${todayCount > 0 ? `<span class="tag-pill">Сегодня: ${todayCount}×</span>` : ""}
                </div>
              </div>
            </div>
            <div style="display:flex; gap:5px; align-items:center;">
              <button class="mini-icon" onclick="toggleHabitFav(${h.id})" style="color:${h.fav ? "var(--accent-soft)" : "var(--text-muted)"};">★</button>
              <button class="mini-icon" onclick="openHabitModal(${h.id})">✎</button>
            </div>
          </div>
        `}).join("")}
      </div>
    </div>
  `}).join("");
}

async function triggerHabit(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h) return;
  let pts = h.pts;
  if (h.unit === "per100rub") {
    const rub = parseFloat(await uiPrompt(`Сколько рублей потрачено на «${h.name}»? (100 ₽ = ${h.pts} б.)`));
    if (isNaN(rub) || rub <= 0) return;
    pts = formatPts((rub / 100) * h.pts);
  }
  if (h.type === "earn") earnAction(pts, h.name, { habitId: h.id });
  else spendAction(pts, h.name, h.id);
}

function toggleHabitFav(id) {
  const h = state.habits.find(x => x.id === id);
  if (h) { h.fav = !h.fav; saveState(); renderFarm(); }
}

function populateHabitCatSelect(selectedCat = "") {
  const type = document.getElementById("hb-type").value;
  const cats = [...new Set(state.habits.filter(h => h.type === type).map(h => h.cat))];
  const sel = document.getElementById("hb-cat-select");
  sel.innerHTML = cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("") + `<option value="__new__">+ Создать новую категорию...</option>`;
  if (selectedCat && cats.includes(selectedCat)) sel.value = selectedCat;
  toggleNewHabitCatInput(sel.value);
}

function toggleNewHabitCatInput(val) {
  document.getElementById("hb-cat-new").style.display = val === "__new__" ? "block" : "none";
}

function openHabitModal(editId = null) {
  document.getElementById("hb-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-habit");
  if (editId) {
    const h = state.habits.find(x => x.id === editId);
    if (!h) return;
    document.getElementById("habit-modal-title").textContent = "Редактировать пункт";
    document.getElementById("hb-name").value = h.name;
    document.getElementById("hb-pts").value = h.pts;
    document.getElementById("hb-unit").value = h.unit || "fixed";
    document.getElementById("hb-type").value = h.type;
    populateHabitCatSelect(h.cat);
    document.getElementById("hb-high-energy").checked = !!h.highEnergy;
    document.getElementById("hb-color").value = h.color || "mint";
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("habit-modal-title").textContent = "Новый пункт";
    document.getElementById("hb-name").value = "";
    document.getElementById("hb-pts").value = "";
    document.getElementById("hb-unit").value = "fixed";
    document.getElementById("hb-type").value = farmMode;
    populateHabitCatSelect();
    document.getElementById("hb-cat-new").value = "";
    document.getElementById("hb-high-energy").checked = false;
    document.getElementById("hb-color").value = "mint";
    delBtn.style.display = "none";
  }
  openModal("modal-habit");
}

function saveHabit() {
  const editId = document.getElementById("hb-edit-id").value;
  const name = document.getElementById("hb-name").value.trim();
  const pts = parseFloat(document.getElementById("hb-pts").value);
  const unit = document.getElementById("hb-unit").value;
  const type = document.getElementById("hb-type").value;
  const catSel = document.getElementById("hb-cat-select").value;
  const cat = catSel === "__new__" ? (document.getElementById("hb-cat-new").value.trim() || "Общее") : catSel;
  const highEnergy = document.getElementById("hb-high-energy").checked;
  const color = document.getElementById("hb-color").value;
  if (!name || isNaN(pts) || pts <= 0) return uiAlert("Заполни название и баллы.");

  if (editId) {
    const h = state.habits.find(x => String(x.id) === String(editId));
    if (h) Object.assign(h, { name, pts, unit, type, cat, highEnergy, color });
  } else {
    state.habits.push({ id: Date.now(), name, pts, unit, type, cat, highEnergy, color, fav: false });
  }
  openHabitCats[cat] = true;
  saveState(); closeModal("modal-habit"); renderFarm();
}

function deleteHabit() {
  const editId = document.getElementById("hb-edit-id").value;
  SyncPolicy.noteDeleted(state, "habits", editId);
  state.habits = state.habits.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-habit"); renderFarm();
}

function triggerBundle(id) {
  const b = state.bundles.find(x => x.id === id);
  if (!b) return;
  const items = b.habitIds.map(hid => state.habits.find(h => h.id === hid)).filter(Boolean);
  const total = formatPts(items.reduce((s, h) => s + h.pts, 0) + (b.bonus || 0));
  items.forEach(h => advanceLinkedQuests(h.id, null, 1));
  earnAction(total, `Комплекс: ${b.name}`);
}

function openBundleModal(editId = null) {
  document.getElementById("bnd-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-bundle");
  let selectedIds = [];
  if (editId) {
    const b = state.bundles.find(x => x.id === editId);
    if (!b) return;
    document.getElementById("bnd-modal-title").textContent = "Редактировать комплекс";
    document.getElementById("bnd-name").value = b.name;
    document.getElementById("bnd-bonus").value = b.bonus || 0;
    selectedIds = [...b.habitIds];
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("bnd-modal-title").textContent = "Новый комплекс";
    document.getElementById("bnd-name").value = "";
    document.getElementById("bnd-bonus").value = 0;
    delBtn.style.display = "none";
  }
  bndFilterCat = "Все";
  renderBundlePicker(selectedIds);
  openModal("modal-bundle");
}

function renderBundlePicker(selectedIds) {
  const earnHabits = state.habits.filter(h => h.type === "earn" && h.unit === "fixed");
  const cats = ["Все", ...new Set(earnHabits.map(h => h.cat))];
  document.getElementById("bnd-cat-pills").innerHTML = cats.map(c => `<button class="seg-pill ${bndFilterCat === c ? "active" : ""}" onclick="setBndFilter('${escapeAttr(c)}')">${escapeHtml(c)}</button>`).join("");
  const visible = bndFilterCat === "Все" ? earnHabits : earnHabits.filter(h => h.cat === bndFilterCat);
  document.getElementById("bnd-checklist").innerHTML = visible.map(h => `
    <label style="display:flex; align-items:center; gap:8px; padding:6px 2px; border-bottom:1px solid var(--border-color); font-size:12px;">
      <input type="checkbox" class="bnd-chk" value="${h.id}" data-pts="${h.pts}" ${selectedIds.includes(h.id) ? "checked" : ""} onchange="updateBundleLiveSum()">
      <span style="flex:1;">${escapeHtml(h.name)}</span>
      <span style="color:var(--accent-soft);">+${h.pts} б.</span>
    </label>
  `).join("");
  updateBundleLiveSum();
}

function setBndFilter(c) {
  const currentChecked = [...document.querySelectorAll(".bnd-chk:checked")].map(el => parseInt(el.value));
  bndFilterCat = c;
  renderBundlePicker(currentChecked);
}

function updateBundleLiveSum() {
  const sumItems = [...document.querySelectorAll(".bnd-chk:checked")].reduce((s, el) => s + parseFloat(el.dataset.pts || 0), 0);
  const bonus = parseFloat(document.getElementById("bnd-bonus").value) || 0;
  document.getElementById("bnd-live-total").textContent = `${formatPts(sumItems + bonus)} б.`;
}

async function quickAddHabitInBundle() {
  const name = await uiPrompt("Название нового пункта:");
  if (!name || !name.trim()) return;
  const pts = parseFloat(await uiPrompt("Сколько баллов начислять?", "3")) || 3;
  const newH = { id: Date.now(), name: name.trim(), pts, unit: "fixed", type: "earn", cat: bndFilterCat === "Все" ? "Домашние дела" : bndFilterCat, color: "mint", fav: false, highEnergy: false };
  state.habits.push(newH);
  saveState();
  const checked = [...document.querySelectorAll(".bnd-chk:checked")].map(el => parseInt(el.value));
  checked.push(newH.id);
  renderBundlePicker(checked);
}

function saveBundle() {
  const editId = document.getElementById("bnd-edit-id").value;
  const name = document.getElementById("bnd-name").value.trim();
  const bonus = parseFloat(document.getElementById("bnd-bonus").value) || 0;
  const habitIds = [...document.querySelectorAll(".bnd-chk:checked")].map(el => parseInt(el.value));
  if (!name || !habitIds.length) return uiAlert("Введите название и отметьте пункты.");
  if (editId) {
    const b = state.bundles.find(x => String(x.id) === String(editId));
    if (b) { b.name = name; b.bonus = bonus; b.habitIds = habitIds; }
  } else {
    state.bundles.push({ id: Date.now(), name, bonus, habitIds });
  }
  saveState(); closeModal("modal-bundle"); renderFarm();
}

function deleteBundle() {
  const editId = document.getElementById("bnd-edit-id").value;
  state.bundles = state.bundles.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-bundle"); renderFarm();
}

function updateConvPreview() {
  const rub = parseFloat(document.getElementById("conv-rub").value) || 0;
  document.getElementById("conv-preview").textContent = `Эквивалент: ${formatPts((rub / 100) * 10)} б.`;
}

function applyConvert(dir) {
  const rub = parseFloat(document.getElementById("conv-rub").value);
  if (isNaN(rub) || rub <= 0) return;
  const pts = formatPts((rub / 100) * 10);
  const note = document.getElementById("conv-note").value.trim() || `${rub} ₽`;
  closeModal("modal-converter");
  if (dir === "earn") earnAction(pts, `Конвертер: ${note}`);
  else spendAction(pts, `Конвертер: ${note}`);
}


// --- Настройка бонуса за 100% дня (внутри раздела «Фарм») ---
function openFarmBonusModal() {
  const el = document.getElementById("farm-cfg-daily-bonus");
  if (el) el.value = state.dailyBonus !== undefined ? state.dailyBonus : 15;
  openModal("modal-farm-bonus");
}

function saveFarmBonusModal() {
  const val = parseFloat(document.getElementById("farm-cfg-daily-bonus")?.value);
  if (!isNaN(val) && val >= 0) state.dailyBonus = val;
  saveState();
  closeModal("modal-farm-bonus");
  renderAll();
  showToast("Бонус дня сохранён");
}

// ==================== 11. MODULAR SECTION CONFIGS & STUDY NAVIGATION ====================
let activeConfigSection = "study";
function renderBaseSectionConfig(sec) {
  activeConfigSection = sec;
  const titles = { study: "Модули раздела «Учёба»", body: "Модули раздела «Тело»", finance: "Модули раздела «Финансы»" };
  document.getElementById("sc-modal-title").textContent = titles[sec] || "Настройка раздела";
  const box = document.getElementById("sc-toggles-list");
  const customBox = document.getElementById("sc-custom-lang-box");

  if (sec === "study") {
    customBox.style.display = "block";
    const sc = state.sectionConfig.study;
    const baseItems = [
      { key: "vuz", label: "Вуз и академические хвосты" },
      { key: "vocab", label: "Словарь терминов и понятий" },
      { key: "reader", label: "Читалка" },
      { key: "books", label: "Список книг" }
    ];
    let html = baseItems.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${sc[it.key] !== false ? "checked" : ""} onchange="toggleStudyModule('${it.key}', this.checked)">
      </label>
    `).join("");
    html += `<div class="label" style="margin-top:8px;">Языки</div>`;
    html += Object.values(state.languages).map(lang => `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center;">
        <label style="display:flex; align-items:center; gap:8px; flex:1; cursor:pointer;">
          <input type="checkbox" ${lang.enabled !== false ? "checked" : ""} onchange="toggleLanguageEnabled('${lang.id}', this.checked)">
          <span>${escapeHtml(lang.name)} (${lang.words.length} сл.)</span>
        </label>
        ${!["en","it","fr","de"].includes(lang.id) ? `<button class="mini-icon" onclick="deleteCustomLanguage('${lang.id}')">✕</button>` : ""}
      </div>
    `).join("");
    box.innerHTML = html;
  } else if (sec === "body") {
    customBox.style.display = "none";
    const bc = state.sectionConfig.body;
    const items = [
      { key: "weight", label: "Параметры тела и график веса" },
      { key: "steps", label: "Активность и шагомер" },
      { key: "workouts", label: "Тренировки и силовой прогресс" },
      { key: "cycle", label: "Календарь цикла и симптомы" },
      { key: "doctors", label: "Врачи, анализы и лекарства" }
    ];
    box.innerHTML = items.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${bc[it.key] !== false ? "checked" : ""} onchange="state.sectionConfig.body['${it.key}']=this.checked; saveState(); applySectionVisibility();">
      </label>
    `).join("");
  } else if (sec === "finance") {
    customBox.style.display = "none";
    const fc = state.sectionConfig.finance;
    const items = [
      { key: "forecast", label: "Прогноз бюджета и план" },
      { key: "wishlists", label: "Вишлисты с категориями" },
      { key: "analytics", label: "Аналитика расходов по месяцам" },
      { key: "plans", label: "Фин планы и копилки" }
    ];
    box.innerHTML = items.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${fc[it.key] !== false ? "checked" : ""} onchange="state.sectionConfig.finance['${it.key}']=this.checked; saveState(); applySectionVisibility();">
      </label>
    `).join("");
  }
  openModal("modal-section-config");
}

function toggleStudyModule(key, val) {
  state.sectionConfig.study[key] = val;
  saveState();
  renderStudyNav();
}

function toggleLanguageEnabled(lid, val) {
  if (state.languages[lid]) {
    state.languages[lid].enabled = val;
    saveState();
    renderStudyNav();
  }
}

function addCustomLanguage() {
  const name = document.getElementById("new-lang-name").value.trim();
  const tts = document.getElementById("new-lang-code").value.trim() || "es-ES";
  if (!name) return uiAlert("Введите название языка.");
  const id = "lang_" + Date.now();
  state.languages[id] = {
    id, name, tts, enabled: true, dailyGoal: 10, masteryDays: 60, dir: "mixed",
    learnedToday: { date: todayStr(), count: 0 }, activeTopics: ["Базовое"],
    words: [{ id: 1, f: "hola", b: "привет", cat: "Базовое", lvl: "A1", ex: "", img: "", status: "NEW", exposuresCount: 0, stepIndex: 0, nextReviewAt: 0, lastReviewedAt: 0, mistakesCount: 0 }]
  };
  document.getElementById("new-lang-name").value = "";
  saveState();
  openSectionConfig("study");
  renderStudyNav();
  showToast(`Язык «${name}» добавлен`);
}

async function deleteCustomLanguage(lid) {
  if (!await uiConfirm("Удалить этот добавленный язык?")) return;
  delete state.languages[lid];
  if (activeLangId === lid) activeLangId = "en";
  saveState();
  openSectionConfig("study");
  renderStudyNav();
}

function applySectionVisibility() {
  const bc = state.sectionConfig.body;
  ["weight", "steps", "workouts", "cycle", "doctors"].forEach(k => {
    const el = document.getElementById("body-mod-" + k);
    if (el) el.style.display = bc[k] !== false ? "block" : "none";
  });
  const fc = state.sectionConfig.finance;
  ["forecast", "wishlists", "analytics", "plans"].forEach(k => {
    const el = document.getElementById("fin-mod-" + k);
    if (el) el.style.display = fc[k] !== false ? "block" : "none";
  });
  if (typeof window.syncModuleVisibility === "function") window.syncModuleVisibility();
}

function switchStudyTab(tabId, skipNavRender = false) {
  if (tabId && tabId.startsWith("ct:")) {
    activeStudyTab = tabId;
    if (!skipNavRender) renderStudyNav();
    document.querySelectorAll("#view-study > .subview").forEach(v => v.classList.remove("active"));
    activeCustomTrackerId = tabId.split(":")[1];
    document.getElementById("st-custom-tracker").classList.add("active");
    if (typeof renderCustomTrackerView === "function") renderCustomTrackerView();
    return;
  }
  activeStudyTab = tabId;
  if (!skipNavRender) renderStudyNav();

  document.querySelectorAll("#view-study > .subview").forEach(v => v.classList.remove("active"));
  if (tabId === "reader") {
    document.getElementById("st-reader").classList.add("active");
    if (activeReaderBookId && document.getElementById("rdr-screen-read").style.display === "flex") {
      renderReaderActiveChapter();
    } else if (activeReaderBookId && document.getElementById("rdr-screen-book").style.display === "block") {
      renderReaderBookDetail();
    } else {
      showReaderScreen("library");
    }
    return;
  }
  if (tabId.startsWith("lang:")) {
    activeLangId = tabId.split(":")[1];
    document.getElementById("st-lang-workspace").classList.add("active");
    document.getElementById("lm-pill-verbs").style.display = activeLangId === "en" ? "inline-block" : "none";
    if (activeLangId !== "en" && activeLangMainTab === "verbs") activeLangMainTab = "words";
    srsCurWordId = null;
    srsRevealed = false;
    srsMatchState = null;
    activeGramTopicId = null;
    switchLangMainTab(activeLangMainTab);
  } else {
    const target = document.getElementById("st-" + tabId);
    if (target) target.classList.add("active");
    if (tabId === "movies" && typeof renderMoviesList === "function") renderMoviesList();
    else if (tabId === "books" && typeof renderBooks === "function") renderBooks();
    else if (tabId === "vuz" && typeof renderVuz === "function") renderVuz();
    else if (tabId === "vocab" && typeof renderRuVocabList === "function") renderRuVocabList();
  }
}

function switchLangMainTab(sub) {
  activeLangMainTab = sub;
  ["words", "gram", "verbs"].forEach(k => {
    const p = document.getElementById("lm-pill-" + k);
    const v = document.getElementById("lang-pane-" + k);
    if (p) p.classList.toggle("active", k === sub);
    if (v) v.classList.toggle("active", k === sub);
  });
  if (sub === "words") renderWordsWorkspace();
  else if (sub === "gram") renderGramCatalog();
  else if (sub === "verbs") renderVerbsTrainer();
}

// --- Явное сохранение заметок вуза ---
(function() {
  // ---------- 2. VUZ: CLEAN SAVED NOTE VIEW + EXPLICIT SAVE BUTTON ----------
  const _vuzEditingNoteIds = {};

  window.toggleVuzNoteEdit = function(id, editing) {
    _vuzEditingNoteIds[id] = !!editing;
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
  };

  window.saveVuzNoteExplicit = function(id) {
    const ta = document.getElementById("vuz-note-input-" + id);
    const v = (state.vuz || []).find(x => x.id === id);
    if (!v || !ta) return;
    v.notes = ta.value.trim();
    _vuzEditingNoteIds[id] = false;
    saveState();
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
    showToast(v.notes ? "Заметка по предмету сохранена" : "Заметка очищена");
  };

  window.enhanceVuzNotesUI = function(openIds) {

    (state.vuz || []).forEach(v => {
      const card = document.getElementById("vuz-card-" + v.id);
      if (!card) return;
      if (openIds && openIds.has(card.id)) card.classList.add("open");
      const drawer = card.querySelector(".drawer-body");
      if (!drawer) return;
      const oldTa = drawer.querySelector("textarea");
      const oldLbl = drawer.querySelector("label.label");
      if (!oldTa) return;
      const hasNote = !!(v.notes && v.notes.trim());
      const isEditing = !!_vuzEditingNoteIds[v.id] || !hasNote;
      const wrap = document.createElement("div");
      wrap.style.marginBottom = "10px";
      if (!isEditing && hasNote) {
        wrap.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span class="label" style="margin:0;">Заметка по предмету / преподавателю</span>
            <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="toggleVuzNoteEdit(${v.id}, true)">Редактировать</button>
          </div>
          <div class="vuz-note-saved">${escapeHtml(v.notes)}</div>
        `;
      } else {
        wrap.innerHTML = `
          <label class="label">Заметка по предмету / преподавателю</label>
          <textarea id="vuz-note-input-${v.id}" class="textarea" style="min-height:68px; margin-bottom:6px;" placeholder="Досье, требования, задолженности...">${escapeHtml(v.notes || "")}</textarea>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" style="flex:1;" onclick="saveVuzNoteExplicit(${v.id})">Сохранить заметку</button>
            ${hasNote ? `<button class="btn btn-ghost btn-sm" onclick="toggleVuzNoteEdit(${v.id}, false)">Отмена</button>` : ""}
          </div>
        `;
      }
      if (oldLbl) oldLbl.remove();
      oldTa.replaceWith(wrap);
    });
  };

})();

// ==================== 12. «ИЗУЧЕНИЕ СЛОВ» (REWORD ARCHITECTURE + CYCLE-AWARE PACE) ====================
const SRS_INTERVALS_MIN = [30, 1440, 4320, 10080, 20160, 43200, 86400];
const LEVEL_ORDER = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5 };

function getCurLang() {
  return state.languages[activeLangId] || state.languages.en;
}

function getEffectiveDailyWordGoal(lang) {
  const base = lang.dailyGoal || 10;
  if (typeof isPartnerCycleMode === "function" && isPartnerCycleMode()) {
    return state.dayMode === "survival" ? Math.max(3, Math.ceil(base / 2)) : base;
  }
  const tdInfo = getCycleDayAndPhase(todayStr());
  if (state.dayMode === "survival" || tdInfo.isPeriod || tdInfo.isPms) {
    return Math.max(3, Math.ceil(base / 2));
  }
  return base;
}

function getGenderClass(langId, frontWord) {
  const low = (frontWord || "").trim().toLowerCase();
  if (langId === "de") {
    if (low.startsWith("der ")) return "gender-m";
    if (low.startsWith("die ")) return "gender-f";
    if (low.startsWith("das ")) return "gender-n";
  } else if (langId === "fr") {
    if (low.startsWith("le ")) return "gender-m";
    if (low.startsWith("la ")) return "gender-f";
  } else if (langId === "it") {
    if (low.startsWith("il ") || low.startsWith("lo ")) return "gender-m";
    if (low.startsWith("la ")) return "gender-f";
  }
  return "";
}

function speakText(text, langCode) {
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = langCode;
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}

function switchWordsSubTab(sub) {
  activeWordsSubTab = sub;
  ["learn", "cats", "dict", "stats"].forEach(k => {
    document.getElementById("ws-pill-" + k).classList.toggle("active", k === sub);
    document.getElementById("ws-pane-" + k).classList.toggle("active", k === sub);
  });
  renderWordsWorkspace();
}

function setWordSessionMode(mode) {
  if (window._rwSession) { window._rwSession.batchIds = []; window._rwSession.stage = "screen"; }
  wordSessionMode = mode;
  srsCurWordId = null;
  srsRevealed = false;
  srsMatchState = null;
  renderWordsWorkspace();
}

function getWordQueues(lang) {
  const now = Date.now();
  const activeSet = new Set(lang.activeTopics || []);
  const dueReview = lang.words.filter(w => w.status === "REVIEW" && w.nextReviewAt <= now).sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  const inLearning = lang.words.filter(w => w.status === "LEARNING");
  const newPool = lang.words.filter(w => w.status === "NEW" && (!activeSet.size || activeSet.has(w.cat)))
    .sort((a, b) => (LEVEL_ORDER[a.lvl] || 3) - (LEVEL_ORDER[b.lvl] || 3));
  const hardPool = lang.words.filter(w => w.status !== "KNOWN" && (w.mistakesCount || 0) > 0)
    .sort((a, b) => (b.mistakesCount || 0) - (a.mistakesCount || 0));
  return { dueReview, inLearning, newPool, hardPool };
}

function renderWordsWorkspace() {
  const lang = getCurLang();
  if (!lang) return;
  const { dueReview, inLearning, newPool, hardPool } = getWordQueues(lang);
  const effGoal = getEffectiveDailyWordGoal(lang);

  document.getElementById("w-daily-prog").textContent = `${lang.learnedToday.count} / ${effGoal}`;
  document.getElementById("w-daily-bar").style.width = Math.min(100, (lang.learnedToday.count / Math.max(1, effGoal)) * 100) + "%";

  const paceHint = document.getElementById("w-cycle-pace-hint");
  if (paceHint) {
    if (effGoal < (lang.dailyGoal || 10)) {
      paceHint.style.display = "block";
      paceHint.textContent = `Сниженный темп: дневная норма уменьшена с ${lang.dailyGoal} до ${effGoal} сл. с учётом цикла / режима дня.`;
    } else {
      paceHint.style.display = "none";
    }
  }

  document.getElementById("w-new-cnt").textContent = inLearning.length + newPool.length;
  document.getElementById("w-due-cnt").textContent = dueReview.length;
  document.getElementById("w-hard-cnt").textContent = hardPool.length;

  document.getElementById("btn-w-mode-new").className = wordSessionMode === "new" ? "btn" : "btn btn-ghost";
  document.getElementById("btn-w-mode-rev").className = wordSessionMode === "review" ? "btn" : "btn btn-ghost";
  document.getElementById("btn-w-mode-hard").classList.toggle("active", wordSessionMode === "hard");

  if (activeWordsSubTab === "learn") renderWordLearnStage(lang, { dueReview, inLearning, newPool, hardPool });
  else if (activeWordsSubTab === "cats") renderWordCategoriesTab(lang);
  else if (activeWordsSubTab === "dict") renderWordDictList();
  else if (activeWordsSubTab === "stats") renderWordStatsTab(lang);
}

function toggleWordShuffle() {
  const lang = getCurLang();
  lang.shuffle = !lang.shuffle;
  srsCurWordId = null;
  srsRevealed = false;
  srsMatchState = null;
  saveState();
  renderWordsWorkspace();
}

function markWordKnown(id) {
  const lang = getCurLang();
  const w = lang.words.find(x => x.id === id);
  if (!w) return;
  w.status = "KNOWN";
  w.lastReviewedAt = Date.now();
  srsCurWordId = null; srsRevealed = false;
  saveState(); renderWordsWorkspace();
  showToast(`«${w.f}» отмечено как уже знакомое`);
}

function startLearningWord(id) {
  const lang = getCurLang();
  const w = lang.words.find(x => x.id === id);
  if (!w) return;
  w.status = "LEARNING";
  w.exposuresCount = 1;
  w.lastReviewedAt = Date.now();
  srsCurWordId = null; srsRevealed = false;
  saveState(); renderWordsWorkspace();
}

function answerWordChoice(id, isRight, el) {
  el.classList.add(isRight ? "correct" : "wrong");
  setTimeout(() => gradeWordCard(id, isRight), 480);
}

function pickWordMatchLeft(leftId) {
  if (!srsMatchState || srsMatchState.solvedIds.includes(leftId)) return;
  srsMatchState.pickedLeft = leftId;
  renderWordsWorkspace();
}

function pickWordMatchRight(targetId, rightId) {
  if (!srsMatchState || srsMatchState.pickedLeft === null || srsMatchState.solvedIds.includes(rightId)) return;
  if (srsMatchState.pickedLeft === rightId) {
    srsMatchState.solvedIds.push(rightId);
    srsMatchState.pickedLeft = null;
    if (srsMatchState.solvedIds.length >= srsMatchState.left.length) {
      srsMatchState = null;
      gradeWordCard(targetId, true);
      return;
    }
  } else {
    srsMatchState.pickedLeft = null;
    const w = getCurLang().words.find(x => x.id === targetId);
    if (w) w.mistakesCount = (w.mistakesCount || 0) + 1;
    haptic(30);
  }
  renderWordsWorkspace();
}

function checkWordTyping(id) {
  const lang = getCurLang();
  const w = lang.words.find(x => x.id === id);
  if (!w) return;
  const inp = document.getElementById("w-type-input");
  const fb = document.getElementById("w-type-feedback");
  const val = (inp.value || "").trim().toLowerCase();
  const target = w.f.trim().toLowerCase();
  if (val === target) {
    fb.innerHTML = `<span style="color:var(--success);">Точно! ${escapeHtml(w.f)}</span>`;
    setTimeout(() => gradeWordCard(id, true), 450);
  } else {
    w.mistakesCount = (w.mistakesCount || 0) + 1;
    fb.innerHTML = `<span style="color:var(--danger);">Ошибка. Правильно: <strong>${escapeHtml(w.f)}</strong> — введите повторно.</span>`;
    inp.value = ""; inp.focus();
    saveState();
  }
}

function gradeWordCard(id, success) {
  const lang = getCurLang();
  const w = lang.words.find(x => x.id === id);
  if (!w) return;
  const now = Date.now();
  const effGoal = getEffectiveDailyWordGoal(lang);
  w.lastReviewedAt = now;

  if (!success) {
    w.mistakesCount = (w.mistakesCount || 0) + 1;
    if (w.status === "REVIEW" || w.status === "MASTERED") {
      w.status = "REVIEW"; w.stepIndex = 0; w.nextReviewAt = now + 30 * 60000;
    } else {
      w.exposuresCount = Math.max(0, (w.exposuresCount || 0) - 1);
    }
  } else {
    if (w.status === "LEARNING") {
      w.exposuresCount = (w.exposuresCount || 0) + 1;
      if (w.exposuresCount >= 7) {
        w.status = "REVIEW"; w.stepIndex = 0; w.nextReviewAt = now + 30 * 60000;
        lang.learnedToday.count += 1;
        const wGoalKey = `word_goal_${lang.id}_${todayStr()}`;
        if (lang.learnedToday.count >= effGoal && !actionAlreadyEarnedToday(wGoalKey)) {
          const td = todayStr();
          const kw = lang.id === "en" ? /английск|слов/i : new RegExp(lang.name, "i");
          const matchT = state.tasks.find(t => t.date === td && !t.done && kw.test(t.name));
          if (matchT) matchT.done = true;
          earnAction(lang.id === "it" ? 5 : 3, `${lang.name}: норма ${effGoal} слов`, {
            habitId: lang.id === "it" ? 309 : 301,
            taskId: matchT ? matchT.id : null,
            dupKey: wGoalKey
          });
        } else {
          showToast(`Слово «${w.f}» закреплено и поставлено на повтор!`);
        }
      }
    } else if (w.status === "REVIEW") {
      const nextStep = (w.stepIndex || 0) + 1;
      const intervalMin = SRS_INTERVALS_MIN[Math.min(nextStep, SRS_INTERVALS_MIN.length - 1)];
      if (intervalMin >= (lang.masteryDays || 60) * 1440) w.status = "MASTERED";
      else { w.stepIndex = nextStep; w.nextReviewAt = now + intervalMin * 60000; }
    }
  }
  srsCurWordId = null; srsRevealed = false; srsMatchState = null;
  saveState(); renderWordsWorkspace();
}

function setWordCatLevelFilter(lvl, btn) {
  wordCatLevelFilter = lvl;
  document.querySelectorAll("#w-cat-lvl-pills .seg-pill").forEach(p => p.classList.remove("active"));
  btn.classList.add("active");
  renderWordCategoriesTab(getCurLang());
}

function renderWordCategoriesTab(lang) {
  const filteredWords = lang.words.filter(w => wordCatLevelFilter === "ALL" || w.lvl === wordCatLevelFilter);
  const catMap = {};
  filteredWords.forEach(w => {
    if (!catMap[w.cat]) catMap[w.cat] = { total: 0, learned: 0, learning: 0, lvls: new Set() };
    catMap[w.cat].total++;
    catMap[w.cat].lvls.add(w.lvl);
    if (w.status === "KNOWN" || w.status === "MASTERED") catMap[w.cat].learned++;
    else if (w.status === "LEARNING" || w.status === "REVIEW") catMap[w.cat].learning++;
  });

  const activeSet = new Set(lang.activeTopics || []);
  const box = document.getElementById("w-categories-list");
  box.innerHTML = Object.keys(catMap).map(cat => {
    const info = catMap[cat];
    const pct = Math.round(((info.learned + info.learning * 0.5) / Math.max(1, info.total)) * 100);
    const isChecked = activeSet.has(cat);
    return `
      <div class="sub-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <label style="display:flex; align-items:center; gap:8px; flex:1; cursor:pointer;">
            <input type="checkbox" ${isChecked ? "checked" : ""} onchange="toggleSingleWordTopic('${escapeAttr(cat)}', this.checked)">
            <div>
              <div style="font-weight:700; font-size:13px;">${escapeHtml(cat)}</div>
              <div style="font-size:10.5px; color:var(--text-muted);">${[...info.lvls].join(", ")} · Выучено ${info.learned} / ${info.total}</div>
            </div>
          </label>
          <span class="tag-pill">${pct}%</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
      </div>
    `;
  }).join("");
}

function toggleSingleWordTopic(cat, checked) {
  const lang = getCurLang();
  const set = new Set(lang.activeTopics || []);
  if (checked) set.add(cat); else set.delete(cat);
  lang.activeTopics = [...set];
  saveState();
}

function toggleAllWordTopics(enableAll) {
  const lang = getCurLang();
  lang.activeTopics = enableAll ? [...new Set(lang.words.map(w => w.cat))] : [];
  saveState();
  renderWordCategoriesTab(lang);
}

function setWordStatusFilter(st, btn) {
  wordStatusFilter = st;
  document.querySelectorAll("#w-dict-status-pills .seg-pill").forEach(p => p.classList.remove("active"));
  btn.classList.add("active");
  renderWordDictList();
}

function renderWordDictList() {
  const lang = getCurLang();
  const q = (document.getElementById("w-dict-search").value || "").toLowerCase();
  const filtered = lang.words.filter(w => {
    const matchQ = !q || w.f.toLowerCase().includes(q) || w.b.toLowerCase().includes(q);
    if (!matchQ) return false;
    if (wordStatusFilter === "ALL") return true;
    if (wordStatusFilter === "KNOWN_MASTERED") return w.status === "KNOWN" || w.status === "MASTERED";
    return w.status === wordStatusFilter;
  });
  document.getElementById("w-dict-count").textContent = filtered.length;
  const statusMap = { NEW: "Новое", KNOWN: "Знаю", LEARNING: "Изучается", REVIEW: "На повторе", MASTERED: "Выучено" };
  document.getElementById("w-dict-list").innerHTML = filtered.slice(0, 120).map(w => `
    <div class="task-row" style="padding:7px 2px;">
      <div style="min-width:0; flex:1;">
        <div style="font-weight:700; font-size:13px;">${escapeHtml(w.f)} <span style="font-weight:400; color:var(--text-muted);">— ${escapeHtml(w.b)}</span></div>
        <div style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(w.cat)} · ${w.lvl} · <span style="color:var(--accent-soft);">${statusMap[w.status] || w.status}</span></div>
      </div>
      <button class="mini-icon" onclick="openAddWordModal(${w.id})">✎</button>
    </div>
  `).join("") + (filtered.length > 120 ? `<div style="font-size:11px; color:var(--text-muted); text-align:center; padding:8px;">Показаны первые 120 из ${filtered.length} слов. Уточни поиск.</div>` : "");
}

function renderWordStatsTab(lang) {
  const total = lang.words.length;
  const learned = lang.words.filter(w => w.status === "KNOWN" || w.status === "MASTERED").length;
  const inProg = lang.words.filter(w => w.status === "LEARNING" || w.status === "REVIEW").length;
  document.getElementById("w-stats-summary").innerHTML = `
    <div class="sub-card" style="margin:0; padding:8px;"><div style="font-size:16px; font-weight:800; color:var(--success);">${learned}</div><div style="font-size:10px; color:var(--text-muted);">Выучено</div></div>
    <div class="sub-card" style="margin:0; padding:8px;"><div style="font-size:16px; font-weight:800; color:var(--accent-soft);">${inProg}</div><div style="font-size:10px; color:var(--text-muted);">В работе</div></div>
    <div class="sub-card" style="margin:0; padding:8px;"><div style="font-size:16px; font-weight:800;">${total - learned - inProg}</div><div style="font-size:10px; color:var(--text-muted);">Новых</div></div>
  `;
  document.getElementById("ws-set-goal").value = lang.dailyGoal || 10;
  document.getElementById("ws-set-days").value = lang.masteryDays || 60;
  document.getElementById("ws-set-dir").value = lang.dir || "mixed";
}

function saveWordLangSettings() {
  const lang = getCurLang();
  lang.dailyGoal = Math.max(1, parseInt(document.getElementById("ws-set-goal").value) || 10);
  lang.masteryDays = Math.max(7, parseInt(document.getElementById("ws-set-days").value) || 60);
  lang.dir = document.getElementById("ws-set-dir").value;
  saveState(); renderWordsWorkspace();
  showToast("Параметры изучения слов сохранены");
}

function openAddWordModal(editId = null) {
  const lang = getCurLang();
  pendingWordImgData = "";
  document.getElementById("fw-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-fword");
  if (editId) {
    const w = lang.words.find(x => x.id === editId);
    if (!w) return;
    document.getElementById("fw-modal-title").textContent = "Редактировать слово";
    document.getElementById("fw-front").value = w.f;
    document.getElementById("fw-back").value = w.b;
    document.getElementById("fw-cat").value = w.cat;
    document.getElementById("fw-lvl").value = w.lvl || "B1";
    document.getElementById("fw-ex").value = w.ex || "";
    pendingWordImgData = w.img || "";
    document.getElementById("fw-img-preview").innerHTML = w.img ? `<img src="${w.img}" class="word-card-img">` : "";
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("fw-modal-title").textContent = `Новое слово (${lang.name})`;
    document.getElementById("fw-front").value = "";
    document.getElementById("fw-back").value = "";
    document.getElementById("fw-cat").value = "Мой список";
    document.getElementById("fw-lvl").value = "B1";
    document.getElementById("fw-ex").value = "";
    document.getElementById("fw-img-preview").innerHTML = "";
    delBtn.style.display = "none";
  }
  openModal("modal-add-fword");
}

async function uploadWordImage(input) {
  const file = input.files[0];
  if (!file) return;
  pendingWordImgData = await compressImageDataURL(file, 320, 0.8);
  document.getElementById("fw-img-preview").innerHTML = `<img src="${pendingWordImgData}" class="word-card-img">`;
}

function saveForeignWord() {
  const lang = getCurLang();
  const editId = document.getElementById("fw-edit-id").value;
  const f = document.getElementById("fw-front").value.trim();
  const b = document.getElementById("fw-back").value.trim();
  const cat = document.getElementById("fw-cat").value.trim() || "Мой список";
  const lvl = document.getElementById("fw-lvl").value;
  const ex = document.getElementById("fw-ex").value.trim();
  if (!f || !b) return uiAlert("Заполни слово и перевод.");

  if (editId) {
    const w = lang.words.find(x => String(x.id) === String(editId));
    if (w) Object.assign(w, { f, b, cat, lvl, ex, img: pendingWordImgData });
  } else {
    lang.words.unshift({ id: Date.now(), f, b, cat, lvl, ex, img: pendingWordImgData, status: "NEW", exposuresCount: 0, stepIndex: 0, nextReviewAt: 0, lastReviewedAt: 0, mistakesCount: 0 });
    if (!lang.activeTopics.includes(cat)) lang.activeTopics.push(cat);
  }
  saveState(); closeModal("modal-add-fword"); renderWordsWorkspace();
}

function deleteForeignWord() {
  const lang = getCurLang();
  const editId = document.getElementById("fw-edit-id").value;
  lang.words = lang.words.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-add-fword"); renderWordsWorkspace();
}

function openBulkImportWords() {
  document.getElementById("bw-text").value = "";
  openModal("modal-bulk-words");
}

function parseLinesIntoWords(rawText, cat) {
  const lang = getCurLang();
  const lines = rawText.split("\n").map(s => s.trim()).filter(Boolean);
  let added = 0;
  lines.forEach(line => {
    const parts = line.split(/\s[-—–]\s|\t|;/);
    if (parts.length >= 2) {
      lang.words.unshift({
        id: Date.now() + Math.random(), f: parts[0].trim(), b: parts.slice(1).join(" - ").trim(),
        cat, lvl: "B1", ex: "", img: "", status: "NEW", exposuresCount: 0, stepIndex: 0, nextReviewAt: 0, lastReviewedAt: 0, mistakesCount: 0
      });
      added++;
    }
  });
  if (added && !lang.activeTopics.includes(cat)) lang.activeTopics.push(cat);
  saveState(); renderWordsWorkspace();
  showToast(`Импортировано слов: ${added}`);
}

function runBulkImportWords() {
  const cat = document.getElementById("bw-cat").value.trim() || "Мой список";
  parseLinesIntoWords(document.getElementById("bw-text").value, cat);
  closeModal("modal-bulk-words");
}

async function importWordsFromFile(input) {
  const file = input.files[0];
  if (!file) return;
  const text = await file.text();
  const cat = file.name.replace(/\.[^.]+$/, "") || "Импорт из файла";
  parseLinesIntoWords(text, cat);
}

async function resetCurLangProgress() {
  const lang = getCurLang();
  if (!await uiConfirm(`Сбросить прогресс изучения всех слов (${lang.name})?`)) return;
  lang.words.forEach(w => { w.status = "NEW"; w.exposuresCount = 0; w.stepIndex = 0; w.nextReviewAt = 0; w.mistakesCount = 0; });
  saveState(); renderWordsWorkspace();
}

// Irregular Verbs Trainer
function renderVerbsTrainer() {
  const knownOrMastered = state.verbsSrs.filter(v => v.status === "KNOWN" || v.status === "MASTERED").length;
  document.getElementById("verbs-progress-tag").textContent = `${knownOrMastered} / ${state.verbsSrs.length}`;
  const now = Date.now();
  const queue = state.verbsSrs.filter(v => v.status !== "KNOWN" && v.status !== "MASTERED" && (v.nextReviewAt || 0) <= now);
  const stage = document.getElementById("verbs-srs-stage");
  if (!queue.length) { stage.innerHTML = `<div class="sub-card" style="text-align:center;">Все глаголы на сегодня пройдены!</div>`; return; }
  let v = queue.find(x => x.id === verbsCurId);
  if (!v) { v = queue[0]; verbsCurId = v.id; verbsRevealed = false; }

  stage.innerHTML = `
    <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted);">
      <span>Вспомни 3 формы и перевод</span>
      <button class="btn btn-ghost btn-pill" onclick="speakText('${escapeAttr(v.full.replace(/—/g, ','))}','en-US')"> 3 формы</button>
    </div>
    <div class="flash-box" onclick="verbsRevealed=true; renderVerbsTrainer();">
      <div class="flash-front">${v.f}</div>
      <div class="flash-back" style="opacity:${verbsRevealed ? 1 : 0};"><strong>${v.full}</strong><br>${v.b}</div>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <button class="btn btn-ghost" onclick="gradeVerb(${v.id}, 'known')">Уже знаю</button>
      <button class="btn" onclick="gradeVerb(${v.id}, 'learn')">Учить / Повторить</button>
    </div>
  `;
}

function gradeVerb(id, mode) {
  const v = state.verbsSrs.find(x => x.id === id);
  if (!v) return;
  if (mode === "known") v.status = "KNOWN";
  else {
    v.exposuresCount = (v.exposuresCount || 0) + 1;
    v.status = "REVIEW";
    v.nextReviewAt = Date.now() + 30 * 60000;
    if (v.exposuresCount % 10 === 0) earnAction(3, "Неправильные глаголы (10 шт.)", { habitId: 303 });
  }
  verbsCurId = null; verbsRevealed = false;
  saveState(); renderVerbsTrainer();
}

// --- Четырёхэтапный тренажёр слов и перемешанная колода русского словаря ---
(function() {
  // ---------- 12. REWORD 4-STAGE WORD TRAINER (EXACT SCHEMA MATCH) ----------
  window._rwSession = {
    langId: null,
    freeCram: false,
    stage: "screen",
    batchIds: [],
    quizQueue: [],
    matchRoundIdx: 0,
    matchState: null,
    typeQueue: [],
    typeErrors: 0,
    typeHintRevealed: 0
  };

  function _getEligibleNewWords(lang) {
    const activeSet = new Set(lang.activeTopics || []);
    return (lang.words || []).filter(w => {
      if (w.status && w.status !== "NEW") return false;
      if (window._rwSession.batchIds.includes(w.id)) return false;
      if (activeSet.size && w.cat && !activeSet.has(w.cat)) return false;
      return true;
    });
  }

  window.toggleRwFreeCram = function() {
    window._rwSession.freeCram = !window._rwSession.freeCram;
    renderWordsWorkspace();
  };

  window.resetRwSession = function(startStage = "screen") {
    window._rwSession.langId = activeLangId;
    window._rwSession.stage = startStage;
    window._rwSession.batchIds = [];
    window._rwSession.quizQueue = [];
    window._rwSession.matchRoundIdx = 0;
    window._rwSession.matchState = null;
    window._rwSession.typeQueue = [];
    window._rwSession.typeErrors = 0;
    window._rwSession.typeHintRevealed = 0;
    renderWordsWorkspace();
  };

  function _startRwQuizStage() {
    const lang = getCurLang();
    const words = window._rwSession.batchIds.map(id => lang.words.find(w => w.id === id)).filter(Boolean);
    if (!words.length) { window._rwSession.stage = "screen"; renderWordsWorkspace(); return; }
    const q1 = words.map(w => ({ id: w.id, dir: "f2b" })).sort(() => 0.5 - Math.random());
    const q2 = words.map(w => ({ id: w.id, dir: "b2f" })).sort(() => 0.5 - Math.random());
    window._rwSession.quizQueue = [...q1, ...q2];
    for (let i = 1; i < window._rwSession.quizQueue.length; i++) {
      if (window._rwSession.quizQueue[i].id === window._rwSession.quizQueue[i - 1].id && i + 1 < window._rwSession.quizQueue.length) {
        const tmp = window._rwSession.quizQueue[i];
        window._rwSession.quizQueue[i] = window._rwSession.quizQueue[i + 1];
        window._rwSession.quizQueue[i + 1] = tmp;
      }
    }
    window._rwSession.stage = "quiz";
    renderWordsWorkspace();
  }

  function _initRwMatchRound() {
    const lang = getCurLang();
    const words = window._rwSession.batchIds.map(id => lang.words.find(w => w.id === id)).filter(Boolean);
    const chunkSize = 6;
    const start = window._rwSession.matchRoundIdx * chunkSize;
    const slice = words.slice(start, start + chunkSize);
    if (!slice.length) { _startRwTypeStage(); return; }
    const left = slice.map(w => ({ id: w.id, text: (w.f || (w.f || w.front || "") || "") })).sort(() => 0.5 - Math.random());
    const right = slice.map(w => ({ id: w.id, text: (w.b || (w.b || w.back || "") || "") })).sort(() => 0.5 - Math.random());
    window._rwSession.matchState = { left, right, pickedLeft: null, solved: new Set(), totalRounds: Math.ceil(words.length / chunkSize) };
  }

  function _startRwMatchStage() {
    window._rwSession.stage = "match";
    window._rwSession.matchRoundIdx = 0;
    _initRwMatchRound();
    renderWordsWorkspace();
  }

  function _startRwTypeStage() {
    const lang = getCurLang();
    const words = window._rwSession.batchIds.map(id => lang.words.find(w => w.id === id)).filter(Boolean);
    window._rwSession.typeQueue = words.map(w => w.id).sort(() => 0.5 - Math.random());
    window._rwSession.typeErrors = 0;
    window._rwSession.typeHintRevealed = 0;
    window._rwSession.stage = "type";
    renderWordsWorkspace();
  }

  window.rwScreenKnow = function(wordId) {
    const lang = getCurLang();
    const w = lang.words.find(x => x.id === wordId);
    if (w) { w.status = "KNOWN"; w.intervalDays = 90; w.nextReviewAt = Date.now() + 90 * 86400000; }
    saveState();
    renderWordsWorkspace();
  };

  window.rwScreenTake = function(wordId) {
    const lang = getCurLang();
    const w = lang.words.find(x => x.id === wordId);
    if (w) { w.status = "LEARNING"; }
    if (!window._rwSession.batchIds.includes(wordId)) window._rwSession.batchIds.push(wordId);
    const goal = getEffectiveDailyWordGoal(lang);
    saveState();
    if (!window._rwSession.freeCram && window._rwSession.batchIds.length >= goal) _startRwQuizStage();
    else renderWordsWorkspace();
  };

  window.rwStartTrainNow = function() {
    if (!window._rwSession.batchIds.length) return uiAlert("Сначала отбери хотя бы одно слово для изучения.");
    _startRwQuizStage();
  };

  window.rwAnswerQuiz = function(el, isCorrect, wordId, dir) {
    if (el.dataset.locked) return;
    el.parentElement.querySelectorAll(".quiz-opt").forEach(b => b.dataset.locked = "1");
    el.classList.add(isCorrect ? "correct" : "wrong");
    const lang = getCurLang();
    const w = lang && lang.words.find(x => x.id === wordId);
    const cur = window._rwSession.quizQueue.shift();
    if (!isCorrect && cur) {
      if (w) w.mistakesCount = (w.mistakesCount || 0) + 1;
      const ins = Math.min(window._rwSession.quizQueue.length, 3);
      window._rwSession.quizQueue.splice(ins, 0, cur);
    }
    setTimeout(() => {
      if (window._rwSession.quizQueue.length === 0) _startRwMatchStage();
      else renderWordsWorkspace();
    }, isCorrect ? 360 : 820);
  };

  window.rwPickMatchLeft = function(id) {
    if (!window._rwSession.matchState || window._rwSession.matchState.solved.has(id)) return;
    window._rwSession.matchState.pickedLeft = id;
    renderWordsWorkspace();
  };

  window.rwPickMatchRight = function(id) {
    const ms = window._rwSession.matchState;
    if (!ms || ms.pickedLeft === null || ms.solved.has(id)) return;
    if (ms.pickedLeft === id) {
      ms.solved.add(id);
      ms.pickedLeft = null;
      if (ms.solved.size >= ms.left.length) {
        window._rwSession.matchRoundIdx++;
        const lang = getCurLang();
        const words = window._rwSession.batchIds.map(wid => lang.words.find(w => w.id === wid)).filter(Boolean);
        if (window._rwSession.matchRoundIdx * 6 >= words.length) { _startRwTypeStage(); return; }
        else _initRwMatchRound();
      }
      renderWordsWorkspace();
    } else {
      haptic(30);
      ms.pickedLeft = null;
      showToast("Неверная пара — попробуй ещё раз");
      renderWordsWorkspace();
    }
  };

  window.rwCheckTyping = function() {
    const lang = getCurLang();
    const wid = window._rwSession.typeQueue[0];
    const w = lang.words.find(x => x.id === wid);
    const inp = document.getElementById("rw-type-input");
    const fb = document.getElementById("rw-type-fb");
    const hintBtn = document.getElementById("rw-hint-btn");
    if (!w || !inp) return;

    const target = (w.f || (w.f || w.front || "") || "").trim();
    const typed = inp.value.trim();

    if (typed.toLowerCase() === target.toLowerCase()) {
      w.status = "REVIEW";
      w.intervalDays = Math.max(1, Math.round((w.intervalDays || 0) * 2) || 1);
      w.nextReviewAt = Date.now() + w.intervalDays * 86400000;
      if (!lang.learnedToday || lang.learnedToday.date !== todayStr()) lang.learnedToday = { date: todayStr(), count: 0 };
      lang.learnedToday.count++;
      window._rwSession.typeQueue.shift();
      window._rwSession.typeErrors = 0;
      window._rwSession.typeHintRevealed = 0;
      saveState();

      if (window._rwSession.typeQueue.length === 0) {
        window._rwSession.stage = "done";
        earnAction(5, `Слова (${lang.name}): пачка закреплена`);
        triggerButlerEvent("words_done");
      }
      renderWordsWorkspace();
      return;
    }

    let matchLen = 0;
    const minL = Math.min(typed.length, target.length);
    for (let i = 0; i < minL; i++) {
      if (typed[i].toLowerCase() === target[i].toLowerCase()) matchLen++;
      else break;
    }
    inp.value = target.slice(0, matchLen);
    window._rwSession.typeErrors++;
    w.mistakesCount = (w.mistakesCount || 0) + 1;
    window._rwSession.typeHintRevealed = Math.max(window._rwSession.typeHintRevealed, matchLen);
    if (fb) {
      fb.style.display = "block";
      fb.textContent = matchLen > 0
        ? `Ошибка после «${target.slice(0, matchLen)}» — хвост стёрт. Допишите слово или нажмите «Подсказка».`
        : "Ошибка в начале слова — повторите ввод или нажмите «Подсказка».";
    }
    if (hintBtn) hintBtn.style.display = "inline-flex";
    inp.focus();
  };

  window.rwRevealNextLetter = function() {
    const lang = getCurLang();
    const wid = window._rwSession.typeQueue[0];
    const w = lang.words.find(x => x.id === wid);
    const inp = document.getElementById("rw-type-input");
    if (!w || !inp) return;
    const target = (w.f || (w.f || w.front || "") || "").trim();
    const cur = inp.value;
    let validLen = 0;
    for (let i = 0; i < Math.min(cur.length, target.length); i++) {
      if (cur[i].toLowerCase() === target[i].toLowerCase()) validLen++;
      else break;
    }
    const nextLen = Math.min(target.length, validLen + 1);
    inp.value = target.slice(0, nextLen);
    window._rwSession.typeHintRevealed = nextLen;
    inp.focus();
  };



  window.renderWordLearnStage = function(langArg, queuesArg) {
    const lang = langArg || getCurLang();
    const stageEl = document.getElementById("w-srs-stage");
    if (!lang || !stageEl) return;

    const shufBtn = document.getElementById("btn-w-shuffle");
    if (shufBtn) shufBtn.classList.toggle("active", !!lang.shuffle);

    if (window._rwSession.langId !== activeLangId) {
      window._rwSession.langId = activeLangId;
      window._rwSession.stage = "screen";
      window._rwSession.batchIds = [];
    }

    const q = queuesArg || getWordQueues(lang);
    if (wordSessionMode === "review" || wordSessionMode === "hard") {
      const list = wordSessionMode === "review" ? q.dueReview : q.hardPool;
      if (!list || !list.length) {
        stageEl.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; color:var(--text-muted);">Слов для повторения сейчас нет.</div>`;
        return;
      }
      if (!window._rwSession.batchIds.length || window._rwSession.stage === "screen") {
        window._rwSession.batchIds = list.slice(0, window._rwSession.freeCram ? 50 : 12).map(w => w.id);
        _startRwQuizStage();
        return;
      }
    }

    const stages = [
      { id: "screen", label: "1. Отсев" },
      { id: "quiz", label: "2. Тесты" },
      { id: "match", label: "3. Пары" },
      { id: "type", label: "4. Ввод" }
    ];
    const curOrder = stages.findIndex(s => s.id === window._rwSession.stage);
    const barHtml = `
      <div class="reword-stage-bar">
        ${stages.map((s, idx) => `<div class="reword-stage-step ${s.id === window._rwSession.stage ? "active" : (idx < curOrder || window._rwSession.stage === "done" ? "done" : "")}">${s.label}</div>`).join("")}
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px; font-size:11px;">
                <button type="button" class="seg-pill ${window._rwSession.freeCram ? "active" : ""}" style="font-size:11px; padding:4px 10px;" onclick="toggleRwFreeCram()">
          ${window._rwSession.freeCram ? "✓ Свободный прогон" : "Свободный прогон"}
        </button>
        ${window._rwSession.batchIds.length ? `<span class="tag-pill">В пачке: ${window._rwSession.batchIds.length}</span>` : ""}
      </div>
    `;

    if (window._rwSession.stage === "screen") {
      const pool = _getEligibleNewWords(lang);
      const goal = getEffectiveDailyWordGoal(lang);
      if (!pool.length) {
        stageEl.innerHTML = barHtml + `
          <div class="sub-card" style="text-align:center; padding:16px;">
            <div style="font-weight:700; margin-bottom:6px;">Новых слов в выбранных темах больше нет</div>
            ${window._rwSession.batchIds.length ? `<button class="btn" onclick="rwStartTrainNow()">Перейти к тренировке (${window._rwSession.batchIds.length} сл.)</button>` : `<button class="btn btn-ghost btn-sm" onclick="openBulkImportWords()">Импортировать свой список слов</button>`}
          </div>`;
        return;
      }
      const w = lang.shuffle ? pool[Math.floor(Math.random() * pool.length)] : pool[0];
      stageEl.innerHTML = barHtml + `
        <div class="flash-box ${getGenderClass((w.f || w.front || ""), activeLangId)}" onclick="speakText('${escapeAttr((w.f || w.front || ""))}', '${lang.code || "en-US"}')">
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">${escapeHtml(w.cat || "Свой список")} ${w.lvl ? "· " + w.lvl : ""}</div>
          <div class="flash-front">${escapeHtml((w.f || w.front || ""))}</div>
          <div class="flash-back">${escapeHtml((w.b || w.back || ""))}</div>
          ${w.img ? `<img class="word-card-img" src="${w.img}">` : ""}
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
          <button class="btn btn-ghost" onclick="rwScreenKnow(${w.id})">Уже знаю</button>
          <button class="btn" onclick="rwScreenTake(${w.id})">Не знаю — учить</button>
        </div>
        ${window._rwSession.batchIds.length ? `
          <button class="btn btn-ghost btn-sm" style="width:100%;" onclick="rwStartTrainNow()">Начать тренировку сейчас (${window._rwSession.batchIds.length}${window._rwSession.freeCram ? "" : " / " + goal} сл.)</button>
        ` : ""}
      `;
      return;
    }

    if (window._rwSession.stage === "quiz") {
      const item = window._rwSession.quizQueue[0];
      const w = item && lang.words.find(x => x.id === item.id);
      if (!w) { _startRwMatchStage(); return; }
      const isF2B = item.dir === "f2b";
      const promptTxt = isF2B ? (w.f || w.front || "") : (w.b || w.back || "");
      const correctTxt = isF2B ? (w.b || w.back || "") : (w.f || w.front || "");
      const batchOthers = window._rwSession.batchIds.map(id => lang.words.find(x => x.id === id)).filter(x => x && x.id !== w.id);
      const dictOthers = lang.words.filter(x => x.id !== w.id);
      const pool = (batchOthers.length >= 3 ? batchOthers : dictOthers).sort(() => 0.5 - Math.random()).slice(0, 3);
      const opts = [correctTxt, ...pool.map(x => isF2B ? (x.b || x.back || "") : (x.f || x.front || ""))].sort(() => 0.5 - Math.random());

      stageEl.innerHTML = barHtml + `
        <div class="flash-box ${isF2B ? getGenderClass((w.f || w.front || ""), activeLangId) : ""}" onclick="speakText('${escapeAttr((w.f || w.front || ""))}', '${lang.code || "en-US"}')">
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">${isF2B ? "Выберите перевод" : "Обратный перевод"} · Осталось шагов: ${window._rwSession.quizQueue.length}</div>
          <div class="flash-front">${escapeHtml(promptTxt)}</div>
        </div>
        <div>
          ${opts.map(o => `<div class="quiz-opt" onclick="rwAnswerQuiz(this, ${o === correctTxt}, ${w.id}, '${item.dir}')">${escapeHtml(o)}</div>`).join("")}
        </div>
      `;
      return;
    }

    if (window._rwSession.stage === "match") {
      const ms = window._rwSession.matchState;
      if (!ms) { _initRwMatchRound(); return; }
      stageEl.innerHTML = barHtml + `
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px; text-align:center;">
          Соедини сегодняшние слова с их переводами (раунд ${window._rwSession.matchRoundIdx + 1} из ${ms.totalRounds})
        </div>
        <div class="match-grid">
          <div style="display:flex; flex-direction:column; gap:7px;">
            ${ms.left.map(x => `<div class="match-tile ${ms.solved.has(x.id) ? "solved" : (ms.pickedLeft === x.id ? "picked" : "")}" onclick="rwPickMatchLeft(${x.id})">${escapeHtml(x.text)}</div>`).join("")}
          </div>
          <div style="display:flex; flex-direction:column; gap:7px;">
            ${ms.right.map(x => `<div class="match-tile ${ms.solved.has(x.id) ? "solved" : ""}" onclick="rwPickMatchRight(${x.id})">${escapeHtml(x.text)}</div>`).join("")}
          </div>
        </div>
      `;
      return;
    }

    if (window._rwSession.stage === "type") {
      const wid = window._rwSession.typeQueue[0];
      const w = lang.words.find(x => x.id === wid);
      if (!w) { window._rwSession.stage = "done"; renderWordsWorkspace(); return; }
      stageEl.innerHTML = barHtml + `
        <div class="flash-box">
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">Финальный этап: введите слово по памяти (осталось ${window._rwSession.typeQueue.length})</div>
          <div class="flash-front">${escapeHtml((w.b || w.back || ""))}</div>
        </div>
        <input type="text" id="rw-type-input" class="input" placeholder="Введите слово..." autocomplete="off" autocorrect="off" autocapitalize="off" onkeydown="if(event.key==='Enter'){event.preventDefault(); rwCheckTyping();}">
        <div id="rw-type-fb" style="display:none; font-size:11.5px; color:var(--danger); margin-bottom:8px;"></div>
        <div style="display:flex; gap:8px;">
          <button class="btn" style="flex:1;" onclick="rwCheckTyping()">Проверить</button>
          <button class="btn btn-ghost btn-sm" id="rw-hint-btn" style="display:${window._rwSession.typeErrors > 0 ? "inline-flex" : "none"};" onclick="rwRevealNextLetter()">Подсказка (+1 буква)</button>
        </div>
      `;
      setTimeout(() => { const el = document.getElementById("rw-type-input"); if (el) el.focus(); }, 30);
      return;
    }

    if (window._rwSession.stage === "done") {
      stageEl.innerHTML = barHtml + `
        <div class="sub-card" style="text-align:center; padding:18px;">
          <div style="font-size:16px; font-weight:800; margin-bottom:5px;">Пачка слов закреплена</div>
          <div style="font-size:12px; color:var(--text-muted); margin-bottom:12px;">Отсев, тесты, соединение пар и ручной ввод пройдены.</div>
          <button class="btn" onclick="resetRwSession('screen')">Набрать следующую пачку</button>
        </div>`;
    }
  };


  // ---------- 4. RUSSIAN VOCAB CARDS: TRUE SHUFFLED DECK ----------
  let ruShuffledDeck = [];
  let ruDeckCursor = 0;

  function rebuildRuDeck(avoidIdx = -1) {
    const n = (state.ruVocab || []).length;
    ruShuffledDeck = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ruShuffledDeck[i], ruShuffledDeck[j]] = [ruShuffledDeck[j], ruShuffledDeck[i]];
    }
    if (n > 1 && ruShuffledDeck[0] === avoidIdx) {
      [ruShuffledDeck[0], ruShuffledDeck[n - 1]] = [ruShuffledDeck[n - 1], ruShuffledDeck[0]];
    }
    ruDeckCursor = 0;
  }

  window.renderRuCard = function() {
    const list = state.ruVocab || [];
    if (!list.length) return;
    if (ruShuffledDeck.length !== list.length || ruDeckCursor >= ruShuffledDeck.length) {
      rebuildRuDeck(ruShuffledDeck[ruDeckCursor - 1] ?? -1);
    }
    const idx = ruShuffledDeck[ruDeckCursor];
    const item = list[idx];
    if (!item) return;
    document.getElementById("ru-front").textContent = item.w;
    document.getElementById("ru-back").textContent = item.d;
    document.getElementById("ru-back").style.opacity = "0";
  };

  window.answerRuCard = function() {
    ruDeckCursor++;
    renderRuCard();
  };

})();

// ==================== 13. INTERACTIVE GRAMMAR CATALOG + MIXED LEVEL DRILL ====================
function setGramLvlFilter(lvl, btn) {
  gramLvlFilter = lvl;
  document.querySelectorAll("#gram-lvl-pills .seg-pill").forEach(p => p.classList.remove("active"));
  btn.classList.add("active");
  renderGramCatalog();
}

function getGrammarTopicsForLang(langId) {
  return GRAMMAR_DB[langId] || [];
}

function renderGramCatalog() {
  document.getElementById("gram-catalog-view").style.display = "block";
  document.getElementById("gram-topic-detail-view").style.display = "none";
  const topics = getGrammarTopicsForLang(activeLangId).filter(t => gramLvlFilter === "ALL" || t.lvl === gramLvlFilter);
  const box = document.getElementById("gram-topics-list");
  box.innerHTML = topics.map(t => {
    const doneCount = state.gramProgress[t.id] || 0;
    const pct = Math.min(100, Math.round((doneCount / 30) * 100));
    return `
      <div class="sub-card" style="cursor:pointer;" onclick="openGramTopicDetail('${t.id}')">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="font-weight:700; font-size:13.5px;">${escapeHtml(t.title)}</div>
          <span class="tag-pill">${t.lvl}</span>
        </div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:3px;">Отработано упражнений: ${doneCount} · 5 режимов тренировки</div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
      </div>
    `;
  }).join("");
  const topicsCheck = getGrammarTopicsForLang(activeLangId);
  if (!topicsCheck.length) {
    const emptyBox = document.getElementById("gram-topics-list");
    if (emptyBox) {
      emptyBox.innerHTML = `
        <div class="sub-card" style="text-align:center; padding:18px;">
          <div style="font-weight:700; margin-bottom:6px;">Для этого языка встроенных тем грамматики нет</div>
          <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Для изучения терминов и списков используйте вкладку «Изучение слов» и режим «Свободный прогон».</div>
          <button class="btn btn-sm" onclick="switchLangMainTab('words')">Перейти к словам и импорту</button>
        </div>`;
    }
  }
}

function startMixedLevelGramSession() {
  activeGramTopicId = "__mixed__";
  const topics = getGrammarTopicsForLang(activeLangId).filter(t => gramLvlFilter === "ALL" || t.lvl === gramLvlFilter);
  if (!topics.length) return;
  document.getElementById("gram-catalog-view").style.display = "none";
  document.getElementById("gram-topic-detail-view").style.display = "block";
  document.getElementById("gtd-lvl-badge").textContent = gramLvlFilter === "ALL" ? "Микс" : gramLvlFilter;
  document.getElementById("gtd-title").textContent = `Смешанный тренажёр (${gramLvlFilter === "ALL" ? "все темы" : "уровень " + gramLvlFilter})`;
  document.getElementById("gtd-theory-box").innerHTML = "Вопросы собраны вперемешку из всех тем выбранного уровня, чтобы проверять реальное понимание правил без подсказки названием темы.";
  startGramSession(gramSessionSize);
}

function openGramTopicDetail(topicId) {
  activeGramTopicId = topicId;
  const topic = getGrammarTopicsForLang(activeLangId).find(t => t.id === topicId);
  if (!topic) return;
  document.getElementById("gram-catalog-view").style.display = "none";
  document.getElementById("gram-topic-detail-view").style.display = "block";
  document.getElementById("gtd-lvl-badge").textContent = topic.lvl;
  document.getElementById("gtd-title").textContent = topic.title;
  document.getElementById("gtd-theory-box").innerHTML = topic.theory;
  startGramSession(gramSessionSize);
}

function closeGramTopicDetail() {
  activeGramTopicId = null;
  renderGramCatalog();
}

function setGramGameMode(mode, btn) {
  gramGameMode = mode;
  document.querySelectorAll("#gtd-mode-pills .seg-pill").forEach(p => p.classList.remove("active"));
  btn.classList.add("active");
  startGramSession(gramSessionSize);
}

function buildExpandedExercisePool(topicList, count) {
  const base = [];
  topicList.forEach(topic => {
    (topic.items || []).forEach(it => base.push({ ...it, _topicId: topic.id }));
    (topic.genPool || []).forEach(g => {
      const opts = [g[1], g[2]].sort(() => 0.5 - Math.random());
      base.push({
        q: g[0], opts, ans: opts.indexOf(g[1]), tr: g[3],
        exp: `Правильная форма в данном контексте: ${g[1]}.`,
        wrongWord: g[2], fixWord: g[1], _topicId: topic.id
      });
    });
  });
  const out = [];
  while (out.length < count && base.length > 0) {
    const shuffled = [...base].sort(() => 0.5 - Math.random());
    out.push(...shuffled);
  }
  return out.slice(0, count);
}

function getActiveGramTopicList() {
  const all = getGrammarTopicsForLang(activeLangId);
  if (activeGramTopicId === "__mixed__") {
    return all.filter(t => gramLvlFilter === "ALL" || t.lvl === gramLvlFilter);
  }
  const single = all.find(t => t.id === activeGramTopicId);
  return single ? [single] : [];
}

function startGramSession(size, btn = null) {
  gramSessionSize = size;
  if (btn) {
    document.querySelectorAll("#gtd-count-pills .seg-pill").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
  }
  const topicList = getActiveGramTopicList();
  if (!topicList.length) return;
  gramSessionQueue = buildExpandedExercisePool(topicList, size);
  gramSessionIdx = 0;
  gramSessionScore = 0;
  gramCurAnswered = null;
  gramBuilderPicked = [];
  gramErrorPickedIdx = null;
  gramMatchState = null;
  renderGramArena();
}

function renderGramArena() {
  const topicList = getActiveGramTopicList();
  const arena = document.getElementById("gtd-arena");
  if (!topicList.length || !gramSessionQueue.length) return;

  if (gramSessionIdx >= gramSessionQueue.length) {
    arena.innerHTML = `
      <div class="sub-card" style="text-align:center; padding:18px;">
        <div style="font-size:17px; font-weight:800; margin-bottom:4px;">Подход завершён!</div>
        <div style="font-size:13px; color:var(--accent-soft); margin-bottom:10px;">Верных ответов: ${gramSessionScore} из ${gramSessionQueue.length}</div>
        <button class="btn" onclick="startGramSession(${gramSessionSize})">Повторить подход</button>
      </div>
    `;
    return;
  }

  const item = gramSessionQueue[gramSessionIdx];
  const fullSentence = item.q.replace("___", item.opts[item.ans]);
  const headerBar = `<div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-bottom:8px;">
    <span>Задание ${gramSessionIdx + 1} / ${gramSessionQueue.length}</span>
    <span>Верно: ${gramSessionScore}</span>
  </div>`;

  if (gramGameMode === "choice") {
    arena.innerHTML = `
      ${headerBar}
      <div style="font-size:15px; font-weight:700; margin-bottom:10px;">${escapeHtml(item.q)}</div>
      ${item.opts.map((o, i) => {
        let cls = "";
        if (gramCurAnswered !== null) {
          if (i === item.ans) cls = "correct";
          else if (i === gramCurAnswered) cls = "wrong";
        }
        return `<div class="quiz-opt ${cls}" onclick="submitGramChoice(${i})">${escapeHtml(o)}</div>`;
      }).join("")}
      ${renderGramFeedbackBox(item, gramCurAnswered !== null && gramCurAnswered === item.ans)}
    `;
    return;
  }

  if (gramGameMode === "type") {
    arena.innerHTML = `
      ${headerBar}
      <div style="font-size:15px; font-weight:700; margin-bottom:4px;">${escapeHtml(item.q)}</div>
      <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">Перевод: ${escapeHtml(item.tr)}</div>
      <input type="text" id="gram-type-inp" class="input" placeholder="Впиши пропущенную форму..." ${gramCurAnswered !== null ? "disabled" : ""}>
      ${gramCurAnswered === null ? `<button class="btn" onclick="submitGramType()">Проверить</button>` : renderGramFeedbackBox(item, gramCurAnswered === true)}
    `;
    return;
  }

  if (gramGameMode === "builder") {
    const words = fullSentence.replace(/[?.!,]/g, "").split(/\s+/).filter(Boolean);
    if (!window._gramShuffledWords || window._gramShuffledForIdx !== gramSessionIdx) {
      window._gramShuffledWords = words.map((w, i) => ({ w, i })).sort(() => 0.5 - Math.random());
      window._gramShuffledForIdx = gramSessionIdx;
    }
    arena.innerHTML = `
      ${headerBar}
      <div style="font-size:12.5px; color:var(--accent-soft); margin-bottom:8px;">Собери фразу: «${escapeHtml(item.tr)}»</div>
      <div class="builder-slots">
        ${gramBuilderPicked.length ? gramBuilderPicked.map((wIdx, pos) => `<span class="word-chip" onclick="gramBuilderPicked.splice(${pos},1); renderGramArena();">${escapeHtml(words[wIdx])}</span>`).join("") : `<span style="font-size:11px; color:var(--text-muted);">Нажимай на слова ниже...</span>`}
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
        ${window._gramShuffledWords.map(obj => `<span class="word-chip ${gramBuilderPicked.includes(obj.i) ? 'used' : ''}" onclick="gramBuilderPicked.push(${obj.i}); renderGramArena();">${escapeHtml(obj.w)}</span>`).join("")}
      </div>
      ${gramCurAnswered === null ? `<button class="btn" onclick="submitGramBuilder('${escapeAttr(words.join(" "))}')">Проверить порядок слов</button>` : renderGramFeedbackBox(item, gramCurAnswered === true)}
    `;
    return;
  }

  if (gramGameMode === "match") {
    const allPairs = topicList.flatMap(t => t.pairs || []);
    const pairs = allPairs.slice(0, 5).length ? allPairs.slice(0, 5) : [["I", "am"], ["She", "is"], ["They", "are"]];
    if (!gramMatchState) {
      gramMatchState = {
        left: pairs.map((p, i) => ({ id: i, txt: p[0] })).sort(() => 0.5 - Math.random()),
        right: pairs.map((p, i) => ({ id: i, txt: p[1] })).sort(() => 0.5 - Math.random()),
        pickedLeft: null, solved: []
      };
    }
    const ms = gramMatchState;
    arena.innerHTML = `
      ${headerBar}
      <div style="font-size:12px; color:var(--text-muted); margin-bottom:6px;">Соедини левую и правую части правила</div>
      <div class="match-grid">
        <div>${ms.left.map(x => `<div class="match-tile ${ms.solved.includes(x.id) ? 'solved' : (ms.pickedLeft === x.id ? 'picked' : '')}" onclick="gramMatchState.pickedLeft=${x.id}; renderGramArena();">${escapeHtml(x.txt)}</div>`).join("")}</div>
        <div>${ms.right.map(x => `<div class="match-tile ${ms.solved.includes(x.id) ? 'solved' : ''}" onclick="handleGramMatchRight(${x.id})">${escapeHtml(x.txt)}</div>`).join("")}</div>
      </div>
    `;
    return;
  }

  if (gramGameMode === "error") {
    const broken = item.q.replace("___", item.wrongWord || item.opts[(item.ans + 1) % item.opts.length]);
    const tokens = broken.split(/\s+/);
    arena.innerHTML = `
      ${headerBar}
      <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">Выберите слово с грамматической ошибкой:</div>
      <div class="sub-card" style="line-height:2;">
        ${tokens.map((tok, idx) => `<span class="err-word ${gramErrorPickedIdx === idx ? 'picked' : ''}" onclick="submitGramError(${idx}, '${escapeAttr(tok)}', '${escapeAttr(item.wrongWord || "")}')">${escapeHtml(tok)}</span>`).join(" ")}
      </div>
      ${gramCurAnswered !== null ? renderGramFeedbackBox(item, gramCurAnswered === true) : ""}
    `;
  }
}

function renderGramFeedbackBox(item, isRight) {
  if (gramCurAnswered === null) return "";
  return `
    <div class="sub-card" style="margin-top:8px; font-size:12.5px;">
      <div style="font-weight:700; color:${isRight ? 'var(--success)' : 'var(--danger)'}; margin-bottom:3px;">
        ${isRight ? 'Верно!' : 'Ошибка.'} Перевод: «${escapeHtml(item.tr)}»
      </div>
      <div style="color:var(--text-muted);">${escapeHtml(item.exp)}</div>
    </div>
    <button class="btn btn-sm" style="width:100%; margin-top:6px;" onclick="advanceGramQuestion()">Следующее задание →</button>
  `;
}

function recordGramPoint() {
  gramSessionScore++;
  const curItem = gramSessionQueue[gramSessionIdx];
  const tid = (curItem && curItem._topicId) || activeGramTopicId;
  if (tid && tid !== "__mixed__") {
    state.gramProgress[tid] = (state.gramProgress[tid] || 0) + 1;
  }
  saveState();
}

function submitGramChoice(idx) {
  if (gramCurAnswered !== null) return;
  const item = gramSessionQueue[gramSessionIdx];
  gramCurAnswered = idx;
  if (idx === item.ans) recordGramPoint();
  renderGramArena();
}

function submitGramType() {
  const item = gramSessionQueue[gramSessionIdx];
  const val = (document.getElementById("gram-type-inp").value || "").trim().toLowerCase();
  const right = item.opts[item.ans].trim().toLowerCase();
  gramCurAnswered = (val === right);
  if (gramCurAnswered) recordGramPoint();
  renderGramArena();
}

function submitGramBuilder(expected) {
  const item = gramSessionQueue[gramSessionIdx];
  const fullSentence = item.q.replace("___", item.opts[item.ans]);
  const words = fullSentence.replace(/[?.!,]/g, "").split(/\s+/).filter(Boolean);
  const built = gramBuilderPicked.map(i => words[i]).join(" ");
  gramCurAnswered = (built.toLowerCase() === expected.toLowerCase());
  if (gramCurAnswered) recordGramPoint();
  renderGramArena();
}

function handleGramMatchRight(rightId) {
  if (!gramMatchState || gramMatchState.pickedLeft === null) return;
  if (gramMatchState.pickedLeft === rightId) {
    gramMatchState.solved.push(rightId);
    gramMatchState.pickedLeft = null;
    if (gramMatchState.solved.length >= gramMatchState.left.length) {
      recordGramPoint();
      gramMatchState = null;
      gramSessionIdx++;
    }
  } else {
    gramMatchState.pickedLeft = null;
    haptic(25);
  }
  renderGramArena();
}

function submitGramError(idx, pickedTok, wrongTarget) {
  if (gramCurAnswered !== null) return;
  gramErrorPickedIdx = idx;
  const cleanPicked = pickedTok.replace(/[?.!,]/g, "").toLowerCase();
  const cleanTarget = wrongTarget.replace(/[?.!,]/g, "").toLowerCase();
  gramCurAnswered = cleanPicked.includes(cleanTarget) || cleanTarget.includes(cleanPicked);
  if (gramCurAnswered) recordGramPoint();
  renderGramArena();
}

function advanceGramQuestion() {
  gramSessionIdx++;
  gramCurAnswered = null;
  gramBuilderPicked = [];
  gramErrorPickedIdx = null;
  renderGramArena();
}

// ==================== 14. VUZ, RUSSIAN VOCAB & BOOKS LIST ====================
let showAllVuz = false;
function toggleShowAllVuz() {
  showAllVuz = !showAllVuz;
  renderVuz();
}

function renderVuz() {
  const _openVuzIds = new Set();
  document.querySelectorAll('[id^="vuz-card-"].open').forEach(el => _openVuzIds.add(el.id));
  const openCount = state.vuz.filter(v => !v.done).length;
  document.getElementById("vuz-counter").textContent = openCount;

  const withDl = state.vuz.filter(v => !v.done && v.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const bannerBox = document.getElementById("vuz-nearest-banner");
  if (bannerBox) {
    if (withDl.length) {
      const top = withDl[0];
      const rem = diffDaysStr(todayStr(), top.deadline);
      const subsTotal = (top.subtasks || []).length;
      const subsDone = (top.subtasks || []).filter(s => s.done).length;
      const pct = subsTotal ? Math.round((subsDone / subsTotal) * 100) : 0;
      bannerBox.innerHTML = `
        <div class="sub-card quest-priority-card" style="margin-bottom:10px; cursor:pointer;" onclick="toggleVuzDrawer(${top.id})">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="font-size:13px;">⏰ Ближайший дедлайн: ${escapeHtml(top.title)}</strong>
            <span class="tag-pill ${rem <= 3 ? 'tag-warn' : ''}">${rem >= 0 ? `осталось ${rem} дн.` : `просрочено ${Math.abs(rem)} дн.`}</span>
          </div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Срок: ${top.deadline}${subsTotal ? ` · Сдано этапов: ${subsDone}/${subsTotal}` : ""}</div>
          ${subsTotal ? `<div class="bar-track" style="height:5px; margin-top:6px;"><div class="bar-fill" style="width:${pct}%;"></div></div>` : ""}
        </div>
      `;
    } else {
      bannerBox.innerHTML = "";
    }
  }

  const sorted = [...state.vuz].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
    if (a.deadline && !b.deadline) return -1;
    if (!a.deadline && b.deadline) return 1;
    return a.id - b.id;
  });
  const visible = showAllVuz ? sorted : sorted.slice(0, 4);
  const btnAll = document.getElementById("btn-toggle-vuz-all");
  if (btnAll) {
    btnAll.style.display = sorted.length > 4 ? "inline-flex" : "none";
    btnAll.textContent = showAllVuz ? "Свернуть до 4 приоритетных" : `Показать все предметы (${sorted.length})`;
  }

  document.getElementById("vuz-list").innerHTML = visible.map(v => `
    <div class="sub-card" id="vuz-card-${v.id}">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="display:flex; align-items:center; gap:9px; flex:1; min-width:0; cursor:pointer;" onclick="toggleVuzDrawer(${v.id})">
          <div class="chk ${v.done ? 'done' : ''}" onclick="event.stopPropagation(); toggleVuzDone(${v.id})">${v.done ? '✓' : ''}</div>
          <div style="min-width:0;">
            <div style="font-weight:700; font-size:13px; ${v.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(v.title)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${v.tutor ? escapeHtml(v.tutor) : ""}${v.deadline ? ` · до ${v.deadline}` : ""}</div>
          </div>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="editVuzItem(${v.id})" title="Редактировать">✎</button>
          <button class="mini-icon" onclick="deleteVuzItem(${v.id})" title="Удалить">✕</button>
        </div>
      </div>
      <div class="drawer-body">
        <label class="label">Примечания преподавателю, требования, задолженности</label>
        <textarea class="textarea" style="min-height:56px;" onchange="saveVuzNotes(${v.id}, this.value)" placeholder="Заметки по предмету...">${escapeHtml(v.notes || "")}</textarea>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span class="label" style="margin:0;">Лабы / этапы сдачи</span>
          <button class="btn btn-ghost btn-pill" onclick="addVuzSubtask(${v.id})">+ Этап</button>
        </div>
        ${(v.subtasks || []).map((st, idx) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; padding:4px 0; font-size:12px; border-bottom:1px solid var(--border-color);">
            <label style="display:flex; align-items:center; gap:7px; flex:1; cursor:pointer; min-width:0;">
              <input type="checkbox" ${st.done ? 'checked' : ''} onchange="toggleVuzSubtask(${v.id}, ${idx})">
              <span style="${st.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(st.name)}${st.dueDate ? ` <small style="color:var(--text-muted);">(${st.dueDate.slice(5)})</small>` : ""}</span>
            </label>
            <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="pushVuzSubtaskToToday(${v.id}, ${idx})">В план</button>
            <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteVuzSubtask(${v.id}, ${idx})" title="Удалить лабу">✕</button>
          </div>
        `).join("")}
      </div>
    </div>
  `).join("");
  if (typeof window.enhanceVuzNotesUI === "function") window.enhanceVuzNotesUI(_openVuzIds);
}

function toggleVuzDrawer(id) {
  const el = document.getElementById("vuz-card-" + id);
  if (el) el.classList.toggle("open");
}

function toggleVuzDone(id) {
  const v = state.vuz.find(x => x.id === id);
  if (!v) return;
  v.done = !v.done;
  if (v.done) earnAction(50, `Закрыт предмет: ${v.title}`, { habitId: 315 });
  else { saveState(); renderVuz(); }
}

function saveVuzNotes(id, val) {
  const v = state.vuz.find(x => x.id === id);
  if (v) { v.notes = val; saveState(); }
}

async function addVuzSubtask(id) {
  const v = state.vuz.find(x => x.id === id);
  if (!v) return;
  const name = await uiPrompt("Название лабораторной или этапа:");
  if (!name || !name.trim()) return;
  const dueDate = await uiPrompt("Срок выполнения (ГГГГ-ММ-ДД, пусто — без даты):", "") || "";
  if (!v.subtasks) v.subtasks = [];
  v.subtasks.push({ name: name.trim(), done: false, dueDate: dueDate.trim() });
  if (dueDate.trim()) {
    state.tasks.push({
      id: Date.now() + Math.random(),
      name: `${v.title}: ${name.trim()}`,
      pts: 8, done: false, date: dueDate.trim(), time: "", highEnergy: false, postpones: 0,
      vuzLink: { subjId: id, sIdx: v.subtasks.length - 1 }
    });
  }
  saveState(); renderVuz(); renderToday();
  const card = document.getElementById("vuz-card-" + id);
  if (card) card.classList.add("open");
}

function deleteVuzSubtask(id, idx) {
  const v = state.vuz.find(x => x.id === id);
  if (!v || !v.subtasks) return;
  v.subtasks.splice(idx, 1);
  state.tasks = state.tasks.filter(t => !(t.vuzLink && t.vuzLink.subjId === id && t.vuzLink.sIdx === idx));
  state.tasks.forEach(t => {
    if (t.vuzLink && t.vuzLink.subjId === id && t.vuzLink.sIdx > idx) t.vuzLink.sIdx -= 1;
  });
  saveState(); renderVuz(); renderToday();
  const card = document.getElementById("vuz-card-" + id);
  if (card) card.classList.add("open");
}

function toggleVuzSubtask(id, idx) {
  const v = state.vuz.find(x => x.id === id);
  if (!v || !v.subtasks[idx]) return;
  v.subtasks[idx].done = !v.subtasks[idx].done;
  if (v.subtasks[idx].done) earnAction(8, `Лаба: ${v.subtasks[idx].name}`, { habitId: 311, vuzLink: { subjId: id, sIdx: idx } });
  else { saveState(); renderVuz(); }
}

function pushVuzSubtaskToToday(id, idx) {
  const v = state.vuz.find(x => x.id === id);
  if (!v || !v.subtasks[idx]) return;
  openTaskModal(null, `${v.title}: ${v.subtasks[idx].name}`, 8, { vuzLink: { subjId: id, sIdx: idx } });
}

function editVuzItem(id) {
  const v = state.vuz.find(x => x.id === id);
  if (!v) return;
  document.getElementById("vz-modal-title").textContent = "Редактировать предмет";
  document.getElementById("vz-edit-id").value = v.id;
  document.getElementById("vz-title").value = v.title;
  document.getElementById("vz-tutor").value = v.tutor || "";
  document.getElementById("vz-deadline").value = v.deadline || "";
  document.getElementById("vz-notes").value = v.notes || "";
  openModal("modal-vuz");
}

function addVuzItem() {
  const editId = document.getElementById("vz-edit-id").value;
  const title = document.getElementById("vz-title").value.trim();
  if (!title) return;
  const tutor = document.getElementById("vz-tutor").value.trim();
  const deadline = document.getElementById("vz-deadline").value;
  const notes = document.getElementById("vz-notes").value.trim();
  if (editId) {
    const item = state.vuz.find(x => String(x.id) === String(editId));
    if (item) Object.assign(item, { title, tutor, deadline, notes });
  } else {
    state.vuz.push({ id: Date.now(), title, tutor, deadline, notes, done: false, subtasks: [] });
  }
  document.getElementById("vz-modal-title").textContent = "Добавить предмет в Вуз";
  document.getElementById("vz-edit-id").value = "";
  document.getElementById("vz-title").value = "";
  document.getElementById("vz-tutor").value = "";
  document.getElementById("vz-deadline").value = "";
  document.getElementById("vz-notes").value = "";
  saveState(); closeModal("modal-vuz"); renderVuz();
}

async function deleteVuzItem(id) {
  if (!await uiConfirm("Удалить предмет?")) return;
  state.vuz = state.vuz.filter(x => x.id !== id);
  saveState(); renderVuz();
}

// Russian Erudition Dictionary
let ruCardMode = false;
let ruCurIdx = 0;

function toggleRuCardMode() {
  ruCardMode = !ruCardMode;
  const panel = document.getElementById("ru-cards-panel");
  panel.style.display = ruCardMode ? "block" : "none";
  if (ruCardMode && state.ruVocab.length) {
    ruCurIdx = Math.floor(Math.random() * state.ruVocab.length);
    renderRuCard();
  }
}

function revealRuCard() { document.getElementById("ru-back").style.opacity = "1"; }
async function lookupRussianWord() {
  const word = (document.getElementById("ru-word-input")?.value || "").trim();
  if (!word) return showToast("Введите слово для поиска");
  const btn = document.getElementById("btn-lookup-word");
  if (btn) { btn.disabled = true; btn.textContent = "Поиск..."; }
  try {
    const res = typeof fetchRussianWordDefinition === "function" ? await fetchRussianWordDefinition(word) : null;
    if (res && res.text) {
      document.getElementById("ru-def-input").value = res.text;
    } else {
      showToast("Толкование не найдено — введите вручную");
    }
  } catch (e) {
    showToast("Нет сети — введите значение вручную");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Найти"; }
  }
}

function saveRussianWord() {
  const w = document.getElementById("ru-word-input").value.trim();
  const d = document.getElementById("ru-def-input").value.trim();
  if (!w || !d) return uiAlert("Заполни слово и его значение.");
  state.ruVocab.unshift({ id: Date.now(), w, d });
  document.getElementById("ru-word-input").value = "";
  document.getElementById("ru-def-input").value = "";
  saveState(); renderRuVocabList();
  showToast("Слово добавлено в словарь");
}

function renderRuVocabList() {
  const q = (document.getElementById("ru-search-filter").value || "").toLowerCase();
  const filtered = state.ruVocab.filter(x => !q || x.w.toLowerCase().includes(q) || x.d.toLowerCase().includes(q));
  document.getElementById("ru-vocab-count").textContent = state.ruVocab.length;
  document.getElementById("ru-vocab-list").innerHTML = filtered.map(x => `
    <div class="sub-card">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div>
          <strong style="color:var(--accent-soft); font-size:13.5px;">${escapeHtml(x.w)}</strong>
          <div style="font-size:12px; color:var(--text-primary); margin-top:3px;">${escapeHtml(x.d)}</div>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="editRussianWord(${x.id})">✎</button>
          <button class="mini-icon" onclick="deleteRussianWord(${x.id})">✕</button>
        </div>
      </div>
    </div>
  `).join("");
}

async function editRussianWord(id) {
  const item = state.ruVocab.find(x => x.id === id);
  if (!item) return;
  const nw = await uiPrompt("Слово:", item.w);
  if (nw && nw.trim()) item.w = nw.trim();
  const nd = await uiPrompt("Значение:", item.d);
  if (nd && nd.trim()) item.d = nd.trim();
  saveState(); renderRuVocabList();
}

function deleteRussianWord(id) {
  state.ruVocab = state.ruVocab.filter(x => x.id !== id);
  saveState(); renderRuVocabList();
}

// Books List
let activeBookShelf = "study";
function switchBookShelf(sh) {
  activeBookShelf = sh;
  document.getElementById("bk-tab-study").classList.toggle("active", sh === "study");
  document.getElementById("bk-tab-pleasure").classList.toggle("active", sh === "pleasure");
  renderBooks();
  renderMoviesList();
}

function addBookToToday(id) {
  const b = state.books.find(x => x.id === id);
  if (!b) return;
  state.tasks.push({ id: Date.now(), name: `Почитать: ${b.title}`, pts: 3, done: false, date: todayStr(), time: "", highEnergy: false, postpones: 0 });
  saveState(); renderToday();
  showToast("Книга добавлена в план на сегодня");
}

function openBookModal(editId = null) {
  document.getElementById("bk-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-bk");
  if (editId) {
    const b = state.books.find(x => x.id === editId);
    if (!b) return;
    document.getElementById("bk-modal-title").textContent = "Редактировать книгу";
    document.getElementById("bk-shelf").value = b.shelf;
    document.getElementById("bk-title").value = b.title;
    document.getElementById("bk-note").value = b.note || "";
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("bk-modal-title").textContent = "Добавить книгу";
    document.getElementById("bk-shelf").value = activeBookShelf;
    document.getElementById("bk-title").value = "";
    document.getElementById("bk-note").value = "";
    delBtn.style.display = "none";
  }
  openModal("modal-book");
  const fileInp = document.getElementById("bk-file-input");
  if (fileInp) fileInp.value = "";
  const fileLbl = document.getElementById("bk-file-label");
  if (fileLbl) {
    const existing = editId ? (state.books || []).find(x => String(x.id) === String(editId)) : null;
    const hasFile = existing && existing.readerBookId && (state.readerBooks || []).some(rb => String(rb.id) === String(existing.readerBookId));
    fileLbl.textContent = hasFile ? "Файл прикреплён (нажмите, чтобы заменить)" : "+ Выбрать файл (FB2, EPUB, DOCX, RTF, TXT, PDF)";
  }
}

function deleteBookFromModal() {
  const editId = document.getElementById("bk-edit-id").value;
  state.books = state.books.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-book"); renderBooks();
}

// --- Подборка фильмов, пакетный импорт и прикрепление файлов книг ---
(function() {
  // ---------- 3. CURATED MOVIE RECOMMENDATIONS BY GENRE + RUSSIAN CINEMA ----------
  let activeMoviesSubTab = "list";
  let activeMovieRecGenre = "Все";
  const MV_GENRES = ["Все", "Драма", "Комедия", "Триллер", "Фантастика", "Криминал", "Детектив", "Приключения", "Боевик", "Анимация", "Мелодрама", "Военный", "Биография", "Фэнтези", "Ужасы", "Авторское"];

  window.switchMoviesSubTab = function(tab) {
    activeMoviesSubTab = tab;
    const tList = document.getElementById("mv-tab-list");
    const tRecs = document.getElementById("mv-tab-recs");
    const pList = document.getElementById("mv-pane-list");
    const pRecs = document.getElementById("mv-pane-recs");
    if (tList) tList.classList.toggle("active", tab === "list");
    if (tRecs) tRecs.classList.toggle("active", tab === "recs");
    if (pList) pList.style.display = tab === "list" ? "block" : "none";
    if (pRecs) pRecs.style.display = tab === "recs" ? "block" : "none";
    if (tab === "recs") renderMovieRecs();
    else renderMoviesList();
  };

  window.setMovieRecGenre = function(g) {
    activeMovieRecGenre = g;
    renderMovieRecs();
  };

  window.renderMovieRecs = function() {
    const pillsBox = document.getElementById("mv-rec-genre-pills");
    const listBox = document.getElementById("mv-recs-list");
    if (!pillsBox || !listBox) return;

    pillsBox.innerHTML = MV_GENRES.map(g => `
      <button class="seg-pill ${activeMovieRecGenre === g ? "active" : ""}" onclick="setMovieRecGenre('${g}')">${g}</button>
    `).join("");

    const ruOnly = !!document.getElementById("mv-rec-ru-only")?.checked;
    const q = (document.getElementById("mv-rec-search")?.value || "").trim().toLowerCase();
    const dismissed = new Set(Array.isArray(state.dismissedMovieRecs) ? state.dismissedMovieRecs : []);
    const existingTitles = new Set((state.movies || []).map(m => (m.title || "").trim().toLowerCase()));

    const filtered = CURATED_MOVIES.filter(m => {
      if (dismissed.has(m.id)) return false;
      if (existingTitles.has(m.title.toLowerCase())) return false;
      if (ruOnly && !m.ru) return false;
      if (!ruOnly && m.ru && activeMovieRecGenre !== "Авторское" && !q) return false;
      if (activeMovieRecGenre !== "Все" && !m.genres.includes(activeMovieRecGenre)) return false;
      if (q && !m.title.toLowerCase().includes(q) && !m.desc.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!filtered.length) {
      listBox.innerHTML = `
        <div class="sub-card" style="text-align:center; padding:16px; color:var(--text-muted); font-size:12px;">
          По выбранному фильтру рекомендаций больше нет.
          ${dismissed.size ? `<div style="margin-top:8px;"><button class="btn btn-ghost btn-pill" onclick="resetDismissedMovieRecs()">Вернуть скрытые (${dismissed.size})</button></div>` : ""}
        </div>`;
      return;
    }

    listBox.innerHTML = filtered.map(m => `
      <div class="sub-card" style="margin-bottom:8px;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:4px;">
          <div style="font-weight:800; font-size:13.5px;">${escapeHtml(m.title)} <span style="font-weight:600; color:var(--text-muted); font-size:11.5px;">(${m.year})</span></div>
          <span class="tag-pill" style="flex-shrink:0; font-weight:700;">${m.age}</span>
        </div>
        <div style="display:flex; gap:4px; flex-wrap:wrap; margin-bottom:5px;">
          ${m.ru ? `<span class="tag-pill tag-green">Русское кино</span>` : ""}
          ${m.genres.map(g => `<span class="tag-pill">${g}</span>`).join("")}
        </div>
        <div style="font-size:11.5px; color:var(--text-muted); line-height:1.4; margin-bottom:8px;">${escapeHtml(m.desc)}</div>
        <div style="display:grid; grid-template-columns:1fr 1fr auto; gap:6px;">
          <button class="btn btn-sm" style="width:100%;" onclick="actOnMovieRec('${m.id}', 'want')">Хочу посмотреть</button>
          <button class="btn btn-ghost btn-sm" style="width:100%;" onclick="actOnMovieRec('${m.id}', 'watched')">Посмотрела</button>
          <button class="btn btn-danger btn-sm" onclick="actOnMovieRec('${m.id}', 'dismiss')" title="Скрыть навсегда">Не нравится</button>
        </div>
      </div>
    `).join("") + (dismissed.size ? `
      <div style="text-align:center; margin-top:10px;">
        <button class="btn btn-ghost btn-pill" onclick="resetDismissedMovieRecs()">Вернуть скрытые рекомендации (${dismissed.size})</button>
      </div>` : "");
  };

  window.actOnMovieRec = function(recId, action) {
    const m = CURATED_MOVIES.find(x => x.id === recId);
    if (!m) return;
    if (action === "dismiss") {
      if (!Array.isArray(state.dismissedMovieRecs)) state.dismissedMovieRecs = [];
      if (!state.dismissedMovieRecs.includes(recId)) state.dismissedMovieRecs.push(recId);
      saveState();
      renderMovieRecs();
      showToast(`«${m.title}» скрыт из рекомендаций`);
      return;
    }
    if (!Array.isArray(state.movies)) state.movies = [];
    const watched = action === "watched";
    state.movies.unshift({
      id: Date.now() + Math.random(),
      title: m.title,
      year: String(m.year || ""),
      status: watched ? "watched" : "want",
      watched,
      age: m.age || "",
      genres: [...(m.genres || [])],
      ru: !!m.ru,
      rating: "",
      note: ""
    });
    if (!Array.isArray(state.dismissedMovieRecs)) state.dismissedMovieRecs = [];
    if (!state.dismissedMovieRecs.includes(recId)) state.dismissedMovieRecs.push(recId);
    saveState();
    renderMoviesList();
    renderMovieRecs();
    showToast(watched ? `«${m.title}» добавлен как просмотренный` : `«${m.title}» добавлен в список «Хочу посмотреть»`);
  };

  window.resetDismissedMovieRecs = function() {
    state.dismissedMovieRecs = [];
    saveState();
    renderMovieRecs();
    showToast("Скрытые рекомендации возвращены");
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
    if (!title) return uiAlert("Введите название фильма.");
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

  window.openMovieInBrowser = function(id) {
    const m = (state.movies || []).find(x => String(x.id) === String(id));
    if (!m || !m.title) return;
    const q = `${m.title}${m.year ? " " + m.year : ""} смотреть онлайн lordfilm`;
    const url = "https://www.google.com/search?q=" + encodeURIComponent(q);
    try {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  function renderOneMovieRow(m) {
    const statusLabels = { want: "В планах", watching: "Смотрю", watched: "Просмотрено" };
    const st = m.watched ? "watched" : (m.status || "want");
    return `
      <div class="task-row">
        <div class="task-left">
          <div class="chk ${m.watched ? 'done' : ''}" style="cursor:pointer;" onclick="toggleMovieWatched(${m.id})" title="Отметить просмотр">${m.watched ? '✓' : ''}</div>
          <div style="min-width:0; flex:1; cursor:pointer;" onclick="openMovieInBrowser(${m.id})" title="Найти и смотреть в браузере">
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
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">По выбранному фильтру фильмов нет. Нажмите «+ Фильм» или загляни в «Рекомендации».</div>`;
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


  // ---------- 1. MOVIES: FLOAT-SAFE TOGGLE & DELETE ----------
  window.toggleMovieWatched = function(id) {
    const m = (state.movies || []).find(x => String(x.id) === String(id));
    if (m) {
      m.watched = !m.watched;
      m.status = m.watched ? "watched" : "want";
      saveState();
      renderMoviesList();
    }
  };
  window.deleteMovie = function(id) {
    SyncPolicy.noteDeleted(state, "movies", id);
    state.movies = (state.movies || []).filter(x => String(x.id) !== String(id));
    saveState();
    renderMoviesList();
  };

  // (v10 sec 2 removed — replaced by NativeStepPlugin)


  // ---------- 3. BOOKS LIST: ATTACH FILE DIRECTLY -> LIBRARY WITH USER'S TITLE ----------
  async function parseBookFileToChapters(file, customTitle) {
    if (typeof window.parseAnyBookFileV208 === "function") {
      const parsed = await window.parseAnyBookFileV208(file);
      if (parsed && Array.isArray(parsed.chapters) && parsed.chapters.length) {
        return parsed.chapters;
      }
    }
    const fname = file.name;
    const low = fname.toLowerCase();
    const baseTitle = customTitle || fname.replace(/\.(fb2\.zip|fb2|zip|epub|docx|rtf|txt|pdf|md|html)$/i, "");
    let chapters = [];
    if (low.endsWith(".fb2")) {
      const txt = await file.text();
      const parsed = parseFb2XmlToChapters(txt, baseTitle);
      chapters = parsed.chapters;
    } else if (low.endsWith(".zip") || low.endsWith(".epub") || low.endsWith(".docx")) {
      const buf = await file.arrayBuffer();
      const entries = await extractZipEntries(buf);
      if (low.endsWith(".docx")) {
        const docXml = entries.find(e => e.name.endsWith("word/document.xml"));
        if (docXml) {
          const xml = new TextDecoder("utf-8").decode(docXml.buffer);
          const doc = new DOMParser().parseFromString(xml, "text/xml");
          const paras = [...doc.querySelectorAll("p")].map(p => p.textContent.trim()).filter(Boolean).join("\n\n");
          chapters = splitPlainTextToChapters(paras);
        }
      } else if (low.endsWith(".epub")) {
        const htmlEntries = entries.filter(e => /\.(xhtml|html|htm)$/i.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
        chapters = htmlEntries.map((ent, idx) => {
          const hStr = new TextDecoder("utf-8").decode(ent.buffer);
          const doc = new DOMParser().parseFromString(hStr, "text/html");
          const hTitle = (doc.querySelector("h1,h2,title")?.textContent || `Глава ${idx + 1}`).trim();
          const bodyTxt = (doc.body?.innerText || doc.body?.textContent || "").trim();
          return { title: hTitle.slice(0, 60), text: bodyTxt, charOffset: 0 };
        }).filter(c => c.text.length > 40);
      } else {
        const fb2Ent = entries.find(e => e.name.toLowerCase().endsWith(".fb2"));
        if (fb2Ent) {
          const xml = new TextDecoder("utf-8").decode(fb2Ent.buffer);
          const parsed = parseFb2XmlToChapters(xml, baseTitle);
          chapters = parsed.chapters;
        }
      }
    } else if (low.endsWith(".rtf")) {
      const rtfRaw = await file.text();
      chapters = splitPlainTextToChapters(decodeRtfText(rtfRaw));
    } else if (low.endsWith(".pdf")) {
      const buf = await file.arrayBuffer();
      chapters = splitPlainTextToChapters(extractPdfTextBasic(buf));
    } else {
      const txt = await file.text();
      chapters = splitPlainTextToChapters(txt);
    }
    if (!chapters.length) chapters = [{ title: "Текст", text: "Не удалось извлечь текст из файла.", charOffset: 0 }];
    return chapters;
  }

  window.onBookModalFileSelected = function(input) {
    const file = input.files && input.files[0];
    const lbl = document.getElementById("bk-file-label");
    if (lbl) lbl.textContent = file ? `Выбран: ${file.name}` : "+ Выбрать файл (FB2, EPUB, DOCX, RTF, TXT, PDF)";
    const titleEl = document.getElementById("bk-title");
    if (file && titleEl && !titleEl.value.trim()) {
      titleEl.value = file.name.replace(/\.(fb2\.zip|fb2|zip|epub|docx|rtf|txt|pdf|md|html)$/i, "");
    }
  };



  window.saveBook = async function() {
    const editId = document.getElementById("bk-edit-id").value;
    const shelf = document.getElementById("bk-shelf").value;
    const title = document.getElementById("bk-title").value.trim();
    const note = document.getElementById("bk-note").value.trim();
    const fileInput = document.getElementById("bk-file-input");
    const file = fileInput && fileInput.files && fileInput.files[0];
    if (!title) return uiAlert("Введите название книги.");

    let bookObj = null;
    if (editId) {
      bookObj = state.books.find(x => String(x.id) === String(editId));
      if (bookObj) Object.assign(bookObj, { shelf, title, note });
    } else {
      bookObj = { id: Date.now(), shelf, title, note };
      state.books.unshift(bookObj);
    }

    if (file && bookObj) {
      try {
        const chapters = await parseBookFileToChapters(file, title);
        if (!Array.isArray(state.readerBooks)) state.readerBooks = [];
        const existingRb = bookObj.readerBookId
          ? state.readerBooks.find(rb => String(rb.id) === String(bookObj.readerBookId))
          : null;
        if (existingRb) {
          existingRb.title = title;
          existingRb.chapters = chapters;
          existingRb.lastChapterIdx = 0;
        } else {
          const rb = {
            id: Date.now() + 1,
            title,
            folderId: "unread",
            isRead: false,
            lastChapterIdx: 0,
            chapters,
            quotes: []
          };
          state.readerBooks.unshift(rb);
          bookObj.readerBookId = rb.id;
        }
        showToast(`Книга «${title}» добавлена в Библиотеку (${chapters.length} гл.)`);
      } catch (e) {
        uiAlert("Не удалось разобрать прикреплённый файл. Попробуй FB2, EPUB, DOCX или TXT.");
      }
    } else if (bookObj && bookObj.readerBookId) {
      const rb = (state.readerBooks || []).find(r => String(r.id) === String(bookObj.readerBookId));
      if (rb) rb.title = title;
    }

    if (fileInput) fileInput.value = "";
    saveState();
    closeModal("modal-book");
    renderBooks();
    if (typeof renderReaderLibrary === "function") renderReaderLibrary();
  };

  window.openLinkedReaderBook = function(readerBookId) {
    const rb = (state.readerBooks || []).find(r => String(r.id) === String(readerBookId));
    if (!rb) return uiAlert("Файл книги не найден в Библиотеке.");
    if (typeof switchStudyTab === "function") switchStudyTab("reader");
    openReaderBookDetail(rb.id);
  };

  window.renderBooks = function() {
    const list = (state.books || []).filter(b => b.shelf === activeBookShelf);
    const box = document.getElementById("books-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">На этой полке книг нет. Нажмите «+ Книга», можно сразу прикрепить файл.</div>`;
      return;
    }
    box.innerHTML = list.map(b => {
      const hasFile = b.readerBookId && (state.readerBooks || []).some(rb => String(rb.id) === String(b.readerBookId));
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:13px;">${escapeHtml(b.title)} ${hasFile ? '<span class="tag-pill tag-green">Файл</span>' : ''}</div>
            ${b.note ? `<div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${escapeHtml(b.note)}</div>` : ""}
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            ${hasFile ? `<button class="btn btn-pill" onclick="openLinkedReaderBook(${b.readerBookId})">Читать</button>` : ""}
            <button class="btn btn-ghost btn-pill" onclick="addBookToToday(${b.id})">В план</button>
            <button class="mini-icon" onclick="openBookModal(${b.id})">✎</button>
          </div>
        </div>`;
    }).join("");
  };

})();

// ==================== 15. EMBEDDED + FULLSCREEN READER (SELECTION -> DICT / BOOK NOTES, CUSTOM TIMER, PASTE TEXT) ====================
let readerPageCharLen = 1350;

function hideReaderFsTopbar() {
  const tb = document.getElementById("rdr-fs-topbar");
  if (tb) tb.classList.remove("show");
}

function toggleReaderFsTopbar() {
  const tb = document.getElementById("rdr-fs-topbar");
  if (tb) tb.classList.toggle("show");
}

function toggleReaderFullscreen() {
  const box = document.getElementById("reader-workspace-box");
  if (!box) return;
  const nowFs = box.classList.toggle("is-fullscreen");
  box.classList.toggle("scroll-mode", readerFlowMode === "scroll");
  hideReaderFsTopbar();
  hideReaderSelectionBar();
  applyActiveReaderTheme();
  if (activeReaderBookId && document.getElementById("rdr-screen-read").style.display !== "none") {
    requestAnimationFrame(() => renderReaderActiveChapter());
  }
}

function showReaderScreen(screen) {
  pauseReaderTimer();
  hideReaderSelectionBar();
  document.getElementById("rdr-screen-library").style.display = screen === "library" ? "block" : "none";
  document.getElementById("rdr-screen-book").style.display = screen === "book" ? "block" : "none";
  document.getElementById("rdr-screen-read").style.display = screen === "read" ? "flex" : "none";
  if (screen === "library") renderReaderLibrary();
  else if (screen === "book") renderReaderBookDetail();
  else if (screen === "read") {
    if (typeof window.restoreReaderTimerFromState === "function") window.restoreReaderTimerFromState();
    renderReaderActiveChapter();
  }
}

async function createReaderFolder() {
  const name = await uiPrompt("Название новой папки в библиотеке:");
  if (!name || !name.trim()) return;
  const id = "f_" + Date.now();
  state.readerFolders.push({ id, name: name.trim(), system: false });
  activeReaderFolder = id;
  saveState(); renderReaderLibrary();
}

function renderReaderLibrary() {
  if (typeof window.ensureReaderCategoryFolders === "function") window.ensureReaderCategoryFolders();
  const pillsBox = document.getElementById("rdr-folder-pills");
  pillsBox.innerHTML = state.readerFolders.map(f => {
    const cnt = f.id === "read"
      ? state.readerBooks.filter(b => b.isRead).length
      : f.id === "unread"
        ? state.readerBooks.filter(b => !b.isRead).length
        : state.readerBooks.filter(b => b.folderId === f.id).length;
    return `<button class="seg-pill ${activeReaderFolder === f.id ? 'active' : ''}" onclick="activeReaderFolder='${f.id}'; renderReaderLibrary();">${escapeHtml(f.name)} (${cnt})</button>`;
  }).join("");

  let books = [];
  if (activeReaderFolder === "read") books = state.readerBooks.filter(b => b.isRead);
  else if (activeReaderFolder === "unread") books = state.readerBooks.filter(b => !b.isRead);
  else books = state.readerBooks.filter(b => b.folderId === activeReaderFolder);

  const grid = document.getElementById("rdr-books-grid");
  if (!books.length) {
    grid.innerHTML = `<div class="sub-card" style="text-align:center; padding:22px; color:var(--text-muted); font-size:12.5px;">На этой полке пока нет книг. Загрузите файл (.fb2, .epub, .docx, .rtf, .txt, .pdf) или вставьте текст из буфера.</div>`;
    return;
  }

  grid.innerHTML = books.map(b => {
    const pct = calcBookOverallPct(b);
    return `
      <div class="sub-card" style="cursor:pointer;" onclick="openReaderBookDetail(${b.id})">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:800; font-size:14px;">${escapeHtml(b.title)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Глав: ${b.chapters.length} · Прочитано: ${pct}% ${b.isRead ? "· ✓ Прочитано" : ""}</div>
          </div>
          <span class="tag-pill">${pct}%</span>
        </div>
        <div class="bar-track" style="margin-top:8px;"><div class="bar-fill" style="width:${pct}%;"></div></div>
      </div>
    `;
  }).join("");
  if (typeof window.enhanceReaderLibraryForeignUI === "function") window.enhanceReaderLibraryForeignUI();
}

function calcBookOverallPct(book) {
  if (!book || !book.chapters || !book.chapters.length) return 0;
  let totalChars = 0, readChars = 0;
  book.chapters.forEach(ch => {
    const len = Math.max(1, (ch.text || "").length);
    totalChars += len;
    readChars += Math.min(len, ch.charOffset || 0);
  });
  return totalChars ? Math.min(100, Math.round((readChars / totalChars) * 100)) : 0;
}

function openReaderBookDetail(bookId) {
  activeReaderBookId = bookId;
  showReaderScreen("book");
}

function renderReaderBookDetail() {
  if (typeof window.ensureReaderCategoryFolders === "function") window.ensureReaderCategoryFolders();
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return showReaderScreen("library");
  const pct = calcBookOverallPct(b);
  document.getElementById("rdr-bk-detail-title").textContent = b.title;
  document.getElementById("rdr-bk-detail-meta").textContent = `Общий прогресс: ${pct}% · Глав: ${b.chapters.length}`;
  document.getElementById("rdr-bk-detail-bar").style.width = pct + "%";
  document.getElementById("btn-bk-toggle-read").textContent = b.isRead ? "В непрочитанное" : "Отметить прочитанным";

  const fSel = document.getElementById("rdr-bk-folder-select");
  fSel.innerHTML = `<option value="unread">Полка: Общая</option>` + state.readerFolders.filter(f => !f.system).map(f => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join("");
  fSel.value = b.folderId || "unread";

  document.getElementById("rdr-ch-cnt").textContent = b.chapters.length;
  document.getElementById("rdr-qt-cnt").textContent = (b.quotes || []).length;

  document.getElementById("rdr-chapters-list").innerHTML = b.chapters.map((ch, idx) => {
    const len = Math.max(1, (ch.text || "").length);
    const chPct = Math.min(100, Math.round(((ch.charOffset || 0) / len) * 100));
    return `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:pointer;" onclick="openReaderChapter(${idx})">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700; font-size:13px;">${escapeHtml(ch.title)}</div>
          <div class="bar-track" style="height:5px; margin:4px 0 0;"><div class="bar-fill" style="width:${chPct}%;"></div></div>
        </div>
        <span class="tag-pill ${chPct === 100 ? 'tag-green' : ''}">${chPct}%</span>
      </div>
    `;
  }).join("");

  renderBookQuotes(b);
  switchBookDetailSub(activeBookDetailSub);
  if (typeof window.enhanceReaderBookDetailForeignUI === "function") window.enhanceReaderBookDetailForeignUI();
}

function switchBookDetailSub(sub) {
  activeBookDetailSub = sub;
  document.getElementById("rdr-tab-chapters").classList.toggle("active", sub === "chapters");
  document.getElementById("rdr-tab-quotes").classList.toggle("active", sub === "quotes");
  document.getElementById("rdr-chapters-list").style.display = sub === "chapters" ? "block" : "none";
  document.getElementById("rdr-book-quotes-list").style.display = sub === "quotes" ? "block" : "none";
}

function toggleCurrentBookReadStatus() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  b.isRead = !b.isRead;
  if (b.isRead) {
    b.chapters.forEach(ch => { ch.charOffset = (ch.text || "").length; });
  }
  if (Array.isArray(state.books)) {
    const linked = state.books.find(x => x.readerBookId === b.id || (x.title && x.title.toLowerCase() === (b.title || "").toLowerCase()));
    if (linked) {
      linked.shelf = b.isRead ? "read" : "reading";
      if (typeof renderBooks === "function") renderBooks();
    }
  }
  saveState(); renderReaderBookDetail();
}

function moveCurrentBookFolder(folderId) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  b.folderId = folderId;
  saveState();
  showToast("Книга перемещена в папку");
}

async function deleteCurrentReaderBook() {
  if (!await uiConfirm("Удалить книгу из читалки?")) return;
  const delId = activeReaderBookId;
  state.readerBooks = state.readerBooks.filter(x => x.id !== delId);
  if (Array.isArray(state.books)) {
    state.books.forEach(b => { if (b.readerBookId === delId) delete b.readerBookId; });
    if (typeof renderBooks === "function") renderBooks();
  }
  saveState(); showReaderScreen("library");
}

function continueReadingCurrentBook() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  openReaderChapter(b.lastChapterIdx || 0);
}

function openReaderChapter(chIdx) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b || !b.chapters[chIdx]) return;
  activeReaderChapterIdx = chIdx;
  b.lastChapterIdx = chIdx;
  saveState();
  showReaderScreen("read");
}

function computeDynamicReaderPageLen() {
  const area = document.getElementById("reader-text-area");
  if (!area) return 900;
  const cs = getComputedStyle(area);
  const padX = (parseFloat(cs.paddingLeft) || 16) + (parseFloat(cs.paddingRight) || 16);
  const padY = (parseFloat(cs.paddingTop) || 16) + (parseFloat(cs.paddingBottom) || 16);
  const w = Math.max(220, area.clientWidth - padX);
  const h = Math.max(180, area.clientHeight - padY);
  const lineH = readerFontSize * 1.72;
  const lines = Math.max(5, Math.floor(h / lineH) - 1);
  const avgCharW = readerFontSize * 0.62;
  const charsPerLine = Math.max(20, Math.floor(w / avgCharW));
  return Math.max(260, Math.min(2200, Math.floor(lines * charsPerLine * 0.78)));
}

function fitPageSliceToViewport(area, text, startIdx, initialEnd) {
  let endIdx = initialEnd;
  area.textContent = text.slice(startIdx, endIdx);
  let guard = 0;
  while (area.scrollHeight > area.clientHeight + 2 && endIdx - startIdx > 120 && guard < 18) {
    const ratio = Math.max(0.55, (area.clientHeight - 6) / Math.max(1, area.scrollHeight));
    const targetLen = Math.max(100, Math.floor((endIdx - startIdx) * ratio * 0.95));
    endIdx = findCleanPageEnd(text, startIdx, targetLen);
    if (endIdx <= startIdx) endIdx = startIdx + 100;
    area.textContent = text.slice(startIdx, endIdx);
    guard++;
  }
  return endIdx;
}

function findCleanPageEnd(text, startIdx, maxChars) {
  if (startIdx + maxChars >= text.length) return text.length;
  const hardEnd = startIdx + maxChars;
  const slice = text.slice(startIdx, hardEnd);
  const lastPara = slice.lastIndexOf("\n\n");
  if (lastPara > maxChars * 0.55) return startIdx + lastPara + 2;
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace > maxChars * 0.45) return startIdx + lastSpace + 1;
  return hardEnd;
}

function renderReaderActiveChapter() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  if (!ch) return;

  document.getElementById("rdr-active-ch-title").textContent = ch.title;
  const area = document.getElementById("reader-text-area");
  const wsBox = document.getElementById("reader-workspace-box");
  if (wsBox) wsBox.classList.toggle("scroll-mode", readerFlowMode === "scroll");
  area.style.fontSize = readerFontSize + "px";
  const text = ch.text || "";
  const totalLen = Math.max(1, text.length);
  const offset = Math.max(0, Math.min(totalLen, ch.charOffset || 0));

  document.getElementById("btn-reader-flow").textContent = readerFlowMode === "pages" ? "Страницы" : "Лента";
  const prevBtn = document.getElementById("btn-rdr-prev");
  const nextBtn = document.getElementById("btn-rdr-next");

  let pageEnd = totalLen;
  if (readerFlowMode === "scroll") {
    area.textContent = text;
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
    readerPageCharLen = computeDynamicReaderPageLen();
    pageEnd = findCleanPageEnd(text, offset, readerPageCharLen);
    pageEnd = fitPageSliceToViewport(area, text, offset, pageEnd);
    window._lastReaderRenderedEnd = pageEnd;
    area.scrollTop = 0;
  }

  const pct = Math.min(100, Math.round(((readerFlowMode === "pages" ? pageEnd : offset) / totalLen) * 100));
  document.getElementById("reader-pct-badge").textContent = pct + "%";
  updateTimeTimerUI();
}

function toggleReaderFlowMode() {
  readerFlowMode = readerFlowMode === "pages" ? "scroll" : "pages";
  renderReaderActiveChapter();
}

function handleReaderScroll() {
  if (readerFlowMode !== "scroll") return;
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  const area = document.getElementById("reader-text-area");
  const maxScroll = Math.max(1, area.scrollHeight - area.clientHeight);
  const ratio = Math.min(1, Math.max(0, area.scrollTop / maxScroll));
  ch.charOffset = Math.round((ch.text || "").length * ratio);
  if (ratio > 0.96) ch.charOffset = (ch.text || "").length;
  const pct = Math.round(ratio * 100);
  document.getElementById("reader-pct-badge").textContent = pct + "%";
  clearTimeout(window._rdrScrollSave);
  window._rdrScrollSave = setTimeout(() => saveState(), 600);
}

let _rdrJustSwipedUntil = 0;
let _rdrSwipeStartX = 0;
let _rdrSwipeStartY = 0;
let _rdrSwipeStartT = 0;
let _rdrSelDebounce = null;

function isSelectionInsideReader() {
  const area = document.getElementById("reader-text-area");
  if (!area || !window.getSelection) return false;
  const s = window.getSelection();
  if (!s || s.rangeCount === 0 || !s.toString().trim()) return false;
  const anchor = s.anchorNode;
  return !!(anchor && (area === anchor || area.contains(anchor)));
}

function checkReaderTextSelection() {
  const bar = document.getElementById("reader-selection-bar");
  if (!bar) return;
  if (isSelectionInsideReader()) {
    const sel = window.getSelection().toString().trim();
    if (sel && sel.length > 0) {
      lastSelectedReaderText = sel;
      const prev = document.getElementById("rdr-sel-preview");
      if (prev) prev.textContent = `«${sel.slice(0, 42)}${sel.length > 42 ? "…" : ""}»`;
      hideReaderFsTopbar();
      bar.classList.add("show");
      return;
    }
  }
  bar.classList.remove("show");
}

function hideReaderSelectionBar() {
  const bar = document.getElementById("reader-selection-bar");
  if (bar) bar.classList.remove("show");
}

function animateReaderCardSlide(dir) {
  const area = document.getElementById("reader-text-area");
  if (!area || readerFlowMode !== "pages") return;
  area.classList.remove("rdr-slide-next", "rdr-slide-prev");
  void area.offsetWidth;
  area.classList.add(dir === "prev" ? "rdr-slide-prev" : "rdr-slide-next");
}

function handleReaderTap(e) {
  if (Date.now() < _rdrJustSwipedUntil) return;
  if (e && e.target && e.target.closest && e.target.closest(".rdr-word")) return;
  checkReaderTextSelection();
  const sel = window.getSelection ? window.getSelection().toString() : "";
  if (sel && sel.trim().length > 0) return;

  const rect = e.currentTarget.getBoundingClientRect();
  const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
  const wsBox = document.getElementById("reader-workspace-box");
  const isFs = !!(wsBox && wsBox.classList.contains("is-fullscreen"));

  if (isFs && relX >= 0.25 && relX <= 0.75) {
    toggleReaderFsTopbar();
    return;
  }

  if (readerFlowMode !== "pages") return;
  hideReaderFsTopbar();
  if (relX < 0.25) {
    prevReaderPage();
    animateReaderCardSlide("prev");
  } else if (relX > 0.75) {
    nextReaderPage();
    animateReaderCardSlide("next");
  }
}

(function bindReaderGesturesAndSelection() {
  function attach() {
    const area = document.getElementById("reader-text-area");
    if (!area || area.dataset.gesturesBound) return;
    area.dataset.gesturesBound = "1";

    let dragging = false;
    let lockedHoriz = false;

    area.addEventListener("touchstart", (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      _rdrSwipeStartX = e.touches[0].clientX;
      _rdrSwipeStartY = e.touches[0].clientY;
      _rdrSwipeStartT = Date.now();
      dragging = true;
      lockedHoriz = false;
      area.style.transition = "";
    }, { passive: true });

    area.addEventListener("touchmove", (e) => {
      if (!dragging || readerFlowMode !== "pages" || !e.touches || e.touches.length !== 1) return;
      const sel = window.getSelection ? window.getSelection().toString().trim() : "";
      if (sel) {
        dragging = false;
        area.style.transform = "";
        return;
      }
      const dx = e.touches[0].clientX - _rdrSwipeStartX;
      const dy = e.touches[0].clientY - _rdrSwipeStartY;
      if (!lockedHoriz) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          lockedHoriz = true;
        } else if (Math.abs(dy) > 14) {
          dragging = false;
          return;
        }
      }
      if (lockedHoriz) {
        const clamped = Math.max(-72, Math.min(72, dx * 0.45));
        area.style.transform = `translateX(${clamped}px)`;
      }
    }, { passive: true });

    area.addEventListener("touchend", (e) => {
      const wasLocked = lockedHoriz;
      dragging = false;
      lockedHoriz = false;
      if (!e.changedTouches || !e.changedTouches.length) {
        area.style.transform = "";
        return;
      }
      const dx = e.changedTouches[0].clientX - _rdrSwipeStartX;
      const dy = e.changedTouches[0].clientY - _rdrSwipeStartY;
      const dt = Date.now() - _rdrSwipeStartT;
      const sel = window.getSelection ? window.getSelection().toString().trim() : "";
      if (sel) {
        area.style.transform = "";
        setTimeout(checkReaderTextSelection, 120);
        return;
      }
      if (readerFlowMode === "pages" && dt < 750 && Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        _rdrJustSwipedUntil = Date.now() + 320;
        area.style.transform = "";
        hideReaderFsTopbar();
        if (dx < 0) {
          nextReaderPage();
          animateReaderCardSlide("next");
        } else {
          prevReaderPage();
          animateReaderCardSlide("prev");
        }
      } else if (wasLocked) {
        area.style.transition = "transform 0.14s ease-out";
        area.style.transform = "translateX(0)";
        setTimeout(() => { area.style.transition = ""; area.style.transform = ""; }, 150);
      }
    }, { passive: true });

    document.addEventListener("selectionchange", () => {
      clearTimeout(_rdrSelDebounce);
      _rdrSelDebounce = setTimeout(checkReaderTextSelection, 140);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attach);
  } else {
    setTimeout(attach, 100);
  }
})();

function nextReaderPage() {
  if (typeof window.pushReaderPageStack === "function") window.pushReaderPageStack();
  hideReaderSelectionBar();
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  const text = ch.text || "";
  const len = text.length;
  const curOff = ch.charOffset || 0;

  if (readerFlowMode === "scroll") {
    ch.charOffset = len;
    if (activeReaderChapterIdx + 1 < b.chapters.length) {
      activeReaderChapterIdx++;
      b.lastChapterIdx = activeReaderChapterIdx;
      b.chapters[activeReaderChapterIdx].charOffset = 0;
      saveState(); renderReaderActiveChapter();
      showToast(`Глава: ${b.chapters[activeReaderChapterIdx].title}`);
    } else {
      b.isRead = true;
      saveState(); renderReaderActiveChapter();
      showToast("Книга прочитана до конца!");
    }
    return;
  }

  readerPageCharLen = computeDynamicReaderPageLen();
  const nextOff = (window._lastReaderRenderedEnd && window._lastReaderRenderedEnd > curOff)
    ? window._lastReaderRenderedEnd
    : findCleanPageEnd(text, curOff, readerPageCharLen);
  if (nextOff < len) {
    ch.charOffset = nextOff;
    saveState(); renderReaderActiveChapter();
  } else {
    ch.charOffset = len;
    if (activeReaderChapterIdx + 1 < b.chapters.length) {
      activeReaderChapterIdx++;
      b.lastChapterIdx = activeReaderChapterIdx;
      b.chapters[activeReaderChapterIdx].charOffset = 0;
      saveState(); renderReaderActiveChapter();
      showToast(`Глава: ${b.chapters[activeReaderChapterIdx].title}`);
    } else {
      b.isRead = true;
      saveState(); renderReaderActiveChapter();
      showToast("Книга прочитана до конца!");
    }
  }
}

function prevReaderPage() {
  hideReaderSelectionBar();
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  const text = ch.text || "";
  const curOff = ch.charOffset || 0;
  readerPageCharLen = computeDynamicReaderPageLen();
  if (curOff > 0) {
    let prevOff = 0;
    let scan = 0;
    while (scan < curOff) {
      const endP = findCleanPageEnd(text, scan, readerPageCharLen);
      if (endP >= curOff) break;
      prevOff = endP;
      scan = endP;
    }
    ch.charOffset = prevOff;
    saveState(); renderReaderActiveChapter();
  } else if (activeReaderChapterIdx > 0) {
    activeReaderChapterIdx--;
    b.lastChapterIdx = activeReaderChapterIdx;
    const prevCh = b.chapters[activeReaderChapterIdx];
    const pText = prevCh.text || "";
    let lastStart = 0;
    let sc = 0;
    while (sc < pText.length) {
      const ep = findCleanPageEnd(pText, sc, readerPageCharLen);
      if (ep >= pText.length) break;
      lastStart = ep;
      sc = ep;
    }
    prevCh.charOffset = lastStart;
    saveState(); renderReaderActiveChapter();
  }
}

function changeReaderFont(delta) {
  readerFontSize = Math.max(12, Math.min(24, readerFontSize + delta));
  renderReaderActiveChapter();
}

const READER_PAPER_CLASSES = [
  "reader-paper-theme", "reader-paper-white", "reader-paper-paper",
  "reader-paper-sepia", "reader-paper-darkgray", "reader-paper-oled", "reader-paper-custom"
];

function ensureReaderPrefs() {
  if (!state.readerPrefs) {
    state.readerPrefs = { globalTheme: "theme", applyAll: true, customBg: "#faf5e8", customText: "#2c241b" };
  }
  return state.readerPrefs;
}

function getActiveReaderThemeId() {
  const prefs = ensureReaderPrefs();
  if (prefs.applyAll) return prefs.globalTheme || "theme";
  const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
  return (b && b.readerTheme) || prefs.globalTheme || "theme";
}

function applyActiveReaderTheme() {
  const prefs = ensureReaderPrefs();
  const style = getActiveReaderThemeId();
  const root = document.documentElement;
  root.style.setProperty("--rdr-custom-bg", prefs.customBg || "#faf5e8");
  root.style.setProperty("--rdr-custom-text", prefs.customText || "#2c241b");

  const area = document.getElementById("reader-text-area");
  const wsBox = document.getElementById("reader-workspace-box");
  if (area) {
    area.classList.remove(...READER_PAPER_CLASSES);
    area.classList.add("reader-paper-" + style);
  }
  if (wsBox) {
    wsBox.classList.remove(...READER_PAPER_CLASSES);
    if (wsBox.classList.contains("is-fullscreen")) {
      wsBox.classList.add("reader-paper-" + style);
    }
  }
  document.querySelectorAll("#rdr-theme-grid .rdr-theme-swatch").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.rdrTheme === style);
  });
}

function openReaderThemeModal() {
  const prefs = ensureReaderPrefs();
  const chk = document.getElementById("rdr-theme-apply-all");
  if (chk) chk.checked = !!prefs.applyAll;
  const bgInp = document.getElementById("rdr-custom-bg");
  const txInp = document.getElementById("rdr-custom-text");
  if (bgInp) bgInp.value = prefs.customBg || "#faf5e8";
  if (txInp) txInp.value = prefs.customText || "#2c241b";
  applyActiveReaderTheme();
  openModal("modal-reader-theme");
}

function setReaderPaper(style) {
  const prefs = ensureReaderPrefs();
  if (prefs.applyAll) {
    prefs.globalTheme = style;
    (state.readerBooks || []).forEach(b => { b.readerTheme = style; });
  } else {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (b) b.readerTheme = style;
    else prefs.globalTheme = style;
  }
  saveState();
  applyActiveReaderTheme();
}

function applyCustomReaderColors() {
  const prefs = ensureReaderPrefs();
  const bgInp = document.getElementById("rdr-custom-bg");
  const txInp = document.getElementById("rdr-custom-text");
  if (bgInp) prefs.customBg = bgInp.value;
  if (txInp) prefs.customText = txInp.value;
  setReaderPaper("custom");
}

function toggleReaderThemeApplyAll(on) {
  const prefs = ensureReaderPrefs();
  const curStyle = getActiveReaderThemeId();
  prefs.applyAll = !!on;
  if (prefs.applyAll) {
    prefs.globalTheme = curStyle;
    (state.readerBooks || []).forEach(b => { b.readerTheme = curStyle; });
  }
  saveState();
  applyActiveReaderTheme();
  showToast(prefs.applyAll ? "Тема применена ко всем книгам" : "Тема сохраняется для каждой книги отдельно");
}

// Custom Time-Timer (click numbers to input any minutes)
async function setCustomReaderTimerMinutes() {
  pauseReaderTimer();
  const val = await uiPrompt("На сколько минут поставить таймер чтения?", readerTimerPresetMin);
  if (val === null) return;
  const mins = parseInt(val);
  if (isNaN(mins) || mins < 1 || mins > 240) return uiAlert("Введите число от 1 до 240 минут.");
  readerTimerPresetMin = mins;
  readerTimerRemSec = mins * 60;
  if (state) { state.readerTimerPresetMin = mins; saveState(); }
  updateTimeTimerUI();
}

function updateTimeTimerUI() {
  const m = String(Math.floor(readerTimerRemSec / 60)).padStart(2, "0");
  const s = String(readerTimerRemSec % 60).padStart(2, "0");
  document.getElementById("tt-time-display").textContent = `${m}:${s}`;
  const totalSec = Math.max(1, readerTimerPresetMin * 60);
  const ratio = Math.max(0, Math.min(1, readerTimerRemSec / totalSec));
  document.getElementById("tt-ring-fg").style.strokeDashoffset = 125.66 * (1 - ratio);
  document.getElementById("btn-reader-timer").textContent = readerTimerInterval ? "⏸ Пауза" : "▶ Старт";
  document.getElementById("tt-status-lbl").textContent = readerTimerInterval ? "Идёт чтение (нажмитете на время для изменения)" : `Таймер: ${readerTimerPresetMin} мин (нажмите на цифры)`;
}

function toggleReaderManualTimer() {
  if (readerTimerInterval) {
    pauseReaderTimer();
    return;
  }
  requestPhoneNotifications();
  readerTimerInterval = setInterval(() => {
    if (readerTimerRemSec > 0) {
      readerTimerRemSec--;
      updateTimeTimerUI();
    } else {
      pauseReaderTimer();
      readerTimerRemSec = readerTimerPresetMin * 60;
      updateTimeTimerUI();
      const msg = `⏱ Таймер чтения (${readerTimerPresetMin} мин.) завершён!`;
      haptic(60);
      if ("Notification" in window && Notification.permission === "granted") {
        try { new Notification("Система баллов", { body: msg }); } catch (e) {}
      }
      earnAction(3, `Чтение (${readerTimerPresetMin} мин.)`, { habitId: 304 });
      showToast(msg);
      summonButler(msg);
    }
  }, 1000);
  updateTimeTimerUI();
}

function pauseReaderTimer() {
  if (readerTimerInterval) {
    clearInterval(readerTimerInterval);
    readerTimerInterval = null;
  }
  const btn = document.getElementById("btn-reader-timer");
  if (btn) updateTimeTimerUI();
}

document.addEventListener("visibilitychange", () => { if (document.hidden) pauseReaderTimer(); });
window.addEventListener("blur", () => pauseReaderTimer());

// Book Quotes & Inline Dictionary from Selection
function openBookQuoteModal(useSelection = true) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const sel = useSelection ? ((window.getSelection ? window.getSelection().toString().trim() : "") || lastSelectedReaderText) : "";
  document.getElementById("bq-quote-text").value = sel;
  document.getElementById("bq-note-text").value = "";
  hideReaderSelectionBar();
  openModal("modal-book-quote");
}

function commitBookQuote() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const qText = document.getElementById("bq-quote-text").value.trim();
  const noteText = document.getElementById("bq-note-text").value.trim();
  if (!qText && !noteText) return uiAlert("Добавьтете цитату или текст заметки.");
  if (!b.quotes) b.quotes = [];
  b.quotes.unshift({
    text: qText,
    note: noteText,
    chapter: b.chapters[activeReaderChapterIdx]?.title || "",
    date: todayStr()
  });
  saveState();
  closeModal("modal-book-quote");
  if (window.getSelection) { try { window.getSelection().removeAllRanges(); } catch (e) {} }
  showToast("Сохранено в заметки по книге");
}

function renderBookQuotes(book) {
  const box = document.getElementById("rdr-book-quotes-list");
  const list = book.quotes || [];
  if (!list.length) {
    box.innerHTML = `<div class="sub-card" style="font-size:12px; color:var(--text-muted); text-align:center;">Выделите слово или абзац во время чтения и нажмите «❝ В заметки», чтобы собрать конспект книги.</div>`;
    return;
  }
  box.innerHTML = list.map((q, idx) => `
    <div class="sub-card">
      ${q.text ? `<div style="font-size:12.5px; font-style:italic; line-height:1.45;">«${escapeHtml(q.text)}»</div>` : ""}
      ${q.note ? `<div style="font-size:12px; color:var(--accent-soft); margin-top:4px;">Заметка: ${escapeHtml(q.note)}</div>` : ""}
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;">
        <span style="font-size:10px; color:var(--text-muted);">${escapeHtml(q.chapter)} · ${q.date || ""}</span>
        <div style="display:flex; gap:5px;">
          <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10px;" onclick="sendBookQuoteToOrientirs(${idx})">В ориентиры</button>
          <button class="mini-icon" onclick="deleteBookQuote(${idx})">✕</button>
        </div>
      </div>
    </div>
  `).join("");
}

function sendBookQuoteToOrientirs(idx) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b || !b.quotes[idx]) return;
  const q = b.quotes[idx];
  if (state.orientirs.length) {
    state.orientirs[0].items.push(`«${q.text || q.note}» (${b.title})`);
    saveState();
    showToast("Добавлено в первый блок Ориентиров");
  }
}

function deleteBookQuote(idx) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  b.quotes.splice(idx, 1);
  saveState(); renderBookQuotes(b);
  document.getElementById("rdr-qt-cnt").textContent = b.quotes.length;
}

let _ildLastSuggestion = "";

function populateInlineDictTargets(word) {
  const sel = document.getElementById("ild-target-dict");
  if (!sel) return;
  const isCyr = /[а-яё]/i.test(word || "");
  const book = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
  const bookLang = (book && book.bookLang && state.languages && state.languages[book.bookLang]) ? book.bookLang : "en";
  const defaultTarget = isCyr ? "ru" : bookLang;

  let opts = `<option value="ru"${defaultTarget === "ru" ? " selected" : ""}>Русский словарь терминов</option>`;
  Object.values(state.languages || {}).forEach(lang => {
    if (lang.enabled !== false) {
      opts += `<option value="${escapeAttr(lang.id)}"${defaultTarget === lang.id ? " selected" : ""}>${escapeHtml(lang.name)}</option>`;
    }
  });
  sel.innerHTML = opts;
}

function setInlineSuggestionUI(text, sourceLabel) {
  const wrap = document.getElementById("ild-suggestion-wrap");
  const card = document.getElementById("ild-suggestion-card");
  const lbl = document.getElementById("ild-suggestion-label");
  _ildLastSuggestion = text || "";
  if (!wrap || !card) return;
  if (text) {
    if (lbl) lbl.textContent = sourceLabel ? `${sourceLabel} — нажмитете, чтобы подставить` : "Найденный вариант — нажмитете, чтобы подставить";
    card.textContent = text;
    wrap.style.display = "block";
  } else {
    wrap.style.display = "none";
  }
}

function acceptInlineSuggestion() {
  if (!_ildLastSuggestion) return;
  const defEl = document.getElementById("ild-def");
  if (defEl) defEl.value = _ildLastSuggestion;
}

function openInlineDictPopup(useSelection = true) {
  const sel = useSelection ? ((window.getSelection ? window.getSelection().toString().trim() : "") || lastSelectedReaderText) : "";
  document.getElementById("ild-word").value = sel;
  document.getElementById("ild-def").value = "";
  setInlineSuggestionUI("", "");
  populateInlineDictTargets(sel);
  hideReaderSelectionBar();
  openModal("modal-inline-dict");
  if (sel) lookupInlineWord();
}

function cleanLookupWord(raw) {
  return String(raw || "").trim().replace(/^[\s.,!?;:«»"'\(\)\[\]—–-]+|[\s.,!?;:«»"'\(\)\[\]—–-]+$/g, "");
}

function extractWiktionaryMeaning(rawText) {
  if (!rawText) return "";
  const txt = String(rawText).replace(/\r\n/g, "\n");
  const m = txt.match(/===\s*Значение\s*===([\s\S]*?)(?:\n===|\n==|$)/i);
  const block = m ? m[1] : txt;
  const lines = block.split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("=") && !l.startsWith("◆"));
  const cleaned = lines.slice(0, 3).join(" ").replace(/\[[^\]]*\]/g, "").replace(/\s{2,}/g, " ").trim();
  return cleaned.slice(0, 420);
}

async function fetchRussianWordDefinition(rawWord) {
  const clean = cleanLookupWord(rawWord);
  if (!clean) return null;
  const low = clean.toLowerCase();
  const cap = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();

  // 1. Wiktionary Action API (CORS-friendly with origin=*, handles redirects & extracts Значение)
  try {
    const r = await fetch(`https://ru.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(low)}&format=json&origin=*`);
    if (r.ok) {
      const d = await r.json();
      const pages = d && d.query && d.query.pages ? Object.values(d.query.pages) : [];
      const ext = pages[0] && pages[0].extract ? extractWiktionaryMeaning(pages[0].extract) : "";
      if (ext && ext.length > 8) return { text: ext, source: "Викисловарь" };
    }
  } catch (e) {}

  // 2. Wikipedia REST summary (exact capitalized title)
  try {
    const r = await fetch(`https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cap)}`);
    if (r.ok) {
      const d = await r.json();
      if (d && d.extract && d.extract.trim() && d.type !== "disambiguation") {
        return { text: d.extract.trim(), source: "Википедия" };
      }
    }
  } catch (e) {}

  // 3. Wikipedia Opensearch fallback (handles inflected / imprecise queries)
  try {
    const r = await fetch(`https://ru.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(clean)}&limit=1&format=json&origin=*`);
    if (r.ok) {
      const d = await r.json();
      const matchedTitle = Array.isArray(d) && Array.isArray(d[1]) && d[1][0];
      if (matchedTitle) {
        const r2 = await fetch(`https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(matchedTitle)}`);
        if (r2.ok) {
          const d2 = await r2.json();
          if (d2 && d2.extract && d2.extract.trim()) {
            return { text: d2.extract.trim(), source: "Википедия" };
          }
        }
      }
    }
  } catch (e) {}

  return null;
}

async function lookupInlineWord() {
  const inp = document.getElementById("ild-word");
  const w = cleanLookupWord(inp ? inp.value : "");
  if (!w) return showToast("Введите слово для поиска");
  const btn = document.getElementById("btn-ild-lookup");
  if (btn) { btn.disabled = true; btn.textContent = "Поиск..."; }
  setInlineSuggestionUI("", "");
  let found = "";
  let src = "";
  try {
    const isCyr = /[а-яё]/i.test(w);
    if (isCyr) {
      const res = await fetchRussianWordDefinition(w);
      if (res) { found = res.text; src = res.source; }
    } else {
      const targetEl = document.getElementById("ild-target-dict");
      const langCode = (targetEl && targetEl.value && targetEl.value !== "ru" && targetEl.value.length <= 3) ? targetEl.value : "en";
      try {
        const rTr = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(w)}&langpair=${encodeURIComponent(langCode)}|ru`);
        if (rTr.ok) {
          const dTr = await rTr.json();
          const tr = dTr && dTr.responseData && dTr.responseData.translatedText ? String(dTr.responseData.translatedText).trim() : "";
          if (tr && tr.toLowerCase() !== w.toLowerCase()) {
            found = tr;
            src = "Перевод";
          }
        }
      } catch (e) {}
      if (!found && langCode === "en") {
        try {
          const rDict = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w.toLowerCase())}`);
          if (rDict.ok) {
            const dDict = await rDict.json();
            const def = Array.isArray(dDict) && dDict[0]?.meanings?.[0]?.definitions?.[0]?.definition;
            if (def) {
              found = def;
              src = "Словарь EN";
            }
          }
        } catch (e) {}
      }
      if (!found) {
        try {
          const rWiki = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w)}`);
          if (rWiki.ok) {
            const dWiki = await rWiki.json();
            if (dWiki && dWiki.extract && dWiki.extract.trim()) {
              found = dWiki.extract.trim();
              src = "Wikipedia";
            }
          }
        } catch (e) {}
      }
    }
    if (found) {
      setInlineSuggestionUI(found, src);
    } else {
      showToast("Определение не найдено — введите значение вручную");
    }
  } catch (e) {
    showToast("Нет связи со словарём — введите значение вручную");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Найти"; }
  }
}

function saveInlineWordAndReturn() {
  const w = document.getElementById("ild-word").value.trim();
  let d = document.getElementById("ild-def").value.trim();
  if (!d && _ildLastSuggestion) d = _ildLastSuggestion;
  if (!w || !d) return uiAlert("Заполните слово и значение или перевод.");
  const target = (document.getElementById("ild-target-dict")?.value) || (/[а-яё]/i.test(w) ? "ru" : "en");
  if (target === "ru") {
    if (!Array.isArray(state.ruVocab)) state.ruVocab = [];
    state.ruVocab.unshift({ id: Date.now(), w, d });
  } else {
    const langObj = (state.languages && state.languages[target]) || state.languages.en;
    if (langObj) {
      if (!Array.isArray(langObj.words)) langObj.words = [];
      langObj.words.unshift({
        id: Date.now(), f: w, b: d, cat: "Из книг", lvl: "B2",
        ex: "", img: "", status: "NEW", exposuresCount: 0, stepIndex: 0,
        nextReviewAt: 0, lastReviewedAt: 0, mistakesCount: 0
      });
    }
  }
  saveState();
  closeModal("modal-inline-dict");
  if (window.getSelection) { try { window.getSelection().removeAllRanges(); } catch (e) {} }
  showToast("Сохранено в словарь");
}

function openPasteBookModal() {
  document.getElementById("pb-title").value = "";
  document.getElementById("pb-text").value = "";
  openModal("modal-paste-book");
}

function savePastedBook() {
  const title = document.getElementById("pb-title").value.trim() || "Заметка / статья";
  const text = document.getElementById("pb-text").value.trim();
  if (!text) return uiAlert("Вставьте текст.");
  const chapters = splitPlainTextToChapters(text);
  const newBook = {
    id: Date.now(), title, folderId: activeReaderFolder === "read" ? "unread" : activeReaderFolder,
    isRead: false, lastChapterIdx: 0, chapters, quotes: []
  };
  state.readerBooks.unshift(newBook);
  saveState(); closeModal("modal-paste-book");
  openReaderBookDetail(newBook.id);
  showToast(`Добавлено в читалку (${chapters.length} гл.)`);
}

// Multi-Format Book Parser (FB2, FB2.ZIP, EPUB, DOCX, RTF, PDF, TXT, HTML)
async function extractZipEntries(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const entries = [];
  let offset = 0;
  while (offset + 30 < bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const fnLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameBytes = bytes.slice(offset + 30, offset + 30 + fnLen);
    const name = new TextDecoder("utf-8").decode(nameBytes);
    const dataStart = offset + 30 + fnLen + extraLen;
    if (compSize > 0 && dataStart + compSize <= bytes.length) {
      const slice = bytes.slice(dataStart, dataStart + compSize);
      try {
        let outBuf;
        if (method === 0) outBuf = slice.buffer;
        else if (method === 8 && typeof DecompressionStream !== "undefined") {
          const ds = new DecompressionStream("deflate-raw");
          const writer = ds.writable.getWriter();
          writer.write(slice);
          writer.close();
          outBuf = await new Response(ds.readable).arrayBuffer();
        }
        if (outBuf) entries.push({ name, buffer: outBuf });
      } catch (e) {}
      offset = dataStart + compSize;
    } else {
      offset += 4;
    }
  }
  return entries;
}

function parseFb2XmlToChapters(xmlStr, fallbackTitle) {
  const doc = new DOMParser().parseFromString(xmlStr, "text/xml");
  const titleEl = doc.querySelector("book-title");
  const bookTitle = titleEl ? titleEl.textContent.trim() : fallbackTitle;
  const sections = [...doc.querySelectorAll("body > section")];
  if (sections.length) {
    const chapters = sections.map((sec, idx) => {
      const tEl = sec.querySelector(":scope > title");
      const chTitle = tEl ? tEl.textContent.replace(/\s+/g, " ").trim() : `Глава ${idx + 1}`;
      const paras = [...sec.querySelectorAll("p, v, subtitle")].map(p => p.textContent.trim()).filter(Boolean);
      return { title: chTitle, text: paras.join("\n\n"), charOffset: 0 };
    }).filter(c => c.text.length > 0);
    if (chapters.length) return { title: bookTitle, chapters };
  }
  const allText = [...doc.querySelectorAll("p")].map(p => p.textContent.trim()).filter(Boolean).join("\n\n");
  return { title: bookTitle, chapters: splitPlainTextToChapters(allText) };
}

function cleanBookMetadata(rawText) {
  if (!rawText) return "";
  let s = String(rawText);
  s = s.replace(/<binary[\s\S]*?<\/binary>/gi, "");
  s = s.replace(/<(script|style|description|title-info|document-info|publish-info)[\s\S]*?<\/\1>/gi, "");
  s = s.replace(/<[^>]+>/g, " ");
  s = s.replace(/^\s*(Title|Author|Release Date|Language|Encoding|ISBN|ISSN|Translator|Publisher|Produced by|Project Gutenberg|EBook|Credits|Copyright|©|Все права защищены|Скачано с|Электронная библиотека).*$/gim, "");
  s = s.replace(/\r\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return s;
}

function splitPlainTextToChapters(rawText) {
  rawText = cleanBookMetadata(rawText);
  const clean = (rawText || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [{ title: "Текст книги", text: "Пустой документ", charOffset: 0 }];
  const parts = clean.split(/\n(?=(?:Глава|Часть|Chapter|Part|ГЛАВА|ЧАСТЬ|Пролог|Эпилог)\s+[0-9IVXLCDMА-Яа-я]+[^\n]{0,60}$)/m);
  if (parts.length > 1 && parts.length <= 250) {
    return parts.map((p, i) => {
      const lines = p.trim().split("\n");
      const first = lines[0].trim().slice(0, 60) || `Глава ${i + 1}`;
      return { title: first, text: p.trim(), charOffset: 0 };
    });
  }
  return [{ title: "Полный текст", text: clean, charOffset: 0 }];
}

function decodeRtfText(rtf) {
  const win1251 = new TextDecoder("windows-1251");
  let str = rtf.replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => {
    const b = new Uint8Array([parseInt(hex, 16)]);
    return win1251.decode(b);
  });
  str = str.replace(/\\par[d]?/g, "\n").replace(/\\[a-z]+-?\d*\s?/g, "").replace(/[{}]/g, "");
  return str.replace(/\n{3,}/g, "\n\n").trim();
}

function extractPdfTextBasic(arrayBuffer) {
  const raw = new TextDecoder("latin1").decode(new Uint8Array(arrayBuffer));
  const chunks = [];
  const tjMatches = raw.match(/\(([^()\\]{2,200})\)\s*Tj/g) || [];
  tjMatches.forEach(m => {
    const inner = m.replace(/^\(|\)\s*Tj$/g, "");
    chunks.push(inner);
  });
  const text = chunks.join(" ").replace(/\s+/g, " ").trim();
  return text.length > 80 ? text : "В этом PDF-файле не обнаружен текстовый слой (возможно, это скан из картинок). Попробуй загрузить версию в формате FB2, EPUB, DOCX или TXT.";
}

async function loadBookFile(input) {
  const file = input.files[0];
  if (!file) return;
  const fname = file.name;
  const low = fname.toLowerCase();
  const baseTitle = fname.replace(/\.(fb2\.zip|fb2|zip|epub|docx|rtf|txt|pdf|md|html)$/i, "");
  let bookTitle = baseTitle;
  let chapters = [];

  try {
    if (low.endsWith(".fb2")) {
      const txt = await file.text();
      const parsed = parseFb2XmlToChapters(txt, baseTitle);
      bookTitle = parsed.title;
      chapters = parsed.chapters;
    } else if (low.endsWith(".zip") || low.endsWith(".epub") || low.endsWith(".docx")) {
      const buf = await file.arrayBuffer();
      const entries = await extractZipEntries(buf);
      if (low.endsWith(".docx")) {
        const docXml = entries.find(e => e.name.endsWith("word/document.xml"));
        if (docXml) {
          const xml = new TextDecoder("utf-8").decode(docXml.buffer);
          const doc = new DOMParser().parseFromString(xml, "text/xml");
          const paras = [...doc.querySelectorAll("p")].map(p => p.textContent.trim()).filter(Boolean).join("\n\n");
          chapters = splitPlainTextToChapters(paras);
        }
      } else if (low.endsWith(".epub")) {
        const htmlEntries = entries.filter(e => /\.(xhtml|html|htm)$/i.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
        chapters = htmlEntries.map((ent, idx) => {
          const hStr = new TextDecoder("utf-8").decode(ent.buffer);
          const doc = new DOMParser().parseFromString(hStr, "text/html");
          const hTitle = (doc.querySelector("h1,h2,title")?.textContent || `Глава ${idx + 1}`).trim();
          const bodyTxt = (doc.body?.innerText || doc.body?.textContent || "").trim();
          return { title: hTitle.slice(0, 60), text: bodyTxt, charOffset: 0 };
        }).filter(c => c.text.length > 40);
      } else {
        const fb2Ent = entries.find(e => e.name.toLowerCase().endsWith(".fb2"));
        if (fb2Ent) {
          const xml = new TextDecoder("utf-8").decode(fb2Ent.buffer);
          const parsed = parseFb2XmlToChapters(xml, baseTitle);
          bookTitle = parsed.title;
          chapters = parsed.chapters;
        }
      }
    } else if (low.endsWith(".rtf")) {
      const rtfRaw = await file.text();
      chapters = splitPlainTextToChapters(decodeRtfText(rtfRaw));
    } else if (low.endsWith(".pdf")) {
      const buf = await file.arrayBuffer();
      chapters = splitPlainTextToChapters(extractPdfTextBasic(buf));
    } else {
      const txt = await file.text();
      chapters = splitPlainTextToChapters(txt);
    }
  } catch (e) {
    uiAlert("Не удалось разобрать файл. Попробуй FB2, TXT или EPUB.");
    return;
  }

  if (!chapters.length) chapters = [{ title: "Текст", text: "Не удалось извлечь текст из файла.", charOffset: 0 }];

  const newBook = {
    id: Date.now(), title: bookTitle, folderId: activeReaderFolder === "read" ? "unread" : activeReaderFolder,
    isRead: false, lastChapterIdx: 0, chapters, quotes: []
  };
  state.readerBooks.unshift(newBook);
  saveState();
  openReaderBookDetail(newBook.id);
  showToast(`Книга «${bookTitle}» добавлена (${chapters.length} гл.)`);
}

// ==================== 16. BODY: WEIGHT, STEPS, FLO-CYCLE (LONG-PRESS + CORNER CYCLE DAY + MONTHLY HISTORY), DOCTORS (FULL CRUD) ====================
function getKbzhuTargets(dateStr = todayStr()) {
  if (state && state.profile && state.profile.dob && typeof window.calcAgeFromDob === "function") {
    state.profile.age = window.calcAgeFromDob(state.profile.dob, state.profile.age);
  }
  const w = parseFloat(state.body.weight) || 62;
  const h = parseFloat(state.profile.height) || 168;
  const age = parseInt(state.profile.age, 10) || 26;
  const genderOffset = (state.profile && state.profile.gender === "male") ? 5 : -161;
  const bmr = 10 * w + 6.25 * h - 5 * age + genderOffset;
  const stepHistVals = Object.values(state.stepsHistory || {}).filter(v => typeof v === "number" && v > 0);
  const avgSteps = (state.body.customAvgSteps && state.body.customAvgSteps > 0)
    ? state.body.customAvgSteps
    : (stepHistVals.length ? Math.round(stepHistVals.reduce((a, b) => a + b, 0) / stepHistVals.length) : (state.body.steps || 7500));
  const gymDays = parseFloat(state.body.gymDaysPerWeek) || 0;
  const gymMin = parseFloat(state.body.gymDurationMin) || 60;
  const stepBonus = (avgSteps / 1000) * 35;
  const workoutMode = (state.body && state.body.kbzhuWorkoutMode) || "manual";
  const gymBonus = workoutMode === "app"
    ? (typeof window.getWorkoutNetKcalForDate === "function" ? window.getWorkoutNetKcalForDate(dateStr) : 0)
    : (((gymDays * gymMin) / 7) * 6.5);
  const tdee = Math.round(bmr + stepBonus + gymBonus);

  const cInfo = getCycleDayAndPhase(dateStr);
  const isPmsWindow = (typeof isPartnerCycleMode === "function" && isPartnerCycleMode()) ? false : !!(cInfo.isPms || cInfo.isPeriod);
  const pctVal = (typeof state.body.deficitPct === "number" && !isNaN(state.body.deficitPct)) ? state.body.deficitPct : 15;
  let targetKcal = tdee;
  const goalMode = state.body.goalMode || "lose";
  if (goalMode !== "maintain" && !(isPmsWindow && state.pmsNormMode)) {
    if (goalMode === "lose") targetKcal = Math.round(tdee * Math.max(0.5, 1 - pctVal / 100));
    else if (goalMode === "gain") targetKcal = Math.round(tdee * (1 + pctVal / 100));
  }
  const proteinG = Math.round(w * 1.8);
  const fatG = Math.round(w * 0.9);
  const carbsG = Math.max(40, Math.round((targetKcal - proteinG * 4 - fatG * 9) / 4));
  return { bmr: Math.round(bmr), tdee, targetKcal, proteinG, fatG, carbsG, avgSteps, gymDays, gymMin, isPmsWindow };
}

function renderBody() {
  const b = state.body;
  if (!b.weight || b.weight <= 0) {
    document.getElementById("stat-weight").textContent = "— кг";
    document.getElementById("stat-goal").textContent = b.goal ? `Цель: ${b.goal} кг` : "Цель: — кг";
    document.getElementById("stat-bmi").textContent = "—";
    document.getElementById("stat-fat").textContent = b.fat ? `${b.fat}%` : "—%";
    document.getElementById("stat-norm-kcal").textContent = "— ккал";
    document.getElementById("stat-target-kcal").textContent = "— ккал";
    document.getElementById("stat-macros-line").textContent = "Нажмите «Расчёт КБЖУ» или «+ Замер», чтобы указать рост и вес";
    document.getElementById("weight-progress-label").textContent = "Нет замеров";
    document.getElementById("weight-bar").style.width = "0%";
    document.getElementById("circumferences-row").innerHTML = "";
    document.getElementById("weight-chart").innerHTML = "";
    document.getElementById("steps-display").textContent = `${(b.steps || 0).toLocaleString("ru-RU")} шагов`;
    renderCycleCalendar();
    renderDoctorsAndMeds();
    if (typeof window.onAfterRenderBodyPedometer === "function") window.onAfterRenderBodyPedometer();
    if (typeof window.renderWorkoutsCard === "function") window.renderWorkoutsCard();
    return;
  }
  const hCm = parseFloat(state.profile.height) || 168;
  const h = hCm / 100;
  const bmi = (b.weight / (h * h)).toFixed(1);
  document.getElementById("stat-weight").textContent = `${b.weight.toFixed(1)} кг`;
  document.getElementById("stat-goal").textContent = `Цель: ${b.goal.toFixed(1)} кг`;
  document.getElementById("stat-bmi").textContent = bmi;
  const bmiSub = document.querySelector("#stat-bmi + div");
  if (bmiSub) bmiSub.textContent = `ИМТ (${hCm} см)`;
  document.getElementById("stat-fat").textContent = `${b.fat.toFixed(1)}%`;

  const tgt = getKbzhuTargets(todayStr());
  const nEl = document.getElementById("stat-norm-kcal");
  const tEl = document.getElementById("stat-target-kcal");
  const mEl = document.getElementById("stat-macros-line");
  if (nEl) nEl.textContent = `${tgt.tdee} ккал`;
  if (tEl) tEl.textContent = `${tgt.targetKcal} ккал`;
  if (mEl) mEl.textContent = `Б: ${tgt.proteinG}г · Ж: ${tgt.fatG}г · У: ${tgt.carbsG}г · Ср. шаги: ${tgt.avgSteps} · Зал: ${tgt.gymDays}×${tgt.gymMin}м`;

  const startW = b.history.length ? b.history[0].w : b.weight;
  const totalToLose = Math.max(0.5, Math.abs(startW - b.goal));
  const lostSoFar = Math.max(0, Math.abs(startW - b.weight));
  const pct = Math.min(100, Math.max(5, Math.round((lostSoFar / totalToLose) * 100)));
  const diff = Math.abs(b.weight - b.goal).toFixed(1);
  document.getElementById("weight-progress-label").textContent = diff > 0.1 ? `До цели: ${diff} кг` : "Цель достигнута!";
  document.getElementById("weight-bar").style.width = pct + "%";

  const circ = [
    { l: "Грудь", v: b.chest }, { l: "Талия", v: b.waist },
    { l: "Бедро", v: b.thigh }, { l: "Рука", v: b.arm }, { l: "Бёдра", v: b.hips }
  ];
  document.getElementById("circumferences-row").innerHTML = circ.map(c => `
    <div class="sub-card" style="padding:6px 2px; margin-bottom:0;">
      <div style="font-weight:700;">${c.v}</div>
      <div style="font-size:9px; color:var(--text-muted);">${c.l}</div>
    </div>
  `).join("");

  const pts = b.history.slice(-10);
  if (pts.length > 1) {
    const minW = Math.min(...pts.map(p => p.w)) - 0.5;
    const maxW = Math.max(...pts.map(p => p.w)) + 0.5;
    const coords = pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * 300 + 10;
      const y = 65 - ((p.w - minW) / Math.max(0.1, maxW - minW)) * 55;
      return `${x},${y}`;
    }).join(" ");
    document.getElementById("weight-chart").innerHTML = `<polyline fill="none" stroke="var(--accent-main)" stroke-width="2.5" stroke-linecap="round" points="${coords}"/>` +
      pts.map((p, i) => {
        const x = (i / (pts.length - 1)) * 300 + 10;
        const y = 65 - ((p.w - minW) / Math.max(0.1, maxW - minW)) * 55;
        return `<circle cx="${x}" cy="${y}" r="3.5" fill="var(--accent-soft)"/>`;
      }).join("");
  }

  document.getElementById("steps-display").textContent = `${(b.steps || 0).toLocaleString("ru-RU")} шагов`;
  document.getElementById("steps-points-badge").textContent = `+${(b.stepsPtsClaimed || 0) * 15} б.`;
  const avgLbl = document.getElementById("steps-avg-label");
  if (avgLbl) avgLbl.textContent = isFarmModeOn() ? `Среднее: ${tgt.avgSteps.toLocaleString("ru-RU")} шаг. · 15 б. за 10 000` : `Среднее: ${tgt.avgSteps.toLocaleString("ru-RU")} шаг.`;

  const histEntries = Object.entries(state.stepsHistory || {}).sort((a, b) => a[0].localeCompare(b[0])).slice(-7);
  const svg = document.getElementById("steps-chart");
  if (svg) {
    if (!histEntries.length) {
      svg.innerHTML = `<text x="160" y="36" text-anchor="middle" fill="var(--text-muted)" font-size="11">Нет данных для построения графика</text>`;
    } else {
      const maxS = Math.max(10000, ...histEntries.map(x => x[1]));
      const bw = Math.min(28, Math.floor(260 / histEntries.length));
      svg.innerHTML = histEntries.map(([ds, cnt], i) => {
        const x = 25 + i * (300 / Math.max(1, histEntries.length));
        const bh = cnt > 0 ? Math.max(10, Math.round((cnt / maxS) * 42)) : 3;
        const y = 48 - bh;
        return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="var(--accent-main)"/>
                <text x="${x + bw / 2}" y="60" text-anchor="middle" fill="var(--text-muted)" font-size="8.5">${ds.slice(5)}</text>`;
      }).join("");
    }
  }

  const bmiSubEl = document.getElementById("stat-bmi-sub");
  if (bmiSubEl) bmiSubEl.textContent = `ИМТ (${hCm} см)`;
  const wgTitle = document.getElementById("weight-goal-title");
  if (wgTitle) wgTitle.textContent = `Прогресс к цели ${b.goal.toFixed(1)} кг`;
  renderCycleCalendar();
  renderDoctorsAndMeds();
  if (typeof window.onAfterRenderBodyPedometer === "function") window.onAfterRenderBodyPedometer();
  if (typeof window.renderWorkoutsCard === "function") window.renderWorkoutsCard();
}

function openBodyModal() {
  const b = state.body;
  document.getElementById("bm-date").value = todayStr();
  document.getElementById("bm-height").value = state.profile.height || 168;
  document.getElementById("bm-weight").value = b.weight;
  document.getElementById("bm-goal").value = b.goal;
  document.getElementById("bm-fat").value = b.fat;
  document.getElementById("bm-chest").value = b.chest;
  document.getElementById("bm-waist").value = b.waist;
  document.getElementById("bm-thigh").value = b.thigh;
  document.getElementById("bm-arm").value = b.arm;
  document.getElementById("bm-hips").value = b.hips;
  openModal("modal-body");
}

function saveBody() {
  const b = state.body;
  const dt = document.getElementById("bm-date").value || todayStr();
  const nh = parseFloat(document.getElementById("bm-height").value);
  if (!isNaN(nh) && nh > 100) state.profile.height = nh;
  const nw = parseFloat(document.getElementById("bm-weight").value);
  if (!isNaN(nw) && nw > 20) {
    b.weight = nw;
    const existing = b.history.find(x => x.date === dt);
    if (existing) existing.w = nw;
    else b.history.push({ id: Date.now(), date: dt, w: nw });
    b.history.sort((a, c) => a.date.localeCompare(c.date));
  }
  b.goal = parseFloat(document.getElementById("bm-goal").value) || b.goal;
  b.fat = parseFloat(document.getElementById("bm-fat").value) || b.fat;
  b.chest = parseFloat(document.getElementById("bm-chest").value) || b.chest;
  b.waist = parseFloat(document.getElementById("bm-waist").value) || b.waist;
  b.thigh = parseFloat(document.getElementById("bm-thigh").value) || b.thigh;
  b.arm = parseFloat(document.getElementById("bm-arm").value) || b.arm;
  b.hips = parseFloat(document.getElementById("bm-hips").value) || b.hips;
  saveState(); closeModal("modal-body"); renderBody(); renderTodayCalorieWidget(todayStr());
  showToast("Замер сохранён");
}

function openWeightHistoryModal() {
  document.getElementById("weight-history-list").innerHTML = state.body.history.slice().reverse().map(item => `
    <div class="task-row">
      <span><strong>${item.date}</strong> — ${item.w.toFixed(1)} кг</span>
      <button class="mini-icon" onclick="deleteWeightEntry(${item.id})">✕</button>
    </div>
  `).join("");
  openModal("modal-weight-history");
}

function deleteWeightEntry(id) {
  state.body.history = state.body.history.filter(x => x.id !== id);
  if (state.body.history.length) state.body.weight = state.body.history[state.body.history.length - 1].w;
  saveState(); openWeightHistoryModal(); renderBody();
}

function openStepsModal(presetDate = null) {
  const ds = presetDate || todayStr();
  document.getElementById("st-date").value = ds;
  document.getElementById("st-input").value = (state.stepsHistory && state.stepsHistory[ds]) ? state.stepsHistory[ds] : "";
  openModal("modal-steps");
}

function saveSteps() {
  const ds = document.getElementById("st-date").value || todayStr();
  const num = parseInt(document.getElementById("st-input").value, 10);
  if (isNaN(num) || num < 0) return;
  if (!state.stepsHistory) state.stepsHistory = {};
  state.stepsHistory[ds] = num;
  if (ds === todayStr()) {
    state.body.steps = num;
    state.body.stepsDate = ds;
    const blocks = Math.floor(num / 10000);
    const diff = blocks - (state.body.stepsPtsClaimed || 0);
    if (diff > 0) {
      state.body.stepsPtsClaimed = blocks;
      closeModal("modal-steps");
      saveState(); renderBody();
      earnAction(diff * 15, `Шаги: ${num.toLocaleString("ru-RU")}`, { habitId: 404 });
      return;
    }
  }
  closeModal("modal-steps");
  saveState(); renderBody();
  showToast(`Шаги за ${ds}: ${num.toLocaleString("ru-RU")}`);
}

function openStepsHistoryModal() {
  const entries = Object.entries(state.stepsHistory || {}).sort((a, b) => b[0].localeCompare(a[0]));
  document.getElementById("steps-history-list").innerHTML = entries.length ? entries.map(([ds, cnt]) => `
    <div class="task-row" style="padding:7px 4px;">
      <span><strong>${ds}</strong> — ${Number(cnt).toLocaleString("ru-RU")} шагов</span>
      <div style="display:flex; gap:4px;">
        <button class="mini-icon" onclick="closeModal('modal-steps-history'); openStepsModal('${ds}')" title="Изменить">✎</button>
        <button class="mini-icon" onclick="deleteStepsDay('${ds}')" title="Удалить">✕</button>
      </div>
    </div>
  `).join("") : `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Записей шагов пока нет.</div>`;
  openModal("modal-steps-history");
}

function deleteStepsDay(ds) {
  delete state.stepsHistory[ds];
  if (ds === todayStr()) { state.body.steps = 0; state.body.stepsPtsClaimed = 0; }
  saveState(); openStepsHistoryModal(); renderBody();
}

async function editTodaySteps() {
  const val = await uiPrompt("Введите количество шагов за сегодня:", state.body.steps || 0);
  if (val === null) return;
  const num = Math.max(0, parseInt(val) || 0);
  state.body.steps = num;
  state.body.stepsDate = todayStr();
  saveState(); renderBody();
}

// Flo-Style Cycle Calendar (Long-Press Period Toggle + Corner Cycle Day + Monthly Cycle History)
const CYCLE_SYMPTOMS = ["Головная боль", "Тянет живот", "Отёки", "Усталость", "Прилив сил", "Перепады настроения"];

function getCycleBlocks() {
  const days = [...new Set(state.cycle.periodDays || [])].sort();
  const blocks = [];
  days.forEach(ds => {
    const last = blocks[blocks.length - 1];
    if (!last) {
      blocks.push({ start: ds, end: ds, days: [ds] });
    } else {
      const gap = diffDaysStr(last.end, ds);
      if (gap <= 2) {
        last.end = ds;
        last.days.push(ds);
      } else {
        blocks.push({ start: ds, end: ds, days: [ds] });
      }
    }
  });
  for (let i = 0; i < blocks.length; i++) {
    blocks[i].duration = diffDaysStr(blocks[i].start, blocks[i].end) + 1;
    blocks[i].cycleLength = (i + 1 < blocks.length) ? diffDaysStr(blocks[i].start, blocks[i + 1].start) : null;
  }
  return blocks;
}

function recalcAdaptiveCycleLength() {
  if (!state || !state.cycle) return;
  const blocks = getCycleBlocks();
  if (blocks.length) {
    state.cycle.lastStart = blocks[blocks.length - 1].start;
  }
  const realLengths = [];
  for (let i = 1; i < blocks.length; i++) {
    const gap = diffDaysStr(blocks[i - 1].start, blocks[i].start);
    if (gap >= 18 && gap <= 60) realLengths.push(gap);
  }
  if (realLengths.length) {
    const recent = realLengths.slice(-6);
    state.cycle.length = Math.round(recent.reduce((a, b) => a + b, 0) / recent.length);
  }
  const realDurs = blocks.map(b => b.duration).filter(d => d >= 2 && d <= 10);
  if (realDurs.length >= 2) {
    const recentD = realDurs.slice(-6);
    state.cycle.duration = Math.round(recentD.reduce((a, b) => a + b, 0) / recentD.length);
  }
}

function _computeBaseCyclePhase(dateStr) {
  const len = Math.max(18, parseInt(state.cycle.length, 10) || 28);
  const dur = Math.max(1, parseInt(state.cycle.duration, 10) || 4);
  const td = todayStr();
  const periodSet = new Set(state.cycle.periodDays || []);
  const blocks = getCycleBlocks();
  const isActualPeriod = periodSet.has(dateStr);

  let cycleDay = 1;
  let isPredictedPeriod = false;
  let isDelay = false;
  let delayDays = 0;

  if (blocks.length > 0) {
    let refIdx = -1;
    for (let i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i].start <= dateStr) {
        refIdx = i;
        break;
      }
    }
    if (refIdx !== -1) {
      const refBlock = blocks[refIdx];
      const nextBlock = refIdx + 1 < blocks.length ? blocks[refIdx + 1] : null;
      const diff = diffDaysStr(refBlock.start, dateStr);

      if (nextBlock) {
        // Completed cycle between two real starts: never wrap around or inject fake 1д/2д
        cycleDay = diff + 1;
      } else {
        // Ongoing cycle after the latest real start
        const todayDiff = diffDaysStr(refBlock.start, td);
        if (dateStr <= td) {
          cycleDay = diff + 1;
          if (!isActualPeriod && cycleDay > len) {
            isDelay = true;
            delayDays = cycleDay - len;
          }
        } else {
          // Future date after today
          if (todayDiff >= len) {
            // Currently in delay: shift forecast to start from tomorrow
            const forecastStart = addDaysToStr(td, 1);
            const fDiff = diffDaysStr(forecastStart, dateStr);
            cycleDay = (fDiff % len) + 1;
            if (!isActualPeriod && cycleDay <= dur) isPredictedPeriod = true;
          } else if (diff < len) {
            cycleDay = diff + 1;
          } else {
            cycleDay = ((diff - len) % len) + 1;
            if (!isActualPeriod && cycleDay <= dur) isPredictedPeriod = true;
          }
        }
      }
    } else {
      const diff = diffDaysStr(blocks[0].start, dateStr);
      cycleDay = (((diff % len) + len) % len) + 1;
    }
  } else {
    const startStr = state.cycle.lastStart || td;
    const diff = diffDaysStr(startStr, dateStr);
    cycleDay = (((diff % len) + len) % len) + 1;
    if (dateStr > td && cycleDay <= dur) isPredictedPeriod = true;
    else if (dateStr <= td && diff >= len) {
      cycleDay = diff + 1;
      isDelay = true;
      delayDays = cycleDay - len;
    }
  }

  const ovulDay = Math.max(10, len - 14);
  const isPms = !isActualPeriod && !isPredictedPeriod && !isDelay && (cycleDay >= len - 2 && cycleDay <= len);

  if (isActualPeriod) {
    return { day: cycleDay, phase: "Менструация", cls: "period", isPeriod: true, isPms: false, isDelay: false, delayDays: 0, hint: "Менструация." };
  }
  if (isDelay) {
    return { day: cycleDay, phase: `Задержка (+${delayDays} дн.)`, cls: "period-pred", isPeriod: false, isPms: true, isDelay: true, delayDays, hint: `Ожидаются месячные (задержка ${delayDays} дн.). Отметьте начало, если они начались.` };
  }
  if (isPredictedPeriod) {
    return { day: cycleDay, phase: "Прогноз месячных", cls: "period-pred", isPeriod: true, isPms: false, isDelay: false, delayDays: 0, hint: "Прогнозируемые дни менструации по средней длине цикла." };
  }
  if (cycleDay < ovulDay - 2) {
    return { day: cycleDay, phase: "Фолликулярная фаза", cls: "", isPeriod: false, isPms: false, isDelay: false, delayDays: 0, hint: "Фолликулярная фаза цикла." };
  }
  if (cycleDay <= ovulDay + 1) {
    return { day: cycleDay, phase: "Овуляция", cls: "ovul", isPeriod: false, isPms: false, isDelay: false, delayDays: 0, hint: "Период овуляции." };
  }
  return { day: cycleDay, phase: "Лютеиновая фаза", cls: "luteal", isPeriod: false, isPms, isDelay: false, delayDays: 0, hint: "Лютеиновая фаза цикла." };
}

function getCycleDayAndPhase(dateStr) {
  let info = _computeBaseCyclePhase(dateStr);
  const ovulDays = Array.isArray(state.cycle && state.cycle.ovulationDays) ? state.cycle.ovulationDays : [];
  if (ovulDays.length && !(info.isPeriod && (state.cycle.periodDays || []).includes(dateStr))) {
    let matchedOvul = null;
    for (let i = ovulDays.length - 1; i >= 0; i--) {
      const diff = diffDaysStr(ovulDays[i], dateStr);
      if (diff >= -2 && diff <= 20) { matchedOvul = { ds: ovulDays[i], diff }; break; }
    }
    if (matchedOvul) {
      const dur = state.cycle.duration || 4;
      if (matchedOvul.diff === 0) info = { ...info, phase: "Овуляция (подтверждена)", cls: "ovul", isPeriod: false, isPms: false, hint: "Отмеченный день овуляции. Следующие месячные ожидаются через ~14 дней." };
      else if (matchedOvul.diff >= -2 && matchedOvul.diff <= 1) info = { ...info, phase: "Фертильное окно (по отметке)", cls: "ovul", isPeriod: false, isPms: false, hint: "Дни вокруг отмеченной овуляции." };
      else if (matchedOvul.diff >= 2 && matchedOvul.diff <= 11) info = { ...info, phase: "Лютеиновая фаза", cls: "luteal", isPeriod: false, isPms: false, hint: `После овуляции (${matchedOvul.diff}-й дпо).` };
      else if (matchedOvul.diff >= 12 && matchedOvul.diff <= 14) info = { ...info, phase: "ПМС (по овуляции)", cls: "luteal", isPeriod: false, isPms: true, hint: "Ожидаются месячные через пару дней после овуляции." };
      else if (matchedOvul.diff >= 15 && matchedOvul.diff < 15 + dur) info = { ...info, phase: "Прогноз месячных (по овуляции)", cls: "period-pred", isPeriod: true, isPms: false, hint: "Сдвинутый прогноз менструации от даты подтверждённой овуляции." };
    }
  }
  if (typeof isPartnerCycleMode === "function" && isPartnerCycleMode()) {
    const pc = state.profile.partnerCycle;
    const pName = pc.partnerName || "Партнёрша";
    const pmsTip = pc.pmsHint || "Проявить заботу";
    if (info.isPeriod) info.hint = `${pName}: дни менструации. Больше тепла и спокойных планов.`;
    else if (info.isPms) info.hint = `У ${pName} начинается ПМС. Подсказка: ${pmsTip}.`;
    else if (info.cls === "ovul") info.hint = `${pName}: период овуляции и высокой энергии.`;
    else info.hint = `${pName}: ${info.phase.toLowerCase()}.`;
  }
  return info;
}

function shiftCycleMonth(delta) {
  cycleViewDate = new Date(cycleViewDate.getFullYear(), cycleViewDate.getMonth() + delta, 1);
  renderCycleCalendar();
}

function jumpCycleToMonth(ds) {
  const [y, m] = ds.split("-").map(Number);
  cycleViewDate = new Date(y, m - 1, 1);
  selectedCycleDayStr = ds;
  renderCycleCalendar();
}

let cyclePressTimer = null;
let cycleLongPressed = false;
function startCycleDayPress(ds) {
  cycleLongPressed = false;
  clearTimeout(cyclePressTimer);
  cyclePressTimer = setTimeout(() => {
    cycleLongPressed = true;
    haptic(28);
    togglePeriodDay(ds);
  }, 420);
}
function cancelCycleDayPress() {
  clearTimeout(cyclePressTimer);
}
function handleCycleCellClick(ds) {
  if (cycleLongPressed) {
    cycleLongPressed = false;
    return;
  }
  selectCycleDay(ds);
}

function togglePeriodDay(ds) {
  if (!Array.isArray(state.cycle.periodDays)) state.cycle.periodDays = [];
  const idx = state.cycle.periodDays.indexOf(ds);
  if (idx === -1) {
    state.cycle.periodDays.push(ds);
    state.cycle.periodDays.sort();
    recalcAdaptiveCycleLength();
    showToast(`Отмечены месячные: ${fmtDdMm(ds)}`);
  } else {
    state.cycle.periodDays.splice(idx, 1);
    recalcAdaptiveCycleLength();
    showToast(`Отметка снята: ${fmtDdMm(ds)}`);
  }
  selectedCycleDayStr = ds;
  saveState();
  renderAll();
}

function cancelPeriodBlock(ds) {
  if (!Array.isArray(state.cycle.periodDays)) return;
  const blocks = getCycleBlocks();
  const blk = blocks.find(b => ds >= b.start && ds <= b.end);
  if (!blk) {
    togglePeriodDay(ds);
    return;
  }
  const rmSet = new Set(blk.days);
  state.cycle.periodDays = state.cycle.periodDays.filter(d => !rmSet.has(d));
  recalcAdaptiveCycleLength();
  saveState();
  renderAll();
  showToast(`Период (${fmtDdMm(blk.start)}–${fmtDdMm(blk.end)}) отменён`);
}

function renderCycleCalendar() {
  const partnerMode = typeof isPartnerCycleMode === "function" && isPartnerCycleMode();
  const titleEl = document.getElementById("cycle-card-title");
  const gynBtn = document.getElementById("btn-gynecologist-summary");
  if (titleEl) {
    titleEl.textContent = partnerMode ? `Цикл: ${state.profile.partnerCycle.partnerName || "Партнёрша"}` : "Календарь цикла";
  }
  if (gynBtn) gynBtn.style.display = partnerMode ? "none" : "inline-flex";
  const tdInfo = getCycleDayAndPhase(todayStr());
  document.getElementById("flo-day-num").textContent = tdInfo.day;
  document.getElementById("flo-phase-title").textContent = `${tdInfo.phase} · ${tdInfo.day}-й день цикла`;
  document.getElementById("flo-phase-hint").textContent = tdInfo.hint;

  const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  const y = cycleViewDate.getFullYear(), m = cycleViewDate.getMonth();
  document.getElementById("cycle-month-label").textContent = `${months[m]} ${y}`;

  const firstDay = new Date(y, m, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(y, m + 1, 0).getDate();

  let html = "";
  for (let i = 0; i < offset; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const info = getCycleDayAndPhase(ds);
    const log = state.cycle.logs[ds];
    const hasSymp = log && ((log.symptoms && log.symptoms.length) || log.note);
    const isSel = selectedCycleDayStr === ds;
    html += `<div class="cycle-cell ${info.cls} ${isSel ? 'selected-day' : ''}"
      oncontextmenu="return false;"
      ontouchstart="startCycleDayPress('${ds}')"
      ontouchend="cancelCycleDayPress()"
      ontouchmove="cancelCycleDayPress()"
      onmousedown="startCycleDayPress('${ds}')"
      onmouseup="cancelCycleDayPress()"
      onmouseleave="cancelCycleDayPress()"
      onclick="handleCycleCellClick('${ds}')">
      <span class="cycle-day-corner">${info.day}д</span>
      <span class="cycle-date-num">${d}</span>
      ${hasSymp ? `<span class="symp-dot"></span>` : ""}
    </div>`;
  }
  document.getElementById("cycle-calendar").innerHTML = html;
  const delayPrompt = document.getElementById("cycle-delay-prompt");
  if (delayPrompt) {
    const td = todayStr();
    const actualToday = (state.cycle.periodDays || []).includes(td);
    if (!partnerMode && !actualToday && (tdInfo.isDelay || tdInfo.day >= (state.cycle.length || 28))) {
      delayPrompt.style.display = "flex";
      delayPrompt.innerHTML = `
        <span style="font-size:12px; flex:1;">${tdInfo.isDelay ? `Задержка +${tdInfo.delayDays} дн. — месячные начались?` : "Сегодня ожидается начало цикла."}</span>
        <button type="button" class="btn btn-pill" style="padding:4px 10px; font-size:11px; flex-shrink:0;" onclick="togglePeriodDay('${td}')">Начались сегодня</button>
      `;
    } else {
      delayPrompt.style.display = "none";
      delayPrompt.innerHTML = "";
    }
  }
  renderCycleDayBar();
  renderCycleHistoryList();
  if (typeof window.enhanceCycleCalendarHero === "function") window.enhanceCycleCalendarHero();
}

function selectCycleDay(ds) {
  selectedCycleDayStr = ds;
  renderCycleCalendar();
}

function renderCycleDayBar() {
  const ds = selectedCycleDayStr;
  const info = getCycleDayAndPhase(ds);
  const isMarked = (state.cycle.periodDays || []).includes(ds);
  const log = state.cycle.logs[ds] || { symptoms: [], note: "" };
  const energyOnDay = state.energyLog[ds];
  const energyMap = { survival: "Лёгкий", normal: "Обычный", turbo: "Активный" };

  document.getElementById("cycle-selected-day-bar").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
      <strong style="font-size:12.5px;">${ds} · ${info.day}-й день (${info.phase})</strong>
      <div style="display:flex; gap:5px; flex-wrap:wrap;">
        <button type="button" class="btn ${isMarked ? 'btn-danger' : ''} btn-pill" style="padding:4px 10px; font-size:11px;" onclick="togglePeriodDay('${ds}')">
          ${isMarked ? "✕ Убрать день" : (info.isDelay ? "Начались в этот день" : "Отметить месячные")}
        </button>
        ${isMarked ? `<button type="button" class="btn btn-ghost btn-pill" style="padding:4px 9px; font-size:11px; color:var(--danger); border-color:var(--danger);" onclick="cancelPeriodBlock('${ds}')">Отменить период</button>` : ""}
      </div>
    </div>
    ${energyOnDay ? `<div style="font-size:11px; color:var(--accent-soft); margin-bottom:6px;">Режим энергии в этот день: <strong>${energyMap[energyOnDay]}</strong></div>` : ""}
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:8px;">
      ${CYCLE_SYMPTOMS.map(s => {
        const active = (log.symptoms || []).includes(s);
        return `<span class="seg-pill ${active ? 'active' : ''}" style="padding:4px 9px; font-size:11px;" onclick="toggleCycleSymptom('${ds}', '${escapeAttr(s)}')">${s}</span>`;
      }).join("")}
    </div>
    <input type="text" class="input" style="margin-bottom:0; font-size:12px; padding:6px 10px;" value="${escapeAttr(log.note || "")}" placeholder="Заметка по самочувствию за день..." onchange="saveCycleDayNote('${ds}', this.value)">
  `;
  const _bar = document.getElementById("cycle-selected-day-bar");
  if (_bar) {
    const _ds = selectedCycleDayStr;
    const _isOvul = (state.cycle.ovulationDays || []).includes(_ds);
    const _headerRow = _bar.querySelector("div");
    if (_headerRow && !document.getElementById("btn-toggle-ovul")) {
      const btn = document.createElement("button");
      btn.id = "btn-toggle-ovul";
      btn.className = `btn ${_isOvul ? "ovul-badge" : "btn-ghost"} btn-pill`;
      btn.style.cssText = "padding:4px 10px; font-size:11px;";
      btn.textContent = _isOvul ? "✕ Убрать овуляцию" : "Отметить овуляцию";
      btn.onclick = () => toggleOvulationDay(_ds);
      _headerRow.appendChild(btn);
    }
    if (typeof isPartnerCycleMode === "function" && isPartnerCycleMode()) {
      const pills = _bar.querySelector(".seg-pill")?.parentElement;
      if (pills) pills.style.display = "none";
    }
  }
  if (typeof window.enhanceCycleDayBarUI === "function") window.enhanceCycleDayBarUI();
}

function renderCycleHistoryList() {
  const box = document.getElementById("cycle-history-list");
  if (!box) return;
  const blocks = getCycleBlocks().slice().reverse();
  const cntBadge = document.getElementById("cycle-hist-count");
  if (cntBadge) cntBadge.textContent = blocks.length;
  if (!blocks.length) {
    box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted);">Отметьте дни менструации в календаре — здесь появится история циклов по месяцам.</div>`;
    return;
  }
  const monthNames = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  box.innerHTML = blocks.map(blk => {
    const [y, m] = blk.start.split("-").map(Number);
    const mTitle = `${monthNames[m - 1]} ${y}`;
    const cycleInfo = blk.cycleLength ? `Цикл: ${blk.cycleLength} дн.` : `Текущий цикл (${diffDaysStr(blk.start, todayStr()) + 1}-й дн.)`;
    return `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:pointer; padding:9px 11px;" onclick="jumpCycleToMonth('${blk.start}')">
        <div>
          <div style="font-weight:700; font-size:12.5px;">${mTitle} <span style="font-weight:400; color:var(--text-muted);">(${blk.start.slice(5)} — ${blk.end.slice(5)})</span></div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Месячные: <strong>${blk.duration} дн.</strong> · ${cycleInfo}</div>
        </div>
        <span class="tag-pill">Открыть ▸</span>
      </div>
    `;
  }).join("");
}

function toggleCycleSymptom(ds, symp) {
  if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "" };
  const arr = state.cycle.logs[ds].symptoms;
  const idx = arr.indexOf(symp);
  if (idx === -1) arr.push(symp);
  else arr.splice(idx, 1);
  saveState(); renderCycleCalendar();
}

function saveCycleDayNote(ds, val) {
  if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "" };
  state.cycle.logs[ds].note = val.trim();
  saveState();
}

function openCycleModal() {
  document.getElementById("cy-len").value = state.cycle.length || 28;
  document.getElementById("cy-dur").value = state.cycle.duration || 4;
  openModal("modal-cycle");
}

function saveCycle() {
  state.cycle.length = parseInt(document.getElementById("cy-len").value) || 28;
  state.cycle.duration = parseInt(document.getElementById("cy-dur").value) || 4;
  saveState(); closeModal("modal-cycle"); renderCycleCalendar();
}

function showGynecologistSummary() {
  const medLines = [];
  Object.entries(state.cycle.logs || {}).forEach(([ds, l]) => {
    if (l && Array.isArray(l.unplannedMeds) && l.unplannedMeds.length) {
      medLines.push(`${ds}: ${l.unplannedMeds.map((m) => m.name + (m.dose ? " " + m.dose : "")).join(", ")}`);
    }
  });
  if (medLines.length) {
    const blocks = typeof getCycleBlocks === "function" ? getCycleBlocks() : [];
    const lastBlk = blocks[blocks.length - 1];
    return uiAlert(
      `Сводка для врача:\n• Последние месячные: ${lastBlk ? `${lastBlk.start} — ${lastBlk.end} (${lastBlk.duration} дн.)` : state.cycle.lastStart || "—"}\n• Средняя длина цикла: ${state.cycle.length || 28} дн.\n• Незапланированные лекарства:\n${medLines.slice(-10).join("\n")}`
    );
  }
  const blocks = getCycleBlocks();
  const completedLens = blocks.filter(b => b.cycleLength).map(b => b.cycleLength);
  const avgLen = completedLens.length ? Math.round(completedLens.reduce((a, b) => a + b, 0) / completedLens.length) : (state.cycle.length || 28);
  const sympCount = {};
  Object.values(state.cycle.logs || {}).forEach(l => {
    (l.symptoms || []).forEach(s => { sympCount[s] = (sympCount[s] || 0) + 1; });
  });
  const topSymp = Object.entries(sympCount).sort((a, b) => b[1] - a[1]).map(x => `${x[0]} (${x[1]} дн.)`).join(", ") || "не отмечались";
  const lastBlk = blocks[blocks.length - 1];
  uiAlert(`Сводка для врача:\n• Последние месячные: ${lastBlk ? `${lastBlk.start} — ${lastBlk.end} (${lastBlk.duration} дн.)` : state.cycle.lastStart}\n• Средняя длина цикла: ${avgLen} дн.\n• Частые симптомы: ${topSymp}`);
}

// Doctors & Medications (Full Edit/Delete of Doctor, Groups like Ортодонт/Хирург, and Subitems)
function deleteMedication(id) {
  if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "medications", id);
  const prefix = `${id}_`;
  (state.tasks || []).filter(t => t.medKey && t.medKey.startsWith(prefix) && !t.done).forEach(t => {
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "tasks", t.id);
  });
  state.tasks = (state.tasks || []).filter(t => !(t.medKey && t.medKey.startsWith(prefix) && !t.done));
  state.medications = (state.medications || []).filter(x => x.id !== id);
  saveState();
  renderDoctorsAndMeds();
  renderToday();
  renderProgressCalendar();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("График приёма удалён");
}

function renderDoctorsAndMeds() {
  const schemeNames = { daily: "ежедневно", eod: "через день", alt_dose: "чередование доз", weekdays: "по дням недели", monthly_dates: "по датам" };
  const medBox = document.getElementById("medications-list");
  medBox.innerHTML = (state.medications || []).map(m => `
    <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div>
        <div style="font-weight:700; font-size:13px;">${escapeHtml(m.name)} <span class="tag-pill">${escapeHtml(m.meal)}</span></div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
          Курс: с ${m.startDate || todayStr()} (${m.durationDays || 14} дн., ${schemeNames[m.scheme || "daily"]}) · ${m.slots.map(s => `${s.label} ${s.time}`).join(", ")}
        </div>
      </div>
      <div style="display:flex; gap:4px; flex-shrink:0;">
        <button type="button" class="mini-icon" onclick="openMedModal(${m.id})" title="Редактировать график">✎</button>
        <button type="button" class="mini-icon" onclick="deleteMedication(${m.id})" title="Удалить">✕</button>
      </div>
    </div>
  `).join("");

  document.getElementById("doctors-list").innerHTML = state.doctors.map(d => `
    <div class="sub-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:6px;">
        <strong style="font-size:14px;">${escapeHtml(d.name)}</strong>
        <div style="display:flex; gap:4px;">
          <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10.5px;" onclick="editDoctorMeta(${d.id})">+ Заметка</button>
          <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10.5px;" onclick="addDoctorGroup(${d.id})">+ Пункт</button>
          <button class="mini-icon" onclick="deleteDoctor(${d.id})" title="Удалить врача">✕</button>
        </div>
      </div>
      ${d.prep ? `<div style="font-size:11px; color:var(--accent-soft); background:var(--banner-bg); padding:5px 8px; border-radius:8px; margin-bottom:8px; cursor:pointer;" onclick="editDoctorMeta(${d.id})"> Подготовка: ${escapeHtml(d.prep)}</div>` : ""}
      ${(d.groups || []).map((grp, gIdx) => `
        <div style="margin-top:6px; padding:7px 9px; border-radius:11px; background:rgba(128,128,128,0.05); border:1px solid var(--border-color);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
            <strong style="font-size:12.5px; color:var(--accent-soft);">${escapeHtml(grp.title)}</strong>
            <div style="display:flex; gap:4px;">
              <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="addDoctorSubitem(${d.id}, ${gIdx})">+ Подпункт</button>
              <button class="mini-icon" style="width:23px; height:23px; font-size:11px;" onclick="editDoctorGroup(${d.id}, ${gIdx})">✎</button>
              <button class="mini-icon" style="width:23px; height:23px; font-size:11px;" onclick="deleteDoctorGroup(${d.id}, ${gIdx})">✕</button>
            </div>
          </div>
          ${(grp.subitems || []).map((sub, sIdx) => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:5px 0; border-top:1px solid var(--border-color); font-size:12px;">
              <div style="display:flex; align-items:center; gap:7px; flex:1; min-width:0; cursor:pointer;" onclick="toggleDoctorSubitem(${d.id}, ${gIdx}, ${sIdx})">
                <div class="chk ${sub.done ? "done" : ""}" style="width:18px; height:18px; font-size:11px;">${sub.done ? "✓" : ""}</div>
                <span style="${sub.done ? "text-decoration:line-through; color:var(--text-muted);" : ""}">${escapeHtml(sub.name)} <span style="color:var(--text-muted); font-size:10.5px;">(+${sub.pts || 10} б.)</span></span>
              </div>
              <div style="display:flex; gap:3px; align-items:center;">
                <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="pushSubitemToToday(${d.id}, ${gIdx}, ${sIdx})">В план</button>
                <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="editDoctorSubitem(${d.id}, ${gIdx}, ${sIdx})">✎</button>
                <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteDoctorSubitem(${d.id}, ${gIdx}, ${sIdx})">✕</button>
              </div>
            </div>
          `).join("")}
        </div>
      `).join("")}
    </div>
  `).join("");
  if (typeof window.applyCollapsibleDoctorsUI === "function") window.applyCollapsibleDoctorsUI();
  if (typeof window.renderMedicalFilesList === "function") window.renderMedicalFilesList();
}

async function editDoctorMeta(docId) {
  const d = state.doctors.find(x => x.id === docId);
  if (!d) return;
  const nn = await uiPrompt("Название врача или направления:", d.name);
  if (nn && nn.trim()) d.name = nn.trim();
  const p = await uiPrompt("Памятка подготовки к приёму / анализу:", d.prep || "");
  if (p !== null) d.prep = p.trim();
  saveState(); renderDoctorsAndMeds();
}

async function addDoctorGroup(docId) {
  const d = state.doctors.find(x => x.id === docId);
  if (!d) return;
  const title = await uiPrompt("Название пункта (например: Ортодонт или Анализы):");
  if (!title || !title.trim()) return;
  if (!d.groups) d.groups = [];
  d.groups.push({ id: Date.now(), title: title.trim(), subitems: [{ id: Date.now() + 1, name: "Приём / процедура", pts: 10, done: false }] });
  saveState(); renderDoctorsAndMeds();
}

async function editDoctorGroup(docId, gIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  if (!grp) return;
  const nn = await uiPrompt("Новое название пункта:", grp.title);
  if (nn && nn.trim()) {
    grp.title = nn.trim();
    saveState(); renderDoctorsAndMeds();
  }
}

function deleteDoctorGroup(docId, gIdx) {
  const d = state.doctors.find(x => x.id === docId);
  if (!d || !d.groups) return;
  d.groups.splice(gIdx, 1);
  saveState(); renderDoctorsAndMeds();
}

async function addDoctorSubitem(docId, gIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  if (!grp) return;
  const name = await uiPrompt("Название подпункта (процедуры или анализа):");
  if (!name || !name.trim()) return;
  const pts = isFarmModeOn() ? (parseFloat(await uiPrompt("Баллы за выполнение:", "10")) || 10) : 0;
  grp.subitems.push({ id: Date.now(), name: name.trim(), pts, done: false });
  saveState(); renderDoctorsAndMeds();
}

async function editDoctorSubitem(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const sub = d && d.groups && d.groups[gIdx] && d.groups[gIdx].subitems[sIdx];
  if (!sub) return;
  const nn = await uiPrompt("Название подпункта:", sub.name);
  if (nn && nn.trim()) sub.name = nn.trim();
  const np = isFarmModeOn() ? await uiPrompt("Баллы за выполнение:", sub.pts || 10) : String(sub.pts || 0);
  if (np !== null && !isNaN(parseFloat(np))) sub.pts = parseFloat(np);
  saveState(); renderDoctorsAndMeds();
}

function deleteDoctorSubitem(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  if (!grp) return;
  grp.subitems.splice(sIdx, 1);
  saveState(); renderDoctorsAndMeds();
}

function addDoctor() {
  const name = document.getElementById("doc-name").value.trim();
  const items = document.getElementById("doc-items").value.split(",").map(s => s.trim()).filter(Boolean);
  const prep = document.getElementById("doc-prep").value.trim();
  if (!name) return;
  const groups = (items.length ? items : ["Приём"]).map((v, i) => ({
    id: Date.now() + i + 1,
    title: v,
    subitems: [{ id: Date.now() + i * 10 + 2, name: v, pts: 10, done: false }]
  }));
  state.doctors.push({ id: Date.now(), name, prep, groups });
  document.getElementById("doc-name").value = "";
  document.getElementById("doc-items").value = "";
  document.getElementById("doc-prep").value = "";
  saveState(); closeModal("modal-doctor"); renderDoctorsAndMeds();
}

function toggleDoctorSubitem(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  const sub = grp && grp.subitems[sIdx];
  if (!sub) return;
  sub.done = !sub.done;
  if (sub.done) {
    earnAction(sub.pts || 10, `${d.name} (${grp.title}): ${sub.name}`, {
      habitId: 510, doctorId: docId, doctorLink: { docId, gIdx, sIdx }
    });
  } else {
    saveState(); renderDoctorsAndMeds();
  }
}

function pushSubitemToToday(docId, gIdx, sIdx) {
  const d = state.doctors.find(x => x.id === docId);
  const grp = d && d.groups && d.groups[gIdx];
  const sub = grp && grp.subitems[sIdx];
  if (!sub) return;
  openTaskModal(null, `${d.name} (${grp.title}): ${sub.name}`, sub.pts || 10, { doctorLink: { docId, gIdx, sIdx } });
}

async function deleteDoctor(id) {
  if (!await uiConfirm("Удалить карточку врача?")) return;
  state.doctors = state.doctors.filter(x => x.id !== id);
  saveState(); renderDoctorsAndMeds();
}

// --- Видимость калорий, календарь лекарств, ручная овуляция, память порций и сворачиваемые врачи ---
(function() {
  // ---------- 3. CALORIES MODULE TOGGLE + MALE PARTNER CYCLE VISIBILITY ----------
  window.applyCalorieVisibility = function() {
    if (!state.sectionConfig) state.sectionConfig = {};
    const showCal = state.sectionConfig.calories !== false;
    const w = document.getElementById("today-calorie-widget");
    if (w) w.style.display = showCal ? "block" : "none";
    const chk = document.getElementById("chk-show-calories");
    if (chk) chk.checked = showCal;
  };
  window.toggleCaloriesModule = function(on) {
    if (!state.sectionConfig) state.sectionConfig = {};
    state.sectionConfig.calories = !!on;
    saveState();
    applyCalorieVisibility();
  };

  window.syncMaleCycleVisibility = function() {
    const g = state.profile && state.profile.gender;
    const partnerOn = !!(state.profile && state.profile.partnerCycle && state.profile.partnerCycle.enabled);
    const cycCard = document.getElementById("body-mod-cycle");
    const calLayerCyc = document.getElementById("cal-layer-cycle");
    if (g === "male" && !partnerOn) {
      if (cycCard) cycCard.style.display = "none";
      if (calLayerCyc) calLayerCyc.style.display = "none";
    } else if (state.sectionConfig && state.sectionConfig.body && state.sectionConfig.body.cycle !== false) {
      if (cycCard) cycCard.style.display = "block";
      if (calLayerCyc) calLayerCyc.style.display = "inline-flex";
    }
  };


  // ---------- 6. MEDICATIONS: MONTHLY DATE CALENDAR + OPTIONAL POINTS (DEFAULT 0) ----------
  let medCalYear = new Date().getFullYear();
  let medCalMonth = new Date().getMonth();
  let medPickedDates = new Set();

  window.renderMedCalendarPicker = function() {
    const lbl = document.getElementById("med-cal-month-lbl");
    const grid = document.getElementById("med-cal-grid");
    const cnt = document.getElementById("med-cal-picked-cnt");
    if (!lbl || !grid) return;
    const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
    lbl.textContent = `${months[medCalMonth]} ${medCalYear}`;
    const firstDow = (new Date(medCalYear, medCalMonth, 1).getDay() + 6) % 7;
    const daysInM = new Date(medCalYear, medCalMonth + 1, 0).getDate();
    let htmlStr = "";
    for (let i = 0; i < firstDow; i++) htmlStr += `<div></div>`;
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${medCalYear}-${String(medCalMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const picked = medPickedDates.has(ds);
      htmlStr += `<div class="med-cal-day ${picked ? "picked" : ""}" onclick="toggleMedCalDate('${ds}')">${d}</div>`;
    }
    grid.innerHTML = htmlStr;
    if (cnt) cnt.textContent = `Выбрано дат: ${medPickedDates.size}`;
  };
  window.shiftMedCalMonth = function(delta) {
    medCalMonth += delta;
    if (medCalMonth < 0) { medCalMonth = 11; medCalYear--; }
    if (medCalMonth > 11) { medCalMonth = 0; medCalYear++; }
    renderMedCalendarPicker();
  };
  window.toggleMedCalDate = function(ds) {
    if (medPickedDates.has(ds)) medPickedDates.delete(ds);
    else medPickedDates.add(ds);
    renderMedCalendarPicker();
  };
  window.clearMedCalDates = function() {
    medPickedDates.clear();
    renderMedCalendarPicker();
  };

  window.onMedSchemeChange = function() {
    const sc = document.getElementById("med-scheme").value;
    const mCal = document.getElementById("med-monthly-cal-wrap");
    const rWrap = document.getElementById("med-range-wrap");
    const altWrap = document.getElementById("med-alt-dose-wrap");
    const wdWrap = document.getElementById("med-weekdays-wrap");
    if (mCal) mCal.style.display = sc === "monthly_dates" ? "block" : "none";
    if (rWrap) rWrap.style.display = sc === "monthly_dates" ? "none" : "grid";
    if (altWrap) altWrap.style.display = sc === "alt_dose" ? "grid" : "none";
    if (wdWrap) wdWrap.style.display = sc === "weekdays" ? "block" : "none";
    if (sc === "monthly_dates") renderMedCalendarPicker();
  };

  window.openMedModal = function(editId = null) {
    const editInp = document.getElementById("med-edit-id");
    const titleEl = document.getElementById("med-modal-title");
    const saveBtn = document.getElementById("med-save-btn");
    const existing = editId ? (state.medications || []).find(m => String(m.id) === String(editId)) : null;

    if (editInp) editInp.value = existing ? String(existing.id) : "";
    if (titleEl) titleEl.textContent = existing ? "Редактировать график приёма" : "Лекарство и схема приёма";
    if (saveBtn) saveBtn.textContent = existing ? "Сохранить изменения" : "Сохранить препарат";

    document.getElementById("med-name").value = existing ? (existing.name || "") : "";
    document.getElementById("med-meal").value = existing ? (existing.meal || "После еды") : "После еды";
    document.getElementById("med-start").value = existing ? (existing.startDate || todayStr()) : todayStr();
    document.getElementById("med-days").value = existing ? (existing.durationDays || 30) : 30;
    document.getElementById("med-scheme").value = existing ? (existing.scheme || "monthly_dates") : "monthly_dates";
    document.getElementById("med-dose-a").value = existing ? (existing.doseA || "") : "";
    document.getElementById("med-dose-b").value = existing ? (existing.doseB || "") : "";

    const allowedWds = new Set(existing && Array.isArray(existing.weekdays) ? existing.weekdays : [1, 3, 5]);
    document.querySelectorAll(".med-wd").forEach(el => {
      el.checked = allowedWds.has(parseInt(el.value, 10));
    });

    const slots = existing && Array.isArray(existing.slots) ? existing.slots : [{ label: "Утро", time: "09:00" }];
    const sMorn = slots.find(s => s.label === "Утро");
    const sDay = slots.find(s => s.label === "День");
    const sEve = slots.find(s => s.label === "Вечер");
    document.getElementById("med-t-morn").checked = !!sMorn;
    document.getElementById("med-time-morn").value = (sMorn && sMorn.time) || "09:00";
    document.getElementById("med-t-day").checked = !!sDay;
    document.getElementById("med-time-day").value = (sDay && sDay.time) || "14:00";
    document.getElementById("med-t-eve").checked = !!sEve;
    document.getElementById("med-time-eve").value = (sEve && sEve.time) || "21:00";

    const ptsChk = document.getElementById("med-pts-enabled");
    const ptsWrap = document.getElementById("med-pts-val-wrap");
    const ptsVal = document.getElementById("med-pts-val");
    const hasPts = existing && (parseFloat(existing.pts) || 0) > 0;
    if (ptsChk) ptsChk.checked = !!hasPts;
    if (ptsWrap) ptsWrap.style.display = hasPts ? "block" : "none";
    if (ptsVal) ptsVal.value = hasPts ? String(existing.pts) : "2";

    if (existing && Array.isArray(existing.customDates) && existing.customDates.length) {
      medPickedDates = new Set(existing.customDates);
      const [cy, cm] = existing.customDates[0].split("-").map(Number);
      medCalYear = cy || new Date().getFullYear();
      medCalMonth = (cm ? cm - 1 : new Date().getMonth());
    } else {
      medCalYear = new Date().getFullYear();
      medCalMonth = new Date().getMonth();
      medPickedDates = new Set([todayStr()]);
    }

    onMedSchemeChange();
    openModal("modal-med");
  };

  window.isMedicationActiveOnDate = function(m, ds) {
    const scheme = m.scheme || "daily";
    if (scheme === "monthly_dates") {
      const dates = Array.isArray(m.customDates) ? m.customDates : [];
      const idx = dates.indexOf(ds);
      if (idx === -1) return { active: false };
      return { active: true, dayNum: idx + 1, durDays: dates.length, doseLabel: "" };
    }
    const startD = m.startDate || ds;
    const durDays = Math.max(1, parseInt(m.durationDays, 10) || 30);
    const endD = addDaysToStr(startD, durDays - 1);
    if (ds < startD || ds > endD) return { active: false };
    const dayOffset = diffDaysStr(startD, ds);
    const dayNum = dayOffset + 1;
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
  };

  window.saveMedication = function() {
    const editId = document.getElementById("med-edit-id")?.value || "";
    const name = document.getElementById("med-name").value.trim();
    if (!name) return uiAlert("Введите название препарата.");
    const meal = document.getElementById("med-meal").value;
    const scheme = document.getElementById("med-scheme").value || "monthly_dates";
    const startDate = document.getElementById("med-start").value || todayStr();
    const durationDays = Math.max(1, parseInt(document.getElementById("med-days").value, 10) || 30);
    const doseA = document.getElementById("med-dose-a").value.trim();
    const doseB = document.getElementById("med-dose-b").value.trim();
    const weekdays = [...document.querySelectorAll(".med-wd:checked")].map(el => parseInt(el.value, 10));
    const customDates = [...medPickedDates].sort();
    if (scheme === "monthly_dates" && !customDates.length) {
      return uiAlert("Отметьте хотя бы одну дату приёма в календаре.");
    }

    const slots = [];
    if (document.getElementById("med-t-morn").checked) slots.push({ label: "Утро", time: document.getElementById("med-time-morn").value || "09:00" });
    if (document.getElementById("med-t-day").checked) slots.push({ label: "День", time: document.getElementById("med-time-day").value || "14:00" });
    if (document.getElementById("med-t-eve").checked) slots.push({ label: "Вечер", time: document.getElementById("med-time-eve").value || "21:00" });
    if (!slots.length) return uiAlert("Выберите хотя бы одно время приёма.");

    const awardPts = !!document.getElementById("med-pts-enabled")?.checked;
    const ptsPerDose = awardPts ? Math.max(0, parseFloat(document.getElementById("med-pts-val")?.value) || 1) : 0;

    const payload = {
      name,
      meal,
      startDate,
      durationDays: scheme === "monthly_dates" ? customDates.length : durationDays,
      scheme,
      doseA,
      doseB,
      weekdays,
      customDates,
      slots,
      pts: ptsPerDose
    };

    if (editId) {
      const existing = (state.medications || []).find(m => String(m.id) === String(editId));
      if (existing) {
        Object.assign(existing, payload);
        // Remove stale unfinished tasks for this medication so new times/dates regenerate cleanly
        const prefix = `${existing.id}_`;
        state.tasks = (state.tasks || []).filter(t => !(t.medKey && t.medKey.startsWith(prefix) && !t.done));
      }
    } else {
      state.medications.push({ id: Date.now(), ...payload });
    }

    checkNewDayRollover();
    saveState();
    closeModal("modal-med");
    renderDoctorsAndMeds();
    renderToday();
    renderProgressCalendar();
    if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
    showToast(editId ? `График «${name}» обновлён` : `График «${name}» добавлен`);
  };






  // ---------- 7. MANUAL OVULATION MARKING + PARTNER PHASE TRANSITION NOTIFICATIONS ----------
  window.toggleOvulationDay = function(ds) {
    if (!Array.isArray(state.cycle.ovulationDays)) state.cycle.ovulationDays = [];
    const idx = state.cycle.ovulationDays.indexOf(ds);
    if (idx !== -1) state.cycle.ovulationDays.splice(idx, 1);
    else state.cycle.ovulationDays.push(ds);
    state.cycle.ovulationDays.sort();
    saveState();
    renderCycleCalendar();
    renderCycleDayBar();
    renderProgressCalendar();
    showToast(idx !== -1 ? "Отметка овуляции убрана" : `Овуляция отмечена на ${ds} — прогноз сдвинут`);
  };





  window.checkPartnerPhaseTransition = function() {
    if (!isPartnerCycleMode() || !(state.cycle.periodDays && state.cycle.periodDays.length)) return false;
    const td = todayStr();
    const yest = addDaysToStr(td, -1);
    const cur = getCycleDayAndPhase(td);
    const prev = getCycleDayAndPhase(yest);
    const pc = state.profile.partnerCycle;
    const pName = pc.partnerName || "партнёрши";
    if (cur.phase !== prev.phase || cur.isPms) {
      const tip = cur.isPms ? (pc.pmsHint ? ` Подсказка: ${pc.pmsHint}.` : " Пора проявить особую заботу.") : ` ${cur.hint || ""}`;
      summonButler(`Цикл ${pName}: переход в фазу «${cur.phase}» (${cur.day}-й день).${tip}`);
      return true;
    }
    return false;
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

  window.applySavedPortionToFoodModal = function() {
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const savedG = getSavedPortionGrams(name);
    const hintEl = document.getElementById("fm-default-portion-hint");
    const chkEl = document.getElementById("fm-save-default-portion");
    if (savedG) {
      const gEl = document.getElementById("fm-grams");
      if (gEl) gEl.value = String(savedG);
      if (hintEl) {
        hintEl.textContent = `Подставлена сохранённая порция: ${savedG} г`;
        hintEl.style.display = "block";
      }
      if (chkEl) chkEl.checked = false;
      if (window.updateFoodCalcPreview) updateFoodCalcPreview();
    } else {
      if (hintEl) hintEl.style.display = "none";
      if (chkEl) chkEl.checked = true;
    }
  };

  window.rememberPortionFromFoodModal = function() {
    const name = (document.getElementById("fm-name")?.value || "").trim();
    const grams = parseFloat(document.getElementById("fm-grams")?.value);
    const chkEl = document.getElementById("fm-save-default-portion");
    const shouldSave = !chkEl || chkEl.checked || !getSavedPortionGrams(name);
    if (shouldSave && name && !isNaN(grams) && grams > 0) {
      savePortionGrams(name, grams);
    }
  };


  // ---------- 6. INDIVIDUAL COLLAPSIBLE DOCTORS ----------
  const expandedDoctorIds = new Set();

  window.toggleDoctorCard = function(docId) {
    const key = String(docId);
    if (expandedDoctorIds.has(key)) expandedDoctorIds.delete(key);
    else expandedDoctorIds.add(key);
    const el = document.getElementById("doc-card-" + key);
    if (el) el.classList.toggle("acc-collapsed", !expandedDoctorIds.has(key));
  };

  window.applyCollapsibleDoctorsUI = function() {
    const listBox = document.getElementById("doctors-list");
    if (!listBox || !Array.isArray(state.doctors)) return;
    const cards = [...listBox.children];
    state.doctors.forEach((d, idx) => {
      const card = cards[idx];
      if (!card) return;
      const key = String(d.id);
      card.id = "doc-card-" + key;
      const isExpanded = expandedDoctorIds.has(key);
      if (!isExpanded) card.classList.add("acc-collapsed");

      // Compute progress count
      let total = 0, done = 0;
      (d.groups || []).forEach(g => {
        if (g.items && g.items.length) {
          g.items.forEach(it => { total++; if (it.done) done++; });
        } else {
          total++; if (g.done) done++;
        }
      });

      const firstHeader = card.firstElementChild;
      if (!firstHeader) return;
      const restNodes = [...card.children].slice(1);
      const bodyWrap = document.createElement("div");
      bodyWrap.className = "acc-body";
      restNodes.forEach(n => bodyWrap.appendChild(n));
      card.appendChild(bodyWrap);

      firstHeader.style.cursor = "pointer";
      firstHeader.style.marginBottom = "0";
      firstHeader.onclick = (e) => {
        if (e.target.closest("button")) return;
        toggleDoctorCard(d.id);
      };
      const titleEl = firstHeader.querySelector("strong");
      if (titleEl) {
        titleEl.innerHTML = `${escapeHtml(d.name)} <span class="tag-pill" style="margin-left:4px; font-weight:600;">${done}/${total}</span> <span style="font-size:11px; color:var(--text-muted);">▾</span>`;
      }
    });
  };

})();


// --- Отдельное окно «Расчёт КБЖУ» внутри раздела «Тело» ---
function openKbzhuModal() {
  const b = state.body || {};
  const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setV("kb-height", state.profile.height || 168);
  setV("kb-weight", b.weight || 62);
  setV("kb-goal", b.goal || 58);
  setV("kb-mode", b.goalMode || "lose");
  setV("kb-deficit", (typeof b.deficitPct === "number") ? b.deficitPct : 15);
  setV("kb-steps", b.customAvgSteps || 0);
  setV("kb-gym-days", b.gymDaysPerWeek !== undefined ? b.gymDaysPerWeek : 3);
  setV("kb-gym-min", b.gymDurationMin || 60);
  setV("kb-workout-mode", b.kbzhuWorkoutMode || "manual");
  updateKbzhuModalPreview();
  openModal("modal-kbzhu");
}

function updateKbzhuModalPreview() {
  const h = parseFloat(document.getElementById("kb-height")?.value) || parseFloat(state.profile.height) || 168;
  const w = parseFloat(document.getElementById("kb-weight")?.value) || parseFloat(state.body.weight) || 62;
  const age = parseInt(state.profile.age, 10) || 26;
  const gender = (state.profile && state.profile.gender) || "female";
  const bmr = gender === "male"
    ? (10 * w + 6.25 * h - 5 * age + 5)
    : (10 * w + 6.25 * h - 5 * age - 161);

  const customSteps = parseInt(document.getElementById("kb-steps")?.value, 10) || 0;
  const stepHistVals = Object.values(state.stepsHistory || {}).filter(v => typeof v === "number" && v > 0);
  const avgSteps = customSteps > 0
    ? customSteps
    : (stepHistVals.length ? Math.round(stepHistVals.reduce((a, b) => a + b, 0) / stepHistVals.length) : (state.body.steps || 7500));

  const wkMode = document.getElementById("kb-workout-mode")?.value || "manual";
  const manualGymRow = document.getElementById("kb-manual-gym-row");
  const appHintEl = document.getElementById("kb-app-workout-hint");
  if (manualGymRow) manualGymRow.style.display = wkMode === "app" ? "none" : "grid";
  const todayWkKcal = typeof window.getWorkoutNetKcalForDate === "function" ? window.getWorkoutNetKcalForDate(todayStr()) : 0;
  if (appHintEl) {
    appHintEl.style.display = wkMode === "app" ? "block" : "none";
    appHintEl.textContent = todayWkKcal > 0
      ? `Сегодня учтено тренировок: +${todayWkKcal} ккал (чистый расход MET−1)`
      : "Сегодня тренировок пока нет — учтётся базовый обмен и шаги.";
  }
  const gymDays = parseFloat(document.getElementById("kb-gym-days")?.value) || 0;
  const gymMin = parseFloat(document.getElementById("kb-gym-min")?.value) || 60;
  const wkBonus = wkMode === "app" ? todayWkKcal : (((gymDays * gymMin) / 7) * 6.5);
  const tdee = Math.round(bmr + (avgSteps / 1000) * 35 + wkBonus);

  const mode = document.getElementById("kb-mode")?.value || "lose";
  const pct = parseFloat(document.getElementById("kb-deficit")?.value);
  const pctVal = !isNaN(pct) && pct >= 0 ? pct : 15;
  let target = tdee;
  if (mode === "lose") target = Math.round(tdee * Math.max(0.5, 1 - pctVal / 100));
  else if (mode === "gain") target = Math.round(tdee * (1 + pctVal / 100));

  const pG = Math.round(w * 1.8);
  const fG = Math.round(w * 0.9);
  const cG = Math.max(40, Math.round((target - pG * 4 - fG * 9) / 4));

  const tdeeEl = document.getElementById("kb-preview-tdee");
  const tgtEl = document.getElementById("kb-preview-target");
  const macEl = document.getElementById("kb-preview-macros");
  if (tdeeEl) tdeeEl.textContent = `${tdee} ккал`;
  if (tgtEl) tgtEl.textContent = `${target} ккал`;
  if (macEl) macEl.textContent = `Б: ${pG}г · Ж: ${fG}г · У: ${cG}г`;
}

function saveKbzhuModal() {
  const h = parseInt(document.getElementById("kb-height")?.value, 10);
  const w = parseFloat(document.getElementById("kb-weight")?.value);
  const g = parseFloat(document.getElementById("kb-goal")?.value);
  const mode = document.getElementById("kb-mode")?.value || "lose";
  const def = parseFloat(document.getElementById("kb-deficit")?.value);
  const steps = parseInt(document.getElementById("kb-steps")?.value, 10);
  const gd = parseFloat(document.getElementById("kb-gym-days")?.value);
  const gm = parseInt(document.getElementById("kb-gym-min")?.value, 10);

  if (!isNaN(h) && h > 50) state.profile.height = h;
  if (!isNaN(w) && w > 20) state.body.weight = w;
  if (!isNaN(g) && g > 20) state.body.goal = g;
  state.body.goalMode = mode;
  if (!isNaN(def) && def >= 0) state.body.deficitPct = def;
  state.body.customAvgSteps = !isNaN(steps) && steps >= 0 ? steps : 0;
  if (!isNaN(gd) && gd >= 0) state.body.gymDaysPerWeek = gd;
  if (!isNaN(gm) && gm > 0) state.body.gymDurationMin = gm;
  state.body.kbzhuWorkoutMode = document.getElementById("kb-workout-mode")?.value || "manual";

  saveState();
  closeModal("modal-kbzhu");
  renderAll();
  showToast("Расчёт КБЖУ сохранён");
}

// ==================== 17. FINANCE (LIVE WALLET 1500 ₽, SHIFT-BASED WEEKLY & BONUS FORECAST CALENDAR, WISHLISTS, CATEGORIES) ====================
function shiftFinMonth(delta) {
  finViewDate = new Date(finViewDate.getFullYear(), finViewDate.getMonth() + delta, 1);
  const y = finViewDate.getFullYear(), m = finViewDate.getMonth();
  selectedFinCalDay = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  renderFinance();
}

function getLiveWalletBalance() {
  let incAll = 0, expAll = 0, invAll = 0;
  (state.transactions || []).forEach(t => {
    if (t.type === "income") incAll += t.amount;
    else if (t.type === "expense") expAll += t.amount;
    else if (t.type === "transfer") invAll += t.amount;
  });
  const initBal = (typeof state.initialBalance === "number") ? state.initialBalance : 0;
  return initBal + incAll - expAll - invAll;
}

function buildMonthForecastTimeline(year, monthIdx) {
  const sc = state.salaryConfig || { shiftBaseRate: 1500, dayRate: 1650, weekPayDow: 5, bonusPayDay: 5 };
  const shiftBase = parseFloat(sc.shiftBaseRate) || 0;
  const shiftBonus = parseFloat(sc.dayRate) || 0;
  const weekPayDow = sc.weekPayDow !== undefined ? parseInt(sc.weekPayDow, 10) : 5;
  const bonusPayDay = Math.min(28, Math.max(1, parseInt(sc.bonusPayDay, 10) || 5));

  const shifts = Array.isArray(state.workShifts) ? state.workShifts : [];
  const shiftSet = new Set(shifts);
  const prefix = `${year}-${String(monthIdx + 1).padStart(2, "0")}-`;
  const daysInM = new Date(year, monthIdx + 1, 0).getDate();

  // Prev month shifts -> bonus payout on bonusPayDay of this month
  const prevM = monthIdx === 0 ? 11 : monthIdx - 1;
  const prevY = monthIdx === 0 ? year - 1 : year;
  const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, "0")}-`;
  const prevMonthShifts = shifts.filter(ds => ds.startsWith(prevPrefix));
  const incomingPrevBonus = prevMonthShifts.length * shiftBonus;

  // Current month shifts -> next month bonus
  const curMonthShifts = shifts.filter(ds => ds.startsWith(prefix));
  const nextMonthBonus = curMonthShifts.length * shiftBonus;
  const nextM = monthIdx === 11 ? 0 : monthIdx + 1;
  const nextY = monthIdx === 11 ? year + 1 : year;
  const nextBonusDate = `${nextY}-${String(nextM + 1).padStart(2, "0")}-${String(bonusPayDay).padStart(2, "0")}`;

  // Calculate weekly paydays strictly from shifts in each 7-day pay cycle ending on weekPayDow
  const dayEvents = {};
  for (let d = 1; d <= daysInM; d++) {
    const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    dayEvents[ds] = { isShift: shiftSet.has(ds), autoItems: [], manualItems: [], inc: 0, exp: 0, endBal: 0 };

    if (d === bonusPayDay && incomingPrevBonus > 0) {
      dayEvents[ds].autoItems.push({
        kind: "prev_bonus",
        title: `Премия за прошл. мес. (${prevMonthShifts.length} смен × ${shiftBonus} ₽)`,
        amount: incomingPrevBonus,
        type: "income"
      });
      dayEvents[ds].inc += incomingPrevBonus;
    }

    const dtObj = new Date(year, monthIdx, d);
    if (dtObj.getDay() === weekPayDow) {
      let weekShiftsCnt = 0;
      for (let back = 0; back < 7; back++) {
        const chkDs = addDaysToStr(ds, -back);
        if (shiftSet.has(chkDs)) weekShiftsCnt++;
      }
      const weekPayAmt = weekShiftsCnt * shiftBase;
      if (weekPayAmt > 0) {
        dayEvents[ds].autoItems.push({
          kind: "week_pay",
          title: `Ставка за неделю (${weekShiftsCnt} смен × ${shiftBase} ₽)`,
          amount: weekPayAmt,
          type: "income"
        });
        dayEvents[ds].inc += weekPayAmt;
      }
    }
  }

  // Attach manual forecast items for this month
  (state.finForecast || []).forEach(item => {
    if (item.committed) return;
    const ds = item.date || todayStr();
    if (!dayEvents[ds]) return;
    dayEvents[ds].manualItems.push(item);
    if (item.type === "income") dayEvents[ds].inc += (parseFloat(item.amount) || 0);
    else dayEvents[ds].exp += (parseFloat(item.amount) || 0);
  });

  // Walk day by day from current live wallet balance (carrying forward intermediate months if viewing future)
  let startBal = getLiveWalletBalance();
  const nowDt = new Date();
  const curY = nowDt.getFullYear(), curM = nowDt.getMonth();
  if (year > curY || (year === curY && monthIdx > curM)) {
    let walkY = curY, walkM = curM;
    while (walkY < year || (walkY === year && walkM < monthIdx)) {
      const prevTl = buildMonthForecastTimelineSingle(walkY, walkM, startBal);
      startBal = prevTl.endMonthBal;
      walkM++;
      if (walkM > 11) { walkM = 0; walkY++; }
    }
  }
  return buildMonthForecastTimelineSingle(year, monthIdx, startBal);
}

function renderFinance() {
  const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  const y = finViewDate.getFullYear(), m = finViewDate.getMonth();
  const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
  const mLabel = `${months[m]} ${y}`;
  document.getElementById("fin-month-label").textContent = mLabel;
  const topMLab = document.getElementById("fin-top-month-label");
  if (topMLab) topMLab.textContent = mLabel;
  const fcMLab = document.getElementById("fin-fc-month-label");
  if (fcMLab) fcMLab.textContent = `${months[m].slice(0,3)} ${y}`;

  let invAll = 0;
  state.transactions.forEach(t => {
    if (t.type === "transfer") invAll += t.amount;
    else if (t.type === "expense" && (t.cat === "Сбережения" || t.cat === "Инвестиции")) invAll += t.amount;
  });
  const bal = getLiveWalletBalance();

  const monthIncTx = state.transactions.filter(t => t.date.startsWith(prefix) && t.type === "income");
  const monthExpTx = state.transactions.filter(t => t.date.startsWith(prefix) && t.type === "expense");
  const monthInvTx = state.transactions.filter(t => t.date.startsWith(prefix) && (t.type === "transfer" || t.cat === "Сбережения"));
  const totalMonthInc = monthIncTx.reduce((s, t) => s + t.amount, 0);
  const totalMonthExp = monthExpTx.reduce((s, t) => s + t.amount, 0);
  const totalMonthInv = monthInvTx.reduce((s, t) => s + t.amount, 0);

  const plansTotalSaved = (state.finPlans || []).reduce((s, p) => s + (parseFloat(p.saved) || 0), 0);
  const totalSavingsDisplay = invAll + plansTotalSaved;

  document.getElementById("fin-balance").textContent = `${bal.toLocaleString("ru-RU")} ₽`;
  document.getElementById("fin-inc").textContent = `+${totalMonthInc.toLocaleString("ru-RU")} ₽`;
  document.getElementById("fin-exp").textContent = `−${totalMonthExp.toLocaleString("ru-RU")} ₽`;
  document.getElementById("fin-invested").textContent = `${totalSavingsDisplay.toLocaleString("ru-RU")} ₽`;
  document.getElementById("savings-progress-txt").textContent = `${state.savingsBank} / 1000 ₽`;

  const expLim = state.finGoals.monthlyExpenseLimit || 15000;
  const invGoal = state.finGoals.monthlyInvestGoal || 10000;
  const expPct = Math.min(100, Math.round((totalMonthExp / Math.max(1, expLim)) * 100));
  const invPct = Math.min(100, Math.round((totalMonthInv / Math.max(1, invGoal)) * 100));

  document.getElementById("fin-exp-goal-pct").textContent = expPct + "%";
  document.getElementById("fin-exp-goal-bar").style.width = expPct + "%";
  document.getElementById("fin-exp-goal-bar").style.background = totalMonthExp > expLim ? "var(--danger)" : "linear-gradient(90deg,var(--accent-btn),var(--accent-main))";
  document.getElementById("fin-exp-goal-txt").textContent = `${totalMonthExp} / ${expLim} ₽`;

  document.getElementById("fin-inv-goal-pct").textContent = invPct + "%";
  document.getElementById("fin-inv-goal-bar").style.width = invPct + "%";
  document.getElementById("fin-inv-goal-txt").textContent = `${totalMonthInv} / ${invGoal} ₽`;

  // Render Forecast Calendar
  const tl = buildMonthForecastTimeline(y, m);
  document.getElementById("fin-forecast-summary").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
      <span style="color:var(--text-muted);">Смен в этом мес.: <strong>${tl.curShiftCount} дн.</strong> · Премия ${tl.nextBonusDate.slice(5)}:</span>
      <strong style="color:var(--success);">+${tl.nextMonthBonus.toLocaleString("ru-RU")} ₽</strong>
    </div>
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <span style="color:var(--text-muted);">План за мес.: <span style="color:var(--success);">+${tl.totalPlannedInc.toLocaleString("ru-RU")}</span> / <span style="color:var(--danger);">−${tl.totalPlannedExp.toLocaleString("ru-RU")}</span></span>
      <span style="color:var(--accent-soft); font-weight:800;">К концу: ${tl.endMonthBal.toLocaleString("ru-RU")} ₽</span>
    </div>
  `;

  if (!selectedFinCalDay || !selectedFinCalDay.startsWith(prefix)) {
    selectedFinCalDay = todayStr().startsWith(prefix) ? todayStr() : `${prefix}-01`;
  }

  const firstDay = new Date(y, m, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInM = new Date(y, m + 1, 0).getDate();
  let calHtml = "";
  for (let i = 0; i < offset; i++) calHtml += `<div></div>`;
  for (let d = 1; d <= daysInM; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const ev = tl.dayEvents[ds];
    const cls = [
      "fin-cal-cell",
      selectedFinCalDay === ds ? "selected-day" : "",
      ev.isShift ? "is-shift" : "",
      ev.inc > 0 ? "has-inc" : "",
      ev.exp > 0 ? "has-exp" : "",
      ev.endBal < 0 ? "neg-bal" : ""
    ].filter(Boolean).join(" ");
    const shortBal = Math.abs(ev.endBal) >= 1000 ? `${Math.round(ev.endBal / 100) / 10}к` : `${Math.round(ev.endBal)}`;
    calHtml += `
      <div class="${cls}" onclick="selectFinCalDay('${ds}')">
        <span class="fin-cal-d">${d}${ev.isShift ? "" : ""}</span>
        <span class="fin-cal-bal" style="color:${ev.endBal < 0 ? 'var(--danger)' : 'var(--text-muted)'};">${shortBal}</span>
      </div>
    `;
  }
  document.getElementById("fin-forecast-calendar").innerHTML = calHtml;
  renderFinCalDayDetail(selectedFinCalDay, tl);

  const fItemsBox = document.getElementById("fin-forecast-items");
  const allForecastSorted = [...(state.finForecast || [])].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  if (!allForecastSorted.length) {
    fItemsBox.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); text-align:center; padding:6px 0;">Выберите дату в календаре, чтобы отметить смену или добавить плановую операцию.</div>`;
  } else {
    fItemsBox.innerHTML = allForecastSorted.map(item => {
      const sign = item.type === "income" ? "+" : "−";
      const clr = item.type === "income" ? "var(--success)" : item.type === "goal" ? "var(--info)" : "var(--danger)";
      const typeTag = item.type === "income" ? "Доход" : item.type === "goal" ? "Фин-цель" : "Покупка/трата";
      return `
        <div class="sub-card" style="padding:9px 10px; ${item.committed ? 'opacity:0.55;' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:12.5px; ${item.committed ? 'text-decoration:line-through;' : ''}">${escapeHtml(item.title)}</div>
              <div style="font-size:10.5px; color:var(--text-muted); margin-top:2px;">
                <span class="tag-pill">${typeTag}</span>
                <span class="tag-pill">${escapeHtml(fmtDdMm(item.date || todayStr()))}</span>
                ${item.cat ? `<span>· ${escapeHtml(item.cat)}</span>` : ""}
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:4px;">
              <strong style="font-size:12.5px; color:${clr}; margin-right:2px;">${sign}${item.amount} ₽</strong>
              ${!item.committed ? `<button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10px;" onclick="commitForecastItem(${item.id})" title="Записать в реальные операции">В факт ✓</button>` : `<span class="tag-pill tag-green">Проведено</span>`}
              <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="openForecastItemModal(${item.id})">✎</button>
              <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="deleteForecastItem(${item.id})">✕</button>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  renderWishlists();

  const byCat = {};
  monthExpTx.forEach(t => { byCat[t.cat] = (byCat[t.cat] || 0) + t.amount; });
  const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  document.getElementById("fin-chart-bars").innerHTML = sortedCats.length ? sortedCats.map(([cat, sum]) => {
    const pct = totalMonthExp ? Math.round((sum / totalMonthExp) * 100) : 0;
    return `<div style="margin-bottom:8px;">
      <div style="display:flex; justify-content:space-between; font-size:12px;"><span>${escapeHtml(cat)}</span><span>${sum.toLocaleString("ru-RU")} ₽ (${pct}%)</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
    </div>`;
  }).join("") : `<div style="font-size:12px; color:var(--text-muted);">За этот месяц расходов нет.</div>`;

  const fpBox = document.getElementById("finplans-list");
  if (!state.finPlans.length) {
    fpBox.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px;">Копилок нет. Нажмите «+ Копилка» или отправь желание из вишлиста.</div>`;
  } else {
    fpBox.innerHTML = state.finPlans.map(p => {
      const pct = Math.min(100, Math.round((p.saved / Math.max(1, p.target)) * 100));
      return `
        <div class="sub-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="font-size:13px;">${escapeHtml(p.name)}</strong>
            <div style="display:flex; gap:5px; align-items:center;">
              <span style="font-size:11px; color:var(--accent-soft);">${p.saved} / ${p.target} ₽</span>
              <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:11px;" onclick="topUpFinPlan(${p.id})">+ ₽</button>
              <button class="mini-icon" onclick="openFinPlanModal(${p.id})">✎</button>
            </div>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
          ${p.note ? `<div style="font-size:11px; color:var(--text-muted);">${escapeHtml(p.note)}</div>` : ""}
        </div>
      `;
    }).join("");
  }
  const chartBox = document.getElementById("fin-chart-bars");
  if (chartBox) {
    const y = finViewDate.getFullYear(), m = finViewDate.getMonth();
    const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
    const monthExp = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const monthInv = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && (t.type === "transfer" || t.cat === "Сбережения" || t.cat === "Инвестиции")).reduce((s, t) => s + t.amount, 0);
    const monthInc = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && t.type === "income").reduce((s, t) => s + t.amount, 0);
    const invPct = monthInc > 0 ? Math.min(100, Math.round((monthInv / monthInc) * 100)) : (monthInv > 0 ? 100 : 0);

    const savingsBlock = `
      <div style="margin-top:12px; padding-top:10px; border-top:1px dashed var(--border-color);">
        <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700; color:var(--info); cursor:pointer;" onclick="openFinTypeHistory('invest')">
          <span>Сбережения за месяц ▸</span>
          <span>${monthInv.toLocaleString("ru-RU")} ₽${monthInc > 0 ? ` (${invPct}% от дохода)` : ""}</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${invPct}%; background:var(--info);"></div></div>
        <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:4px;">
          <span>Доходы: +${monthInc.toLocaleString("ru-RU")} ₽</span>
          <span>Расходы: −${monthExp.toLocaleString("ru-RU")} ₽</span>
        </div>
        <button class="btn btn-ghost btn-sm" style="width:100%; margin-top:10px;" onclick="openFinTypeHistory('all')">Общая история (доходы, расходы, сбережения)</button>
      </div>`;
    chartBox.insertAdjacentHTML("beforeend", savingsBlock);
    if (typeof curSym === "function" && curSym() !== "₽") {
      chartBox.innerHTML = chartBox.innerHTML.replace(/₽/g, curSym());
    }
  }
  if (typeof window.scrubPointsUI === "function") window.scrubPointsUI();
}

function selectFinCalDay(ds) {
  selectedFinCalDay = ds;
  renderFinance();
}

function renderFinCalDayDetail(ds, tl) {
  const box = document.getElementById("fin-cal-day-detail");
  if (!box) return;
  const ev = tl.dayEvents[ds] || { isShift: false, autoItems: [], manualItems: [], endBal: tl.startBal };
  const rows = [];
  ev.autoItems.forEach(a => {
    const pKey = a.payoutKey || `${ds}|${a.kind || "auto"}|${Math.round(a.amount)}`;
    rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:3px 0; border-bottom:1px solid var(--border-color); ${a.committed ? "opacity:0.55;" : ""}">
      <span style="${a.committed ? "text-decoration:line-through;" : ""}">${escapeHtml(a.title)}</span>
      <div style="display:flex; gap:5px; align-items:center; flex-shrink:0;">
        <strong style="color:var(--success);">+${a.amount.toLocaleString("ru-RU")} ₽</strong>
        ${a.committed
          ? `<span class="tag-pill tag-green">Проведено</span>`
          : `<button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="commitAutoShiftPayout(${a.amount}, '${escapeAttr(a.title)}', '${ds}', '${escapeAttr(pKey)}')">В факт ✓</button>`}
      </div>
    </div>`);
  });
  ev.manualItems.forEach(m => {
    const sign = m.type === "income" ? "+" : "−";
    const clr = m.type === "income" ? "var(--success)" : "var(--danger)";
    rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; padding:3px 0; border-bottom:1px solid var(--border-color);">
      <span>${escapeHtml(m.title)}</span>
      <div style="display:flex; gap:4px; align-items:center;">
        <strong style="color:${clr};">${sign}${m.amount.toLocaleString("ru-RU")} ₽</strong>
        <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="commitForecastItem(${m.id})">В факт ✓</button>
        <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="openForecastItemModal(${m.id})">✎</button>
        <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteForecastItem(${m.id})">✕</button>
      </div>
    </div>`);
  });

  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; gap:6px; flex-wrap:wrap;">
      <strong>${fmtDdMm(ds)} ${ev.isShift ? "· Рабочая смена" : ""}</strong>
      <span>Остаток к вечеру: <strong style="color:${ev.endBal < 0 ? 'var(--danger)' : 'var(--accent-soft)'};">${ev.endBal.toLocaleString("ru-RU")} ₽</strong></span>
    </div>
    ${rows.length ? rows.join("") : `<div style="color:var(--text-muted); font-size:11.5px;">На эту дату нет плановых выплат или покупок.</div>`}
    <div style="display:flex; justify-content:space-between; gap:6px; margin-top:7px;">
      <button class="btn btn-ghost btn-pill" onclick="toggleWorkShift('${ds}')">${ev.isShift ? "Убрать смену" : " Отметить смену"}</button>
      <button class="btn btn-pill" onclick="openForecastItemModal(null, '${ds}')">+ План на ${fmtDdMm(ds)}</button>
    </div>
  `;
}

function openFinGoalsModal() {
  document.getElementById("fg-exp-lim").value = state.finGoals.monthlyExpenseLimit || 15000;
  document.getElementById("fg-inv-goal").value = state.finGoals.monthlyInvestGoal || 10000;
  openModal("modal-fin-goals");
}

function saveFinGoals() {
  const lim = parseFloat(document.getElementById("fg-exp-lim").value);
  const inv = parseFloat(document.getElementById("fg-inv-goal").value);
  if (!isNaN(lim) && lim >= 0) state.finGoals.monthlyExpenseLimit = lim;
  if (!isNaN(inv) && inv >= 0) state.finGoals.monthlyInvestGoal = inv;
  saveState(); closeModal("modal-fin-goals"); renderFinance();
  showToast("Месячные лимиты обновлены");
}

function syncForecastCategorySelect() {
  const type = document.getElementById("fi-type").value;
  const sel = document.getElementById("fi-cat-select");
  if (!sel) return;
  if (type === "income") {
    const cats = (state.finCategories.income || []).map(c => c.name);
    sel.innerHTML = cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");
  } else if (type === "expense") {
    const cats = (state.finCategories.expense || []).map(c => c.name);
    const wishes = (state.wishlists || []).filter(w => !w.bought);
    let html = cats.map(c => `<option value="${escapeAttr(c)}">Категория: ${escapeHtml(c)}</option>`).join("");
    if (wishes.length) {
      html += wishes.map(w => `<option value="__WISH__${w.id}"> Вишлист: ${escapeHtml(w.title)} (${w.price || 0} ₽)</option>`).join("");
    }
    sel.innerHTML = html;
  } else {
    const plans = (state.finPlans || []).map(p => p.name);
    sel.innerHTML = `<option value="__NEW_PLAN__">+ Новая цель в копилку</option>` + plans.map(p => `<option value="${escapeAttr(p)}">${escapeHtml(p)}</option>`).join("");
  }
}

function onForecastCatSelectChange() {
  const sel = document.getElementById("fi-cat-select");
  const titleInp = document.getElementById("fi-title");
  const amtInp = document.getElementById("fi-amount");
  if (!sel || !sel.value) return;
  if (sel.value.startsWith("__WISH__")) {
    const wid = parseInt(sel.value.replace("__WISH__", ""), 10);
    const w = (state.wishlists || []).find(x => x.id === wid);
    if (w) {
      titleInp.value = w.title;
      if (w.price) amtInp.value = w.price;
    }
  } else if (sel.value !== "__NEW_PLAN__" && !titleInp.value.trim()) {
    titleInp.value = sel.value;
  }
}

function openForecastItemModal(editId = null, presetDate = null) {
  document.getElementById("fi-edit-id").value = editId || "";
  if (editId) {
    const item = state.finForecast.find(x => String(x.id) === String(editId));
    if (!item) return;
    document.getElementById("fi-modal-title").textContent = "Редактировать пункт прогноза";
    document.getElementById("fi-type").value = item.type;
    syncForecastCategorySelect();
    document.getElementById("fi-title").value = item.title;
    document.getElementById("fi-amount").value = item.amount;
    document.getElementById("fi-date").value = item.date || todayStr();
    const sel = document.getElementById("fi-cat-select");
    if (sel && [...sel.options].some(o => o.value === item.cat)) sel.value = item.cat;
  } else {
    document.getElementById("fi-modal-title").textContent = "Добавить в прогноз бюджета";
    document.getElementById("fi-type").value = "expense";
    syncForecastCategorySelect();
    document.getElementById("fi-title").value = "";
    document.getElementById("fi-amount").value = "";
    document.getElementById("fi-date").value = presetDate || selectedFinCalDay || todayStr();
  }
  openModal("modal-forecast-item");
}

function saveForecastItem() {
  const editId = document.getElementById("fi-edit-id").value;
  const type = document.getElementById("fi-type").value;
  const selVal = document.getElementById("fi-cat-select").value;
  const title = document.getElementById("fi-title").value.trim();
  const amount = parseFloat(document.getElementById("fi-amount").value);
  const dt = document.getElementById("fi-date").value || todayStr();
  if (!title || isNaN(amount) || amount <= 0) return uiAlert("Заполни название и сумму.");

  let catName = selVal || title;
  if (selVal && selVal.startsWith("__WISH__")) {
    catName = "Одежда";
  } else if (type === "goal") {
    if (selVal === "__NEW_PLAN__" || !selVal) {
      catName = title;
      if (!(state.finPlans || []).some(p => p.name.toLowerCase() === title.toLowerCase())) {
        state.finPlans.push({ id: Date.now() + Math.random(), name: title, target: amount, saved: 0, note: "Из прогноза бюджета" });
      }
    } else {
      catName = selVal;
    }
  }

  if (editId) {
    const item = state.finForecast.find(x => String(x.id) === String(editId));
    if (item) Object.assign(item, { type, title, amount, date: dt, cat: catName });
  } else {
    state.finForecast.push({ id: Date.now(), type, title, amount, date: dt, cat: catName, committed: false });
  }
  selectedFinCalDay = dt;
  saveState(); closeModal("modal-forecast-item"); renderAll();
}

function sendWishToForecast(wishId) {
  const w = (state.wishlists || []).find(x => x.id === wishId);
  if (!w) return;
  openForecastItemModal(null, selectedFinCalDay || todayStr());
  document.getElementById("fi-type").value = "expense";
  syncForecastCategorySelect();
  document.getElementById("fi-title").value = w.title;
  document.getElementById("fi-amount").value = w.price || "";
}

function sendWishToPlan(wishId) {
  const w = (state.wishlists || []).find(x => x.id === wishId);
  if (!w) return;
  if (!(state.finPlans || []).some(p => p.name.toLowerCase() === w.title.toLowerCase())) {
    state.finPlans.push({ id: Date.now(), name: w.title, target: w.price || 1000, saved: 0, note: `Из вишлиста (${w.cat})` });
    saveState(); renderFinance();
    showToast(`«${w.title}» добавлено в копилки`);
  } else {
    showToast("Эта цель уже есть в копилках");
  }
}

function commitForecastItem(id) {
  const item = state.finForecast.find(x => String(x.id) === String(id));
  if (!item || item.committed) return;
  item.committed = true;
  const txType = item.type === "income" ? "income" : item.type === "goal" ? "transfer" : "expense";
  state.transactions.unshift({
    id: Date.now(),
    type: txType,
    amount: item.amount,
    cat: item.cat || (txType === "income" ? "Зарплата" : txType === "transfer" ? "Сбережения" : "Бытовые"),
    desc: `${item.title} (${item.date || todayStr()})`,
    date: item.date || todayStr()
  });
  if (item.type === "goal") {
    const plan = (state.finPlans || []).find(p => p.name.toLowerCase() === (item.cat || item.title).toLowerCase());
    if (plan) plan.saved = (parseFloat(plan.saved) || 0) + item.amount;
  }
  saveState(); renderAll();
  showToast(`Проведено в факт: ${item.title}`);
}

function deleteForecastItem(id) {
  state.finForecast = state.finForecast.filter(x => String(x.id) !== String(id));
  saveState(); renderFinance();
}

function openFinTypeHistory(type = "all") {
  const titles = { all: "Вся история операций", income: "История доходов", expense: "История расходов", invest: "История сбережений и переводов" };
  document.getElementById("fth-title").textContent = titles[type] || "История операций";
  ["all", "income", "expense", "invest"].forEach(k => {
    const pill = document.getElementById("fth-pill-" + k);
    if (pill) pill.classList.toggle("active", k === type);
  });
  const items = type === "all"
    ? state.transactions
    : type === "invest"
      ? state.transactions.filter(t => t.type === "transfer" || t.cat === "Сбережения")
      : state.transactions.filter(t => t.type === type);

  document.getElementById("fth-list").innerHTML = items.length ? items.map(t => {
    const sign = t.type === "income" ? "+" : "−";
    const clr = t.type === "income" ? "var(--success)" : (t.type === "transfer" || t.cat === "Сбережения") ? "var(--info)" : "var(--danger)";
    return `
      <div class="task-row">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="closeModal('modal-fin-type-hist'); openTxModal(${t.id})">
          <div style="font-weight:600; font-size:13px;">${escapeHtml(t.cat)} ${t.desc ? `· ${escapeHtml(t.desc)}` : ""}</div>
          <div style="font-size:11px; color:var(--text-muted);">${t.date}</div>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="font-weight:700; color:${clr};">${sign}${t.amount.toLocaleString("ru-RU")} ₽</span>
          <button class="mini-icon" onclick="deleteTx(${t.id}); openFinTypeHistory('${type}');">✕</button>
        </div>
      </div>
    `;
  }).join("") : `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">Записей пока нет.</div>`;
  openModal("modal-fin-type-hist");
}

// Wishlists
function toggleWishCat(cat) {
  openWishCats[cat] = !openWishCats[cat];
  renderWishlists();
}

async function addWishCategory() {
  const name = await uiPrompt("Название новой категории вишлиста:");
  if (!name || !name.trim()) return;
  const clean = name.trim();
  if (!state.wishCategories.includes(clean)) state.wishCategories.push(clean);
  openWishCats[clean] = true;
  saveState(); renderWishlists();
}

async function renameWishCategory(oldName) {
  const nn = await uiPrompt("Новое название категории вишлиста:", oldName);
  if (!nn || !nn.trim() || nn.trim() === oldName) return;
  const clean = nn.trim();
  const idx = state.wishCategories.indexOf(oldName);
  if (idx !== -1) state.wishCategories[idx] = clean;
  state.wishlists.forEach(w => { if (w.cat === oldName) w.cat = clean; });
  (state.birthdays || []).forEach(b => { if (b.wishCat === oldName) b.wishCat = clean; });
  openWishCats[clean] = true;
  saveState(); renderWishlists();
}

async function deleteWishCategory(cat) {
  if (state.wishCategories.length <= 1) return uiAlert("Оставь хотя бы одну категорию.");
  if (!await uiConfirm(`Удалить категорию «${cat}» и все желания внутри неё?`)) return;
  state.wishCategories = state.wishCategories.filter(c => c !== cat);
  state.wishlists = state.wishlists.filter(w => w.cat !== cat);
  saveState(); renderWishlists();
}

function renderWishlists() {
  const box = document.getElementById("wishlists-container");
  if (!state.wishCategories.length) state.wishCategories = ["Общее"];
  box.innerHTML = state.wishCategories.map(cat => {
    const items = state.wishlists.filter(w => w.cat === cat);
    const catSum = items.filter(x => !x.bought).reduce((s, x) => s + (x.price || 0), 0);
    const isOpen = !!openWishCats[cat];
    return `
      <div class="sub-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <div style="flex:1; min-width:0; cursor:pointer;" onclick="toggleWishCat('${escapeAttr(cat)}')">
            <strong style="font-size:13px; color:var(--accent-soft);">${isOpen ? "▾ " : "▸ "}${escapeHtml(cat)} <span style="font-weight:400; color:var(--text-muted);">(${items.length} · ${catSum} ₽)</span></strong>${(typeof window.getBirthdaysLinkedToWishCat === "function" && window.getBirthdaysLinkedToWishCat(cat).length) ? ` <span class="tag-pill" style="margin-left:4px; font-size:10px;">ДР: ${escapeHtml(window.getBirthdaysLinkedToWishCat(cat).map(b => b.name + " " + String(b.day).padStart(2,"0") + "." + String(b.month).padStart(2,"0")).join(", "))}</span>` : ""}
          </div>
          <div style="display:flex; gap:4px; align-items:center;">
            <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="openWishModal(null, '${escapeAttr(cat)}')">+ Желание</button>
            <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="renameWishCategory('${escapeAttr(cat)}')" title="Переименовать">✎</button>
            <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="deleteWishCategory('${escapeAttr(cat)}')" title="Удалить категорию">✕</button>
          </div>
        </div>
        ${isOpen ? `
          <div style="margin-top:6px;">
            ${items.length ? items.map(w => `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:6px 0; border-top:1px solid var(--border-color); font-size:12.5px;">
                <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">
                  <div class="chk ${w.bought ? 'done' : ''}" style="width:18px; height:18px;" onclick="toggleWishBought(${w.id})">${w.bought ? '✓' : ''}</div>
                  <div style="min-width:0;">
                    <span style="${w.bought ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(w.title)}</span>
                    ${w.price ? `<span class="tag-pill" style="margin-left:4px;">${w.price} ₽</span>` : ""}
                    ${w.url ? `<a href="${escapeAttr(w.url)}" target="_blank" rel="noopener" style="color:var(--info); font-size:11px; margin-left:4px;">ссылка ↗</a>` : ""}
                  </div>
                </div>
                <div style="display:flex; gap:4px; flex-shrink:0;">
                  <button class="btn btn-ghost btn-pill" style="padding:2px 6px; font-size:10px;" onclick="sendWishToForecast(${w.id})" title="В календарь прогноза"></button>
                  <button class="btn btn-ghost btn-pill" style="padding:2px 6px; font-size:10px;" onclick="sendWishToPlan(${w.id})" title="В копилку"></button>
                  <button class="mini-icon" onclick="openWishModal(${w.id})">✎</button>
                  <button class="mini-icon" onclick="deleteWishItem(${w.id})">✕</button>
                </div>
              </div>
            `).join("") : `<div style="font-size:11px; color:var(--text-muted); padding-top:4px; border-top:1px solid var(--border-color);">В этой категории пока пусто.</div>`}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

function openWishModal(editId = null, presetCat = null) {
  document.getElementById("ws-edit-id").value = editId || "";
  const sel = document.getElementById("ws-cat-select");
  sel.innerHTML = state.wishCategories.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");
  if (editId) {
    const w = state.wishlists.find(x => x.id === editId);
    if (!w) return;
    document.getElementById("ws-modal-title").textContent = "Редактировать желание";
    sel.value = w.cat;
    document.getElementById("ws-title").value = w.title;
    document.getElementById("ws-price").value = w.price || "";
    document.getElementById("ws-url").value = w.url || "";
  } else {
    document.getElementById("ws-modal-title").textContent = "Новое желание";
    if (presetCat && state.wishCategories.includes(presetCat)) sel.value = presetCat;
    document.getElementById("ws-title").value = "";
    document.getElementById("ws-price").value = "";
    document.getElementById("ws-url").value = "";
  }
  const bdSel = document.getElementById("ws-birthday-select");
  if (bdSel) {
    const bds = Array.isArray(state.birthdays) ? state.birthdays : [];
    bdSel.innerHTML = `<option value="">Не привязывать</option>` + bds.map(b =>
      `<option value="${b.id}">${escapeHtml(b.name)} (${String(b.day).padStart(2, "0")}.${String(b.month).padStart(2, "0")})</option>`
    ).join("");
    const curCat = sel.value;
    const matched = editId
      ? bds.find(b => String(b.wishItemId) === String(editId) || b.wishCat === curCat)
      : bds.find(b => b.wishCat === curCat);
    bdSel.value = matched ? String(matched.id) : "";
  }
  openModal("modal-wish");
}

function saveWishItem() {
  const editId = document.getElementById("ws-edit-id").value;
  const cat = document.getElementById("ws-cat-select").value;
  const title = document.getElementById("ws-title").value.trim();
  const price = parseFloat(document.getElementById("ws-price").value) || 0;
  const url = document.getElementById("ws-url").value.trim();
  if (!title) return uiAlert("Введите название.");
  let savedId = editId ? Number(editId) : Date.now();
  if (editId) {
    const w = state.wishlists.find(x => String(x.id) === String(editId));
    if (w) { Object.assign(w, { cat, title, price, url }); savedId = w.id; }
  } else {
    state.wishlists.unshift({ id: savedId, cat, title, price, url, bought: false });
  }
  const bdVal = document.getElementById("ws-birthday-select")?.value || "";
  if (Array.isArray(state.birthdays)) {
    state.birthdays.forEach(b => {
      if (bdVal && String(b.id) === String(bdVal)) {
        b.wishCat = cat;
        b.wishItemId = savedId;
      } else if (String(b.wishItemId) === String(savedId)) {
        b.wishItemId = null;
      }
    });
  }
  openWishCats[cat] = true;
  saveState(); closeModal("modal-wish"); renderWishlists();
  if (typeof renderProgressCalendar === "function") renderProgressCalendar();
}

function toggleWishBought(id) {
  const w = state.wishlists.find(x => x.id === id);
  if (w) { w.bought = !w.bought; saveState(); renderWishlists(); }
}

function deleteWishItem(id) {
  state.wishlists = state.wishlists.filter(x => x.id !== id);
  saveState(); renderWishlists();
}

function openQuickExpense() { openTxModal(); setTxType("expense"); }

function openTxModal(editId = null) {
  document.getElementById("tx-edit-id").value = editId || "";
  document.getElementById("tx-calc-hint").textContent = "";
  if (editId) {
    const t = state.transactions.find(x => x.id === editId);
    if (!t) return;
    document.getElementById("tx-modal-title").textContent = "Редактировать операцию";
    setTxType(t.type);
    document.getElementById("tx-amt").value = t.amount;
    document.getElementById("tx-date").value = t.date;
    selectedTxCat = t.cat;
    renderTxCats();
    document.getElementById("tx-desc").value = t.desc || "";
  } else {
    document.getElementById("tx-modal-title").textContent = "Новая операция";
    document.getElementById("tx-amt").value = "";
    document.getElementById("tx-date").value = todayStr();
    document.getElementById("tx-desc").value = "";
    setTxType("expense");
  }
  openModal("modal-tx");
}

function evalMathAmount(str) {
  const clean = String(str || "").replace(/,/g, ".").replace(/[^0-9.+\-*/()\s]/g, "").trim();
  if (!clean) return NaN;
  try {
    const res = Function('"use strict";return (' + clean + ')')();
    return typeof res === "number" && isFinite(res) ? Math.round(res * 100) / 100 : NaN;
  } catch (e) { return parseFloat(clean); }
}

function previewTxCalc() {
  const raw = document.getElementById("tx-amt").value;
  const val = evalMathAmount(raw);
  const hint = document.getElementById("tx-calc-hint");
  hint.textContent = (!isNaN(val) && /[+\-*/]/.test(raw)) ? `= ${val} ₽` : "";
}

function setTxType(tp) {
  curTxType = tp;
  ["expense", "income", "transfer"].forEach(k => document.getElementById("tx-type-" + k).classList.toggle("active", k === tp));
  const cats = state.finCategories[tp] || [];
  if (cats.length && !cats.some(c => c.name === selectedTxCat)) selectedTxCat = cats[0].name;
  renderTxCats();
}

function saveTx() {
  const editId = document.getElementById("tx-edit-id").value;
  const amt = evalMathAmount(document.getElementById("tx-amt").value);
  const dt = document.getElementById("tx-date").value || todayStr();
  if (isNaN(amt) || amt <= 0) return uiAlert("Введите корректную сумму.");
  const desc = document.getElementById("tx-desc").value.trim();

  if (editId) {
    const t = state.transactions.find(x => String(x.id) === String(editId));
    if (t) Object.assign(t, { type: curTxType, amount: amt, cat: selectedTxCat, desc, date: dt });
    saveState(); closeModal("modal-tx"); renderAll();
    return;
  }

  state.transactions.unshift({ id: Date.now(), type: curTxType, amount: amt, cat: selectedTxCat, desc, date: dt });
  closeModal("modal-tx");

  if (curTxType === "transfer" && (selectedTxCat === "Сбережения" || selectedTxCat === "Инвестиции")) {
    state.savingsBank = (state.savingsBank || 0) + amt;
    const blocks = Math.floor(state.savingsBank / 1000);
    if (blocks > 0) {
      state.savingsBank -= blocks * 1000;
      earnAction(blocks * 10, `Отложила ${blocks * 1000} ₽`, { habitId: 601 });
      return;
    }
  }
  saveState(); renderAll();
  const txTypeVal = document.getElementById("tx-type")?.value;
  if (txTypeVal === "expense" && typeof window.triggerButlerEvent === "function") {
    const td = todayStr();
    const spent = (state.transactions || []).filter(t => t.date === td && t.type === "expense").reduce((s, t) => s + t.amount, 0);
    if (spent > (state.dailyBudget || 300)) {
      window.triggerButlerEvent("budget_over", { over: Math.round(spent - (state.dailyBudget || 300)) });
    }
  }
}

function deleteTx(id) {
  const target = (state.transactions || []).find(x => x.id === id);
  if (target && target.payoutKey && Array.isArray(state.committedAutoPayouts)) {
    state.committedAutoPayouts = state.committedAutoPayouts.filter(k => k !== target.payoutKey);
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "committedAutoPayouts", target.payoutKey);
  }
  SyncPolicy.noteDeleted(state, "transactions", id);
  state.transactions = state.transactions.filter(x => x.id !== id);
  saveState(); renderAll();
}

// Finance Categories Manager (Add, Rename with Icon, Delete for Expense, Income & Transfer)
function openFinCatsManager() { renderFinCatsManager("expense"); openModal("modal-fincats-mgr"); }

function toggleFinCatBudgetFlag(idx, val) {
  if (state.finCategories.expense[idx]) {
    state.finCategories.expense[idx].countsBudget = val;
    saveState(); renderToday();
  }
}

function updateFinCatInline(type, idx, field, val) {
  const list = state.finCategories[type] || [];
  if (!list[idx]) return;
  const clean = String(val || "").trim();
  if (!clean) return;
  if (field === "icon") {
    list[idx].icon = clean;
  } else if (field === "name") {
    const oldName = list[idx].name;
    if (clean !== oldName) {
      list[idx].name = clean;
      state.transactions.forEach(t => { if (t.type === type && t.cat === oldName) t.cat = clean; });
      if (selectedTxCat === oldName) selectedTxCat = clean;
    }
  }
  saveState(); renderTxCats(); renderFinance();
  showToast("Категория обновлена");
}

async function renameFinCat(type, idx) {
  const list = state.finCategories[type] || [];
  if (!list[idx]) return;
  const oldName = list[idx].name;
  const ni = await uiPrompt("Иконка категории (эмодзи):", list[idx].icon || "");
  if (ni !== null && ni.trim()) list[idx].icon = ni.trim();
  const nn = await uiPrompt("Название категории:", oldName);
  if (nn && nn.trim() && nn.trim() !== oldName) {
    const clean = nn.trim();
    list[idx].name = clean;
    state.transactions.forEach(t => { if (t.type === type && t.cat === oldName) t.cat = clean; });
    if (selectedTxCat === oldName) selectedTxCat = clean;
  }
  saveState(); renderFinCatsManager(type); renderTxCats(); renderFinance();
}

function deleteFinCat(type, idx) {
  if ((state.finCategories[type] || []).length <= 1) return uiAlert("Оставь хотя бы одну категорию.");
  state.finCategories[type].splice(idx, 1);
  saveState(); renderFinCatsManager(type); renderTxCats();
}

function openFinPlanModal(editId = null) {
  document.getElementById("fp-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-fp");
  if (editId) {
    const p = state.finPlans.find(x => x.id === editId);
    if (!p) return;
    document.getElementById("fp-modal-title").textContent = "Редактировать копилку";
    document.getElementById("fp-name").value = p.name;
    document.getElementById("fp-target").value = p.target;
    document.getElementById("fp-saved").value = p.saved;
    document.getElementById("fp-note").value = p.note || "";
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("fp-modal-title").textContent = "Новая копилка";
    document.getElementById("fp-name").value = "";
    document.getElementById("fp-target").value = "";
    document.getElementById("fp-saved").value = 0;
    document.getElementById("fp-note").value = "";
    delBtn.style.display = "none";
  }
  openModal("modal-finplan");
}

function saveFinPlan() {
  const editId = document.getElementById("fp-edit-id").value;
  const name = document.getElementById("fp-name").value.trim();
  const target = parseFloat(document.getElementById("fp-target").value) || 1000;
  const saved = parseFloat(document.getElementById("fp-saved").value) || 0;
  const note = document.getElementById("fp-note").value.trim();
  if (!name) return;
  if (editId) {
    const p = state.finPlans.find(x => String(x.id) === String(editId));
    if (p) Object.assign(p, { name, target, saved, note });
  } else {
    state.finPlans.push({ id: Date.now(), name, target, saved, note });
  }
  saveState(); closeModal("modal-finplan"); renderFinance();
}

async function topUpFinPlan(id) {
  const p = state.finPlans.find(x => x.id === id);
  if (!p) return;
  const add = parseFloat(await uiPrompt(`Сколько добавить в «${p.name}»?`));
  if (isNaN(add) || add <= 0) return;
  p.saved += add;
  saveState(); renderFinance();
}

function deleteFinPlan() {
  const editId = document.getElementById("fp-edit-id").value;
  state.finPlans = state.finPlans.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-finplan"); renderFinance();
}

// --- Универсальные зарплатные правила, палитра категорий и блок сбережений ---
(function() {
  // ---------- 8. UNIVERSAL SALARY & BONUS RULES (WEEKLY CROSS-MONTH) ----------
  function ensureSalaryRules() {
    if (Array.isArray(state.salaryRules) && state.salaryRules.length) return state.salaryRules;
    const sc = state.salaryConfig || {};
    const rules = [];
    if (sc.mode === "fixed") {
      if (sc.advanceAmt > 0) rules.push({ id: 1, name: "Аванс", period: "half_1", calc: "fixed", amount: sc.advanceAmt, payDom: sc.advanceDay || 20, payDow: 5 });
      if (sc.salaryAmt > 0) rules.push({ id: 2, name: "Основная зарплата", period: "monthly_prev", calc: "fixed", amount: sc.salaryAmt, payDom: sc.salaryDay || 5, payDow: 5 });
    } else if (sc.mode !== "free") {
      const baseRate = parseFloat(sc.shiftBaseRate);
      const bonusRate = parseFloat(sc.dayRate);
      if (baseRate > 0) rules.push({ id: 1, name: "Зарплата за неделю", period: "weekly", calc: "per_shift", amount: baseRate, payDow: sc.weekPayDow !== undefined ? parseInt(sc.weekPayDow, 10) : 5, payDom: 1 });
      if (bonusRate > 0) rules.push({ id: 2, name: "Премия за месяц", period: "monthly_prev", calc: "per_shift", amount: bonusRate, payDow: 5, payDom: sc.bonusPayDay || 5 });
    }
    state.salaryRules = rules;
    return state.salaryRules;
  }

  window.onSalRulePeriodChange = function() {
    const p = document.getElementById("sr-period").value;
    document.getElementById("sr-paydow-wrap").style.display = p === "weekly" ? "block" : "none";
    document.getElementById("sr-paydom-wrap").style.display = p === "weekly" ? "none" : "block";
  };

  function formatRuleDateRange(r) {
    if (r.startDate && r.endDate) return `с ${r.startDate} по ${r.endDate}`;
    if (r.startDate) return `с ${r.startDate}`;
    if (r.endDate) return `по ${r.endDate}`;
    return "без ограничения по дате";
  }

  window.renderSalaryRulesList = function() {
    const rules = ensureSalaryRules();
    const box = document.getElementById("sal-rules-list");
    if (!box) return;
    if (!rules.length) {
      box.innerHTML = `<div class="sub-card" style="font-size:12px; color:var(--text-muted); text-align:center;">Правил авторасчёта нет (свободный учёт). Добавьте правило ниже.</div>`;
      return;
    }
    const dowNames = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
    const pLabels = { weekly: "Неделя (Пн–Вс)", monthly_prev: "Прошлый месяц", half_1: "1–15 числа", half_2_prev: "16–конец прошл. мес." };
    box.innerHTML = rules.map(r => `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700; font-size:13px;">${escapeHtml(r.name)}</div>
          <div style="font-size:11px; color:var(--text-muted);">
            ${pLabels[r.period] || r.period} · ${r.calc === "fixed" ? (r.amount + " " + curSym() + " фикс.") : (r.amount + " " + curSym() + " / смена")} · Выплата: ${r.period === "weekly" ? dowNames[r.payDow] : (r.payDom + "-го числа")}
          </div>
          <div style="font-size:10.5px; color:var(--accent-soft); margin-top:2px;">Действует: ${escapeHtml(formatRuleDateRange(r))}</div>
        </div>
        <div style="display:flex; gap:4px; flex-shrink:0;">
          <button type="button" class="mini-icon" onclick="editSalaryRule(${r.id})" title="Редактировать">✎</button>
          <button type="button" class="mini-icon" onclick="deleteSalaryRule(${r.id})" title="Удалить">✕</button>
        </div>
      </div>
    `).join("");
  };

  window.ensureSalaryRules = ensureSalaryRules;

  function resetSalaryRuleForm() {
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV("sr-edit-id", "");
    setV("sr-name", "");
    setV("sr-amount", "");
    setV("sr-start-date", "");
    setV("sr-end-date", "");
    const titleEl = document.getElementById("sr-form-title");
    if (titleEl) titleEl.textContent = "Добавить правило выплаты";
    const btnEl = document.getElementById("sr-add-btn");
    if (btnEl) btnEl.textContent = "+ Добавить правило";
  }

  window.editSalaryRule = function(id) {
    const r = ensureSalaryRules().find(x => String(x.id) === String(id));
    if (!r) return;
    const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v; };
    setV("sr-edit-id", String(r.id));
    setV("sr-name", r.name || "");
    setV("sr-period", r.period || "weekly");
    setV("sr-calc", r.calc || "per_shift");
    setV("sr-amount", r.amount || "");
    setV("sr-paydow", r.payDow !== undefined ? String(r.payDow) : "5");
    setV("sr-paydom", r.payDom !== undefined ? String(r.payDom) : "5");
    setV("sr-start-date", r.startDate || "");
    setV("sr-end-date", r.endDate || "");
    onSalRulePeriodChange();
    const titleEl = document.getElementById("sr-form-title");
    if (titleEl) titleEl.textContent = "Редактировать правило";
    const btnEl = document.getElementById("sr-add-btn");
    if (btnEl) btnEl.textContent = "Сохранить правило";
  };

  window.addSalaryRuleFromForm = function() {
    const editId = document.getElementById("sr-edit-id")?.value || "";
    const nameEl = document.getElementById("sr-name");
    const periodEl = document.getElementById("sr-period");
    const calcEl = document.getElementById("sr-calc");
    const amtEl = document.getElementById("sr-amount");
    const dowEl = document.getElementById("sr-paydow");
    const domEl = document.getElementById("sr-paydom");
    const startDate = (document.getElementById("sr-start-date")?.value || "").trim();
    const endDate = (document.getElementById("sr-end-date")?.value || "").trim();

    const name = (nameEl && nameEl.value ? nameEl.value.trim() : "") || "Зарплата за неделю";
    const period = periodEl ? periodEl.value : "weekly";
    const calc = calcEl ? calcEl.value : "per_shift";
    const rawAmt = (amtEl && amtEl.value ? String(amtEl.value) : "").replace(",", ".").replace(/\s+/g, "");
    const amount = parseFloat(rawAmt) || 0;
    const payDow = dowEl ? parseInt(dowEl.value, 10) : 5;
    const payDom = Math.min(28, Math.max(1, parseInt(domEl ? domEl.value : "10", 10) || 10));
    if (amount <= 0) {
      uiAlert("Укажите сумму или ставку за смену больше нуля.");
      return false;
    }
    if (startDate && endDate && endDate < startDate) {
      uiAlert("Дата окончания правила не может быть раньше даты начала.");
      return false;
    }
    if (!Array.isArray(state.salaryRules)) state.salaryRules = [];
    const rulePayload = {
      name, period, calc, amount,
      payDow: isNaN(payDow) ? 5 : payDow,
      payDom,
      startDate,
      endDate
    };
    if (editId) {
      const existing = state.salaryRules.find(x => String(x.id) === String(editId));
      if (existing) Object.assign(existing, rulePayload);
    } else {
      state.salaryRules.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        ...rulePayload
      });
    }
    resetSalaryRuleForm();
    saveState();
    if (typeof renderSalaryRulesList === "function") renderSalaryRulesList();
    if (typeof renderFinance === "function") renderFinance();
    showToast(editId ? `Правило «${name}» обновлено` : `Правило «${name}» добавлено`);
    return true;
  };

  window.saveSalaryConfig = function() {
    const amtEl = document.getElementById("sr-amount");
    const rawAmt = (amtEl && amtEl.value ? String(amtEl.value) : "").replace(",", ".").replace(/\s+/g, "");
    if (parseFloat(rawAmt) > 0) {
      window.addSalaryRuleFromForm();
    }
    saveState();
    closeModal("modal-salary-config");
    if (typeof renderFinance === "function") renderFinance();
    showToast("Правила выплат сохранены");
  };

  window.deleteSalaryRule = function(id) {
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "salaryRules", id);
    state.salaryRules = ensureSalaryRules().filter(r => r.id !== id);
    saveState();
    renderSalaryRulesList();
    renderFinance();
  };

  window.openSalaryConfigModal = function() {
    ensureSalaryRules();
    resetSalaryRuleForm();
    onSalRulePeriodChange();
    renderSalaryRulesList();
    openModal("modal-salary-config");
  };
  window.buildMonthForecastTimelineSingle = function(year, monthIdx, startBal) {
    const rules = ensureSalaryRules();
    const shifts = Array.isArray(state.workShifts) ? state.workShifts : [];
    const shiftSet = new Set(shifts);
    const prefix = `${year}-${String(monthIdx + 1).padStart(2, "0")}-`;
    const daysInM = new Date(year, monthIdx + 1, 0).getDate();

    const prevM = monthIdx === 0 ? 11 : monthIdx - 1;
    const prevY = monthIdx === 0 ? year - 1 : year;
    const prevDaysInM = new Date(prevY, prevM + 1, 0).getDate();
    const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, "0")}-`;
    const prevMonthShifts = shifts.filter(ds => ds.startsWith(prevPrefix));
    const curMonthShifts = shifts.filter(ds => ds.startsWith(prefix));

    const dayEvents = {};
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      dayEvents[ds] = { isShift: shiftSet.has(ds), autoItems: [], manualItems: [], inc: 0, exp: 0, endBal: 0 };
      const dtObj = new Date(year, monthIdx, d);
      const dow = dtObj.getDay();

      const committedSet = new Set(Array.isArray(state.committedAutoPayouts) ? state.committedAutoPayouts : []);
      const pushAutoItem = (kind, title, amount, ruleId) => {
        const payoutKey = `${ds}|${kind}|${ruleId || 0}|${Math.round(amount)}`;
        const legacyKey = `${ds}|${kind}|${Math.round(amount)}`;
        const isCommitted = committedSet.has(payoutKey) || committedSet.has(legacyKey);
        dayEvents[ds].autoItems.push({ kind, title, amount, type: "income", payoutKey, committed: isCommitted });
        if (!isCommitted) dayEvents[ds].inc += amount;
      };
      const shiftInRule = (sDs, rule) => (!rule.startDate || sDs >= rule.startDate) && (!rule.endDate || sDs <= rule.endDate);
      const fixedActiveOn = (pDs, rule) => (!rule.startDate || pDs >= rule.startDate) && (!rule.endDate || pDs <= rule.endDate);

      rules.forEach(rule => {
        if (rule.startDate && ds < rule.startDate) return;
        if (rule.calc === "fixed" && !fixedActiveOn(ds, rule)) return;

        if (rule.period === "weekly" && dow === rule.payDow) {
          const isoDow = dow === 0 ? 7 : dow;
          const mondayOffset = (dow >= 1 && dow <= 4) ? -(isoDow - 1 + 7) : -(isoDow - 1);
          const monDs = addDaysToStr(ds, mondayOffset);
          let wShifts = 0;
          for (let k = 0; k < 7; k++) {
            const chk = addDaysToStr(monDs, k);
            if (shiftSet.has(chk) && shiftInRule(chk, rule)) wShifts++;
          }
          const amt = rule.calc === "fixed" ? rule.amount : (wShifts * rule.amount);
          if (amt > 0) {
            const sunDs = addDaysToStr(monDs, 6);
            pushAutoItem("week_pay", `${rule.name} (${monDs.slice(5)}–${sunDs.slice(5)}: ${wShifts} см.)`, amt, rule.id);
          }
        } else if (rule.period === "monthly_prev" && d === Math.min(daysInM, rule.payDom || 5)) {
          const cnt = prevMonthShifts.filter(s => shiftInRule(s, rule)).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            pushAutoItem("prev_bonus", `${rule.name} (прошл. мес.: ${cnt} см.)`, amt, rule.id);
          }
        } else if (rule.period === "half_1" && d === Math.min(daysInM, rule.payDom || 20)) {
          const cnt = curMonthShifts.filter(s => parseInt(s.slice(8), 10) <= 15 && shiftInRule(s, rule)).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            pushAutoItem("half_1", `${rule.name} (1–15 числа${rule.calc === "per_shift" ? ": " + cnt + " см." : ""})`, amt, rule.id);
          }
        } else if (rule.period === "half_2_prev" && d === Math.min(daysInM, rule.payDom || 5)) {
          const cnt = prevMonthShifts.filter(s => parseInt(s.slice(8), 10) >= 16 && shiftInRule(s, rule)).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            pushAutoItem("half_2", `${rule.name} (16–${prevDaysInM} прошл. мес.${rule.calc === "per_shift" ? ": " + cnt + " см." : ""})`, amt, rule.id);
          }
        }
      });
    }

    (state.finForecast || []).forEach(item => {
      if (item.committed) return;
      const ds = item.date || todayStr();
      if (!dayEvents[ds]) return;
      dayEvents[ds].manualItems.push(item);
      if (item.type === "income") dayEvents[ds].inc += (parseFloat(item.amount) || 0);
      else dayEvents[ds].exp += (parseFloat(item.amount) || 0);
    });

    const todayIso = todayStr();
    let running = startBal;
    let totalPlannedInc = 0, totalPlannedExp = 0;
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      if (ds >= todayIso) {
        running += dayEvents[ds].inc - dayEvents[ds].exp;
        totalPlannedInc += dayEvents[ds].inc;
        totalPlannedExp += dayEvents[ds].exp;
      }
      dayEvents[ds].endBal = running;
    }

    const monthlyBonusRule = rules.find(r => r.period === "monthly_prev");
    const nextMonthBonus = monthlyBonusRule ? (monthlyBonusRule.calc === "fixed" ? monthlyBonusRule.amount : curMonthShifts.length * monthlyBonusRule.amount) : 0;
    const nextM = monthIdx === 11 ? 0 : monthIdx + 1;
    const nextY = monthIdx === 11 ? year + 1 : year;
    const nextBonusDate = `${nextY}-${String(nextM + 1).padStart(2, "0")}-${String((monthlyBonusRule && monthlyBonusRule.payDom) || 5).padStart(2, "0")}`;

    return {
      dayEvents, startBal, endMonthBal: running, totalPlannedInc, totalPlannedExp,
      curShiftCount: curMonthShifts.length, nextMonthBonus, nextBonusDate
    };
  };


  // ---------- 10. FINANCE CATEGORIES: COLOR PALETTE + OPTIONAL EMOJIS ----------
  const FIN_SWATCHES = [
    "#7d6750", "#8aaec4", "#6e98eb", "#5c8a72", "#9b6b7a", "#b57c5c",
    "#8e7bb0", "#5b7a8c", "#a38c5a", "#6d8c65", "#c4747e", "#788496"
  ];
  const COLOR_NAME_MAP = {
    blush: "#c4747e", sky: "#8aaec4", mint: "#5c8a72", lavender: "#8e7bb0", peach: "#b57c5c", sage: "#6d8c65"
  };
  function getCatHex(c) {
    if (c && c.hex) return c.hex;
    if (c && c.color && COLOR_NAME_MAP[c.color]) return COLOR_NAME_MAP[c.color];
    return "#8aaec4";
  }

  window.toggleFinCatEmojiMode = function(on) {
    state.finUseEmoji = !!on;
    saveState();
    const iconInp = document.getElementById("fcm-new-icon");
    if (iconInp) iconInp.style.display = on ? "block" : "none";
    renderFinCatsManager(fcmActiveType || "expense");
    renderTxCats();
  };

  window.renderTxCats = function() {
    const cats = state.finCategories[curTxType] || [];
    const useEmoji = !!state.finUseEmoji;
    document.getElementById("tx-cat-grid").innerHTML = cats.map(c => {
      const hex = getCatHex(c);
      return `
        <div class="cat-tile ${selectedTxCat === c.name ? "selected" : ""}" onclick="selectedTxCat='${escapeAttr(c.name)}'; renderTxCats();">
          ${useEmoji && c.icon ? `<div style="font-size:15px; line-height:1.1; margin-bottom:3px;">${escapeHtml(c.icon)}</div>` : `<div class="cat-dot" style="background:${hex};"></div>`}
          <div>${escapeHtml(c.name)}</div>
        </div>
      `;
    }).join("");
  };

  window.renderFinCatsManager = function(type) {
    fcmActiveType = type;
    ["expense", "income", "transfer"].forEach(k => {
      const el = document.getElementById("fcm-tab-" + k);
      if (el) el.classList.toggle("active", k === type);
    });
    const useEmoji = !!state.finUseEmoji;
    const chk = document.getElementById("fcm-use-emoji");
    if (chk) chk.checked = useEmoji;
    const iconInp = document.getElementById("fcm-new-icon");
    if (iconInp) iconInp.style.display = useEmoji ? "block" : "none";

    const swBox = document.getElementById("fcm-palette-swatches");
    const curNewHex = document.getElementById("fcm-new-color")?.value || "#8aaec4";
    if (swBox) {
      swBox.innerHTML = FIN_SWATCHES.map(hex => `
        <span class="swatch-dot ${curNewHex.toLowerCase() === hex.toLowerCase() ? "active" : ""}" style="background:${hex};" onclick="document.getElementById('fcm-new-color').value='${hex}'; renderFinCatsManager('${type}');"></span>
      `).join("");
    }

    if (!Array.isArray(state.finCategories[type])) state.finCategories[type] = [];
    const list = state.finCategories[type];
    document.getElementById("fcm-list").innerHTML = list.map((c, idx) => {
      const hex = getCatHex(c);
      return `
        <div class="task-row" style="padding:7px 2px; gap:6px;">
          <input type="color" value="${hex}" style="width:28px; height:28px; border:none; background:transparent; cursor:pointer; flex-shrink:0;" onchange="updateFinCatInline('${type}', ${idx}, 'hex', this.value)" title="Цвет категории">
          ${useEmoji ? `<input type="text" class="input" style="margin:0; width:40px; padding:4px; text-align:center; font-size:13px;" value="${escapeAttr(c.icon || "")}" onchange="updateFinCatInline('${type}', ${idx}, 'icon', this.value)" title="Эмодзи">` : ""}
          <input type="text" class="input" style="margin:0; flex:1; padding:5px 8px; font-size:12.5px;" value="${escapeAttr(c.name)}" onchange="updateFinCatInline('${type}', ${idx}, 'name', this.value)">
          ${type === "expense" ? `
            <label style="display:flex; align-items:center; gap:3px; font-size:10px; color:var(--text-muted); cursor:pointer; white-space:nowrap;">
              <input type="checkbox" ${c.countsBudget !== false ? "checked" : ""} onchange="toggleFinCatBudgetFlag(${idx}, this.checked)">
              <span>Лимит</span>
            </label>
          ` : ""}
          <button class="mini-icon" onclick="deleteFinCat('${type}', ${idx})" title="Удалить">✕</button>
        </div>
      `;
    }).join("");
  };

  window.addFinCatFromMgr = function() {
    const hex = document.getElementById("fcm-new-color")?.value || "#8aaec4";
    const icon = (document.getElementById("fcm-new-icon")?.value || "").trim();
    const name = (document.getElementById("fcm-new-name")?.value || "").trim();
    if (!name) return uiAlert("Введите название категории.");
    if (!Array.isArray(state.finCategories[fcmActiveType])) state.finCategories[fcmActiveType] = [];
    state.finCategories[fcmActiveType].push({ name, hex, color: "sky", icon, countsBudget: fcmActiveType === "expense" });
    document.getElementById("fcm-new-name").value = "";
    saveState();
    renderFinCatsManager(fcmActiveType);
    renderTxCats();
  };


  // ---------- 7. FINANCE: SAVINGS -> HISTORY, MONTHLY ANALYTICS + SAVINGS + FULL HISTORY BUTTON ----------
  window.openSavingsFocus = function() {
    openFinTypeHistory("invest");
  };


})();


// --- Настройки остатка на карте и дневного бюджета (внутри раздела «Финансы») ---
function openFinanceBudgetModal() {
  const wEl = document.getElementById("fin-cfg-wallet");
  const dEl = document.getElementById("fin-cfg-daily-budget");
  if (wEl) wEl.value = Math.round(getLiveWalletBalance());
  if (dEl) dEl.value = state.dailyBudget || 300;
  openModal("modal-finance-budget");
}

function saveFinanceBudgetModal() {
  const wVal = parseFloat(document.getElementById("fin-cfg-wallet")?.value);
  if (!isNaN(wVal)) {
    const curWallet = getLiveWalletBalance();
    state.initialBalance = ((typeof state.initialBalance === "number") ? state.initialBalance : 0) + (wVal - curWallet);
  }
  const dVal = parseInt(document.getElementById("fin-cfg-daily-budget")?.value, 10);
  if (!isNaN(dVal) && dVal >= 0) state.dailyBudget = dVal;
  saveState();
  closeModal("modal-finance-budget");
  renderAll();
  showToast("Настройки бюджета сохранены");
}

// ==================== 18. COMPASS & PRIORITY FOCUS BIG GOALS (DEADLINE CALENDAR, ADD TASK, FARM PICKER) ====================
function toggleQuestExpand(id) {
  expandedQuests[id] = !expandedQuests[id];
  renderQuests();
}

function formatDeadlineInfo(dl) {
  if (!dl) return "Без жёсткого срока";
  if (/^\d{4}-\d{2}-\d{2}$/.test(dl)) {
    const rem = diffDaysStr(todayStr(), dl);
    if (rem > 0) return `Дедлайн: ${dl} (осталось ${rem} дн.)`;
    if (rem === 0) return `Дедлайн: сегодня (${dl})`;
    return `Дедлайн: ${dl} (просрочено на ${Math.abs(rem)} дн.)`;
  }
  return `Срок: ${dl}`;
}

function renderQuests() {
  // Priority goal always rises to the top!
  const sorted = [...state.quests].sort((a, b) => (b.focus ? 1 : 0) - (a.focus ? 1 : 0));
  document.getElementById("quests-list").innerHTML = sorted.map(q => {
    const pct = Math.min(100, Math.round((q.cur / Math.max(1, q.target)) * 100));
    const isExp = !!expandedQuests[q.id];
    const linkedNames = (q.linkedHabits || []).map(hid => state.habits.find(h => h.id === hid)?.name).filter(Boolean);
    const dlText = formatDeadlineInfo(q.deadline || q.horizon);
    return `
      <div class="sub-card ${q.focus ? 'quest-priority-card' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <div style="min-width:0; flex:1; cursor:pointer;" onclick="toggleQuestExpand(${q.id})">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <strong style="font-size:13.5px;">${isExp ? "▾ " : "▸ "}${escapeHtml(q.title)}</strong>
            </div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${escapeHtml(dlText)} · Награда: ${escapeHtml(q.reward)}</div>
          </div>
          <div style="display:flex; gap:5px; align-items:center;">
            <button type="button" class="quest-flag-btn ${q.focus ? "active" : ""}" onclick="setFocusQuest(${q.id})" title="Отметить флажком" aria-label="Отметить флажком">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="${q.focus ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
            </button>
            <button type="button" class="mini-icon" onclick="openQuestModal(${q.id})">✎</button>
          </div>
        </div>
        <div class="bar-track" style="margin-top:8px;"><div class="bar-fill" style="width:${pct}%;"></div></div>
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; color:var(--text-muted);">
          <span>Прогресс: ${q.cur} / ${q.target} (${pct}%)</span>
          <div style="display:flex; gap:6px;">
            <button class="mini-icon" onclick="stepQuest(${q.id},-1)">−</button>
            <button class="mini-icon" onclick="stepQuest(${q.id},1)">+</button>
          </div>
        </div>
        ${isExp ? `
          <div style="margin-top:10px; padding-top:8px; border-top:1px dashed var(--border-color); font-size:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <span style="font-weight:700; color:var(--accent-soft);">Задачи для достижения цели:</span>
              <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="addStepToQuest(${q.id})">+ Задача</button>
            </div>
            ${(q.steps && q.steps.length) ? q.steps.map((st, idx) => {
              const txt = typeof st === "string" ? st : st.text;
              const done = typeof st === "object" && st.done;
              return `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 0; border-bottom:1px solid var(--border-color);">
                <div style="display:flex; align-items:center; gap:7px; flex:1; cursor:pointer;" onclick="toggleQuestRoadmapStep(${q.id}, ${idx})">
                  <div class="chk ${done ? 'done' : ''}" style="width:17px; height:17px; font-size:11px;">${done ? '✓' : ''}</div>
                  <span style="${done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(txt)}</span>
                </div>
                <div style="display:flex; gap:4px;">
                  <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="pushQuestStepToToday(${q.id}, ${idx})">В план</button>
                  <button class="mini-icon" style="width:21px; height:21px; font-size:10px;" onclick="deleteQuestStep(${q.id}, ${idx})">✕</button>
                </div>
              </div>`;
            }).join("") : `<div style="font-size:11px; color:var(--text-muted);">Этапов нет. Нажмите «+ Задача».</div>`}
            ${linkedNames.length ? `<div style="font-size:11px; color:var(--text-muted); margin-top:7px;">Привязано из фарма: ${escapeHtml(linkedNames.join(", "))}</div>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

async function addStepToQuest(qId) {
  const q = state.quests.find(x => x.id === qId);
  if (!q) return;
  const txt = await uiPrompt("Новая задача для достижения цели:");
  if (!txt || !txt.trim()) return;
  if (!q.steps) q.steps = [];
  q.steps.push({ text: txt.trim(), done: false });
  expandedQuests[qId] = true;
  saveState(); renderQuests();
}

function deleteQuestStep(qId, sIdx) {
  const q = state.quests.find(x => x.id === qId);
  if (!q || !q.steps) return;
  q.steps.splice(sIdx, 1);
  saveState(); renderQuests();
}

function pushQuestStepToToday(qId, sIdx) {
  const q = state.quests.find(x => x.id === qId);
  if (!q || !q.steps || !q.steps[sIdx]) return;
  const st = q.steps[sIdx];
  const txt = typeof st === "string" ? st : st.text;
  openTaskModal(null, `${q.title}: ${txt}`, 5);
}

function toggleQuestRoadmapStep(qId, sIdx) {
  const q = state.quests.find(x => x.id === qId);
  if (!q || !q.steps || q.steps[sIdx] === undefined) return;
  const cur = q.steps[sIdx];
  const obj = typeof cur === "string" ? { text: cur, done: false } : cur;
  obj.done = !obj.done;
  q.steps[sIdx] = obj;
  if (obj.done) q.cur = Math.min(q.target, q.cur + 1);
  else q.cur = Math.max(0, q.cur - 1);
  saveState(); renderQuests(); renderToday();
}

function setFocusQuest(id) {
  const target = state.quests.find(q => q.id === id);
  const wasFocused = !!(target && target.focus);
  state.quests.forEach(q => { q.focus = false; });
  if (target && !wasFocused) target.focus = true;
  saveState(); renderQuests(); renderToday();
}
function stepQuest(id, delta) {
  const q = state.quests.find(x => x.id === id);
  if (q) { q.cur = Math.max(0, Math.min(q.target, q.cur + delta)); saveState(); renderQuests(); renderToday(); }
}

let questModalLinkedDraft = [];
function openQuestModal(editId = null) {
  document.getElementById("q-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-quest");
  document.getElementById("q-habit-filter").value = "";
  if (editId) {
    const q = state.quests.find(x => x.id === editId);
    if (!q) return;
    document.getElementById("q-modal-title").textContent = "Редактировать цель";
    document.getElementById("q-title").value = q.title;
    document.getElementById("q-deadline").value = /^\d{4}-\d{2}-\d{2}$/.test(q.deadline || "") ? q.deadline : "";
    document.getElementById("q-target").value = q.target;
    document.getElementById("q-reward").value = q.reward;
    document.getElementById("q-steps-text").value = (q.steps || []).map(s => typeof s === "string" ? s : s.text).join("\n");
    questModalLinkedDraft = [...(q.linkedHabits || [])];
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("q-modal-title").textContent = "Новая большая цель";
    document.getElementById("q-title").value = "";
    document.getElementById("q-deadline").value = addDaysToStr(todayStr(), 30);
    document.getElementById("q-target").value = 15;
    document.getElementById("q-reward").value = "";
    document.getElementById("q-steps-text").value = "";
    questModalLinkedDraft = [];
    delBtn.style.display = "none";
  }
  filterQuestHabitChecklist();
  openModal("modal-quest");
}

function toggleQuestHabitDraft(hid, checked) {
  if (checked && !questModalLinkedDraft.includes(hid)) questModalLinkedDraft.push(hid);
  else if (!checked) questModalLinkedDraft = questModalLinkedDraft.filter(x => x !== hid);
}

function filterQuestHabitChecklist() {
  const q = (document.getElementById("q-habit-filter").value || "").trim().toLowerCase();
  const earnHabits = state.habits.filter(h => h.type === "earn" && (!q || h.name.toLowerCase().includes(q) || h.cat.toLowerCase().includes(q)));
  document.getElementById("q-linked-checklist").innerHTML = earnHabits.map(h => `
    <label style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 2px; border-bottom:1px solid var(--border-color); font-size:12px; cursor:pointer;">
      <div style="display:flex; align-items:center; gap:8px;">
        <input type="checkbox" ${questModalLinkedDraft.includes(h.id) ? "checked" : ""} onchange="toggleQuestHabitDraft(${h.id}, this.checked)">
        <span>${escapeHtml(h.name)}</span>
      </div>
      ${isFarmModeOn() ? `<span class="pts-hide-when-no-farm" style="font-size:10.5px; color:var(--text-muted);">+${h.pts} б.</span>` : ""}
    </label>
  `).join("");
}

function saveQuest() {
  const editId = document.getElementById("q-edit-id").value;
  const title = document.getElementById("q-title").value.trim();
  if (!title) return;
  const deadline = document.getElementById("q-deadline").value || "";
  const target = parseInt(document.getElementById("q-target").value) || 10;
  const reward = document.getElementById("q-reward").value.trim() || "Личная победа";
  const rawLines = document.getElementById("q-steps-text").value.split("\n").map(s => s.trim()).filter(Boolean);
  const linkedHabits = [...questModalLinkedDraft];

  if (editId) {
    const q = state.quests.find(x => String(x.id) === String(editId));
    if (q) {
      const oldMap = new Map((q.steps || []).map(s => [typeof s === "string" ? s : s.text, typeof s === "object" && s.done]));
      const steps = rawLines.map(txt => ({ text: txt, done: !!oldMap.get(txt) }));
      Object.assign(q, { title, deadline, target, reward, steps, linkedHabits });
    }
  } else {
    const steps = rawLines.map(txt => ({ text: txt, done: false }));
    state.quests.push({ id: Date.now(), title, deadline, cur: 0, target, reward, focus: state.quests.length === 0, steps, linkedHabits, linkedDoctors: [] });
  }
  saveState(); closeModal("modal-quest"); renderQuests(); renderToday();
}

function deleteQuest() {
  const editId = document.getElementById("q-edit-id").value;
  state.quests = state.quests.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-quest"); renderQuests(); renderToday();
}

function renderCompass() {
  document.getElementById("compass-sections").innerHTML = state.orientirs.map(sec => `
    <div class="sub-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <strong style="color:var(--accent-soft); font-size:13px;">${escapeHtml(sec.title)}</strong>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="renameOrientirBlock('${sec.id}')">✎</button>
          <button class="mini-icon" onclick="deleteOrientirBlock('${sec.id}')">✕</button>
        </div>
      </div>
      ${sec.items.map((it, idx) => `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; padding:4px 0; font-size:12.5px; border-bottom:1px solid var(--border-color);">
          <span style="flex:1;">• ${escapeHtml(it)}</span>
          <div style="display:flex; gap:4px;">
            <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="editCompassItem('${sec.id}',${idx})">✎</button>
            <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteCompassItem('${sec.id}',${idx})">✕</button>
          </div>
        </div>
      `).join("")}
    </div>
  `).join("");
  document.getElementById("ci-sec").innerHTML = state.orientirs.map(s => `<option value="${s.id}">${escapeHtml(s.title)}</option>`).join("");
}

async function addOrientirBlock() {
  const title = await uiPrompt("Название нового блока ориентиров:");
  if (!title || !title.trim()) return;
  state.orientirs.push({ id: "o" + Date.now(), title: title.trim(), items: [] });
  saveState(); renderCompass();
}

async function renameOrientirBlock(secId) {
  const sec = state.orientirs.find(s => s.id === secId);
  if (!sec) return;
  const nn = await uiPrompt("Новое название блока:", sec.title);
  if (nn && nn.trim()) { sec.title = nn.trim(); saveState(); renderCompass(); }
}

async function deleteOrientirBlock(secId) {
  if (!await uiConfirm("Удалить этот блок ориентиров?")) return;
  state.orientirs = state.orientirs.filter(s => s.id !== secId);
  saveState(); renderCompass();
}

async function editCompassItem(secId, idx) {
  const sec = state.orientirs.find(s => s.id === secId);
  if (!sec) return;
  const nt = await uiPrompt("Изменить пункт:", sec.items[idx]);
  if (nt && nt.trim()) { sec.items[idx] = nt.trim(); saveState(); renderCompass(); }
}

function deleteCompassItem(secId, idx) {
  const sec = state.orientirs.find(s => s.id === secId);
  if (sec) { sec.items.splice(idx, 1); saveState(); renderCompass(); }
}

// --- Пакетный ввод пунктов в Ориентирах ---
(function() {
  // ---------- 6. ORIENTIRS BATCH LIST INPUT ----------
  function upgradeOrientirModal() {
    const inp = document.getElementById("ci-text");
    if (!inp || inp.tagName === "TEXTAREA") return;
    const ta = document.createElement("textarea");
    ta.id = "ci-text";
    ta.className = "textarea";
    ta.style.minHeight = "120px";
    ta.placeholder = "Введите один пункт или вставьте список (по одному пункту на строку)...";
    inp.replaceWith(ta);
  }

  window.addCompassItem = function () {
    const secId = document.getElementById("ci-sec")?.value;
    const raw = (document.getElementById("ci-text")?.value || "").trim();
    if (!raw) return;
    const lines = raw.split(/\r?\n/).map((s) => s.replace(/^[\s•\-*—\d.)]+/, "").trim()).filter(Boolean);
    const sec = (state.orientirs || []).find((s) => s.id === secId);
    if (sec && lines.length) {
      sec.items.push(...lines);
      document.getElementById("ci-text").value = "";
      saveState();
      closeModal("modal-compass-item");
      renderCompass();
      showToast(lines.length > 1 ? `Добавлено пунктов: ${lines.length}` : "Ориентир добавлен");
    }
  };

  window.upgradeOrientirModal = upgradeOrientirModal;
})();

// ==================== 19. NAVIGATION, UNIFIED PROFILE, PERSONAL VAULT, SNAPSHOTS & BACKUP ====================
function switchView(viewId, navEl) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-" + viewId).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  if (navEl) navEl.classList.add("active");
  const titles = { today: "Сегодня", farm: "Фарм и магазин", study: "Учёба", body: "Тело", finance: "Финансы", compass: "Ориентиры" };
  document.getElementById("page-heading").textContent = titles[viewId] || "Система баллов";
  if (viewId === "study") renderStudyNav();
  if (viewId === "body") applySectionVisibility();
  if (viewId === "finance") applySectionVisibility();
  if (typeof window.renderHintForTab === "function") window.renderHintForTab(viewId);
  if (typeof window.updateTodayDateBadge === "function") window.updateTodayDateBadge();
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function openOrientirsView() {
  switchView("compass", null);
}

function toggleAccordion(id) { document.getElementById(id).classList.toggle("acc-collapsed"); }
let _modalZCounter = 4600;
function openModal(id) {
  if (typeof window.onBeforeOpenModal === "function") window.onBeforeOpenModal(id);
  const el = document.getElementById(id);
  if (el) {
    _modalZCounter += 2;
    el.style.zIndex = String(_modalZCounter);
    el.classList.add("show");
  }
  if (typeof window.scrubPointsUI === "function") window.scrubPointsUI();
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("show");
  el.style.zIndex = "";
  if (!document.querySelector(".modal-backdrop.show")) _modalZCounter = 4600;
}

function openSettingsModal(tab = "general") {
  const safeVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  const safeChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };

  safeVal("prof-name", state.profile.name || "");
  safeVal("prof-age", state.profile.age || "");
  safeVal("prof-dob", state.profile.dob || "");
  safeVal("prof-addr", state.profile.addressForm || "");
  safeVal("prof-gender", state.profile.gender || "female");
  safeVal("prof-currency", state.profile.currency || "₽");

  const pc = state.profile.partnerCycle || {};
  safeChk("prof-partner-mode", !!pc.enabled);
  safeVal("prof-partner-name", pc.partnerName || "");
  safeVal("prof-partner-len", state.cycle.length || 28);
  safeVal("prof-partner-pms", pc.pmsHint || "");
  if (typeof onProfileGenderChange === "function") onProfileGenderChange();
  if (typeof toggleProfilePartnerFields === "function") toggleProfilePartnerFields();

  safeChk("chk-show-notes", state.uiPrefs.showNotesFab !== false);
  safeChk("chk-show-helper", state.uiPrefs.showHelperFab !== false);
  safeVal("vault-bio-text", state.profile.bio || "");
  toggleVaultBioEdit(!(state.profile.bio && state.profile.bio.trim().length > 0));

  updateBackupStatusUI();
  renderThemeGallery();
  renderProfileHelperTab();
  switchSettingsTab(tab);
  renderSnapshotsList();
  renderVaultItems();
  openModal("modal-settings");
}

function switchSettingsTab(tab) {
  const target = (tab === "reminders") ? "helper" : tab;
  ["general", "helper", "themes", "vault", "data"].forEach(k => {
    const p = document.getElementById("set-tab-" + k);
    const pane = document.getElementById("set-pane-" + k);
    if (p) p.classList.toggle("active", k === target);
    if (pane) pane.style.display = k === target ? "block" : "none";
  });
  const activePane = document.getElementById("set-pane-" + target);
  if (activePane) activePane.scrollTop = 0;
  if (target === "helper") renderProfileHelperTab();
  if (target === "themes" && typeof window.syncInputsFromComputedTheme === "function") {
    window.syncInputsFromComputedTheme();
  }
  if (target === "vault" && typeof window.renderVaultSecurityUI === "function") {
    window.renderVaultSecurityUI();
  }
  if (target === "data" && typeof renderSnapshotsList === "function") {
    renderSnapshotsList();
  }
}

function renderProfileHelperTab() {
  const chk = document.getElementById("chk-show-helper");
  if (chk) chk.checked = state.uiPrefs.showHelperFab !== false;
  const addr = document.getElementById("prof-addr");
  if (addr) addr.value = state.profile.addressForm || "";
  const notifChk = document.getElementById("chk-helper-evening-notif");
  const notifHr = document.getElementById("sel-helper-notif-hour");
  if (notifChk) notifChk.checked = state.uiPrefs.helperEveningNotif !== false;
  if (notifHr) notifHr.value = String(state.uiPrefs.helperNotifHour || 19);

  const box = document.getElementById("helper-tab-cards");
  if (!box) return;
  const list = Array.isArray(state.helpers) ? state.helpers : [];
  const activeId = state.activeHelperId;
  box.innerHTML = list.map(h => `
    <div class="helper-pick-card ${h.id === activeId ? "active" : ""}" onclick="selectHelperFromProfileTab('${escapeAttr(h.id)}')">
      <img class="helper-pick-avatar" src="${h.avatar || BUNDLED_DATA.assets.cat192}" alt="${escapeAttr(h.name)}">
      <div style="min-width:0; flex:1;">
        <div style="font-weight:700; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(h.name)}</div>
        <div style="font-size:10.5px; color:var(--text-muted);">${h.id === activeId ? "Выбран" : "Нажмите, чтобы выбрать"}</div>
      </div>
    </div>
  `).join("");
}

function selectHelperFromProfileTab(id) {
  if (typeof switchActiveHelper === "function") {
    switchActiveHelper(id);
  } else {
    state.activeHelperId = id;
    saveState();
    syncCornerWidgets();
  }
  renderProfileHelperTab();
}

function toggleHelperVisibilityFromTab(on) {
  if (!state.uiPrefs) state.uiPrefs = {};
  state.uiPrefs.showHelperFab = !!on;
  saveState();
  syncCornerWidgets();
  if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
  showToast(on ? "Помощник включён" : "Помощник скрыт с главного экрана");
}

function saveHelperAddressFromTab() {
  const el = document.getElementById("prof-addr");
  state.profile.addressForm = (el && el.value ? el.value.trim() : "") || "";
  saveState();
  showToast("Обращение сохранено");
}

function saveHelperNotifPrefs() {
  if (!state.uiPrefs) state.uiPrefs = {};
  const chk = document.getElementById("chk-helper-evening-notif");
  const hr = document.getElementById("sel-helper-notif-hour");
  if (chk) state.uiPrefs.helperEveningNotif = !!chk.checked;
  if (hr) state.uiPrefs.helperNotifHour = parseInt(hr.value, 10) || 19;
  saveState();
  if (typeof window.scheduleNativeHelperNotifications === "function") {
    window.scheduleNativeHelperNotifications();
  }
  showToast("Настройки уведомлений сохранены");
}

function openAppSettingsModal() {
  if (typeof window.syncEnergySettingsUI === "function") window.syncEnergySettingsUI();
  if (typeof window.syncTodayWidgetsUI === "function") window.syncTodayWidgetsUI();
  const chkCal = document.getElementById("chk-show-calories");
  if (chkCal) chkCal.checked = !(state.sectionConfig && state.sectionConfig.calories === false);
  const chkNotes = document.getElementById("chk-show-notes");
  if (chkNotes) chkNotes.checked = state.uiPrefs.showNotesFab !== false;
  const chkFarm = document.getElementById("chk-farm-module");
  if (chkFarm) chkFarm.checked = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.farm === false);
  closeModal("modal-settings");
  openModal("modal-app-settings");
}

function closeAppSettingsToProfile() {
  closeModal("modal-app-settings");
  openModal("modal-settings");
}

function toggleNotesFabFromSettings(on) {
  if (!state.uiPrefs) state.uiPrefs = {};
  state.uiPrefs.showNotesFab = !!on;
  saveState();
  syncCornerWidgets();
}

function saveSettings() {
  const nameEl = document.getElementById("prof-name");
  const dobEl = document.getElementById("prof-dob");
  const ageEl = document.getElementById("prof-age");
  const addrEl = document.getElementById("prof-addr");
  const genderEl = document.getElementById("prof-gender");
  const curEl = document.getElementById("prof-currency");
  const pModeEl = document.getElementById("prof-partner-mode");

  if (nameEl) state.profile.name = nameEl.value.trim() || "Друг";
  if (dobEl && dobEl.value) {
    state.profile.dob = dobEl.value;
    if (typeof window.calcAgeFromDob === "function") {
      state.profile.age = window.calcAgeFromDob(dobEl.value, state.profile.age);
    }
  } else if (ageEl && ageEl.value) {
    state.profile.age = parseInt(ageEl.value, 10) || state.profile.age || 26;
  }
  if (addrEl) state.profile.addressForm = addrEl.value.trim();
  if (genderEl) state.profile.gender = genderEl.value || "female";
  if (curEl) state.profile.currency = curEl.value || "₽";

  if (pModeEl) {
    const pEnabled = state.profile.gender === "male" && pModeEl.checked;
    state.profile.partnerCycle = {
      enabled: pEnabled,
      partnerName: (document.getElementById("prof-partner-name")?.value || "").trim() || "Партнёрша",
      pmsHint: (document.getElementById("prof-partner-pms")?.value || "").trim() || "Проявить заботу"
    };
    if (pEnabled) {
      state.cycle.length = parseInt(document.getElementById("prof-partner-len")?.value, 10) || 28;
      if (state.sectionConfig && state.sectionConfig.body) state.sectionConfig.body.cycle = true;
    } else if (state.profile.gender === "male" && state.sectionConfig && state.sectionConfig.body) {
      state.sectionConfig.body.cycle = false;
    }
  }

  state.onboardingCompleted = true;
  saveState();
  syncCornerWidgets();
  closeModal("modal-settings");
  renderAll();
  if (typeof window.applyCalorieVisibility === "function") window.applyCalorieVisibility();
  if (typeof window.syncMaleCycleVisibility === "function") window.syncMaleCycleVisibility();
  if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
  if (typeof window.scrubPointsUI === "function") window.scrubPointsUI();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("Профиль сохранён");
}

let revealedVaultIds = {};
function toggleVaultBioEdit(editing) {
  vaultBioEditing = editing;
  const bio = (state.profile.bio || "").trim();
  const disp = document.getElementById("vault-bio-display");
  const ed = document.getElementById("vault-bio-editor");
  const editBtn = document.getElementById("btn-edit-vault-bio");
  if (!editing && bio) {
    disp.textContent = bio;
    disp.style.display = "block";
    ed.style.display = "none";
    editBtn.style.display = "inline-flex";
  } else {
    disp.style.display = "none";
    ed.style.display = "block";
    editBtn.style.display = "none";
  }
}

async function saveVaultBio() {
  state.profile.bio = document.getElementById("vault-bio-text").value.trim();
  saveState();
  toggleVaultBioEdit(false);
  showToast("Анкета о себе сохранена");
  if (typeof window.syncVaultEncryptionIfUnlocked === "function") await window.syncVaultEncryptionIfUnlocked();
}

function renderVaultItems() {
  const box = document.getElementById("vault-items-list");
  if (!box) return;
  if (!state.vaultItems || !state.vaultItems.length) {
    box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">Сейф пуст. Добавьте пароли, важные коды или личные заметки.</div>`;
    return;
  }
  box.innerHTML = state.vaultItems.map(item => {
    const isRev = !item.masked || !!revealedVaultIds[item.id];
    const displaySecret = isRev ? escapeHtml(item.secret) : "••••••••••••";
    return `
      <div class="sub-card" style="padding:10px 11px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
          <div style="min-width:0;">
            <span class="tag-pill">${escapeHtml(item.cat || "Запись")}</span>
            <strong style="font-size:13px; margin-left:4px;">${escapeHtml(item.title)}</strong>
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button class="mini-icon" onclick="openVaultItemModal(${item.id})" title="Редактировать">✎</button>
            <button class="mini-icon" onclick="deleteVaultItem(${item.id})" title="Удалить">✕</button>
          </div>
        </div>
        <div style="font-size:13px; font-family:monospace; white-space:pre-wrap; word-break:break-all; background:rgba(128,128,128,0.06); padding:7px 9px; border-radius:8px; margin-bottom:8px;">${displaySecret}</div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${item.masked ? `<button class="vault-act-btn" onclick="toggleVaultReveal(${item.id})">${isRev ? "Скрыть" : "Показать"}</button>` : ""}
          <button class="vault-act-btn" onclick="copyVaultSecret(${item.id})">Скопировать</button>
        </div>
      </div>
    `;
  }).join("");
}

function toggleVaultReveal(id) {
  revealedVaultIds[id] = !revealedVaultIds[id];
  renderVaultItems();
}

function copyVaultSecret(id) {
  const item = state.vaultItems.find(x => x.id === id);
  if (!item) return;
  try { navigator.clipboard.writeText(item.secret); showToast("Скопировано в буфер обмена"); } catch (e) {}
}

function openVaultItemModal(editId = null) {
  document.getElementById("vi-edit-id").value = editId || "";
  if (editId) {
    const item = state.vaultItems.find(x => x.id === editId);
    if (!item) return;
    document.getElementById("vi-modal-title").textContent = "Редактировать запись";
    document.getElementById("vi-cat").value = item.cat;
    document.getElementById("vi-title").value = item.title;
    document.getElementById("vi-secret").value = item.secret;
    document.getElementById("vi-masked").checked = !!item.masked;
  } else {
    document.getElementById("vi-modal-title").textContent = "Новая запись в сейф";
    document.getElementById("vi-cat").value = "Пароли и доступы";
    document.getElementById("vi-title").value = "";
    document.getElementById("vi-secret").value = "";
    document.getElementById("vi-masked").checked = true;
  }
  openModal("modal-vault-item");
}

async function saveVaultItem() {
  const editId = document.getElementById("vi-edit-id").value;
  const cat = document.getElementById("vi-cat").value;
  const title = document.getElementById("vi-title").value.trim();
  const secret = document.getElementById("vi-secret").value.trim();
  const masked = document.getElementById("vi-masked").checked;
  if (!title || !secret) return uiAlert("Заполни заголовок и содержимое.");
  if (editId) {
    const item = state.vaultItems.find(x => String(x.id) === String(editId));
    if (item) Object.assign(item, { cat, title, secret, masked });
  } else {
    state.vaultItems.unshift({ id: Date.now(), cat, title, secret, masked });
  }
  saveState(); closeModal("modal-vault-item"); renderVaultItems();
  showToast("Сохранено в личный сейф");
  if (typeof window.syncVaultEncryptionIfUnlocked === "function") await window.syncVaultEncryptionIfUnlocked();
}

async function deleteVaultItem(id) {
  if (!await uiConfirm("Удалить запись из сейфа?")) return;
  state.vaultItems = state.vaultItems.filter(x => x.id !== id);
  saveState(); renderVaultItems();
  if (typeof window.syncVaultEncryptionIfUnlocked === "function") await window.syncVaultEncryptionIfUnlocked();
}

function updateBackupStatusUI() {
  const headerDot = document.getElementById("settings-backup-dot");
  const tabDataDot = document.getElementById("tab-dot-data");
  const backupCardDot = document.getElementById("backup-card-dot");
  const tabGenDot = document.getElementById("tab-dot-general");
  const updCardDot = document.getElementById("update-card-dot");
  const lbl = document.getElementById("backup-status-label");

  const last = state && state.lastBackupDate;
  const backupStale = !last || diffDaysStr(last, todayStr()) >= 7;
  const hasUpdate = !!window._hasAppUpdateAvailable;

  if (tabDataDot) tabDataDot.style.display = backupStale ? "block" : "none";
  if (backupCardDot) backupCardDot.style.display = backupStale ? "inline-block" : "none";
  if (tabGenDot) tabGenDot.style.display = hasUpdate ? "block" : "none";
  if (updCardDot) updCardDot.style.display = hasUpdate ? "inline-block" : "none";
  if (headerDot) headerDot.style.display = (backupStale || hasUpdate) ? "block" : "none";

  if (lbl) {
    lbl.textContent = last
      ? `Резервная копия JSON (последняя: ${last})`
      : `Резервная копия JSON (рекомендуется сохранять раз в 7 дней)`;
  }
}

function renderSnapshotsList() {
  const keys = Object.keys(state.snapshots || {}).sort().reverse();
  const el = document.getElementById("snapshots-list");
  if (!keys.length) { el.innerHTML = `<div style="font-size:11px; color:var(--text-muted);">Снимки формируются автоматически каждый день.</div>`; return; }
  el.innerHTML = keys.map(k => {
    const s = state.snapshots[k];
    return `<div style="display:flex; justify-content:space-between; align-items:center; padding:5px 0; border-bottom:1px solid var(--border-color); font-size:12px;">
      <span>${k}${isFarmModeOn() ? ` · ${formatPts(s.points || 0)} б.` : ""}</span>
      <button class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px;" onclick="restoreSnapshot('${k}')">Восстановить</button>
    </div>`;
  }).join("");
}

async function restoreSnapshot(dateKey) {
  if (!await uiConfirm(`Восстановить состояние за ${dateKey}?`)) return;
  const snap = state.snapshots[dateKey];
  if (!snap) return;
  const savedSnaps = state.snapshots;
  const savedBooks = state.readerBooks;
  state = mergeWithDefaults(JSON.parse(JSON.stringify(snap)));
  state.snapshots = savedSnaps;
  state.readerBooks = savedBooks;
  saveState(); closeModal("modal-settings"); renderAll();
  showToast(`Восстановлен снимок за ${dateKey}`);
}

function exportBackup() {
  state.lastBackupDate = todayStr();
  saveState();
  updateBackupStatusUI();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `sistema_ballov_${todayStr()}.json`;
  a.click();
}

async function shareBackupToGoogleDrive() {
  state.lastBackupDate = todayStr();
  saveState();
  updateBackupStatusUI();
  const fileName = `sistema_ballov_${todayStr()}.json`;
  const jsonStr = JSON.stringify(state, null, 2);
  try {
    const file = new File([jsonStr], fileName, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Резервная копия — Система баллов" });
      return;
    }
  } catch (e) {}
  exportBackup();
}

function exportGoogleTasksICS() {
  const td = todayStr();
  const activeTasks = state.tasks.filter(t => !t.done && (!t.date || t.date >= td));
  if (!activeTasks.length) return uiAlert("Нет активных задач для экспорта.");
  let ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SistemaBallov//RU"];
  activeTasks.forEach(t => {
    const dClean = (t.date || td).replace(/-/g, "");
    const timePart = t.time ? t.time.replace(":", "") + "00" : "090000";
    ics.push("BEGIN:VEVENT", `UID:${t.id}@sistemaballov`, `DTSTAMP:${dClean}T${timePart}Z`, `DTSTART:${dClean}T${timePart}`, `SUMMARY:${t.name} (+${t.pts} б.)`, "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", `DESCRIPTION:${t.name}`, "END:VALARM", "END:VEVENT");
  });
  ics.push("END:VCALENDAR");
  const blob = new Blob([ics.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tasks_${td}.ics`;
  a.click();
}

let _pendingBackupState = null;
function importBackupFile(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed && parsed.isTemplatePack) {
        if (!await uiConfirm("Это шаблон сборки от друга. Заменить текущие привычки, награды и категории на этот шаблон (баллы, задачи и финансы сохранятся)?")) return;
        if (Array.isArray(parsed.habits)) state.habits = parsed.habits;
        if (Array.isArray(parsed.bundles)) state.bundles = parsed.bundles;
        if (parsed.finCategories) state.finCategories = parsed.finCategories;
        if (Array.isArray(parsed.wishCategories)) state.wishCategories = parsed.wishCategories;
        if (Array.isArray(parsed.orientirs)) state.orientirs = parsed.orientirs;
        if (parsed.theme) applyTheme(parsed.theme);
        saveState(); closeModal("modal-settings"); renderAll();
        showToast("Шаблон сборки применён");
        return;
      }
      if (!parsed || typeof parsed.points !== "number") return uiAlert("Неверный формат файла.");
      _pendingBackupState = mergeWithDefaults(parsed);
      const tCnt = (_pendingBackupState.tasks || []).length;
      const txCnt = (_pendingBackupState.transactions || []).length;
      const fCnt = (_pendingBackupState.foodLog || []).length;
      document.getElementById("backup-preview-box").innerHTML = `
        <div class="sub-card" style="margin-top:8px; border-color:var(--accent-soft);">
          <div style="font-size:12px; font-weight:700; color:var(--accent-soft); margin-bottom:4px;">Предпросмотр файла копии:</div>
          <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:8px;">Баллов: ${formatPts(_pendingBackupState.points)} · Задач: ${tCnt} · Операций: ${txCnt} · Записей еды: ${fCnt}</div>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" onclick="confirmImportBackup()">Применить и заменить</button>
            <button class="btn btn-ghost btn-sm" onclick="document.getElementById('backup-preview-box').innerHTML=''; _pendingBackupState=null;">Отмена</button>
          </div>
        </div>
      `;
    } catch (err) { uiAlert("Неверный формат JSON."); }
  };
  reader.readAsText(file);
}

function confirmImportBackup() {
  if (!_pendingBackupState) return;
  state = _pendingBackupState;
  _pendingBackupState = null;
  applyTheme(state.theme);
  saveState(); closeModal("modal-settings"); renderAll();
  showToast("Данные успешно восстановлены");
}

async function clearAllPersonalData() {
  const step1 = await uiConfirm(
    "Удалить все личные данные из приложения? Будут очищены профиль, задачи, финансы, замеры, цикл, анализы, книги, заметки, сейф и локальные снимки.",
    "Очистка данных"
  );
  if (!step1) return;

  const step2 = await uiConfirm(
    "Это действие нельзя отменить. Точно стереть все личные данные?",
    "Подтверждение"
  );
  if (!step2) return;

  const loggedIn = typeof window.isCloudLoggedIn === "function" && window.isCloudLoggedIn();
  let wipeCloudToo = false;
  if (loggedIn) {
    wipeCloudToo = await uiConfirm(
      "Удалить также облачную копию в Supabase? Если нажать «Отмена», данные сотрутся только с этого устройства и произойдёт выход из аккаунта, а в облаке останутся.",
      "Облачная копия"
    );
  }

  const fresh = defaultState();
  fresh.onboardingCompleted = true;

  if (typeof window.resetCloudForPersonalWipe === "function") {
    await window.resetCloudForPersonalWipe(fresh, wipeCloudToo);
  }

  // Отменяем все запланированные локальные уведомления на Android
  try {
    const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (LN) {
      const pending = await LN.getPending();
      if (pending && Array.isArray(pending.notifications) && pending.notifications.length) {
        await LN.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      }
    }
  } catch (e) {}

  // Очищаем IndexedDB
  if (dbInstance) {
    try {
      await new Promise((resolve) => {
        const tx = dbInstance.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = resolve;
        tx.onerror = resolve;
        tx.onabort = resolve;
      });
    } catch (e) {}
  }

  // Очищаем локальное хранилище приложения
  try {
    localStorage.removeItem(LS_BACKUP_KEY);
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith("t2000_") || k.startsWith("personal_life_tracker")) {
        localStorage.removeItem(k);
      }
    });
  } catch (e) {}

  // Сбрасываем кэши интерфейса в памяти
  lastUndo = null;
  openHabitCats = {};
  expandedBundles = {};
  expandedQuests = {};
  openWishCats = {};
  revealedVaultIds = {};
  activeReaderBookId = null;
  activeReaderChapterIdx = 0;

  state = fresh;
  applyTheme(state.theme);
  saveState();

  document.querySelectorAll(".modal-backdrop.show").forEach((el) => el.classList.remove("show"));
  const firstNav = document.querySelector(".nav-btn");
  if (typeof switchView === "function") switchView("today", firstNav);
  renderAll();
  showToast(wipeCloudToo ? "Личные данные удалены с устройства и из облака" : "Личные данные удалены с этого устройства");
}

// ==================== V6 EXTRA CONTROLLERS: FOOD, PMS, SHIFTS, MOVIES, REMINDERS ====================
function togglePmsNormMode() {
  state.pmsNormMode = !state.pmsNormMode;
  saveState();
  renderTodayCalorieWidget(todayStr());
  renderBody();
  showToast(state.pmsNormMode ? "Режим ПМС: ориентир до нормы" : "Возвращён обычный целевой коридор");
}

function claimKcalDayBonus() {
  const td = todayStr();
  const key = `kcal_goal_${td}`;
  if (actionAlreadyEarnedToday(key)) return;
  state.kcalBonusClaimedDate = td;
  earnAction(5, "Дневная норма КБЖУ выполнена", { dupKey: key });
}

function renderTodayCalorieWidget(td) {
  const tgt = getKbzhuTargets(td);
  const items = (state.foodLog || []).filter(e => e.date === td);
  const sum = items.reduce((acc, it) => {
    acc.kcal += (it.kcal || 0);
    acc.p += (it.p || 0);
    acc.f += (it.f || 0);
    acc.c += (it.c || 0);
    return acc;
  }, { kcal: 0, p: 0, f: 0, c: 0 });

  const lbl = document.getElementById("kcal-today-label");
  const mini = document.getElementById("kbzhu-today-mini");
  const slider = document.getElementById("kcal-day-slider");
  const pmsBtn = document.getElementById("btn-pms-norm-toggle");
  const bonusBtn = document.getElementById("btn-claim-kcal-bonus");

  if (pmsBtn) {
    const showNormBtn = tgt.isPmsWindow && (state.body.goalMode || "lose") !== "maintain";
    pmsBtn.style.display = showNormBtn ? "inline-flex" : "none";
    pmsBtn.classList.toggle("active", !!state.pmsNormMode);
    pmsBtn.textContent = state.pmsNormMode ? "Норма ✓" : "Питаться на норму";
  }
  if (bonusBtn) {
    const inCorridor = sum.kcal >= tgt.targetKcal * 0.85 && sum.kcal <= tgt.targetKcal * 1.08;
    const already = actionAlreadyEarnedToday(`kcal_goal_${td}`);
    bonusBtn.style.display = (inCorridor && !already) ? "inline-flex" : "none";
  }
  if (lbl) lbl.textContent = `${Math.round(sum.kcal)} / ${tgt.targetKcal} ккал`;
  if (mini) mini.textContent = `Б: ${Math.round(sum.p)}/${tgt.proteinG}г · Ж: ${Math.round(sum.f)}/${tgt.fatG}г · У: ${Math.round(sum.c)}/${tgt.carbsG}г`;
  if (slider) {
    slider.max = Math.max(tgt.targetKcal + 400, Math.round(sum.kcal));
    slider.value = Math.min(slider.max, Math.round(sum.kcal));
  }
}

let activeFoodCatFilter = "RECENT";
let expandedFoodCategory = null;
let foodEntryMode = "100g";
let foodKcalManualLocked = false;

function getFoodDiaryDate() {
  const inp = document.getElementById("food-diary-date");
  return (inp && inp.value) ? inp.value : todayStr();
}

function shiftFoodDiaryDate(delta) {
  const cur = getFoodDiaryDate();
  const next = addDaysToStr(cur, delta);
  const inp = document.getElementById("food-diary-date");
  if (inp) inp.value = next;
  renderFoodDiaryScreen();
}

function showFoodScreen(screen) {
  ["diary", "search", "entry", "dish-builder", "dish-log"].forEach(s => {
    const el = document.getElementById("food-screen-" + s);
    if (el) el.style.display = s === screen ? "block" : "none";
  });
  if (screen === "diary") renderFoodDiaryScreen();
  else if (screen === "search") renderFoodSearchScreen();
}

function openFoodModal() {
  const inp = document.getElementById("food-diary-date");
  if (inp) inp.value = todayStr();
  const sEl = document.getElementById("food-search");
  if (sEl) sEl.value = "";
  activeFoodCatFilter = "RECENT";
  expandedFoodCategory = null;
  showFoodScreen("diary");
  openModal("modal-food");
}

function renderFoodDiaryScreen() {
  const ds = getFoodDiaryDate();
  const tgt = getKbzhuTargets(ds);
  const list = (state.foodLog || []).filter(e => e.date === ds);
  const sum = list.reduce((acc, it) => {
    acc.kcal += (it.kcal || 0);
    acc.p += (it.p || 0);
    acc.f += (it.f || 0);
    acc.c += (it.c || 0);
    return acc;
  }, { kcal: 0, p: 0, f: 0, c: 0 });

  const eatenK = Math.round(sum.kcal);
  const remK = tgt.targetKcal - eatenK;
  document.getElementById("fd-kcal-summary").textContent = `${eatenK} / ${tgt.targetKcal} ккал`;
  const remEl = document.getElementById("fd-kcal-rem");
  if (remK >= 0) {
    remEl.textContent = `Осталось: ${remK} ккал`;
    remEl.style.color = "var(--success)";
  } else {
    remEl.textContent = `Превышение: +${Math.abs(remK)} ккал`;
    remEl.style.color = "var(--danger)";
  }
  const bar = document.getElementById("fd-kcal-bar");
  bar.style.width = Math.min(100, Math.round((eatenK / Math.max(1, tgt.targetKcal)) * 100)) + "%";
  bar.style.background = remK < 0 ? "var(--danger)" : "linear-gradient(90deg,var(--accent-btn),var(--accent-main))";

  document.getElementById("fd-p-txt").textContent = `${Math.round(sum.p)} / ${tgt.proteinG} г`;
  document.getElementById("fd-f-txt").textContent = `${Math.round(sum.f)} / ${tgt.fatG} г`;
  document.getElementById("fd-c-txt").textContent = `${Math.round(sum.c)} / ${tgt.carbsG} г`;
  document.getElementById("fd-p-bar").style.width = Math.min(100, Math.round((sum.p / Math.max(1, tgt.proteinG)) * 100)) + "%";
  document.getElementById("fd-f-bar").style.width = Math.min(100, Math.round((sum.f / Math.max(1, tgt.fatG)) * 100)) + "%";
  document.getElementById("fd-c-bar").style.width = Math.min(100, Math.round((sum.c / Math.max(1, tgt.carbsG)) * 100)) + "%";

  document.getElementById("fd-items-count").textContent = `${list.length} поз.`;
  document.getElementById("food-today-log").innerHTML = list.length ? list.map(e => `
    <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:9px 10px;">
      <div style="min-width:0; flex:1; cursor:pointer;" onclick="editFoodLogEntry(${e.id})">
        <div style="font-size:13px; font-weight:700;">${escapeHtml(e.name)} <span style="color:var(--text-muted); font-weight:400;">(${e.grams} г)</span></div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
          <strong style="color:var(--accent-soft);">${Math.round(e.kcal)} ккал</strong> · Б: ${e.p.toFixed(1)}г · Ж: ${e.f.toFixed(1)}г · У: ${e.c.toFixed(1)}г
        </div>
      </div>
      <div style="display:flex; gap:4px;">
        <button class="mini-icon" onclick="editFoodLogEntry(${e.id})" title="Изменить вес">✎</button>
        <button class="mini-icon" onclick="deleteFoodEntry(${e.id})" title="Удалить">✕</button>
      </div>
    </div>
  `).join("") : `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">За этот день записей пока нет. Нажмите «+ Добавить еду», чтобы выбрать продукт из базы или вписать БЖУ.</div>`;
}

function getAllFoodCatalog() {
  const custom = (state.customFoods || []).map(x => ({ ...x, category: x.category || "Мои продукты", _isCustom: true }));
  const base = (BUNDLED_DATA.foods || []).map(x => ({ ...x, category: x.category || "Общее" }));
  return custom.concat(base);
}

function selectFoodCatTab(tabId) {
  activeFoodCatFilter = tabId;
  const sEl = document.getElementById("food-search");
  if (sEl && sEl.value) sEl.value = "";
  renderFoodSearchScreen();
}

function toggleFoodCategoryAccordion(catName) {
  expandedFoodCategory = expandedFoodCategory === catName ? null : catName;
  renderFoodSearchScreen();
}

function renderFoodSearchScreen() {
  const catalog = getAllFoodCatalog();
  const dishes = Array.isArray(state.customDishes) ? state.customDishes : [];
  const rawQ = (document.getElementById("food-search").value || "").trim().toLowerCase().replace(/ё/g, "е");
  const tokens = rawQ.split(/\s+/).filter(Boolean);

  if (!["RECENT", "DISHES", "CUSTOM", "CATEGORIES"].includes(activeFoodCatFilter)) {
    activeFoodCatFilter = "RECENT";
  }

  const tabs = [
    { id: "RECENT", label: "Недавнее" },
    { id: "DISHES", label: "Блюда" },
    { id: "CUSTOM", label: "Мои" },
    { id: "CATEGORIES", label: "Категории" }
  ];
  document.getElementById("food-cat-pills").innerHTML = tabs.map(t => `
    <button type="button" class="seg-pill ${activeFoodCatFilter === t.id ? "active" : ""}" onclick="selectFoodCatTab('${t.id}')">${t.label}</button>
  `).join("");

  const listBox = document.getElementById("food-search-list");

  const renderFoodItemRow = (f, idx) => `
    <div class="task-row" style="padding:8px 4px; cursor:pointer;" onclick="openFoodItemEntry(${idx})">
      <div style="min-width:0; flex:1;">
        <div style="font-size:13px; font-weight:700;">${escapeHtml(f.name)}${f._dishId ? ` <span class="tag-pill" style="font-size:10px;">блюдо</span>` : ""}</div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
          ${f.brand ? `<span class="tag-pill">${escapeHtml(f.brand)}</span> ` : ""}
          <span>на 100г: <strong>${f.kcal}</strong> ккал · Б: ${f.p} · Ж: ${f.f} · У: ${f.c}</span>
        </div>
      </div>
      <span class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px;">+ Выбрать</span>
    </div>`;

  // If user typed a search query, search across dishes + catalog immediately
  if (tokens.length) {
    const dishItems = dishes.map(d => ({
      name: d.name,
      category: "Блюда",
      kcal: d.per100 ? d.per100.kcal : 0,
      p: d.per100 ? d.per100.p : 0,
      f: d.per100 ? d.per100.f : 0,
      c: d.per100 ? d.per100.c : 0,
      _dishId: d.id
    }));
    const matches = dishItems.concat(catalog).filter(f => {
      const hay = `${f.name || ""} ${f.brand || ""} ${f.category || ""}`.toLowerCase().replace(/ё/g, "е");
      return tokens.every(tok => hay.includes(tok));
    }).slice(0, 60);
    window._lastFoodMatches = matches;
    if (!matches.length) {
      listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">Ничего не найдено. Нажмитете «+ Своё» справа сверху, чтобы добавить продукт.</div>`;
      return;
    }
    listBox.innerHTML = matches.map((f, idx) => renderFoodItemRow(f, idx)).join("");
    return;
  }

  // Dishes tab
  if (activeFoodCatFilter === "DISHES") {
    listBox.innerHTML = typeof window.renderDishesTabHtml === "function" ? window.renderDishesTabHtml() : "";
    return;
  }

  // Categories accordion tab: show ONLY category headers; clicking expands products inside
  if (activeFoodCatFilter === "CATEGORIES") {
    const byCat = new Map();
    catalog.forEach(item => {
      if (item._isCustom) return;
      const cat = item.category || "Общее";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(item);
    });
    const catNames = [...byCat.keys()];
    const activeItems = expandedFoodCategory && byCat.has(expandedFoodCategory) ? byCat.get(expandedFoodCategory) : [];
    window._lastFoodMatches = activeItems;

    const chevDown = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
    const chevRight = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

    listBox.innerHTML = catNames.map(cat => {
      const isOpen = expandedFoodCategory === cat;
      return `
        <div class="food-cat-acc">
          <div class="food-cat-acc-head" onclick="toggleFoodCategoryAccordion('${escapeAttr(cat)}')">
            <span>${escapeHtml(cat)}</span>
            <span style="color:var(--text-muted); display:inline-flex;">${isOpen ? chevDown : chevRight}</span>
          </div>
          ${isOpen ? `<div class="food-cat-acc-body">${activeItems.map((f, idx) => renderFoodItemRow(f, idx)).join("")}</div>` : ""}
        </div>`;
    }).join("");
    return;
  }

  let pool = [];
  if (activeFoodCatFilter === "RECENT") {
    pool = (state.recentFoods || []).map(x => ({ ...x, category: "Недавнее" }));
  } else if (activeFoodCatFilter === "CUSTOM") {
    pool = catalog.filter(x => x._isCustom);
  }
  window._lastFoodMatches = pool;

  if (!pool.length) {
    const emptyMsg = activeFoodCatFilter === "RECENT"
      ? "Недавних продуктов пока нет. Найдите продукт через поиск или откройте вкладку «Категории»."
      : "Своих продуктов пока нет. Нажмитете «+ Своё» справа сверху, чтобы добавить.";
    listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">${emptyMsg}</div>`;
    return;
  }

  listBox.innerHTML = pool.map((f, idx) => renderFoodItemRow(f, idx)).join("");
}

function setFoodEntryMode(mode) {
  foodEntryMode = mode;
  document.getElementById("fm-mode-100g").classList.toggle("active", mode === "100g");
  document.getElementById("fm-mode-portion").classList.toggle("active", mode === "portion");
  document.getElementById("fm-macros-header").textContent = mode === "100g"
    ? "Пищевая ценность на 100 г (Ккал считаются сами из БЖУ):"
    : "Пищевая ценность за порцию (калории рассчитываются из БЖУ):";
  document.getElementById("fm-grams-section").style.display = mode === "100g" ? "block" : "none";
  updateFoodCalcPreview();
}

function setFoodGramsPreset(g) {
  document.getElementById("fm-grams").value = g;
  updateFoodCalcPreview();
}

function openFoodItemEntry(matchIdx) {
  const f = (window._lastFoodMatches || [])[matchIdx];
  if (!f) return;
  if (f._dishId && typeof window.openDishLogScreen === "function" && (state.customDishes || []).some(d => String(d.id) === String(f._dishId))) {
    window.openDishLogScreen(f._dishId);
    return;
  }
  document.getElementById("fm-edit-id").value = "";
  document.getElementById("fm-screen-title").textContent = "Добавить порцию";
  document.getElementById("fm-submit-btn").textContent = "Добавить в дневник";
  setFoodEntryMode("100g");
  document.getElementById("fm-name").value = f.name;
  document.getElementById("fm-p").value = f.p;
  document.getElementById("fm-f").value = f.f;
  document.getElementById("fm-c").value = f.c;
  document.getElementById("fm-kcal").value = f.kcal;
  foodKcalManualLocked = true;
  document.getElementById("fm-grams").value = "100";
  document.getElementById("fm-save-base").checked = false;
  updateFoodCalcPreview();
  showFoodScreen("entry");
  if (typeof window.applySavedPortionToFoodModal === "function") window.applySavedPortionToFoodModal();
}

function openCustomFoodEntry() {
  document.getElementById("fm-edit-id").value = "";
  document.getElementById("fm-screen-title").textContent = "Свой продукт / БЖУ";
  document.getElementById("fm-submit-btn").textContent = "Добавить в дневник";
  setFoodEntryMode("portion");
  document.getElementById("fm-name").value = document.getElementById("food-search").value.trim() || "";
  document.getElementById("fm-p").value = "";
  document.getElementById("fm-f").value = "";
  document.getElementById("fm-c").value = "";
  document.getElementById("fm-kcal").value = "";
  foodKcalManualLocked = false;
  document.getElementById("fm-grams").value = "100";
  document.getElementById("fm-save-base").checked = false;
  updateFoodCalcPreview();
  showFoodScreen("entry");
}

function editFoodLogEntry(entryId) {
  const e = (state.foodLog || []).find(x => x.id === entryId);
  if (!e) return;
  document.getElementById("fm-edit-id").value = e.id;
  document.getElementById("fm-screen-title").textContent = "Изменить запись";
  document.getElementById("fm-submit-btn").textContent = "Сохранить изменения";
  const g = e.grams || 100;
  setFoodEntryMode("100g");
  document.getElementById("fm-name").value = e.name;
  document.getElementById("fm-p").value = Math.round((e.p / g) * 1000) / 10;
  document.getElementById("fm-f").value = Math.round((e.f / g) * 1000) / 10;
  document.getElementById("fm-c").value = Math.round((e.c / g) * 1000) / 10;
  document.getElementById("fm-kcal").value = Math.round((e.kcal / g) * 1000) / 10;
  foodKcalManualLocked = true;
  document.getElementById("fm-grams").value = g;
  document.getElementById("fm-save-base").checked = false;
  updateFoodCalcPreview();
  showFoodScreen("entry");
}

function onMacroInputChanged() {
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  const calcKcal = Math.round(p * 4 + f * 9 + c * 4);
  const kcalInp = document.getElementById("fm-kcal");
  if (!foodKcalManualLocked || !kcalInp.value) {
    kcalInp.value = calcKcal > 0 ? calcKcal : "";
  }
  updateFoodCalcPreview();
}

function onKcalManualChanged() {
  const val = document.getElementById("fm-kcal").value.trim();
  foodKcalManualLocked = val.length > 0;
  updateFoodCalcPreview();
}

function applyMacroFormulaToKcal() {
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  document.getElementById("fm-kcal").value = Math.round(p * 4 + f * 9 + c * 4);
  foodKcalManualLocked = false;
  updateFoodCalcPreview();
}

function updateFoodCalcPreview() {
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  const macroKcal = Math.round(p * 4 + f * 9 + c * 4);
  const rawKcal = parseFloat(document.getElementById("fm-kcal").value);
  const effKcal = (!isNaN(rawKcal) && rawKcal >= 0) ? rawKcal : macroKcal;

  const fBox = document.getElementById("fm-macro-formula");
  if (fBox) {
    const mismatch = !isNaN(rawKcal) && Math.abs(rawKcal - macroKcal) > 2 && macroKcal > 0;
    fBox.innerHTML = `<span>По формуле БЖУ: ${p}×4 + ${f}×9 + ${c}×4 = <strong>${macroKcal} ккал</strong></span>` +
      (mismatch ? `<button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="applyMacroFormulaToKcal()">Взять ${macroKcal}</button>` : "");
  }

  const factor = foodEntryMode === "100g" ? ((parseFloat(document.getElementById("fm-grams").value) || 0) / 100) : 1;
  const totK = Math.round(effKcal * factor);
  const totP = (p * factor).toFixed(1);
  const totF = (f * factor).toFixed(1);
  const totC = (c * factor).toFixed(1);
  document.getElementById("fm-calc-preview").textContent = `${totK} ккал · Б: ${totP}г · Ж: ${totF}г · У: ${totC}г`;
}

function commitFoodEntry() {
  if (typeof window.rememberPortionFromFoodModal === "function") window.rememberPortionFromFoodModal();
  const editId = document.getElementById("fm-edit-id").value;
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  const macroKcal = Math.round(p * 4 + f * 9 + c * 4);
  const rawKcal = parseFloat(document.getElementById("fm-kcal").value);
  const effKcal = (!isNaN(rawKcal) && rawKcal >= 0) ? rawKcal : macroKcal;

  let name = document.getElementById("fm-name").value.trim();
  if (!name) {
    if (p > 0 || f > 0 || c > 0 || effKcal > 0) name = `КБЖУ (${p}/${f}/${c})`;
    else return uiAlert("Введите название или значения БЖУ.");
  }

  const grams = foodEntryMode === "100g" ? (parseFloat(document.getElementById("fm-grams").value) || 100) : 100;
  const factor = foodEntryMode === "100g" ? (grams / 100) : 1;
  const entryObj = {
    name,
    grams: foodEntryMode === "100g" ? grams : Math.round(p + f + c) || 100,
    kcal: effKcal * factor,
    p: p * factor,
    f: f * factor,
    c: c * factor
  };

  if (editId) {
    const existing = (state.foodLog || []).find(x => String(x.id) === String(editId));
    if (existing) Object.assign(existing, entryObj);
  } else {
    state.foodLog.unshift({ id: Date.now(), date: getFoodDiaryDate(), ...entryObj });
  }

  const per100 = foodEntryMode === "100g"
    ? { name, kcal: effKcal, p, f, c }
    : { name, kcal: effKcal, p, f, c };

  state.recentFoods = [per100].concat(
    (state.recentFoods || []).filter(x => x.name.toLowerCase() !== name.toLowerCase())
  ).slice(0, 10);

  if (document.getElementById("fm-save-base").checked) {
    state.customFoods.unshift({ id: Date.now() + 1, category: "Мои продукты", ...per100 });
  }

  saveState();
  renderTodayCalorieWidget(todayStr());
  showFoodScreen("diary");
  showToast(`Записано: ${name} (${Math.round(entryObj.kcal)} ккал)`);
}

function deleteFoodEntry(id) {
  state.foodLog = (state.foodLog || []).filter(x => x.id !== id);
  saveState();
  renderTodayCalorieWidget(todayStr());
  renderFoodDiaryScreen();
}

function toggleWorkShift(ds) {
  if (!Array.isArray(state.workShifts)) state.workShifts = [];
  const idx = state.workShifts.indexOf(ds);
  if (idx === -1) state.workShifts.push(ds);
  else state.workShifts.splice(idx, 1);
  state.workShifts.sort();
  saveState(); renderProgressCalendar(); renderFinance();
}

function commitAutoShiftPayout(amount, label, dateStr = todayStr(), payoutKey = "") {
  if (!amount || amount <= 0) return;
  if (!Array.isArray(state.committedAutoPayouts)) state.committedAutoPayouts = [];
  if (payoutKey && state.committedAutoPayouts.includes(payoutKey)) return;
  if (payoutKey) state.committedAutoPayouts.push(payoutKey);
  state.transactions.unshift({
    id: Date.now(),
    type: "income",
    amount,
    cat: "Зарплата",
    desc: label,
    date: dateStr,
    payoutKey: payoutKey || ""
  });
  saveState(); renderAll();
  showToast(`Проведено в факт: +${amount.toLocaleString("ru-RU")} ₽`);
}

function deleteReminder(id) {
  SyncPolicy.noteDeleted(state, "reminders", id);
  state.reminders = (state.reminders || []).filter(x => x.id !== id);
  saveState();
  if (typeof window.renderTodayReminders === "function") window.renderTodayReminders();
}

function onTaskRepeatSelectChange() {
  const val = document.getElementById("nt-repeat").value;
  const w = document.getElementById("nt-month-day-wrap");
  if (w) w.style.display = val === "monthly" ? "block" : "none";
}

function renderAll() {
  if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
  document.getElementById("header-points").textContent = `${formatPts(state.points)} б.`;
  syncCornerWidgets();
  updateBackupStatusUI();
  applySectionVisibility();
  renderToday();
  renderFarm();
  renderVuz();
  renderRuVocabList();
  renderBooks();
  if (typeof renderMoviesList === "function") renderMoviesList();
  renderBody();
  renderFinance();
  renderQuests();
  renderCompass();
  if (typeof curSym === "function") {
    const sym = curSym();
    if (sym !== "₽") {
      ["budget-numbers", "budget-badge", "fin-balance", "fin-inc", "fin-exp", "fin-invested", "fin-exp-goal-txt", "fin-inv-goal-txt", "savings-progress-txt", "fin-forecast-summary", "fin-cal-day-detail"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = el.innerHTML.replace(/₽/g, sym);
      });
    }
  }
}

window.addEventListener("DOMContentLoaded", () => bootstrapApp());

/**
 * Первый запуск, видимость разделов, свои вкладки, цикл партнёрши и модели дохода.
 * Подменяет функции ядра и сохраняет предыдущую версию в _orig*, если поведение нужно расширить, а не выкинуть.
 */

// ==================== 20. ONBOARDING, MODULARITY, CUSTOM TRACKERS, PARTNER CYCLE & INCOME MODELS ====================
let obSelectedGender = "female";
let obSelectedPreset = "starter";

function closeOnboardingSafe() {
  if (state) {
    state.onboardingCompleted = true;
    saveState();
  }
  closeModal("modal-onboarding");
}

function openOnboardingWizard(isReopen = false) {
  const cb = document.getElementById("ob-close-btn"); if (cb) cb.style.display = "inline-flex";
  document.getElementById("ob-name").value = state.profile.name || "";
  document.getElementById("ob-currency").value = state.profile.currency || "₽";
  setObGender(state.profile.gender || "female");
  const pc = state.profile.partnerCycle || {};
  document.getElementById("ob-partner-enabled").checked = !!pc.enabled;
  document.getElementById("ob-partner-details").style.display = pc.enabled ? "block" : "none";
  document.getElementById("ob-partner-name").value = pc.partnerName || "";
  document.getElementById("ob-partner-len").value = state.cycle.length || 28;
  document.getElementById("ob-partner-pms").value = pc.pmsHint || "Купить шоколадок, роллы или дать спокойно отдохнуть";
  document.getElementById("ob-helper").value = state.uiPrefs.showHelperFab === false ? "none" : (state.activeHelperId || "h_alfred");
  document.getElementById("ob-theme").value = state.theme || "oatmeal";

  const nav = (state.sectionConfig && state.sectionConfig.nav) || {};
  document.getElementById("ob-mod-farm").checked = nav.farm !== false;
  document.getElementById("ob-mod-study").checked = nav.study !== false;
  document.getElementById("ob-mod-vuz").checked = !!(state.sectionConfig.study && state.sectionConfig.study.vuz);
  document.getElementById("ob-mod-body").checked = nav.body !== false;
  document.getElementById("ob-mod-cycle").checked = !!(state.sectionConfig.body && state.sectionConfig.body.cycle !== false);
  document.getElementById("ob-mod-finance").checked = nav.finance !== false;
  document.getElementById("ob-sal-mode").value = (state.salaryConfig && state.salaryConfig.mode) || "free";

  setObPreset(state.habits.length ? "clean" : "starter");
  const addrInp = document.getElementById("ob-addr");
  if (addrInp) addrInp.value = (state.profile && state.profile.addressForm) || "";
  const calChk = document.getElementById("ob-mod-calories");
  if (calChk) calChk.checked = !(state.sectionConfig && state.sectionConfig.calories === false);
  goObStep(isReopen ? 1 : 0);
  openModal("modal-onboarding");
}

function setObGender(g) {
  obSelectedGender = g;
  ["female", "male", "other"].forEach(k => {
    const btn = document.getElementById("ob-gen-" + k);
    if (btn) btn.classList.toggle("active", k === g);
  });
  const pBox = document.getElementById("ob-partner-box");
  if (pBox) pBox.style.display = g === "male" ? "block" : "none";
  const cycChk = document.getElementById("ob-mod-cycle");
  if (cycChk) {
    if (g === "male") cycChk.checked = document.getElementById("ob-partner-enabled").checked;
    else if (g === "female") cycChk.checked = true;
  }
}

function setObPreset(p) {
  obSelectedPreset = p;
  document.getElementById("ob-preset-starter").classList.toggle("active", p === "starter");
  document.getElementById("ob-preset-clean").classList.toggle("active", p === "clean");
}

function goObStep(step) {
  const p0 = document.getElementById("ob-pane-0");
  if (step === 0) {
    if (p0) p0.style.display = "block";
    [1, 2, 3].forEach(n => { const el = document.getElementById("ob-pane-" + n); if (el) el.style.display = "none"; });
    const titleEl = document.getElementById("ob-step-title");
    if (titleEl) titleEl.textContent = "Добро пожаловать";
    return;
  }
  if (p0) p0.style.display = "none";
  document.getElementById("ob-step-title").textContent = `Настройка профиля · Шаг ${step} из 3`;
  [1, 2, 3].forEach(s => {
    document.getElementById("ob-pane-" + s).style.display = s === step ? "block" : "none";
  });
  if (step === 2 && obSelectedGender === "male") {
    document.getElementById("ob-mod-cycle").checked = document.getElementById("ob-partner-enabled").checked;
  }
  if (step === 3) {
    document.getElementById("ob-fin-model-box").style.display = document.getElementById("ob-mod-finance").checked ? "block" : "none";
  }
}

function finishOnboarding() {
  const bodyFitnessOn = !!(document.getElementById("ob-mod-body")?.checked);
  const cycleHealthOn = !!(document.getElementById("ob-mod-cycle")?.checked);
  const vuzOn = !!(document.getElementById("ob-mod-vuz")?.checked);
  const studyOn = !!(document.getElementById("ob-mod-study")?.checked) || vuzOn;
  if (cycleHealthOn && !bodyFitnessOn) {
    const bEl = document.getElementById("ob-mod-body");
    if (bEl) bEl.checked = true;
  }
  if (vuzOn) {
    const sEl = document.getElementById("ob-mod-study");
    if (sEl) sEl.checked = true;
  }
  const addrVal = (document.getElementById("ob-addr")?.value || "").trim();
  if (addrVal) state.profile.addressForm = addrVal;

  state.profile.name = document.getElementById("ob-name").value.trim() || "Друг";
  state.profile.currency = document.getElementById("ob-currency").value || "₽";
  state.profile.gender = obSelectedGender;
  if (!state.profile.addressForm) {
    state.profile.addressForm = obSelectedGender === "male" ? "сэр" : obSelectedGender === "female" ? "мисс" : state.profile.name;
  }

  const pEnabled = obSelectedGender === "male" && document.getElementById("ob-partner-enabled").checked;
  state.profile.partnerCycle = {
    enabled: pEnabled,
    partnerName: document.getElementById("ob-partner-name").value.trim() || "Партнёрша",
    pmsHint: document.getElementById("ob-partner-pms").value.trim() || "Купить шоколадок и проявить заботу"
  };
  if (pEnabled) {
    state.cycle.length = parseInt(document.getElementById("ob-partner-len").value, 10) || 28;
  }

  const hVal = document.getElementById("ob-helper").value;
  if (hVal === "none") {
    state.uiPrefs.showHelperFab = false;
  } else {
    state.uiPrefs.showHelperFab = true;
    state.activeHelperId = hVal;
  }

  state.sectionConfig.nav = {
    farm: document.getElementById("ob-mod-farm").checked,
    study: document.getElementById("ob-mod-study").checked,
    body: document.getElementById("ob-mod-body").checked,
    finance: document.getElementById("ob-mod-finance").checked
  };
  state.sectionConfig.study.vuz = document.getElementById("ob-mod-vuz").checked;
  state.sectionConfig.body.cycle = obSelectedGender === "male" ? pEnabled : document.getElementById("ob-mod-cycle").checked;
  state.calLayers.cycle = state.sectionConfig.body.cycle;

  const customTabName = document.getElementById("ob-custom-tab-name").value.trim();
  if (customTabName && !state.customTrackers.some(ct => ct.title.toLowerCase() === customTabName.toLowerCase())) {
    const newCt = { id: "ct_" + Date.now(), title: customTabName, enabled: true, items: [] };
    state.customTrackers.push(newCt);
    activeStudyTab = "ct:" + newCt.id;
  }

  state.salaryConfig.mode = document.getElementById("ob-sal-mode").value || "free";

  if (obSelectedPreset === "starter" && state.habits.length === 0) {
    state.habits = JSON.parse(JSON.stringify(STARTER_PRESET.habits));
    state.bundles = JSON.parse(JSON.stringify(STARTER_PRESET.bundles));
    state.orientirs = JSON.parse(JSON.stringify(STARTER_PRESET.orientirs));
    openHabitCats = { "Дом и рутина": true };
  }

  state.onboardingCompleted = true;
  saveState();
  closeModal("modal-onboarding");
  renderAll();
  showToast(`Добро пожаловать, ${state.profile.name}!`);
  if (state.uiPrefs.showHelperFab) setTimeout(() => summonButler(), 600);
  if (state && state.sectionConfig) {
    if (!state.sectionConfig.body) state.sectionConfig.body = {};
    state.sectionConfig.body.weight = bodyFitnessOn;
    state.sectionConfig.body.steps = bodyFitnessOn;
    state.sectionConfig.body.doctors = cycleHealthOn || bodyFitnessOn;
    state.sectionConfig.calories = bodyFitnessOn && !!(document.getElementById("ob-mod-calories")?.checked);
    if (!state.sectionConfig.nav) state.sectionConfig.nav = {};
    state.sectionConfig.nav.body = bodyFitnessOn || cycleHealthOn;
    state.sectionConfig.nav.study = studyOn;
    saveState();
    if (typeof applySectionVisibility === "function") applySectionVisibility();
    if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
    if (typeof applyCalorieVisibility === "function") applyCalorieVisibility();
    if (typeof syncMaleCycleVisibility === "function") syncMaleCycleVisibility();
    if (typeof renderAll === "function") renderAll();
  }
}

function importBackupFromOnboarding(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed.points !== "number") return uiAlert("Неверный формат JSON.");
      state = mergeWithDefaults(parsed);
      state.onboardingCompleted = true;
      applyTheme(state.theme);
      saveState();
      closeModal("modal-onboarding");
      renderAll();
      showToast("Резервная копия восстановлена");
    } catch (err) { uiAlert("Ошибка чтения файла."); }
  };
  reader.readAsText(file);
}

// Export Clean Template (only structure, habits, bundles, theme — zero personal logs/finances/cycle)
function exportCleanTemplate() {
  const tpl = {
    isTemplatePack: true,
    theme: state.theme,
    dailyBudget: state.dailyBudget,
    dailyBonus: state.dailyBonus,
    sectionConfig: state.sectionConfig,
    customTrackers: (state.customTrackers || []).map(ct => ({ id: ct.id, title: ct.title, enabled: ct.enabled, items: [] })),
    habits: state.habits,
    bundles: state.bundles,
    finCategories: state.finCategories,
    wishCategories: state.wishCategories,
    orientirs: state.orientirs
  };
  const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tracker_template_${todayStr()}.json`;
  a.click();
  showToast("Шаблон сборки сохранён без личных данных");
}



// Profile modal gender & partner cycle handlers
function onProfileGenderChange() {
  const g = document.getElementById("prof-gender").value;
  document.getElementById("prof-partner-cycle-box").style.display = g === "male" ? "block" : "none";
}

function toggleProfilePartnerFields() {
  const on = document.getElementById("prof-partner-mode").checked;
  document.getElementById("prof-partner-fields").style.display = on ? "block" : "none";
}



// Dynamic Navigation & Section Config (including global top-level tabs + custom tracker tabs)
function syncGlobalNavigation() {
  const nav = (state.sectionConfig && state.sectionConfig.nav) || { farm: true, study: true, body: true, finance: true };
  const farmOn = nav.farm !== false;
  const studyOn = nav.study !== false;
  const bodyOn = nav.body !== false;
  const finOn = nav.finance !== false;

  const pPill = document.getElementById("header-points-pill");
  if (pPill) pPill.style.display = farmOn ? "inline-flex" : "none";

  const nFarm = document.getElementById("nav-btn-farm");
  const nStudy = document.getElementById("nav-btn-study");
  const nBody = document.getElementById("nav-btn-body");
  const nFin = document.getElementById("nav-btn-finance");
  if (nFarm) nFarm.style.display = farmOn ? "flex" : "none";
  if (nStudy) nStudy.style.display = studyOn ? "flex" : "none";
  if (nBody) nBody.style.display = bodyOn ? "flex" : "none";
  if (nFin) nFin.style.display = finOn ? "flex" : "none";

  // Budget card on Today follows Finance visibility
  const bBar = document.getElementById("budget-bar");
  if (bBar && bBar.parentElement) bBar.parentElement.style.display = finOn ? "block" : "none";
  if (typeof window.applyTodayWidgetToggles === "function") window.applyTodayWidgetToggles();
}

function renderSectionConfigTabs(activeSec) {
  const tabsEl = document.getElementById("sc-tabs-row");
  if (!tabsEl) return;
  const tabs = [
    { id: "all", label: "Главные" },
    { id: "study", label: "Учёба" },
    { id: "body", label: "Тело" },
    { id: "finance", label: "Финансы" }
  ];
  tabsEl.innerHTML = tabs.map(t =>
    `<button type="button" class="seg-pill ${activeSec === t.id ? "active" : ""}" onclick="openSectionConfig('${t.id}')">${t.label}</button>`
  ).join("");
}

function openSectionConfig(sec) {
  const targetSec = sec || "all";
  renderSectionConfigTabs(targetSec);
  if (targetSec === "all") {
    activeConfigSection = "all";
    document.getElementById("sc-modal-title").textContent = "Модули и вкладки";
    document.getElementById("sc-custom-lang-box").style.display = "none";
    const nav = state.sectionConfig.nav;
    const navItems = [
      { key: "farm", label: "Система баллов и магазин" },
      { key: "study", label: "Учёба, языки, читалка и проекты" },
      { key: "body", label: "Тело, питание и цикл" },
      { key: "finance", label: "Финансы, бюджет и вишлисты" }
    ];
    const html = navItems.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${nav[it.key] !== false ? "checked" : ""} onchange="state.sectionConfig.nav['${it.key}']=this.checked; saveState(); syncGlobalNavigation(); if (typeof window.scrubPointsUI==='function') window.scrubPointsUI();">
      </label>
    `).join("");
    document.getElementById("sc-toggles-list").innerHTML = html;
    openModal("modal-section-config");
    return;
  }

  renderBaseSectionConfig(targetSec);
  document.getElementById("sc-modal-title").textContent = "Модули и вкладки";
  if (sec === "study") {
    const box = document.getElementById("sc-toggles-list");
    const customTrackersHtml = `
      <div class="label" style="margin-top:8px;">Свои вкладки-трекеры (Работа, Курсы, Ремонт...)</div>
      ${(state.customTrackers || []).map(ct => `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center;">
          <label style="display:flex; align-items:center; gap:8px; flex:1; cursor:pointer;">
            <input type="checkbox" ${ct.enabled !== false ? "checked" : ""} onchange="toggleCustomTrackerEnabled('${ct.id}', this.checked)">
            <span>${escapeHtml(ct.title)} (${(ct.items || []).length})</span>
          </label>
          <button class="mini-icon" onclick="deleteCustomTracker('${ct.id}')">✕</button>
        </div>
      `).join("")}
      <div style="display:flex; gap:6px; margin-bottom:8px;">
        <input type="text" id="new-ct-name" class="input" style="margin-bottom:0;" placeholder="Название своей вкладки">
        <button class="btn btn-sm" style="white-space:nowrap;" onclick="createCustomTrackerFromConfig()">+ Вкладка</button>
      </div>
    `;
    box.innerHTML = customTrackersHtml + box.innerHTML;
  }
};

function createCustomTrackerFromConfig() {
  const inp = document.getElementById("new-ct-name");
  const title = (inp && inp.value || "").trim();
  if (!title) return;
  const newCt = { id: "ct_" + Date.now(), title, enabled: true, items: [] };
  state.customTrackers.push(newCt);
  activeStudyTab = "ct:" + newCt.id;
  saveState();
  openSectionConfig("study");
  renderStudyNav();
  showToast(`Вкладка «${title}» создана`);
}

function toggleCustomTrackerEnabled(id, val) {
  const ct = (state.customTrackers || []).find(x => x.id === id);
  if (ct) { ct.enabled = val; saveState(); renderStudyNav(); }
}

async function deleteCustomTracker(id) {
  if (!await uiConfirm("Удалить эту вкладку и все её карточки?")) return;
  state.customTrackers = (state.customTrackers || []).filter(x => x.id !== id);
  saveState(); openSectionConfig("study"); renderStudyNav();
}

// Override renderStudyNav & switchStudyTab to include Custom Trackers
renderStudyNav = function() {
  const sc = state.sectionConfig.study;
  const pills = [];
  if (sc.vuz) pills.push({ id: "vuz", label: "Вуз" });
  (state.customTrackers || []).forEach(ct => {
    if (ct.enabled !== false) pills.push({ id: "ct:" + ct.id, label: ct.title });
  });
  Object.values(state.languages).forEach(lang => {
    if (lang.enabled !== false) pills.push({ id: "lang:" + lang.id, label: lang.name });
  });
  if (sc.vocab !== false) pills.push({ id: "vocab", label: "Словарь" });
  if (sc.reader !== false) pills.push({ id: "reader", label: " Читалка" });
  if (sc.books !== false) pills.push({ id: "books", label: "Книги" });
  if (sc.movies !== false) pills.push({ id: "movies", label: "Фильмы" });

  const container = document.getElementById("study-pills");
  container.innerHTML = pills.map(p => `
    <button class="seg-pill ${activeStudyTab === p.id ? "active" : ""}" onclick="switchStudyTab('${p.id}')">${escapeHtml(p.label)}</button>
  `).join("");

  if (!pills.some(p => p.id === activeStudyTab) && pills.length) {
    activeStudyTab = pills[0].id;
  }
  switchStudyTab(activeStudyTab, true);
  if (container && !container.querySelector("[data-add-lang-btn]")) {
    const btn = document.createElement("button");
    btn.className = "seg-pill";
    btn.dataset.addLangBtn = "1";
    btn.textContent = "+ Язык";
    btn.onclick = async () => {
      const name = await uiPrompt("Название нового языка (например: Латынь или Испанский):", "", "Добавить язык");
      if (!name || !name.trim()) return;
      const id = "lang_" + Date.now();
      state.languages[id] = {
        id, name: name.trim(), code: "la", enabled: true, dailyGoal: 15, masteredDays: 60,
        direction: "mixed", activeTopics: [], shuffle: true, words: [], learnedToday: { date: todayStr(), count: 0 }
      };
      saveState();
      renderStudyNav();
      switchStudyTab("lang:" + id);
      showToast(`Язык «${name.trim()}» добавлен`);
    };
    container.appendChild(btn);
  }
};



function renderCustomTrackerView() {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  document.getElementById("ct-view-title").textContent = ct.title;
  const openCnt = (ct.items || []).filter(i => !i.done).length;
  document.getElementById("ct-counter").textContent = openCnt;

  const listBox = document.getElementById("ct-items-list");
  if (!ct.items || !ct.items.length) {
    listBox.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">В разделе «${escapeHtml(ct.title)}» пока пусто. Нажмите «+ Добавить».</div>`;
    return;
  }
  listBox.innerHTML = ct.items.map(v => `
    <div class="sub-card" id="ct-card-${v.id}">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="display:flex; align-items:center; gap:9px; flex:1; min-width:0; cursor:pointer;" onclick="document.getElementById('ct-card-${v.id}').classList.toggle('open')">
          <div class="chk ${v.done ? 'done' : ''}" onclick="event.stopPropagation(); toggleCustomTrackerItemDone(${v.id})">${v.done ? '✓' : ''}</div>
          <div style="min-width:0;">
            <div style="font-weight:700; font-size:13px; ${v.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(v.title)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${v.tutor ? escapeHtml(v.tutor) : ""}${v.deadline ? ` · до ${v.deadline}` : ""}</div>
          </div>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="openCustomTrackerItemModal(${v.id})">✎</button>
          <button class="mini-icon" onclick="deleteCustomTrackerItem(${v.id})">✕</button>
        </div>
      </div>
      <div class="drawer-body">
        ${v.notes ? `<div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">${escapeHtml(v.notes)}</div>` : ""}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span class="label" style="margin:0;">Этапы / подзадачи</span>
          <button class="btn btn-ghost btn-pill" onclick="addCustomTrackerSubtask(${v.id})">+ Этап</button>
        </div>
        ${(v.subtasks || []).map((st, idx) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; padding:4px 0; font-size:12px; border-bottom:1px solid var(--border-color);">
            <label style="display:flex; align-items:center; gap:7px; flex:1; cursor:pointer;">
              <input type="checkbox" ${st.done ? 'checked' : ''} onchange="toggleCustomTrackerSubtask(${v.id}, ${idx})">
              <span style="${st.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(st.name)}</span>
            </label>
            <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteCustomTrackerSubtask(${v.id}, ${idx})">✕</button>
          </div>
        `).join("")}
      </div>
    </div>
  `).join("");
}

async function renameActiveCustomTracker() {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  const nn = await uiPrompt("Новое название вкладки:", ct.title);
  if (nn && nn.trim()) { ct.title = nn.trim(); saveState(); renderStudyNav(); renderCustomTrackerView(); }
}

function openCustomTrackerItemModal(editId = null) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  document.getElementById("cti-edit-id").value = editId || "";
  if (editId) {
    const it = ct.items.find(x => x.id === editId);
    if (!it) return;
    document.getElementById("cti-modal-title").textContent = "Редактировать карточку";
    document.getElementById("cti-title").value = it.title;
    document.getElementById("cti-tutor").value = it.tutor || "";
    document.getElementById("cti-deadline").value = it.deadline || "";
    document.getElementById("cti-notes").value = it.notes || "";
  } else {
    document.getElementById("cti-modal-title").textContent = `Добавить в «${ct.title}»`;
    document.getElementById("cti-title").value = "";
    document.getElementById("cti-tutor").value = "";
    document.getElementById("cti-deadline").value = "";
    document.getElementById("cti-notes").value = "";
  }
  openModal("modal-custom-tracker-item");
}

function saveCustomTrackerItem() {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  const editId = document.getElementById("cti-edit-id").value;
  const title = document.getElementById("cti-title").value.trim();
  if (!title) return;
  const tutor = document.getElementById("cti-tutor").value.trim();
  const deadline = document.getElementById("cti-deadline").value;
  const notes = document.getElementById("cti-notes").value.trim();
  if (editId) {
    const it = ct.items.find(x => String(x.id) === String(editId));
    if (it) Object.assign(it, { title, tutor, deadline, notes });
  } else {
    ct.items.push({ id: Date.now(), title, tutor, deadline, notes, done: false, subtasks: [] });
  }
  saveState(); closeModal("modal-custom-tracker-item"); renderCustomTrackerView();
}

function toggleCustomTrackerItemDone(id) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it) return;
  it.done = !it.done;
  if (it.done) earnAction(25, `${ct.title}: ${it.title}`);
  else { saveState(); renderCustomTrackerView(); }
}

function deleteCustomTrackerItem(id) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  ct.items = ct.items.filter(x => x.id !== id);
  saveState(); renderCustomTrackerView();
}

async function addCustomTrackerSubtask(id) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it) return;
  const name = await uiPrompt("Название этапа:");
  if (!name || !name.trim()) return;
  if (!it.subtasks) it.subtasks = [];
  it.subtasks.push({ name: name.trim(), done: false });
  saveState(); renderCustomTrackerView();
  const card = document.getElementById("ct-card-" + id);
  if (card) card.classList.add("open");
}

function toggleCustomTrackerSubtask(id, idx) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it || !it.subtasks[idx]) return;
  it.subtasks[idx].done = !it.subtasks[idx].done;
  if (it.subtasks[idx].done) earnAction(5, `Этап: ${it.subtasks[idx].name}`);
  else { saveState(); renderCustomTrackerView(); }
}

function deleteCustomTrackerSubtask(id, idx) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it || !it.subtasks) return;
  it.subtasks.splice(idx, 1);
  saveState(); renderCustomTrackerView();
}

// Partner Cycle Mode decoupling (no effect on male user's KBZHU or word pace; custom PMS notification)
function isPartnerCycleMode() {
  return state.profile && state.profile.gender === "male" && state.profile.partnerCycle && state.profile.partnerCycle.enabled;
}



// Finance Income Models (shifts / fixed salary / free) + Dynamic Currency Symbol
function onSalaryModeChange() {
  const mode = document.getElementById("sal-mode").value;
  document.getElementById("sal-fixed-box").style.display = mode === "fixed" ? "block" : "none";
  document.getElementById("sal-shifts-box").style.display = mode === "shifts" ? "block" : "none";
}

// Partner PMS notification check on startup + dynamic currency symbol replacement
function checkPartnerPmsNotice() {
  if (!isPartnerCycleMode() || !state.cycle.periodDays.length) return;
  const info = getCycleDayAndPhase(todayStr());
  const pc = state.profile.partnerCycle;
  if (info.isPms) {
    setTimeout(() => {
      summonButler(`Напоминание про ${pc.partnerName || "партнёршу"}: начинается ПМС (${info.day}-й день цикла). ${pc.pmsHint || ""}`);
    }, 1400);
  }
}



async function bootstrapBaseApp() {
  await initDB();
  if (typeof window.setBootProgress === "function") window.setBootProgress(42);
  let loaded = await loadStateFromDB();
  if (typeof window.setBootProgress === "function") window.setBootProgress(62);
  if (!loaded) {
    try {
      const rawLS = localStorage.getItem(LS_BACKUP_KEY);
      if (rawLS) loaded = JSON.parse(rawLS);
    } catch (e) {}
  }
  state = loaded ? mergeWithDefaults(loaded) : defaultState();
  applyTheme(state.theme);
  checkNewDayRollover();
  saveState();
  renderAll();
  if (!state.onboardingCompleted && typeof SyncPolicy !== "undefined" && SyncPolicy.hasMeaningfulLocalData(state)) {
    state.onboardingCompleted = true;
    saveState();
  }
  if (state.onboardingCompleted) {
    checkPartnerPmsNotice();
    if (state.uiPrefs.showHelperFab) setTimeout(() => { summonButler(); }, 900);
  }
};

let obQuickMode = "all";

function syncObFitnessCheck(isOn) {
  const calChk = document.getElementById("ob-mod-calories");
  if (calChk) calChk.checked = !!isOn;
}

function selectObQuickMode(mode) {
  obQuickMode = mode;
  ["planner", "all", "custom"].forEach(m => {
    const btn = document.getElementById("ob-mode-" + m);
    if (btn) btn.classList.toggle("active", m === mode);
  });
  const customBox = document.getElementById("ob-custom-priorities");
  if (customBox) customBox.style.display = mode === "custom" ? "block" : "none";

  const setChk = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = !!val;
  };

  if (mode === "planner") {
    setChk("ob-mod-farm", true);
    setChk("ob-mod-study", false);
    setChk("ob-mod-vuz", false);
    setChk("ob-mod-body", false);
    setChk("ob-mod-cycle", false);
    setChk("ob-mod-finance", false);
    setChk("ob-mod-calories", false);
  } else if (mode === "all") {
    const isMale = typeof obSelectedGender !== "undefined" && obSelectedGender === "male";
    const partnerOn = !!(document.getElementById("ob-partner-enabled")?.checked);
    setChk("ob-mod-farm", true);
    setChk("ob-mod-study", true);
    setChk("ob-mod-vuz", false);
    setChk("ob-mod-body", true);
    setChk("ob-mod-cycle", isMale ? partnerOn : true);
    setChk("ob-mod-finance", true);
    setChk("ob-mod-calories", true);
  }
}
