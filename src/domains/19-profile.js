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
  if (typeof window.renderHintForTab === "function") window.renderHintForTab(viewId);
  if (typeof window.updateTodayDateBadge === "function") window.updateTodayDateBadge();
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function openOrientirsView() {
  switchView("compass", null);
}

function toggleAccordion(id) { document.getElementById(id).classList.toggle("acc-collapsed"); }
let _modalZCounter = 4600;
function openModal(id) {
  if (typeof window.onBeforeOpenModal === "function") window.onBeforeOpenModal(id);
  const el = document.getElementById(id);
  if (el) {
    _modalZCounter += 2;
    el.style.zIndex = String(_modalZCounter);
    el.classList.add("show");
  }
  if (typeof window.scrubPointsUI === "function") window.scrubPointsUI();
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("show");
  el.style.zIndex = "";
  if (!document.querySelector(".modal-backdrop.show")) _modalZCounter = 4600;
}

function openSettingsModal(tab = "general") {
  const safeVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  const safeChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };

  safeVal("prof-name", state.profile.name || "");
  safeVal("prof-age", state.profile.age || "");
  safeVal("prof-dob", state.profile.dob || "");
  safeVal("prof-addr", state.profile.addressForm || "");
  safeVal("prof-gender", state.profile.gender || "female");
  safeVal("prof-currency", state.profile.currency || "₽");

  const pc = state.profile.partnerCycle || {};
  safeChk("prof-partner-mode", !!pc.enabled);
  safeVal("prof-partner-name", pc.partnerName || "");
  safeVal("prof-partner-len", state.cycle.length || 28);
  safeVal("prof-partner-pms", pc.pmsHint || "");
  if (typeof onProfileGenderChange === "function") onProfileGenderChange();
  if (typeof toggleProfilePartnerFields === "function") toggleProfilePartnerFields();

  safeChk("chk-show-notes", state.uiPrefs.showNotesFab !== false);
  safeChk("chk-show-helper", state.uiPrefs.showHelperFab !== false);
  safeVal("vault-bio-text", state.profile.bio || "");
  toggleVaultBioEdit(!(state.profile.bio && state.profile.bio.trim().length > 0));

  updateBackupStatusUI();
  renderThemeGallery();
  renderProfileHelperTab();
  switchSettingsTab(tab);
  renderSnapshotsList();
  renderVaultItems();
  openModal("modal-settings");
}

function switchSettingsTab(tab) {
  const target = (tab === "reminders") ? "helper" : tab;
  ["general", "helper", "themes", "vault", "data"].forEach(k => {
    const p = document.getElementById("set-tab-" + k);
    const pane = document.getElementById("set-pane-" + k);
    if (p) p.classList.toggle("active", k === target);
    if (pane) pane.style.display = k === target ? "block" : "none";
  });
  const activePane = document.getElementById("set-pane-" + target);
  if (activePane) activePane.scrollTop = 0;
  if (target === "helper") renderProfileHelperTab();
  if (target === "themes" && typeof window.syncInputsFromComputedTheme === "function") {
    window.syncInputsFromComputedTheme();
  }
  if (target === "vault" && typeof window.renderVaultSecurityUI === "function") {
    window.renderVaultSecurityUI();
  }
  if (target === "data" && typeof renderSnapshotsList === "function") {
    renderSnapshotsList();
  }
}

function renderProfileHelperTab() {
  const chk = document.getElementById("chk-show-helper");
  if (chk) chk.checked = state.uiPrefs.showHelperFab !== false;
  const addr = document.getElementById("prof-addr");
  if (addr) addr.value = state.profile.addressForm || "";
  const notifChk = document.getElementById("chk-helper-evening-notif");
  const notifHr = document.getElementById("sel-helper-notif-hour");
  if (notifChk) notifChk.checked = state.uiPrefs.helperEveningNotif !== false;
  if (notifHr) notifHr.value = String(state.uiPrefs.helperNotifHour || 19);

  const box = document.getElementById("helper-tab-cards");
  if (!box) return;
  const list = Array.isArray(state.helpers) ? state.helpers : [];
  const activeId = state.activeHelperId;
  box.innerHTML = list.map(h => `
    <div class="helper-pick-card ${h.id === activeId ? "active" : ""}" onclick="selectHelperFromProfileTab('${escapeAttr(h.id)}')">
      <img class="helper-pick-avatar" src="${h.avatar || BUNDLED_DATA.assets.cat192}" alt="${escapeAttr(h.name)}">
      <div style="min-width:0; flex:1;">
        <div style="font-weight:700; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(h.name)}</div>
        <div style="font-size:10.5px; color:var(--text-muted);">${h.id === activeId ? "Выбран" : "Нажмите, чтобы выбрать"}</div>
      </div>
    </div>
  `).join("");
}

function selectHelperFromProfileTab(id) {
  if (typeof switchActiveHelper === "function") {
    switchActiveHelper(id);
  } else {
    state.activeHelperId = id;
    saveState();
    syncCornerWidgets();
  }
  renderProfileHelperTab();
}

function toggleHelperVisibilityFromTab(on) {
  if (!state.uiPrefs) state.uiPrefs = {};
  state.uiPrefs.showHelperFab = !!on;
  saveState();
  syncCornerWidgets();
  if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
  showToast(on ? "Помощник включён" : "Помощник скрыт с главного экрана");
}

function saveHelperAddressFromTab() {
  const el = document.getElementById("prof-addr");
  state.profile.addressForm = (el && el.value ? el.value.trim() : "") || "";
  saveState();
  showToast("Обращение сохранено");
}

function saveHelperNotifPrefs() {
  if (!state.uiPrefs) state.uiPrefs = {};
  const chk = document.getElementById("chk-helper-evening-notif");
  const hr = document.getElementById("sel-helper-notif-hour");
  if (chk) state.uiPrefs.helperEveningNotif = !!chk.checked;
  if (hr) state.uiPrefs.helperNotifHour = parseInt(hr.value, 10) || 19;
  saveState();
  if (typeof window.scheduleNativeHelperNotifications === "function") {
    window.scheduleNativeHelperNotifications();
  }
  showToast("Настройки уведомлений сохранены");
}

function openAppSettingsModal() {
  if (typeof window.syncEnergySettingsUI === "function") window.syncEnergySettingsUI();
  if (typeof window.syncTodayWidgetsUI === "function") window.syncTodayWidgetsUI();
  const chkCal = document.getElementById("chk-show-calories");
  if (chkCal) chkCal.checked = !(state.sectionConfig && state.sectionConfig.calories === false);
  const chkNotes = document.getElementById("chk-show-notes");
  if (chkNotes) chkNotes.checked = state.uiPrefs.showNotesFab !== false;
  const chkFarm = document.getElementById("chk-farm-module");
  if (chkFarm) chkFarm.checked = !(state.sectionConfig && state.sectionConfig.nav && state.sectionConfig.nav.farm === false);
  closeModal("modal-settings");
  openModal("modal-app-settings");
}

function closeAppSettingsToProfile() {
  closeModal("modal-app-settings");
  openModal("modal-settings");
}

function toggleNotesFabFromSettings(on) {
  if (!state.uiPrefs) state.uiPrefs = {};
  state.uiPrefs.showNotesFab = !!on;
  saveState();
  syncCornerWidgets();
}

function saveSettings() {
  const nameEl = document.getElementById("prof-name");
  const dobEl = document.getElementById("prof-dob");
  const ageEl = document.getElementById("prof-age");
  const addrEl = document.getElementById("prof-addr");
  const genderEl = document.getElementById("prof-gender");
  const curEl = document.getElementById("prof-currency");
  const pModeEl = document.getElementById("prof-partner-mode");

  if (nameEl) state.profile.name = nameEl.value.trim() || "Друг";
  if (dobEl && dobEl.value) {
    state.profile.dob = dobEl.value;
    if (typeof window.calcAgeFromDob === "function") {
      state.profile.age = window.calcAgeFromDob(dobEl.value, state.profile.age);
    }
  } else if (ageEl && ageEl.value) {
    state.profile.age = parseInt(ageEl.value, 10) || state.profile.age || 26;
  }
  if (addrEl) state.profile.addressForm = addrEl.value.trim();
  if (genderEl) state.profile.gender = genderEl.value || "female";
  if (curEl) state.profile.currency = curEl.value || "₽";

  if (pModeEl) {
    const pEnabled = state.profile.gender === "male" && pModeEl.checked;
    state.profile.partnerCycle = {
      enabled: pEnabled,
      partnerName: (document.getElementById("prof-partner-name")?.value || "").trim() || "Партнёрша",
      pmsHint: (document.getElementById("prof-partner-pms")?.value || "").trim() || "Проявить заботу"
    };
    if (pEnabled) {
      state.cycle.length = parseInt(document.getElementById("prof-partner-len")?.value, 10) || 28;
      if (state.sectionConfig && state.sectionConfig.body) state.sectionConfig.body.cycle = true;
    } else if (state.profile.gender === "male" && state.sectionConfig && state.sectionConfig.body) {
      state.sectionConfig.body.cycle = false;
    }
  }

  state.onboardingCompleted = true;
  saveState();
  syncCornerWidgets();
  closeModal("modal-settings");
  renderAll();
  if (typeof window.applyCalorieVisibility === "function") window.applyCalorieVisibility();
  if (typeof window.syncMaleCycleVisibility === "function") window.syncMaleCycleVisibility();
  if (typeof window.ensureHelperVisibleInHeader === "function") window.ensureHelperVisibleInHeader();
  if (typeof window.scrubPointsUI === "function") window.scrubPointsUI();
  if (typeof window.scheduleNativeHelperNotifications === "function") window.scheduleNativeHelperNotifications();
  showToast("Профиль сохранён");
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

async function saveVaultBio() {
  state.profile.bio = document.getElementById("vault-bio-text").value.trim();
  saveState();
  toggleVaultBioEdit(false);
  showToast("Анкета о себе сохранена");
  if (typeof window.syncVaultEncryptionIfUnlocked === "function") await window.syncVaultEncryptionIfUnlocked();
}

function renderVaultItems() {
  const box = document.getElementById("vault-items-list");
  if (!box) return;
  if (!state.vaultItems || !state.vaultItems.length) {
    box.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">Сейф пуст. Добавьте пароли, важные коды или личные заметки.</div>`;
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

async function saveVaultItem() {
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
  if (typeof window.syncVaultEncryptionIfUnlocked === "function") await window.syncVaultEncryptionIfUnlocked();
}

async function deleteVaultItem(id) {
  if (!await uiConfirm("Удалить запись из сейфа?")) return;
  state.vaultItems = state.vaultItems.filter(x => x.id !== id);
  saveState(); renderVaultItems();
  if (typeof window.syncVaultEncryptionIfUnlocked === "function") await window.syncVaultEncryptionIfUnlocked();
}

function updateBackupStatusUI() {
  const headerDot = document.getElementById("settings-backup-dot");
  const tabDataDot = document.getElementById("tab-dot-data");
  const backupCardDot = document.getElementById("backup-card-dot");
  const tabGenDot = document.getElementById("tab-dot-general");
  const updCardDot = document.getElementById("update-card-dot");
  const lbl = document.getElementById("backup-status-label");

  const last = state && state.lastBackupDate;
  const backupStale = !last || diffDaysStr(last, todayStr()) >= 7;
  const hasUpdate = !!window._hasAppUpdateAvailable;

  if (tabDataDot) tabDataDot.style.display = backupStale ? "block" : "none";
  if (backupCardDot) backupCardDot.style.display = backupStale ? "inline-block" : "none";
  if (tabGenDot) tabGenDot.style.display = hasUpdate ? "block" : "none";
  if (updCardDot) updCardDot.style.display = hasUpdate ? "inline-block" : "none";
  if (headerDot) headerDot.style.display = (backupStale || hasUpdate) ? "block" : "none";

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
      <span>${k}${isFarmModeOn() ? ` · ${formatPts(s.points || 0)} б.` : ""}</span>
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
      if (parsed && parsed.isTemplatePack) {
        if (!await uiConfirm("Это шаблон сборки от друга. Заменить текущие привычки, награды и категории на этот шаблон (баллы, задачи и финансы сохранятся)?")) return;
        if (Array.isArray(parsed.habits)) state.habits = parsed.habits;
        if (Array.isArray(parsed.bundles)) state.bundles = parsed.bundles;
        if (parsed.finCategories) state.finCategories = parsed.finCategories;
        if (Array.isArray(parsed.wishCategories)) state.wishCategories = parsed.wishCategories;
        if (Array.isArray(parsed.orientirs)) state.orientirs = parsed.orientirs;
        if (parsed.theme) applyTheme(parsed.theme);
        saveState(); closeModal("modal-settings"); renderAll();
        showToast("Шаблон сборки применён");
        return;
      }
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

async function clearAllPersonalData() {
  const step1 = await uiConfirm(
    "Удалить все личные данные из приложения? Будут очищены профиль, задачи, финансы, замеры, цикл, анализы, книги, заметки, сейф и локальные снимки.",
    "Очистка данных"
  );
  if (!step1) return;

  const step2 = await uiConfirm(
    "Это действие нельзя отменить. Точно стереть все личные данные?",
    "Подтверждение"
  );
  if (!step2) return;

  const loggedIn = typeof window.isCloudLoggedIn === "function" && window.isCloudLoggedIn();
  let wipeCloudToo = false;
  if (loggedIn) {
    wipeCloudToo = await uiConfirm(
      "Удалить также облачную копию в Supabase? Если нажать «Отмена», данные сотрутся только с этого устройства и произойдёт выход из аккаунта, а в облаке останутся.",
      "Облачная копия"
    );
  }

  const fresh = defaultState();
  fresh.onboardingCompleted = true;

  if (typeof window.resetCloudForPersonalWipe === "function") {
    await window.resetCloudForPersonalWipe(fresh, wipeCloudToo);
  }

  // Отменяем все запланированные локальные уведомления на Android
  try {
    const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
    if (LN) {
      const pending = await LN.getPending();
      if (pending && Array.isArray(pending.notifications) && pending.notifications.length) {
        await LN.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      }
    }
  } catch (e) {}

  // Очищаем IndexedDB
  if (dbInstance) {
    try {
      await new Promise((resolve) => {
        const tx = dbInstance.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = resolve;
        tx.onerror = resolve;
        tx.onabort = resolve;
      });
    } catch (e) {}
  }

  // Очищаем локальное хранилище приложения
  try {
    localStorage.removeItem(LS_BACKUP_KEY);
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith("t2000_") || k.startsWith("personal_life_tracker")) {
        localStorage.removeItem(k);
      }
    });
  } catch (e) {}

  // Сбрасываем кэши интерфейса в памяти
  lastUndo = null;
  openHabitCats = {};
  expandedBundles = {};
  expandedQuests = {};
  openWishCats = {};
  revealedVaultIds = {};
  activeReaderBookId = null;
  activeReaderChapterIdx = 0;

  state = fresh;
  applyTheme(state.theme);
  saveState();

  document.querySelectorAll(".modal-backdrop.show").forEach((el) => el.classList.remove("show"));
  const firstNav = document.querySelector(".nav-btn");
  if (typeof switchView === "function") switchView("today", firstNav);
  renderAll();
  showToast(wipeCloudToo ? "Личные данные удалены с устройства и из облака" : "Личные данные удалены с этого устройства");
}
