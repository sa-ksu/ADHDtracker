// ==================== V2.10.5: FULL UPDATE (AI HELPERS, PUSHES, CYCLE, DOB+CHECKUPS, ANALYSES FOLDERS+IDB, NO-FARM, UI FIXES) ====================
(function () {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const HELPER_CHAT_URL = SUPABASE_URL + "/functions/v1/helper-chat";
  const HEALTH_TPL_URL = "https://raw.githubusercontent.com/sa-ksu/ADHDtracker/main/www/data/health-templates.json";

  // ---------- 0. STYLES FOR NEW UI ----------
  function injectV2105Styles() {
    if (document.getElementById("v2105-styles")) return;
    const st = document.createElement("style");
    st.id = "v2105-styles";
    st.textContent = `
      .today-plan-hdr { display:flex; flex-direction:column; gap:8px; margin-bottom:10px; }
      .today-plan-row1 { display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .today-plan-row2 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; }
      .today-plan-row2 .btn { width:100%; padding:7px 6px; font-size:11.5px; white-space:nowrap; }
      body.no-farm-mode #header-points-pill,
      body.no-farm-mode #nav-btn-farm,
      body.no-farm-mode #budget-badge,
      body.no-farm-mode #btn-claim-budget,
      body.no-farm-mode #btn-claim-kcal-bonus,
      body.no-farm-mode #steps-points-badge,
      body.no-farm-mode #nt-pts-wrap,
      body.no-farm-mode .pts-hide-when-no-farm { display:none !important; }
      body.no-budget-widget .today-budget-col { display:none !important; }
      body.no-budget-widget .today-ring-grid-single { grid-template-columns:1fr !important; justify-items:center !important; }
      #modal-med-file-view .modal-sheet { width:98vw !important; max-width:98vw !important; height:94vh !important; max-height:94vh !important; border-radius:16px; }
      .mfv-zoom-wrap { width:100%; height:100%; overflow:auto; display:flex; align-items:center; justify-content:center; }
      .mfv-zoom-img { max-width:100%; transition:transform 0.15s ease; transform-origin:center center; border-radius:8px; }
      .med-folder-card { background:rgba(128,128,128,0.06); border:1px solid var(--border-color); border-radius:12px; padding:9px 10px; margin-bottom:8px; }
      .med-subfolder-card { margin-left:10px; margin-top:6px; padding-left:9px; border-left:2px solid var(--border-strong); }
      .settings-gear-card { margin-top:14px; border:1px solid var(--border-strong); background:rgba(128,128,128,0.08); }
    `;
    document.head.appendChild(st);
  }

  // ---------- 1. SEPARATE INDEXEDDB FOR HEAVY MEDICAL FILE BLOBS ----------
  const BLOB_DB_NAME = "Tracker2000MedBlobsV1";
  let blobDb = null;
  function openBlobDb() {
    if (blobDb) return Promise.resolve(blobDb);
    return new Promise((res) => {
      try {
        const req = indexedDB.open(BLOB_DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const d = e.target.result;
          if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs");
        };
        req.onsuccess = (e) => { blobDb = e.target.result; res(blobDb); };
        req.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  async function putMedBlob(id, dataUrl) {
    const d = await openBlobDb();
    if (!d) return false;
    return new Promise((res) => {
      const tx = d.transaction("blobs", "readwrite");
      tx.objectStore("blobs").put(dataUrl, String(id));
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
    });
  }
  async function getMedBlob(id) {
    const d = await openBlobDb();
    if (!d) return null;
    return new Promise((res) => {
      const tx = d.transaction("blobs", "readonly");
      const r = tx.objectStore("blobs").get(String(id));
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => res(null);
    });
  }
  async function delMedBlob(id) {
    const d = await openBlobDb();
    if (!d) return;
    try {
      const tx = d.transaction("blobs", "readwrite");
      tx.objectStore("blobs").delete(String(id));
    } catch (e) {}
  }

  // ---------- 2. SCROLL TOP ON VIEW SWITCH ----------
  const _origSwitchView = window.switchView;
  window.switchView = function (viewId, navEl) {
    if (typeof _origSwitchView === "function") _origSwitchView(viewId, navEl);
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  // ---------- 3. CLEAN TODAY PLAN HEADER ----------
  function fixTodayPlanHeader() {
    const modeBtn = document.getElementById("mode-pill-btn");
    const focusBtn = document.getElementById("btn-adhd-focus");
    if (!modeBtn || !focusBtn) return;
    const hdr = modeBtn.closest(".card-header");
    if (!hdr || hdr.dataset.v2105Fixed === "1") return;
    hdr.dataset.v2105Fixed = "1";
    const titleEl = hdr.querySelector(".card-title");
    const btns = [...hdr.querySelectorAll("button")].filter((b) => b.id !== "mode-pill-btn");
    hdr.className = "today-plan-hdr";
    hdr.removeAttribute("style");
    const r1 = document.createElement("div");
    r1.className = "today-plan-row1";
    if (titleEl) r1.appendChild(titleEl);
    r1.appendChild(modeBtn);
    const r2 = document.createElement("div");
    r2.className = "today-plan-row2";
    btns.forEach((b) => r2.appendChild(b));
    hdr.innerHTML = "";
    hdr.appendChild(r1);
    hdr.appendChild(r2);
  }

  // ---------- 4. TOTAL POINTS / FARM HIDING & BUDGET WIDGET DECOUPLING ----------
  function isFarmEnabled() {
    return !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.farm === false);
  }

  function scrubPointsUI() {
    const farmOn = isFarmEnabled();
    document.body.classList.toggle("no-farm-mode", !farmOn);
    if (!farmOn) {
      document.querySelectorAll("#today-list span, #single-focus-pane div, #calendar-day-detail .tag-pill, #recurring-list span, #doctors-list span, #bl-pane-list div, #bl-pane-energy div, #gram-catalog-view button").forEach((el) => {
        const txt = (el.textContent || "").trim();
        if (/^[+\-−]?\s*\d+(?:[.,]\d+)?\s*б\.?$/.test(txt) || /^\(\+\d+(?:[.,]\d+)?\s*б\.\)$/.test(txt)) {
          el.classList.add("pts-hide-when-no-farm");
        }
      });
      const savLine = document.getElementById("savings-progress-txt")?.parentElement;
      if (savLine) savLine.classList.add("pts-hide-when-no-farm");
      const avgLbl = document.getElementById("steps-avg-label");
      if (avgLbl && avgLbl.textContent.includes("б.")) {
        avgLbl.textContent = avgLbl.textContent.replace(/\s*·\s*15 б\. за 10 000.*$/, "");
      }
      const bonusInp = document.getElementById("set-daily-bonus")?.parentElement;
      if (bonusInp) bonusInp.classList.add("pts-hide-when-no-farm");
    }

    // Separate Finance module toggle from Today budget widget toggle
    const finOn = !(state && state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.finance === false);
    const budgetWidgetOn = !(state && state.todayWidgets && state.todayWidgets.budget === false);
    document.body.classList.toggle("no-finance-mode", !finOn);
    document.body.classList.toggle("no-budget-widget", !(finOn && budgetWidgetOn));
  }

  // ---------- 5. HIGH-ENERGY / RESOURCE TASKS FIX (NO KICKOUT + INSTANT DELETE) ----------
  let _returnToEnergyModal = false;

  window.openNewHighEnergyTask = function () {
    _returnToEnergyModal = true;
    closeModal("modal-backlog");
    if (typeof openTaskModal === "function") {
      openTaskModal(null, "", 5, null, "");
      const chk = document.getElementById("nt-high-energy");
      if (chk) chk.checked = true;
    }
  };

  const _origSaveTask = window.saveTask;
  window.saveTask = function () {
    if (typeof _origSaveTask === "function") _origSaveTask();
    if (_returnToEnergyModal) {
      _returnToEnergyModal = false;
      openBacklogAndTemplates("energy");
    }
  };

  window.deleteBacklogItem = function (id) {
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "tasks", id);
    state.tasks = (state.tasks || []).filter((x) => String(x.id) !== String(id));
    saveState();
    if (typeof renderBacklogList === "function") renderBacklogList();
    if (typeof renderHighEnergyPool === "function") renderHighEnergyPool();
    if (typeof renderToday === "function") renderToday();
    showToast("Дело удалено");
  };

  // ---------- 6. ORIENTIRS BATCH LIST INPUT ----------
  function upgradeOrientirModal() {
    const inp = document.getElementById("ci-text");
    if (!inp || inp.tagName === "TEXTAREA") return;
    const ta = document.createElement("textarea");
    ta.id = "ci-text";
    ta.className = "textarea";
    ta.style.minHeight = "120px";
    ta.placeholder = "Введи один пункт или вставь сразу весь список (каждый пункт с новой строки)...";
    inp.replaceWith(ta);
  }

  window.addCompassItem = function () {
    const secId = document.getElementById("ci-sec")?.value;
    const raw = (document.getElementById("ci-text")?.value || "").trim();
    if (!raw) return;
    const lines = raw.split(/\r?\n/).map((s) => s.replace(/^[\s•\-*—\d.)]+/, "").trim()).filter(Boolean);
    const sec = (state.orientirs || []).find((s) => s.id === secId);
    if (sec && lines.length) {
      sec.items.push(...lines);
      document.getElementById("ci-text").value = "";
      saveState();
      closeModal("modal-compass-item");
      renderCompass();
      showToast(lines.length > 1 ? `Добавлено пунктов: ${lines.length}` : "Ориентир добавлен");
    }
  };

  // ---------- 7. CYCLE: "СИЛЬНАЯ БОЛЬ" + UNPLANNED MEDICATIONS ----------
  const _origRenderCycleBar = window.renderCycleDayBar;
  window.renderCycleDayBar = function () {
    if (typeof _origRenderCycleBar === "function") _origRenderCycleBar();
    const bar = document.getElementById("cycle-selected-day-bar");
    if (!bar || !state) return;
    const ds = typeof selectedCycleDayStr === "string" ? selectedCycleDayStr : todayStr();
    if (!state.cycle.logs) state.cycle.logs = {};
    const log = state.cycle.logs[ds] || { symptoms: [], note: "", unplannedMeds: [] };

    // Add "Сильная боль" chip right after "Тянет живот"
    const chips = [...bar.querySelectorAll(".seg-pill")];
    const hasSevere = chips.some((c) => c.textContent.trim() === "Сильная боль");
    const pullChip = chips.find((c) => c.textContent.trim() === "Тянет живот");
    if (!hasSevere && pullChip && pullChip.parentElement) {
      const sp = document.createElement("span");
      const active = (log.symptoms || []).includes("Сильная боль");
      sp.className = `seg-pill ${active ? "active" : ""}`;
      sp.style.cssText = "padding:4px 9px; font-size:11px; border-color:var(--danger);";
      sp.textContent = "Сильная боль";
      sp.onclick = () => toggleCycleSymptom(ds, "Сильная боль");
      pullChip.parentElement.insertBefore(sp, pullChip.nextSibling);
    }

    // Unplanned medications block
    if (!document.getElementById("cycle-unplanned-meds-box")) {
      const meds = Array.isArray(log.unplannedMeds) ? log.unplannedMeds : [];
      const box = document.createElement("div");
      box.id = "cycle-unplanned-meds-box";
      box.style.cssText = "margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-color);";
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
          <span style="font-size:11.5px; font-weight:700;">Незапланированные лекарства</span>
          <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="addUnplannedMedForDay('${ds}')">+ Лекарство</button>
        </div>
        ${meds.length ? meds.map((m, idx) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:11.5px; padding:3px 0;">
            <span>• <b>${escapeHtml(m.name)}</b>${m.dose ? " (" + escapeHtml(m.dose) + ")" : ""}${m.time ? " в " + escapeHtml(m.time) : ""}</span>
            <button type="button" class="mini-icon" style="width:20px; height:20px; font-size:10px;" onclick="removeUnplannedMedForDay('${ds}', ${idx})">✕</button>
          </div>
        `).join("") : `<div style="font-size:11px; color:var(--text-muted);">Не принимались (полезно фиксировать при сильной боли или для врача).</div>`}
      `;
      bar.appendChild(box);
    }
  };

  window.addUnplannedMedForDay = async function (ds) {
    const name = await uiPrompt("Какое лекарство принимала (например: Ибупрофен, Но-шпа):", "", "Незапланированное лекарство");
    if (!name || !name.trim()) return;
    const dose = await uiPrompt("Дозировка и время (например: 400 мг в 14:30, можно пусто):", "", "Детали приёма");
    if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "", unplannedMeds: [] };
    if (!Array.isArray(state.cycle.logs[ds].unplannedMeds)) state.cycle.logs[ds].unplannedMeds = [];
    state.cycle.logs[ds].unplannedMeds.push({ name: name.trim(), dose: (dose || "").trim(), time: new Date().toTimeString().slice(0, 5) });
    saveState();
    renderCycleCalendar();
  };

  window.removeUnplannedMedForDay = function (ds, idx) {
    if (state.cycle.logs[ds] && Array.isArray(state.cycle.logs[ds].unplannedMeds)) {
      state.cycle.logs[ds].unplannedMeds.splice(idx, 1);
      saveState();
      renderCycleCalendar();
    }
  };

  const _origGynSummary = window.showGynecologistSummary;
  window.showGynecologistSummary = function () {
    const medLines = [];
    Object.entries(state.cycle.logs || {}).forEach(([ds, l]) => {
      if (l && Array.isArray(l.unplannedMeds) && l.unplannedMeds.length) {
        medLines.push(`${ds}: ${l.unplannedMeds.map((m) => m.name + (m.dose ? " " + m.dose : "")).join(", ")}`);
      }
    });
    if (!medLines.length && typeof _origGynSummary === "function") return _origGynSummary();
    const blocks = typeof getCycleBlocks === "function" ? getCycleBlocks() : [];
    const lastBlk = blocks[blocks.length - 1];
    uiAlert(
      `Сводка для врача:\n• Последние месячные: ${lastBlk ? `${lastBlk.start} — ${lastBlk.end} (${lastBlk.duration} дн.)` : state.cycle.lastStart || "—"}\n• Средняя длина цикла: ${state.cycle.length || 28} дн.\n• Незапланированные лекарства:\n${medLines.slice(-10).join("\n")}`
    );
  };

  // ---------- 8. DATE OF BIRTH + MALE/FEMALE BMR FIX + CLOUD HEALTH TEMPLATES ----------
  function calcAgeFromDob(dobStr, fallbackAge) {
    if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return parseInt(fallbackAge, 10) || 26;
    const [y, m, d] = dobStr.split("-").map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
    return Math.max(0, age);
  }

  function injectDobInProfile() {
    const ageInp = document.getElementById("prof-age");
    if (!ageInp || document.getElementById("prof-dob")) return;
    const wrap = ageInp.parentElement;
    const lbl = wrap.querySelector("label");
    if (lbl) lbl.textContent = "Дата рождения";
    const dob = document.createElement("input");
    dob.type = "date";
    dob.id = "prof-dob";
    dob.className = "input";
    dob.value = (state && state.profile && state.profile.dob) || "";
    dob.onchange = () => {
      if (dob.value) {
        ageInp.value = calcAgeFromDob(dob.value, ageInp.value);
      }
    };
    ageInp.style.display = "none";
    wrap.appendChild(dob);
  }

  // Fix BMR gender constant (+5 for male, -161 for female) & use DOB age
  const _origGetKbzhu = window.getKbzhuTargets;
  window.getKbzhuTargets = function (dateStr = todayStr()) {
    if (state && state.profile && state.profile.dob) {
      state.profile.age = calcAgeFromDob(state.profile.dob, state.profile.age);
    }
    const res = typeof _origGetKbzhu === "function" ? _origGetKbzhu(dateStr) : null;
    if (res && state && state.profile && state.profile.gender === "male") {
      // Original formula subtracted 161; male Mifflin-St Jeor adds +5 (diff +166)
      res.bmr += 166;
      res.tdee += 166;
      const pctVal = typeof state.body.deficitPct === "number" ? state.body.deficitPct : 15;
      const gm = state.body.goalMode || "lose";
      res.targetKcal = gm === "lose" ? Math.round(res.tdee * Math.max(0.5, 1 - pctVal / 100)) : gm === "gain" ? Math.round(res.tdee * (1 + pctVal / 100)) : res.tdee;
    }
    return res;
  };

  // Fallback embedded health templates (loaded from cloud JSON first, falls back here if offline)
  const FALLBACK_HEALTH_TEMPLATES = {
    version: 1,
    groups: [
      { id: "v_adult", category: "Прививки (18+)", minAge: 18, maxAge: 120, gender: "all", title: "Прививки для взрослых (18+)", prep: "Нацкалендарь РФ (Приказ № 1122н) + платные рекомендации", groups: [
        { title: "Обязательные по ОМС", subitems: ["Дифтерия и столбняк (АДС-М) — каждые 10 лет (24, 34, 44...)", "Грипп — ежегодно осенью", "Корь (до 35 лет, если нет 2 прививок)", "Краснуха (женщинам до 25 лет)", "Гепатит B (до 55 лет, если не прививались)"] },
        { title: "Платные рекомендации врачей", subitems: ["Пневмококк (60+ или хронические болезни)", "Клещевой энцефалит (при выездах на природу)", "Опоясывающий лишай (после 50 лет)", "Антитела IgG к кори и ветрянке"] }
      ]},
      { id: "c_18_34", category: "Чекапы (18–34)", minAge: 18, maxAge: 34, gender: "all", title: "Чекап и диспансеризация (18–34 года)", prep: "Приказ Минздрава № 404н. Профосмотр ежегодно, диспансеризация раз в 3 года.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["Анкета, рост, вес, ИМТ, талия, давление", "Глюкоза и общий холестерин крови", "Флюорография (раз в 2 года)", "Осмотр кожи, щитовидки, лимфоузлов, терапевт", "ЭКГ и глазное давление (при первом визите)", "Антитела к гепатиту С (с 25 лет раз в 10 лет)", "Гинеколог / уролог и репродуктивный скрининг (ежегодно)", "Онкоцитология шейки матки (раз в 3 года) и ВПЧ (с 21 года раз в 5 лет)"] },
        { title: "Что проверить платно", subitems: ["Стоматолог и профгигиена (раз в 6–12 мес.)", "Кровь: ферритин, витамин D, ТТГ", "ВИЧ, сифилис, гепатиты B и C", "УЗИ брюшной полости, почек, щитовидки (раз в 2–3 года)", "УЗИ молочных желез и малого таза (женщинам раз в год)", "Дерматоскопия родинок"] }
      ]},
      { id: "c_35_39", category: "Чекапы (35–39)", minAge: 35, maxAge: 39, gender: "all", title: "Чекап и диспансеризация (35–39 лет)", prep: "Всё из 18–34 + ежегодное ЭКГ и липидограмма.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["Базовый профосмотр + глюкоза, холестерин, флюорография", "ЭКГ в покое — теперь ежегодно", "Гинеколог / уролог и онкоцитология по графику"] },
        { title: "Что проверить платно", subitems: ["Липидограмма (ЛПНП и ЛПВП)", "УЗИ сосудов шеи (БЦА) ближе к 40 годам", "Ферритин, витамин D, ТТГ, УЗИ органов"] }
      ]},
      { id: "c_40_44", category: "Чекапы (40–44)", minAge: 40, maxAge: 44, gender: "all", title: "Ежегодная диспансеризация (40–44 года)", prep: "С 40 лет диспансеризация по ОМС доступна каждый год + 1 оплачиваемый выходной.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["ОАК, глюкоза, холестерин, глазное давление, ЭКГ ежегодно", "Кал на скрытую кровь (раз в 2 года)", "Маммография (женщинам с 40 лет раз в 2 года)"] },
        { title: "Что проверить платно", subitems: ["Гликированный гемоглобин (HbA1c)", "Биохимия крови (АЛТ, АСТ, билирубин, креатинин, мочевая кислота)", "Колоноскопия (обсудить с врачом с 45 лет)"] }
      ]},
      { id: "c_45_64", category: "Чекапы (45–64)", minAge: 45, maxAge: 64, gender: "all", title: "Диспансеризация (45–64 года)", prep: "Ежегодная диспансеризация + ЭГДС в 45 лет.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["ЭГДС / гастроскопия (однократно в 45 лет)", "ПСА (мужчинам в 45, 50, 55, 60, 64 года)", "УЗИ сосудов шеи при факторах риска", "ОАК, ЭКГ, глазное давление, кал на скрытую кровь, маммография"] },
        { title: "Что проверить платно", subitems: ["УЗИ сердца (ЭхоКГ раз в 2–3 года)", "Денситометрия костей (женщинам в менопаузе)", "Низкодозовая КТ лёгких (для курильщиков)"] }
      ]},
      { id: "c_65_plus", category: "Чекапы (65+)", minAge: 65, maxAge: 120, gender: "all", title: "Диспансеризация (65+ лет)", prep: "Ежегодно: кал на скрытую кровь, скрининг старческой астении, гериатр.", groups: [
        { title: "По ОМС и платно", subitems: ["Кал на скрытую кровь ежегодно", "Анкетирование на астению, память и слух", "Офтальмолог с осмотром глазного дна ежегодно", "Аудиометрия, витамин B12 и фолиевая кислота"] }
      ]},
      { id: "child_all", category: "Детям (0–17 лет)", minAge: 0, maxAge: 17, gender: "all", title: "Детские прививки и профосмотры (0–17 лет)", prep: "Приказы № 1122н и № 514н.", groups: [
        { title: "Прививки по ОМС (0–14 лет)", subitems: ["Роддом: Гепатит B (1), БЦЖ-М (3–7 дн.)", "1–6 мес: Гепатит B, Пневмококк, АКДС, Полиомиелит, ХИБ", "12–20 мес: Корь-краснуха-паротит, ревакцинации", "6–7 и 14 лет: АДС-М, ревакцинация ККП и полиомиелита", "Платно: Ротавирус (до 12 нед.), Менактра, Ветрянка, Гепатит А, ВПЧ (9–13 лет)"] },
        { title: "Профосмотры по ОМС", subitems: ["1 мес: 5 видов УЗИ + специалисты", "1, 3, 6, 7, 10, 15–17 лет: ОАК, ОАМ, профильные врачи, ЭКГ", "Ежегодно 1–17 лет: Манту (до 7) / Диаскинтест (8–17), педиатр, стоматолог"] }
      ]},
      { id: "oms_rights", category: "Памятка ОМС", minAge: 0, maxAge: 120, gender: "all", title: "Права по ОМС и налоговый вычет 13%", prep: "Запись через Госуслуги или номер 122.", groups: [
        { title: "Что положено по закону", subitems: ["Оплачиваемый выходной на диспансеризацию (ст. 185.1 ТК РФ): до 40 лет 1 день раз в 3 года, с 40 лет — ежегодно, предпенсионерам — 2 дня", "Углубленная диспансеризация через 60 дней после COVID-19", "Налоговый вычет 13% за платные анализы, чекапы и вакцины (нужен договор и справка из клиники)"] }
      ]}
    ]
  };

  let cachedHealthTpls = null;
  async function loadHealthTemplates() {
    if (cachedHealthTpls) return cachedHealthTpls;
    try {
      const r = await fetch(HEALTH_TPL_URL + "?t=" + Date.now(), { cache: "no-store" });
      if (r.ok) {
        const rawJson = await r.json();
        if (rawJson && Array.isArray(rawJson.packs)) {
          rawJson.groups = rawJson.packs.map((p) => ({
            ...p,
            groups: (p.groups || []).map((g) => ({
              title: g.title,
              subitems: (g.items || g.subitems || []).map((it) => (typeof it === "string" ? it : it.name))
            }))
          }));
        }
        cachedHealthTpls = rawJson;
        return cachedHealthTpls;
      }
    } catch (e) {}
    cachedHealthTpls = FALLBACK_HEALTH_TEMPLATES;
    return cachedHealthTpls;
  }

  window.openHealthTemplatesModal = async function () {
    const data = await loadHealthTemplates();
    const userAge = calcAgeFromDob(state.profile?.dob, state.profile?.age);
    let modal = document.getElementById("modal-health-tpls");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-health-tpls";
      modal.className = "modal-backdrop";
      modal.innerHTML = `<div class="modal-sheet"><div class="modal-title"><span>Облачные шаблоны здоровья</span><button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-health-tpls')">✕</button></div><div id="htpl-body"></div></div>`;
      document.body.appendChild(modal);
    }
    const renderBody = (onlyMyAge) => {
      const importedIds = new Set((state.doctors || []).filter((d) => d.templateId).map((d) => d.templateId));
      const list = (data.groups || []).filter((g) => !onlyMyAge || (userAge >= g.minAge && userAge <= g.maxAge));
      document.getElementById("htpl-body").innerHTML = `
        <div class="pill-row" style="margin-bottom:10px;">
          <button type="button" class="seg-pill ${onlyMyAge ? "active" : ""}" id="htpl-f-my">Под мой возраст (${userAge} лет)</button>
          <button type="button" class="seg-pill ${!onlyMyAge ? "active" : ""}" id="htpl-f-all">Все возрасты (включая детей)</button>
        </div>
        ${list.map((g) => {
          const added = importedIds.has(g.id);
          return `
            <div class="sub-card" style="margin-bottom:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <div style="min-width:0; flex:1;">
                  <div style="font-weight:700; font-size:13px;">${escapeHtml(g.title)}</div>
                  <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(g.prep || "")}</div>
                </div>
                ${added
                  ? `<button type="button" class="btn btn-danger btn-pill" onclick="removeHealthTemplate('${g.id}')">Убрать</button>`
                  : `<button type="button" class="btn btn-pill" onclick="importHealthTemplate('${g.id}')">Загрузить</button>`}
              </div>
            </div>`;
        }).join("")}
      `;
      document.getElementById("htpl-f-my").onclick = () => renderBody(true);
      document.getElementById("htpl-f-all").onclick = () => renderBody(false);
    };
    window._rerenderHealthTplModal = () => renderBody(true);
    renderBody(true);
    openModal("modal-health-tpls");
  };

  window.importHealthTemplate = async function (tplId) {
    const data = await loadHealthTemplates();
    const tpl = (data.groups || []).find((g) => g.id === tplId);
    if (!tpl) return;
    if ((state.doctors || []).some((d) => d.templateId === tplId)) return;
    const isMale = state.profile && state.profile.gender === "male";
    const doc = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      templateId: tplId,
      name: tpl.title,
      prep: tpl.prep || "",
      groups: (tpl.groups || []).map((gr, gi) => ({
        id: Date.now() + gi + 10,
        title: gr.title,
        subitems: (gr.subitems || [])
          .filter((txt) => !(isMale && /маммограф|гинеколог|шейки матки|молочных желез|краснуха \(женщинам/i.test(txt)))
          .map((txt, si) => ({ id: Date.now() + gi * 100 + si + 50, name: txt, pts: 0, done: false }))
      }))
    };
    state.doctors.unshift(doc);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон загружен во вкладку Врачи");
  };

  window.removeHealthTemplate = function (tplId) {
    state.doctors = (state.doctors || []).filter((d) => d.templateId !== tplId);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон удалён целиком");
  };

  // ---------- 9. ANALYSES: FOLDERS + SUBFOLDERS + DATES + FULLSCREEN ZOOM + INDEXEDDB ----------
  function ensureMedFolders() {
    if (!Array.isArray(state.medFolders)) state.medFolders = [];
    if (!Array.isArray(state.medicalFiles)) state.medicalFiles = [];
  }

  window.createMedicalFolder = async function (parentId = "") {
    ensureMedFolders();
    const label = parentId ? "Название подпапки (например: Ортодонт или УЗИ):" : "Название папки врача (например: Стоматолог, Гинеколог):";
    const name = await uiPrompt(label, "", "Новая папка анализов");
    if (!name || !name.trim()) return;
    state.medFolders.push({ id: "mf_" + Date.now(), name: name.trim(), parentId: parentId || "" });
    saveState();
    renderMedicalFilesList();
  };

  window.deleteMedicalFolder = async function (folderId) {
    if (!await uiConfirm("Удалить папку? Файлы внутри переместятся в общий список.")) return;
    ensureMedFolders();
    state.medFolders = state.medFolders.filter((f) => f.id !== folderId && f.parentId !== folderId);
    state.medicalFiles.forEach((f) => { if (f.folderId === folderId) f.folderId = ""; });
    saveState();
    renderMedicalFilesList();
  };

  window.handleMedicalFileUpload = async function (input, presetFolderId = "") {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      input.value = "";
      return uiAlert("Файл слишком большой (максимум 15 МБ).");
    }
    ensureMedFolders();
    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const title = await uiPrompt("Название анализа или заключения:", defaultTitle);
    if (title === null) { input.value = ""; return; }
    const fileDate = (await uiPrompt("Дата анализа (ГГГГ-ММ-ДД):", todayStr())) || todayStr();

    let folderId = presetFolderId || "";
    if (!folderId && state.medFolders.length) {
      const folderNames = state.medFolders.map((f, i) => `${i + 1}. ${f.name}`).join("\n");
      const pick = await uiPrompt(`Номер папки (или оставь пустым для «Общее»):\n${folderNames}`, "");
      const idx = parseInt(pick, 10) - 1;
      if (!isNaN(idx) && state.medFolders[idx]) folderId = state.medFolders[idx].id;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const id = Date.now();
      const kb = Math.max(1, Math.round(file.size / 1024));
      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${kb} КБ`;
      const savedInIdb = await putMedBlob(id, reader.result);
      state.medicalFiles.unshift({
        id,
        title: (title || defaultTitle).trim(),
        folderId,
        fileName: file.name,
        mime: file.type || "application/octet-stream",
        sizeLabel,
        date: fileDate.trim() || todayStr(),
        inIdb: savedInIdb,
        dataUrl: savedInIdb ? "" : reader.result
      });
      saveState();
      renderMedicalFilesList();
      showToast("Анализ сохранён");
    };
    reader.readAsDataURL(file);
    input.value = "";
  };

  window.renderMedicalFilesList = function () {
    ensureMedFolders();
    const files = [...state.medicalFiles].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const cntEl = document.getElementById("med-files-cnt");
    const box = document.getElementById("med-files-list");
    if (cntEl) cntEl.textContent = files.length;
    if (!box) return;

    const renderFileRow = (f) => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid var(--border-color);">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="openMedicalFileViewer(${f.id})">
          <div style="font-weight:700; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(f.title)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(f.date || "")} · ${escapeHtml(f.sizeLabel || "")}</div>
        </div>
        <div style="display:flex; gap:4px; flex-shrink:0;">
          <button type="button" class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10.5px;" onclick="openMedicalFileViewer(${f.id})">Открыть</button>
          <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:10.5px;" onclick="deleteMedicalFile(${f.id})">✕</button>
        </div>
      </div>`;

    const topFolders = state.medFolders.filter((f) => !f.parentId);
    let html = `
      <div style="display:flex; gap:6px; margin-bottom:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-ghost btn-pill" style="font-size:11px; padding:4px 9px;" onclick="createMedicalFolder('')">+ Папка врача</button>
        <button type="button" class="btn btn-ghost btn-pill" style="font-size:11px; padding:4px 9px;" onclick="openHealthTemplatesModal()">Шаблоны чекапов и прививок</button>
      </div>`;

    topFolders.forEach((fol) => {
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      const folFiles = files.filter((f) => f.folderId === fol.id);
      html += `
        <div class="med-folder-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
            <strong style="font-size:13px;">📁 ${escapeHtml(fol.name)}</strong>
            <div style="display:flex; gap:4px;">
              <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="createMedicalFolder('${fol.id}')">+ Подпапка</button>
              <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteMedicalFolder('${fol.id}')">✕</button>
            </div>
          </div>
          ${folFiles.map(renderFileRow).join("")}
          ${subs.map((sf) => {
            const sfFiles = files.filter((f) => f.folderId === sf.id);
            return `
              <div class="med-subfolder-card">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;">
                  <span style="font-size:12px; font-weight:700; color:var(--accent-soft);">↳ ${escapeHtml(sf.name)}</span>
                  <button type="button" class="mini-icon" style="width:20px; height:20px; font-size:9.5px;" onclick="deleteMedicalFolder('${sf.id}')">✕</button>
                </div>
                ${sfFiles.length ? sfFiles.map(renderFileRow).join("") : `<div style="font-size:10.5px; color:var(--text-muted);">Пусто</div>`}
              </div>`;
          }).join("")}
        </div>`;
    });

    const unfiled = files.filter((f) => !f.folderId || !state.medFolders.some((fol) => fol.id === f.folderId));
    if (unfiled.length) {
      html += `<div style="font-size:11px; color:var(--text-muted); margin:6px 0 3px;">Без папки:</div>` + unfiled.map(renderFileRow).join("");
    } else if (!topFolders.length) {
      html += `<div style="font-size:11.5px; color:var(--text-muted); text-align:center; padding:8px;">Создай папку врача или загрузи фото/PDF анализа.</div>`;
    }
    box.innerHTML = html;
  };

  let _mfvZoom = 1;
  window.openMedicalFileViewer = async function (id) {
    ensureMedFolders();
    const f = state.medicalFiles.find((x) => x.id === id);
    if (!f) return;
    const dataUrl = f.inIdb ? (await getMedBlob(f.id)) || f.dataUrl : f.dataUrl;
    if (!dataUrl) return uiAlert("Файл не найден в памяти устройства.");
    _mfvZoom = 1;
    document.getElementById("mfv-title").textContent = f.title;
    document.getElementById("mfv-meta").textContent = `${f.date || ""} · ${f.fileName || ""} · ${f.sizeLabel || ""}`;
    const body = document.getElementById("mfv-body");
    if (f.mime && f.mime.startsWith("image/")) {
      body.innerHTML = `
        <div style="display:flex; justify-content:center; gap:8px; margin-bottom:8px;">
          <button type="button" class="btn btn-ghost btn-pill" onclick="setMfvZoom(-0.25)">−</button>
          <button type="button" class="btn btn-ghost btn-pill" onclick="setMfvZoom(0)">100%</button>
          <button type="button" class="btn btn-ghost btn-pill" onclick="setMfvZoom(0.25)">+</button>
        </div>
        <div class="mfv-zoom-wrap"><img id="mfv-img" class="mfv-zoom-img" src="${dataUrl}" alt="${escapeHtml(f.title)}"></div>`;
    } else {
      body.innerHTML = `<div class="sub-card" style="padding:18px; font-size:13px; color:var(--text-muted);">Документ «${escapeHtml(f.fileName)}» (${escapeHtml(f.sizeLabel)}). Нажми «Открыть / Поделиться» ниже.</div>`;
    }
    const dl = document.getElementById("mfv-download");
    if (dl) {
      dl.href = dataUrl;
      dl.download = f.fileName || f.title + ".bin";
      dl.onclick = async (ev) => {
        try {
          const Cap = window.Capacitor;
          const FS = Cap && Cap.Plugins && Cap.Plugins.Filesystem;
          const Share = Cap && Cap.Plugins && Cap.Plugins.Share;
          if (Cap && typeof Cap.isNativePlatform === "function" && Cap.isNativePlatform() && FS && Share) {
            ev.preventDefault();
            const b64 = String(dataUrl).split(",")[1] || "";
            const safeName = (f.fileName || (f.title + ".pdf")).replace(/[^a-zA-Z0-9а-яА-Я._-]/g, "_");
            const res = await FS.writeFile({ path: safeName, data: b64, directory: "CACHE" });
            await Share.share({ title: f.title, url: res.uri, dialogTitle: "Открыть или отправить анализ" });
          }
        } catch (e) {}
      };
    }
    const delBtn = document.getElementById("mfv-delete-btn");
    if (delBtn) {
      delBtn.onclick = async () => {
        await window.deleteMedicalFile(f.id);
        closeModal("modal-med-file-view");
      };
    }
    openModal("modal-med-file-view");
  };

  window.setMfvZoom = function (delta) {
    _mfvZoom = delta === 0 ? 1 : Math.max(0.5, Math.min(3, _mfvZoom + delta));
    const img = document.getElementById("mfv-img");
    if (img) img.style.transform = `scale(${_mfvZoom})`;
  };

  window.deleteMedicalFile = async function (id) {
    if (!await uiConfirm("Удалить этот файл из анализов?")) return;
    await delMedBlob(id);
    state.medicalFiles = (state.medicalFiles || []).filter((x) => x.id !== id);
    saveState();
    renderMedicalFilesList();
    showToast("Файл удалён");
  };

  // ---------- 10. PROFILE SETTINGS GEAR BLOCK (BOTTOM OF PROFILE) ----------
  function injectSettingsGearInProfile() {
    const pane = document.getElementById("set-pane-general");
    if (!pane || document.getElementById("v2105-settings-gear")) return;
    const farmOn = isFarmEnabled();
    const card = document.createElement("div");
    card.id = "v2105-settings-gear";
    card.className = "sub-card settings-gear-card";
    card.innerHTML = `
      <div style="display:flex; align-items:center; gap:7px; font-weight:800; font-size:13.5px; margin-bottom:10px;">
        <span>⚙ Настройки и разделы</span>
      </div>
      <label style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; margin-bottom:10px; cursor:pointer;">
        <span>Система баллов и вкладка «Фарм»</span>
        <input type="checkbox" id="v2105-chk-farm" ${farmOn ? "checked" : ""} onchange="toggleFarmModuleTotal(this.checked)">
      </label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('modal-settings'); openSectionConfig('all');">Вкладки и модули</button>
        <button type="button" class="btn btn-ghost btn-sm" onclick="closeModal('modal-settings'); openOnboardingWizard(true);">Анкета разделов</button>
      </div>
    `;
    pane.appendChild(card);

    // Fix broken v210 button if present
    const brokenObBtn = document.getElementById("btn-reopen-onboarding-v210");
    if (brokenObBtn) {
      brokenObBtn.onclick = () => {
        closeModal("modal-settings");
        if (typeof openOnboardingWizard === "function") openOnboardingWizard(true);
      };
    }
  }

  window.toggleFarmModuleTotal = function (on) {
    if (!state.sectionConfig) state.sectionConfig = {};
    if (!state.sectionConfig.nav) state.sectionConfig.nav = {};
    state.sectionConfig.nav.farm = !!on;
    saveState();
    if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
    if (typeof renderAll === "function") renderAll();
    scrubPointsUI();
    showToast(on ? "Баллы и Фарм включены" : "Баллы скрыты везде (вернуть можно в Настройках)");
  };

  // ---------- 11. AKAKIY / ALFRED / JARVIS: HEADER RESTORE, AI CHAT, ACTIONS & LOCAL NOTIFICATIONS ----------
  function ensureHelperVisibleInHeader() {
    if (!state || !state.uiPrefs) return;
    const wrap = document.getElementById("corner-helper-wrap");
    if (wrap && state.uiPrefs.showHelperFab !== false) {
      wrap.classList.remove("dismissed");
      wrap.style.display = "inline-flex";
    }
  }

  // Fix broken v11 buildContextualHelperPhrase (t.title -> t.name, t.isMed -> t.medKey, g.items -> g.subitems)
  window.buildContextualHelperPhrase = function () {
    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const p = (h && h.persona) || "akakiy";
    const addr = (state.profile && state.profile.addressForm && state.profile.addressForm.trim()) || (state.profile && state.profile.name) || "хозяйка";
    const hr = new Date().getHours();
    const td = todayStr();
    const openTasks = (state.tasks || []).filter((t) => !t.done && t.date === td && !t.medKey);
    const dueMeds = (state.tasks || []).filter((t) => !t.done && t.date === td && !!t.medKey);

    if (dueMeds.length) {
      if (p === "akakiy") return `Ой, ${addr}, Акакий на часы глянул — не забудьте принять «${dueMeds[0].name}»!`;
      if (p === "jarvis") return `${addr}, активное напоминание о приёме препарата: ${dueMeds[0].name}.`;
      return `Позвольте напомнить, ${addr}: пора принять «${dueMeds[0].name}».`;
    }
    if (hr >= 18) {
      if (!openTasks.length) {
        if (p === "akakiy") return `Всё-всё закрыто, ${addr}! Акакий счастлив, можно отдыхать со спокойной душой.`;
        if (p === "jarvis") return `Добрый вечер, ${addr}. План дня выполнен полностью.`;
        return `Добрый вечер, ${addr}. Безупречный день — все задачи закрыты.`;
      }
      const names = openTasks.slice(0, 3).map((t) => `«${t.name}»`).join(", ");
      if (p === "akakiy") return `Добрый вечер, ${addr}! Осталось совсем чуть-чуть: ${names}. Может, закроем хоть одно, чтобы хвостов не копить?`;
      if (p === "jarvis") return `Добрый вечер, ${addr}. Незакрытых задач: ${openTasks.length} (${names}).`;
      return `Добрый вечер, ${addr}. На сегодня ещё значатся: ${names}.`;
    }
    if (openTasks.length) {
      if (p === "akakiy") return `${addr}, Акакий всё записал: в плане ${openTasks.length} дел, начнём с «${openTasks[0].name}»?`;
      if (p === "jarvis") return `${addr}, активных задач: ${openTasks.length}. Приоритет: «${openTasks[0].name}».`;
      return `К вашим услугам, ${addr}. В плане на сегодня ${openTasks.length} дел, ближайшее — «${openTasks[0].name}».`;
    }
    return p === "akakiy" ? `Акакий на посту, ${addr}! План чист, как стёклышко.` : `На данный момент все задачи закрыты, ${addr}.`;
  };

  function executeHelperActions(actions) {
    if (!Array.isArray(actions) || !actions.length) return;
    const td = todayStr();
    actions.forEach((act) => {
      if (!act || !act.type) return;
      if (act.type === "add_task" && act.name) {
        state.tasks.push({
          id: Date.now() + Math.random(),
          name: String(act.name).trim(),
          pts: isFarmEnabled() ? (parseFloat(act.pts) || 5) : 0,
          done: false,
          date: act.date || td,
          time: act.time || "",
          highEnergy: false,
          postpones: 0
        });
      } else if (act.type === "complete_task" && act.query) {
        const q = String(act.query).toLowerCase();
        const t = (state.tasks || []).find((x) => !x.done && (x.name || "").toLowerCase().includes(q));
        if (t && typeof toggleTask === "function") toggleTask(t.id);
      } else if (act.type === "cancel_task" && act.query) {
        const q = String(act.query).toLowerCase();
        if (window.SyncPolicy) (state.tasks || []).filter((x) => !x.done && (x.name || "").toLowerCase().includes(q)).forEach((x) => SyncPolicy.noteDeleted(state, "tasks", x.id));
        state.tasks = (state.tasks || []).filter((x) => x.done || !(x.name || "").toLowerCase().includes(q));
      } else if (act.type === "add_reminder" && act.title) {
        if (!Array.isArray(state.reminders)) state.reminders = [];
        state.reminders.push({ id: Date.now() + Math.random(), title: String(act.title).trim(), freq: act.freq || "once", when: String(act.when || td) });
      } else if (act.type === "start_reader_timer") {
        const mins = Math.max(1, parseInt(act.minutes, 10) || 15);
        if (typeof readerTimerPresetMin !== "undefined") {
          readerTimerPresetMin = mins;
          readerTimerRemSec = mins * 60;
          state.readerTimerPresetMin = mins;
          if (typeof toggleReaderManualTimer === "function" && !readerTimerInterval) toggleReaderManualTimer();
        }
      }
    });
    saveState();
    if (typeof renderAll === "function") renderAll();
    scheduleNativeHelperNotifications();
  }

  // Wire helper chat to Supabase Edge Function helper-chat + paperclip for attaching analyses
  function enhanceHelperChatModal() {
    const msgEl = document.getElementById("bc-user-msg");
    if (!msgEl || document.getElementById("bc-attach-analysis-btn")) return;
    const bar = document.createElement("div");
    bar.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;";
    bar.innerHTML = `
      <label id="bc-attach-analysis-btn" class="btn btn-ghost btn-pill" style="cursor:pointer; font-size:11px; padding:4px 9px;">
        <span>📎 Прикрепить анализ</span>
        <input type="file" accept="image/*,.pdf,.doc,.docx,.txt" style="display:none;" onchange="handleMedicalFileUpload(this)">
      </label>
      <span style="font-size:10.5px; color:var(--text-muted);">ИИ-помощник (OpenRouter)</span>
    `;
    msgEl.parentNode.insertBefore(bar, msgEl);
  }

  const _origProcessButler = window.processButlerInput;
  window.processButlerInput = async function () {
    const inp = document.getElementById("bc-user-msg");
    const replyBox = document.getElementById("bc-reply-box");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return;

    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const addr = (state.profile && state.profile.addressForm) || (state.profile && state.profile.name) || "хозяйка";
    const td = todayStr();
    const ctx = {
      today: td,
      time: new Date().toTimeString().slice(0, 5),
      tasksToday: (state.tasks || []).filter((t) => t.date === td).map((t) => ({ name: t.name, done: t.done, time: t.time })),
      reminders: (state.reminders || []).slice(0, 10)
    };

    if (replyBox) replyBox.textContent = "Думаю...";
    if (inp) inp.value = "";

    try {
      const res = await fetch(HELPER_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
        body: JSON.stringify({ message: raw, persona: h.persona || "akakiy", addressForm: addr, context: ctx })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.reply) {
          if (replyBox) replyBox.textContent = data.reply;
          executeHelperActions(data.actions || []);
          if (typeof summonButler === "function") summonButler(data.reply);
          return;
        }
      }
    } catch (e) {}

    // Offline fallback to local handler
    if (inp) inp.value = raw;
    if (typeof _origProcessButler === "function") _origProcessButler();
  };

  // Native Local Notifications (4 daily check-ins + exact times for tasks/meds)
  async function scheduleNativeHelperNotifications() {
    try {
      const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN || !state || state.uiPrefs?.showHelperFab === false) return;
      const perm = await LN.requestPermissions();
      if (!perm || perm.display !== "granted") return;

      const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Акакий", persona: "akakiy" };
      const addr = (state.profile && state.profile.addressForm) || "хозяйка";
      const notifs = [
        { id: 9001, title: h.name, body: `Доброе утро, ${addr}! Пора взглянуть на план дня.`, schedule: { on: { hour: 9, minute: 0 }, repeats: true } },
        { id: 9002, title: h.name, body: `${addr}, середина дня — проверим, что уже закрыто?`, schedule: { on: { hour: 14, minute: 0 }, repeats: true } },
        { id: 9003, title: h.name, body: `Добрый вечер, ${addr}. Остались дела на сегодня — загляни в трекер.`, schedule: { on: { hour: 18, minute: 0 }, repeats: true } },
        { id: 9004, title: h.name, body: `${addr}, вечерняя сверка: отметим выполненное и можно отдыхать.`, schedule: { on: { hour: 21, minute: 0 }, repeats: true } }
      ];

      const td = todayStr();
      const now = Date.now();
      let tid = 9100;
      (state.tasks || []).filter((t) => t.date === td && !t.done && t.time).forEach((t) => {
        const at = new Date(`${td}T${t.time}:00`);
        if (at.getTime() > now) {
          notifs.push({ id: tid++, title: h.name, body: `${t.medKey ? "Приём лекарства" : "По расписанию"} (${t.time}): ${t.name}`, schedule: { at } });
        }
      });

      await LN.schedule({ notifications: notifs });
    } catch (e) {}
  }

  // ---------- 12. HIDDEN BUGS FIXES (CSS VARS, CURRENCY, COLD-START DEEP LINK) ----------
  const _origSaveSettings = window.saveSettings;
  window.saveSettings = function () {
    const dobEl = document.getElementById("prof-dob");
    if (dobEl && dobEl.value) {
      state.profile.dob = dobEl.value;
      state.profile.age = calcAgeFromDob(dobEl.value, state.profile.age);
    }
    if (typeof _origSaveSettings === "function") _origSaveSettings();
    ensureHelperVisibleInHeader();
    scrubPointsUI();
    scheduleNativeHelperNotifications();
  };

  if (window.TodayScreen && typeof TodayScreen.after === "function") {
    TodayScreen.after(function () {
      fixTodayPlanHeader();
      scrubPointsUI();
    });
  }

  const _origRenderFinance = window.renderFinance;
  window.renderFinance = function () {
    if (typeof _origRenderFinance === "function") _origRenderFinance();
    const chartBox = document.getElementById("fin-chart-bars");
    if (chartBox && typeof curSym === "function" && curSym() !== "₽") {
      chartBox.innerHTML = chartBox.innerHTML.replace(/₽/g, curSym());
    }
    scrubPointsUI();
  };

  const _origOpenModal = window.openModal;
  window.openModal = function (id) {
    if (id === "modal-settings") {
      injectDobInProfile();
      injectSettingsGearInProfile();
    } else if (id === "modal-compass-item") {
      upgradeOrientirModal();
    } else if (id === "modal-butler-chat") {
      enhanceHelperChatModal();
    }
    if (typeof _origOpenModal === "function") _origOpenModal(id);
    scrubPointsUI();
  };

  // Cold-start deep link check for password reset
  async function checkColdStartRecoveryLink() {
    try {
      const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (CapApp && typeof CapApp.getLaunchUrl === "function") {
        const res = await CapApp.getLaunchUrl();
        if (res && res.url && res.url.includes("reset-password") && typeof window.openNewPasswordModal === "function") {
          window.openNewPasswordModal();
        }
      }
    } catch (e) {}
  }

  function initV2105() {
    injectV2105Styles();
    fixTodayPlanHeader();
    ensureHelperVisibleInHeader();
    scrubPointsUI();
    checkColdStartRecoveryLink();
    setTimeout(scheduleNativeHelperNotifications, 2500);
    if (window.Persist && typeof Persist.afterSave === "function") {
      let _notifTimer = null;
      Persist.afterSave(function () {
        clearTimeout(_notifTimer);
        _notifTimer = setTimeout(scheduleNativeHelperNotifications, 1500);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initV2105);
  } else {
    setTimeout(initV2105, 500);
  }
})();
