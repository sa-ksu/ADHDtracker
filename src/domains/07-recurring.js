// ==================== 7. RECURRING TASKS ====================
function switchRecurringView(mode) {
  recViewMode = mode;
  document.getElementById("rec-view-all").classList.toggle("active", mode === "all");
  document.getElementById("rec-view-week").classList.toggle("active", mode === "week");
  renderRecurringList();
}

function renderRecurringList() {
  document.getElementById("rec-count-badge").textContent = state.recurring.length;
  const el = document.getElementById("recurring-list");
  const dayNames = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  if (!state.recurring.length) {
    el.innerHTML = `<div style="font-size:12px; color:var(--text-muted);">Нет регулярных задач.</div>`;
    return;
  }
  if (recViewMode === "week") {
    const order = [1, 2, 3, 4, 5, 6, 0];
    el.innerHTML = order.map(d => {
      const items = state.recurring.filter(r => r.days.includes(d));
      return `
        <div class="sub-card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <strong style="font-size:12.5px; color:var(--accent-soft);">${dayNames[d]}</strong>
            <span class="tag-pill">${items.length} дел</span>
          </div>
          ${items.length ? items.map(it => `<div style="font-size:11.5px; display:flex; justify-content:space-between; padding:2px 0;"><span>• ${escapeHtml(it.name)} (+${it.pts} б.)</span><span style="cursor:pointer; color:var(--text-muted);" onclick="openRecurringModal(${it.id})">✎</span></div>`).join("") : `<div style="font-size:11px; color:var(--text-muted);">Свободный день</div>`}
        </div>
      `;
    }).join("");
    return;
  }
  el.innerHTML = state.recurring.map(r => `
    <div class="task-row" style="padding:7px 2px;">
      <div>
        <div style="font-weight:600; font-size:13px;">${escapeHtml(r.name)} <span style="color:var(--accent-soft); font-size:11px;">+${r.pts} б.</span></div>
        <div style="font-size:11px; color:var(--text-muted);">${r.days.map(d => dayNames[d]).join(", ")}</div>
      </div>
      <div style="display:flex; gap:5px;">
        <button class="mini-icon" onclick="openRecurringModal(${r.id})">✎</button>
        <button class="mini-icon" onclick="deleteRecurring(${r.id})">✕</button>
      </div>
    </div>
  `).join("");
}

function openRecurringModal(editId = null) {
  document.getElementById("rec-edit-id").value = editId || "";
  const catSel = document.getElementById("rec-cat-select");
  const cats = [...new Set(state.habits.filter(h => h.type === "earn").map(h => h.cat))];
  catSel.innerHTML = `<option value="__manual__">— Ввести вручную —</option><option value="__bundle__"> Выбрать из комплекса (раскроется в задачи)</option>` + cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");

  let selectedDays = [1, 3, 5];
  if (editId) {
    const r = state.recurring.find(x => x.id === editId);
    if (!r) return;
    document.getElementById("rec-modal-title").textContent = "Редактировать регулярное дело";
    document.getElementById("rec-name").value = r.name;
    document.getElementById("rec-pts").value = r.pts;
    selectedDays = [...r.days];
  } else {
    document.getElementById("rec-modal-title").textContent = "Новое регулярное дело";
    document.getElementById("rec-name").value = "";
    document.getElementById("rec-pts").value = 5;
  }
  onRecCatChange();
  renderRecDowGrid(selectedDays);
  openModal("modal-recurring");
}

function onRecCatChange() {
  const cat = document.getElementById("rec-cat-select").value;
  const wrap = document.getElementById("rec-item-picker-wrap");
  const manualBox = document.getElementById("rec-manual-fields");
  const itemSel = document.getElementById("rec-item-select");

  if (cat === "__manual__") {
    wrap.style.display = "none";
    manualBox.style.display = "block";
    return;
  }
  wrap.style.display = "block";
  if (cat === "__bundle__") {
    manualBox.style.display = "none";
    document.getElementById("rec-item-picker-lbl").textContent = "2. Выбрать комплекс (все его дела добавятся по отдельности)";
    itemSel.innerHTML = `<option value="">— Выбери комплекс —</option>` + state.bundles.map(b => `<option value="${b.id}">${escapeHtml(b.name)} (${b.habitIds.length} дел)</option>`).join("");
  } else {
    manualBox.style.display = "block";
    document.getElementById("rec-item-picker-lbl").textContent = "2. Выбрать дело из категории";
    const items = state.habits.filter(h => h.type === "earn" && h.cat === cat).sort((a, b) => a.pts - b.pts);
    itemSel.innerHTML = `<option value="">— Выбери дело —</option>` + items.map(h => `<option value="${h.id}">${escapeHtml(h.name)} (+${h.pts} б.)</option>`).join("");
  }
}

function onRecItemChange() {
  const cat = document.getElementById("rec-cat-select").value;
  if (cat === "__bundle__") return;
  const id = parseInt(document.getElementById("rec-item-select").value);
  const h = state.habits.find(x => x.id === id);
  if (h) {
    document.getElementById("rec-name").value = h.name;
    document.getElementById("rec-pts").value = h.pts;
  }
}

function renderRecDowGrid(selectedDays) {
  const order = [{ d: 1, l: "Пн" }, { d: 2, l: "Вт" }, { d: 3, l: "Ср" }, { d: 4, l: "Чт" }, { d: 5, l: "Пт" }, { d: 6, l: "Сб" }, { d: 0, l: "Вс" }];
  document.getElementById("rec-dow-grid").innerHTML = order.map(o => {
    const load = state.recurring.filter(r => r.days.includes(o.d)).length;
    const isSel = selectedDays.includes(o.d);
    return `<div class="dow-btn ${isSel ? "selected" : ""}" data-dow="${o.d}" onclick="this.classList.toggle('selected')"><span class="dow-day">${o.l}</span><span class="dow-load">${load} дел</span></div>`;
  }).join("");
}

function saveRecurring() {
  const editId = document.getElementById("rec-edit-id").value;
  const cat = document.getElementById("rec-cat-select").value;
  const days = [...document.querySelectorAll("#rec-dow-grid .dow-btn.selected")].map(el => parseInt(el.dataset.dow));
  if (!days.length) return uiAlert("Выбери хотя бы один день недели.");

  if (cat === "__bundle__" && !editId) {
    const bId = parseInt(document.getElementById("rec-item-select").value);
    const b = state.bundles.find(x => x.id === bId);
    if (!b) return uiAlert("Выбери комплекс.");
    let cnt = 0;
    b.habitIds.forEach(hid => {
      const h = state.habits.find(x => x.id === hid);
      if (h) {
        state.recurring.push({ id: Date.now() + Math.random(), name: h.name, pts: h.pts, days });
        cnt++;
      }
    });
    checkNewDayRollover();
    saveState(); closeModal("modal-recurring"); renderToday();
    showToast(`Добавлено ${cnt} отдельных регулярных дел из комплекса «${b.name}»`);
    return;
  }

  const name = document.getElementById("rec-name").value.trim();
  const pts = parseFloat(document.getElementById("rec-pts").value) || 3;
  if (!name) return uiAlert("Укажи название дела.");

  if (editId) {
    const r = state.recurring.find(x => String(x.id) === String(editId));
    if (r) { r.name = name; r.pts = pts; r.days = days; }
  } else {
    state.recurring.push({ id: Date.now(), name, pts, days });
  }
  checkNewDayRollover();
  saveState(); closeModal("modal-recurring"); renderToday();
  showToast("Регулярное расписание сохранено");
}

function deleteRecurring(id) {
  SyncPolicy.noteDeleted(state, "recurring", id);
  state.recurring = state.recurring.filter(x => x.id !== id);
  saveState(); renderRecurringList();
}

// --- Прямая синхронизация регулярных дел с планом на сегодня ---
(function() {
  // ---------- 1. DIRECT SYNC: RECURRING <-> TODAY PLAN ----------
  window.deleteRecurring = function(id) {
    const td = todayStr();
    SyncPolicy.noteDeleted(state, "recurring", id);
    (state.tasks || []).filter(t => t.date === td && t.recId === id && !t.done).forEach(t => SyncPolicy.noteDeleted(state, "tasks", t.id));
    state.recurring = (state.recurring || []).filter(x => x.id !== id);
    // Remove uncompleted today tasks linked to this recurring rule (keep past completed history intact)
    state.tasks = (state.tasks || []).filter(t => !(t.date === td && t.recId === id && !t.done));
    saveState();
    renderRecurringList();
    renderToday();
    renderProgressCalendar();
    showToast("Регулярное дело удалено из правил и сегодняшнего списка");
  };

  const _origSaveRecurringV8 = window.saveRecurring;
  window.saveRecurring = function() {
    const editId = document.getElementById("rec-edit-id").value;
    _origSaveRecurringV8();
    const td = todayStr();
    const dow = new Date().getDay();
    if (editId) {
      const rec = (state.recurring || []).find(r => String(r.id) === String(editId));
      if (rec) {
        const activeToday = Array.isArray(rec.days) && rec.days.includes(dow);
        if (!activeToday) {
          // Day of week removed -> remove uncompleted task from today
          state.tasks = (state.tasks || []).filter(t => !(t.date === td && String(t.recId) === String(rec.id) && !t.done));
        } else {
          // Sync name & points on uncompleted today task
          let found = false;
          (state.tasks || []).forEach(t => {
            if (t.date === td && String(t.recId) === String(rec.id)) {
              found = true;
              if (!t.done) { t.name = rec.name; t.pts = rec.pts; }
            }
          });
          if (!found) {
            state.tasks.push({ id: Date.now() + Math.random(), recId: rec.id, name: rec.name, pts: rec.pts, done: false, date: td, time: "", highEnergy: false, postpones: 0 });
          }
        }
      }
    } else {
      checkNewDayRollover();
    }
    saveState();
    renderRecurringList();
    renderToday();
    renderProgressCalendar();
  };

})();

// --- Отображение и удаление серий повторяющихся задач в «Регулярных делах» ---
(function() {
  // ---------- 4. SHOW REPEATING TASKS (t.repeat) INSIDE "РЕГУЛЯРНЫЕ ДЕЛА" ----------
  const _origRenderRecV2103 = window.renderRecurringList;
  if (typeof _origRenderRecV2103 === "function") {
    window.renderRecurringList = function() {
      _origRenderRecV2103();
      const box = document.getElementById("recurring-list");
      if (!box || !state) return;
      const repTasks = (state.tasks || []).filter(t => t.repeat && t.repeat !== "none");
      // Deduplicate by name+repeat
      const seen = new Set();
      const uniqRep = [];
      repTasks.forEach(t => {
        const key = `${t.name}|${t.repeat}`;
        if (!seen.has(key)) { seen.add(key); uniqRep.push(t); }
      });
      const badge = document.getElementById("rec-count-badge");
      if (badge) badge.textContent = (state.recurring || []).length + uniqRep.length;
      if (!uniqRep.length) return;

      const repLbls = { daily: "Каждый день", weekly: "Каждую неделю", monthly: "Каждый месяц" };
      const sec = document.createElement("div");
      sec.style.marginTop = "8px";
      sec.innerHTML = `<div style="font-size:11px; font-weight:700; color:var(--text-muted); margin-bottom:5px;">Повторяющиеся задачи из плана:</div>` +
        uniqRep.map(t => `
          <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:12.5px;">${escapeHtml(t.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">${repLbls[t.repeat] || t.repeat}</div>
            </div>
            <button type="button" class="mini-icon" title="Удалить серию повторов" onclick="deleteRepeatingTaskSeries('${escapeAttr(t.name)}')">✕</button>
          </div>
        `).join("");
      box.appendChild(sec);
    };
  }

  window.deleteRepeatingTaskSeries = async function(name) {
    if (!await uiConfirm(`Удалить все повторы задачи «${name}»?`)) return;
    (state.tasks || []).filter(t => t.name === name && ((t.repeat && t.repeat !== "none") || t.repKey || !t.done)).forEach(t => SyncPolicy.noteDeleted(state, "tasks", t.id));
    state.tasks = (state.tasks || []).filter(t => !(t.name === name && ((t.repeat && t.repeat !== "none") || t.repKey || !t.done)));
    saveState();
    if (typeof renderAll === "function") renderAll();
    showToast(`Повторы «${name}» удалены`);
  };

})();
