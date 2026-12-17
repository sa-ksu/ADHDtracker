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

  // ---------- 2. HELPERS & STATE ----------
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
      opts += `<option value="${escapeHtml(fol.id)}"${selectedId === fol.id ? " selected" : ""}>📁 ${escapeHtml(fol.name)}</option>`;
      const subs = state.medFolders.filter((s) => s.parentId === fol.id);
      subs.forEach((sf) => {
        opts += `<option value="${escapeHtml(sf.id)}"${selectedId === sf.id ? " selected" : ""}>&nbsp;&nbsp;&nbsp;↳ ${escapeHtml(sf.name)}</option>`;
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
          <div class="field">
            <label>Название</label>
            <input type="text" id="mu-title" placeholder="Например: Общий анализ крови">
          </div>
          <div class="field">
            <label>Дата</label>
            <input type="date" id="mu-date">
          </div>
          <div class="field">
            <label>Папка</label>
            <select id="mu-folder" onchange="onMedUploadFolderChange()"></select>
          </div>
          <div class="field" id="mu-new-folder-wrap" style="display:none;">
            <label>Название новой папки</label>
            <input type="text" id="mu-new-folder-name" placeholder="Например: Терапевт или УЗИ">
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button type="button" class="btn btn-ghost" style="flex:1;" onclick="closeMedUploadModal()">Отмена</button>
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="confirmMedFileUpload()">Сохранить</button>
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
          <div class="field">
            <label id="mfc-label">Своё название</label>
            <input type="text" id="mfc-name" placeholder="Например: Стоматолог, Гинеколог">
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button type="button" class="btn btn-ghost" style="flex:1;" onclick="closeModal('modal-med-folder-create')">Отмена</button>
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="confirmCreateMedicalFolder()">Создать</button>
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
          <div id="mm-file-name" style="font-size:12.5px; font-weight:700; margin-bottom:10px;"></div>
          <div class="field">
            <label>Выберите папку</label>
            <select id="mm-folder" onchange="onMedMoveFolderChange()"></select>
          </div>
          <div class="field" id="mm-new-folder-wrap" style="display:none;">
            <label>Название новой папки</label>
            <input type="text" id="mm-new-folder-name" placeholder="Например: Кардиолог">
          </div>
          <div style="display:flex; gap:8px; margin-top:12px;">
            <button type="button" class="btn btn-ghost" style="flex:1;" onclick="closeModal('modal-med-move')">Отмена</button>
            <button type="button" class="btn btn-primary" style="flex:1;" onclick="confirmMoveMedicalFile()">Переместить</button>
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
          ? `<div style="font-size:11.5px; color:var(--text-muted); margin-bottom:6px;">Быстрый выбор:</div>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${presets.map((p) => `<button type="button" class="btn btn-ghost btn-pill" style="font-size:11.5px; padding:4px 10px;" onclick="quickCreateMedFolder('${escapeHtml(p).replace(/'/g, "\\'")}')">+ ${escapeHtml(p)}</button>`).join("")}
             </div>`
          : "";
      }
    } else {
      if (titleEl) titleEl.textContent = "Новая папка врача";
      if (labelEl) labelEl.textContent = "Или введите своё название";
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
          ? `<div style="font-size:11.5px; color:var(--text-muted); margin-bottom:6px;">Создать из ваших врачей (в один клик):</div>
             <div style="display:flex; flex-wrap:wrap; gap:6px;">
               ${doctorNames.map((nm) => `<button type="button" class="btn btn-ghost btn-pill" style="font-size:11.5px; padding:4px 10px;" onclick="quickCreateMedFolder('${escapeHtml(nm).replace(/'/g, "\\'")}')">📁 ${escapeHtml(nm)}</button>`).join("")}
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

  // ---------- 4. UPLOAD MODAL (NO MANUAL FOLDER NUMBERS, ONE STEP) ----------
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

  // ---------- 6. RENDER LIST WITH DIRECT "+ ФАЙЛ" IN EVERY FOLDER ----------
  window.renderMedicalFilesList = function () {
    ensureMedFolders();
    const files = [...state.medicalFiles].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const cntEl = document.getElementById("med-files-cnt");
    const box = document.getElementById("med-files-list");
    if (cntEl) cntEl.textContent = files.length;
    if (!box) return;

    const renderFileRow = (f) => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:6px 0; border-bottom:1px solid var(--border-color);">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="openMedicalFileViewer(${f.id})">
          <div style="font-weight:700; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(f.title)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(f.date || "")} · ${escapeHtml(f.sizeLabel || "")}</div>
        </div>
        <div style="display:flex; gap:4px; flex-shrink:0;">
          <button type="button" class="btn btn-ghost btn-pill" style="padding:3px 7px; font-size:10px;" title="Переместить в папку" onclick="openMoveMedFileModal(${f.id})">В папку</button>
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
      const totalInFolder = folFiles.length + subs.reduce((acc, sf) => acc + files.filter((f) => f.folderId === sf.id).length, 0);
      const isCollapsed = collapsedMedFolders.has(fol.id);

      html += `
        <div class="med-folder-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:${isCollapsed ? "0" : "6px"};">
            <div style="display:flex; align-items:center; gap:5px; min-width:0; flex:1; cursor:pointer;" onclick="toggleMedFolderCollapse('${fol.id}')">
              <span style="font-size:11px; color:var(--text-muted);">${isCollapsed ? "▸" : "▾"}</span>
              <strong style="font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📁 ${escapeHtml(fol.name)}</strong>
              <span style="font-size:11px; color:var(--text-muted);">(${totalInFolder})</span>
            </div>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="triggerUploadToMedFolder('${fol.id}')">+ Файл</button>
              <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="createMedicalFolder('${fol.id}')">+ Подпапка</button>
              <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteMedicalFolder('${fol.id}')">✕</button>
            </div>
          </div>
          ${isCollapsed ? "" : `
            ${folFiles.length ? folFiles.map(renderFileRow).join("") : (!subs.length ? `<div style="font-size:11px; color:var(--text-muted); padding:2px 0;">Пока пусто — нажмите «+ Файл»</div>` : "")}
            ${subs.map((sf) => {
              const sfFiles = files.filter((f) => f.folderId === sf.id);
              return `
                <div class="med-subfolder-card">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; margin-bottom:3px;">
                    <span style="font-size:12px; font-weight:700; color:var(--accent-soft);">↳ ${escapeHtml(sf.name)} <span style="font-weight:400; color:var(--text-muted);">(${sfFiles.length})</span></span>
                    <div style="display:flex; gap:4px; flex-shrink:0;">
                      <button type="button" class="btn btn-ghost btn-pill" style="padding:1px 6px; font-size:9.5px;" onclick="triggerUploadToMedFolder('${sf.id}')">+ Файл</button>
                      <button type="button" class="mini-icon" style="width:20px; height:20px; font-size:9.5px;" onclick="deleteMedicalFolder('${sf.id}')">✕</button>
                    </div>
                  </div>
                  ${sfFiles.length ? sfFiles.map(renderFileRow).join("") : `<div style="font-size:10.5px; color:var(--text-muted);">Пусто</div>`}
                </div>`;
            }).join("")}
          `}
        </div>`;
    });

    const unfiled = files.filter((f) => !f.folderId || !state.medFolders.some((fol) => fol.id === f.folderId));
    if (unfiled.length) {
      html += `<div style="font-size:11px; color:var(--text-muted); margin:6px 0 3px;">Без папки:</div>` + unfiled.map(renderFileRow).join("");
    } else if (!topFolders.length) {
      html += `<div style="font-size:11.5px; color:var(--text-muted); text-align:center; padding:8px;">Создайте папку врача или загрузите фото/PDF анализа.</div>`;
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
