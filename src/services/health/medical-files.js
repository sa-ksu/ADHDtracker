/**
 * Раздел «Анализы и заключения»: папки врачей, подпапки, загрузка прямо в папку,
 * перемещение файлов, полноэкранный зум и хранение тяжёлых файлов в IndexedDB.
 */
(function() {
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

  // ---------- 2. CLEAN SVG ICONS & STATE ----------
  const SVG_FOLDER = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>';
  const SVG_SUBFOLDER = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 10 20 15 15 20"/><path d="M4 4v7a4 4 0 0 0 4 4h12"/></svg>';
  const SVG_FILE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  const SVG_IMG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>';
  const SVG_MOVE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><polyline points="12 11 15 14 12 17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>';
  const SVG_UPLOAD = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const SVG_CHEV_DOWN = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  const SVG_CHEV_RIGHT = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

  const collapsedMedFolders = new Set();
  let _pendingUploadFile = null;
  let _pendingPresetFolderId = "";
  let _activeMoveFileId = null;
  let _activeFolderParentId = "";

  function ensureMedFolders() {
    if (!Array.isArray(state.medFolders)) state.medFolders = [];
    if (!Array.isArray(state.medicalFiles)) state.medicalFiles = [];
  }

  function buildFolderOptionsHtml(selectedId, allowNewOption) {
    ensureMedFolders();
    const topFolders = state.medFolders.filter((f) => !f.parentId);
    let opts = `<option value=""${!selectedId ? " selected" : ""}>Без папки (общий список)</option>`;
    topFolders.forEach((fol) => {
      opts += `<option value="${escapeHtml(fol.id)}"${selectedId === fol.id ? " selected" : ""}>${escapeHtml(fol.name)}</option>`;
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      subs.forEach((sf) => {
        opts += `<option value="${escapeHtml(sf.id)}"${selectedId === sf.id ? " selected" : ""}>— ${escapeHtml(sf.name)}</option>`;
      });
    });
    if (allowNewOption) {
      opts += `<option value="__new__">+ Создать новую папку…</option>`;
    }
    return opts;
  }

  function ensureMedModals() {
    if (!document.getElementById("modal-med-upload")) {
      const wrap = document.createElement("div");
      wrap.className = "modal-backdrop";
      wrap.id = "modal-med-upload";
      wrap.style.zIndex = "4460";
      wrap.innerHTML = `
        <div class="modal-sheet">
          <div class="modal-title">
            <span>Сохранить анализ</span>
            <button type="button" class="btn btn-ghost btn-pill" onclick="closeMedUploadModal()">✕</button>
          </div>
          <div id="mu-file-meta" style="font-size:11.5px; color:var(--text-muted); margin-bottom:10px;"></div>
          <label class="label">Название</label>
          <input type="text" id="mu-title" class="input" placeholder="Например: Общий анализ крови">
          <label class="label">Дата</label>
          <input type="date" id="mu-date" class="input">
          <label class="label">Папка</label>
          <select id="mu-folder" class="select" onchange="onMedUploadFolderChange()"></select>
          <div id="mu-new-folder-wrap" style="display:none;">
            <label class="label">Название новой папки</label>
            <input type="text" id="mu-new-folder-name" class="input" placeholder="Например: Терапевт или УЗИ">
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;">
            <button type="button" class="btn btn-ghost" onclick="closeMedUploadModal()">Отмена</button>
            <button type="button" class="btn" onclick="confirmMedFileUpload()">Сохранить</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
    }

    if (!document.getElementById("modal-med-folder-create")) {
      const wrap = document.createElement("div");
      wrap.className = "modal-backdrop";
      wrap.id = "modal-med-folder-create";
      wrap.style.zIndex = "4460";
      wrap.innerHTML = `
        <div class="modal-sheet">
          <div class="modal-title">
            <span id="mfc-title">Новая папка</span>
            <button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-med-folder-create')">✕</button>
          </div>
          <div id="mfc-quick-wrap" style="margin-bottom:10px;"></div>
          <label class="label" id="mfc-label">Название папки</label>
          <input type="text" id="mfc-name" class="input" placeholder="Например: Стоматолог, Гинеколог">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;">
            <button type="button" class="btn btn-ghost" onclick="closeModal('modal-med-folder-create')">Отмена</button>
            <button type="button" class="btn" onclick="confirmCreateMedicalFolder()">Создать</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
    }

    if (!document.getElementById("modal-med-move")) {
      const wrap = document.createElement("div");
      wrap.className = "modal-backdrop";
      wrap.id = "modal-med-move";
      wrap.style.zIndex = "4465";
      wrap.innerHTML = `
        <div class="modal-sheet">
          <div class="modal-title">
            <span>Переместить файл</span>
            <button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-med-move')">✕</button>
          </div>
          <div id="mm-file-name" style="font-size:13px; font-weight:700; margin-bottom:10px;"></div>
          <label class="label">Папка назначения</label>
          <select id="mm-folder" class="select" onchange="onMedMoveFolderChange()"></select>
          <div id="mm-new-folder-wrap" style="display:none;">
            <label class="label">Название новой папки</label>
            <input type="text" id="mm-new-folder-name" class="input" placeholder="Например: Кардиолог">
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:6px;">
            <button type="button" class="btn btn-ghost" onclick="closeModal('modal-med-move')">Отмена</button>
            <button type="button" class="btn" onclick="confirmMoveMedicalFile()">Переместить</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
    }

    if (!document.getElementById("med-folder-file-input")) {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.id = "med-folder-file-input";
      inp.accept = "image/*,.pdf,.doc,.docx,.txt";
      inp.style.display = "none";
      inp.onchange = function() {
        window.handleMedicalFileUpload(inp, _pendingPresetFolderId);
      };
      document.body.appendChild(inp);
    }
  }

  // ---------- 3. FOLDERS: CREATE (WITH DOCTOR QUICK-PICK), COLLAPSE, DELETE ----------
  window.toggleMedFolderCollapse = function (folderId) {
    if (collapsedMedFolders.has(folderId)) collapsedMedFolders.delete(folderId);
    else collapsedMedFolders.add(folderId);
    renderMedicalFilesList();
  };

  window.triggerUploadToMedFolder = function (folderId) {
    ensureMedModals();
    _pendingPresetFolderId = folderId || "";
    const inp = document.getElementById("med-folder-file-input");
    if (inp) {
      inp.value = "";
      inp.click();
    }
  };

  window.createMedicalFolder = function (parentId = "") {
    ensureMedFolders();
    ensureMedModals();
    _activeFolderParentId = parentId || "";

    const titleEl = document.getElementById("mfc-title");
    const labelEl = document.getElementById("mfc-label");
    const nameEl = document.getElementById("mfc-name");
    const quickWrap = document.getElementById("mfc-quick-wrap");

    if (nameEl) nameEl.value = "";

    if (_activeFolderParentId) {
      const parent = state.medFolders.find((f) => f.id === _activeFolderParentId);
      if (titleEl) titleEl.textContent = parent ? `Подпапка в «${parent.name}»` : "Новая подпапка";
      if (labelEl) labelEl.textContent = "Название подпапки";
      if (nameEl) nameEl.placeholder = "Например: УЗИ, Кровь, Заключения";

      const existingSubNames = new Set(
        state.medFolders
          .filter((f) => f.parentId === _activeFolderParentId)
          .map((f) => (f.name || "").trim().toLowerCase())
      );
      const presets = ["Анализы крови", "УЗИ", "Заключения", "Снимки", "Рецепты"].filter(
        (p) => !existingSubNames.has(p.toLowerCase())
      );
      if (quickWrap) {
        quickWrap.innerHTML = presets.length
          ? `<label class="label">Быстрый выбор</label>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${presets.map((p) => `<button type="button" class="seg-pill" style="padding:5px 11px; font-size:11.5px;" onclick="quickCreateMedFolder('${escapeAttr(p)}')">+ ${escapeHtml(p)}</button>`).join("")}
             </div>`
          : "";
      }
    } else {
      if (titleEl) titleEl.textContent = "Новая папка врача";
      if (labelEl) labelEl.textContent = "Своё название";
      if (nameEl) nameEl.placeholder = "Например: Стоматолог, Гинеколог";

      const existingTopNames = new Set(
        state.medFolders
          .filter((f) => !f.parentId)
          .map((f) => (f.name || "").trim().toLowerCase())
      );
      const doctorNames = [];
      (state.doctors || []).forEach((d) => {
        const nm = (d && d.name ? String(d.name).trim() : "");
        if (nm && !existingTopNames.has(nm.toLowerCase()) && !doctorNames.includes(nm)) {
          doctorNames.push(nm);
        }
      });

      if (quickWrap) {
        quickWrap.innerHTML = doctorNames.length
          ? `<label class="label">Создать из списка врачей</label>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${doctorNames.map((nm) => `<button type="button" class="seg-pill" style="padding:5px 11px; font-size:11.5px;" onclick="quickCreateMedFolder('${escapeAttr(nm)}')">+ ${escapeHtml(nm)}</button>`).join("")}
             </div>`
          : "";
      }
    }

    openModal("modal-med-folder-create");
    if (nameEl) setTimeout(() => nameEl.focus(), 60);
  };

  window.quickCreateMedFolder = function (name) {
    ensureMedFolders();
    const clean = String(name || "").trim();
    if (!clean) return;
    state.medFolders.push({ id: "mf_" + Date.now(), name: clean, parentId: _activeFolderParentId || "" });
    saveState();
    closeModal("modal-med-folder-create");
    renderMedicalFilesList();
    showToast(`Папка «${clean}» создана`);
  };

  window.confirmCreateMedicalFolder = function () {
    const nameEl = document.getElementById("mfc-name");
    const clean = (nameEl && nameEl.value ? nameEl.value : "").trim();
    if (!clean) return uiAlert("Введите название папки.");
    window.quickCreateMedFolder(clean);
  };

  window.deleteMedicalFolder = async function (folderId) {
    if (!await uiConfirm("Удалить папку? Файлы внутри переместятся в общий список.")) return;
    ensureMedFolders();
    const removedIds = new Set([folderId]);
    state.medFolders.forEach((f) => { if (f.parentId === folderId) removedIds.add(f.id); });
    state.medFolders = state.medFolders.filter((f) => !removedIds.has(f.id));
    state.medicalFiles.forEach((f) => { if (removedIds.has(f.folderId)) f.folderId = ""; });
    saveState();
    renderMedicalFilesList();
  };

  // ---------- 4. UPLOAD MODAL (SINGLE WINDOW, NATIVE SELECT) ----------
  window.closeMedUploadModal = function () {
    _pendingUploadFile = null;
    closeModal("modal-med-upload");
  };

  window.onMedUploadFolderChange = function () {
    const sel = document.getElementById("mu-folder");
    const wrap = document.getElementById("mu-new-folder-wrap");
    if (wrap && sel) {
      wrap.style.display = sel.value === "__new__" ? "block" : "none";
      if (sel.value === "__new__") {
        const inp = document.getElementById("mu-new-folder-name");
        if (inp) setTimeout(() => inp.focus(), 40);
      }
    }
  };

  window.handleMedicalFileUpload = async function (input, presetFolderId = "") {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      input.value = "";
      return uiAlert("Файл слишком большой (максимум 15 МБ).");
    }
    ensureMedFolders();
    ensureMedModals();

    _pendingUploadFile = file;
    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${kb} КБ`;

    const metaEl = document.getElementById("mu-file-meta");
    if (metaEl) metaEl.textContent = `${file.name} · ${sizeLabel}`;

    const titleEl = document.getElementById("mu-title");
    if (titleEl) titleEl.value = defaultTitle;

    const dateEl = document.getElementById("mu-date");
    if (dateEl) dateEl.value = todayStr();

    const selEl = document.getElementById("mu-folder");
    if (selEl) selEl.innerHTML = buildFolderOptionsHtml(presetFolderId || "", true);

    const newWrap = document.getElementById("mu-new-folder-wrap");
    const newInp = document.getElementById("mu-new-folder-name");
    if (newWrap) newWrap.style.display = "none";
    if (newInp) newInp.value = "";

    input.value = "";
    openModal("modal-med-upload");
  };

  window.confirmMedFileUpload = function () {
    const file = _pendingUploadFile;
    if (!file) return closeMedUploadModal();
    ensureMedFolders();

    const titleEl = document.getElementById("mu-title");
    const dateEl = document.getElementById("mu-date");
    const selEl = document.getElementById("mu-folder");
    const newInp = document.getElementById("mu-new-folder-name");

    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const title = ((titleEl && titleEl.value) || defaultTitle).trim() || defaultTitle;
    const fileDate = ((dateEl && dateEl.value) || todayStr()).trim() || todayStr();

    let folderId = selEl ? selEl.value : "";
    if (folderId === "__new__") {
      const newName = (newInp && newInp.value ? newInp.value : "").trim();
      if (!newName) return uiAlert("Введите название новой папки.");
      const created = { id: "mf_" + Date.now(), name: newName, parentId: "" };
      state.medFolders.push(created);
      folderId = created.id;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const id = Date.now();
      const kb = Math.max(1, Math.round(file.size / 1024));
      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${kb} КБ`;
      const savedInIdb = await putMedBlob(id, reader.result);
      state.medicalFiles.unshift({
        id,
        title,
        folderId,
        fileName: file.name,
        mime: file.type || "application/octet-stream",
        sizeLabel,
        date: fileDate,
        inIdb: savedInIdb,
        dataUrl: savedInIdb ? "" : reader.result
      });
      if (folderId) collapsedMedFolders.delete(folderId);
      saveState();
      closeMedUploadModal();
      renderMedicalFilesList();
      showToast("Анализ сохранён");
    };
    reader.readAsDataURL(file);
  };

  // ---------- 5. MOVE EXISTING FILE BETWEEN FOLDERS ----------
  window.onMedMoveFolderChange = function () {
    const sel = document.getElementById("mm-folder");
    const wrap = document.getElementById("mm-new-folder-wrap");
    if (wrap && sel) {
      wrap.style.display = sel.value === "__new__" ? "block" : "none";
      if (sel.value === "__new__") {
        const inp = document.getElementById("mm-new-folder-name");
        if (inp) setTimeout(() => inp.focus(), 40);
      }
    }
  };

  window.openMoveMedFileModal = function (fileId) {
    ensureMedFolders();
    ensureMedModals();
    const f = state.medicalFiles.find((x) => x.id === fileId);
    if (!f) return;
    _activeMoveFileId = fileId;

    const nameEl = document.getElementById("mm-file-name");
    if (nameEl) nameEl.textContent = f.title || f.fileName || "Файл";

    const selEl = document.getElementById("mm-folder");
    if (selEl) selEl.innerHTML = buildFolderOptionsHtml(f.folderId || "", true);

    const newWrap = document.getElementById("mm-new-folder-wrap");
    const newInp = document.getElementById("mm-new-folder-name");
    if (newWrap) newWrap.style.display = "none";
    if (newInp) newInp.value = "";

    openModal("modal-med-move");
  };

  window.confirmMoveMedicalFile = function () {
    ensureMedFolders();
    const f = state.medicalFiles.find((x) => x.id === _activeMoveFileId);
    if (!f) return closeModal("modal-med-move");

    const selEl = document.getElementById("mm-folder");
    const newInp = document.getElementById("mm-new-folder-name");
    let targetId = selEl ? selEl.value : "";

    if (targetId === "__new__") {
      const newName = (newInp && newInp.value ? newInp.value : "").trim();
      if (!newName) return uiAlert("Введите название новой папки.");
      const created = { id: "mf_" + Date.now(), name: newName, parentId: "" };
      state.medFolders.push(created);
      targetId = created.id;
    }

    f.folderId = targetId;
    if (targetId) collapsedMedFolders.delete(targetId);
    saveState();
    closeModal("modal-med-move");
    renderMedicalFilesList();
    showToast("Файл перемещён");
  };

  // ---------- 6. CLEAN RENDER LIST ----------
  window.renderMedicalFilesList = function () {
    ensureMedFolders();
    const files = [...state.medicalFiles].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const cntEl = document.getElementById("med-files-cnt");
    const box = document.getElementById("med-files-list");
    if (cntEl) cntEl.textContent = files.length;
    if (!box) return;

    const renderFileRow = (f) => {
      const icon = f.mime && f.mime.startsWith("image/") ? SVG_IMG : SVG_FILE;
      return `
        <div class="med-file-row">
          <div class="med-file-main" onclick="openMedicalFileViewer(${f.id})">
            <span class="med-file-icon">${icon}</span>
            <div style="min-width:0; flex:1;">
              <div class="med-file-title">${escapeHtml(f.title)}</div>
              <div class="med-file-meta">${escapeHtml(f.date || "")} · ${escapeHtml(f.sizeLabel || "")}</div>
            </div>
          </div>
          <div class="med-folder-actions">
            <button type="button" class="mini-icon" title="Переместить в папку" onclick="openMoveMedFileModal(${f.id})">${SVG_MOVE}</button>
            <button type="button" class="mini-icon" title="Удалить" onclick="deleteMedicalFile(${f.id})">✕</button>
          </div>
        </div>`;
    };

    const topFolders = state.medFolders.filter((f) => !f.parentId);
    let html = `
      <div class="med-toolbar">
        <button type="button" class="btn btn-ghost btn-pill" onclick="createMedicalFolder('')">+ Папка врача</button>
        <button type="button" class="btn btn-ghost btn-pill" onclick="openHealthTemplatesModal()">Шаблоны чекапов</button>
      </div>`;

    topFolders.forEach((fol) => {
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      const folFiles = files.filter((f) => f.folderId === fol.id);
      const totalInFolder = folFiles.length + subs.reduce((acc, sf) => acc + files.filter((f) => f.folderId === sf.id).length, 0);
      const isCollapsed = collapsedMedFolders.has(fol.id);

      html += `
        <div class="med-folder-card">
          <div class="med-folder-head">
            <div class="med-folder-toggle" onclick="toggleMedFolderCollapse('${fol.id}')">
              <span style="color:var(--text-muted); display:inline-flex;">${isCollapsed ? SVG_CHEV_RIGHT : SVG_CHEV_DOWN}</span>
              <span class="med-folder-icon">${SVG_FOLDER}</span>
              <span class="med-folder-name">${escapeHtml(fol.name)}</span>
              <span class="med-count-pill">${totalInFolder}</span>
            </div>
            <div class="med-folder-actions">
              <button type="button" class="btn btn-ghost btn-pill" style="padding:3px 9px; font-size:11px;" title="Загрузить файл в эту папку" onclick="triggerUploadToMedFolder('${fol.id}')">+ Файл</button>
              <button type="button" class="mini-icon" title="Создать подпапку" onclick="createMedicalFolder('${fol.id}')">${SVG_SUBFOLDER}</button>
              <button type="button" class="mini-icon" title="Удалить папку" onclick="deleteMedicalFolder('${fol.id}')">✕</button>
            </div>
          </div>
          ${isCollapsed ? "" : `
            <div class="med-folder-body">
              ${folFiles.length ? folFiles.map(renderFileRow).join("") : (!subs.length ? `<div class="med-empty-hint">В папке пока нет файлов</div>` : "")}
              ${subs.map((sf) => {
                const sfFiles = files.filter((f) => f.folderId === sf.id);
                return `
                  <div class="med-subfolder-card">
                    <div class="med-subfolder-head">
                      <span class="med-subfolder-name">${SVG_SUBFOLDER} ${escapeHtml(sf.name)} <span class="med-count-pill">${sfFiles.length}</span></span>
                      <div class="med-folder-actions">
                        <button type="button" class="mini-icon" style="width:24px; height:24px;" title="Добавить файл в подпапку" onclick="triggerUploadToMedFolder('${sf.id}')">${SVG_UPLOAD}</button>
                        <button type="button" class="mini-icon" style="width:24px; height:24px; font-size:10px;" title="Удалить подпапку" onclick="deleteMedicalFolder('${sf.id}')">✕</button>
                      </div>
                    </div>
                    ${sfFiles.length ? sfFiles.map(renderFileRow).join("") : `<div class="med-empty-hint">Пусто</div>`}
                  </div>`;
              }).join("")}
            </div>
          `}
        </div>`;
    });

    const unfiled = files.filter((f) => !f.folderId || !state.medFolders.some((fol) => fol.id === f.folderId));
    if (unfiled.length) {
      html += `<div class="med-section-label">Без папки</div>` + unfiled.map(renderFileRow).join("");
    } else if (!topFolders.length) {
      html += `<div class="med-empty-hint" style="text-align:center; padding:10px 4px;">Создайте папку врача или загрузите фото или PDF анализа.</div>`;
    }
    box.innerHTML = html;
  };

  // ---------- 7. FILE VIEWER & DELETE ----------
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
      body.innerHTML = `<div class="sub-card" style="padding:18px; font-size:13px; color:var(--text-muted);">Документ «${escapeHtml(f.fileName)}» (${escapeHtml(f.sizeLabel)}). Нажмите «Скачать / Открыть» ниже.</div>`;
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

  const _origRenderDocsMed = window.renderDoctorsAndMeds;
  if (typeof _origRenderDocsMed === "function") {
    window.renderDoctorsAndMeds = function() {
      _origRenderDocsMed();
      if (typeof window.renderMedicalFilesList === "function") window.renderMedicalFilesList();
    };
  }

  setTimeout(() => {
    if (typeof window.renderMedicalFilesList === "function") window.renderMedicalFilesList();
  }, 450);
})();
