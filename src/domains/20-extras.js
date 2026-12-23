// ==================== V6 EXTRA CONTROLLERS: FOOD, PMS, SHIFTS, MOVIES, REMINDERS ====================
function togglePmsNormMode() {
  state.pmsNormMode = !state.pmsNormMode;
  saveState();
  renderTodayCalorieWidget(todayStr());
  renderBody();
  showToast(state.pmsNormMode ? "Режим ПМС: ориентир до нормы" : "Возвращён обычный целевой коридор");
}

function claimKcalDayBonus() {
  const td = todayStr();
  const key = `kcal_goal_${td}`;
  if (actionAlreadyEarnedToday(key)) return;
  state.kcalBonusClaimedDate = td;
  earnAction(5, "Дневная норма КБЖУ выполнена", { dupKey: key });
}

function renderTodayCalorieWidget(td) {
  const tgt = getKbzhuTargets(td);
  const items = (state.foodLog || []).filter(e => e.date === td);
  const sum = items.reduce((acc, it) => {
    acc.kcal += (it.kcal || 0);
    acc.p += (it.p || 0);
    acc.f += (it.f || 0);
    acc.c += (it.c || 0);
    return acc;
  }, { kcal: 0, p: 0, f: 0, c: 0 });

  const lbl = document.getElementById("kcal-today-label");
  const mini = document.getElementById("kbzhu-today-mini");
  const slider = document.getElementById("kcal-day-slider");
  const pmsBtn = document.getElementById("btn-pms-norm-toggle");
  const bonusBtn = document.getElementById("btn-claim-kcal-bonus");

  if (pmsBtn) {
    const showNormBtn = tgt.isPmsWindow && (state.body.goalMode || "lose") !== "maintain";
    pmsBtn.style.display = showNormBtn ? "inline-flex" : "none";
    pmsBtn.classList.toggle("active", !!state.pmsNormMode);
    pmsBtn.textContent = state.pmsNormMode ? "Норма ✓" : "Питаться на норму";
  }
  if (bonusBtn) {
    const inCorridor = sum.kcal >= tgt.targetKcal * 0.85 && sum.kcal <= tgt.targetKcal * 1.08;
    const already = actionAlreadyEarnedToday(`kcal_goal_${td}`);
    bonusBtn.style.display = (inCorridor && !already) ? "inline-flex" : "none";
  }
  if (lbl) lbl.textContent = `${Math.round(sum.kcal)} / ${tgt.targetKcal} ккал`;
  if (mini) mini.textContent = `Б: ${Math.round(sum.p)}/${tgt.proteinG}г · Ж: ${Math.round(sum.f)}/${tgt.fatG}г · У: ${Math.round(sum.c)}/${tgt.carbsG}г`;
  if (slider) {
    slider.max = Math.max(tgt.targetKcal + 400, Math.round(sum.kcal));
    slider.value = Math.min(slider.max, Math.round(sum.kcal));
  }
}

let activeFoodCatFilter = "RECENT";
let expandedFoodCategory = null;
let foodEntryMode = "100g";
let foodKcalManualLocked = false;

function getFoodDiaryDate() {
  const inp = document.getElementById("food-diary-date");
  return (inp && inp.value) ? inp.value : todayStr();
}

function shiftFoodDiaryDate(delta) {
  const cur = getFoodDiaryDate();
  const next = addDaysToStr(cur, delta);
  const inp = document.getElementById("food-diary-date");
  if (inp) inp.value = next;
  renderFoodDiaryScreen();
}

function showFoodScreen(screen) {
  ["diary", "search", "entry", "dish-builder", "dish-log"].forEach(s => {
    const el = document.getElementById("food-screen-" + s);
    if (el) el.style.display = s === screen ? "block" : "none";
  });
  if (screen === "diary") renderFoodDiaryScreen();
  else if (screen === "search") renderFoodSearchScreen();
}

function openFoodModal() {
  const inp = document.getElementById("food-diary-date");
  if (inp) inp.value = todayStr();
  const sEl = document.getElementById("food-search");
  if (sEl) sEl.value = "";
  activeFoodCatFilter = "RECENT";
  expandedFoodCategory = null;
  showFoodScreen("diary");
  openModal("modal-food");
}

function renderFoodDiaryScreen() {
  const ds = getFoodDiaryDate();
  const tgt = getKbzhuTargets(ds);
  const list = (state.foodLog || []).filter(e => e.date === ds);
  const sum = list.reduce((acc, it) => {
    acc.kcal += (it.kcal || 0);
    acc.p += (it.p || 0);
    acc.f += (it.f || 0);
    acc.c += (it.c || 0);
    return acc;
  }, { kcal: 0, p: 0, f: 0, c: 0 });

  const eatenK = Math.round(sum.kcal);
  const remK = tgt.targetKcal - eatenK;
  document.getElementById("fd-kcal-summary").textContent = `${eatenK} / ${tgt.targetKcal} ккал`;
  const remEl = document.getElementById("fd-kcal-rem");
  if (remK >= 0) {
    remEl.textContent = `Осталось: ${remK} ккал`;
    remEl.style.color = "var(--success)";
  } else {
    remEl.textContent = `Превышение: +${Math.abs(remK)} ккал`;
    remEl.style.color = "var(--danger)";
  }
  const bar = document.getElementById("fd-kcal-bar");
  bar.style.width = Math.min(100, Math.round((eatenK / Math.max(1, tgt.targetKcal)) * 100)) + "%";
  bar.style.background = remK < 0 ? "var(--danger)" : "linear-gradient(90deg,var(--accent-btn),var(--accent-main))";

  document.getElementById("fd-p-txt").textContent = `${Math.round(sum.p)} / ${tgt.proteinG} г`;
  document.getElementById("fd-f-txt").textContent = `${Math.round(sum.f)} / ${tgt.fatG} г`;
  document.getElementById("fd-c-txt").textContent = `${Math.round(sum.c)} / ${tgt.carbsG} г`;
  document.getElementById("fd-p-bar").style.width = Math.min(100, Math.round((sum.p / Math.max(1, tgt.proteinG)) * 100)) + "%";
  document.getElementById("fd-f-bar").style.width = Math.min(100, Math.round((sum.f / Math.max(1, tgt.fatG)) * 100)) + "%";
  document.getElementById("fd-c-bar").style.width = Math.min(100, Math.round((sum.c / Math.max(1, tgt.carbsG)) * 100)) + "%";

  document.getElementById("fd-items-count").textContent = `${list.length} поз.`;
  document.getElementById("food-today-log").innerHTML = list.length ? list.map(e => `
    <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:9px 10px;">
      <div style="min-width:0; flex:1; cursor:pointer;" onclick="editFoodLogEntry(${e.id})">
        <div style="font-size:13px; font-weight:700;">${escapeHtml(e.name)} <span style="color:var(--text-muted); font-weight:400;">(${e.grams} г)</span></div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
          <strong style="color:var(--accent-soft);">${Math.round(e.kcal)} ккал</strong> · Б: ${e.p.toFixed(1)}г · Ж: ${e.f.toFixed(1)}г · У: ${e.c.toFixed(1)}г
        </div>
      </div>
      <div style="display:flex; gap:4px;">
        <button class="mini-icon" onclick="editFoodLogEntry(${e.id})" title="Изменить вес">✎</button>
        <button class="mini-icon" onclick="deleteFoodEntry(${e.id})" title="Удалить">✕</button>
      </div>
    </div>
  `).join("") : `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">За этот день записей пока нет. Нажми «+ Добавить еду», чтобы выбрать продукт из базы или вписать БЖУ.</div>`;
}

function getAllFoodCatalog() {
  const custom = (state.customFoods || []).map(x => ({ ...x, category: x.category || "Мои продукты", _isCustom: true }));
  const base = (BUNDLED_DATA.foods || []).map(x => ({ ...x, category: x.category || "Общее" }));
  return custom.concat(base);
}

function selectFoodCatTab(tabId) {
  activeFoodCatFilter = tabId;
  const sEl = document.getElementById("food-search");
  if (sEl && sEl.value) sEl.value = "";
  renderFoodSearchScreen();
}

function toggleFoodCategoryAccordion(catName) {
  expandedFoodCategory = expandedFoodCategory === catName ? null : catName;
  renderFoodSearchScreen();
}

function renderFoodSearchScreen() {
  const catalog = getAllFoodCatalog();
  const dishes = Array.isArray(state.customDishes) ? state.customDishes : [];
  const rawQ = (document.getElementById("food-search").value || "").trim().toLowerCase().replace(/ё/g, "е");
  const tokens = rawQ.split(/\s+/).filter(Boolean);

  if (!["RECENT", "DISHES", "CUSTOM", "CATEGORIES"].includes(activeFoodCatFilter)) {
    activeFoodCatFilter = "RECENT";
  }

  const tabs = [
    { id: "RECENT", label: "Недавнее" },
    { id: "DISHES", label: "Блюда" },
    { id: "CUSTOM", label: "Мои" },
    { id: "CATEGORIES", label: "Категории" }
  ];
  document.getElementById("food-cat-pills").innerHTML = tabs.map(t => `
    <button type="button" class="seg-pill ${activeFoodCatFilter === t.id ? "active" : ""}" onclick="selectFoodCatTab('${t.id}')">${t.label}</button>
  `).join("");

  const listBox = document.getElementById("food-search-list");

  const renderFoodItemRow = (f, idx) => `
    <div class="task-row" style="padding:8px 4px; cursor:pointer;" onclick="openFoodItemEntry(${idx})">
      <div style="min-width:0; flex:1;">
        <div style="font-size:13px; font-weight:700;">${escapeHtml(f.name)}${f._dishId ? ` <span class="tag-pill" style="font-size:10px;">блюдо</span>` : ""}</div>
        <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
          ${f.brand ? `<span class="tag-pill">${escapeHtml(f.brand)}</span> ` : ""}
          <span>на 100г: <strong>${f.kcal}</strong> ккал · Б: ${f.p} · Ж: ${f.f} · У: ${f.c}</span>
        </div>
      </div>
      <span class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px;">+ Выбрать</span>
    </div>`;

  // If user typed a search query, search across dishes + catalog immediately
  if (tokens.length) {
    const dishItems = dishes.map(d => ({
      name: d.name,
      category: "Блюда",
      kcal: d.per100 ? d.per100.kcal : 0,
      p: d.per100 ? d.per100.p : 0,
      f: d.per100 ? d.per100.f : 0,
      c: d.per100 ? d.per100.c : 0,
      _dishId: d.id
    }));
    const matches = dishItems.concat(catalog).filter(f => {
      const hay = `${f.name || ""} ${f.brand || ""} ${f.category || ""}`.toLowerCase().replace(/ё/g, "е");
      return tokens.every(tok => hay.includes(tok));
    }).slice(0, 60);
    window._lastFoodMatches = matches;
    if (!matches.length) {
      listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">Ничего не найдено. Нажмите «+ Своё» справа сверху, чтобы добавить продукт.</div>`;
      return;
    }
    listBox.innerHTML = matches.map((f, idx) => renderFoodItemRow(f, idx)).join("");
    return;
  }

  // Dishes tab
  if (activeFoodCatFilter === "DISHES") {
    listBox.innerHTML = typeof window.renderDishesTabHtml === "function" ? window.renderDishesTabHtml() : "";
    return;
  }

  // Categories accordion tab: show ONLY category headers; clicking expands products inside
  if (activeFoodCatFilter === "CATEGORIES") {
    const byCat = new Map();
    catalog.forEach(item => {
      if (item._isCustom) return;
      const cat = item.category || "Общее";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(item);
    });
    const catNames = [...byCat.keys()];
    const activeItems = expandedFoodCategory && byCat.has(expandedFoodCategory) ? byCat.get(expandedFoodCategory) : [];
    window._lastFoodMatches = activeItems;

    const chevDown = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
    const chevRight = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

    listBox.innerHTML = catNames.map(cat => {
      const isOpen = expandedFoodCategory === cat;
      return `
        <div class="food-cat-acc">
          <div class="food-cat-acc-head" onclick="toggleFoodCategoryAccordion('${escapeAttr(cat)}')">
            <span>${escapeHtml(cat)}</span>
            <span style="color:var(--text-muted); display:inline-flex;">${isOpen ? chevDown : chevRight}</span>
          </div>
          ${isOpen ? `<div class="food-cat-acc-body">${activeItems.map((f, idx) => renderFoodItemRow(f, idx)).join("")}</div>` : ""}
        </div>`;
    }).join("");
    return;
  }

  let pool = [];
  if (activeFoodCatFilter === "RECENT") {
    pool = (state.recentFoods || []).map(x => ({ ...x, category: "Недавнее" }));
  } else if (activeFoodCatFilter === "CUSTOM") {
    pool = catalog.filter(x => x._isCustom);
  }
  window._lastFoodMatches = pool;

  if (!pool.length) {
    const emptyMsg = activeFoodCatFilter === "RECENT"
      ? "Недавних продуктов пока нет. Найдите продукт через поиск или откройте вкладку «Категории»."
      : "Своих продуктов пока нет. Нажмите «+ Своё» справа сверху, чтобы добавить.";
    listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">${emptyMsg}</div>`;
    return;
  }

  listBox.innerHTML = pool.map((f, idx) => renderFoodItemRow(f, idx)).join("");
}

function setFoodEntryMode(mode) {
  foodEntryMode = mode;
  document.getElementById("fm-mode-100g").classList.toggle("active", mode === "100g");
  document.getElementById("fm-mode-portion").classList.toggle("active", mode === "portion");
  document.getElementById("fm-macros-header").textContent = mode === "100g"
    ? "Пищевая ценность на 100 г (Ккал считаются сами из БЖУ):"
    : "Пищевая ценность за всю порцию (введи Б, Ж, У — ккал посчитаются сами):";
  document.getElementById("fm-grams-section").style.display = mode === "100g" ? "block" : "none";
  updateFoodCalcPreview();
}

function setFoodGramsPreset(g) {
  document.getElementById("fm-grams").value = g;
  updateFoodCalcPreview();
}

function openFoodItemEntry(matchIdx) {
  const f = (window._lastFoodMatches || [])[matchIdx];
  if (!f) return;
  if (f._dishId && typeof window.openDishLogScreen === "function" && (state.customDishes || []).some(d => String(d.id) === String(f._dishId))) {
    window.openDishLogScreen(f._dishId);
    return;
  }
  document.getElementById("fm-edit-id").value = "";
  document.getElementById("fm-screen-title").textContent = "Добавить порцию";
  document.getElementById("fm-submit-btn").textContent = "Добавить в дневник";
  setFoodEntryMode("100g");
  document.getElementById("fm-name").value = f.name;
  document.getElementById("fm-p").value = f.p;
  document.getElementById("fm-f").value = f.f;
  document.getElementById("fm-c").value = f.c;
  document.getElementById("fm-kcal").value = f.kcal;
  foodKcalManualLocked = true;
  document.getElementById("fm-grams").value = "100";
  document.getElementById("fm-save-base").checked = false;
  updateFoodCalcPreview();
  showFoodScreen("entry");
  if (typeof window.applySavedPortionToFoodModal === "function") window.applySavedPortionToFoodModal();
}

function openCustomFoodEntry() {
  document.getElementById("fm-edit-id").value = "";
  document.getElementById("fm-screen-title").textContent = "Свой продукт / БЖУ";
  document.getElementById("fm-submit-btn").textContent = "Добавить в дневник";
  setFoodEntryMode("portion");
  document.getElementById("fm-name").value = document.getElementById("food-search").value.trim() || "";
  document.getElementById("fm-p").value = "";
  document.getElementById("fm-f").value = "";
  document.getElementById("fm-c").value = "";
  document.getElementById("fm-kcal").value = "";
  foodKcalManualLocked = false;
  document.getElementById("fm-grams").value = "100";
  document.getElementById("fm-save-base").checked = false;
  updateFoodCalcPreview();
  showFoodScreen("entry");
}

function editFoodLogEntry(entryId) {
  const e = (state.foodLog || []).find(x => x.id === entryId);
  if (!e) return;
  document.getElementById("fm-edit-id").value = e.id;
  document.getElementById("fm-screen-title").textContent = "Изменить запись";
  document.getElementById("fm-submit-btn").textContent = "Сохранить изменения";
  const g = e.grams || 100;
  setFoodEntryMode("100g");
  document.getElementById("fm-name").value = e.name;
  document.getElementById("fm-p").value = Math.round((e.p / g) * 1000) / 10;
  document.getElementById("fm-f").value = Math.round((e.f / g) * 1000) / 10;
  document.getElementById("fm-c").value = Math.round((e.c / g) * 1000) / 10;
  document.getElementById("fm-kcal").value = Math.round((e.kcal / g) * 1000) / 10;
  foodKcalManualLocked = true;
  document.getElementById("fm-grams").value = g;
  document.getElementById("fm-save-base").checked = false;
  updateFoodCalcPreview();
  showFoodScreen("entry");
}

function onMacroInputChanged() {
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  const calcKcal = Math.round(p * 4 + f * 9 + c * 4);
  const kcalInp = document.getElementById("fm-kcal");
  if (!foodKcalManualLocked || !kcalInp.value) {
    kcalInp.value = calcKcal > 0 ? calcKcal : "";
  }
  updateFoodCalcPreview();
}

function onKcalManualChanged() {
  const val = document.getElementById("fm-kcal").value.trim();
  foodKcalManualLocked = val.length > 0;
  updateFoodCalcPreview();
}

function applyMacroFormulaToKcal() {
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  document.getElementById("fm-kcal").value = Math.round(p * 4 + f * 9 + c * 4);
  foodKcalManualLocked = false;
  updateFoodCalcPreview();
}

function updateFoodCalcPreview() {
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  const macroKcal = Math.round(p * 4 + f * 9 + c * 4);
  const rawKcal = parseFloat(document.getElementById("fm-kcal").value);
  const effKcal = (!isNaN(rawKcal) && rawKcal >= 0) ? rawKcal : macroKcal;

  const fBox = document.getElementById("fm-macro-formula");
  if (fBox) {
    const mismatch = !isNaN(rawKcal) && Math.abs(rawKcal - macroKcal) > 2 && macroKcal > 0;
    fBox.innerHTML = `<span>По формуле БЖУ: ${p}×4 + ${f}×9 + ${c}×4 = <strong>${macroKcal} ккал</strong></span>` +
      (mismatch ? `<button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="applyMacroFormulaToKcal()">Взять ${macroKcal}</button>` : "");
  }

  const factor = foodEntryMode === "100g" ? ((parseFloat(document.getElementById("fm-grams").value) || 0) / 100) : 1;
  const totK = Math.round(effKcal * factor);
  const totP = (p * factor).toFixed(1);
  const totF = (f * factor).toFixed(1);
  const totC = (c * factor).toFixed(1);
  document.getElementById("fm-calc-preview").textContent = `${totK} ккал · Б: ${totP}г · Ж: ${totF}г · У: ${totC}г`;
}

function commitFoodEntry() {
  if (typeof window.rememberPortionFromFoodModal === "function") window.rememberPortionFromFoodModal();
  const editId = document.getElementById("fm-edit-id").value;
  const p = parseFloat(document.getElementById("fm-p").value) || 0;
  const f = parseFloat(document.getElementById("fm-f").value) || 0;
  const c = parseFloat(document.getElementById("fm-c").value) || 0;
  const macroKcal = Math.round(p * 4 + f * 9 + c * 4);
  const rawKcal = parseFloat(document.getElementById("fm-kcal").value);
  const effKcal = (!isNaN(rawKcal) && rawKcal >= 0) ? rawKcal : macroKcal;

  let name = document.getElementById("fm-name").value.trim();
  if (!name) {
    if (p > 0 || f > 0 || c > 0 || effKcal > 0) name = `КБЖУ (${p}/${f}/${c})`;
    else return uiAlert("Введи название или граммы БЖУ.");
  }

  const grams = foodEntryMode === "100g" ? (parseFloat(document.getElementById("fm-grams").value) || 100) : 100;
  const factor = foodEntryMode === "100g" ? (grams / 100) : 1;
  const entryObj = {
    name,
    grams: foodEntryMode === "100g" ? grams : Math.round(p + f + c) || 100,
    kcal: effKcal * factor,
    p: p * factor,
    f: f * factor,
    c: c * factor
  };

  if (editId) {
    const existing = (state.foodLog || []).find(x => String(x.id) === String(editId));
    if (existing) Object.assign(existing, entryObj);
  } else {
    state.foodLog.unshift({ id: Date.now(), date: getFoodDiaryDate(), ...entryObj });
  }

  const per100 = foodEntryMode === "100g"
    ? { name, kcal: effKcal, p, f, c }
    : { name, kcal: effKcal, p, f, c };

  state.recentFoods = [per100].concat(
    (state.recentFoods || []).filter(x => x.name.toLowerCase() !== name.toLowerCase())
  ).slice(0, 10);

  if (document.getElementById("fm-save-base").checked) {
    state.customFoods.unshift({ id: Date.now() + 1, category: "Мои продукты", ...per100 });
  }

  saveState();
  renderTodayCalorieWidget(todayStr());
  showFoodScreen("diary");
  showToast(`Записано: ${name} (${Math.round(entryObj.kcal)} ккал)`);
}

function deleteFoodEntry(id) {
  state.foodLog = (state.foodLog || []).filter(x => x.id !== id);
  saveState();
  renderTodayCalorieWidget(todayStr());
  renderFoodDiaryScreen();
}

function toggleWorkShift(ds) {
  if (!Array.isArray(state.workShifts)) state.workShifts = [];
  const idx = state.workShifts.indexOf(ds);
  if (idx === -1) state.workShifts.push(ds);
  else state.workShifts.splice(idx, 1);
  state.workShifts.sort();
  saveState(); renderProgressCalendar(); renderFinance();
}

function commitAutoShiftPayout(amount, label, dateStr = todayStr()) {
  if (!amount || amount <= 0) return;
  state.transactions.unshift({
    id: Date.now(),
    type: "income",
    amount,
    cat: "Зарплата",
    desc: label,
    date: dateStr
  });
  saveState(); renderAll();
  showToast(`Зачислено в доход: +${amount.toLocaleString("ru-RU")} ₽`);
}

function openSalaryConfigModal() {
  const sc = state.salaryConfig || {};
  document.getElementById("sal-shift-base").value = sc.shiftBaseRate !== undefined ? sc.shiftBaseRate : (sc.weekRate || 1500);
  document.getElementById("sal-day-rate").value = sc.dayRate !== undefined ? sc.dayRate : 1650;
  document.getElementById("sal-week-dow").value = sc.weekPayDow !== undefined ? sc.weekPayDow : 5;
  document.getElementById("sal-bonus-day").value = sc.bonusPayDay || 5;
  openModal("modal-salary-config");
}

function openSavingsFocus() {
  const acc = document.getElementById("fin-mod-plans");
  if (acc && acc.classList.contains("acc-collapsed")) acc.classList.remove("acc-collapsed");
  if (acc) acc.scrollIntoView({ behavior: "smooth", block: "start" });
}

function openMovieModal(editId = null) {
  document.getElementById("mv-edit-id").value = editId || "";
  if (editId) {
    const m = (state.movies || []).find(x => x.id === editId);
    if (!m) return;
    document.getElementById("mv-modal-title").textContent = "Редактировать фильм";
    document.getElementById("mv-title").value = m.title;
    document.getElementById("mv-status").value = m.watched ? "watched" : (m.status || "want");
    document.getElementById("mv-rating").value = m.rating || "";
    document.getElementById("mv-note").value = m.note || "";
  } else {
    document.getElementById("mv-modal-title").textContent = "Новый фильм или сериал";
    document.getElementById("mv-title").value = "";
    document.getElementById("mv-status").value = "want";
    document.getElementById("mv-rating").value = "";
    document.getElementById("mv-note").value = "";
  }
  openModal("modal-movie");
}

function saveMovieModal() {
  const editId = document.getElementById("mv-edit-id").value;
  const title = document.getElementById("mv-title").value.trim();
  if (!title) return uiAlert("Введи название фильма.");
  const status = document.getElementById("mv-status").value;
  const rating = document.getElementById("mv-rating").value.trim();
  const note = document.getElementById("mv-note").value.trim();
  const watched = status === "watched";
  if (!Array.isArray(state.movies)) state.movies = [];
  if (editId) {
    const m = state.movies.find(x => String(x.id) === String(editId));
    if (m) Object.assign(m, { title, status, watched, rating, note });
  } else {
    state.movies.unshift({ id: Date.now(), title, status, watched, rating, note });
  }
  saveState(); closeModal("modal-movie"); renderMoviesList();
  showToast("Фильм сохранён");
}

function toggleMovieWatched(id) {
  const m = (state.movies || []).find(x => x.id === id);
  if (m) {
    m.watched = !m.watched;
    m.status = m.watched ? "watched" : "want";
    saveState(); renderMoviesList();
  }
}

function deleteMovie(id) {
  SyncPolicy.noteDeleted(state, "movies", id);
  state.movies = (state.movies || []).filter(x => x.id !== id);
  saveState(); renderMoviesList();
}

function renderMoviesList() {
  const box = document.getElementById("movies-list");
  if (!box) return;
  const list = state.movies || [];
  if (!list.length) {
    box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:12px;">Список фильмов пока пуст. Нажми «+ Фильм», чтобы добавить.</div>`;
    return;
  }
  const statusLabels = { want: "В планах", watching: "Смотрю", watched: "Просмотрено" };
  box.innerHTML = list.map(m => `
    <div class="task-row">
      <div class="task-left" style="cursor:pointer;" onclick="toggleMovieWatched(${m.id})">
        <div class="chk ${m.watched ? 'done' : ''}">${m.watched ? '✓' : ''}</div>
        <div style="min-width:0;">
          <div class="task-name ${m.watched ? 'done' : ''}">${escapeHtml(m.title)}</div>
          <div class="task-meta">
            <span class="tag-pill">${statusLabels[m.status || (m.watched ? "watched" : "want")]}</span>
            ${m.rating ? `<span class="tag-pill">★ ${escapeHtml(m.rating)}/10</span>` : ""}
            ${m.note ? `<span>${escapeHtml(m.note)}</span>` : ""}
          </div>
        </div>
      </div>
      <div style="display:flex; gap:4px;">
        <button class="mini-icon" onclick="openMovieModal(${m.id})">✎</button>
        <button class="mini-icon" onclick="deleteMovie(${m.id})">✕</button>
      </div>
    </div>
  `).join("");
}

function deleteReminder(id) {
  SyncPolicy.noteDeleted(state, "reminders", id);
  state.reminders = (state.reminders || []).filter(x => x.id !== id);
  saveState();
  if (typeof window.renderTodayReminders === "function") window.renderTodayReminders();
}

function onTaskRepeatSelectChange() {
  const val = document.getElementById("nt-repeat").value;
  const w = document.getElementById("nt-month-day-wrap");
  if (w) w.style.display = val === "monthly" ? "block" : "none";
}

function renderAll() {
  if (typeof syncGlobalNavigation === "function") syncGlobalNavigation();
  document.getElementById("header-points").textContent = `${formatPts(state.points)} б.`;
  syncCornerWidgets();
  updateBackupStatusUI();
  applySectionVisibility();
  renderToday();
  renderFarm();
  renderVuz();
  renderRuVocabList();
  renderBooks();
  if (typeof renderMoviesList === "function") renderMoviesList();
  renderBody();
  renderFinance();
  renderQuests();
  renderCompass();
  if (typeof curSym === "function") {
    const sym = curSym();
    if (sym !== "₽") {
      ["budget-numbers", "budget-badge", "fin-balance", "fin-inc", "fin-exp", "fin-invested", "fin-exp-goal-txt", "fin-inv-goal-txt", "savings-progress-txt", "fin-forecast-summary", "fin-cal-day-detail"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = el.innerHTML.replace(/₽/g, sym);
      });
    }
  }
}

window.addEventListener("DOMContentLoaded", () => bootstrapApp());
