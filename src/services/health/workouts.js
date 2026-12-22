/**
 * Модуль тренировок и силового прогресса:
 * база из 244 MET-активностей с поправкой на дополнительный вес (ext_load_coeff)
 * и плотность отдыха, дневник за день, график прогресса по упражнениям и связка с КБЖУ.
 */
(function () {
  let wkActiveScreen = "diary"; // diary | search | entry | history | custom
  let wkSearchTab = "RECENT";   // RECENT | CUSTOM | CATEGORIES
  let wkExpandedCat = null;
  let wkExpandedSub = null;
  let wkHistoryMode = "exercises"; // exercises | log | detail
  let wkDetailActivityKey = null;
  let wkSelectedActivity = null;
  let wkEditingId = null;
  let wkMinutesManualLocked = false;
  let wkLastPickerList = [];

  const REST_META = {
    short:  { label: "Короткий (до 45 с)", mult: 1.15, restMin: 0.75 },
    normal: { label: "Обычный (1–2 мин)",  mult: 1.00, restMin: 1.50 },
    long:   { label: "Длинный (3–4 мин)",  mult: 0.85, restMin: 3.00 }
  };

  function getBodyWeightKg() {
    const w = parseFloat(state && state.body && state.body.weight);
    return (!isNaN(w) && w > 20) ? w : 65;
  }

  function getAllWorkoutCatalog() {
    const custom = ((state && state.customWorkouts) || []).map((x) => ({
      ...x,
      cat: x.cat || "Мои упражнения",
      sub: x.sub || "",
      ext: typeof x.ext === "number" ? x.ext : (x.str ? 0.2 : 0),
      str: x.str ? 1 : (x.ext > 0 ? 1 : 0),
      _isCustom: true
    }));
    const base = (typeof WORKOUT_ACTIVITIES !== "undefined" && Array.isArray(WORKOUT_ACTIVITIES))
      ? WORKOUT_ACTIVITIES
      : [];
    return custom.concat(base);
  }

  function estimateStrengthMinutes(sets, restMode) {
    const s = Math.max(1, parseInt(sets, 10) || 3);
    const rm = (REST_META[restMode] || REST_META.normal).restMin;
    // ~40 sec active set + rest between sets
    return Math.max(1, Math.round(s * 0.65 + Math.max(0, s - 1) * rm));
  }

  function calcWorkoutEnergy({ met, ext, isStrength, weightKg, minutes, restMode }) {
    const bodyW = getBodyWeightKg();
    const m = Math.max(1, parseFloat(met) || 4.0);
    const mins = Math.max(1, parseFloat(minutes) || 1);
    const addW = isStrength ? Math.max(0, parseFloat(weightKg) || 0) : 0;
    const extCoeff = isStrength ? Math.max(0, parseFloat(ext) || 0) : 0;
    const density = isStrength ? ((REST_META[restMode] || REST_META.normal).mult) : 1.0;
    const effW = bodyW + extCoeff * addW;
    const kcalTotal = Math.round(m * 0.0175 * effW * mins * density);
    const kcalNet = Math.max(0, Math.round((m - 1) * 0.0175 * effW * mins * density));
    return { kcalTotal, kcalNet, effW: Math.round(effW * 10) / 10, density };
  }

  function getWorkoutDiaryDate() {
    const inp = document.getElementById("wk-diary-date");
    return (inp && inp.value) ? inp.value : todayStr();
  }

  window.getWorkoutNetKcalForDate = function (ds) {
    if (!state || !Array.isArray(state.workouts)) return 0;
    const target = ds || todayStr();
    return state.workouts
      .filter((w) => w.date === target)
      .reduce((sum, w) => sum + (Number(w.kcalNet) || 0), 0);
  };

  window.renderWorkoutsCard = function () {
    const sumEl = document.getElementById("workouts-today-summary");
    const subEl = document.getElementById("workouts-week-sub");
    const listEl = document.getElementById("workouts-today-mini-list");
    if (!sumEl || !state) return;

    const td = todayStr();
    const all = Array.isArray(state.workouts) ? state.workouts : [];
    const todayList = all.filter((w) => w.date === td);
    const todayMin = todayList.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const todayNet = todayList.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);

    if (todayList.length) {
      sumEl.textContent = `${todayNet} ккал · ${todayMin} мин`;
    } else {
      sumEl.textContent = "Нет тренировок сегодня";
    }

    const weekAgo = addDaysToStr(td, -6);
    const weekList = all.filter((w) => w.date >= weekAgo && w.date <= td);
    const weekDays = new Set(weekList.map((w) => w.date)).size;
    const weekNet = weekList.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);
    if (subEl) {
      subEl.textContent = weekList.length
        ? `За 7 дней: ${weekDays} дн. · ${weekList.length} упр. · ${weekNet} ккал (чистых)`
        : "База из 244 упражнений: силовые с весами, кардио и йога";
    }

    if (listEl) {
      if (!todayList.length) {
        listEl.innerHTML = "";
      } else {
        listEl.innerHTML = todayList.slice(0, 4).map((w) => {
          const meta = w.isStrength
            ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""} · ${w.minutes} мин`
            : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
          return `
            <div class="wk-mini-row" onclick="openWorkoutExerciseProgress('${escapeAttr(w.activityId || w.name)}')">
              <div style="min-width:0; flex:1;">
                <div style="font-size:12.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(w.name)}</div>
                <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(meta)}</div>
              </div>
              <span class="tag-pill" style="flex-shrink:0;">−${w.kcalNet || 0} ккал</span>
            </div>`;
        }).join("") + (todayList.length > 4
          ? `<div style="font-size:11px; color:var(--text-muted); text-align:center; margin-top:4px;">И ещё ${todayList.length - 4}…</div>`
          : "");
      }
    }
  };

  window.showWorkoutScreen = function (screen) {
    wkActiveScreen = screen;
    ["diary", "search", "entry", "history", "custom"].forEach((s) => {
      const el = document.getElementById("wk-screen-" + s);
      if (el) el.style.display = s === screen ? "block" : "none";
    });
    const navDiary = document.getElementById("wk-nav-diary");
    const navHist = document.getElementById("wk-nav-history");
    const navWrap = document.getElementById("wk-top-nav");
    if (navWrap) navWrap.style.display = (screen === "diary" || screen === "history") ? "flex" : "none";
    if (navDiary) navDiary.classList.toggle("active", screen === "diary");
    if (navHist) navHist.classList.toggle("active", screen === "history");

    if (screen === "diary") renderWorkoutDiaryScreen();
    else if (screen === "search") renderWorkoutSearchScreen();
    else if (screen === "history") renderWorkoutHistoryScreen();
  };

  window.openWorkoutsModal = function (startScreen = "diary") {
    const dInp = document.getElementById("wk-diary-date");
    if (dInp && !dInp.value) dInp.value = todayStr();
    const sInp = document.getElementById("wk-search-input");
    if (sInp) sInp.value = "";
    wkSearchTab = "RECENT";
    wkExpandedCat = null;
    wkExpandedSub = null;
    if (startScreen === "history") wkHistoryMode = "exercises";
    showWorkoutScreen(startScreen);
    openModal("modal-workouts");
  };

  window.openWorkoutExerciseProgress = function (activityKey) {
    wkDetailActivityKey = activityKey;
    wkHistoryMode = "detail";
    const dInp = document.getElementById("wk-diary-date");
    if (dInp && !dInp.value) dInp.value = todayStr();
    showWorkoutScreen("history");
    openModal("modal-workouts");
  };

  window.shiftWorkoutDiaryDate = function (delta) {
    const cur = getWorkoutDiaryDate();
    const inp = document.getElementById("wk-diary-date");
    if (inp) inp.value = addDaysToStr(cur, delta);
    renderWorkoutDiaryScreen();
  };

  window.renderWorkoutDiaryScreen = function () {
    const ds = getWorkoutDiaryDate();
    const list = ((state && state.workouts) || []).filter((w) => w.date === ds);
    const totalMin = list.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
    const totalNet = list.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);
    const totalFull = list.reduce((s, w) => s + (Number(w.kcalTotal) || 0), 0);

    const kEl = document.getElementById("wk-day-kcal-net");
    const mEl = document.getElementById("wk-day-min");
    const fEl = document.getElementById("wk-day-kcal-full");
    if (kEl) kEl.textContent = `${totalNet} ккал`;
    if (mEl) mEl.textContent = `${totalMin} мин`;
    if (fEl) fEl.textContent = `Общий расход с базовым обменом: ${totalFull} ккал · Упражнений: ${list.length}`;

    const box = document.getElementById("wk-diary-list");
    if (!box) return;
    if (!list.length) {
      box.innerHTML = `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">За этот день тренировок нет. Нажмите «+ Добавить», чтобы выбрать упражнение из базы или создать своё.</div>`;
      return;
    }

    box.innerHTML = list.map((w) => {
      const meta = w.isStrength
        ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""} · ${w.minutes} мин`
        : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
      const key = w.activityId || w.name;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:9px 10px;">
          <div style="min-width:0; flex:1; cursor:pointer;" onclick="openWorkoutExerciseProgress('${escapeAttr(key)}')">
            <div style="font-size:13px; font-weight:700;">${escapeHtml(w.name)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
              <strong style="color:var(--accent-soft);">−${w.kcalNet || 0} ккал</strong> · ${escapeHtml(meta)}
            </div>
            ${w.note ? `<div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${escapeHtml(w.note)}</div>` : ""}
          </div>
          <div style="display:flex; gap:4px; flex-shrink:0;">
            <button type="button" class="mini-icon" onclick="openWorkoutExerciseProgress('${escapeAttr(key)}')" title="Прогресс">↗</button>
            <button type="button" class="mini-icon" onclick="editWorkoutEntry(${w.id})" title="Редактировать">✎</button>
            <button type="button" class="mini-icon" onclick="deleteWorkoutEntry(${w.id})" title="Удалить">✕</button>
          </div>
        </div>`;
    }).join("");
  };

  window.selectWorkoutSearchTab = function (tabId) {
    wkSearchTab = tabId;
    const inp = document.getElementById("wk-search-input");
    if (inp && inp.value) inp.value = "";
    renderWorkoutSearchScreen();
  };

  window.toggleWorkoutCatAcc = function (catName) {
    if (wkExpandedCat === catName) {
      wkExpandedCat = null;
      wkExpandedSub = null;
    } else {
      wkExpandedCat = catName;
      wkExpandedSub = null;
    }
    renderWorkoutSearchScreen();
  };

  window.toggleWorkoutSubAcc = function (subName) {
    wkExpandedSub = wkExpandedSub === subName ? null : subName;
    renderWorkoutSearchScreen();
  };

  window.renderWorkoutSearchScreen = function () {
    const catalog = getAllWorkoutCatalog();
    const rawQ = (document.getElementById("wk-search-input")?.value || "").trim().toLowerCase().replace(/ё/g, "е");
    const tokens = rawQ.split(/\s+/).filter(Boolean);

    const tabs = [
      { id: "RECENT", label: "Недавнее" },
      { id: "CUSTOM", label: "Мои упражнения" },
      { id: "CATEGORIES", label: "Категории" }
    ];
    const pillsBox = document.getElementById("wk-cat-pills");
    if (pillsBox) {
      pillsBox.innerHTML = tabs.map((t) => `
        <button type="button" class="seg-pill ${wkSearchTab === t.id ? "active" : ""}" onclick="selectWorkoutSearchTab('${t.id}')">${t.label}</button>
      `).join("");
    }

    const listBox = document.getElementById("wk-search-list");
    if (!listBox) return;

    const renderActRow = (act, idx) => `
      <div class="task-row" style="padding:8px 4px; cursor:pointer;" onclick="pickWorkoutActivity(${idx})">
        <div style="min-width:0; flex:1;">
          <div style="font-size:13px; font-weight:700;">${escapeHtml(act.name)}</div>
          <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
            ${act.sub ? `<span class="tag-pill">${escapeHtml(act.sub)}</span> ` : ""}
            <span>MET ${act.met}${act.ext > 0 ? " · с весом" : ""}${act.params ? " · " + escapeHtml(act.params) : ""}</span>
          </div>
        </div>
        <span class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px; flex-shrink:0;">+ Выбрать</span>
      </div>`;

    if (tokens.length) {
      const matches = catalog.filter((a) => {
        const hay = `${a.name || ""} ${a.cat || ""} ${a.sub || ""} ${a.params || ""}`.toLowerCase().replace(/ё/g, "е");
        return tokens.every((tok) => hay.includes(tok));
      }).slice(0, 60);
      wkLastPickerList = matches;
      if (!matches.length) {
        listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">Ничего не найдено. Нажмите «+ Своё» справа сверху, чтобы добавить своё упражнение.</div>`;
        return;
      }
      listBox.innerHTML = matches.map((a, idx) => renderActRow(a, idx)).join("");
      return;
    }

    if (wkSearchTab === "CATEGORIES") {
      const byCat = new Map();
      catalog.forEach((item) => {
        if (item._isCustom) return;
        const cat = item.cat || "Другое";
        if (!byCat.has(cat)) byCat.set(cat, []);
        byCat.get(cat).push(item);
      });

      const chevDown = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
      const chevRight = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

      const catNames = [...byCat.keys()];
      let activePickerItems = [];
      if (wkExpandedCat && byCat.has(wkExpandedCat)) {
        const catItems = byCat.get(wkExpandedCat);
        if (wkExpandedCat === "Силовые") {
          activePickerItems = wkExpandedSub ? catItems.filter((x) => (x.sub || "Другое") === wkExpandedSub) : [];
        } else {
          activePickerItems = catItems;
        }
      }
      wkLastPickerList = activePickerItems;

      listBox.innerHTML = catNames.map((cat) => {
        const isOpen = wkExpandedCat === cat;
        let bodyHtml = "";
        if (isOpen) {
          if (cat === "Силовые") {
            const subNames = [...new Set(byCat.get(cat).map((x) => x.sub || "Другое"))];
            bodyHtml = `<div class="food-cat-acc-body" style="padding-top:8px;">` +
              subNames.map((sub) => {
                const subOpen = wkExpandedSub === sub;
                return `
                  <div class="wk-sub-acc">
                    <div class="wk-sub-acc-head" onclick="toggleWorkoutSubAcc('${escapeAttr(sub)}')">
                      <span>${escapeHtml(sub)}</span>
                      <span style="color:var(--text-muted); display:inline-flex;">${subOpen ? chevDown : chevRight}</span>
                    </div>
                    ${subOpen ? `<div class="wk-sub-acc-body">${activePickerItems.map((a, idx) => renderActRow(a, idx)).join("")}</div>` : ""}
                  </div>`;
              }).join("") + `</div>`;
          } else {
            bodyHtml = `<div class="food-cat-acc-body">${activePickerItems.map((a, idx) => renderActRow(a, idx)).join("")}</div>`;
          }
        }
        return `
          <div class="food-cat-acc">
            <div class="food-cat-acc-head" onclick="toggleWorkoutCatAcc('${escapeAttr(cat)}')">
              <span>${escapeHtml(cat)}</span>
              <span style="color:var(--text-muted); display:inline-flex;">${isOpen ? chevDown : chevRight}</span>
            </div>
            ${bodyHtml}
          </div>`;
      }).join("");
      return;
    }

    let pool = [];
    if (wkSearchTab === "RECENT") {
      pool = (state && Array.isArray(state.recentWorkouts)) ? state.recentWorkouts : [];
    } else if (wkSearchTab === "CUSTOM") {
      pool = catalog.filter((x) => x._isCustom);
    }
    wkLastPickerList = pool;

    if (!pool.length) {
      const msg = wkSearchTab === "RECENT"
        ? "Недавних упражнений пока нет. Воспользуйтесь поиском или откройте вкладку «Категории»."
        : "Своих упражнений пока нет. Нажмите «+ Своё» справа сверху, чтобы добавить.";
      listBox.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">${msg}</div>`;
      return;
    }
    listBox.innerHTML = pool.map((a, idx) => renderActRow(a, idx)).join("");
  };

  function getLastLoggedForActivity(activityId, name) {
    const all = ((state && state.workouts) || []);
    for (let i = 0; i < all.length; i++) {
      const w = all[i];
      if ((activityId && w.activityId === activityId) || (!activityId && w.name === name)) {
        return w;
      }
    }
    return null;
  }

  window.pickWorkoutActivity = function (idx) {
    const act = wkLastPickerList[idx];
    if (!act) return;
    wkEditingId = null;
    wkSelectedActivity = { ...act };
    wkMinutesManualLocked = false;

    const isStr = !!(act.str || act.ext > 0 || act.cat === "Силовые");
    const prev = getLastLoggedForActivity(act.id, act.name);

    document.getElementById("wk-entry-title").textContent = "Записать упражнение";
    document.getElementById("wk-entry-name").textContent = act.name;
    document.getElementById("wk-entry-meta").textContent = `${act.cat || ""}${act.sub ? " · " + act.sub : ""} · MET ${act.met}`;

    document.getElementById("wk-strength-fields").style.display = isStr ? "block" : "none";
    document.getElementById("wk-cardio-fields").style.display = isStr ? "none" : "block";

    if (isStr) {
      const sets = (prev && prev.sets) ? prev.sets : 3;
      const reps = (prev && prev.reps) ? prev.reps : 12;
      const wKg = (prev && typeof prev.weightKg === "number") ? prev.weightKg : 0;
      const rest = (prev && prev.restMode) ? prev.restMode : "normal";
      document.getElementById("wk-sets").value = sets;
      document.getElementById("wk-reps").value = reps;
      document.getElementById("wk-weight").value = wKg;
      document.getElementById("wk-rest").value = rest;
      document.getElementById("wk-minutes").value = estimateStrengthMinutes(sets, rest);
    } else {
      const mins = (prev && prev.minutes) ? prev.minutes : 30;
      document.getElementById("wk-minutes").value = mins;
      document.getElementById("wk-distance").value = (prev && prev.distanceKm) ? prev.distanceKm : "";
    }
    document.getElementById("wk-note").value = "";
    document.getElementById("wk-submit-btn").textContent = "Сохранить в дневник";

    updateWorkoutEntryPreview();
    showWorkoutScreen("entry");
  };

  window.editWorkoutEntry = function (id) {
    const w = ((state && state.workouts) || []).find((x) => x.id === id);
    if (!w) return;
    wkEditingId = id;
    wkSelectedActivity = {
      id: w.activityId,
      name: w.name,
      cat: w.cat,
      sub: w.sub,
      met: w.met,
      ext: w.ext,
      str: w.isStrength ? 1 : 0
    };
    wkMinutesManualLocked = true;

    const isStr = !!w.isStrength;
    document.getElementById("wk-entry-title").textContent = "Редактировать запись";
    document.getElementById("wk-entry-name").textContent = w.name;
    document.getElementById("wk-entry-meta").textContent = `${w.cat || ""}${w.sub ? " · " + w.sub : ""} · MET ${w.met}`;

    document.getElementById("wk-strength-fields").style.display = isStr ? "block" : "none";
    document.getElementById("wk-cardio-fields").style.display = isStr ? "none" : "block";

    if (isStr) {
      document.getElementById("wk-sets").value = w.sets || 3;
      document.getElementById("wk-reps").value = w.reps || 12;
      document.getElementById("wk-weight").value = w.weightKg || 0;
      document.getElementById("wk-rest").value = w.restMode || "normal";
    } else {
      document.getElementById("wk-distance").value = w.distanceKm || "";
    }
    document.getElementById("wk-minutes").value = w.minutes || 15;
    document.getElementById("wk-note").value = w.note || "";
    document.getElementById("wk-submit-btn").textContent = "Сохранить изменения";

    updateWorkoutEntryPreview();
    showWorkoutScreen("entry");
  };

  window.onWorkoutStrengthParamsChange = function () {
    if (!wkMinutesManualLocked) {
      const sets = parseInt(document.getElementById("wk-sets")?.value, 10) || 3;
      const rest = document.getElementById("wk-rest")?.value || "normal";
      const minEl = document.getElementById("wk-minutes");
      if (minEl) minEl.value = estimateStrengthMinutes(sets, rest);
    }
    updateWorkoutEntryPreview();
  };

  window.onWorkoutMinutesManualInput = function () {
    wkMinutesManualLocked = true;
    updateWorkoutEntryPreview();
  };

  window.setWorkoutMinutesPreset = function (mins) {
    wkMinutesManualLocked = true;
    const minEl = document.getElementById("wk-minutes");
    if (minEl) minEl.value = mins;
    updateWorkoutEntryPreview();
  };

  window.updateWorkoutEntryPreview = function () {
    if (!wkSelectedActivity) return;
    const isStr = !!(wkSelectedActivity.str || wkSelectedActivity.ext > 0 || wkSelectedActivity.cat === "Силовые");
    const mins = Math.max(1, parseFloat(document.getElementById("wk-minutes")?.value) || 1);
    const weightKg = isStr ? (parseFloat(document.getElementById("wk-weight")?.value) || 0) : 0;
    const restMode = isStr ? (document.getElementById("wk-rest")?.value || "normal") : "normal";

    const res = calcWorkoutEnergy({
      met: wkSelectedActivity.met,
      ext: wkSelectedActivity.ext,
      isStrength: isStr,
      weightKg,
      minutes: mins,
      restMode
    });

    const netEl = document.getElementById("wk-prev-net");
    const totEl = document.getElementById("wk-prev-total");
    if (netEl) netEl.textContent = `${res.kcalNet} ккал`;
    if (totEl) totEl.textContent = `Общий расход с покоем: ${res.kcalTotal} ккал (вес тела: ${getBodyWeightKg()} кг)`;
  };

  window.commitWorkoutEntry = function () {
    if (!wkSelectedActivity) return;
    const isStr = !!(wkSelectedActivity.str || wkSelectedActivity.ext > 0 || wkSelectedActivity.cat === "Силовые");
    const ds = getWorkoutDiaryDate();
    const sets = isStr ? Math.max(1, parseInt(document.getElementById("wk-sets")?.value, 10) || 3) : 0;
    const reps = isStr ? Math.max(1, parseInt(document.getElementById("wk-reps")?.value, 10) || 12) : 0;
    const weightKg = isStr ? Math.max(0, parseFloat(document.getElementById("wk-weight")?.value) || 0) : 0;
    const restMode = isStr ? (document.getElementById("wk-rest")?.value || "normal") : "normal";
    const minutes = Math.max(1, Math.round(parseFloat(document.getElementById("wk-minutes")?.value) || 15));
    const distanceKm = !isStr ? Math.max(0, parseFloat(document.getElementById("wk-distance")?.value) || 0) : 0;
    const note = (document.getElementById("wk-note")?.value || "").trim();

    const res = calcWorkoutEnergy({
      met: wkSelectedActivity.met,
      ext: wkSelectedActivity.ext,
      isStrength: isStr,
      weightKg,
      minutes,
      restMode
    });

    if (!Array.isArray(state.workouts)) state.workouts = [];
    if (wkEditingId) {
      const existing = state.workouts.find((x) => x.id === wkEditingId);
      if (existing) {
        Object.assign(existing, {
          sets, reps, weightKg, restMode, minutes, distanceKm, note,
          kcalTotal: res.kcalTotal, kcalNet: res.kcalNet
        });
      }
    } else {
      state.workouts.unshift({
        id: Date.now() + Math.floor(Math.random() * 1000),
        date: ds,
        activityId: wkSelectedActivity.id || "",
        name: wkSelectedActivity.name,
        cat: wkSelectedActivity.cat || "",
        sub: wkSelectedActivity.sub || "",
        met: wkSelectedActivity.met,
        ext: wkSelectedActivity.ext || 0,
        isStrength: isStr,
        sets, reps, weightKg, restMode, minutes, distanceKm,
        kcalTotal: res.kcalTotal,
        kcalNet: res.kcalNet,
        note
      });
    }

    // Update recentWorkouts (deduplicated, max 20)
    const recObj = {
      id: wkSelectedActivity.id,
      name: wkSelectedActivity.name,
      cat: wkSelectedActivity.cat || "",
      sub: wkSelectedActivity.sub || "",
      params: wkSelectedActivity.params || "",
      met: wkSelectedActivity.met,
      ext: wkSelectedActivity.ext || 0,
      str: isStr ? 1 : 0
    };
    state.recentWorkouts = [recObj].concat(
      (state.recentWorkouts || []).filter((x) => x.name.toLowerCase() !== recObj.name.toLowerCase())
    ).slice(0, 20);

    saveState();
    renderAll();
    showWorkoutScreen("diary");
    showToast(wkEditingId ? "Запись обновлена" : `Добавлено: −${res.kcalNet} ккал`);
  };

  window.deleteWorkoutEntry = async function (id) {
    if (!await uiConfirm("Удалить эту запись о тренировке?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "workouts", id);
    state.workouts = (state.workouts || []).filter((w) => w.id !== id);
    saveState();
    renderAll();
    if (wkActiveScreen === "diary") renderWorkoutDiaryScreen();
    else if (wkActiveScreen === "history") renderWorkoutHistoryScreen();
  };

  // ---------- CUSTOM EXERCISE CREATION ----------
  window.openCustomWorkoutForm = function () {
    document.getElementById("wk-c-name").value = "";
    document.getElementById("wk-c-type").value = "strength";
    document.getElementById("wk-c-met").value = "5.0";
    document.getElementById("wk-c-ext").value = "0.2";
    onCustomWorkoutTypeChange();
    showWorkoutScreen("custom");
  };

  window.onCustomWorkoutTypeChange = function () {
    const isStr = document.getElementById("wk-c-type")?.value === "strength";
    const extWrap = document.getElementById("wk-c-ext-wrap");
    if (extWrap) extWrap.style.display = isStr ? "block" : "none";
    const metEl = document.getElementById("wk-c-met");
    if (metEl && (!metEl.value || metEl.value === "5.0" || metEl.value === "6.0")) {
      metEl.value = isStr ? "5.0" : "6.0";
    }
  };

  window.saveCustomWorkoutExercise = function () {
    const name = (document.getElementById("wk-c-name")?.value || "").trim();
    if (!name) return uiAlert("Введите название упражнения.");
    const isStr = document.getElementById("wk-c-type")?.value === "strength";
    const met = Math.max(1.2, Math.min(20, parseFloat(document.getElementById("wk-c-met")?.value) || (isStr ? 5.0 : 6.0)));
    const ext = isStr ? Math.max(0, Math.min(0.35, parseFloat(document.getElementById("wk-c-ext")?.value) || 0.2)) : 0;

    if (!Array.isArray(state.customWorkouts)) state.customWorkouts = [];
    const customObj = {
      id: "custom_" + Date.now(),
      name,
      cat: "Мои упражнения",
      sub: isStr ? "Силовое" : "Кардио / другое",
      params: "",
      met,
      ext,
      str: isStr ? 1 : 0
    };
    state.customWorkouts.unshift(customObj);
    saveState();

    wkLastPickerList = [customObj];
    pickWorkoutActivity(0);
    showToast("Упражнение сохранено в «Мои упражнения»");
  };

  // ---------- PROGRESS & HISTORY SCREEN ----------
  window.setWorkoutHistoryMode = function (mode) {
    wkHistoryMode = mode;
    renderWorkoutHistoryScreen();
  };

  window.renderWorkoutHistoryScreen = function () {
    const box = document.getElementById("wk-history-body");
    if (!box) return;
    const all = ((state && state.workouts) || []).slice().sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.id - a.id));

    if (wkHistoryMode === "detail" && wkDetailActivityKey) {
      const items = all
        .filter((w) => (w.activityId && w.activityId === wkDetailActivityKey) || w.name === wkDetailActivityKey)
        .sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.id - b.id));

      if (!items.length) {
        wkHistoryMode = "exercises";
      } else {
        const last = items[items.length - 1];
        const isStr = !!last.isStrength;
        const metricLabel = isStr ? "Рабочий вес (кг)" : "Длительность (мин)";
        const vals = items.map((x) => isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0));
        const maxVal = Math.max(1, ...vals);
        const minVal = Math.min(...vals);
        const bestVal = Math.max(...vals);
        const totalSessions = items.length;

        // Build SVG line chart (up to last 14 entries)
        const chartPts = items.slice(-14);
        const W = 320, H = 96, padL = 14, padR = 14, padT = 14, padB = 22;
        const cMax = Math.max(1, ...chartPts.map((x) => isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0)));
        const cMin = Math.min(...chartPts.map((x) => isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0)));
        const span = Math.max(1, cMax - cMin);

        const coords = chartPts.map((x, idx) => {
          const v = isStr ? (Number(x.weightKg) || 0) : (Number(x.minutes) || 0);
          const cx = chartPts.length === 1 ? W / 2 : padL + (idx * (W - padL - padR)) / (chartPts.length - 1);
          const cy = H - padB - ((v - cMin) / span) * (H - padT - padB);
          return { cx: Math.round(cx), cy: Math.round(cy), v, ds: (x.date || "").slice(5).split("-").reverse().join(".") };
        });

        const polyline = coords.map((p) => `${p.cx},${p.cy}`).join(" ");
        const svgHtml = `
          <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:96px; overflow:visible;">
            ${coords.length > 1 ? `<polyline fill="none" stroke="var(--accent-btn)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="${polyline}"/>` : ""}
            ${coords.map((p, idx) => `
              <circle cx="${p.cx}" cy="${p.cy}" r="3.5" fill="var(--accent-btn)"/>
              ${(idx === 0 || idx === coords.length - 1 || coords.length <= 6) ? `<text x="${p.cx}" y="${p.cy - 6}" text-anchor="middle" font-size="8.5" font-weight="700" fill="var(--text-primary)">${p.v}</text>` : ""}
              ${(idx === 0 || idx === coords.length - 1 || idx === Math.floor(coords.length / 2)) ? `<text x="${p.cx}" y="${H - 4}" text-anchor="middle" font-size="8" fill="var(--text-muted)">${p.ds}</text>` : ""}
            `).join("")}
          </svg>`;

        box.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <button type="button" class="btn btn-ghost btn-pill" onclick="setWorkoutHistoryMode('exercises')">← К упражнениям</button>
            <span style="font-size:11px; color:var(--text-muted);">Записей: ${totalSessions}</span>
          </div>
          <div class="sub-card" style="margin-bottom:10px;">
            <div style="font-size:14px; font-weight:800; margin-bottom:4px;">${escapeHtml(last.name)}</div>
            <div style="display:flex; justify-content:space-between; font-size:11.5px; color:var(--text-muted); margin-bottom:8px;">
              <span>${metricLabel}</span>
              <span>Макс.: <strong style="color:var(--accent-soft);">${bestVal} ${isStr ? "кг" : "мин"}</strong></span>
            </div>
            ${svgHtml}
          </div>
          ${items.slice().reverse().map((w) => {
            const det = w.isStrength
              ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""} · ${w.minutes} мин`
              : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
            return `
              <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px;">
                <div>
                  <div style="font-size:12.5px; font-weight:700;">${escapeHtml(w.date)}</div>
                  <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(det)}${w.note ? " · " + escapeHtml(w.note) : ""}</div>
                </div>
                <span class="tag-pill">−${w.kcalNet || 0} ккал</span>
              </div>`;
          }).join("")}
        `;
        return;
      }
    }

    const modeTabs = `
      <div class="pill-row" style="margin-bottom:10px;">
        <button type="button" class="seg-pill ${wkHistoryMode === "exercises" ? "active" : ""}" onclick="setWorkoutHistoryMode('exercises')">Прогресс по упражнениям</button>
        <button type="button" class="seg-pill ${wkHistoryMode === "log" ? "active" : ""}" onclick="setWorkoutHistoryMode('log')">Лента тренировок</button>
      </div>`;

    if (!all.length) {
      box.innerHTML = modeTabs + `<div class="sub-card" style="text-align:center; padding:18px; color:var(--text-muted); font-size:12.5px;">История тренировок пока пуста. Запишите первую тренировку в дневнике.</div>`;
      return;
    }

    if (wkHistoryMode === "exercises") {
      const grouped = new Map();
      all.forEach((w) => {
        const key = w.activityId || w.name;
        if (!grouped.has(key)) {
          grouped.set(key, { key, name: w.name, isStrength: !!w.isStrength, count: 0, maxWeight: 0, maxMin: 0, lastDate: w.date });
        }
        const g = grouped.get(key);
        g.count++;
        if ((Number(w.weightKg) || 0) > g.maxWeight) g.maxWeight = Number(w.weightKg) || 0;
        if ((Number(w.minutes) || 0) > g.maxMin) g.maxMin = Number(w.minutes) || 0;
        if ((w.date || "") > (g.lastDate || "")) g.lastDate = w.date;
      });

      const list = [...grouped.values()].sort((a, b) => (b.lastDate || "").localeCompare(a.lastDate || ""));
      box.innerHTML = modeTabs + list.map((g) => `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:pointer;" onclick="openWorkoutExerciseProgress('${escapeAttr(g.key)}')">
          <div style="min-width:0; flex:1;">
            <div style="font-size:13px; font-weight:700;">${escapeHtml(g.name)}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
              Тренировок: ${g.count} · Последняя: ${escapeHtml(g.lastDate)}
            </div>
          </div>
          <div style="text-align:right; flex-shrink:0;">
            <div style="font-size:12px; font-weight:800; color:var(--accent-soft);">
              ${g.isStrength ? (g.maxWeight > 0 ? `${g.maxWeight} кг` : `${g.maxMin} мин`) : `${g.maxMin} мин`}
            </div>
            <div style="font-size:10px; color:var(--text-muted);">график ▸</div>
          </div>
        </div>
      `).join("");
      return;
    }

    // Chronological log grouped by date
    const byDate = new Map();
    all.slice(0, 60).forEach((w) => {
      if (!byDate.has(w.date)) byDate.set(w.date, []);
      byDate.get(w.date).push(w);
    });

    box.innerHTML = modeTabs + [...byDate.entries()].map(([ds, items]) => {
      const dayNet = items.reduce((s, w) => s + (Number(w.kcalNet) || 0), 0);
      const dayMin = items.reduce((s, w) => s + (Number(w.minutes) || 0), 0);
      return `
        <div class="sub-card" style="margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:12.5px;">${escapeHtml(ds)}</strong>
            <span style="font-size:11px; color:var(--accent-soft); font-weight:700;">−${dayNet} ккал · ${dayMin} мин</span>
          </div>
          ${items.map((w) => {
            const det = w.isStrength
              ? `${w.sets || 3}×${w.reps || 12}${w.weightKg > 0 ? ` · ${w.weightKg} кг` : ""}`
              : `${w.minutes} мин${w.distanceKm > 0 ? ` · ${w.distanceKm} км` : ""}`;
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 0; border-top:1px solid var(--border-color); font-size:12px; cursor:pointer;" onclick="openWorkoutExerciseProgress('${escapeAttr(w.activityId || w.name)}')">
                <span style="min-width:0; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(w.name)}</span>
                <span style="font-size:11px; color:var(--text-muted); flex-shrink:0;">${escapeHtml(det)}</span>
              </div>`;
          }).join("")}
        </div>`;
    }).join("");
  };
})();
