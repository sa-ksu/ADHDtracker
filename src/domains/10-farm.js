// ==================== 10. FARM & SHOP (WITH INSTANT SEARCH) ====================
function switchFarmMode(mode) {
  farmMode = mode;
  document.getElementById("pill-earn").classList.toggle("active", mode === "earn");
  document.getElementById("pill-spend").classList.toggle("active", mode === "spend");
  document.getElementById("bundles-card").style.display = mode === "earn" ? "block" : "none";
  renderFarm();
}

function toggleHabitCat(cat) {
  openHabitCats[cat] = !openHabitCats[cat];
  renderFarm();
}

function toggleBundleExpand(id) {
  expandedBundles[id] = !expandedBundles[id];
  renderFarm();
}

function renderFarm() {
  const favs = state.habits.filter(h => h.fav);
  document.getElementById("favorites-strip").innerHTML = favs.length ? favs.map(h => `
    <div class="fav-chip" onclick="triggerHabit(${h.id})">
      <span class="cat-dot dot-${h.color}" style="margin:0;"></span>
      <span>${escapeHtml(h.name)}</span>
      <strong style="color:var(--accent-soft);">${h.type === "earn" ? "+" : "−"}${h.pts} б.</strong>
    </div>
  `).join("") : `<div style="font-size:11px; color:var(--text-muted);">Нажми ★ на любом пункте для быстрого доступа</div>`;

  document.getElementById("bundles-grid").innerHTML = state.bundles.map(b => {
    const items = b.habitIds.map(id => state.habits.find(h => h.id === id)).filter(Boolean);
    const total = formatPts(items.reduce((s, h) => s + h.pts, 0) + (b.bonus || 0));
    const isExp = !!expandedBundles[b.id];
    return `
      <div class="sub-card" style="margin-bottom:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div style="flex:1; min-width:0; cursor:pointer;" onclick="toggleBundleExpand(${b.id})">
            <div style="font-weight:700; font-size:13.5px;">${isExp ? "▾ " : "▸ "}${escapeHtml(b.name)}</div>
            <div style="font-size:11px; color:var(--text-muted);">${items.length} дел · Нажми, чтобы ${isExp ? "свернуть" : "посмотреть состав"}</div>
          </div>
          <div style="display:flex; gap:5px; align-items:center;">
            <button class="btn btn-pill" onclick="triggerBundle(${b.id})">+${total} б.</button>
            <button class="mini-icon" onclick="openBundleModal(${b.id})">✎</button>
          </div>
        </div>
        ${isExp ? `
          <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-color); font-size:12px;">
            ${items.map(it => `<div style="display:flex; justify-content:space-between; padding:3px 0;"><span>• ${escapeHtml(it.name)}</span><span style="color:var(--accent-soft);">+${it.pts} б.</span></div>`).join("")}
            ${b.bonus ? `<div style="display:flex; justify-content:space-between; padding:3px 0; color:var(--success);"><span>• Бонус за комплекс</span><span>+${b.bonus} б.</span></div>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");

  const td = todayStr();
  const searchEl = document.getElementById("farm-search-input");
  const q = searchEl ? searchEl.value.trim().toLowerCase() : "";
  const filtered = state.habits.filter(h => h.type === farmMode && (!q || h.name.toLowerCase().includes(q) || h.cat.toLowerCase().includes(q)));
  const groups = {};
  filtered.forEach(h => { if (!groups[h.cat]) groups[h.cat] = []; groups[h.cat].push(h); });

  const container = document.getElementById("habits-container");
  if (!Object.keys(groups).length) {
    container.innerHTML = `<div class="sub-card" style="text-align:center; font-size:12px; color:var(--text-muted);">Ничего не найдено по запросу «${escapeHtml(q)}».</div>`;
    return;
  }
  container.innerHTML = Object.keys(groups).map((cat) => {
    groups[cat].sort((a, b) => a.pts - b.pts);
    const isOpen = q ? true : !!openHabitCats[cat];
    return `
    <div class="card ${isOpen ? "open" : ""}">
      <div class="card-header" style="cursor:pointer;" onclick="toggleHabitCat('${escapeAttr(cat)}')">
        <span class="card-title">${escapeHtml(cat)} <span class="tag-pill">${groups[cat].length}</span></span>
        <span style="font-size:12px; color:var(--text-muted);">${isOpen ? "▴" : "▾"}</span>
      </div>
      <div class="drawer-body">
        ${groups[cat].map(h => {
          const todayCount = farmMode === "spend" ? state.pointsLog.filter(l => l.date === td && l.type === "spend" && l.habitId === h.id).length : 0;
          return `
          <div class="task-row">
            <div class="task-left" style="cursor:pointer;" onclick="triggerHabit(${h.id})">
              <div class="cat-dot dot-${h.color}" style="margin:0; flex-shrink:0;"></div>
              <div style="min-width:0;">
                <div class="task-name">${escapeHtml(h.name)}</div>
                <div class="task-meta">
                  <span>${h.unit === "per100rub" ? `${h.pts} б. / 100 ₽` : `${h.type === "earn" ? "+" : "−"}${h.pts} б.`}</span>
                  ${h.highEnergy ? `<span class="tag-pill">⚡ На высокую энергию</span>` : ""}
                  ${todayCount > 0 ? `<span class="tag-pill">Сегодня: ${todayCount}×</span>` : ""}
                </div>
              </div>
            </div>
            <div style="display:flex; gap:5px; align-items:center;">
              <button class="mini-icon" onclick="toggleHabitFav(${h.id})" style="color:${h.fav ? "var(--accent-soft)" : "var(--text-muted)"};">★</button>
              <button class="mini-icon" onclick="openHabitModal(${h.id})">✎</button>
            </div>
          </div>
        `}).join("")}
      </div>
    </div>
  `}).join("");
}

async function triggerHabit(id) {
  const h = state.habits.find(x => x.id === id);
  if (!h) return;
  let pts = h.pts;
  if (h.unit === "per100rub") {
    const rub = parseFloat(await uiPrompt(`Сколько рублей потрачено на «${h.name}»? (100 ₽ = ${h.pts} б.)`));
    if (isNaN(rub) || rub <= 0) return;
    pts = formatPts((rub / 100) * h.pts);
  }
  if (h.type === "earn") earnAction(pts, h.name, { habitId: h.id });
  else spendAction(pts, h.name, h.id);
}

function toggleHabitFav(id) {
  const h = state.habits.find(x => x.id === id);
  if (h) { h.fav = !h.fav; saveState(); renderFarm(); }
}

function populateHabitCatSelect(selectedCat = "") {
  const type = document.getElementById("hb-type").value;
  const cats = [...new Set(state.habits.filter(h => h.type === type).map(h => h.cat))];
  const sel = document.getElementById("hb-cat-select");
  sel.innerHTML = cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("") + `<option value="__new__">+ Создать новую категорию...</option>`;
  if (selectedCat && cats.includes(selectedCat)) sel.value = selectedCat;
  toggleNewHabitCatInput(sel.value);
}

function toggleNewHabitCatInput(val) {
  document.getElementById("hb-cat-new").style.display = val === "__new__" ? "block" : "none";
}

function openHabitModal(editId = null) {
  document.getElementById("hb-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-habit");
  if (editId) {
    const h = state.habits.find(x => x.id === editId);
    if (!h) return;
    document.getElementById("habit-modal-title").textContent = "Редактировать пункт";
    document.getElementById("hb-name").value = h.name;
    document.getElementById("hb-pts").value = h.pts;
    document.getElementById("hb-unit").value = h.unit || "fixed";
    document.getElementById("hb-type").value = h.type;
    populateHabitCatSelect(h.cat);
    document.getElementById("hb-high-energy").checked = !!h.highEnergy;
    document.getElementById("hb-color").value = h.color || "mint";
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("habit-modal-title").textContent = "Новый пункт";
    document.getElementById("hb-name").value = "";
    document.getElementById("hb-pts").value = "";
    document.getElementById("hb-unit").value = "fixed";
    document.getElementById("hb-type").value = farmMode;
    populateHabitCatSelect();
    document.getElementById("hb-cat-new").value = "";
    document.getElementById("hb-high-energy").checked = false;
    document.getElementById("hb-color").value = "mint";
    delBtn.style.display = "none";
  }
  openModal("modal-habit");
}

function saveHabit() {
  const editId = document.getElementById("hb-edit-id").value;
  const name = document.getElementById("hb-name").value.trim();
  const pts = parseFloat(document.getElementById("hb-pts").value);
  const unit = document.getElementById("hb-unit").value;
  const type = document.getElementById("hb-type").value;
  const catSel = document.getElementById("hb-cat-select").value;
  const cat = catSel === "__new__" ? (document.getElementById("hb-cat-new").value.trim() || "Общее") : catSel;
  const highEnergy = document.getElementById("hb-high-energy").checked;
  const color = document.getElementById("hb-color").value;
  if (!name || isNaN(pts) || pts <= 0) return uiAlert("Заполни название и баллы.");

  if (editId) {
    const h = state.habits.find(x => String(x.id) === String(editId));
    if (h) Object.assign(h, { name, pts, unit, type, cat, highEnergy, color });
  } else {
    state.habits.push({ id: Date.now(), name, pts, unit, type, cat, highEnergy, color, fav: false });
  }
  openHabitCats[cat] = true;
  saveState(); closeModal("modal-habit"); renderFarm();
}

function deleteHabit() {
  const editId = document.getElementById("hb-edit-id").value;
  SyncPolicy.noteDeleted(state, "habits", editId);
  state.habits = state.habits.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-habit"); renderFarm();
}

function triggerBundle(id) {
  const b = state.bundles.find(x => x.id === id);
  if (!b) return;
  const items = b.habitIds.map(hid => state.habits.find(h => h.id === hid)).filter(Boolean);
  const total = formatPts(items.reduce((s, h) => s + h.pts, 0) + (b.bonus || 0));
  items.forEach(h => advanceLinkedQuests(h.id, null, 1));
  earnAction(total, `Комплекс: ${b.name}`);
}

function openBundleModal(editId = null) {
  document.getElementById("bnd-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-bundle");
  let selectedIds = [];
  if (editId) {
    const b = state.bundles.find(x => x.id === editId);
    if (!b) return;
    document.getElementById("bnd-modal-title").textContent = "Редактировать комплекс";
    document.getElementById("bnd-name").value = b.name;
    document.getElementById("bnd-bonus").value = b.bonus || 0;
    selectedIds = [...b.habitIds];
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("bnd-modal-title").textContent = "Новый комплекс";
    document.getElementById("bnd-name").value = "";
    document.getElementById("bnd-bonus").value = 0;
    delBtn.style.display = "none";
  }
  bndFilterCat = "Все";
  renderBundlePicker(selectedIds);
  openModal("modal-bundle");
}

function renderBundlePicker(selectedIds) {
  const earnHabits = state.habits.filter(h => h.type === "earn" && h.unit === "fixed");
  const cats = ["Все", ...new Set(earnHabits.map(h => h.cat))];
  document.getElementById("bnd-cat-pills").innerHTML = cats.map(c => `<button class="seg-pill ${bndFilterCat === c ? "active" : ""}" onclick="setBndFilter('${escapeAttr(c)}')">${escapeHtml(c)}</button>`).join("");
  const visible = bndFilterCat === "Все" ? earnHabits : earnHabits.filter(h => h.cat === bndFilterCat);
  document.getElementById("bnd-checklist").innerHTML = visible.map(h => `
    <label style="display:flex; align-items:center; gap:8px; padding:6px 2px; border-bottom:1px solid var(--border-color); font-size:12px;">
      <input type="checkbox" class="bnd-chk" value="${h.id}" data-pts="${h.pts}" ${selectedIds.includes(h.id) ? "checked" : ""} onchange="updateBundleLiveSum()">
      <span style="flex:1;">${escapeHtml(h.name)}</span>
      <span style="color:var(--accent-soft);">+${h.pts} б.</span>
    </label>
  `).join("");
  updateBundleLiveSum();
}

function setBndFilter(c) {
  const currentChecked = [...document.querySelectorAll(".bnd-chk:checked")].map(el => parseInt(el.value));
  bndFilterCat = c;
  renderBundlePicker(currentChecked);
}

function updateBundleLiveSum() {
  const sumItems = [...document.querySelectorAll(".bnd-chk:checked")].reduce((s, el) => s + parseFloat(el.dataset.pts || 0), 0);
  const bonus = parseFloat(document.getElementById("bnd-bonus").value) || 0;
  document.getElementById("bnd-live-total").textContent = `${formatPts(sumItems + bonus)} б.`;
}

async function quickAddHabitInBundle() {
  const name = await uiPrompt("Название нового пункта:");
  if (!name || !name.trim()) return;
  const pts = parseFloat(await uiPrompt("Сколько баллов начислять?", "3")) || 3;
  const newH = { id: Date.now(), name: name.trim(), pts, unit: "fixed", type: "earn", cat: bndFilterCat === "Все" ? "Домашние дела" : bndFilterCat, color: "mint", fav: false, highEnergy: false };
  state.habits.push(newH);
  saveState();
  const checked = [...document.querySelectorAll(".bnd-chk:checked")].map(el => parseInt(el.value));
  checked.push(newH.id);
  renderBundlePicker(checked);
}

function saveBundle() {
  const editId = document.getElementById("bnd-edit-id").value;
  const name = document.getElementById("bnd-name").value.trim();
  const bonus = parseFloat(document.getElementById("bnd-bonus").value) || 0;
  const habitIds = [...document.querySelectorAll(".bnd-chk:checked")].map(el => parseInt(el.value));
  if (!name || !habitIds.length) return uiAlert("Введи название и отметь пункты.");
  if (editId) {
    const b = state.bundles.find(x => String(x.id) === String(editId));
    if (b) { b.name = name; b.bonus = bonus; b.habitIds = habitIds; }
  } else {
    state.bundles.push({ id: Date.now(), name, bonus, habitIds });
  }
  saveState(); closeModal("modal-bundle"); renderFarm();
}

function deleteBundle() {
  const editId = document.getElementById("bnd-edit-id").value;
  state.bundles = state.bundles.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-bundle"); renderFarm();
}

function updateConvPreview() {
  const rub = parseFloat(document.getElementById("conv-rub").value) || 0;
  document.getElementById("conv-preview").textContent = `Эквивалент: ${formatPts((rub / 100) * 10)} б.`;
}

function applyConvert(dir) {
  const rub = parseFloat(document.getElementById("conv-rub").value);
  if (isNaN(rub) || rub <= 0) return;
  const pts = formatPts((rub / 100) * 10);
  const note = document.getElementById("conv-note").value.trim() || `${rub} ₽`;
  closeModal("modal-converter");
  if (dir === "earn") earnAction(pts, `Конвертер: ${note}`);
  else spendAction(pts, `Конвертер: ${note}`);
}


// --- Настройка бонуса за 100% дня (внутри раздела «Фарм») ---
function openFarmBonusModal() {
  const el = document.getElementById("farm-cfg-daily-bonus");
  if (el) el.value = state.dailyBonus !== undefined ? state.dailyBonus : 15;
  openModal("modal-farm-bonus");
}

function saveFarmBonusModal() {
  const val = parseFloat(document.getElementById("farm-cfg-daily-bonus")?.value);
  if (!isNaN(val) && val >= 0) state.dailyBonus = val;
  saveState();
  closeModal("modal-farm-bonus");
  renderAll();
  showToast("Бонус дня сохранён");
}
