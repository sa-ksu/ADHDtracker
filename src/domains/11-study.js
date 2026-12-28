// ==================== 11. MODULAR SECTION CONFIGS & STUDY NAVIGATION ====================
let activeConfigSection = "study";
function renderBaseSectionConfig(sec) {
  activeConfigSection = sec;
  const titles = { study: "Модули раздела «Учёба»", body: "Модули раздела «Тело»", finance: "Модули раздела «Финансы»" };
  document.getElementById("sc-modal-title").textContent = titles[sec] || "Настройка раздела";
  const box = document.getElementById("sc-toggles-list");
  const customBox = document.getElementById("sc-custom-lang-box");

  if (sec === "study") {
    customBox.style.display = "block";
    const sc = state.sectionConfig.study;
    const baseItems = [
      { key: "vuz", label: "Вуз и академические хвосты" },
      { key: "vocab", label: "Словарь терминов и понятий" },
      { key: "reader", label: "Читалка" },
      { key: "books", label: "Список книг" }
    ];
    let html = baseItems.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${sc[it.key] !== false ? "checked" : ""} onchange="toggleStudyModule('${it.key}', this.checked)">
      </label>
    `).join("");
    html += `<div class="label" style="margin-top:8px;">Языки</div>`;
    html += Object.values(state.languages).map(lang => `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center;">
        <label style="display:flex; align-items:center; gap:8px; flex:1; cursor:pointer;">
          <input type="checkbox" ${lang.enabled !== false ? "checked" : ""} onchange="toggleLanguageEnabled('${lang.id}', this.checked)">
          <span>${escapeHtml(lang.name)} (${lang.words.length} сл.)</span>
        </label>
        ${!["en","it","fr","de"].includes(lang.id) ? `<button class="mini-icon" onclick="deleteCustomLanguage('${lang.id}')">✕</button>` : ""}
      </div>
    `).join("");
    box.innerHTML = html;
  } else if (sec === "body") {
    customBox.style.display = "none";
    const bc = state.sectionConfig.body;
    const items = [
      { key: "weight", label: "Параметры тела и график веса" },
      { key: "steps", label: "Активность и шагомер" },
      { key: "workouts", label: "Тренировки и силовой прогресс" },
      { key: "cycle", label: "Календарь цикла и симптомы" },
      { key: "doctors", label: "Врачи, анализы и лекарства" }
    ];
    box.innerHTML = items.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${bc[it.key] !== false ? "checked" : ""} onchange="state.sectionConfig.body['${it.key}']=this.checked; saveState(); applySectionVisibility();">
      </label>
    `).join("");
  } else if (sec === "finance") {
    customBox.style.display = "none";
    const fc = state.sectionConfig.finance;
    const items = [
      { key: "forecast", label: "Прогноз бюджета и план" },
      { key: "wishlists", label: "Вишлисты с категориями" },
      { key: "analytics", label: "Аналитика расходов по месяцам" },
      { key: "plans", label: "Фин планы и копилки" }
    ];
    box.innerHTML = items.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${fc[it.key] !== false ? "checked" : ""} onchange="state.sectionConfig.finance['${it.key}']=this.checked; saveState(); applySectionVisibility();">
      </label>
    `).join("");
  }
  openModal("modal-section-config");
}

function toggleStudyModule(key, val) {
  state.sectionConfig.study[key] = val;
  saveState();
  renderStudyNav();
}

function toggleLanguageEnabled(lid, val) {
  if (state.languages[lid]) {
    state.languages[lid].enabled = val;
    saveState();
    renderStudyNav();
  }
}

function addCustomLanguage() {
  const name = document.getElementById("new-lang-name").value.trim();
  const tts = document.getElementById("new-lang-code").value.trim() || "es-ES";
  if (!name) return uiAlert("Введите название языка.");
  const id = "lang_" + Date.now();
  state.languages[id] = {
    id, name, tts, enabled: true, dailyGoal: 10, masteryDays: 60, dir: "mixed",
    learnedToday: { date: todayStr(), count: 0 }, activeTopics: ["Базовое"],
    words: [{ id: 1, f: "hola", b: "привет", cat: "Базовое", lvl: "A1", ex: "", img: "", status: "NEW", exposuresCount: 0, stepIndex: 0, nextReviewAt: 0, lastReviewedAt: 0, mistakesCount: 0 }]
  };
  document.getElementById("new-lang-name").value = "";
  saveState();
  openSectionConfig("study");
  renderStudyNav();
  showToast(`Язык «${name}» добавлен`);
}

async function deleteCustomLanguage(lid) {
  if (!await uiConfirm("Удалить этот добавленный язык?")) return;
  delete state.languages[lid];
  if (activeLangId === lid) activeLangId = "en";
  saveState();
  openSectionConfig("study");
  renderStudyNav();
}

function applySectionVisibility() {
  const bc = state.sectionConfig.body;
  ["weight", "steps", "workouts", "cycle", "doctors"].forEach(k => {
    const el = document.getElementById("body-mod-" + k);
    if (el) el.style.display = bc[k] !== false ? "block" : "none";
  });
  const fc = state.sectionConfig.finance;
  ["forecast", "wishlists", "analytics", "plans"].forEach(k => {
    const el = document.getElementById("fin-mod-" + k);
    if (el) el.style.display = fc[k] !== false ? "block" : "none";
  });
  if (typeof window.syncModuleVisibility === "function") window.syncModuleVisibility();
}

function switchStudyTab(tabId, skipNavRender = false) {
  if (tabId && tabId.startsWith("ct:")) {
    activeStudyTab = tabId;
    if (!skipNavRender) renderStudyNav();
    document.querySelectorAll("#view-study > .subview").forEach(v => v.classList.remove("active"));
    activeCustomTrackerId = tabId.split(":")[1];
    document.getElementById("st-custom-tracker").classList.add("active");
    if (typeof renderCustomTrackerView === "function") renderCustomTrackerView();
    return;
  }
  activeStudyTab = tabId;
  if (!skipNavRender) renderStudyNav();

  document.querySelectorAll("#view-study > .subview").forEach(v => v.classList.remove("active"));
  if (tabId === "reader") {
    document.getElementById("st-reader").classList.add("active");
    if (activeReaderBookId && document.getElementById("rdr-screen-read").style.display === "flex") {
      renderReaderActiveChapter();
    } else if (activeReaderBookId && document.getElementById("rdr-screen-book").style.display === "block") {
      renderReaderBookDetail();
    } else {
      showReaderScreen("library");
    }
    return;
  }
  if (tabId.startsWith("lang:")) {
    activeLangId = tabId.split(":")[1];
    document.getElementById("st-lang-workspace").classList.add("active");
    document.getElementById("lm-pill-verbs").style.display = activeLangId === "en" ? "inline-block" : "none";
    if (activeLangId !== "en" && activeLangMainTab === "verbs") activeLangMainTab = "words";
    srsCurWordId = null;
    srsRevealed = false;
    srsMatchState = null;
    activeGramTopicId = null;
    switchLangMainTab(activeLangMainTab);
  } else {
    const target = document.getElementById("st-" + tabId);
    if (target) target.classList.add("active");
    if (tabId === "movies" && typeof renderMoviesList === "function") renderMoviesList();
    else if (tabId === "books" && typeof renderBooks === "function") renderBooks();
    else if (tabId === "vuz" && typeof renderVuz === "function") renderVuz();
    else if (tabId === "vocab" && typeof renderRuVocabList === "function") renderRuVocabList();
  }
}

function switchLangMainTab(sub) {
  activeLangMainTab = sub;
  ["words", "gram", "verbs"].forEach(k => {
    const p = document.getElementById("lm-pill-" + k);
    const v = document.getElementById("lang-pane-" + k);
    if (p) p.classList.toggle("active", k === sub);
    if (v) v.classList.toggle("active", k === sub);
  });
  if (sub === "words") renderWordsWorkspace();
  else if (sub === "gram") renderGramCatalog();
  else if (sub === "verbs") renderVerbsTrainer();
}

// --- Явное сохранение заметок вуза ---
(function() {
  // ---------- 2. VUZ: CLEAN SAVED NOTE VIEW + EXPLICIT SAVE BUTTON ----------
  const _vuzEditingNoteIds = {};

  window.toggleVuzNoteEdit = function(id, editing) {
    _vuzEditingNoteIds[id] = !!editing;
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
  };

  window.saveVuzNoteExplicit = function(id) {
    const ta = document.getElementById("vuz-note-input-" + id);
    const v = (state.vuz || []).find(x => x.id === id);
    if (!v || !ta) return;
    v.notes = ta.value.trim();
    _vuzEditingNoteIds[id] = false;
    saveState();
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
    showToast(v.notes ? "Заметка по предмету сохранена" : "Заметка очищена");
  };

  window.enhanceVuzNotesUI = function(openIds) {

    (state.vuz || []).forEach(v => {
      const card = document.getElementById("vuz-card-" + v.id);
      if (!card) return;
      if (openIds && openIds.has(card.id)) card.classList.add("open");
      const drawer = card.querySelector(".drawer-body");
      if (!drawer) return;
      const oldTa = drawer.querySelector("textarea");
      const oldLbl = drawer.querySelector("label.label");
      if (!oldTa) return;
      const hasNote = !!(v.notes && v.notes.trim());
      const isEditing = !!_vuzEditingNoteIds[v.id] || !hasNote;
      const wrap = document.createElement("div");
      wrap.style.marginBottom = "10px";
      if (!isEditing && hasNote) {
        wrap.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span class="label" style="margin:0;">Заметка по предмету / преподавателю</span>
            <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="toggleVuzNoteEdit(${v.id}, true)">Редактировать</button>
          </div>
          <div class="vuz-note-saved">${escapeHtml(v.notes)}</div>
        `;
      } else {
        wrap.innerHTML = `
          <label class="label">Заметка по предмету / преподавателю</label>
          <textarea id="vuz-note-input-${v.id}" class="textarea" style="min-height:68px; margin-bottom:6px;" placeholder="Досье, требования, задолженности...">${escapeHtml(v.notes || "")}</textarea>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" style="flex:1;" onclick="saveVuzNoteExplicit(${v.id})">Сохранить заметку</button>
            ${hasNote ? `<button class="btn btn-ghost btn-sm" onclick="toggleVuzNoteEdit(${v.id}, false)">Отмена</button>` : ""}
          </div>
        `;
      }
      if (oldLbl) oldLbl.remove();
      oldTa.replaceWith(wrap);
    });
  };

})();
