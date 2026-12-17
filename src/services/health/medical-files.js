/**
 * Раздел «Анализы и заключения»: папки, подпапки, полноэкранный зум и хранение тяжёлых файлов в IndexedDB.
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


  // ---------- 9. ANALYSES: FOLDERS + SUBFOLDERS + DATES + FULLSCREEN ZOOM + INDEXEDDB ----------
  function ensureMedFolders() {
    if (!Array.isArray(state.medFolders)) state.medFolders = [];
    if (!Array.isArray(state.medicalFiles)) state.medicalFiles = [];
  }

  window.createMedicalFolder = async function (parentId = "") {
    ensureMedFolders();
    const label = parentId ? "Название подпапки (например: Ортодонт или УЗИ):" : "Название папки врача (например: Стоматолог, Гинеколог):";
    const name = await uiPrompt(label, "", "Новая папка анализов");
    if (!name || !name.trim()) return;
    state.medFolders.push({ id: "mf_" + Date.now(), name: name.trim(), parentId: parentId || "" });
    saveState();
    renderMedicalFilesList();
  };

  window.deleteMedicalFolder = async function (folderId) {
    if (!await uiConfirm("Удалить папку? Файлы внутри переместятся в общий список.")) return;
    ensureMedFolders();
    state.medFolders = state.medFolders.filter((f) => f.id !== folderId && f.parentId !== folderId);
    state.medicalFiles.forEach((f) => { if (f.folderId === folderId) f.folderId = ""; });
    saveState();
    renderMedicalFilesList();
  };

  window.handleMedicalFileUpload = async function (input, presetFolderId = "") {
    const file = input && input.files && input.files[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      input.value = "";
      return uiAlert("Файл слишком большой (максимум 15 МБ).");
    }
    ensureMedFolders();
    const defaultTitle = file.name.replace(/\.[^.]+$/, "");
    const title = await uiPrompt("Название анализа или заключения:", defaultTitle);
    if (title === null) { input.value = ""; return; }
    const fileDate = (await uiPrompt("Дата анализа (ГГГГ-ММ-ДД):", todayStr())) || todayStr();

    let folderId = presetFolderId || "";
    if (!folderId && state.medFolders.length) {
      const folderNames = state.medFolders.map((f, i) => `${i + 1}. ${f.name}`).join("\n");
      const pick = await uiPrompt(`Номер папки (или оставь пустым для «Общее»):\n${folderNames}`, "");
      const idx = parseInt(pick, 10) - 1;
      if (!isNaN(idx) && state.medFolders[idx]) folderId = state.medFolders[idx].id;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const id = Date.now();
      const kb = Math.max(1, Math.round(file.size / 1024));
      const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${kb} КБ`;
      const savedInIdb = await putMedBlob(id, reader.result);
      state.medicalFiles.unshift({
        id,
        title: (title || defaultTitle).trim(),
        folderId,
        fileName: file.name,
        mime: file.type || "application/octet-stream",
        sizeLabel,
        date: fileDate.trim() || todayStr(),
        inIdb: savedInIdb,
        dataUrl: savedInIdb ? "" : reader.result
      });
      saveState();
      renderMedicalFilesList();
      showToast("Анализ сохранён");
    };
    reader.readAsDataURL(file);
    input.value = "";
  };

  window.renderMedicalFilesList = function () {
    ensureMedFolders();
    const files = [...state.medicalFiles].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const cntEl = document.getElementById("med-files-cnt");
    const box = document.getElementById("med-files-list");
    if (cntEl) cntEl.textContent = files.length;
    if (!box) return;

    const renderFileRow = (f) => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid var(--border-color);">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="openMedicalFileViewer(${f.id})">
          <div style="font-weight:700; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(f.title)}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(f.date || "")} · ${escapeHtml(f.sizeLabel || "")}</div>
        </div>
        <div style="display:flex; gap:4px; flex-shrink:0;">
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
      html += `
        <div class="med-folder-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
            <strong style="font-size:13px;">📁 ${escapeHtml(fol.name)}</strong>
            <div style="display:flex; gap:4px;">
              <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="createMedicalFolder('${fol.id}')">+ Подпапка</button>
              <button type="button" class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteMedicalFolder('${fol.id}')">✕</button>
            </div>
          </div>
          ${folFiles.map(renderFileRow).join("")}
          ${subs.map((sf) => {
            const sfFiles = files.filter((f) => f.folderId === sf.id);
            return `
              <div class="med-subfolder-card">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px;">
                  <span style="font-size:12px; font-weight:700; color:var(--accent-soft);">↳ ${escapeHtml(sf.name)}</span>
                  <button type="button" class="mini-icon" style="width:20px; height:20px; font-size:9.5px;" onclick="deleteMedicalFolder('${sf.id}')">✕</button>
                </div>
                ${sfFiles.length ? sfFiles.map(renderFileRow).join("") : `<div style="font-size:10.5px; color:var(--text-muted);">Пусто</div>`}
              </div>`;
          }).join("")}
        </div>`;
    });

    const unfiled = files.filter((f) => !f.folderId || !state.medFolders.some((fol) => fol.id === f.folderId));
    if (unfiled.length) {
      html += `<div style="font-size:11px; color:var(--text-muted); margin:6px 0 3px;">Без папки:</div>` + unfiled.map(renderFileRow).join("");
    } else if (!topFolders.length) {
      html += `<div style="font-size:11.5px; color:var(--text-muted); text-align:center; padding:8px;">Создай папку врача или загрузи фото/PDF анализа.</div>`;
    }
    box.innerHTML = html;
  };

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
      body.innerHTML = `<div class="sub-card" style="padding:18px; font-size:13px; color:var(--text-muted);">Документ «${escapeHtml(f.fileName)}» (${escapeHtml(f.sizeLabel)}). Нажми «Открыть / Поделиться» ниже.</div>`;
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
