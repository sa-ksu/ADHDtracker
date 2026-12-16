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
