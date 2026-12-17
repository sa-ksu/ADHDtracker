/**
 * Полка книг на иностранном, постраничный режим и перевод с озвучкой по нажатию на слово.
 */
// ==================== V2.0.9: FULL-HEIGHT READER PAGINATION, CATEGORY FOLDERS, FOREIGN SHELF, WORD TAP TRANSLATE & TTS ====================
(function() {
  // ---------- 1. BUILT-IN CATEGORY FOLDERS (FICTION, SCIENCE, FOREIGN) ----------
  const BUILTIN_CAT_FOLDERS = [
    { id: "fiction", name: "Художественная", system: false, preset: true },
    { id: "science", name: "Научная / Нон-фикшн", system: false, preset: true },
    { id: "foreign", name: "На иностранном", system: false, preset: true }
  ];

  function ensureReaderCategoryFolders() {
    if (!state) return;
    if (!Array.isArray(state.readerFolders)) {
      state.readerFolders = [
        { id: "unread", name: "Непрочитанное", system: true },
        { id: "read", name: "Прочитано", system: true }
      ];
    }
    BUILTIN_CAT_FOLDERS.forEach(cf => {
      if (!state.readerFolders.find(f => f.id === cf.id)) {
        state.readerFolders.push({ ...cf });
      }
    });
  }

  // ---------- 2. CURATED FOREIGN BOOK RECOMMENDATIONS BY LEVEL ----------
  const FOREIGN_BOOK_RECS = [
    { title: "The Big Picture", author: "Sue Leather", lang: "en", level: "A1", desc: "Адаптированный детектив в Токио (Cambridge Readers, A1–A2). Короткие главы и базовая лексика." },
    { title: "The Little Prince", author: "Antoine de Saint-Exupéry", lang: "en", level: "A2", desc: "Простой, образный язык и короткие диалоги. Отличный мост от A2 к B1." },
    { title: "Harry Potter and the Philosopher's Stone", author: "J. K. Rowling", lang: "en", level: "B1", desc: "Знакомый сюжет помогает угадывать слова из контекста. Уровень растёт от B1 к B2 по ходу серии." },
    { title: "The Curious Incident of the Dog in the Night-Time", author: "Mark Haddon / Simon Stephens", lang: "en", level: "B1", desc: "Живой современный британский разговорный английский, прямая речь и детективы (B1–B2)." },
    { title: "Around the World in Eighty Days", author: "Jules Verne", lang: "en", level: "B2", desc: "Приключенческая классика XIX века, богатая описательная лексика (B2–C1)." },
    { title: "The Complete Sherlock Holmes", author: "Arthur Conan Doyle", lang: "en", level: "C1", desc: "Классический британский детектив, сложные конструкции и викторианская лексика (B2–C1)." },
    { title: "Café in Berlin", author: "André Klein", lang: "de", level: "A1", desc: "Короткие истории про жизнь в Берлине с живыми диалогами для начинающих (A1–A2)." },
    { title: "Momo", author: "Michael Ende", lang: "de", level: "B1", desc: "Философская сказка с ясным, красивым немецким языком (B1–B2)." },
    { title: "Le Petit Prince", author: "Antoine de Saint-Exupéry", lang: "fr", level: "A2", desc: "Оригинал на французском: короткие главы, базовая грамматика и понятные диалоги (A2–B1)." },
    { title: "L'Étranger", author: "Albert Camus", lang: "fr", level: "B2", desc: "Лаконичные короткие фразы, отличный вход в оригинальную французскую прозу (B1–B2)." },
    { title: "Short Stories in Spanish", author: "Olly Richards", lang: "es", level: "A2", desc: "Сборник коротких рассказов с повторяющейся повседневной лексикой (A2–B1)." },
    { title: "Il bar sotto il mare", author: "Stefano Benni", lang: "it", level: "B2", desc: "Ироничные итальянские рассказы с живой разговорной речью (B1–B2)." }
  ];

  let foreignFilterLang = "all";
  let foreignFilterLevel = "all";
  let showForeignRecs = false;

  window.setForeignFilter = function(kind, val) {
    if (kind === "lang") foreignFilterLang = val;
    if (kind === "level") foreignFilterLevel = val;
    renderReaderLibrary();
  };


  window.hideForeignRecItem = function(title) {
    if (!Array.isArray(state.hiddenForeignRecs)) state.hiddenForeignRecs = [];
    if (!state.hiddenForeignRecs.includes(title)) state.hiddenForeignRecs.push(title);
    saveState();
    renderReaderLibrary();
  };

  window.toggleHideForeignRecsBlock = function(hide) {
    state.hideForeignRecsBlock = !!hide;
    saveState();
    renderReaderLibrary();
  };

  window.toggleForeignRecsPanel = function() {
    showForeignRecs = !showForeignRecs;
    renderReaderLibrary();
  };

  // ---------- 3. ENHANCED RENDER READER LIBRARY (FOLDERS + FOREIGN FILTERS + RECS + BADGES) ----------
  const _origRenderRdrLibV209 = window.renderReaderLibrary;
  window.renderReaderLibrary = function() {
    ensureReaderCategoryFolders();
    if (typeof _origRenderRdrLibV209 === "function") _origRenderRdrLibV209();

    const grid = document.getElementById("rdr-books-grid");
    if (!grid) return;

    const isForeignShelf = (typeof activeReaderFolder !== "undefined" && activeReaderFolder === "foreign");

    // Re-render book cards on foreign shelf with filters, or enhance badges on all shelves
    if (isForeignShelf) {
      let books = (state.readerBooks || []).filter(b => b.folderId === "foreign" || b.lang);
      if (foreignFilterLang !== "all") books = books.filter(b => (b.lang || "en") === foreignFilterLang);
      if (foreignFilterLevel !== "all") books = books.filter(b => (b.level || "B1") === foreignFilterLevel);

      const langs = [["all", "Все языки"], ["en", "EN"], ["de", "DE"], ["fr", "FR"], ["es", "ES"], ["it", "IT"]];
      const lvls = ["all", "A1", "A2", "B1", "B2", "C1"];

      const hiddenRecsSet = new Set(Array.isArray(state.hiddenForeignRecs) ? state.hiddenForeignRecs : []);
      const filteredRecs = FOREIGN_BOOK_RECS.filter(r =>
        !hiddenRecsSet.has(r.title) &&
        (foreignFilterLang === "all" || r.lang === foreignFilterLang) &&
        (foreignFilterLevel === "all" || r.level === foreignFilterLevel)
      );

      let htmlOut = `
        <div class="foreign-filter-bar">
          <div class="pill-row" style="margin-bottom:0;">
            ${langs.map(([code, lbl]) => `<button class="seg-pill ${foreignFilterLang === code ? 'active' : ''}" onclick="setForeignFilter('lang','${code}')">${lbl}</button>`).join("")}
          </div>
          <div class="pill-row" style="margin-bottom:0;">
            ${lvls.map(lv => `<button class="seg-pill ${foreignFilterLevel === lv ? 'active' : ''}" onclick="setForeignFilter('level','${lv}')">${lv === 'all' ? 'Все уровни' : lv}</button>`).join("")}
          </div>
        </div>
      `;

      if (!books.length) {
        htmlOut += `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px; margin-bottom:10px;">Пока нет книг под выбранный фильтр. Нажми «+ Загрузить файл» выше — в книгах с этой полки работает перевод по нажатию на слово и озвучка.</div>`;
      } else {
        htmlOut += books.map(b => {
          const pct = typeof calcBookOverallPct === "function" ? calcBookOverallPct(b) : 0;
          const langTag = (b.lang || "en").toUpperCase();
          const lvlTag = b.level || "B1";
          return `
            <div class="sub-card" style="cursor:pointer; margin-bottom:8px;" onclick="openReaderBookDetail(${b.id})">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
                <strong style="font-size:13.5px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(b.title)}</strong>
                <div style="display:flex; gap:4px; flex-shrink:0;">
                  <span class="tag-pill" style="background:var(--accent-btn); color:#fff;">${langTag} · ${lvlTag}</span>
                  <span class="tag-pill">${pct}%</span>
                </div>
              </div>
              <div style="font-size:11px; color:var(--text-muted); margin-bottom:5px;">Глав: ${(b.chapters || []).length} · Тап по слову: перевод и озвучка</div>
              <div class="bar-track" style="height:5px;"><div class="bar-fill" style="width:${pct}%;"></div></div>
            </div>
          `;
        }).join("");
      }

      if (!state.hideForeignRecsBlock) {
        htmlOut += `
          <div class="sub-card" style="margin-top:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; cursor:pointer;" onclick="toggleForeignRecsPanel()">
              <strong style="font-size:12.5px;">Подборка книг по уровням (${filteredRecs.length})</strong>
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-size:11px; color:var(--text-muted);">${showForeignRecs ? 'Свернуть ▲' : 'Показать ▼'}</span>
                <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" title="Скрыть блок рекомендаций" onclick="event.stopPropagation(); toggleHideForeignRecsBlock(true)">✕</button>
              </div>
            </div>
            ${showForeignRecs ? `
              <div style="margin-top:8px;">
                ${filteredRecs.length ? filteredRecs.map(r => `
                  <div class="foreign-rec-card">
                    <div style="min-width:0; flex:1;">
                      <div style="font-weight:700; font-size:12.5px;">${escapeHtml(r.title)}</div>
                      <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(r.author)}</div>
                      <div style="font-size:11px; color:var(--text-muted); margin-top:3px; line-height:1.35;">${escapeHtml(r.desc)}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:5px; flex-shrink:0;">
                      <span class="tag-pill">${r.lang.toUpperCase()} · ${r.level}</span>
                      <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" title="Убрать из списка" onclick="hideForeignRecItem('${escapeHtml(r.title).replace(/'/g, "\\'")}')">✕</button>
                    </div>
                  </div>
                `).join("") : `<div style="font-size:11.5px; color:var(--text-muted);">Нет рекомендаций для этого фильтра.</div>`}
              </div>
            ` : ''}
          </div>
        `;
      } else {
        htmlOut += `
          <div style="text-align:center; margin-top:8px;">
            <button type="button" class="btn btn-ghost btn-pill" style="font-size:11px; color:var(--text-muted);" onclick="toggleHideForeignRecsBlock(false)">Показать подборку книг</button>
          </div>
        `;
      }

      grid.innerHTML = htmlOut;
    }
  };

  // ---------- 4. BOOK LANGUAGE & LEVEL METADATA MODAL ----------
  window.onBlmFolderChange = function() {
    const fSel = document.getElementById("blm-folder");
    const box = document.getElementById("blm-foreign-fields");
    if (fSel && box) {
      box.style.display = fSel.value === "foreign" ? "grid" : "none";
    }
  };

  window.openBookLangMetaModal = function(bookId) {
    ensureReaderCategoryFolders();
    const b = (state.readerBooks || []).find(x => x.id === bookId);
    if (!b) return;
    document.getElementById("blm-book-id").value = b.id;
    document.getElementById("blm-title").value = b.title || "";
    const fSel = document.getElementById("blm-folder");
    fSel.innerHTML = `<option value="unread">Общая полка</option>` +
      state.readerFolders.filter(f => !f.system).map(f => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join("");
    fSel.value = b.folderId || "unread";
    document.getElementById("blm-lang").value = b.lang || "en";
    document.getElementById("blm-level").value = b.level || "B1";
    onBlmFolderChange();
    openModal("modal-book-lang-meta");
  };

  window.saveBookLangMeta = function() {
    const id = parseInt(document.getElementById("blm-book-id").value, 10);
    const b = (state.readerBooks || []).find(x => x.id === id);
    if (!b) return closeModal("modal-book-lang-meta");
    const t = document.getElementById("blm-title").value.trim();
    if (t) b.title = t;
    b.folderId = document.getElementById("blm-folder").value || "unread";
    if (b.folderId === "foreign") {
      b.lang = document.getElementById("blm-lang").value || "en";
      b.level = document.getElementById("blm-level").value || "B1";
    } else {
      delete b.lang;
      delete b.level;
    }
    saveState();
    closeModal("modal-book-lang-meta");
    renderReaderLibrary();
    if (typeof renderReaderBookDetail === "function" && document.getElementById("rdr-screen-book")?.style.display !== "none") {
      renderReaderBookDetail();
    }
    showToast("Параметры книги сохранены");
  };

  // Add "Язык / полка" button on Book Detail screen
  const _origRenderBookDetailV209 = window.renderReaderBookDetail;
  window.renderReaderBookDetail = function() {
    ensureReaderCategoryFolders();
    if (typeof _origRenderBookDetailV209 === "function") _origRenderBookDetailV209();
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (!b) return;
    const metaEl = document.getElementById("rdr-bk-detail-meta");
    if (metaEl && b.folderId === "foreign") {
      const tag = `${(b.lang || "en").toUpperCase()} · ${b.level || "B1"}`;
      if (!metaEl.textContent.includes(tag)) {
        metaEl.textContent += ` · ${tag}`;
      }
    }
    const fSel = document.getElementById("rdr-bk-folder-select");
    if (fSel && !document.getElementById("btn-bk-lang-meta")) {
      const btn = document.createElement("button");
      btn.id = "btn-bk-lang-meta";
      btn.className = "btn btn-ghost btn-pill";
      btn.style.cssText = "font-size:10.5px; padding:3px 8px; margin-left:4px;";
      btn.textContent = "Язык / уровень";
      btn.onclick = () => window.openBookLangMetaModal(activeReaderBookId);
      fSel.parentNode.appendChild(btn);
    }
  };

  // Hook loadBookFile so uploaded books respect current folder & open language/level modal if on foreign shelf
  const _origLoadBookV209 = window.loadBookFile;
  window.loadBookFile = async function(input) {
    ensureReaderCategoryFolders();
    const beforeIds = new Set((state.readerBooks || []).map(b => b.id));
    await _origLoadBookV209(input);
    const added = (state.readerBooks || []).find(b => !beforeIds.has(b.id));
    if (added) {
      const curF = typeof activeReaderFolder !== "undefined" ? activeReaderFolder : "unread";
      if (curF !== "read" && curF !== "unread") {
        added.folderId = curF;
      }
      if (curF === "foreign") {
        added.lang = foreignFilterLang !== "all" ? foreignFilterLang : "en";
        added.level = foreignFilterLevel !== "all" ? foreignFilterLevel : "B1";
        saveState();
        renderReaderLibrary();
        window.openBookLangMetaModal(added.id);
      } else {
        saveState();
        renderReaderLibrary();
      }
    }
  };

  // ---------- 5. BINARY-SEARCH FULL-VIEWPORT PAGINATION + INTERACTIVE FOREIGN WORDS ----------
  function isForeignBook(book) {
    return !!(book && (book.folderId === "foreign" || book.lang));
  }

  function snapToWordBoundary(text, startIdx, idx) {
    if (idx >= text.length) return text.length;
    if (idx <= startIdx + 40) return idx;
    // Step back to nearest whitespace so we never cut a word in half
    let pos = idx;
    while (pos > startIdx + 40 && !/\s/.test(text[pos - 1])) {
      pos--;
    }
    return pos > startIdx + 40 ? pos : idx;
  }

  function renderForeignInteractiveHtml(area, sliceText, fullText, startIdx) {
    // Split into word tokens and non-word delimiters preserving newlines/punctuation
    const parts = sliceText.split(/([A-Za-zÀ-ÖØ-öø-ÿÄÖÜäöüß'-]{2,})/g);
    let offsetInSlice = 0;
    const htmlParts = parts.map(part => {
      const curPos = startIdx + offsetInSlice;
      offsetInSlice += part.length;
      if (/^[A-Za-zÀ-ÖØ-öø-ÿÄÖÜäöüß'-]{2,}$/.test(part)) {
        const cleanW = part.replace(/^['-]+|['-]+$/g, "");
        if (cleanW.length >= 2) {
          return `<span class="rdr-word" data-pos="${curPos}" data-w="${escapeHtml(cleanW)}">${escapeHtml(part)}</span>`;
        }
      }
      return escapeHtml(part);
    });
    area.innerHTML = htmlParts.join("");
  }

  function extractSentenceAround(fullText, pos) {
    if (!fullText) return "";
    let s = pos;
    while (s > 0 && !/[.!?\n]/.test(fullText[s - 1])) s--;
    let e = pos;
    while (e < fullText.length && !/[.!?\n]/.test(fullText[e])) e++;
    if (e < fullText.length && /[.!?]/.test(fullText[e])) e++;
    return fullText.slice(s, e).replace(/\s+/g, " ").trim().slice(0, 320);
  }

  // Exact binary search to fill 95-99% of area.clientHeight cleanly
  window.fitPageSliceToViewport = function(area, text, startIdx) {
    const rem = text.length - startIdx;
    if (rem <= 0) return text.length;
    const maxAvailH = Math.max(120, area.clientHeight);

    // Quick check: does the rest of the chapter fit entirely?
    area.textContent = text.slice(startIdx);
    if (area.scrollHeight <= maxAvailH + 1) {
      return text.length;
    }

    // Binary search for max character count that fits inside maxAvailH
    let lo = 40;
    let hi = Math.min(rem, 4800);
    // Ensure hi actually overflows; if not, expand hi
    area.textContent = text.slice(startIdx, startIdx + hi);
    while (area.scrollHeight <= maxAvailH + 1 && hi < rem) {
      lo = hi;
      hi = Math.min(rem, hi + 2000);
      area.textContent = text.slice(startIdx, startIdx + hi);
    }

    let best = lo;
    for (let iter = 0; iter < 14 && lo <= hi; iter++) {
      const mid = (lo + hi) >> 1;
      area.textContent = text.slice(startIdx, startIdx + mid);
      if (area.scrollHeight <= maxAvailH + 1) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    let endIdx = snapToWordBoundary(text, startIdx, startIdx + best);
    area.textContent = text.slice(startIdx, endIdx);
    // Safety guard if snapping slightly overflowed
    while (area.scrollHeight > maxAvailH + 1 && endIdx > startIdx + 40) {
      endIdx = snapToWordBoundary(text, startIdx, endIdx - 12);
      area.textContent = text.slice(startIdx, endIdx);
    }
    return endIdx;
  };

  // Page history stack so "Назад" returns to exact previous viewport offset
  const _readerPageStack = {};
  function getPageStackKey() {
    return `${activeReaderBookId}_${activeReaderChapterIdx}`;
  }

  const _origNextPageV209 = window.nextReaderPage;
  window.nextReaderPage = function() {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    const ch = b && b.chapters ? b.chapters[activeReaderChapterIdx] : null;
    if (ch && readerFlowMode === "pages") {
      const k = getPageStackKey();
      if (!_readerPageStack[k]) _readerPageStack[k] = [];
      const cur = ch.charOffset || 0;
      if (_readerPageStack[k][_readerPageStack[k].length - 1] !== cur) {
        _readerPageStack[k].push(cur);
      }
    }
    if (typeof _origNextPageV209 === "function") _origNextPageV209();
  };

  window.prevReaderPage = function() {
    if (typeof hideReaderSelectionBar === "function") hideReaderSelectionBar();
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (!b) return;
    const ch = b.chapters[activeReaderChapterIdx];
    if (!ch) return;
    const curOff = ch.charOffset || 0;
    const k = getPageStackKey();
    const stack = _readerPageStack[k];

    if (curOff > 0) {
      if (stack && stack.length) {
        let prev = stack.pop();
        while (prev >= curOff && stack.length) prev = stack.pop();
        ch.charOffset = Math.max(0, prev < curOff ? prev : 0);
      } else {
        // Fallback when stack is empty (e.g. reopened app mid-chapter): step back using last page length
        const step = Math.max(180, window._lastReaderPageSpan || 850);
        const text = ch.text || "";
        ch.charOffset = curOff <= step ? 0 : snapToWordBoundary(text, 0, curOff - step);
      }
      saveState();
      window.renderReaderActiveChapter();
    } else if (activeReaderChapterIdx > 0) {
      activeReaderChapterIdx--;
      b.lastChapterIdx = activeReaderChapterIdx;
      b.chapters[activeReaderChapterIdx].charOffset = 0;
      saveState();
      window.renderReaderActiveChapter();
      showToast(`Глава: ${b.chapters[activeReaderChapterIdx].title}`);
    }
  };

  // Single-pass renderReaderActiveChapter: exact full-height fit + interactive foreign words
  const _origRenderActiveChV209 = window.renderReaderActiveChapter;
  window.renderReaderActiveChapter = function() {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (!b) return;
    const ch = b.chapters[activeReaderChapterIdx];
    if (!ch) return;

    const titleEl = document.getElementById("rdr-active-ch-title");
    if (titleEl) titleEl.textContent = ch.title;
    const area = document.getElementById("reader-text-area");
    if (!area) return;
    const wsBox = document.getElementById("reader-workspace-box");
    if (wsBox) wsBox.classList.toggle("scroll-mode", readerFlowMode === "scroll");
    area.style.fontSize = readerFontSize + "px";

    const text = ch.text || "";
    const totalLen = Math.max(1, text.length);
    const offset = Math.max(0, Math.min(totalLen, ch.charOffset || 0));

    const flowBtn = document.getElementById("btn-reader-flow");
    if (flowBtn) flowBtn.textContent = readerFlowMode === "pages" ? "Страницы" : "Лента";
    const prevBtn = document.getElementById("btn-rdr-prev");
    const nextBtn = document.getElementById("btn-rdr-next");

    let pageEnd = totalLen;
    if (readerFlowMode === "scroll") {
      if (isForeignBook(b) && text.length <= 45000) {
        renderForeignInteractiveHtml(area, text, text, 0);
      } else {
        area.textContent = text;
      }
      if (prevBtn) prevBtn.style.display = "none";
      if (nextBtn) {
        nextBtn.style.display = "inline-flex";
        nextBtn.textContent = activeReaderChapterIdx + 1 < b.chapters.length ? "Следующая глава →" : "Завершить книгу ✓";
      }
      const ratio = offset / totalLen;
      requestAnimationFrame(() => {
        area.scrollTop = Math.max(0, (area.scrollHeight - area.clientHeight) * ratio);
      });
    } else {
      if (prevBtn) prevBtn.style.display = "inline-flex";
      if (nextBtn) {
        nextBtn.style.display = "inline-flex";
        nextBtn.textContent = "Далее →";
      }
      pageEnd = window.fitPageSliceToViewport(area, text, offset);
      window._lastReaderRenderedEnd = pageEnd;
      window._lastReaderPageSpan = Math.max(180, pageEnd - offset);
      const slice = text.slice(offset, pageEnd);
      if (isForeignBook(b)) {
        renderForeignInteractiveHtml(area, slice, text, offset);
      } else {
        area.textContent = slice;
      }
      area.scrollTop = 0;
    }

    const pct = Math.min(100, Math.round(((readerFlowMode === "pages" ? pageEnd : offset) / totalLen) * 100));
    const badge = document.getElementById("reader-pct-badge");
    if (badge) badge.textContent = pct + "%";
    const fsTitle = document.getElementById("rdr-fs-topbar-title");
    if (fsTitle) fsTitle.textContent = `${b.title || "Книга"} · ${ch.title || ""}`;
    const fsPct = document.getElementById("rdr-fs-topbar-pct");
    if (fsPct) fsPct.textContent = pct + "%";
    if (typeof applyActiveReaderTheme === "function") applyActiveReaderTheme();
    if (typeof updateTimeTimerUI === "function") updateTimeTimerUI();
  };

  // Re-fit on window resize / orientation change
  window.addEventListener("resize", () => {
    if (document.getElementById("rdr-screen-read")?.style.display !== "none" && readerFlowMode === "pages") {
      clearTimeout(window._rdrResizeTimer);
      window._rdrResizeTimer = setTimeout(() => window.renderReaderActiveChapter(), 150);
    }
  });

  // ---------- 6. INTERACTIVE WORD TAP HANDLER, TRANSLATION, PHONETICS, TTS & ADD TO VOCAB ----------
  let currentLookup = { word: "", translation: "", phonetic: "", lang: "en", level: "B1", sentence: "", bookTitle: "" };

  function lookupLocalVocab(word, langId) {
    if (!state || !state.languages) return null;
    const lang = state.languages[langId] || state.languages.en;
    if (!lang || !Array.isArray(lang.words)) return null;
    const low = word.toLowerCase();
    // Exact match or stripped plural/past ending match
    const candidates = [low, low.replace(/s$/, ""), low.replace(/es$/, ""), low.replace(/ed$/, ""), low.replace(/ing$/, "")];
    for (const cand of candidates) {
      const hit = lang.words.find(w => (w.f || "").toLowerCase().trim() === cand);
      if (hit) return hit;
    }
    return null;
  }

  const TR_CACHE_KEY = "t2000_tr_cache_v1";
  let _trCache = null;
  function getTrCache() {
    if (_trCache) return _trCache;
    try { _trCache = JSON.parse(localStorage.getItem(TR_CACHE_KEY) || "{}") || {}; } catch (e) { _trCache = {}; }
    return _trCache;
  }
  function saveTrCache(key, val) {
    const c = getTrCache();
    c[key] = val;
    const keys = Object.keys(c);
    if (keys.length > 1500) {
      keys.slice(0, keys.length - 1200).forEach(k => delete c[k]);
    }
    try { localStorage.setItem(TR_CACHE_KEY, JSON.stringify(c)); } catch (e) {}
  }

  async function fetchOnlineTranslation(text, fromLang) {
    const cKey = `tr:${fromLang}:${text.toLowerCase()}`;
    const cached = getTrCache()[cKey];
    if (cached) return cached;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(fromLang)}|ru`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const tr = data && data.responseData && data.responseData.translatedText ? data.responseData.translatedText.trim() : "";
    if (tr) saveTrCache(cKey, tr);
    return tr;
  }

  async function fetchEnglishPhonetic(word) {
    const low = word.toLowerCase();
    const cKey = `ph:en:${low}`;
    const cached = getTrCache()[cKey];
    if (cached) return cached;
    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(low)}`);
      if (!res.ok) return "";
      const arr = await res.json();
      if (!Array.isArray(arr) || !arr[0]) return "";
      let ph = arr[0].phonetic || "";
      if (!ph) {
        const pObj = (arr[0].phonetics || []).find(p => p.text);
        ph = pObj ? pObj.text : "";
      }
      if (ph) saveTrCache(cKey, ph);
      return ph;
    } catch (e) {
      return "";
    }
  }

  async function openWordLookup(word, posInChapter) {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    const ch = b && b.chapters ? b.chapters[activeReaderChapterIdx] : null;
    const langId = (b && b.lang) || "en";
    const lvl = (b && b.level) || "B1";
    const sentence = ch ? extractSentenceAround(ch.text || "", posInChapter) : "";

    currentLookup = { word, translation: "", phonetic: "", lang: langId, level: lvl, sentence, bookTitle: b ? b.title : "" };

    document.getElementById("wl-word-title").textContent = word;
    document.getElementById("wl-lang-badge").textContent = langId.toUpperCase();
    document.getElementById("wl-phonetic").textContent = "";
    document.getElementById("wl-translation").textContent = "Ищу перевод...";
    document.getElementById("wl-source-hint").textContent = "";
    const sBox = document.getElementById("wl-sentence-box");
    if (sBox) sBox.style.display = "none";
    const sBtn = document.getElementById("btn-wl-sentence");
    if (sBtn) sBtn.style.display = sentence ? "inline-flex" : "none";

    openModal("modal-word-lookup");

    // 1. Check built-in local dictionary first (instant, works offline)
    const localHit = lookupLocalVocab(word, langId);
    if (localHit) {
      currentLookup.translation = localHit.b;
      document.getElementById("wl-translation").textContent = localHit.b;
      document.getElementById("wl-source-hint").textContent = `Из встроенного словаря (${localHit.cat || "база"} · ${localHit.lvl || ""})`;
    }

    // 2. Fetch phonetics (for EN) & online translation if not found locally
    if (langId === "en") {
      fetchEnglishPhonetic(word).then(ph => {
        if (ph && currentLookup.word === word) {
          currentLookup.phonetic = ph;
          document.getElementById("wl-phonetic").textContent = ph;
        }
      });
    }

    if (!localHit) {
      try {
        const onlineTr = await fetchOnlineTranslation(word, langId);
        if (currentLookup.word === word) {
          if (onlineTr) {
            currentLookup.translation = onlineTr;
            document.getElementById("wl-translation").textContent = onlineTr;
            document.getElementById("wl-source-hint").textContent = "Онлайн-перевод";
          } else {
            document.getElementById("wl-translation").textContent = "Перевод не найден";
          }
        }
      } catch (e) {
        if (currentLookup.word === word) {
          document.getElementById("wl-translation").textContent = "Нет интернета (слова нет в офлайн-словаре)";
        }
      }
    }
  }

  window.speakLookupWord = function() {
    if (!currentLookup.word || !("speechSynthesis" in window)) {
      return showToast("Озвучка недоступна на этом устройстве");
    }
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(currentLookup.word);
      const ttsMap = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", it: "it-IT" };
      utt.lang = ttsMap[currentLookup.lang] || "en-US";
      utt.rate = 0.92;
      window.speechSynthesis.speak(utt);
    } catch (e) {
      showToast("Не удалось озвучить слово");
    }
  };

  window.translateLookupSentence = async function() {
    if (!currentLookup.sentence) return;
    const sBox = document.getElementById("wl-sentence-box");
    const sOrig = document.getElementById("wl-sentence-orig");
    const sTr = document.getElementById("wl-sentence-trans");
    sBox.style.display = "block";
    sOrig.textContent = currentLookup.sentence;
    sTr.textContent = "Перевожу предложение...";
    try {
      const tr = await fetchOnlineTranslation(currentLookup.sentence, currentLookup.lang);
      sTr.textContent = tr || "Не удалось перевести предложение";
    } catch (e) {
      sTr.textContent = "Нет связи с интернетом для перевода предложения";
    }
  };

  window.addLookupWordToVocab = function() {
    if (!currentLookup.word) return;
    if (!currentLookup.translation) {
      return uiAlert("Дождись перевода слова, прежде чем добавлять его в словарь.");
    }
    const langObj = (state.languages && state.languages[currentLookup.lang]) || (state.languages && state.languages.en);
    if (!langObj) return uiAlert("Языковой модуль не найден.");
    const exists = (langObj.words || []).some(w => (w.f || "").toLowerCase() === currentLookup.word.toLowerCase());
    if (exists) {
      showToast(`Слово «${currentLookup.word}» уже есть в словаре`);
      return;
    }
    const catName = "Из книг";
    langObj.words.unshift({
      id: Date.now(),
      f: currentLookup.word,
      b: currentLookup.translation,
      cat: catName,
      lvl: currentLookup.level || "B1",
      ex: currentLookup.sentence || "",
      img: "",
      status: "NEW",
      exposuresCount: 0,
      stepIndex: 0,
      nextReviewAt: 0,
      lastReviewedAt: 0,
      mistakesCount: 0
    });
    if (Array.isArray(langObj.activeTopics) && !langObj.activeTopics.includes(catName)) {
      langObj.activeTopics.push(catName);
    }
    saveState();
    if (typeof renderWordsWorkspace === "function") renderWordsWorkspace();
    showToast(`«${currentLookup.word}» добавлено в словарь (${langObj.name})`);
  };

  // Delegate tap events on #reader-text-area for .rdr-word
  const rdrArea = document.getElementById("reader-text-area");
  if (rdrArea) {
    rdrArea.addEventListener("click", (e) => {
      const sp = e.target.closest(".rdr-word");
      if (!sp) return;
      const sel = window.getSelection ? window.getSelection().toString().trim() : "";
      if (sel.length > 0 && sel.includes(" ")) return; // Let multi-word text selection work normally
      const w = sp.getAttribute("data-w");
      const pos = parseInt(sp.getAttribute("data-pos") || "0", 10) || 0;
      if (w) {
        sp.classList.add("active-tap");
        setTimeout(() => sp.classList.remove("active-tap"), 220);
        openWordLookup(w, pos);
      }
    });
  }

  ensureReaderCategoryFolders();
})();

// --- Сохранение таймера чтения и синхронизация статуса книг с библиотекой ---
(function() {
  // ---------- 1. PERSISTENT READER TIMER ----------
  function restoreReaderTimerFromState() {
    if (!state) return;
    const savedMin = parseInt(state.readerTimerPresetMin, 10);
    if (!isNaN(savedMin) && savedMin >= 1 && savedMin <= 240) {
      if (typeof readerTimerPresetMin !== "undefined") {
        readerTimerPresetMin = savedMin;
        if (!readerTimerInterval) {
          readerTimerRemSec = savedMin * 60;
        }
      }
      if (typeof updateTimeTimerUI === "function") updateTimeTimerUI();
    }
  }

  const _origSetTimerV210 = window.setCustomReaderTimerMinutes;
  window.setCustomReaderTimerMinutes = async function() {
    if (typeof _origSetTimerV210 === "function") {
      await _origSetTimerV210();
    }
    if (state && typeof readerTimerPresetMin === "number" && readerTimerPresetMin >= 1) {
      state.readerTimerPresetMin = readerTimerPresetMin;
      saveState();
    }
  };

  const _origShowRdrScreenV210 = window.showReaderScreen;
  if (typeof _origShowRdrScreenV210 === "function") {
    window.showReaderScreen = function(screen) {
      if (screen === "read") restoreReaderTimerFromState();
      _origShowRdrScreenV210(screen);
    };
  }
  setTimeout(restoreReaderTimerFromState, 400);


  // ---------- 6. SYNC BOOKS <-> READERBOOKS & STEPSLOG <-> STEPSHISTORY ----------
  const _origToggleBookReadV2103 = window.toggleCurrentBookReadStatus;
  if (typeof _origToggleBookReadV2103 === "function") {
    window.toggleCurrentBookReadStatus = function() {
      _origToggleBookReadV2103();
      const rb = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
      if (rb && Array.isArray(state.books)) {
        const linked = state.books.find(b => b.readerBookId === rb.id || (b.title && b.title.toLowerCase() === (rb.title || "").toLowerCase()));
        if (linked) {
          linked.shelf = rb.isRead ? "read" : "reading";
          saveState();
          if (typeof renderBooks === "function") renderBooks();
        }
      }
    };
  }

  const _origDelReaderBookV2103 = window.deleteCurrentReaderBook;
  if (typeof _origDelReaderBookV2103 === "function") {
    window.deleteCurrentReaderBook = async function() {
      const delId = activeReaderBookId;
      await _origDelReaderBookV2103();
      const stillExists = (state.readerBooks || []).some(x => x.id === delId);
      if (!stillExists && Array.isArray(state.books)) {
        state.books.forEach(b => {
          if (b.readerBookId === delId) delete b.readerBookId;
        });
        saveState();
        if (typeof renderBooks === "function") renderBooks();
      }
    };
  }
})();
