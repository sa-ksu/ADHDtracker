/**
 * Живой шагомер, файлы книг, карточки русского словаря, закреп цитаты, сворачиваемые врачи и блок сбережений.
 */
// ===== EXTRACTED: v10-fixes-patch =====
// ==================== 24. V10: PEDOMETER LIVE COUNTER, BOOKS+FILES, SHUFFLED RU CARDS, DAILY/PINNED QUOTES, COLLAPSIBLE DOCTORS, FINANCE SAVINGS ====================
(function() {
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

  const _origOpenBookModalV10 = window.openBookModal;
  window.openBookModal = function(editId = null) {
    _origOpenBookModalV10(editId);
    const inp = document.getElementById("bk-file-input");
    if (inp) inp.value = "";
    const lbl = document.getElementById("bk-file-label");
    if (lbl) {
      const existing = editId ? (state.books || []).find(x => String(x.id) === String(editId)) : null;
      const hasFile = existing && existing.readerBookId && (state.readerBooks || []).some(rb => String(rb.id) === String(existing.readerBookId));
      lbl.textContent = hasFile ? "Файл прикреплён (нажми, чтобы заменить)" : "+ Выбрать файл (FB2, EPUB, DOCX, RTF, TXT, PDF)";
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
            <button class="mini-icon" onclick="${isPinnedCur ? 'toggleQuotePin(false)' : `selectQuoteFromList(${i}, true)`}" title="${isPinnedCur ? 'Открепить' : 'Выбрать и закрепить'}" style="${isPinnedCur ? 'background:var(--pill-active-bg); color:var(--pill-active-text);' : ''}">📌</button>
            <button class="mini-icon" onclick="editQuote(${i})">✎</button>
            <button class="mini-icon" onclick="deleteQuote(${i})">✕</button>
          </div>
        </div>`;
    }).join("");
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

  const _origRenderDocsV10 = window.renderDoctorsAndMeds;
  window.renderDoctorsAndMeds = function() {
    _origRenderDocsV10();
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

  // ---------- 7. FINANCE: SAVINGS -> HISTORY, MONTHLY ANALYTICS + SAVINGS + FULL HISTORY BUTTON ----------
  window.openSavingsFocus = function() {
    openFinTypeHistory("invest");
  };

  const _origRenderFinV10 = window.renderFinance;
  window.renderFinance = function() {
    _origRenderFinV10();
    const chartBox = document.getElementById("fin-chart-bars");
    if (!chartBox) return;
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
  };
})();
