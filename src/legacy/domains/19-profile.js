// ==================== 19. NAVIGATION, UNIFIED PROFILE, PERSONAL VAULT, SNAPSHOTS & BACKUP ====================
function switchView(viewId, navEl) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-" + viewId).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  if (navEl) navEl.classList.add("active");
  const titles = { today: "Сегодня", farm: "Фарм и магазин", study: "Учёба", body: "Тело", finance: "Финансы", compass: "Ориентиры" };
  document.getElementById("page-heading").textContent = titles[viewId] || "Система баллов";
  if (viewId === "study") renderStudyNav();
  if (viewId === "body") applySectionVisibility();
  if (viewId === "finance") applySectionVisibility();
}

function openOrientirsView() {
  switchView("compass", null);
}

function toggleAccordion(id) { document.getElementById(id).classList.toggle("acc-collapsed"); }
function openModal(id) { document.getElementById(id).classList.add("show"); }
function closeModal(id) { document.getElementById(id).classList.remove("show"); }

function openSettingsModal(tab = "general") {
  document.getElementById("prof-name").value = state.profile.name || "Друг";
  document.getElementById("prof-age").value = state.profile.age || 26;
  document.getElementById("prof-addr").value = state.profile.addressForm || "мисс";
  document.getElementById("set-init-bal").value = Math.round(getLiveWalletBalance());
  document.getElementById("prof-height").value = state.profile.height || 168;
  document.getElementById("prof-weight").value = state.body.weight || 62;
  document.getElementById("prof-goal-w").value = state.body.goal || 58;
  document.getElementById("prof-kbzhu-mode").value = state.body.goalMode || "lose";
  document.getElementById("prof-deficit-pct").value = (typeof state.body.deficitPct === "number") ? state.body.deficitPct : 15;
  document.getElementById("prof-steps-avg").value = state.body.customAvgSteps || 0;
  document.getElementById("prof-gym-days").value = state.body.gymDaysPerWeek !== undefined ? state.body.gymDaysPerWeek : 3;
  document.getElementById("prof-gym-min").value = state.body.gymDurationMin || 60;
  document.getElementById("prof-aspirations").value = state.profile.aspirations || "";
  document.getElementById("set-daily-budget").value = state.dailyBudget;
  document.getElementById("set-daily-bonus").value = state.dailyBonus;
  document.getElementById("chk-show-notes").checked = state.uiPrefs.showNotesFab !== false;
  document.getElementById("chk-show-helper").checked = state.uiPrefs.showHelperFab !== false;
  document.getElementById("vault-bio-text").value = state.profile.bio || "";
  toggleVaultBioEdit(!(state.profile.bio && state.profile.bio.trim().length > 0));
  updateBackupStatusUI();
  renderThemeGallery();
  switchSettingsTab(tab);
  renderSnapshotsList();
  renderRemindersList();
  renderVaultItems();
  openModal("modal-settings");
}

function switchSettingsTab(tab) {
  ["general", "reminders", "themes", "vault"].forEach(k => {
    const p = document.getElementById("set-tab-" + k);
    const pane = document.getElementById("set-pane-" + k);
    if (p) p.classList.toggle("active", k === tab);
    if (pane) pane.style.display = k === tab ? "block" : "none";
  });
}

function saveSettings() {
  state.profile.name = document.getElementById("prof-name").value.trim() || "Друг";
  state.profile.age = parseInt(document.getElementById("prof-age").value, 10) || 26;
  state.profile.addressForm = document.getElementById("prof-addr").value.trim() || "мисс";

  const desiredWallet = parseFloat(document.getElementById("set-init-bal").value);
  if (!isNaN(desiredWallet)) {
    const curWallet = getLiveWalletBalance();
    state.initialBalance = ((typeof state.initialBalance === "number") ? state.initialBalance : 0) + (desiredWallet - curWallet);
  }

  state.profile.height = parseInt(document.getElementById("prof-height").value, 10) || 168;
  const nw = parseFloat(document.getElementById("prof-weight").value);
  if (!isNaN(nw) && nw > 20) state.body.weight = nw;
  const ng = parseFloat(document.getElementById("prof-goal-w").value);
  if (!isNaN(ng) && ng > 20) state.body.goal = ng;
  state.body.goalMode = document.getElementById("prof-kbzhu-mode").value || "lose";
  const pDef = parseFloat(document.getElementById("prof-deficit-pct").value);
  if (!isNaN(pDef) && pDef >= 0) state.body.deficitPct = pDef;
  state.body.customAvgSteps = parseInt(document.getElementById("prof-steps-avg").value, 10) || 0;
  const gd = parseFloat(document.getElementById("prof-gym-days").value);
  if (!isNaN(gd)) state.body.gymDaysPerWeek = gd;
  state.body.gymDurationMin = parseInt(document.getElementById("prof-gym-min").value, 10) || 60;

  state.profile.aspirations = document.getElementById("prof-aspirations").value.trim();
  state.dailyBudget = parseInt(document.getElementById("set-daily-budget").value, 10) || 300;
  state.dailyBonus = parseFloat(document.getElementById("set-daily-bonus").value) || 15;
  state.uiPrefs.showNotesFab = document.getElementById("chk-show-notes").checked;
  state.uiPrefs.showHelperFab = document.getElementById("chk-show-helper").checked;
  saveState(); syncCornerWidgets(); closeModal("modal-settings"); renderAll();
  showToast("Профиль и расчёт КБЖУ сохранены");
}

let revealedVaultIds = {};
function toggleVaultBioEdit(editing) {
  vaultBioEditing = editing;
  const bio = (state.profile.bio || "").trim();
  const disp = document.getElementById("vault-bio-display");
  const ed = document.getElementById("vault-bio-editor");
  const editBtn = document.getElementById("btn-edit-vault-bio");
  if (!editing && bio) {
    disp.textContent = bio;
    disp.style.display = "block";
    ed.style.display = "none";
    editBtn.style.display = "inline-flex";
  } else {
    disp.style.display = "none";
    ed.style.display = "block";
    editBtn.style.display = "none";
  }
}

function saveVaultBio() {
  state.profile.bio = document.getElementById("vault-bio-text").value.trim();
  saveState();
  toggleVaultBioEdit(false);
  showToast("Анкета о себе сохранена");
}

function renderVaultItems() {
  const box = document.getElementById("vault-items-list");
  if (!state.vaultItems.length) {
    box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:10px;">Сейф пуст. Добавь пароли, важные коды или личные заметки.</div>`;
    return;
  }
  box.innerHTML = state.vaultItems.map(item => {
    const isRev = !item.masked || !!revealedVaultIds[item.id];
    const displaySecret = isRev ? escapeHtml(item.secret) : "••••••••••••";
    return `
      <div class="sub-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
          <div>
            <span class="tag-pill">${escapeHtml(item.cat)}</span>
            <strong style="font-size:13px; margin-left:4px;">${escapeHtml(item.title)}</strong>
          </div>
          <div style="display:flex; gap:4px;">
            ${item.masked ? `<button class="mini-icon" onclick="toggleVaultReveal(${item.id})" title="Показать/скрыть"></button>` : ""}
            <button class="mini-icon" onclick="copyVaultSecret(${item.id})" title="Скопировать"></button>
            <button class="mini-icon" onclick="openVaultItemModal(${item.id})">✎</button>
            <button class="mini-icon" onclick="deleteVaultItem(${item.id})">✕</button>
          </div>
        </div>
        <div style="font-size:12.5px; white-space:pre-wrap; word-break:break-all; color:var(--accent-soft);">${displaySecret}</div>
      </div>
    `;
  }).join("");
}

function toggleVaultReveal(id) {
  revealedVaultIds[id] = !revealedVaultIds[id];
  renderVaultItems();
}

function copyVaultSecret(id) {
  const item = state.vaultItems.find(x => x.id === id);
  if (!item) return;
  try { navigator.clipboard.writeText(item.secret); showToast("Скопировано в буфер обмена"); } catch (e) {}
}

function openVaultItemModal(editId = null) {
  document.getElementById("vi-edit-id").value = editId || "";
  if (editId) {
    const item = state.vaultItems.find(x => x.id === editId);
    if (!item) return;
    document.getElementById("vi-modal-title").textContent = "Редактировать запись";
    document.getElementById("vi-cat").value = item.cat;
    document.getElementById("vi-title").value = item.title;
    document.getElementById("vi-secret").value = item.secret;
    document.getElementById("vi-masked").checked = !!item.masked;
  } else {
    document.getElementById("vi-modal-title").textContent = "Новая запись в сейф";
    document.getElementById("vi-cat").value = "Пароли и доступы";
    document.getElementById("vi-title").value = "";
    document.getElementById("vi-secret").value = "";
    document.getElementById("vi-masked").checked = true;
  }
  openModal("modal-vault-item");
}

function saveVaultItem() {
  const editId = document.getElementById("vi-edit-id").value;
  const cat = document.getElementById("vi-cat").value;
  const title = document.getElementById("vi-title").value.trim();
  const secret = document.getElementById("vi-secret").value.trim();
  const masked = document.getElementById("vi-masked").checked;
  if (!title || !secret) return uiAlert("Заполни заголовок и содержимое.");
  if (editId) {
    const item = state.vaultItems.find(x => String(x.id) === String(editId));
    if (item) Object.assign(item, { cat, title, secret, masked });
  } else {
    state.vaultItems.unshift({ id: Date.now(), cat, title, secret, masked });
  }
  saveState(); closeModal("modal-vault-item"); renderVaultItems();
  showToast("Сохранено в личный сейф");
}

async function deleteVaultItem(id) {
  if (!await uiConfirm("Удалить запись из сейфа?")) return;
  state.vaultItems = state.vaultItems.filter(x => x.id !== id);
  saveState(); renderVaultItems();
}

function updateBackupStatusUI() {
  const dot = document.getElementById("settings-backup-dot");
  const lbl = document.getElementById("backup-status-label");
  const last = state.lastBackupDate;
  const stale = !last || diffDaysStr(last, todayStr()) >= 7;
  if (dot) dot.style.display = stale ? "block" : "none";
  if (lbl) {
    lbl.textContent = last
      ? `Резервная копия JSON (последняя: ${last})`
      : `Резервная копия JSON (рекомендуется сохранять раз в 7 дней)`;
  }
}

function renderSnapshotsList() {
  const keys = Object.keys(state.snapshots || {}).sort().reverse();
  const el = document.getElementById("snapshots-list");
  if (!keys.length) { el.innerHTML = `<div style="font-size:11px; color:var(--text-muted);">Снимки формируются автоматически каждый день.</div>`; return; }
  el.innerHTML = keys.map(k => {
    const s = state.snapshots[k];
    return `<div style="display:flex; justify-content:space-between; align-items:center; padding:5px 0; border-bottom:1px solid var(--border-color); font-size:12px;">
      <span>${k} · ${formatPts(s.points || 0)} б.</span>
      <button class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px;" onclick="restoreSnapshot('${k}')">Восстановить</button>
    </div>`;
  }).join("");
}

async function restoreSnapshot(dateKey) {
  if (!await uiConfirm(`Восстановить состояние за ${dateKey}?`)) return;
  const snap = state.snapshots[dateKey];
  if (!snap) return;
  const savedSnaps = state.snapshots;
  const savedBooks = state.readerBooks;
  state = mergeWithDefaults(JSON.parse(JSON.stringify(snap)));
  state.snapshots = savedSnaps;
  state.readerBooks = savedBooks;
  saveState(); closeModal("modal-settings"); renderAll();
  showToast(`Восстановлен снимок за ${dateKey}`);
}

function exportBackup() {
  state.lastBackupDate = todayStr();
  saveState();
  updateBackupStatusUI();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `sistema_ballov_${todayStr()}.json`;
  a.click();
}

async function shareBackupToGoogleDrive() {
  state.lastBackupDate = todayStr();
  saveState();
  updateBackupStatusUI();
  const fileName = `sistema_ballov_${todayStr()}.json`;
  const jsonStr = JSON.stringify(state, null, 2);
  try {
    const file = new File([jsonStr], fileName, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Резервная копия — Система баллов" });
      return;
    }
  } catch (e) {}
  exportBackup();
}

function exportGoogleTasksICS() {
  const td = todayStr();
  const activeTasks = state.tasks.filter(t => !t.done && (!t.date || t.date >= td));
  if (!activeTasks.length) return uiAlert("Нет активных задач для экспорта.");
  let ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SistemaBallov//RU"];
  activeTasks.forEach(t => {
    const dClean = (t.date || td).replace(/-/g, "");
    const timePart = t.time ? t.time.replace(":", "") + "00" : "090000";
    ics.push("BEGIN:VEVENT", `UID:${t.id}@sistemaballov`, `DTSTAMP:${dClean}T${timePart}Z`, `DTSTART:${dClean}T${timePart}`, `SUMMARY:${t.name} (+${t.pts} б.)`, "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", `DESCRIPTION:${t.name}`, "END:VALARM", "END:VEVENT");
  });
  ics.push("END:VCALENDAR");
  const blob = new Blob([ics.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `tasks_${td}.ics`;
  a.click();
}

let _pendingBackupState = null;
function importBackupFile(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed.points !== "number") return uiAlert("Неверный формат файла.");
      _pendingBackupState = mergeWithDefaults(parsed);
      const tCnt = (_pendingBackupState.tasks || []).length;
      const txCnt = (_pendingBackupState.transactions || []).length;
      const fCnt = (_pendingBackupState.foodLog || []).length;
      document.getElementById("backup-preview-box").innerHTML = `
        <div class="sub-card" style="margin-top:8px; border-color:var(--accent-soft);">
          <div style="font-size:12px; font-weight:700; color:var(--accent-soft); margin-bottom:4px;">Предпросмотр файла копии:</div>
          <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:8px;">Баллов: ${formatPts(_pendingBackupState.points)} · Задач: ${tCnt} · Операций: ${txCnt} · Записей еды: ${fCnt}</div>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" onclick="confirmImportBackup()">Применить и заменить</button>
            <button class="btn btn-ghost btn-sm" onclick="document.getElementById('backup-preview-box').innerHTML=''; _pendingBackupState=null;">Отмена</button>
          </div>
        </div>
      `;
    } catch (err) { uiAlert("Неверный формат JSON."); }
  };
  reader.readAsText(file);
}

function confirmImportBackup() {
  if (!_pendingBackupState) return;
  state = _pendingBackupState;
  _pendingBackupState = null;
  applyTheme(state.theme);
  saveState(); closeModal("modal-settings"); renderAll();
  showToast("Данные успешно восстановлены");
}

// --- Подписи кнопок Сейфа и сброс прокрутки вкладок профиля ---
(function() {
  // ---------- 3. VAULT: CLEAR TEXT LABELS ON PASSWORD BUTTONS ----------
  const _origRenderVaultV14 = window.renderVaultItems;
  window.renderVaultItems = function() {
    const box = document.getElementById("vault-items-list");
    if (!box) return;
    if (!state.vaultItems || !state.vaultItems.length) {
      box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">Сейф пуст. Добавь пароли, важные коды или личные заметки.</div>`;
      return;
    }
    box.innerHTML = state.vaultItems.map(item => {
      const isRev = !item.masked || !!revealedVaultIds[item.id];
      const displaySecret = isRev ? escapeHtml(item.secret) : "••••••••••••";
      return `
        <div class="sub-card" style="padding:10px 11px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
            <div style="min-width:0;">
              <span class="tag-pill">${escapeHtml(item.cat || "Запись")}</span>
              <strong style="font-size:13px; margin-left:4px;">${escapeHtml(item.title)}</strong>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button class="mini-icon" onclick="openVaultItemModal(${item.id})" title="Редактировать">✎</button>
              <button class="mini-icon" onclick="deleteVaultItem(${item.id})" title="Удалить">✕</button>
            </div>
          </div>
          <div style="font-size:13px; font-family:monospace; white-space:pre-wrap; word-break:break-all; background:rgba(128,128,128,0.06); padding:7px 9px; border-radius:8px; margin-bottom:8px;">${displaySecret}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${item.masked ? `<button class="vault-act-btn" onclick="toggleVaultReveal(${item.id})">${isRev ? "Скрыть" : "Показать"}</button>` : ""}
            <button class="vault-act-btn" onclick="copyVaultSecret(${item.id})">Скопировать</button>
          </div>
        </div>
      `;
    }).join("");
  };

  // ---------- 4. PROFILE TABS: RESET SCROLL POSITION ON TAB SWITCH ----------
  const _origSwitchSetTabV14 = window.switchSettingsTab;
  window.switchSettingsTab = function(tab) {
    _origSwitchSetTabV14(tab);
    const pane = document.getElementById("set-pane-" + tab);
    if (pane) pane.scrollTop = 0;
    if (tab === "themes" && typeof window.syncInputsFromComputedTheme === "function") window.syncInputsFromComputedTheme();
  };

})();
