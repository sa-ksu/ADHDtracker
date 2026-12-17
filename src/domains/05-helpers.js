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
  if (nWrap) nWrap.classList.toggle("dismissed", !state.uiPrefs.showNotesFab);
  if (hWrap) hWrap.classList.toggle("dismissed", !state.uiPrefs.showHelperFab);
  const h = getActiveHelper();
  const hBtn = document.getElementById("corner-helper-btn");
  if (hBtn && h) hBtn.innerHTML = `<img src="${h.avatar || BUNDLED_DATA.assets.alfred}" alt="${escapeAttr(h.name)}">`;
}

function getActiveHelper() {
  return state.helpers.find(x => x.id === state.activeHelperId) || state.helpers[0];
}

function onCornerHelperTap() {
  haptic(15);
  const dock = document.getElementById("butler-dock");
  if (dock.classList.contains("visible")) {
    // Cycle to another contextual remark right away!
    summonButler(null);
  } else {
    summonButler(null);
  }
}

function buildContextualHelperPhrase(h) {
  const td = todayStr();
  const now = new Date();
  const hr = now.getHours();
  const nowMin = hr * 60 + now.getMinutes();
  const addr = (state.profile && state.profile.addressForm && state.profile.addressForm.trim()) ? state.profile.addressForm.trim() : "мисс";
  const addrCap = addr.charAt(0).toUpperCase() + addr.slice(1);

  const todayTasks = state.tasks.filter(t => t.date === td);
  const pending = todayTasks.filter(t => !t.done);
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
      `Акакий всё запер на ключ, даже те крошки, что закатились под плинтус, пусть лежат до часа икс.`,
      `Ещё один маленький шаг — и в сундучке звякнет, Акакий сам слышал, как оно звякнуло.`,
      `Каждый сэкономленный рубль и каждое дожатое до конца дело — всё в копилку, всё к нам.`,
      `Акакий посчитал по пальцам и по бумажкам: не хватает совсем чуть-чуть, а потом можно выдохнуть.`,
      `Не надо геройств на пустой желудок, ${addr}, тихонько дотянем до нормы и разойдёмся по углам.`,
      `Акакий видел, как вы смотрели на лишнее — не надо, оно кусается, у нас своё есть.`,
      `Один крошечный пункт вычеркнем — и на душе станет посвободнее, Акакий проверял.`,
      `Всё до копейки, всё до единого очка — Акакий никому чужому не отдаст ни крошки.`,
      `Чуть-чуть потерпите, ${addr}, ещё полшага, и Акакий выдаст вам заслуженную награду.`
    );
    if (remBudget <= 80) pool.push(`Шёпотом, чтобы никто не сглазил: лимит почти у самого дна (осталось ${Math.max(0, remBudget)} ₽), не тяните руку за добавкой.`);
    if (state.dayMode === "survival" || hr >= 22 || hr < 5) {
      pool.push(
        `Руки не поднимаются, глаза слипаются? Включайте «Выживание», Акакий прикроет тылы и никому ни полслова.`,
        `Вы сегодня устали, ${addr}? Надо себя беречь, иначе кто будет заботиться о бедном Акакие?`
      );
    }
    if (pending.length > 0) {
      pool.push(
        `Акакий скребётся в дверь: одно маленькое дело сейчас избавит от большого воя к полуночи.`,
        `Если день пошёл наперекосяк, Акакий всё равно соберёт по нитке то, что уцелело.`,
        `Акакий притих в углу и ждёт знака: делаем ещё капельку или закругляем лавочку на сегодня?`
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

function openButlerChat() {
  const h = getActiveHelper();
  document.getElementById("bc-title").textContent = h.name;
  document.getElementById("helper-switcher-pills").innerHTML = state.helpers.map(item => `
    <button class="seg-pill ${item.id === state.activeHelperId ? 'active' : ''}" onclick="switchActiveHelper('${item.id}')">${escapeHtml(item.name)}</button>
  `).join("");
  document.getElementById("bc-reply-box").textContent = buildContextualHelperPhrase(h);
  document.getElementById("bc-user-msg").value = "";
  openModal("modal-butler-chat");
}

function switchActiveHelper(id) {
  state.activeHelperId = id;
  saveState();
  syncCornerWidgets();
  const h = getActiveHelper();
  document.getElementById("bc-title").textContent = h.name;
  document.getElementById("helper-switcher-pills").innerHTML = state.helpers.map(item => `
    <button class="seg-pill ${item.id === state.activeHelperId ? 'active' : ''}" onclick="switchActiveHelper('${item.id}')">${escapeHtml(item.name)}</button>
  `).join("");
  const msg = buildContextualHelperPhrase(h);
  document.getElementById("bc-reply-box").textContent = msg;
  summonButler(msg);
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
}

async function uploadButlerAvatar(input) {
  const file = input.files[0];
  if (!file) return;
  window._pendingHelperAvatar = await compressImageDataURL(file, 220, 0.85);
  showToast("Обложка загружена");
}

function saveButlerSettings() {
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

function processButlerInput() {
  const raw = document.getElementById("bc-user-msg").value.trim();
  if (!raw) return;
  const low = raw.toLowerCase().replace(/ё/g, "е");
  const addr = (state.profile && state.profile.addressForm) ? state.profile.addressForm : "мисс";
  const td = todayStr();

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
    labels.push(`${t.name} (+${t.pts} б.)`);
    recordHistoryDay(t.pts, 1);
    state.pointsLog.unshift({ id: Date.now() + Math.random(), date: td, time: new Date().toTimeString().slice(0, 5), type: "earn", pts: t.pts, label: t.name, taskId: t.id });
  });

  matched.forEach(h => {
    if (matchedTasks.some(t => t.name.toLowerCase().includes(h.name.toLowerCase()))) return;
    totalPts += h.pts;
    labels.push(`${h.name} (+${h.pts} б.)`);
    recordHistoryDay(h.pts, 0);
    advanceLinkedQuests(h.id, null, 1);
    state.pointsLog.unshift({ id: Date.now() + Math.random(), date: td, time: new Date().toTimeString().slice(0, 5), type: "earn", pts: h.pts, label: h.name, habitId: h.id });
  });

  state.points = formatPts(state.points + totalPts);
  const reply = labels.length
    ? `Зафиксировано, ${addr}: ${labels.join(", ")}. Итого +${formatPts(totalPts)} б.`
    : `Записано, ${addr}, но совпадений с пунктами фарма не нашлось. Попробуй назвать действие короче (например: «зал», «посуда», «мусор», «зубы»).`;

  document.getElementById("bc-reply-box").textContent = reply;
  document.getElementById("bc-user-msg").value = "";
  saveState(); renderAll();
  summonButler(reply);
}

const notifiedTaskIds = new Set();
setInterval(() => {
  if (!state) return;
  const td = todayStr();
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

  const _origOpenHelperEditor = window.openHelperEditor;
  window.openHelperEditor = function(isNew = false) {
    if (_origOpenHelperEditor) _origOpenHelperEditor(isNew);
    const addrInp = document.getElementById("bt-user-addr");
    if (addrInp) addrInp.value = (state.profile && state.profile.addressForm) || "";
  };
  const _origSaveButlerSettings = window.saveButlerSettings;
  window.saveButlerSettings = function() {
    const addrInp = document.getElementById("bt-user-addr");
    if (addrInp && addrInp.value.trim()) {
      state.profile.addressForm = addrInp.value.trim();
      const profAddr = document.getElementById("prof-addr");
      if (profAddr) profAddr.value = state.profile.addressForm;
    }
    if (_origSaveButlerSettings) _origSaveButlerSettings();
  };

  function composeButlerPhrase(eventType, payload = {}) {
    const h = getActiveHelper();
    if (!h) return "";
    const addr = getUserAddr();
    const p = h.persona || "alfred";
    const td = todayStr();
    const todayTasks = state.tasks.filter(t => t.date === td);
    const pending = todayTasks.filter(t => !t.done);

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
      if (p === "akakiy") return `${addr}! Вышли за бюджет на целых ${over} ${sym}, Акакий всё подсчитал!`;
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
    if (hr < 12) {
      const firstTask = pending.find(t => !t.medKey) || pending[0];
      const detail = firstTask ? `На сегодня в плане: «${firstTask.name}» (всего дел: ${pending.length}).` : (focusQ ? `Главный фокус: «${focusQ.title}».` : "План на день пока свободен.");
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

  window.buildContextualHelperPhrase = function() {
    return composeButlerPhrase("manual_summary");
  };

  window.triggerButlerEvent = function(eventType, payload = {}) {
    if (!state.uiPrefs || !state.uiPrefs.showHelperFab) return;
    const text = composeButlerPhrase(eventType, payload);
    if (text) summonButler(text);
  };

  window.onCornerHelperTap = function() {
    haptic(15);
    triggerButlerEvent("manual_summary");
  };

  const _origPostpone = window.postponeTask;
  window.postponeTask = function(id) {
    const t = state.tasks.find(x => x.id === id);
    const name = t ? t.name : "";
    _origPostpone(id);
    if (t) triggerButlerEvent("task_postponed", { name, targetDate: t.date });
  };

  const _origSaveTx = window.saveTx;
  window.saveTx = function() {
    const td = todayStr();
    const budgetCats = new Set((state.finCategories.expense || []).filter(c => c.countsBudget !== false).map(c => c.name));
    const prevExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
    _origSaveTx();
    const newExp = state.transactions.filter(t => t.date === td && t.type === "expense" && budgetCats.has(t.cat)).reduce((s, t) => s + t.amount, 0);
    const lim = state.dailyBudget || 300;
    if (newExp > lim && newExp > prevExp) {
      triggerButlerEvent("budget_over", { over: newExp - lim });
    }
  };

  const firedRemindersToday = new Set();
  function checkScheduledButlerReminders() {
    if (!state || !state.tasks) return;
    const td = todayStr();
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


  // ---------- 3. TIME-AWARE, MEDICATION & DOCTOR AWARE HELPERS (ALFRED & OTHERS) ----------
  window.buildContextualHelperPhrase = function() {
    const now = new Date();
    const hr = now.getHours();
    const minsNow = hr * 60 + now.getMinutes();
    const td = todayStr();

    // 1. Time-of-day greeting
    let greet = "Добрый день";
    if (hr >= 6 && hr < 12) greet = "Доброе утро";
    else if (hr >= 18 && hr < 23) greet = "Добрый вечер";
    else if (hr >= 23 || hr < 6) greet = "Уже поздно";

    // 2. Priority check: due / overdue medication today
    const dueMedTasks = (state.tasks || []).filter(t => !t.done && t.date === td && (t.isMed || t.cat === "Лекарства" || (t.title || "").toLowerCase().includes("приём:")));
    if (dueMedTasks.length) {
      const overdue = dueMedTasks.find(t => {
        if (!t.time) return true;
        const [mh, mm] = t.time.split(":").map(Number);
        return (mh * 60 + (mm || 0)) <= minsNow + 30;
      });
      if (overdue) {
        return `${greet}. Напоминаю про лекарство: «${overdue.title}»${overdue.time ? ` (${overdue.time})` : ""}. Не забудь отметить приём.`;
      }
    }

    // 3. Open doctor items / appointments
    const openDocs = (state.doctors || []).filter(d => (d.groups || []).some(g => (g.items && g.items.length) ? g.items.some(i => !i.done) : !g.done));
    const openTasks = (state.tasks || []).filter(t => !t.done && (!t.date || t.date === td) && !t.isMed);

    // 4. Late night: gentle wind-down
    if (hr >= 23 || hr < 6) {
      if (openTasks.length) return `${greet}. Осталось дел: ${openTasks.length}, но сейчас лучше отдохнуть — перенесём на утро.`;
      return `${greet}. На сегодня всё закрыто, пора отдыхать.`;
    }

    // 5. Morning (06:00 - 11:59)
    if (hr >= 6 && hr < 12) {
      if (openTasks.length) {
        const first = openTasks[0].title;
        return `${greet}! На сегодня запланировано дел: ${openTasks.length}. Можно начать с «${first}».`;
      }
      if (openDocs.length) {
        return `${greet}! Список дел пока пуст, но есть незакрытые пункты у врача: ${openDocs[0].name}.`;
      }
      return `${greet}! План на сегодня пока свободен — добавь пару главных задач на день.`;
    }

    // 6. Evening (18:00 - 22:59)
    if (hr >= 18 && hr < 23) {
      if (openTasks.length) {
        return `${greet}. До конца дня осталось ${openTasks.length} дел(а), например «${openTasks[0].title}». Закроем хотя бы одно?`;
      }
      return `${greet}. Все сегодняшние дела закрыты — отличный результат, можно спокойно выдохнуть.`;
    }

    // 7. Daytime (12:00 - 17:59)
    if (openTasks.length) {
      return `${greet}. В плане на сегодня ещё ${openTasks.length} дел(а). Следующее по списку: «${openTasks[0].title}».`;
    }
    if (openDocs.length) {
      return `${greet}. Основные дела сделаны. Напоминаю, что у врача «${openDocs[0].name}» ещё есть открытые пункты.`;
    }
    return `${greet}. На сегодня всё выполнено, идём строго по графику.`;
  };
})();
