// ==================== 15. EMBEDDED + FULLSCREEN READER (SELECTION -> DICT / BOOK NOTES, CUSTOM TIMER, PASTE TEXT) ====================
let readerPageCharLen = 1350;

function hideReaderFsTopbar() {
  const tb = document.getElementById("rdr-fs-topbar");
  if (tb) tb.classList.remove("show");
}

function toggleReaderFsTopbar() {
  const tb = document.getElementById("rdr-fs-topbar");
  if (tb) tb.classList.toggle("show");
}

function toggleReaderFullscreen() {
  const box = document.getElementById("reader-workspace-box");
  if (!box) return;
  const nowFs = box.classList.toggle("is-fullscreen");
  box.classList.toggle("scroll-mode", readerFlowMode === "scroll");
  hideReaderFsTopbar();
  hideReaderSelectionBar();
  applyActiveReaderTheme();
  if (activeReaderBookId && document.getElementById("rdr-screen-read").style.display !== "none") {
    requestAnimationFrame(() => renderReaderActiveChapter());
  }
}

function showReaderScreen(screen) {
  pauseReaderTimer();
  hideReaderSelectionBar();
  document.getElementById("rdr-screen-library").style.display = screen === "library" ? "block" : "none";
  document.getElementById("rdr-screen-book").style.display = screen === "book" ? "block" : "none";
  document.getElementById("rdr-screen-read").style.display = screen === "read" ? "flex" : "none";
  if (screen === "library") renderReaderLibrary();
  else if (screen === "book") renderReaderBookDetail();
  else if (screen === "read") {
    if (typeof window.restoreReaderTimerFromState === "function") window.restoreReaderTimerFromState();
    renderReaderActiveChapter();
  }
}

async function createReaderFolder() {
  const name = await uiPrompt("Название новой папки в библиотеке:");
  if (!name || !name.trim()) return;
  const id = "f_" + Date.now();
  state.readerFolders.push({ id, name: name.trim(), system: false });
  activeReaderFolder = id;
  saveState(); renderReaderLibrary();
}

function renderReaderLibrary() {
  if (typeof window.ensureReaderCategoryFolders === "function") window.ensureReaderCategoryFolders();
  const pillsBox = document.getElementById("rdr-folder-pills");
  pillsBox.innerHTML = state.readerFolders.map(f => {
    const cnt = f.id === "read"
      ? state.readerBooks.filter(b => b.isRead).length
      : f.id === "unread"
        ? state.readerBooks.filter(b => !b.isRead).length
        : state.readerBooks.filter(b => b.folderId === f.id).length;
    return `<button class="seg-pill ${activeReaderFolder === f.id ? 'active' : ''}" onclick="activeReaderFolder='${f.id}'; renderReaderLibrary();">${escapeHtml(f.name)} (${cnt})</button>`;
  }).join("");

  let books = [];
  if (activeReaderFolder === "read") books = state.readerBooks.filter(b => b.isRead);
  else if (activeReaderFolder === "unread") books = state.readerBooks.filter(b => !b.isRead);
  else books = state.readerBooks.filter(b => b.folderId === activeReaderFolder);

  const grid = document.getElementById("rdr-books-grid");
  if (!books.length) {
    grid.innerHTML = `<div class="sub-card" style="text-align:center; padding:22px; color:var(--text-muted); font-size:12.5px;">На этой полке пока нет книг. Загрузите файл (.fb2, .epub, .docx, .rtf, .txt, .pdf) или вставьте текст из буфера.</div>`;
    return;
  }

  grid.innerHTML = books.map(b => {
    const pct = calcBookOverallPct(b);
    return `
      <div class="sub-card" style="cursor:pointer;" onclick="openReaderBookDetail(${b.id})">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:800; font-size:14px;">${escapeHtml(b.title)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Глав: ${b.chapters.length} · Прочитано: ${pct}% ${b.isRead ? "· ✓ Прочитано" : ""}</div>
          </div>
          <span class="tag-pill">${pct}%</span>
        </div>
        <div class="bar-track" style="margin-top:8px;"><div class="bar-fill" style="width:${pct}%;"></div></div>
      </div>
    `;
  }).join("");
  if (typeof window.enhanceReaderLibraryForeignUI === "function") window.enhanceReaderLibraryForeignUI();
}

function calcBookOverallPct(book) {
  if (!book || !book.chapters || !book.chapters.length) return 0;
  let totalChars = 0, readChars = 0;
  book.chapters.forEach(ch => {
    const len = Math.max(1, (ch.text || "").length);
    totalChars += len;
    readChars += Math.min(len, ch.charOffset || 0);
  });
  return totalChars ? Math.min(100, Math.round((readChars / totalChars) * 100)) : 0;
}

function openReaderBookDetail(bookId) {
  activeReaderBookId = bookId;
  showReaderScreen("book");
}

function renderReaderBookDetail() {
  if (typeof window.ensureReaderCategoryFolders === "function") window.ensureReaderCategoryFolders();
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return showReaderScreen("library");
  const pct = calcBookOverallPct(b);
  document.getElementById("rdr-bk-detail-title").textContent = b.title;
  document.getElementById("rdr-bk-detail-meta").textContent = `Общий прогресс: ${pct}% · Глав: ${b.chapters.length}`;
  document.getElementById("rdr-bk-detail-bar").style.width = pct + "%";
  document.getElementById("btn-bk-toggle-read").textContent = b.isRead ? "В непрочитанное" : "Отметить прочитанным";

  const fSel = document.getElementById("rdr-bk-folder-select");
  fSel.innerHTML = `<option value="unread">Полка: Общая</option>` + state.readerFolders.filter(f => !f.system).map(f => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join("");
  fSel.value = b.folderId || "unread";

  document.getElementById("rdr-ch-cnt").textContent = b.chapters.length;
  document.getElementById("rdr-qt-cnt").textContent = (b.quotes || []).length;

  document.getElementById("rdr-chapters-list").innerHTML = b.chapters.map((ch, idx) => {
    const len = Math.max(1, (ch.text || "").length);
    const chPct = Math.min(100, Math.round(((ch.charOffset || 0) / len) * 100));
    return `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:pointer;" onclick="openReaderChapter(${idx})">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700; font-size:13px;">${escapeHtml(ch.title)}</div>
          <div class="bar-track" style="height:5px; margin:4px 0 0;"><div class="bar-fill" style="width:${chPct}%;"></div></div>
        </div>
        <span class="tag-pill ${chPct === 100 ? 'tag-green' : ''}">${chPct}%</span>
      </div>
    `;
  }).join("");

  renderBookQuotes(b);
  switchBookDetailSub(activeBookDetailSub);
  if (typeof window.enhanceReaderBookDetailForeignUI === "function") window.enhanceReaderBookDetailForeignUI();
}

function switchBookDetailSub(sub) {
  activeBookDetailSub = sub;
  document.getElementById("rdr-tab-chapters").classList.toggle("active", sub === "chapters");
  document.getElementById("rdr-tab-quotes").classList.toggle("active", sub === "quotes");
  document.getElementById("rdr-chapters-list").style.display = sub === "chapters" ? "block" : "none";
  document.getElementById("rdr-book-quotes-list").style.display = sub === "quotes" ? "block" : "none";
}

function toggleCurrentBookReadStatus() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  b.isRead = !b.isRead;
  if (b.isRead) {
    b.chapters.forEach(ch => { ch.charOffset = (ch.text || "").length; });
  }
  if (Array.isArray(state.books)) {
    const linked = state.books.find(x => x.readerBookId === b.id || (x.title && x.title.toLowerCase() === (b.title || "").toLowerCase()));
    if (linked) {
      linked.shelf = b.isRead ? "read" : "reading";
      if (typeof renderBooks === "function") renderBooks();
    }
  }
  saveState(); renderReaderBookDetail();
}

function moveCurrentBookFolder(folderId) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  b.folderId = folderId;
  saveState();
  showToast("Книга перемещена в папку");
}

async function deleteCurrentReaderBook() {
  if (!await uiConfirm("Удалить книгу из читалки?")) return;
  const delId = activeReaderBookId;
  state.readerBooks = state.readerBooks.filter(x => x.id !== delId);
  if (Array.isArray(state.books)) {
    state.books.forEach(b => { if (b.readerBookId === delId) delete b.readerBookId; });
    if (typeof renderBooks === "function") renderBooks();
  }
  saveState(); showReaderScreen("library");
}

function continueReadingCurrentBook() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  openReaderChapter(b.lastChapterIdx || 0);
}

function openReaderChapter(chIdx) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b || !b.chapters[chIdx]) return;
  activeReaderChapterIdx = chIdx;
  b.lastChapterIdx = chIdx;
  saveState();
  showReaderScreen("read");
}

function computeDynamicReaderPageLen() {
  const area = document.getElementById("reader-text-area");
  if (!area) return 900;
  const cs = getComputedStyle(area);
  const padX = (parseFloat(cs.paddingLeft) || 16) + (parseFloat(cs.paddingRight) || 16);
  const padY = (parseFloat(cs.paddingTop) || 16) + (parseFloat(cs.paddingBottom) || 16);
  const w = Math.max(220, area.clientWidth - padX);
  const h = Math.max(180, area.clientHeight - padY);
  const lineH = readerFontSize * 1.72;
  const lines = Math.max(5, Math.floor(h / lineH) - 1);
  const avgCharW = readerFontSize * 0.62;
  const charsPerLine = Math.max(20, Math.floor(w / avgCharW));
  return Math.max(260, Math.min(2200, Math.floor(lines * charsPerLine * 0.78)));
}

function fitPageSliceToViewport(area, text, startIdx, initialEnd) {
  let endIdx = initialEnd;
  area.textContent = text.slice(startIdx, endIdx);
  let guard = 0;
  while (area.scrollHeight > area.clientHeight + 2 && endIdx - startIdx > 120 && guard < 18) {
    const ratio = Math.max(0.55, (area.clientHeight - 6) / Math.max(1, area.scrollHeight));
    const targetLen = Math.max(100, Math.floor((endIdx - startIdx) * ratio * 0.95));
    endIdx = findCleanPageEnd(text, startIdx, targetLen);
    if (endIdx <= startIdx) endIdx = startIdx + 100;
    area.textContent = text.slice(startIdx, endIdx);
    guard++;
  }
  return endIdx;
}

function findCleanPageEnd(text, startIdx, maxChars) {
  if (startIdx + maxChars >= text.length) return text.length;
  const hardEnd = startIdx + maxChars;
  const slice = text.slice(startIdx, hardEnd);
  const lastPara = slice.lastIndexOf("\n\n");
  if (lastPara > maxChars * 0.55) return startIdx + lastPara + 2;
  const lastSpace = slice.lastIndexOf(" ");
  if (lastSpace > maxChars * 0.45) return startIdx + lastSpace + 1;
  return hardEnd;
}

function renderReaderActiveChapter() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  if (!ch) return;

  document.getElementById("rdr-active-ch-title").textContent = ch.title;
  const area = document.getElementById("reader-text-area");
  const wsBox = document.getElementById("reader-workspace-box");
  if (wsBox) wsBox.classList.toggle("scroll-mode", readerFlowMode === "scroll");
  area.style.fontSize = readerFontSize + "px";
  const text = ch.text || "";
  const totalLen = Math.max(1, text.length);
  const offset = Math.max(0, Math.min(totalLen, ch.charOffset || 0));

  document.getElementById("btn-reader-flow").textContent = readerFlowMode === "pages" ? "Страницы" : "Лента";
  const prevBtn = document.getElementById("btn-rdr-prev");
  const nextBtn = document.getElementById("btn-rdr-next");

  let pageEnd = totalLen;
  if (readerFlowMode === "scroll") {
    area.textContent = text;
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
    readerPageCharLen = computeDynamicReaderPageLen();
    pageEnd = findCleanPageEnd(text, offset, readerPageCharLen);
    pageEnd = fitPageSliceToViewport(area, text, offset, pageEnd);
    window._lastReaderRenderedEnd = pageEnd;
    area.scrollTop = 0;
  }

  const pct = Math.min(100, Math.round(((readerFlowMode === "pages" ? pageEnd : offset) / totalLen) * 100));
  document.getElementById("reader-pct-badge").textContent = pct + "%";
  updateTimeTimerUI();
}

function toggleReaderFlowMode() {
  readerFlowMode = readerFlowMode === "pages" ? "scroll" : "pages";
  renderReaderActiveChapter();
}

function handleReaderScroll() {
  if (readerFlowMode !== "scroll") return;
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  const area = document.getElementById("reader-text-area");
  const maxScroll = Math.max(1, area.scrollHeight - area.clientHeight);
  const ratio = Math.min(1, Math.max(0, area.scrollTop / maxScroll));
  ch.charOffset = Math.round((ch.text || "").length * ratio);
  if (ratio > 0.96) ch.charOffset = (ch.text || "").length;
  const pct = Math.round(ratio * 100);
  document.getElementById("reader-pct-badge").textContent = pct + "%";
  clearTimeout(window._rdrScrollSave);
  window._rdrScrollSave = setTimeout(() => saveState(), 600);
}

let _rdrJustSwipedUntil = 0;
let _rdrSwipeStartX = 0;
let _rdrSwipeStartY = 0;
let _rdrSwipeStartT = 0;
let _rdrSelDebounce = null;

function isSelectionInsideReader() {
  const area = document.getElementById("reader-text-area");
  if (!area || !window.getSelection) return false;
  const s = window.getSelection();
  if (!s || s.rangeCount === 0 || !s.toString().trim()) return false;
  const anchor = s.anchorNode;
  return !!(anchor && (area === anchor || area.contains(anchor)));
}

function checkReaderTextSelection() {
  const bar = document.getElementById("reader-selection-bar");
  if (!bar) return;
  if (isSelectionInsideReader()) {
    const sel = window.getSelection().toString().trim();
    if (sel && sel.length > 0) {
      lastSelectedReaderText = sel;
      const prev = document.getElementById("rdr-sel-preview");
      if (prev) prev.textContent = `«${sel.slice(0, 42)}${sel.length > 42 ? "…" : ""}»`;
      hideReaderFsTopbar();
      bar.classList.add("show");
      return;
    }
  }
  bar.classList.remove("show");
}

function hideReaderSelectionBar() {
  const bar = document.getElementById("reader-selection-bar");
  if (bar) bar.classList.remove("show");
}

function animateReaderCardSlide(dir) {
  const area = document.getElementById("reader-text-area");
  if (!area || readerFlowMode !== "pages") return;
  area.classList.remove("rdr-slide-next", "rdr-slide-prev");
  void area.offsetWidth;
  area.classList.add(dir === "prev" ? "rdr-slide-prev" : "rdr-slide-next");
}

function handleReaderTap(e) {
  if (Date.now() < _rdrJustSwipedUntil) return;
  if (e && e.target && e.target.closest && e.target.closest(".rdr-word")) return;
  checkReaderTextSelection();
  const sel = window.getSelection ? window.getSelection().toString() : "";
  if (sel && sel.trim().length > 0) return;

  const rect = e.currentTarget.getBoundingClientRect();
  const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
  const wsBox = document.getElementById("reader-workspace-box");
  const isFs = !!(wsBox && wsBox.classList.contains("is-fullscreen"));

  if (isFs && relX >= 0.25 && relX <= 0.75) {
    toggleReaderFsTopbar();
    return;
  }

  if (readerFlowMode !== "pages") return;
  hideReaderFsTopbar();
  if (relX < 0.25) {
    prevReaderPage();
    animateReaderCardSlide("prev");
  } else if (relX > 0.75) {
    nextReaderPage();
    animateReaderCardSlide("next");
  }
}

(function bindReaderGesturesAndSelection() {
  function attach() {
    const area = document.getElementById("reader-text-area");
    if (!area || area.dataset.gesturesBound) return;
    area.dataset.gesturesBound = "1";

    let dragging = false;
    let lockedHoriz = false;

    area.addEventListener("touchstart", (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      _rdrSwipeStartX = e.touches[0].clientX;
      _rdrSwipeStartY = e.touches[0].clientY;
      _rdrSwipeStartT = Date.now();
      dragging = true;
      lockedHoriz = false;
      area.style.transition = "";
    }, { passive: true });

    area.addEventListener("touchmove", (e) => {
      if (!dragging || readerFlowMode !== "pages" || !e.touches || e.touches.length !== 1) return;
      const sel = window.getSelection ? window.getSelection().toString().trim() : "";
      if (sel) {
        dragging = false;
        area.style.transform = "";
        return;
      }
      const dx = e.touches[0].clientX - _rdrSwipeStartX;
      const dy = e.touches[0].clientY - _rdrSwipeStartY;
      if (!lockedHoriz) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          lockedHoriz = true;
        } else if (Math.abs(dy) > 14) {
          dragging = false;
          return;
        }
      }
      if (lockedHoriz) {
        const clamped = Math.max(-72, Math.min(72, dx * 0.45));
        area.style.transform = `translateX(${clamped}px)`;
      }
    }, { passive: true });

    area.addEventListener("touchend", (e) => {
      const wasLocked = lockedHoriz;
      dragging = false;
      lockedHoriz = false;
      if (!e.changedTouches || !e.changedTouches.length) {
        area.style.transform = "";
        return;
      }
      const dx = e.changedTouches[0].clientX - _rdrSwipeStartX;
      const dy = e.changedTouches[0].clientY - _rdrSwipeStartY;
      const dt = Date.now() - _rdrSwipeStartT;
      const sel = window.getSelection ? window.getSelection().toString().trim() : "";
      if (sel) {
        area.style.transform = "";
        setTimeout(checkReaderTextSelection, 120);
        return;
      }
      if (readerFlowMode === "pages" && dt < 750 && Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        _rdrJustSwipedUntil = Date.now() + 320;
        area.style.transform = "";
        hideReaderFsTopbar();
        if (dx < 0) {
          nextReaderPage();
          animateReaderCardSlide("next");
        } else {
          prevReaderPage();
          animateReaderCardSlide("prev");
        }
      } else if (wasLocked) {
        area.style.transition = "transform 0.14s ease-out";
        area.style.transform = "translateX(0)";
        setTimeout(() => { area.style.transition = ""; area.style.transform = ""; }, 150);
      }
    }, { passive: true });

    document.addEventListener("selectionchange", () => {
      clearTimeout(_rdrSelDebounce);
      _rdrSelDebounce = setTimeout(checkReaderTextSelection, 140);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attach);
  } else {
    setTimeout(attach, 100);
  }
})();

function nextReaderPage() {
  if (typeof window.pushReaderPageStack === "function") window.pushReaderPageStack();
  hideReaderSelectionBar();
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  const text = ch.text || "";
  const len = text.length;
  const curOff = ch.charOffset || 0;

  if (readerFlowMode === "scroll") {
    ch.charOffset = len;
    if (activeReaderChapterIdx + 1 < b.chapters.length) {
      activeReaderChapterIdx++;
      b.lastChapterIdx = activeReaderChapterIdx;
      b.chapters[activeReaderChapterIdx].charOffset = 0;
      saveState(); renderReaderActiveChapter();
      showToast(`Глава: ${b.chapters[activeReaderChapterIdx].title}`);
    } else {
      b.isRead = true;
      saveState(); renderReaderActiveChapter();
      showToast("Книга прочитана до конца!");
    }
    return;
  }

  readerPageCharLen = computeDynamicReaderPageLen();
  const nextOff = (window._lastReaderRenderedEnd && window._lastReaderRenderedEnd > curOff)
    ? window._lastReaderRenderedEnd
    : findCleanPageEnd(text, curOff, readerPageCharLen);
  if (nextOff < len) {
    ch.charOffset = nextOff;
    saveState(); renderReaderActiveChapter();
  } else {
    ch.charOffset = len;
    if (activeReaderChapterIdx + 1 < b.chapters.length) {
      activeReaderChapterIdx++;
      b.lastChapterIdx = activeReaderChapterIdx;
      b.chapters[activeReaderChapterIdx].charOffset = 0;
      saveState(); renderReaderActiveChapter();
      showToast(`Глава: ${b.chapters[activeReaderChapterIdx].title}`);
    } else {
      b.isRead = true;
      saveState(); renderReaderActiveChapter();
      showToast("Книга прочитана до конца!");
    }
  }
}

function prevReaderPage() {
  hideReaderSelectionBar();
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const ch = b.chapters[activeReaderChapterIdx];
  const text = ch.text || "";
  const curOff = ch.charOffset || 0;
  readerPageCharLen = computeDynamicReaderPageLen();
  if (curOff > 0) {
    let prevOff = 0;
    let scan = 0;
    while (scan < curOff) {
      const endP = findCleanPageEnd(text, scan, readerPageCharLen);
      if (endP >= curOff) break;
      prevOff = endP;
      scan = endP;
    }
    ch.charOffset = prevOff;
    saveState(); renderReaderActiveChapter();
  } else if (activeReaderChapterIdx > 0) {
    activeReaderChapterIdx--;
    b.lastChapterIdx = activeReaderChapterIdx;
    const prevCh = b.chapters[activeReaderChapterIdx];
    const pText = prevCh.text || "";
    let lastStart = 0;
    let sc = 0;
    while (sc < pText.length) {
      const ep = findCleanPageEnd(pText, sc, readerPageCharLen);
      if (ep >= pText.length) break;
      lastStart = ep;
      sc = ep;
    }
    prevCh.charOffset = lastStart;
    saveState(); renderReaderActiveChapter();
  }
}

function changeReaderFont(delta) {
  readerFontSize = Math.max(12, Math.min(24, readerFontSize + delta));
  renderReaderActiveChapter();
}

const READER_PAPER_CLASSES = [
  "reader-paper-theme", "reader-paper-white", "reader-paper-paper",
  "reader-paper-sepia", "reader-paper-darkgray", "reader-paper-oled", "reader-paper-custom"
];

function ensureReaderPrefs() {
  if (!state.readerPrefs) {
    state.readerPrefs = { globalTheme: "theme", applyAll: true, customBg: "#faf5e8", customText: "#2c241b" };
  }
  return state.readerPrefs;
}

function getActiveReaderThemeId() {
  const prefs = ensureReaderPrefs();
  if (prefs.applyAll) return prefs.globalTheme || "theme";
  const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
  return (b && b.readerTheme) || prefs.globalTheme || "theme";
}

function applyActiveReaderTheme() {
  const prefs = ensureReaderPrefs();
  const style = getActiveReaderThemeId();
  const root = document.documentElement;
  root.style.setProperty("--rdr-custom-bg", prefs.customBg || "#faf5e8");
  root.style.setProperty("--rdr-custom-text", prefs.customText || "#2c241b");

  const area = document.getElementById("reader-text-area");
  const wsBox = document.getElementById("reader-workspace-box");
  if (area) {
    area.classList.remove(...READER_PAPER_CLASSES);
    area.classList.add("reader-paper-" + style);
  }
  if (wsBox) {
    wsBox.classList.remove(...READER_PAPER_CLASSES);
    if (wsBox.classList.contains("is-fullscreen")) {
      wsBox.classList.add("reader-paper-" + style);
    }
  }
  document.querySelectorAll("#rdr-theme-grid .rdr-theme-swatch").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.rdrTheme === style);
  });
}

function openReaderThemeModal() {
  const prefs = ensureReaderPrefs();
  const chk = document.getElementById("rdr-theme-apply-all");
  if (chk) chk.checked = !!prefs.applyAll;
  const bgInp = document.getElementById("rdr-custom-bg");
  const txInp = document.getElementById("rdr-custom-text");
  if (bgInp) bgInp.value = prefs.customBg || "#faf5e8";
  if (txInp) txInp.value = prefs.customText || "#2c241b";
  applyActiveReaderTheme();
  openModal("modal-reader-theme");
}

function setReaderPaper(style) {
  const prefs = ensureReaderPrefs();
  if (prefs.applyAll) {
    prefs.globalTheme = style;
    (state.readerBooks || []).forEach(b => { b.readerTheme = style; });
  } else {
    const b = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
    if (b) b.readerTheme = style;
    else prefs.globalTheme = style;
  }
  saveState();
  applyActiveReaderTheme();
}

function applyCustomReaderColors() {
  const prefs = ensureReaderPrefs();
  const bgInp = document.getElementById("rdr-custom-bg");
  const txInp = document.getElementById("rdr-custom-text");
  if (bgInp) prefs.customBg = bgInp.value;
  if (txInp) prefs.customText = txInp.value;
  setReaderPaper("custom");
}

function toggleReaderThemeApplyAll(on) {
  const prefs = ensureReaderPrefs();
  const curStyle = getActiveReaderThemeId();
  prefs.applyAll = !!on;
  if (prefs.applyAll) {
    prefs.globalTheme = curStyle;
    (state.readerBooks || []).forEach(b => { b.readerTheme = curStyle; });
  }
  saveState();
  applyActiveReaderTheme();
  showToast(prefs.applyAll ? "Тема применена ко всем книгам" : "Тема сохраняется для каждой книги отдельно");
}

// Custom Time-Timer (click numbers to input any minutes)
async function setCustomReaderTimerMinutes() {
  pauseReaderTimer();
  const val = await uiPrompt("На сколько минут поставить таймер чтения?", readerTimerPresetMin);
  if (val === null) return;
  const mins = parseInt(val);
  if (isNaN(mins) || mins < 1 || mins > 240) return uiAlert("Введите число от 1 до 240 минут.");
  readerTimerPresetMin = mins;
  readerTimerRemSec = mins * 60;
  if (state) { state.readerTimerPresetMin = mins; saveState(); }
  updateTimeTimerUI();
}

function updateTimeTimerUI() {
  const m = String(Math.floor(readerTimerRemSec / 60)).padStart(2, "0");
  const s = String(readerTimerRemSec % 60).padStart(2, "0");
  document.getElementById("tt-time-display").textContent = `${m}:${s}`;
  const totalSec = Math.max(1, readerTimerPresetMin * 60);
  const ratio = Math.max(0, Math.min(1, readerTimerRemSec / totalSec));
  document.getElementById("tt-ring-fg").style.strokeDashoffset = 125.66 * (1 - ratio);
  document.getElementById("btn-reader-timer").textContent = readerTimerInterval ? "⏸ Пауза" : "▶ Старт";
  document.getElementById("tt-status-lbl").textContent = readerTimerInterval ? "Идёт чтение (нажмитете на время для изменения)" : `Таймер: ${readerTimerPresetMin} мин (нажмите на цифры)`;
}

function toggleReaderManualTimer() {
  if (readerTimerInterval) {
    pauseReaderTimer();
    return;
  }
  requestPhoneNotifications();
  readerTimerInterval = setInterval(() => {
    if (readerTimerRemSec > 0) {
      readerTimerRemSec--;
      updateTimeTimerUI();
    } else {
      pauseReaderTimer();
      readerTimerRemSec = readerTimerPresetMin * 60;
      updateTimeTimerUI();
      const msg = `⏱ Таймер чтения (${readerTimerPresetMin} мин.) завершён!`;
      haptic(60);
      if ("Notification" in window && Notification.permission === "granted") {
        try { new Notification("Система баллов", { body: msg }); } catch (e) {}
      }
      earnAction(3, `Чтение (${readerTimerPresetMin} мин.)`, { habitId: 304 });
      showToast(msg);
      summonButler(msg);
    }
  }, 1000);
  updateTimeTimerUI();
}

function pauseReaderTimer() {
  if (readerTimerInterval) {
    clearInterval(readerTimerInterval);
    readerTimerInterval = null;
  }
  const btn = document.getElementById("btn-reader-timer");
  if (btn) updateTimeTimerUI();
}

document.addEventListener("visibilitychange", () => { if (document.hidden) pauseReaderTimer(); });
window.addEventListener("blur", () => pauseReaderTimer());

// Book Quotes & Inline Dictionary from Selection
function openBookQuoteModal(useSelection = true) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const sel = useSelection ? ((window.getSelection ? window.getSelection().toString().trim() : "") || lastSelectedReaderText) : "";
  document.getElementById("bq-quote-text").value = sel;
  document.getElementById("bq-note-text").value = "";
  hideReaderSelectionBar();
  openModal("modal-book-quote");
}

function commitBookQuote() {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  const qText = document.getElementById("bq-quote-text").value.trim();
  const noteText = document.getElementById("bq-note-text").value.trim();
  if (!qText && !noteText) return uiAlert("Добавьтете цитату или текст заметки.");
  if (!b.quotes) b.quotes = [];
  b.quotes.unshift({
    text: qText,
    note: noteText,
    chapter: b.chapters[activeReaderChapterIdx]?.title || "",
    date: todayStr()
  });
  saveState();
  closeModal("modal-book-quote");
  if (window.getSelection) { try { window.getSelection().removeAllRanges(); } catch (e) {} }
  showToast("Сохранено в заметки по книге");
}

function renderBookQuotes(book) {
  const box = document.getElementById("rdr-book-quotes-list");
  const list = book.quotes || [];
  if (!list.length) {
    box.innerHTML = `<div class="sub-card" style="font-size:12px; color:var(--text-muted); text-align:center;">Выделите слово или абзац во время чтения и нажмите «❝ В заметки», чтобы собрать конспект книги.</div>`;
    return;
  }
  box.innerHTML = list.map((q, idx) => `
    <div class="sub-card">
      ${q.text ? `<div style="font-size:12.5px; font-style:italic; line-height:1.45;">«${escapeHtml(q.text)}»</div>` : ""}
      ${q.note ? `<div style="font-size:12px; color:var(--accent-soft); margin-top:4px;">Заметка: ${escapeHtml(q.note)}</div>` : ""}
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:6px;">
        <span style="font-size:10px; color:var(--text-muted);">${escapeHtml(q.chapter)} · ${q.date || ""}</span>
        <div style="display:flex; gap:5px;">
          <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10px;" onclick="sendBookQuoteToOrientirs(${idx})">В ориентиры</button>
          <button class="mini-icon" onclick="deleteBookQuote(${idx})">✕</button>
        </div>
      </div>
    </div>
  `).join("");
}

function sendBookQuoteToOrientirs(idx) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b || !b.quotes[idx]) return;
  const q = b.quotes[idx];
  if (state.orientirs.length) {
    state.orientirs[0].items.push(`«${q.text || q.note}» (${b.title})`);
    saveState();
    showToast("Добавлено в первый блок Ориентиров");
  }
}

function deleteBookQuote(idx) {
  const b = state.readerBooks.find(x => x.id === activeReaderBookId);
  if (!b) return;
  b.quotes.splice(idx, 1);
  saveState(); renderBookQuotes(b);
  document.getElementById("rdr-qt-cnt").textContent = b.quotes.length;
}

let _ildLastSuggestion = "";

function populateInlineDictTargets(word) {
  const sel = document.getElementById("ild-target-dict");
  if (!sel) return;
  const isCyr = /[а-яё]/i.test(word || "");
  const book = (state.readerBooks || []).find(x => x.id === activeReaderBookId);
  const bookLang = (book && book.bookLang && state.languages && state.languages[book.bookLang]) ? book.bookLang : "en";
  const defaultTarget = isCyr ? "ru" : bookLang;

  let opts = `<option value="ru"${defaultTarget === "ru" ? " selected" : ""}>Русский словарь терминов</option>`;
  Object.values(state.languages || {}).forEach(lang => {
    if (lang.enabled !== false) {
      opts += `<option value="${escapeAttr(lang.id)}"${defaultTarget === lang.id ? " selected" : ""}>${escapeHtml(lang.name)}</option>`;
    }
  });
  sel.innerHTML = opts;
}

function setInlineSuggestionUI(text, sourceLabel) {
  const wrap = document.getElementById("ild-suggestion-wrap");
  const card = document.getElementById("ild-suggestion-card");
  const lbl = document.getElementById("ild-suggestion-label");
  _ildLastSuggestion = text || "";
  if (!wrap || !card) return;
  if (text) {
    if (lbl) lbl.textContent = sourceLabel ? `${sourceLabel} — нажмитете, чтобы подставить` : "Найденный вариант — нажмитете, чтобы подставить";
    card.textContent = text;
    wrap.style.display = "block";
  } else {
    wrap.style.display = "none";
  }
}

function acceptInlineSuggestion() {
  if (!_ildLastSuggestion) return;
  const defEl = document.getElementById("ild-def");
  if (defEl) defEl.value = _ildLastSuggestion;
}

function openInlineDictPopup(useSelection = true) {
  const sel = useSelection ? ((window.getSelection ? window.getSelection().toString().trim() : "") || lastSelectedReaderText) : "";
  document.getElementById("ild-word").value = sel;
  document.getElementById("ild-def").value = "";
  setInlineSuggestionUI("", "");
  populateInlineDictTargets(sel);
  hideReaderSelectionBar();
  openModal("modal-inline-dict");
  if (sel) lookupInlineWord();
}

function cleanLookupWord(raw) {
  return String(raw || "").trim().replace(/^[\s.,!?;:«»"'\(\)\[\]—–-]+|[\s.,!?;:«»"'\(\)\[\]—–-]+$/g, "");
}

function extractWiktionaryMeaning(rawText) {
  if (!rawText) return "";
  const txt = String(rawText).replace(/\r\n/g, "\n");
  const m = txt.match(/===\s*Значение\s*===([\s\S]*?)(?:\n===|\n==|$)/i);
  const block = m ? m[1] : txt;
  const lines = block.split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("=") && !l.startsWith("◆"));
  const cleaned = lines.slice(0, 3).join(" ").replace(/\[[^\]]*\]/g, "").replace(/\s{2,}/g, " ").trim();
  return cleaned.slice(0, 420);
}

async function fetchRussianWordDefinition(rawWord) {
  const clean = cleanLookupWord(rawWord);
  if (!clean) return null;
  const low = clean.toLowerCase();
  const cap = clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();

  // 1. Wiktionary Action API (CORS-friendly with origin=*, handles redirects & extracts Значение)
  try {
    const r = await fetch(`https://ru.wiktionary.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&titles=${encodeURIComponent(low)}&format=json&origin=*`);
    if (r.ok) {
      const d = await r.json();
      const pages = d && d.query && d.query.pages ? Object.values(d.query.pages) : [];
      const ext = pages[0] && pages[0].extract ? extractWiktionaryMeaning(pages[0].extract) : "";
      if (ext && ext.length > 8) return { text: ext, source: "Викисловарь" };
    }
  } catch (e) {}

  // 2. Wikipedia REST summary (exact capitalized title)
  try {
    const r = await fetch(`https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cap)}`);
    if (r.ok) {
      const d = await r.json();
      if (d && d.extract && d.extract.trim() && d.type !== "disambiguation") {
        return { text: d.extract.trim(), source: "Википедия" };
      }
    }
  } catch (e) {}

  // 3. Wikipedia Opensearch fallback (handles inflected / imprecise queries)
  try {
    const r = await fetch(`https://ru.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(clean)}&limit=1&format=json&origin=*`);
    if (r.ok) {
      const d = await r.json();
      const matchedTitle = Array.isArray(d) && Array.isArray(d[1]) && d[1][0];
      if (matchedTitle) {
        const r2 = await fetch(`https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(matchedTitle)}`);
        if (r2.ok) {
          const d2 = await r2.json();
          if (d2 && d2.extract && d2.extract.trim()) {
            return { text: d2.extract.trim(), source: "Википедия" };
          }
        }
      }
    }
  } catch (e) {}

  return null;
}

async function lookupInlineWord() {
  const inp = document.getElementById("ild-word");
  const w = cleanLookupWord(inp ? inp.value : "");
  if (!w) return showToast("Введите слово для поиска");
  const btn = document.getElementById("btn-ild-lookup");
  if (btn) { btn.disabled = true; btn.textContent = "Поиск..."; }
  setInlineSuggestionUI("", "");
  let found = "";
  let src = "";
  try {
    const isCyr = /[а-яё]/i.test(w);
    if (isCyr) {
      const res = await fetchRussianWordDefinition(w);
      if (res) { found = res.text; src = res.source; }
    } else {
      const targetEl = document.getElementById("ild-target-dict");
      const langCode = (targetEl && targetEl.value && targetEl.value !== "ru" && targetEl.value.length <= 3) ? targetEl.value : "en";
      try {
        const rTr = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(w)}&langpair=${encodeURIComponent(langCode)}|ru`);
        if (rTr.ok) {
          const dTr = await rTr.json();
          const tr = dTr && dTr.responseData && dTr.responseData.translatedText ? String(dTr.responseData.translatedText).trim() : "";
          if (tr && tr.toLowerCase() !== w.toLowerCase()) {
            found = tr;
            src = "Перевод";
          }
        }
      } catch (e) {}
      if (!found && langCode === "en") {
        try {
          const rDict = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w.toLowerCase())}`);
          if (rDict.ok) {
            const dDict = await rDict.json();
            const def = Array.isArray(dDict) && dDict[0]?.meanings?.[0]?.definitions?.[0]?.definition;
            if (def) {
              found = def;
              src = "Словарь EN";
            }
          }
        } catch (e) {}
      }
      if (!found) {
        try {
          const rWiki = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w)}`);
          if (rWiki.ok) {
            const dWiki = await rWiki.json();
            if (dWiki && dWiki.extract && dWiki.extract.trim()) {
              found = dWiki.extract.trim();
              src = "Wikipedia";
            }
          }
        } catch (e) {}
      }
    }
    if (found) {
      setInlineSuggestionUI(found, src);
    } else {
      showToast("Определение не найдено — введите значение вручную");
    }
  } catch (e) {
    showToast("Нет связи со словарём — введите значение вручную");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "Найти"; }
  }
}

function saveInlineWordAndReturn() {
  const w = document.getElementById("ild-word").value.trim();
  let d = document.getElementById("ild-def").value.trim();
  if (!d && _ildLastSuggestion) d = _ildLastSuggestion;
  if (!w || !d) return uiAlert("Заполните слово и значение или перевод.");
  const target = (document.getElementById("ild-target-dict")?.value) || (/[а-яё]/i.test(w) ? "ru" : "en");
  if (target === "ru") {
    if (!Array.isArray(state.ruVocab)) state.ruVocab = [];
    state.ruVocab.unshift({ id: Date.now(), w, d });
  } else {
    const langObj = (state.languages && state.languages[target]) || state.languages.en;
    if (langObj) {
      if (!Array.isArray(langObj.words)) langObj.words = [];
      langObj.words.unshift({
        id: Date.now(), f: w, b: d, cat: "Из книг", lvl: "B2",
        ex: "", img: "", status: "NEW", exposuresCount: 0, stepIndex: 0,
        nextReviewAt: 0, lastReviewedAt: 0, mistakesCount: 0
      });
    }
  }
  saveState();
  closeModal("modal-inline-dict");
  if (window.getSelection) { try { window.getSelection().removeAllRanges(); } catch (e) {} }
  showToast("Сохранено в словарь");
}

function openPasteBookModal() {
  document.getElementById("pb-title").value = "";
  document.getElementById("pb-text").value = "";
  openModal("modal-paste-book");
}

function savePastedBook() {
  const title = document.getElementById("pb-title").value.trim() || "Заметка / статья";
  const text = document.getElementById("pb-text").value.trim();
  if (!text) return uiAlert("Вставьте текст.");
  const chapters = splitPlainTextToChapters(text);
  const newBook = {
    id: Date.now(), title, folderId: activeReaderFolder === "read" ? "unread" : activeReaderFolder,
    isRead: false, lastChapterIdx: 0, chapters, quotes: []
  };
  state.readerBooks.unshift(newBook);
  saveState(); closeModal("modal-paste-book");
  openReaderBookDetail(newBook.id);
  showToast(`Добавлено в читалку (${chapters.length} гл.)`);
}

// Multi-Format Book Parser (FB2, FB2.ZIP, EPUB, DOCX, RTF, PDF, TXT, HTML)
async function extractZipEntries(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const entries = [];
  let offset = 0;
  while (offset + 30 < bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const fnLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameBytes = bytes.slice(offset + 30, offset + 30 + fnLen);
    const name = new TextDecoder("utf-8").decode(nameBytes);
    const dataStart = offset + 30 + fnLen + extraLen;
    if (compSize > 0 && dataStart + compSize <= bytes.length) {
      const slice = bytes.slice(dataStart, dataStart + compSize);
      try {
        let outBuf;
        if (method === 0) outBuf = slice.buffer;
        else if (method === 8 && typeof DecompressionStream !== "undefined") {
          const ds = new DecompressionStream("deflate-raw");
          const writer = ds.writable.getWriter();
          writer.write(slice);
          writer.close();
          outBuf = await new Response(ds.readable).arrayBuffer();
        }
        if (outBuf) entries.push({ name, buffer: outBuf });
      } catch (e) {}
      offset = dataStart + compSize;
    } else {
      offset += 4;
    }
  }
  return entries;
}

function parseFb2XmlToChapters(xmlStr, fallbackTitle) {
  const doc = new DOMParser().parseFromString(xmlStr, "text/xml");
  const titleEl = doc.querySelector("book-title");
  const bookTitle = titleEl ? titleEl.textContent.trim() : fallbackTitle;
  const sections = [...doc.querySelectorAll("body > section")];
  if (sections.length) {
    const chapters = sections.map((sec, idx) => {
      const tEl = sec.querySelector(":scope > title");
      const chTitle = tEl ? tEl.textContent.replace(/\s+/g, " ").trim() : `Глава ${idx + 1}`;
      const paras = [...sec.querySelectorAll("p, v, subtitle")].map(p => p.textContent.trim()).filter(Boolean);
      return { title: chTitle, text: paras.join("\n\n"), charOffset: 0 };
    }).filter(c => c.text.length > 0);
    if (chapters.length) return { title: bookTitle, chapters };
  }
  const allText = [...doc.querySelectorAll("p")].map(p => p.textContent.trim()).filter(Boolean).join("\n\n");
  return { title: bookTitle, chapters: splitPlainTextToChapters(allText) };
}

function cleanBookMetadata(rawText) {
  if (!rawText) return "";
  let s = String(rawText);
  s = s.replace(/<binary[\s\S]*?<\/binary>/gi, "");
  s = s.replace(/<(script|style|description|title-info|document-info|publish-info)[\s\S]*?<\/\1>/gi, "");
  s = s.replace(/<[^>]+>/g, " ");
  s = s.replace(/^\s*(Title|Author|Release Date|Language|Encoding|ISBN|ISSN|Translator|Publisher|Produced by|Project Gutenberg|EBook|Credits|Copyright|©|Все права защищены|Скачано с|Электронная библиотека).*$/gim, "");
  s = s.replace(/\r\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return s;
}

function splitPlainTextToChapters(rawText) {
  rawText = cleanBookMetadata(rawText);
  const clean = (rawText || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [{ title: "Текст книги", text: "Пустой документ", charOffset: 0 }];
  const parts = clean.split(/\n(?=(?:Глава|Часть|Chapter|Part|ГЛАВА|ЧАСТЬ|Пролог|Эпилог)\s+[0-9IVXLCDMА-Яа-я]+[^\n]{0,60}$)/m);
  if (parts.length > 1 && parts.length <= 250) {
    return parts.map((p, i) => {
      const lines = p.trim().split("\n");
      const first = lines[0].trim().slice(0, 60) || `Глава ${i + 1}`;
      return { title: first, text: p.trim(), charOffset: 0 };
    });
  }
  return [{ title: "Полный текст", text: clean, charOffset: 0 }];
}

function decodeRtfText(rtf) {
  const win1251 = new TextDecoder("windows-1251");
  let str = rtf.replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => {
    const b = new Uint8Array([parseInt(hex, 16)]);
    return win1251.decode(b);
  });
  str = str.replace(/\\par[d]?/g, "\n").replace(/\\[a-z]+-?\d*\s?/g, "").replace(/[{}]/g, "");
  return str.replace(/\n{3,}/g, "\n\n").trim();
}

function extractPdfTextBasic(arrayBuffer) {
  const raw = new TextDecoder("latin1").decode(new Uint8Array(arrayBuffer));
  const chunks = [];
  const tjMatches = raw.match(/\(([^()\\]{2,200})\)\s*Tj/g) || [];
  tjMatches.forEach(m => {
    const inner = m.replace(/^\(|\)\s*Tj$/g, "");
    chunks.push(inner);
  });
  const text = chunks.join(" ").replace(/\s+/g, " ").trim();
  return text.length > 80 ? text : "В этом PDF-файле не обнаружен текстовый слой (возможно, это скан из картинок). Попробуй загрузить версию в формате FB2, EPUB, DOCX или TXT.";
}

async function loadBookFile(input) {
  const file = input.files[0];
  if (!file) return;
  const fname = file.name;
  const low = fname.toLowerCase();
  const baseTitle = fname.replace(/\.(fb2\.zip|fb2|zip|epub|docx|rtf|txt|pdf|md|html)$/i, "");
  let bookTitle = baseTitle;
  let chapters = [];

  try {
    if (low.endsWith(".fb2")) {
      const txt = await file.text();
      const parsed = parseFb2XmlToChapters(txt, baseTitle);
      bookTitle = parsed.title;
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
          bookTitle = parsed.title;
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
  } catch (e) {
    uiAlert("Не удалось разобрать файл. Попробуй FB2, TXT или EPUB.");
    return;
  }

  if (!chapters.length) chapters = [{ title: "Текст", text: "Не удалось извлечь текст из файла.", charOffset: 0 }];

  const newBook = {
    id: Date.now(), title: bookTitle, folderId: activeReaderFolder === "read" ? "unread" : activeReaderFolder,
    isRead: false, lastChapterIdx: 0, chapters, quotes: []
  };
  state.readerBooks.unshift(newBook);
  saveState();
  openReaderBookDetail(newBook.id);
  showToast(`Книга «${bookTitle}» добавлена (${chapters.length} гл.)`);
}
