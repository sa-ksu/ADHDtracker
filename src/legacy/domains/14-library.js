// ==================== 14. VUZ, RUSSIAN VOCAB & BOOKS LIST ====================
let showAllVuz = false;
function toggleShowAllVuz() {
  showAllVuz = !showAllVuz;
  renderVuz();
}

function renderVuz() {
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

function renderRuCard() {
  if (!state.ruVocab.length) return;
  const item = state.ruVocab[ruCurIdx % state.ruVocab.length];
  document.getElementById("ru-front").textContent = item.w;
  document.getElementById("ru-back").textContent = item.d;
  document.getElementById("ru-back").style.opacity = "0";
}

function revealRuCard() { document.getElementById("ru-back").style.opacity = "1"; }
function answerRuCard() { ruCurIdx = (ruCurIdx + 1) % Math.max(1, state.ruVocab.length); renderRuCard(); }

async function lookupRussianWord() {
  const word = document.getElementById("ru-word-input").value.trim();
  if (!word) return;
  const btn = document.getElementById("btn-lookup-word");
  btn.textContent = "Поиск...";
  try {
    const res = await fetch(`https://ru.wiktionary.org/api/rest_v1/page/summary/${encodeURIComponent(word.toLowerCase())}`);
    if (res.ok) {
      const data = await res.json();
      if (data.extract) document.getElementById("ru-def-input").value = data.extract;
      else showToast("Толкование не найдено, впиши своё");
    } else showToast("Слово не найдено в Викисловаре");
  } catch (e) { showToast("Нет сети — впиши значение вручную"); }
  btn.textContent = "Найти";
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

function renderBooks() {
  const list = state.books.filter(b => b.shelf === activeBookShelf);
  document.getElementById("books-list").innerHTML = list.map(b => `
    <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
      <div style="min-width:0; flex:1;">
        <div style="font-weight:700; font-size:13px;">${escapeHtml(b.title)}</div>
        ${b.note ? `<div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${escapeHtml(b.note)}</div>` : ""}
      </div>
      <div style="display:flex; gap:4px;">
        <button class="btn btn-ghost btn-pill" onclick="addBookToToday(${b.id})">В план</button>
        <button class="mini-icon" onclick="openBookModal(${b.id})">✎</button>
      </div>
    </div>
  `).join("");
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
}

function saveBook() {
  const editId = document.getElementById("bk-edit-id").value;
  const shelf = document.getElementById("bk-shelf").value;
  const title = document.getElementById("bk-title").value.trim();
  const note = document.getElementById("bk-note").value.trim();
  if (!title) return;
  if (editId) {
    const b = state.books.find(x => String(x.id) === String(editId));
    if (b) Object.assign(b, { shelf, title, note });
  } else {
    state.books.unshift({ id: Date.now(), shelf, title, note });
  }
  saveState(); closeModal("modal-book"); renderBooks();
}

function deleteBookFromModal() {
  const editId = document.getElementById("bk-edit-id").value;
  state.books = state.books.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-book"); renderBooks();
}
