/**
 * Свои ритмы календаря (прогноз от последней реальной отметки) и Дни рождения
 * с пакетным импортом и двусторонней связью с категориями вишлистов.
 */
(function () {
  const RHYTHM_COLORS = [
    "#5b8def", "#d97757", "#6abf8a", "#c084fc", "#e5a93c", "#e879a8", "#38bdf8", "#94a3b8"
  ];
  const MONTHS_GEN_RU = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря"
  ];

  // ---------- 1. CUSTOM CALENDAR RHYTHMS ----------
  function ensureRhythms() {
    if (!state) return [];
    if (!Array.isArray(state.calendarRhythms)) state.calendarRhythms = [];
    return state.calendarRhythms;
  }

  function getRhythmStatusForDate(rhythm, ds) {
    if (!rhythm || rhythm.enabled === false) return null;
    const dates = Array.isArray(rhythm.dates) ? rhythm.dates : [];
    if (dates.includes(ds)) return { kind: "done", rhythm };
    const interval = Math.max(1, parseInt(rhythm.intervalDays, 10) || 3);
    if (!dates.length) return null;
    const sorted = dates.slice().sort();
    const lastMark = sorted[sorted.length - 1];
    if (ds > lastMark) {
      const diff = diffDaysStr(lastMark, ds);
      if (diff > 0 && diff % interval === 0) {
        return { kind: "forecast", rhythm, daysSince: diff };
      }
    }
    return null;
  }

  window.getCalendarRhythmMarkersForDate = function (ds) {
    const layers = (state && state.calLayers) || {};
    if (layers.rhythms === false) return [];
    const res = [];
    ensureRhythms().forEach((r) => {
      const st = getRhythmStatusForDate(r, ds);
      if (st) res.push(st);
    });
    return res;
  };

  window.toggleRhythmMarkForDate = function (rhythmId, ds) {
    const r = ensureRhythms().find((x) => String(x.id) === String(rhythmId));
    if (!r) return;
    if (!Array.isArray(r.dates)) r.dates = [];
    const idx = r.dates.indexOf(ds);
    if (idx !== -1) {
      r.dates.splice(idx, 1);
      showToast(`Метка «${r.name}» убрана`);
    } else {
      r.dates.push(ds);
      r.dates.sort();
      showToast(`«${r.name}» отмечено — прогноз сдвинут от ${ds}`);
    }
    saveState();
    renderProgressCalendar();
  };

  let editingRhythmId = null;
  let pickedRhythmColor = RHYTHM_COLORS[0];

  window.openRhythmsModal = function () {
    editingRhythmId = null;
    pickedRhythmColor = RHYTHM_COLORS[0];
    resetRhythmForm();
    renderRhythmsModalList();
    openModal("modal-rhythms");
  };

  function resetRhythmForm() {
    editingRhythmId = null;
    const nEl = document.getElementById("rh-name");
    const iEl = document.getElementById("rh-interval");
    const bEl = document.getElementById("rh-save-btn");
    if (nEl) nEl.value = "";
    if (iEl) iEl.value = "3";
    if (bEl) bEl.textContent = "Добавить метку";
    renderRhythmColorSwatches();
  }

  function renderRhythmColorSwatches() {
    const box = document.getElementById("rh-color-swatches");
    if (!box) return;
    box.innerHTML = RHYTHM_COLORS.map((c) => `
      <button type="button" class="rh-color-dot ${pickedRhythmColor === c ? "active" : ""}" style="background:${c};" onclick="pickRhythmColor('${c}')"></button>
    `).join("");
  }

  window.pickRhythmColor = function (hex) {
    pickedRhythmColor = hex;
    renderRhythmColorSwatches();
  };

  window.applyRhythmPreset = function (name, intervalDays, color) {
    const nEl = document.getElementById("rh-name");
    const iEl = document.getElementById("rh-interval");
    if (nEl) nEl.value = name;
    if (iEl) iEl.value = String(intervalDays);
    pickedRhythmColor = color || RHYTHM_COLORS[0];
    renderRhythmColorSwatches();
  };

  window.editRhythm = function (id) {
    const r = ensureRhythms().find((x) => String(x.id) === String(id));
    if (!r) return;
    editingRhythmId = r.id;
    const nEl = document.getElementById("rh-name");
    const iEl = document.getElementById("rh-interval");
    const bEl = document.getElementById("rh-save-btn");
    if (nEl) nEl.value = r.name || "";
    if (iEl) iEl.value = String(r.intervalDays || 3);
    if (bEl) bEl.textContent = "Сохранить изменения";
    pickedRhythmColor = r.color || RHYTHM_COLORS[0];
    renderRhythmColorSwatches();
  };

  window.saveRhythmForm = function () {
    const name = (document.getElementById("rh-name")?.value || "").trim();
    const intervalDays = Math.max(1, Math.min(365, parseInt(document.getElementById("rh-interval")?.value, 10) || 3));
    if (!name) return uiAlert("Введите название метки.");
    const list = ensureRhythms();
    if (editingRhythmId) {
      const r = list.find((x) => String(x.id) === String(editingRhythmId));
      if (r) {
        r.name = name;
        r.intervalDays = intervalDays;
        r.color = pickedRhythmColor;
      }
    } else {
      list.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        name,
        intervalDays,
        color: pickedRhythmColor,
        enabled: true,
        dates: []
      });
    }
    if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
    state.calLayers.rhythms = true;
    saveState();
    resetRhythmForm();
    renderRhythmsModalList();
    renderProgressCalendar();
    showToast(editingRhythmId ? "Метка обновлена" : `Метка «${name}» добавлена`);
  };

  window.toggleRhythmEnabled = function (id, enabled) {
    const r = ensureRhythms().find((x) => String(x.id) === String(id));
    if (!r) return;
    r.enabled = !!enabled;
    saveState();
    renderProgressCalendar();
  };

  window.deleteRhythm = async function (id) {
    if (!await uiConfirm("Удалить эту метку и её отметки?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "calendarRhythms", id);
    state.calendarRhythms = ensureRhythms().filter((x) => String(x.id) !== String(id));
    saveState();
    renderRhythmsModalList();
    renderProgressCalendar();
  };

  function renderRhythmsModalList() {
    const box = document.getElementById("rh-list");
    if (!box) return;
    const list = ensureRhythms();
    if (!list.length) {
      box.innerHTML = `<div class="sub-card" style="text-align:center; padding:14px; font-size:12px; color:var(--text-muted);">Своих меток пока нет. Выберите готовый вариант ниже или добавьте свой — прогноз в календаре будет строиться от вашей последней отметки.</div>`;
      return;
    }
    box.innerHTML = list.map((r) => {
      const sorted = Array.isArray(r.dates) ? r.dates.slice().sort() : [];
      const last = sorted.length ? sorted[sorted.length - 1] : null;
      const next = last ? addDaysToStr(last, Math.max(1, r.intervalDays || 3)) : null;
      return `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
          <div style="display:flex; align-items:center; gap:8px; min-width:0; flex:1;">
            <span style="width:11px; height:11px; border-radius:50%; background:${escapeAttr(r.color || "#5b8def")}; flex-shrink:0;"></span>
            <div style="min-width:0;">
              <div style="font-size:13px; font-weight:700;">${escapeHtml(r.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">
                Каждые ${r.intervalDays} дн.${last ? ` · посл.: ${last.slice(5).split("-").reverse().join(".")}` : ""}${next ? ` · след.: ${next.slice(5).split("-").reverse().join(".")}` : ""}
              </div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
            <input type="checkbox" ${r.enabled !== false ? "checked" : ""} onchange="toggleRhythmEnabled(${r.id}, this.checked)" title="Показывать в календаре">
            <button type="button" class="mini-icon" onclick="editRhythm(${r.id})" title="Редактировать">✎</button>
            <button type="button" class="mini-icon" onclick="deleteRhythm(${r.id})" title="Удалить">✕</button>
          </div>
        </div>`;
    }).join("");
  }

  // ---------- 2. BIRTHDAYS + BATCH IMPORT + TWO-WAY WISHLIST LINK ----------
  function ensureBirthdays() {
    if (!state) return [];
    if (!Array.isArray(state.birthdays)) state.birthdays = [];
    return state.birthdays;
  }

  function daysUntilBirthday(day, month, fromDs) {
    const base = fromDs || todayStr();
    const [y] = base.split("-").map(Number);
    const pad = (n) => String(n).padStart(2, "0");
    let cand = `${y}-${pad(month)}-${pad(day)}`;
    if (cand < base) cand = `${y + 1}-${pad(month)}-${pad(day)}`;
    return diffDaysStr(base, cand);
  }

  window.getBirthdaysForDate = function (ds) {
    if (!ds || ds.length < 10) return [];
    const [y, m, d] = ds.split("-").map(Number);
    return ensureBirthdays().filter((b) => b.day === d && b.month === m).map((b) => ({
      ...b,
      turningAge: b.year ? Math.max(0, y - b.year) : null
    }));
  };

  window.getUpcomingBirthdayReminders = function (ds) {
    const base = ds || todayStr();
    const [y] = base.split("-").map(Number);
    const res = [];
    ensureBirthdays().forEach((b) => {
      const rem = daysUntilBirthday(b.day, b.month, base);
      const before = typeof b.remindBeforeDays === "number" ? b.remindBeforeDays : 3;
      if (rem >= 0 && rem <= before) {
        const targetYear = (b.month < Number(base.slice(5, 7)) || (b.month === Number(base.slice(5, 7)) && b.day < Number(base.slice(8, 10)))) ? y + 1 : y;
        res.push({
          ...b,
          daysLeft: rem,
          turningAge: b.year ? Math.max(0, targetYear - b.year) : null
        });
      }
    });
    return res.sort((a, b) => a.daysLeft - b.daysLeft);
  };

  window.getBirthdaysLinkedToWishCat = function (catName) {
    if (!catName) return [];
    return ensureBirthdays().filter((b) => b.wishCat === catName);
  };

  window.openWishlistForBirthday = function (wishCat, wishItemId) {
    if (!wishCat) return;
    if (!state.wishCategories.includes(wishCat)) state.wishCategories.push(wishCat);
    if (typeof openWishCats !== "undefined") openWishCats[wishCat] = true;
    document.querySelectorAll(".modal-backdrop.show").forEach((el) => el.classList.remove("show"));
    const finBtn = document.querySelector('.nav-btn[data-view="finance"]') || document.querySelectorAll(".nav-btn")[4];
    if (typeof switchView === "function") switchView("finance", finBtn);
    if (typeof renderWishlists === "function") renderWishlists();
    setTimeout(() => {
      const el = document.getElementById("fin-mod-wishlists");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  };

  let activeBdayTab = "list"; // list | form | import
  let editingBdayId = null;

  window.openBirthdaysModal = function (tab = "list", editId = null) {
    activeBdayTab = tab;
    editingBdayId = editId;
    if (tab === "form") fillBirthdayForm(editId);
    renderBirthdaysModal();
    openModal("modal-birthdays");
  };

  window.switchBirthdaysTab = function (tab) {
    activeBdayTab = tab;
    if (tab === "form" && !editingBdayId) fillBirthdayForm(null);
    renderBirthdaysModal();
  };

  function populateBdayWishSelects(selectedCat, selectedItemId) {
    const catSel = document.getElementById("bd-wish-cat");
    if (!catSel) return;
    const cats = Array.isArray(state.wishCategories) ? state.wishCategories : [];
    catSel.innerHTML =
      `<option value="">Не привязывать</option>` +
      cats.map((c) => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("") +
      `<option value="__new__">+ Создать новую категорию для этого человека</option>`;
    catSel.value = (selectedCat && cats.includes(selectedCat)) ? selectedCat : "";
    populateBdayWishItems(selectedItemId);
  }

  window.populateBdayWishItems = function (selectedItemId = null) {
    const catVal = document.getElementById("bd-wish-cat")?.value || "";
    const wrap = document.getElementById("bd-wish-item-wrap");
    const itemSel = document.getElementById("bd-wish-item");
    if (!wrap || !itemSel) return;
    if (!catVal || catVal === "__new__") {
      wrap.style.display = "none";
      itemSel.innerHTML = `<option value="">Вся категория</option>`;
      return;
    }
    const items = (state.wishlists || []).filter((w) => w.cat === catVal && !w.bought);
    wrap.style.display = "block";
    itemSel.innerHTML = `<option value="">Вся категория (${items.length} шт.)</option>` +
      items.map((w) => `<option value="${w.id}">${escapeHtml(w.title)}${w.price ? ` (${w.price} ${curSym()})` : ""}</option>`).join("");
    if (selectedItemId) itemSel.value = String(selectedItemId);
  };

  function fillBirthdayForm(editId) {
    editingBdayId = editId || null;
    const b = editId ? ensureBirthdays().find((x) => String(x.id) === String(editId)) : null;
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV("bd-name", b ? b.name : "");
    setV("bd-day", b ? b.day : "");
    setV("bd-month", b ? b.month : (new Date().getMonth() + 1));
    setV("bd-year", (b && b.year) ? b.year : "");
    setV("bd-remind", b ? (typeof b.remindBeforeDays === "number" ? b.remindBeforeDays : 3) : 3);
    setV("bd-note", (b && b.note) ? b.note : "");
    const btn = document.getElementById("bd-save-btn");
    if (btn) btn.textContent = b ? "Сохранить изменения" : "Сохранить день рождения";
    populateBdayWishSelects(b ? b.wishCat : "", b ? b.wishItemId : null);
  }

  window.saveBirthdayForm = function () {
    const name = (document.getElementById("bd-name")?.value || "").trim();
    const day = parseInt(document.getElementById("bd-day")?.value, 10);
    const month = parseInt(document.getElementById("bd-month")?.value, 10);
    const rawYear = (document.getElementById("bd-year")?.value || "").trim();
    const year = rawYear ? parseInt(rawYear, 10) : null;
    const remindBeforeDays = Math.max(0, parseInt(document.getElementById("bd-remind")?.value, 10) || 0);
    const note = (document.getElementById("bd-note")?.value || "").trim();
    let wishCat = document.getElementById("bd-wish-cat")?.value || "";
    const rawItemId = document.getElementById("bd-wish-item")?.value || "";
    const wishItemId = rawItemId ? Number(rawItemId) : null;

    if (!name) return uiAlert("Введите имя.");
    if (isNaN(day) || day < 1 || day > 31 || isNaN(month) || month < 1 || month > 12) {
      return uiAlert("Укажите корректный день и месяц.");
    }
    if (year !== null && (isNaN(year) || year < 1900 || year > 2100)) {
      return uiAlert("Год рождения должен быть в формате ГГГГ (например, 1998).");
    }

    if (wishCat === "__new__") {
      wishCat = `Подарки: ${name}`;
      if (!Array.isArray(state.wishCategories)) state.wishCategories = ["Общее"];
      if (!state.wishCategories.includes(wishCat)) state.wishCategories.push(wishCat);
    }

    const list = ensureBirthdays();
    if (editingBdayId) {
      const existing = list.find((x) => String(x.id) === String(editingBdayId));
      if (existing) {
        Object.assign(existing, { name, day, month, year, remindBeforeDays, wishCat, wishItemId, note });
      }
    } else {
      list.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        name, day, month, year, remindBeforeDays, wishCat, wishItemId, note
      });
    }
    if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
    state.calLayers.birthdays = true;

    editingBdayId = null;
    activeBdayTab = "list";
    saveState();
    renderAll();
    renderBirthdaysModal();
    showToast("День рождения сохранён");
  };

  window.deleteBirthday = async function (id) {
    if (!await uiConfirm("Удалить этот день рождения?")) return;
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "birthdays", id);
    state.birthdays = ensureBirthdays().filter((x) => String(x.id) !== String(id));
    saveState();
    renderAll();
    renderBirthdaysModal();
  };

  window.importBirthdaysBatch = function () {
    const ta = document.getElementById("bd-import-text");
    const raw = ta ? ta.value : "";
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return uiAlert("Вставьте хотя бы одну строку вида «Мама 14.03» или «Саша 05.11.1998».");

    const list = ensureBirthdays();
    let added = 0;
    let skipped = 0;

    lines.forEach((line) => {
      // Match DD.MM.YYYY or DD.MM or DD/MM(/YYYY)
      const m = line.match(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/);
      if (!m) { skipped++; return; }
      const day = parseInt(m[1], 10);
      const month = parseInt(m[2], 10);
      let year = null;
      if (m[3]) {
        const yNum = parseInt(m[3], 10);
        year = yNum < 100 ? (yNum > 30 ? 1900 + yNum : 2000 + yNum) : yNum;
      }
      if (day < 1 || day > 31 || month < 1 || month > 12) { skipped++; return; }
      const name = line
        .replace(m[0], " ")
        .replace(/^[\s—–\-:,•*]+|[\s—–\-:,•*]+$/g, "")
        .replace(/\s{2,}/g, " ")
        .trim();
      if (!name) { skipped++; return; }

      const exists = list.some((b) => b.name.toLowerCase() === name.toLowerCase() && b.day === day && b.month === month);
      if (exists) { skipped++; return; }

      list.push({
        id: Date.now() + Math.floor(Math.random() * 10000) + added,
        name, day, month, year,
        remindBeforeDays: 3,
        wishCat: "",
        wishItemId: null,
        note: ""
      });
      added++;
    });

    if (added > 0) {
      if (!state.calLayers) state.calLayers = { tasks: true, shifts: true, cycle: true, rhythms: true, birthdays: true };
      state.calLayers.birthdays = true;
      if (ta) ta.value = "";
      saveState();
      renderAll();
      activeBdayTab = "list";
      renderBirthdaysModal();
      showToast(`Добавлено: ${added}${skipped ? `, пропущено: ${skipped}` : ""}`);
    } else {
      uiAlert("Не удалось распознать даты. Используйте формат «Имя ДД.ММ» или «Имя ДД.ММ.ГГГГ».");
    }
  };

  function renderBirthdaysModal() {
    ["list", "form", "import"].forEach((t) => {
      const btn = document.getElementById("bd-tab-" + t);
      const pane = document.getElementById("bd-pane-" + t);
      if (btn) btn.classList.toggle("active", activeBdayTab === t);
      if (pane) pane.style.display = activeBdayTab === t ? "block" : "none";
    });
    if (activeBdayTab !== "list") return;

    const box = document.getElementById("bd-list-body");
    if (!box) return;
    const td = todayStr();
    const list = ensureBirthdays().map((b) => ({
      ...b,
      daysLeft: daysUntilBirthday(b.day, b.month, td)
    })).sort((a, b) => a.daysLeft - b.daysLeft);

    if (!list.length) {
      box.innerHTML = `<div class="sub-card" style="text-align:center; padding:16px; font-size:12px; color:var(--text-muted);">Дней рождения пока нет. Добавьте по одному или загрузите сразу списком во вкладке «Импорт».</div>`;
      return;
    }

    const curY = Number(td.slice(0, 4));
    box.innerHTML = list.map((b) => {
      const dateTxt = `${b.day} ${MONTHS_GEN_RU[b.month - 1] || b.month}`;
      const whenTxt = b.daysLeft === 0 ? "Сегодня" : b.daysLeft === 1 ? "Завтра" : `через ${b.daysLeft} дн.`;
      const targetY = (b.month < Number(td.slice(5, 7)) || (b.month === Number(td.slice(5, 7)) && b.day < Number(td.slice(8, 10)))) ? curY + 1 : curY;
      const ageTxt = b.year ? ` · исполнится ${Math.max(0, targetY - b.year)}` : "";
      const linkedItem = (b.wishItemId && Array.isArray(state.wishlists))
        ? state.wishlists.find((w) => w.id === b.wishItemId)
        : null;
      return `
        <div class="sub-card" style="margin-bottom:7px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="min-width:0; flex:1;">
              <div style="font-size:13px; font-weight:700;">${escapeHtml(b.name)}</div>
              <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
                ${dateTxt}${ageTxt} · <strong style="color:${b.daysLeft <= 3 ? "var(--accent-soft)" : "var(--text-muted)"};">${whenTxt}</strong>
              </div>
              ${b.wishCat ? `
                <div style="margin-top:5px;">
                  <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="openWishlistForBirthday('${escapeAttr(b.wishCat)}', ${b.wishItemId || "null"})">
                    Вишлист: ${escapeHtml(linkedItem ? linkedItem.title : b.wishCat)} ▸
                  </button>
                </div>` : ""}
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" class="mini-icon" onclick="openBirthdaysModal('form', ${b.id})" title="Редактировать">✎</button>
              <button type="button" class="mini-icon" onclick="deleteBirthday(${b.id})" title="Удалить">✕</button>
            </div>
          </div>
        </div>`;
    }).join("");
  }

  // ---------- 3. CALENDAR DAY DETAIL RENDER HELPER ----------
  window.renderCalendarExtrasForDay = function (ds) {
    const rhythms = ensureRhythms().filter((r) => r.enabled !== false);
    const bdays = window.getBirthdaysForDate(ds);
    const upcomingBdays = ds === todayStr() ? window.getUpcomingBirthdayReminders(ds).filter((b) => b.daysLeft > 0) : [];

    let out = "";

    if (bdays.length) {
      out += `<div class="cal-extra-block">` + bdays.map((b) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:3px 0;">
          <span style="font-size:12px; font-weight:700; color:var(--accent-soft);">День рождения: ${escapeHtml(b.name)}${b.turningAge !== null ? ` (${b.turningAge})` : ""}</span>
          ${b.wishCat ? `<button type="button" class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="openWishlistForBirthday('${escapeAttr(b.wishCat)}', ${b.wishItemId || "null"})">Вишлист ▸</button>` : ""}
        </div>`).join("") + `</div>`;
    }

    if (upcomingBdays.length) {
      out += `<div style="font-size:11px; color:var(--text-muted); margin-top:4px;">Скоро ДР: ` +
        upcomingBdays.map((b) => {
          const lbl = `${escapeHtml(b.name)} (через ${b.daysLeft} дн.)`;
          return b.wishCat
            ? `<a href="javascript:void(0)" style="color:var(--accent-soft); text-decoration:underline;" onclick="openWishlistForBirthday('${escapeAttr(b.wishCat)}', ${b.wishItemId || "null"})">${lbl}</a>`
            : lbl;
        }).join(", ") + `</div>`;
    }

    if (rhythms.length) {
      out += `<div class="cal-rhythm-bar">` + rhythms.map((r) => {
        const st = getRhythmStatusForDate(r, ds);
        const isDone = st && st.kind === "done";
        const isForecast = st && st.kind === "forecast";
        return `
          <button type="button" class="cal-rhythm-chip ${isDone ? "done" : (isForecast ? "forecast" : "")}" style="--rh-col:${escapeAttr(r.color || "#5b8def")};" onclick="toggleRhythmMarkForDate(${r.id}, '${ds}')">
            <span class="cal-rhythm-chip-dot"></span>
            <span>${escapeHtml(r.name)}${isDone ? " ✓" : (isForecast ? " · прогноз" : "")}</span>
          </button>`;
      }).join("") + `</div>`;
    }

    return out;
  };

  // ---------- 4. COLLAPSIBLE CUSTOM MARKS DRAWER BELOW BASE LAYERS ----------
  let calMarksDrawerOpen = false;

  window.toggleCalMarksDrawer = function () {
    calMarksDrawerOpen = !calMarksDrawerOpen;
    renderCalMarksDrawer();
  };

  window.renderCalMarksDrawer = function () {
    const drawer = document.getElementById("cal-marks-drawer");
    const toggleBtn = document.getElementById("btn-cal-marks-toggle");
    const rhythms = ensureRhythms();
    const layers = (state && state.calLayers) || {};
    const bdaysOn = layers.birthdays !== false;

    if (toggleBtn) {
      const activeCount = rhythms.filter((r) => r.enabled !== false).length + (bdaysOn ? 1 : 0);
      toggleBtn.textContent = calMarksDrawerOpen
        ? `Свои метки ▴`
        : `Свои метки${activeCount ? " (" + activeCount + ")" : ""} ▾`;
    }
    if (!drawer) return;
    drawer.style.display = calMarksDrawerOpen ? "block" : "none";
    if (!calMarksDrawerOpen) return;

    const markPills = rhythms.map((r) => {
      const on = r.enabled !== false;
      const col = escapeAttr(r.color || "#5b8def");
      return `
        <button type="button" class="cal-mark-pill ${on ? "active" : ""}" style="--rh-col:${col};" onclick="toggleRhythmEnabled(${r.id}, ${!on})">
          <span class="cal-mark-pill-dot" style="background:${col};"></span>
          <span>${escapeHtml(r.name)}</span>
        </button>`;
    }).join("");

    drawer.innerHTML = `
      <div class="cal-marks-drawer-inner">
        <div class="pill-row" style="margin-bottom:0;">
          <button type="button" class="cal-mark-pill ${bdaysOn ? "active" : ""}" style="--rh-col:var(--warning, #e5a93c);" onclick="toggleCalLayer('birthdays'); renderCalMarksDrawer();">
            <span class="cal-mark-pill-dot" style="background:var(--warning, #e5a93c);"></span>
            <span>Дни рождения</span>
          </button>
          ${markPills}
        </div>
        <div style="display:flex; gap:6px; margin-top:7px; flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 9px; font-size:10.5px;" onclick="openRhythmsModal()">Настроить метки</button>
          <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 9px; font-size:10.5px;" onclick="openBirthdaysModal('list')">Список ДР</button>
        </div>
      </div>`;
  };

})();
