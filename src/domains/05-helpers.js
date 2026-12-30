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
  const msg = typeof window.buildContextualHelperPhrase === "function"
    ? window.buildContextualHelperPhrase(h)
    : "";
  const replyEl = document.getElementById("bc-reply-box");
  if (replyEl && msg) replyEl.textContent = msg;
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
