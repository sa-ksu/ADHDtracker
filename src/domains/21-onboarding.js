/**
 * Первый запуск, видимость разделов, свои вкладки, цикл партнёрши и модели дохода.
 * Подменяет функции ядра и сохраняет предыдущую версию в _orig*, если поведение нужно расширить, а не выкинуть.
 */

// ==================== 20. ONBOARDING, MODULARITY, CUSTOM TRACKERS, PARTNER CYCLE & INCOME MODELS ====================
let obSelectedGender = "female";
let obSelectedPreset = "starter";

function openOnboardingWizard(isReopen = false) {
  document.getElementById("ob-close-btn").style.display = isReopen ? "inline-flex" : "none";
  document.getElementById("ob-name").value = state.profile.name || "";
  document.getElementById("ob-currency").value = state.profile.currency || "₽";
  setObGender(state.profile.gender || "female");
  const pc = state.profile.partnerCycle || {};
  document.getElementById("ob-partner-enabled").checked = !!pc.enabled;
  document.getElementById("ob-partner-details").style.display = pc.enabled ? "block" : "none";
  document.getElementById("ob-partner-name").value = pc.partnerName || "";
  document.getElementById("ob-partner-len").value = state.cycle.length || 28;
  document.getElementById("ob-partner-pms").value = pc.pmsHint || "Купить шоколадок, роллы или дать спокойно отдохнуть";
  document.getElementById("ob-helper").value = state.uiPrefs.showHelperFab === false ? "none" : (state.activeHelperId || "h_alfred");
  document.getElementById("ob-theme").value = state.theme || "oatmeal";

  const nav = (state.sectionConfig && state.sectionConfig.nav) || {};
  document.getElementById("ob-mod-farm").checked = nav.farm !== false;
  document.getElementById("ob-mod-study").checked = nav.study !== false;
  document.getElementById("ob-mod-vuz").checked = !!(state.sectionConfig.study && state.sectionConfig.study.vuz);
  document.getElementById("ob-mod-body").checked = nav.body !== false;
  document.getElementById("ob-mod-cycle").checked = !!(state.sectionConfig.body && state.sectionConfig.body.cycle !== false);
  document.getElementById("ob-mod-finance").checked = nav.finance !== false;
  document.getElementById("ob-sal-mode").value = (state.salaryConfig && state.salaryConfig.mode) || "free";

  setObPreset(state.habits.length ? "clean" : "starter");
  goObStep(1);
  openModal("modal-onboarding");
}

function setObGender(g) {
  obSelectedGender = g;
  ["female", "male", "other"].forEach(k => {
    const btn = document.getElementById("ob-gen-" + k);
    if (btn) btn.classList.toggle("active", k === g);
  });
  const pBox = document.getElementById("ob-partner-box");
  if (pBox) pBox.style.display = g === "male" ? "block" : "none";
  const cycChk = document.getElementById("ob-mod-cycle");
  if (cycChk) {
    if (g === "male") cycChk.checked = document.getElementById("ob-partner-enabled").checked;
    else if (g === "female") cycChk.checked = true;
  }
}

function setObPreset(p) {
  obSelectedPreset = p;
  document.getElementById("ob-preset-starter").classList.toggle("active", p === "starter");
  document.getElementById("ob-preset-clean").classList.toggle("active", p === "clean");
}

function goObStep(step) {
  document.getElementById("ob-step-title").textContent = `Настройка профиля · Шаг ${step} из 3`;
  [1, 2, 3].forEach(s => {
    document.getElementById("ob-pane-" + s).style.display = s === step ? "block" : "none";
  });
  if (step === 2 && obSelectedGender === "male") {
    document.getElementById("ob-mod-cycle").checked = document.getElementById("ob-partner-enabled").checked;
  }
  if (step === 3) {
    document.getElementById("ob-fin-model-box").style.display = document.getElementById("ob-mod-finance").checked ? "block" : "none";
  }
}

function finishOnboarding() {
  state.profile.name = document.getElementById("ob-name").value.trim() || "Друг";
  state.profile.currency = document.getElementById("ob-currency").value || "₽";
  state.profile.gender = obSelectedGender;
  if (!state.profile.addressForm) {
    state.profile.addressForm = obSelectedGender === "male" ? "сэр" : obSelectedGender === "female" ? "мисс" : state.profile.name;
  }

  const pEnabled = obSelectedGender === "male" && document.getElementById("ob-partner-enabled").checked;
  state.profile.partnerCycle = {
    enabled: pEnabled,
    partnerName: document.getElementById("ob-partner-name").value.trim() || "Партнёрша",
    pmsHint: document.getElementById("ob-partner-pms").value.trim() || "Купить шоколадок и проявить заботу"
  };
  if (pEnabled) {
    state.cycle.length = parseInt(document.getElementById("ob-partner-len").value, 10) || 28;
  }

  const hVal = document.getElementById("ob-helper").value;
  if (hVal === "none") {
    state.uiPrefs.showHelperFab = false;
  } else {
    state.uiPrefs.showHelperFab = true;
    state.activeHelperId = hVal;
  }

  state.sectionConfig.nav = {
    farm: document.getElementById("ob-mod-farm").checked,
    study: document.getElementById("ob-mod-study").checked,
    body: document.getElementById("ob-mod-body").checked,
    finance: document.getElementById("ob-mod-finance").checked
  };
  state.sectionConfig.study.vuz = document.getElementById("ob-mod-vuz").checked;
  state.sectionConfig.body.cycle = obSelectedGender === "male" ? pEnabled : document.getElementById("ob-mod-cycle").checked;
  state.calLayers.cycle = state.sectionConfig.body.cycle;

  const customTabName = document.getElementById("ob-custom-tab-name").value.trim();
  if (customTabName && !state.customTrackers.some(ct => ct.title.toLowerCase() === customTabName.toLowerCase())) {
    const newCt = { id: "ct_" + Date.now(), title: customTabName, enabled: true, items: [] };
    state.customTrackers.push(newCt);
    activeStudyTab = "ct:" + newCt.id;
  }

  state.salaryConfig.mode = document.getElementById("ob-sal-mode").value || "free";

  if (obSelectedPreset === "starter" && state.habits.length === 0) {
    state.habits = JSON.parse(JSON.stringify(STARTER_PRESET.habits));
    state.bundles = JSON.parse(JSON.stringify(STARTER_PRESET.bundles));
    state.orientirs = JSON.parse(JSON.stringify(STARTER_PRESET.orientirs));
    openHabitCats = { "Дом и рутина": true };
  }

  state.onboardingCompleted = true;
  saveState();
  closeModal("modal-onboarding");
  renderAll();
  showToast(`Добро пожаловать, ${state.profile.name}!`);
  if (state.uiPrefs.showHelperFab) setTimeout(() => summonButler(), 600);
}

function importBackupFromOnboarding(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed.points !== "number") return uiAlert("Неверный формат JSON.");
      state = mergeWithDefaults(parsed);
      state.onboardingCompleted = true;
      applyTheme(state.theme);
      saveState();
      closeModal("modal-onboarding");
      renderAll();
      showToast("Резервная копия восстановлена");
    } catch (err) { uiAlert("Ошибка чтения файла."); }
  };
  reader.readAsText(file);
}

// Export Clean Template (only structure, habits, bundles, theme — zero personal logs/finances/cycle)
function exportCleanTemplate() {
  const tpl = {
    isTemplatePack: true,
    theme: state.theme,
    dailyBudget: state.dailyBudget,
    dailyBonus: state.dailyBonus,
    sectionConfig: state.sectionConfig,
    customTrackers: (state.customTrackers || []).map(ct => ({ id: ct.id, title: ct.title, enabled: ct.enabled, items: [] })),
    habits: state.habits,
    bundles: state.bundles,
    finCategories: state.finCategories,
    wishCategories: state.wishCategories,
    orientirs: state.orientirs
  };
  const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tracker_template_${todayStr()}.json`;
  a.click();
  showToast("Шаблон сборки сохранён без личных данных");
}

// Override importBackupFile to support both Full Backup JSON and Clean Template JSON
const _origImportBackupFile = importBackupFile;
importBackupFile = function(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed && parsed.isTemplatePack) {
        if (!await uiConfirm("Это шаблон сборки от друга. Заменить текущие привычки, награды и категории на этот шаблон (твои баллы, задачи и финансы сохранятся)?")) return;
        if (Array.isArray(parsed.habits)) state.habits = parsed.habits;
        if (Array.isArray(parsed.bundles)) state.bundles = parsed.bundles;
        if (parsed.finCategories) state.finCategories = parsed.finCategories;
        if (Array.isArray(parsed.wishCategories)) state.wishCategories = parsed.wishCategories;
        if (Array.isArray(parsed.orientirs)) state.orientirs = parsed.orientirs;
        if (parsed.theme) applyTheme(parsed.theme);
        saveState(); closeModal("modal-settings"); renderAll();
        showToast("Шаблон сборки применён!");
        return;
      }
      _origImportBackupFile({ files: [file] });
    } catch (err) { uiAlert("Неверный формат JSON."); }
  };
  reader.readAsText(file);
};

// Profile modal gender & partner cycle handlers
function onProfileGenderChange() {
  const g = document.getElementById("prof-gender").value;
  document.getElementById("prof-partner-cycle-box").style.display = g === "male" ? "block" : "none";
}

function toggleProfilePartnerFields() {
  const on = document.getElementById("prof-partner-mode").checked;
  document.getElementById("prof-partner-fields").style.display = on ? "block" : "none";
}

const _origOpenSettingsModal = openSettingsModal;
openSettingsModal = function(tab = "general") {
  _origOpenSettingsModal(tab);
  document.getElementById("prof-name").value = state.profile.name || "";
  document.getElementById("prof-age").value = state.profile.age || "";
  document.getElementById("prof-addr").value = state.profile.addressForm || "";
  document.getElementById("prof-height").value = state.profile.height || "";
  document.getElementById("prof-weight").value = state.body.weight || "";
  document.getElementById("prof-goal-w").value = state.body.goal || "";
  document.getElementById("prof-gender").value = state.profile.gender || "female";
  document.getElementById("prof-currency").value = state.profile.currency || "₽";
  const pc = state.profile.partnerCycle || {};
  document.getElementById("prof-partner-mode").checked = !!pc.enabled;
  document.getElementById("prof-partner-name").value = pc.partnerName || "";
  document.getElementById("prof-partner-len").value = state.cycle.length || 28;
  document.getElementById("prof-partner-pms").value = pc.pmsHint || "";
  onProfileGenderChange();
  toggleProfilePartnerFields();
};

const _origSaveSettings = saveSettings;
saveSettings = function() {
  state.profile.gender = document.getElementById("prof-gender").value || "female";
  state.profile.currency = document.getElementById("prof-currency").value || "₽";
  const pEnabled = state.profile.gender === "male" && document.getElementById("prof-partner-mode").checked;
  state.profile.partnerCycle = {
    enabled: pEnabled,
    partnerName: document.getElementById("prof-partner-name").value.trim() || "Партнёрша",
    pmsHint: document.getElementById("prof-partner-pms").value.trim() || "Купить шоколадок и проявить заботу"
  };
  if (pEnabled) {
    state.cycle.length = parseInt(document.getElementById("prof-partner-len").value, 10) || 28;
    state.sectionConfig.body.cycle = true;
  }
  _origSaveSettings();
  if (!document.getElementById("prof-name").value.trim()) state.profile.name = "Друг";
  if (!document.getElementById("prof-height").value) state.profile.height = 0;
  if (!document.getElementById("prof-weight").value) state.body.weight = 0;
  if (!document.getElementById("prof-goal-w").value) state.body.goal = 0;
  state.onboardingCompleted = true;
  if (state.sectionConfig && state.sectionConfig.body && state.profile.gender === "male") {
    state.sectionConfig.body.cycle = pEnabled;
  }
  saveState(); renderAll();
  if (typeof window.applyCalorieVisibility === "function") window.applyCalorieVisibility();
  if (typeof window.syncMaleCycleVisibility === "function") window.syncMaleCycleVisibility();
};

// Dynamic Navigation & Section Config (including global top-level tabs + custom tracker tabs)
function syncGlobalNavigation() {
  const nav = (state.sectionConfig && state.sectionConfig.nav) || { farm: true, study: true, body: true, finance: true };
  const farmOn = nav.farm !== false;
  const studyOn = nav.study !== false;
  const bodyOn = nav.body !== false;
  const finOn = nav.finance !== false;

  const pPill = document.getElementById("header-points-pill");
  if (pPill) pPill.style.display = farmOn ? "inline-flex" : "none";

  const nFarm = document.getElementById("nav-btn-farm");
  const nStudy = document.getElementById("nav-btn-study");
  const nBody = document.getElementById("nav-btn-body");
  const nFin = document.getElementById("nav-btn-finance");
  if (nFarm) nFarm.style.display = farmOn ? "flex" : "none";
  if (nStudy) nStudy.style.display = studyOn ? "flex" : "none";
  if (nBody) nBody.style.display = bodyOn ? "flex" : "none";
  if (nFin) nFin.style.display = finOn ? "flex" : "none";

  // Budget card on Today follows Finance visibility
  const bBar = document.getElementById("budget-bar");
  if (bBar && bBar.parentElement) bBar.parentElement.style.display = finOn ? "block" : "none";
}

const _origOpenSectionConfig = openSectionConfig;
function renderSectionConfigTabs(activeSec) {
  const tabsEl = document.getElementById("sc-tabs-row");
  if (!tabsEl) return;
  const tabs = [
    { id: "all", label: "Главные" },
    { id: "study", label: "Учёба" },
    { id: "body", label: "Тело" },
    { id: "finance", label: "Финансы" }
  ];
  tabsEl.innerHTML = tabs.map(t =>
    `<button type="button" class="seg-pill ${activeSec === t.id ? "active" : ""}" onclick="openSectionConfig('${t.id}')">${t.label}</button>`
  ).join("");
}

openSectionConfig = function(sec) {
  const targetSec = sec || "all";
  renderSectionConfigTabs(targetSec);
  if (targetSec === "all") {
    activeConfigSection = "all";
    document.getElementById("sc-modal-title").textContent = "Модули и вкладки";
    document.getElementById("sc-custom-lang-box").style.display = "none";
    const nav = state.sectionConfig.nav;
    const navItems = [
      { key: "farm", label: "Система баллов и магазин" },
      { key: "study", label: "Учёба, языки, читалка и проекты" },
      { key: "body", label: "Тело, питание и цикл" },
      { key: "finance", label: "Финансы, бюджет и вишлисты" }
    ];
    const html = navItems.map(it => `
      <label class="sub-card" style="display:flex; justify-content:space-between; align-items:center; cursor:pointer;">
        <span>${it.label}</span>
        <input type="checkbox" ${nav[it.key] !== false ? "checked" : ""} onchange="state.sectionConfig.nav['${it.key}']=this.checked; saveState(); syncGlobalNavigation(); if (typeof window.scrubPointsUI==='function') window.scrubPointsUI();">
      </label>
    `).join("");
    document.getElementById("sc-toggles-list").innerHTML = html;
    openModal("modal-section-config");
    return;
  }

  _origOpenSectionConfig(targetSec);
  document.getElementById("sc-modal-title").textContent = "Модули и вкладки";
  if (sec === "study") {
    const box = document.getElementById("sc-toggles-list");
    const customTrackersHtml = `
      <div class="label" style="margin-top:8px;">Свои вкладки-трекеры (Работа, Курсы, Ремонт...)</div>
      ${(state.customTrackers || []).map(ct => `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center;">
          <label style="display:flex; align-items:center; gap:8px; flex:1; cursor:pointer;">
            <input type="checkbox" ${ct.enabled !== false ? "checked" : ""} onchange="toggleCustomTrackerEnabled('${ct.id}', this.checked)">
            <span>${escapeHtml(ct.title)} (${(ct.items || []).length})</span>
          </label>
          <button class="mini-icon" onclick="deleteCustomTracker('${ct.id}')">✕</button>
        </div>
      `).join("")}
      <div style="display:flex; gap:6px; margin-bottom:8px;">
        <input type="text" id="new-ct-name" class="input" style="margin-bottom:0;" placeholder="Название своей вкладки">
        <button class="btn btn-sm" style="white-space:nowrap;" onclick="createCustomTrackerFromConfig()">+ Вкладка</button>
      </div>
    `;
    box.innerHTML = customTrackersHtml + box.innerHTML;
  }
};

function createCustomTrackerFromConfig() {
  const inp = document.getElementById("new-ct-name");
  const title = (inp && inp.value || "").trim();
  if (!title) return;
  const newCt = { id: "ct_" + Date.now(), title, enabled: true, items: [] };
  state.customTrackers.push(newCt);
  activeStudyTab = "ct:" + newCt.id;
  saveState();
  openSectionConfig("study");
  renderStudyNav();
  showToast(`Вкладка «${title}» создана`);
}

function toggleCustomTrackerEnabled(id, val) {
  const ct = (state.customTrackers || []).find(x => x.id === id);
  if (ct) { ct.enabled = val; saveState(); renderStudyNav(); }
}

async function deleteCustomTracker(id) {
  if (!await uiConfirm("Удалить эту вкладку и все её карточки?")) return;
  state.customTrackers = (state.customTrackers || []).filter(x => x.id !== id);
  saveState(); openSectionConfig("study"); renderStudyNav();
}

// Override renderStudyNav & switchStudyTab to include Custom Trackers
renderStudyNav = function() {
  const sc = state.sectionConfig.study;
  const pills = [];
  if (sc.vuz) pills.push({ id: "vuz", label: "Вуз" });
  (state.customTrackers || []).forEach(ct => {
    if (ct.enabled !== false) pills.push({ id: "ct:" + ct.id, label: ct.title });
  });
  Object.values(state.languages).forEach(lang => {
    if (lang.enabled !== false) pills.push({ id: "lang:" + lang.id, label: lang.name });
  });
  if (sc.vocab !== false) pills.push({ id: "vocab", label: "Словарь" });
  if (sc.reader !== false) pills.push({ id: "reader", label: " Читалка" });
  if (sc.books !== false) pills.push({ id: "books", label: "Книги" });
  if (sc.movies !== false) pills.push({ id: "movies", label: "Фильмы" });

  const container = document.getElementById("study-pills");
  container.innerHTML = pills.map(p => `
    <button class="seg-pill ${activeStudyTab === p.id ? "active" : ""}" onclick="switchStudyTab('${p.id}')">${escapeHtml(p.label)}</button>
  `).join("");

  if (!pills.some(p => p.id === activeStudyTab) && pills.length) {
    activeStudyTab = pills[0].id;
  }
  switchStudyTab(activeStudyTab, true);
  if (container && !container.querySelector("[data-add-lang-btn]")) {
    const btn = document.createElement("button");
    btn.className = "seg-pill";
    btn.dataset.addLangBtn = "1";
    btn.textContent = "+ Язык";
    btn.onclick = async () => {
      const name = await uiPrompt("Название нового языка (например: Латынь или Испанский):", "", "Добавить язык");
      if (!name || !name.trim()) return;
      const id = "lang_" + Date.now();
      state.languages[id] = {
        id, name: name.trim(), code: "la", enabled: true, dailyGoal: 15, masteredDays: 60,
        direction: "mixed", activeTopics: [], shuffle: true, words: [], learnedToday: { date: todayStr(), count: 0 }
      };
      saveState();
      renderStudyNav();
      switchStudyTab("lang:" + id);
      showToast(`Язык «${name.trim()}» добавлен`);
    };
    container.appendChild(btn);
  }
};

const _origSwitchStudyTab = switchStudyTab;
switchStudyTab = function(tabId, skipNavRender = false) {
  if (tabId && tabId.startsWith("ct:")) {
    activeStudyTab = tabId;
    if (!skipNavRender) renderStudyNav();
    document.querySelectorAll("#view-study > .subview").forEach(v => v.classList.remove("active"));
    activeCustomTrackerId = tabId.split(":")[1];
    document.getElementById("st-custom-tracker").classList.add("active");
    renderCustomTrackerView();
    return;
  }
  _origSwitchStudyTab(tabId, skipNavRender);
};

function renderCustomTrackerView() {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  document.getElementById("ct-view-title").textContent = ct.title;
  const openCnt = (ct.items || []).filter(i => !i.done).length;
  document.getElementById("ct-counter").textContent = openCnt;

  const listBox = document.getElementById("ct-items-list");
  if (!ct.items || !ct.items.length) {
    listBox.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">В разделе «${escapeHtml(ct.title)}» пока пусто. Нажми «+ Добавить».</div>`;
    return;
  }
  listBox.innerHTML = ct.items.map(v => `
    <div class="sub-card" id="ct-card-${v.id}">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div style="display:flex; align-items:center; gap:9px; flex:1; min-width:0; cursor:pointer;" onclick="document.getElementById('ct-card-${v.id}').classList.toggle('open')">
          <div class="chk ${v.done ? 'done' : ''}" onclick="event.stopPropagation(); toggleCustomTrackerItemDone(${v.id})">${v.done ? '✓' : ''}</div>
          <div style="min-width:0;">
            <div style="font-weight:700; font-size:13px; ${v.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(v.title)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${v.tutor ? escapeHtml(v.tutor) : ""}${v.deadline ? ` · до ${v.deadline}` : ""}</div>
          </div>
        </div>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="openCustomTrackerItemModal(${v.id})">✎</button>
          <button class="mini-icon" onclick="deleteCustomTrackerItem(${v.id})">✕</button>
        </div>
      </div>
      <div class="drawer-body">
        ${v.notes ? `<div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">${escapeHtml(v.notes)}</div>` : ""}
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <span class="label" style="margin:0;">Этапы / подзадачи</span>
          <button class="btn btn-ghost btn-pill" onclick="addCustomTrackerSubtask(${v.id})">+ Этап</button>
        </div>
        ${(v.subtasks || []).map((st, idx) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; padding:4px 0; font-size:12px; border-bottom:1px solid var(--border-color);">
            <label style="display:flex; align-items:center; gap:7px; flex:1; cursor:pointer;">
              <input type="checkbox" ${st.done ? 'checked' : ''} onchange="toggleCustomTrackerSubtask(${v.id}, ${idx})">
              <span style="${st.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(st.name)}</span>
            </label>
            <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteCustomTrackerSubtask(${v.id}, ${idx})">✕</button>
          </div>
        `).join("")}
      </div>
    </div>
  `).join("");
}

async function renameActiveCustomTracker() {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  const nn = await uiPrompt("Новое название вкладки:", ct.title);
  if (nn && nn.trim()) { ct.title = nn.trim(); saveState(); renderStudyNav(); renderCustomTrackerView(); }
}

function openCustomTrackerItemModal(editId = null) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  document.getElementById("cti-edit-id").value = editId || "";
  if (editId) {
    const it = ct.items.find(x => x.id === editId);
    if (!it) return;
    document.getElementById("cti-modal-title").textContent = "Редактировать карточку";
    document.getElementById("cti-title").value = it.title;
    document.getElementById("cti-tutor").value = it.tutor || "";
    document.getElementById("cti-deadline").value = it.deadline || "";
    document.getElementById("cti-notes").value = it.notes || "";
  } else {
    document.getElementById("cti-modal-title").textContent = `Добавить в «${ct.title}»`;
    document.getElementById("cti-title").value = "";
    document.getElementById("cti-tutor").value = "";
    document.getElementById("cti-deadline").value = "";
    document.getElementById("cti-notes").value = "";
  }
  openModal("modal-custom-tracker-item");
}

function saveCustomTrackerItem() {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  const editId = document.getElementById("cti-edit-id").value;
  const title = document.getElementById("cti-title").value.trim();
  if (!title) return;
  const tutor = document.getElementById("cti-tutor").value.trim();
  const deadline = document.getElementById("cti-deadline").value;
  const notes = document.getElementById("cti-notes").value.trim();
  if (editId) {
    const it = ct.items.find(x => String(x.id) === String(editId));
    if (it) Object.assign(it, { title, tutor, deadline, notes });
  } else {
    ct.items.push({ id: Date.now(), title, tutor, deadline, notes, done: false, subtasks: [] });
  }
  saveState(); closeModal("modal-custom-tracker-item"); renderCustomTrackerView();
}

function toggleCustomTrackerItemDone(id) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it) return;
  it.done = !it.done;
  if (it.done) earnAction(25, `${ct.title}: ${it.title}`);
  else { saveState(); renderCustomTrackerView(); }
}

function deleteCustomTrackerItem(id) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  if (!ct) return;
  ct.items = ct.items.filter(x => x.id !== id);
  saveState(); renderCustomTrackerView();
}

async function addCustomTrackerSubtask(id) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it) return;
  const name = await uiPrompt("Название этапа:");
  if (!name || !name.trim()) return;
  if (!it.subtasks) it.subtasks = [];
  it.subtasks.push({ name: name.trim(), done: false });
  saveState(); renderCustomTrackerView();
  const card = document.getElementById("ct-card-" + id);
  if (card) card.classList.add("open");
}

function toggleCustomTrackerSubtask(id, idx) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it || !it.subtasks[idx]) return;
  it.subtasks[idx].done = !it.subtasks[idx].done;
  if (it.subtasks[idx].done) earnAction(5, `Этап: ${it.subtasks[idx].name}`);
  else { saveState(); renderCustomTrackerView(); }
}

function deleteCustomTrackerSubtask(id, idx) {
  const ct = (state.customTrackers || []).find(x => x.id === activeCustomTrackerId);
  const it = ct && ct.items.find(x => x.id === id);
  if (!it || !it.subtasks) return;
  it.subtasks.splice(idx, 1);
  saveState(); renderCustomTrackerView();
}

// Partner Cycle Mode decoupling (no effect on male user's KBZHU or word pace; custom PMS notification)
function isPartnerCycleMode() {
  return state.profile && state.profile.gender === "male" && state.profile.partnerCycle && state.profile.partnerCycle.enabled;
}

const _origGetKbzhuTargets = getKbzhuTargets;
getKbzhuTargets = function(dateStr = todayStr()) {
  const res = _origGetKbzhuTargets(dateStr);
  if (isPartnerCycleMode()) {
    res.isPmsWindow = false;
  }
  return res;
};

const _origGetEffectiveDailyWordGoal = getEffectiveDailyWordGoal;
getEffectiveDailyWordGoal = function(lang) {
  if (isPartnerCycleMode()) {
    const base = lang.dailyGoal || 10;
    return state.dayMode === "survival" ? Math.max(3, Math.ceil(base / 2)) : base;
  }
  return _origGetEffectiveDailyWordGoal(lang);
};

const _origGetCycleDayAndPhase = getCycleDayAndPhase;
getCycleDayAndPhase = function(dateStr) {
  const info = _origGetCycleDayAndPhase(dateStr);
  if (isPartnerCycleMode()) {
    const pc = state.profile.partnerCycle;
    const pName = pc.partnerName || "Партнёрша";
    const pmsTip = pc.pmsHint || "Купить шоколадок и проявить заботу";
    if (info.isPeriod) {
      info.hint = `${pName}: дни менструации. Больше тепла, заботы и спокойных планов.`;
    } else if (info.isPms) {
      info.hint = `⚠️ У ${pName} начинается ПМС! Подсказка: ${pmsTip}.`;
    } else if (info.cls === "ovul") {
      info.hint = `${pName}: период овуляции и высокой энергии.`;
    } else {
      info.hint = `${pName}: ${info.phase.toLowerCase()}.`;
    }
  }
  return info;
};

const _origRenderCycleCalendar = renderCycleCalendar;
renderCycleCalendar = function() {
  const partnerMode = isPartnerCycleMode();
  const titleEl = document.getElementById("cycle-card-title");
  const gynBtn = document.getElementById("btn-gynecologist-summary");
  if (titleEl) {
    titleEl.textContent = partnerMode
      ? `Цикл: ${state.profile.partnerCycle.partnerName || "Партнёрша"}`
      : "Календарь цикла";
  }
  if (gynBtn) gynBtn.style.display = partnerMode ? "none" : "inline-flex";
  _origRenderCycleCalendar();
};

const _origRenderCycleDayBar = renderCycleDayBar;
renderCycleDayBar = function() {
  _origRenderCycleDayBar();
  if (isPartnerCycleMode()) {
    const bar = document.getElementById("cycle-selected-day-bar");
    if (bar) {
      const pills = bar.querySelector(".seg-pill")?.parentElement;
      if (pills) pills.style.display = "none";
    }
  }
};

// Safe Body Rendering when weight/height are not yet entered (0)
const _origRenderBody = renderBody;
renderBody = function() {
  const b = state.body;
  if (!b.weight || b.weight <= 0) {
    document.getElementById("stat-weight").textContent = "— кг";
    document.getElementById("stat-goal").textContent = b.goal ? `Цель: ${b.goal} кг` : "Цель: — кг";
    document.getElementById("stat-bmi").textContent = "—";
    document.getElementById("stat-fat").textContent = b.fat ? `${b.fat}%` : "—%";
    document.getElementById("stat-norm-kcal").textContent = "— ккал";
    document.getElementById("stat-target-kcal").textContent = "— ккал";
    document.getElementById("stat-macros-line").textContent = "Нажми «+ Замер», чтобы указать рост, вес и рассчитать КБЖУ";
    document.getElementById("weight-progress-label").textContent = "Нет замеров";
    document.getElementById("weight-bar").style.width = "0%";
    document.getElementById("circumferences-row").innerHTML = "";
    document.getElementById("weight-chart").innerHTML = "";
    document.getElementById("steps-display").textContent = `${(b.steps || 0).toLocaleString("ru-RU")} шагов`;
    renderCycleCalendar();
    renderDoctorsAndMeds();
    return;
  }
  _origRenderBody();
  const hCm = parseFloat(state.profile.height) || 168;
  const bmiSub = document.getElementById("stat-bmi-sub");
  if (bmiSub) bmiSub.textContent = `ИМТ (${hCm} см)`;
  const wgTitle = document.getElementById("weight-goal-title");
  if (wgTitle) wgTitle.textContent = `Прогресс к цели ${b.goal.toFixed(1)} кг`;
};

// Finance Income Models (shifts / fixed salary / free) + Dynamic Currency Symbol
function onSalaryModeChange() {
  const mode = document.getElementById("sal-mode").value;
  document.getElementById("sal-fixed-box").style.display = mode === "fixed" ? "block" : "none";
  document.getElementById("sal-shifts-box").style.display = mode === "shifts" ? "block" : "none";
}

// Partner PMS notification check on startup + dynamic currency symbol replacement
function checkPartnerPmsNotice() {
  if (!isPartnerCycleMode() || !state.cycle.periodDays.length) return;
  const info = getCycleDayAndPhase(todayStr());
  const pc = state.profile.partnerCycle;
  if (info.isPms) {
    setTimeout(() => {
      summonButler(`Напоминание про ${pc.partnerName || "партнёршу"}: начинается ПМС (${info.day}-й день цикла). ${pc.pmsHint || ""}`);
    }, 1400);
  }
}

const _origRenderAll = renderAll;
renderAll = function() {
  syncGlobalNavigation();
  _origRenderAll();
  const sym = curSym();
  if (sym !== "₽") {
    ["budget-numbers", "budget-badge", "fin-balance", "fin-inc", "fin-exp", "fin-invested", "fin-exp-goal-txt", "fin-inv-goal-txt", "savings-progress-txt", "fin-forecast-summary", "fin-cal-day-detail"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = el.innerHTML.replace(/₽/g, sym);
    });
  }
};

bootstrapApp = async function() {
  await initDB();
  let loaded = await loadStateFromDB();
  if (!loaded) {
    try {
      const rawLS = localStorage.getItem(LS_BACKUP_KEY);
      if (rawLS) loaded = JSON.parse(rawLS);
    } catch (e) {}
  }
  state = loaded ? mergeWithDefaults(loaded) : defaultState();
  applyTheme(state.theme);
  checkNewDayRollover();
  saveState();
  renderAll();
  if (!state.onboardingCompleted) {
    openOnboardingWizard(false);
  } else {
    checkPartnerPmsNotice();
    if (state.uiPrefs.showHelperFab) setTimeout(() => { summonButler(); }, 900);
  }
};

// --- Стартовый экран онбординга (JSON-бэкап или настройка с нуля) ---
(function() {
  // ---------- 4. STARTUP ONBOARDING (JSON OR SCRATCH) ----------
  const _origOpenOb = window.openOnboardingWizard;
  window.openOnboardingWizard = function(isReopen = false) {
    if (_origOpenOb) _origOpenOb(isReopen);
    const addrInp = document.getElementById("ob-addr");
    if (addrInp) addrInp.value = (state.profile && state.profile.addressForm) || "";
    const calChk = document.getElementById("ob-mod-calories");
    if (calChk) calChk.checked = !(state.sectionConfig && state.sectionConfig.calories === false);
    goObStep(isReopen ? 1 : 0);
  };
  const _origGoObStep = window.goObStep;
  window.goObStep = function(step) {
    const p0 = document.getElementById("ob-pane-0");
    if (step === 0) {
      if (p0) p0.style.display = "block";
      [1, 2, 3].forEach(n => { const el = document.getElementById("ob-pane-" + n); if (el) el.style.display = "none"; });
      const titleEl = document.getElementById("ob-step-title");
      if (titleEl) titleEl.textContent = "Добро пожаловать";
      return;
    }
    if (p0) p0.style.display = "none";
    if (_origGoObStep) _origGoObStep(step);
  };
  const _origFinishOb = window.finishOnboarding;
  window.finishOnboarding = function() {
    const addr = (document.getElementById("ob-addr")?.value || "").trim();
    if (addr) state.profile.addressForm = addr;
    const calOn = document.getElementById("ob-mod-calories") ? document.getElementById("ob-mod-calories").checked : true;
    if (!state.sectionConfig) state.sectionConfig = {};
    state.sectionConfig.calories = calOn;
    if (_origFinishOb) _origFinishOb();
    applyCalorieVisibility();
    syncMaleCycleVisibility();
  };
})();

// --- Анкета быстрого выбора разделов в онбординге ---
(function() {
  // ---------- 5. INTUITIVE ONBOARDING QUESTIONNAIRE (PLANNER / ALL / CUSTOM PRIORITIES) ----------
  let obQuickMode = "all";

  window.syncObFitnessCheck = function(isOn) {
    const calChk = document.getElementById("ob-mod-calories");
    if (calChk) calChk.checked = !!isOn;
  };

  window.selectObQuickMode = function(mode) {
    obQuickMode = mode;
    ["planner", "all", "custom"].forEach(m => {
      const btn = document.getElementById("ob-mode-" + m);
      if (btn) btn.classList.toggle("active", m === mode);
    });
    const customBox = document.getElementById("ob-custom-priorities");
    if (customBox) customBox.style.display = mode === "custom" ? "block" : "none";

    const setChk = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!val;
    };

    if (mode === "planner") {
      setChk("ob-mod-farm", true);
      setChk("ob-mod-study", false);
      setChk("ob-mod-vuz", false);
      setChk("ob-mod-body", false);
      setChk("ob-mod-cycle", false);
      setChk("ob-mod-finance", false);
      setChk("ob-mod-calories", false);
    } else if (mode === "all") {
      const isMale = typeof obSelectedGender !== "undefined" && obSelectedGender === "male";
      const partnerOn = !!(document.getElementById("ob-partner-enabled")?.checked);
      setChk("ob-mod-farm", true);
      setChk("ob-mod-study", true);
      setChk("ob-mod-vuz", false);
      setChk("ob-mod-body", true);
      setChk("ob-mod-cycle", isMale ? partnerOn : true);
      setChk("ob-mod-finance", true);
      setChk("ob-mod-calories", true);
    }
  };

  const _origFinishObV210 = window.finishOnboarding;
  window.finishOnboarding = function() {
    const bodyFitnessOn = !!(document.getElementById("ob-mod-body")?.checked);
    const cycleHealthOn = !!(document.getElementById("ob-mod-cycle")?.checked);
    const vuzOn = !!(document.getElementById("ob-mod-vuz")?.checked);
    const studyOn = !!(document.getElementById("ob-mod-study")?.checked) || vuzOn;

    // If user enabled health/cycle without fitness, keep body tab visible but hide weight/steps
    if (cycleHealthOn && !bodyFitnessOn) {
      const bEl = document.getElementById("ob-mod-body");
      if (bEl) bEl.checked = true;
    }
    if (vuzOn) {
      const sEl = document.getElementById("ob-mod-study");
      if (sEl) sEl.checked = true;
    }

    if (typeof _origFinishObV210 === "function") _origFinishObV210();

    if (state && state.sectionConfig) {
      if (!state.sectionConfig.body) state.sectionConfig.body = {};
      state.sectionConfig.body.weight = bodyFitnessOn;
      state.sectionConfig.body.steps = bodyFitnessOn;
      state.sectionConfig.body.doctors = cycleHealthOn || bodyFitnessOn;
      state.sectionConfig.calories = bodyFitnessOn && !!(document.getElementById("ob-mod-calories")?.checked);
      if (!state.sectionConfig.nav) state.sectionConfig.nav = {};
      state.sectionConfig.nav.body = bodyFitnessOn || cycleHealthOn;
      state.sectionConfig.nav.study = studyOn;
      saveState();
      if (typeof applySectionVisibility === "function") applySectionVisibility();
      if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
      if (typeof applyCalorieVisibility === "function") applyCalorieVisibility();
      if (typeof renderAll === "function") renderAll();
    }
  };
})();
