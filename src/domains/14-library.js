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
  const fileInp = document.getElementById("bk-file-input");
  if (fileInp) fileInp.value = "";
  const fileLbl = document.getElementById("bk-file-label");
  if (fileLbl) {
    const existing = editId ? (state.books || []).find(x => String(x.id) === String(editId)) : null;
    const hasFile = existing && existing.readerBookId && (state.readerBooks || []).some(rb => String(rb.id) === String(existing.readerBookId));
    fileLbl.textContent = hasFile ? "Файл прикреплён (нажмите, чтобы заменить)" : "+ Выбрать файл (FB2, EPUB, DOCX, RTF, TXT, PDF)";
  }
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
    if (!title) return uiAlert("Введи название фильма.");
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
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Фильмов по фильтру нет. Нажми «+ Фильм» или загляни в «Рекомендации».</div>`;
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
    if (!title) return uiAlert("Введи название книги.");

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
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">На этой полке пока пусто. Нажми «+ Книга», можно сразу прикрепить файл.</div>`;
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
