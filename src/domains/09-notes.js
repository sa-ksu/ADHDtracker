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

function renderQuote() {
  if (!state.quotes.length) return;
  if (state.quoteIdx >= state.quotes.length) state.quoteIdx = 0;
  document.getElementById("quote-card-text").textContent = state.quotes[state.quoteIdx];
}

function nextQuote(forceRandom = true) {
  if (!state.quotes.length) return;
  if (state.quotes.length === 1) state.quoteIdx = 0;
  else if (forceRandom) {
    let nextIdx = state.quoteIdx;
    while (nextIdx === state.quoteIdx) nextIdx = Math.floor(Math.random() * state.quotes.length);
    state.quoteIdx = nextIdx;
  } else state.quoteIdx = (state.quoteIdx + 1) % state.quotes.length;
  saveState(); renderQuote();
}

function openQuotesModal() { renderQuotesModalList(); openModal("modal-quotes"); }

function renderQuotesModalList() {
  document.getElementById("quotes-modal-cnt").textContent = state.quotes.length;
  document.getElementById("quotes-full-list").innerHTML = state.quotes.map((q, i) => `
    <div class="sub-card" style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
      <div style="font-size:12px; line-height:1.4; flex:1;">${escapeHtml(q)}</div>
      <div style="display:flex; gap:4px;">
        <button class="mini-icon" onclick="editQuote(${i})">✎</button>
        <button class="mini-icon" onclick="deleteQuote(${i})">✕</button>
      </div>
    </div>
  `).join("");
}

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
    btn.title = pinned ? "Цитата закреплена (нажми, чтобы открепить)" : "Закрепить цитату на каждый день";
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
