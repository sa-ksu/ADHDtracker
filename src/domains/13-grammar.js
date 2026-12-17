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
      <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">Нажми на слово с грамматической ошибкой:</div>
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

// --- Пустое состояние каталога грамматики ---
(function() {
  // ---------- 13. GRAMMAR EMPTY STATE + QUICK "+ ЯЗЫК" ----------
  const _origRenderGramCatalog = window.renderGramCatalog;
  window.renderGramCatalog = function() {
    _origRenderGramCatalog();
    const topics = getGrammarTopicsForLang(activeLangId);
    if (!topics.length) {
      const box = document.getElementById("gram-topics-list");
      if (box) {
        box.innerHTML = `
          <div class="sub-card" style="text-align:center; padding:18px;">
            <div style="font-weight:700; margin-bottom:6px;">Для этого языка встроенных тем грамматики нет</div>
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Английская грамматика сюда больше не подмешивается. Для зубрёжки терминов и списков (например, по латыни) используй вкладку «Изучение слов» и режим «Свободный прогон».</div>
            <button class="btn btn-sm" onclick="switchLangMainTab('words')">Перейти к словам и импорту</button>
          </div>`;
      }
    }
  };

})();
