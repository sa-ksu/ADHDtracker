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
      "Смею напомнить: порядок в мелочах освобождает голову для настоящих свершений.",
      "Сначала закрываем обязательный минимум, остальное — строго по самочувствию и расчёту.",
      "Весьма достойная выдержка. Ещё пара шагов — и день можно считать образцовым.",
      "Если голова перегружена, выберите одно дело на две минуты. Дисциплина начинается с малого.",
      "Соблюдение дневного бюджета воспитывает характер куда надёжнее любых нотаций."
    ]
  },
  {
    id: "h_akakiy",
    name: "Прислужник Акакий",
    persona: "akakiy",
    avatar: BUNDLED_DATA.assets.akakiy,
    phrases: [
      "Акакий всё-всё приберёг, все баллы пересчитал, ни один не пропал...",
      "Тссс, не тратим лишних монеток сверх лимита, бережём заначку, {addr}!",
      "Одно маленькое дельце сделаем, совсем крошечное, и сразу балл в копилочку прыгнет!",
      "Если сил совсем нет — жмите «Выживание», {addr}, Акакий никому не скажет и штраф не запишет!",
      "Акакий тихонько напоминает: лучше закрыть одно дело сейчас, чем копить хвосты на ночь глядя..."
    ]
  },
  {
    id: "h_jarvis",
    name: "Джарвис",
    persona: "jarvis",
    avatar: BUNDLED_DATA.assets.jarvis,
    phrases: [
      "Все модули синхронизированы. Приоритет №1 удерживается в верхнем регистре.",
      "Финансовый контур стабилен. Соблюдение дневного лимита повышает индекс автономии.",
      "При высоком когнитивном шуме рекомендую активировать режим «1 дело».",
      "Темп закрытия задач в пределах нормы. Продолжаем движение по графику.",
      "Напоминание: регулярная фиксация прогресса снимает лишнее напряжение и экономит силы."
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
