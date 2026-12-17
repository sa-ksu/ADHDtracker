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

function renderWordLearnStage(lang, queues) {
  const shufBtn = document.getElementById("btn-w-shuffle");
  if (shufBtn) shufBtn.classList.toggle("active", lang.shuffle !== false);

  const stage = document.getElementById("w-srs-stage");
  let pool = [];
  if (wordSessionMode === "review") pool = queues.dueReview;
  else if (wordSessionMode === "hard") pool = queues.hardPool;
  else pool = [...queues.inLearning, ...queues.newPool];

  if (!pool.length) {
    stage.innerHTML = `<div class="sub-card" style="text-align:center; padding:18px;">
      <div style="font-weight:700; margin-bottom:4px;">В этой очереди сейчас пусто</div>
      <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Переключись на «Учить новые» или выбери дополнительные категории.</div>
      <button class="btn btn-sm" onclick="setWordSessionMode('new')">Учить новые слова</button>
    </div>`;
    return;
  }

  let card = pool.find(w => w.id === srsCurWordId);
  if (!card) {
    if (lang.shuffle !== false && pool.length > 1) {
      const learningFirst = pool.filter(w => w.status === "LEARNING");
      const pickPool = learningFirst.length ? learningFirst : pool.slice(0, Math.min(pool.length, 40));
      card = pickPool[Math.floor(Math.random() * pickPool.length)];
    } else {
      card = pool[0];
    }
    srsCurWordId = card.id;
    srsRevealed = false;
    srsMatchState = null;
  }
  const gCls = getGenderClass(lang.id, card.f);

  if (card.status === "NEW") {
    stage.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; color:var(--text-muted);">
        <span>Новое · ${escapeHtml(card.cat)} (${card.lvl})</span>
        <button class="btn btn-ghost btn-pill" onclick="speakText('${escapeAttr(card.f)}','${lang.tts}')"> Озвучить</button>
      </div>
      <div class="flash-box ${gCls}" onclick="srsRevealed=true; renderWordsWorkspace();">
        ${card.img ? `<img src="${card.img}" class="word-card-img">` : ""}
        <div class="flash-front">${escapeHtml(card.f)}</div>
        <div class="flash-back" style="opacity:${srsRevealed ? 1 : 0};">${escapeHtml(card.b)}${card.ex ? `<div style="font-size:11px; color:var(--text-muted); margin-top:4px;">${escapeHtml(card.ex)}</div>` : ""}</div>
        ${!srsRevealed ? `<div style="font-size:11px; color:var(--text-muted); margin-top:4px;">Нажми, чтобы открыть перевод</div>` : ""}
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <button class="btn btn-ghost" onclick="markWordKnown(${card.id})">Уже знаю (0 в норму)</button>
        <button class="btn" onclick="startLearningWord(${card.id})">Учить (7 касаний)</button>
      </div>
    `;
    return;
  }

  if (card.status === "LEARNING") {
    const exp = card.exposuresCount || 0;
    const stepType = exp % 5;

    if (stepType === 1 && lang.words.length >= 4) {
      const distractors = lang.words.filter(w => w.id !== card.id).sort(() => 0.5 - Math.random()).slice(0, 3);
      const opts = [card, ...distractors].sort(() => 0.5 - Math.random());
      stage.innerHTML = `
        <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted);">
          <span>Касание ${exp + 1} / 7 · Выбор перевода</span>
          <button class="btn btn-ghost btn-pill" onclick="speakText('${escapeAttr(card.f)}','${lang.tts}')"></button>
        </div>
        <div class="flash-box ${gCls}" style="cursor:default;"><div class="flash-front">${escapeHtml(card.f)}</div></div>
        ${opts.map(o => `<div class="quiz-opt" onclick="answerWordChoice(${card.id}, ${o.id === card.id}, this)">${escapeHtml(o.b)}</div>`).join("")}
      `;
      return;
    }

    if (stepType === 2 && lang.words.length >= 4) {
      const distractors = lang.words.filter(w => w.id !== card.id).sort(() => 0.5 - Math.random()).slice(0, 3);
      const opts = [card, ...distractors].sort(() => 0.5 - Math.random());
      stage.innerHTML = `
        <div style="font-size:11px; color:var(--text-muted); margin-bottom:6px;">Касание ${exp + 1} / 7 · Аудирование (нажми динамик и выбери перевод)</div>
        <div class="flash-box" onclick="speakText('${escapeAttr(card.f)}','${lang.tts}')">
          <div style="font-size:28px;"></div>
          <div style="font-size:12px; color:var(--accent-soft); margin-top:4px;">Нажми, чтобы прослушать слово</div>
        </div>
        ${opts.map(o => `<div class="quiz-opt" onclick="answerWordChoice(${card.id}, ${o.id === card.id}, this)">${escapeHtml(o.b)}</div>`).join("")}
      `;
      return;
    }

    if (stepType === 3 && lang.words.length >= 4) {
      if (!srsMatchState) {
        const peers = lang.words.filter(w => w.id !== card.id).sort(() => 0.5 - Math.random()).slice(0, 3);
        const pairPool = [card, ...peers];
        srsMatchState = {
          left: pairPool.map(w => ({ id: w.id, txt: w.f })).sort(() => 0.5 - Math.random()),
          right: pairPool.map(w => ({ id: w.id, txt: w.b })).sort(() => 0.5 - Math.random()),
          pickedLeft: null, solvedIds: []
        };
      }
      const ms = srsMatchState;
      stage.innerHTML = `
        <div style="font-size:11px; color:var(--text-muted); margin-bottom:6px;">Касание ${exp + 1} / 7 · Соедини пары</div>
        <div class="match-grid">
          <div>${ms.left.map(item => `<div class="match-tile ${ms.solvedIds.includes(item.id) ? 'solved' : (ms.pickedLeft === item.id ? 'picked' : '')}" onclick="pickWordMatchLeft(${item.id})">${escapeHtml(item.txt)}</div>`).join("")}</div>
          <div>${ms.right.map(item => `<div class="match-tile ${ms.solvedIds.includes(item.id) ? 'solved' : ''}" onclick="pickWordMatchRight(${card.id}, ${item.id})">${escapeHtml(item.txt)}</div>`).join("")}</div>
        </div>
      `;
      return;
    }

    if (stepType === 4) {
      stage.innerHTML = `
        <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted);">
          <span>Касание ${exp + 1} / 7 · Собери / впиши слово</span>
          <button class="btn btn-ghost btn-pill" onclick="speakText('${escapeAttr(card.f)}','${lang.tts}')"> Подсказка</button>
        </div>
        <div class="flash-box ${gCls}" style="cursor:default;">
          <div class="flash-front">${escapeHtml(card.b)}</div>
          <div style="font-size:11px; color:var(--text-muted);">Введи точное написание (при ошибке не перелистывает)</div>
        </div>
        <input type="text" id="w-type-input" class="input" autocomplete="off" placeholder="Напиши слово...">
        <div id="w-type-feedback" style="font-size:12px; margin-bottom:8px;"></div>
        <button class="btn" onclick="checkWordTyping(${card.id})">Проверить</button>
      `;
      return;
    }
  }

  const showBackFirst = lang.dir === "b2f" || (lang.dir === "mixed" && (card.stepIndex % 2 === 1));
  const frontText = showBackFirst ? card.b : card.f;
  const backText = showBackFirst ? card.f : card.b;
  const lbl = card.status === "LEARNING" ? `Касание ${(card.exposuresCount || 0) + 1} / 7` : `Интервальное повторение (шаг ${(card.stepIndex || 0) + 1})`;

  stage.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; color:var(--text-muted);">
      <span>${lbl}</span>
      <button class="btn btn-ghost btn-pill" onclick="speakText('${escapeAttr(card.f)}','${lang.tts}')"> Озвучить</button>
    </div>
    <div class="flash-box ${gCls}" onclick="srsRevealed=true; renderWordsWorkspace();">
      ${card.img ? `<img src="${card.img}" class="word-card-img">` : ""}
      <div class="flash-front">${escapeHtml(frontText)}</div>
      <div class="flash-back" style="opacity:${srsRevealed ? 1 : 0};">${escapeHtml(backText)}${card.ex ? `<div style="font-size:11px; color:var(--text-muted); margin-top:4px;">${escapeHtml(card.ex)}</div>` : ""}</div>
      ${!srsRevealed ? `<div style="font-size:11px; color:var(--text-muted); margin-top:4px;">Вспомни перевод, затем нажми на карточку</div>` : ""}
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <button class="btn btn-ghost" onclick="gradeWordCard(${card.id}, false)">Не помню / Ошибка</button>
      <button class="btn" onclick="gradeWordCard(${card.id}, true)">Помню верно</button>
    </div>
  `;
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
    fb.innerHTML = `<span style="color:var(--danger);">Ошибка. Правильно: <strong>${escapeHtml(w.f)}</strong> — введи ещё раз.</span>`;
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
      <button class="btn btn-ghost" onclick="gradeVerb(${v.id}, 'known')">Уже знаю (0 б.)</button>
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
  window._window._rwSession = {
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
        ? `Ошибка после «${target.slice(0, matchLen)}» — хвост стёрт. Допиши слово или нажми «Подсказка».`
        : "Ошибка в начале слова — попробуй ещё раз или нажми «Подсказка».";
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
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">${isF2B ? "Выбери перевод" : "Обратный перевод"} · Осталось шагов: ${window._rwSession.quizQueue.length}</div>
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
          <div style="font-size:10.5px; color:var(--text-muted); margin-bottom:6px;">Финальный этап: введи слово по памяти (осталось ${window._rwSession.typeQueue.length})</div>
          <div class="flash-front">${escapeHtml((w.b || w.back || ""))}</div>
        </div>
        <input type="text" id="rw-type-input" class="input" placeholder="Введи слово..." autocomplete="off" autocorrect="off" autocapitalize="off" onkeydown="if(event.key==='Enter'){event.preventDefault(); rwCheckTyping();}">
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
