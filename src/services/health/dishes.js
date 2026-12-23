/**
 * Конструктор блюд и рецептов для счётчика калорий:
 * сборка из ингредиентов, итоговый вес готового блюда (с учётом уварки/разварки),
 * деление на порции, редактирование сохранённых блюд и запись в дневник порциями или граммами.
 */
(function () {
  let dishDraft = null; // { id, name, ingredients: [], portions, cookedWeightG }
  let dishLogTarget = null; // dish object being logged to diary
  let dishLogMode = "portion"; // portion | grams
  let dishIngPickerResults = [];

  function ensureDishes() {
    if (!state) return [];
    if (!Array.isArray(state.customDishes)) state.customDishes = [];
    return state.customDishes;
  }

  function calcDishNutrition(ingredients, portions, cookedWeightG) {
    const list = Array.isArray(ingredients) ? ingredients : [];
    let rawWeight = 0, totK = 0, totP = 0, totF = 0, totC = 0;
    list.forEach((ing) => {
      const g = Math.max(0, parseFloat(ing.grams) || 0);
      rawWeight += g;
      const f = g / 100;
      totK += (parseFloat(ing.kcal100) || 0) * f;
      totP += (parseFloat(ing.p100) || 0) * f;
      totF += (parseFloat(ing.f100) || 0) * f;
      totC += (parseFloat(ing.c100) || 0) * f;
    });
    const effCooked = (cookedWeightG && cookedWeightG > 0) ? cookedWeightG : (rawWeight > 0 ? rawWeight : 100);
    const effPortions = Math.max(0.1, parseFloat(portions) || 1);
    const r1 = (v) => Math.round(v * 10) / 10;

    return {
      rawWeightG: Math.round(rawWeight),
      cookedWeightG: Math.round(effCooked),
      portions: effPortions,
      total: { kcal: Math.round(totK), p: r1(totP), f: r1(totF), c: r1(totC) },
      per100: {
        kcal: Math.round((totK / effCooked) * 100),
        p: r1((totP / effCooked) * 100),
        f: r1((totF / effCooked) * 100),
        c: r1((totC / effCooked) * 100)
      },
      perPortion: {
        grams: Math.round(effCooked / effPortions),
        kcal: Math.round(totK / effPortions),
        p: r1(totP / effPortions),
        f: r1(totF / effPortions),
        c: r1(totC / effPortions)
      }
    };
  }

  window.renderDishesTabHtml = function () {
    const list = ensureDishes();
    const topBtn = `
      <button type="button" class="btn btn-sm" style="width:100%; margin-bottom:10px;" onclick="openDishBuilder(null)">+ Создать блюдо</button>
    `;
    if (!list.length) {
      return topBtn + `
        <div class="sub-card" style="text-align:center; padding:18px; font-size:12px; color:var(--text-muted); line-height:1.45;">
          Сохранённых блюд пока нет. Нажмите «+ Создать блюдо», соберите его из ингредиентов, укажите порции или итоговый вес после готовки — рецепт сохранится для повторного использования и редактирования.
        </div>`;
    }
    return topBtn + list.map((d) => {
      const calc = calcDishNutrition(d.ingredients, d.portions, d.cookedWeightG);
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px; margin-bottom:7px;">
          <div style="min-width:0; flex:1; cursor:pointer;" onclick="openDishLogScreen(${d.id})">
            <div style="font-size:13.5px; font-weight:700;">${escapeHtml(d.name)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
              1 из ${calc.portions} порц. (${calc.perPortion.grams} г): <strong style="color:var(--accent-soft);">${calc.perPortion.kcal} ккал</strong> · Б:${calc.perPortion.p} Ж:${calc.perPortion.f} У:${calc.perPortion.c}
            </div>
            <div style="font-size:10.5px; color:var(--text-muted); margin-top:1px;">
              На 100 г готового: ${calc.per100.kcal} ккал · Вес выхода: ${calc.cookedWeightG} г
            </div>
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button type="button" class="mini-icon" onclick="openDishBuilder(${d.id})" title="Редактировать блюдо">✎</button>
            <button type="button" class="mini-icon" onclick="deleteCustomDish(${d.id})" title="Удалить блюдо">✕</button>
          </div>
        </div>`;
    }).join("");
  };

  window.openDishBuilder = function (editId) {
    if (editId) {
      const existing = ensureDishes().find((x) => String(x.id) === String(editId));
      if (!existing) return;
      dishDraft = {
        id: existing.id,
        name: existing.name || "",
        ingredients: JSON.parse(JSON.stringify(existing.ingredients || [])),
        portions: existing.portions || 1,
        cookedWeightG: existing.cookedWeightG || ""
      };
    } else {
      dishDraft = {
        id: null,
        name: "",
        ingredients: [],
        portions: 4,
        cookedWeightG: ""
      };
    }

    const titleEl = document.getElementById("db-screen-title");
    if (titleEl) titleEl.textContent = dishDraft.id ? "Редактировать блюдо" : "Новое блюдо";
    const nameEl = document.getElementById("db-name");
    const portEl = document.getElementById("db-portions");
    const cookEl = document.getElementById("db-cooked-weight");
    const srchEl = document.getElementById("db-ing-search");
    if (nameEl) nameEl.value = dishDraft.name;
    if (portEl) portEl.value = String(dishDraft.portions);
    if (cookEl) cookEl.value = dishDraft.cookedWeightG ? String(dishDraft.cookedWeightG) : "";
    if (srchEl) srchEl.value = "";
    const resBox = document.getElementById("db-ing-results");
    if (resBox) resBox.innerHTML = "";

    renderDishBuilderIngredients();
    updateDishBuilderSummary();
    if (typeof showFoodScreen === "function") showFoodScreen("dish-builder");
  };

  window.searchDishIngredients = function () {
    const q = (document.getElementById("db-ing-search")?.value || "").trim().toLowerCase().replace(/ё/g, "е");
    const box = document.getElementById("db-ing-results");
    if (!box) return;
    if (q.length < 2) {
      box.innerHTML = "";
      dishIngPickerResults = [];
      return;
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const catalog = typeof getAllFoodCatalog === "function" ? getAllFoodCatalog() : [];
    const matches = catalog.filter((f) => {
      const hay = `${f.name || ""} ${f.brand || ""} ${f.category || ""}`.toLowerCase().replace(/ё/g, "е");
      return tokens.every((t) => hay.includes(t));
    }).slice(0, 12);
    dishIngPickerResults = matches;

    if (!matches.length) {
      box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); padding:6px 2px;">Ингредиент не найден в базе.</div>`;
      return;
    }
    box.innerHTML = matches.map((f, idx) => `
      <div class="task-row" style="padding:6px 4px; cursor:pointer;" onclick="addIngredientToDish(${idx})">
        <div style="min-width:0; flex:1;">
          <div style="font-size:12.5px; font-weight:700;">${escapeHtml(f.name)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${f.kcal} ккал · Б:${f.p} Ж:${f.f} У:${f.c}</div>
        </div>
        <span class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;">+ 100 г</span>
      </div>`).join("");
  };

  window.addIngredientToDish = function (idx) {
    if (!dishDraft) return;
    const f = dishIngPickerResults[idx];
    if (!f) return;
    dishDraft.ingredients.push({
      name: f.name,
      grams: 100,
      kcal100: parseFloat(f.kcal) || 0,
      p100: parseFloat(f.p) || 0,
      f100: parseFloat(f.f) || 0,
      c100: parseFloat(f.c) || 0
    });
    const srchEl = document.getElementById("db-ing-search");
    if (srchEl) srchEl.value = "";
    const box = document.getElementById("db-ing-results");
    if (box) box.innerHTML = "";
    renderDishBuilderIngredients();
    updateDishBuilderSummary();
  };

  window.updateDishIngredientGrams = function (idx, val) {
    if (!dishDraft || !dishDraft.ingredients[idx]) return;
    dishDraft.ingredients[idx].grams = Math.max(0, parseFloat(val) || 0);
    updateDishBuilderSummary();
  };

  window.removeDishIngredient = function (idx) {
    if (!dishDraft) return;
    dishDraft.ingredients.splice(idx, 1);
    renderDishBuilderIngredients();
    updateDishBuilderSummary();
  };

  function renderDishBuilderIngredients() {
    const box = document.getElementById("db-ing-list");
    if (!box || !dishDraft) return;
    if (!dishDraft.ingredients.length) {
      box.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); padding:6px 0;">Ингредиенты ещё не добавлены — найдите продукты в строке выше.</div>`;
      return;
    }
    box.innerHTML = dishDraft.ingredients.map((ing, idx) => `
      <div style="display:flex; align-items:center; gap:6px; padding:5px 0; border-bottom:1px solid var(--border-color);">
        <div style="min-width:0; flex:1;">
          <div style="font-size:12.5px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(ing.name)}</div>
          <div style="font-size:10px; color:var(--text-muted);">${ing.kcal100} ккал / 100 г</div>
        </div>
        <input type="number" min="0" step="any" class="input" style="width:74px; margin:0; padding:4px 6px; font-size:12px; text-align:right;" value="${ing.grams}" oninput="updateDishIngredientGrams(${idx}, this.value)">
        <span style="font-size:11px; color:var(--text-muted);">г</span>
        <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="removeDishIngredient(${idx})">✕</button>
      </div>`).join("");
  }

  window.applyDishYieldFactor = function (factor) {
    if (!dishDraft) return;
    const rawW = dishDraft.ingredients.reduce((s, x) => s + (parseFloat(x.grams) || 0), 0);
    if (rawW <= 0) return showToast("Сначала добавьте ингредиенты");
    const nextW = Math.round(rawW * factor);
    const cookEl = document.getElementById("db-cooked-weight");
    if (cookEl) cookEl.value = String(nextW);
    updateDishBuilderSummary();
  };

  window.updateDishBuilderSummary = function () {
    if (!dishDraft) return;
    const portions = parseFloat(document.getElementById("db-portions")?.value) || 1;
    const cookedVal = parseFloat(document.getElementById("db-cooked-weight")?.value);
    const calc = calcDishNutrition(dishDraft.ingredients, portions, isNaN(cookedVal) ? 0 : cookedVal);

    const rawEl = document.getElementById("db-raw-summary");
    if (rawEl) {
      rawEl.textContent = `Сырой вес: ${calc.rawWeightG} г · Всего: ${calc.total.kcal} ккал (Б:${calc.total.p} Ж:${calc.total.f} У:${calc.total.c})`;
    }
    const cookEl = document.getElementById("db-cooked-weight");
    if (cookEl) cookEl.placeholder = calc.rawWeightG > 0 ? `${calc.rawWeightG} (как сырое)` : "Авто по сырым";

    const prevEl = document.getElementById("db-calc-preview");
    if (prevEl) {
      prevEl.innerHTML = `
        <div style="font-size:12px; margin-bottom:3px;">
          <strong>1 порция (${calc.perPortion.grams} г):</strong>
          <span style="color:var(--accent-soft); font-weight:800;">${calc.perPortion.kcal} ккал</span> · Б:${calc.perPortion.p} Ж:${calc.perPortion.f} У:${calc.perPortion.c}
        </div>
        <div style="font-size:11px; color:var(--text-muted);">
          На 100 г готового: <strong>${calc.per100.kcal} ккал</strong> · Б:${calc.per100.p} Ж:${calc.per100.f} У:${calc.per100.c}
        </div>`;
    }
  };

  window.saveCustomDish = function () {
    if (!dishDraft) return;
    const name = (document.getElementById("db-name")?.value || "").trim();
    if (!name) return uiAlert("Введите название блюда.");
    if (!dishDraft.ingredients.length) return uiAlert("Добавьте хотя бы один ингредиент.");

    const portions = Math.max(0.1, parseFloat(document.getElementById("db-portions")?.value) || 1);
    const rawCooked = parseFloat(document.getElementById("db-cooked-weight")?.value);
    const calc = calcDishNutrition(dishDraft.ingredients, portions, (!isNaN(rawCooked) && rawCooked > 0) ? rawCooked : 0);

    const dishObj = {
      id: dishDraft.id || Date.now(),
      name,
      ingredients: dishDraft.ingredients,
      rawWeightG: calc.rawWeightG,
      cookedWeightG: calc.cookedWeightG,
      portions: calc.portions,
      per100: calc.per100,
      perPortion: calc.perPortion
    };

    const list = ensureDishes();
    if (dishDraft.id) {
      const idx = list.findIndex((x) => String(x.id) === String(dishDraft.id));
      if (idx !== -1) list[idx] = dishObj;
      else list.unshift(dishObj);
    } else {
      list.unshift(dishObj);
    }

    saveState();
    if (typeof selectFoodCatTab === "function") activeFoodCatFilter = "DISHES";
    if (typeof showFoodScreen === "function") showFoodScreen("search");
    showToast(dishDraft.id ? `Блюдо «${name}» обновлено` : `Блюдо «${name}» сохранено`);
  };

  window.deleteCustomDish = async function (dishId) {
    if (!await uiConfirm("Удалить это блюдо из сохранённых?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "customDishes", dishId);
    state.customDishes = ensureDishes().filter((x) => String(x.id) !== String(dishId));
    saveState();
    if (typeof renderFoodSearchScreen === "function") renderFoodSearchScreen();
  };

  // ---------- LOGGING A SAVED DISH (BY PORTIONS OR BY GRAMS) ----------
  window.openDishLogScreen = function (dishId) {
    const d = ensureDishes().find((x) => String(x.id) === String(dishId));
    if (!d) return;
    dishLogTarget = d;
    dishLogMode = "portion";
    const calc = calcDishNutrition(d.ingredients, d.portions, d.cookedWeightG);

    document.getElementById("dl-dish-name").textContent = d.name;
    document.getElementById("dl-dish-meta").textContent =
      `Выход: ${calc.portions} порц. (${calc.cookedWeightG} г) · 1 порция ≈ ${calc.perPortion.grams} г`;
    document.getElementById("dl-portions-val").value = "1";
    document.getElementById("dl-grams-val").value = String(calc.perPortion.grams || 150);
    setDishLogMode("portion");
    if (typeof showFoodScreen === "function") showFoodScreen("dish-log");
  };

  window.setDishLogMode = function (mode) {
    dishLogMode = mode;
    document.getElementById("dl-mode-portion")?.classList.toggle("active", mode === "portion");
    document.getElementById("dl-mode-grams")?.classList.toggle("active", mode === "grams");
    const pBox = document.getElementById("dl-portion-box");
    const gBox = document.getElementById("dl-grams-box");
    if (pBox) pBox.style.display = mode === "portion" ? "block" : "none";
    if (gBox) gBox.style.display = mode === "grams" ? "block" : "none";
    updateDishLogPreview();
  };

  window.setDishPortionPreset = function (val) {
    const el = document.getElementById("dl-portions-val");
    if (el) el.value = String(val);
    updateDishLogPreview();
  };

  window.updateDishLogPreview = function () {
    if (!dishLogTarget) return;
    const calc = calcDishNutrition(dishLogTarget.ingredients, dishLogTarget.portions, dishLogTarget.cookedWeightG);
    let grams = 0, kcal = 0, p = 0, f = 0, c = 0;
    if (dishLogMode === "portion") {
      const cnt = Math.max(0.05, parseFloat(document.getElementById("dl-portions-val")?.value) || 1);
      grams = Math.round(calc.perPortion.grams * cnt);
      kcal = calc.perPortion.kcal * cnt;
      p = calc.perPortion.p * cnt;
      f = calc.perPortion.f * cnt;
      c = calc.perPortion.c * cnt;
    } else {
      grams = Math.max(1, parseFloat(document.getElementById("dl-grams-val")?.value) || 100);
      const factor = grams / 100;
      kcal = calc.per100.kcal * factor;
      p = calc.per100.p * factor;
      f = calc.per100.f * factor;
      c = calc.per100.c * factor;
    }
    const prev = document.getElementById("dl-calc-preview");
    if (prev) {
      prev.textContent = `${Math.round(kcal)} ккал (${grams} г) · Б: ${p.toFixed(1)}г · Ж: ${f.toFixed(1)}г · У: ${c.toFixed(1)}г`;
    }
  };

  window.commitDishLogEntry = function () {
    if (!dishLogTarget) return;
    const calc = calcDishNutrition(dishLogTarget.ingredients, dishLogTarget.portions, dishLogTarget.cookedWeightG);
    let grams = 0, kcal = 0, p = 0, f = 0, c = 0, label = dishLogTarget.name;
    if (dishLogMode === "portion") {
      const cnt = Math.max(0.05, parseFloat(document.getElementById("dl-portions-val")?.value) || 1);
      grams = Math.round(calc.perPortion.grams * cnt);
      kcal = calc.perPortion.kcal * cnt;
      p = calc.perPortion.p * cnt;
      f = calc.perPortion.f * cnt;
      c = calc.perPortion.c * cnt;
      label = `${dishLogTarget.name} (${cnt} из ${calc.portions} порц.)`;
    } else {
      grams = Math.max(1, parseFloat(document.getElementById("dl-grams-val")?.value) || 100);
      const factor = grams / 100;
      kcal = calc.per100.kcal * factor;
      p = calc.per100.p * factor;
      f = calc.per100.f * factor;
      c = calc.per100.c * factor;
    }

    if (!Array.isArray(state.foodLog)) state.foodLog = [];
    const ds = typeof getFoodDiaryDate === "function" ? getFoodDiaryDate() : todayStr();
    state.foodLog.unshift({
      id: Date.now(),
      date: ds,
      name: label,
      grams,
      kcal, p, f, c,
      dishId: dishLogTarget.id
    });

    const per100 = { name: dishLogTarget.name, kcal: calc.per100.kcal, p: calc.per100.p, f: calc.per100.f, c: calc.per100.c, _dishId: dishLogTarget.id };
    state.recentFoods = [per100].concat(
      (state.recentFoods || []).filter((x) => x.name.toLowerCase() !== dishLogTarget.name.toLowerCase())
    ).slice(0, 12);

    saveState();
    if (typeof renderTodayCalorieWidget === "function") renderTodayCalorieWidget(todayStr());
    if (typeof showFoodScreen === "function") showFoodScreen("diary");
    showToast(`Записано: ${label} (${Math.round(kcal)} ккал)`);
  };
})();
