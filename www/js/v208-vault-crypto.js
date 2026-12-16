/**
 * Шифрование сейфа в браузере: AES-256-GCM, ключ из пароля через PBKDF2 (150000 итераций, SHA-256).
 * Пароль и CryptoKey живут только в памяти, пока сейф открыт. saveState при включённом шифре записывает пустые vaultItems и bio.
 */
// ==================== V2.0.8: CLIENT-SIDE AES-256-GCM VAULT ENCRYPTION (WEB CRYPTO API) ====================
(function() {
  let _vaultCryptoKey = null; // In-memory CryptoKey while unlocked
  let _vaultUnlocked = false;
  let _vaultPassCache = null; // Only in RAM during current unlocked session

  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function deriveAesKey(password, saltBytes) {
    const enc = new TextEncoder();
    const keyMat = await crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 150000, hash: "SHA-256" },
      keyMat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function encryptVaultPayload(password, payloadObj) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(payloadObj));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    return {
      blob: { v: 1, salt: bufToB64(salt), iv: bufToB64(iv), ct: bufToB64(ct) },
      key
    };
  }

  async function decryptVaultPayload(password, encBlob) {
    const salt = b64ToBuf(encBlob.salt);
    const iv = b64ToBuf(encBlob.iv);
    const ct = b64ToBuf(encBlob.ct);
    const key = await deriveAesKey(password, salt);
    const plainBuf = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
    const jsonStr = new TextDecoder().decode(plainBuf);
    return { data: JSON.parse(jsonStr), key };
  }

  function isVaultEncrypted() {
    return !!(state && state.vaultEncrypted && state.vaultEncrypted.ct);
  }

  async function reEncryptInMemoryVault() {
    if (!isVaultEncrypted() || !_vaultUnlocked || !_vaultPassCache) return;
    try {
      const payload = {
        vaultItems: Array.isArray(state.vaultItems) ? state.vaultItems : [],
        bio: (state.profile && state.profile.bio) ? state.profile.bio : ""
      };
      const res = await encryptVaultPayload(_vaultPassCache, payload);
      state.vaultEncrypted = res.blob;
      _vaultCryptoKey = res.key;
    } catch (e) {}
  }

  // Перед записью прячем открытый текст сейфа. Persist вернёт его в память после saveState.
  Persist.beforeSave(function () {
    if (!isVaultEncrypted()) return;
    const savedItems = state.vaultItems;
    const savedBio = state.profile ? state.profile.bio : "";
    state.vaultItems = [];
    if (state.profile) state.profile.bio = "";
    return function () {
      if (_vaultUnlocked) {
        state.vaultItems = savedItems;
        if (state.profile) state.profile.bio = savedBio;
      }
    };
  });

  // Sanitize both exportBackup AND shareBackupToGoogleDrive when vault is encrypted
  function wrapBackupSanitizer(fnName) {
    const orig = window[fnName];
    if (typeof orig !== "function") return;
    window[fnName] = async function() {
      if (isVaultEncrypted()) {
        const savedItems = state.vaultItems;
        const savedBio = state.profile ? state.profile.bio : "";
        state.vaultItems = [];
        if (state.profile) state.profile.bio = "";
        try {
          return await orig.apply(this, arguments);
        } finally {
          if (_vaultUnlocked) {
            state.vaultItems = savedItems;
            if (state.profile) state.profile.bio = savedBio;
          }
        }
      }
      return await orig.apply(this, arguments);
    };
  }
  wrapBackupSanitizer("exportBackup");
  wrapBackupSanitizer("shareBackupToGoogleDrive");

  function ensureVaultSecurityContainer() {
    const pane = document.getElementById("set-pane-vault");
    if (!pane) return null;
    let bar = document.getElementById("vault-security-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "vault-security-bar";
      bar.style.marginBottom = "12px";
      pane.insertBefore(bar, pane.firstChild);
    }
    return bar;
  }

  function setVaultContentVisible(visible) {
    const pane = document.getElementById("set-pane-vault");
    if (!pane) return;
    Array.from(pane.children).forEach(ch => {
      if (ch.id === "vault-security-bar") return;
      if (visible) {
        ch.style.display = ch.dataset.origDisplay || "";
      } else {
        if (ch.dataset.origDisplay === undefined) ch.dataset.origDisplay = ch.style.display || "";
        ch.style.display = "none";
      }
    });
  }

  window.renderVaultSecurityUI = function() {
    const bar = ensureVaultSecurityContainer();
    if (!bar) return;
    const hasWebCrypto = !!(window.crypto && window.crypto.subtle);

    if (!hasWebCrypto) {
      bar.innerHTML = `<div class="sub-card" style="font-size:11.5px; color:var(--text-muted);">Шифрование Web Crypto недоступно в этом браузере.</div>`;
      setVaultContentVisible(true);
      return;
    }

    if (!isVaultEncrypted()) {
      setVaultContentVisible(true);
      bar.innerHTML = `
        <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px;">
          <div style="min-width:0; flex:1;">
            <div style="font-weight:700; font-size:12.5px;">Защита сейфа (AES-256)</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Сейчас пароли хранятся без шифрования. Задай мастер-пароль, чтобы в облако улетал только шифр.</div>
          </div>
          <button class="btn btn-pill" onclick="setupVaultMasterPassword()">Защитить</button>
        </div>
      `;
      return;
    }

    if (!_vaultUnlocked) {
      setVaultContentVisible(false);
      bar.innerHTML = `
        <div class="sub-card" style="padding:14px; text-align:center;">
          <div style="font-weight:800; font-size:14px; margin-bottom:4px;">Сейф зашифрован (AES-256)</div>
          <div style="font-size:11.5px; color:var(--text-muted); margin-bottom:12px;">Введи мастер-пароль, чтобы расшифровать анкету и пароли.</div>
          <input type="password" id="vault-unlock-input" class="input" placeholder="Мастер-пароль или PIN" onkeydown="if(event.key==='Enter') unlockVaultWithPassword()">
          <button class="btn" style="width:100%; margin-bottom:8px;" onclick="unlockVaultWithPassword()">Разблокировать</button>
          <button class="btn btn-ghost btn-sm" style="width:100%; font-size:11px; color:var(--text-muted);" onclick="resetLockedVault()">Забыла пароль — очистить сейф</button>
        </div>
      `;
      return;
    }

    setVaultContentVisible(true);
    bar.innerHTML = `
      <div class="sub-card" style="padding:10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
          <div>
            <div style="font-weight:700; font-size:12.5px; color:var(--success);">Сейф защищён (AES-256) · Открыт</div>
            <div style="font-size:11px; color:var(--text-muted);">В память и облако данные сохраняются в зашифрованном виде.</div>
          </div>
          <button class="btn btn-ghost btn-pill" onclick="lockVaultNow()">Закрыть</button>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="btn btn-ghost btn-sm" style="flex:1; font-size:11px;" onclick="setupVaultMasterPassword()">Сменить пароль</button>
          <button class="btn btn-ghost btn-sm" style="flex:1; font-size:11px;" onclick="disableVaultEncryption()">Снять защиту</button>
        </div>
      </div>
    `;
  };

  window.setupVaultMasterPassword = async function() {
    const p1 = await uiPrompt("Придумай мастер-пароль (или PIN от 4 символов) для шифрования Сейфа. Запомни его — восстановить его невозможно:");
    if (!p1 || p1.trim().length < 4) {
      if (p1 !== null) uiAlert("Пароль должен быть не короче 4 символов.");
      return;
    }
    const p2 = await uiPrompt("Повтори мастер-пароль для проверки:");
    if (p2 !== p1) return uiAlert("Пароли не совпали.");

    try {
      const payload = {
        vaultItems: Array.isArray(state.vaultItems) ? state.vaultItems : [],
        bio: (state.profile && state.profile.bio) ? state.profile.bio : ""
      };
      const res = await encryptVaultPayload(p1, payload);
      state.vaultEncrypted = res.blob;
      _vaultCryptoKey = res.key;
      _vaultPassCache = p1;
      _vaultUnlocked = true;
      saveState();
      renderVaultSecurityUI();
      showToast("Сейф зашифрован (AES-256)");
    } catch (e) {
      uiAlert("Ошибка шифрования: " + (e && e.message ? e.message : String(e)));
    }
  };

  window.unlockVaultWithPassword = async function() {
    const inp = document.getElementById("vault-unlock-input");
    const pass = inp ? inp.value : "";
    if (!pass) return uiAlert("Введи мастер-пароль.");
    try {
      const res = await decryptVaultPayload(pass, state.vaultEncrypted);
      state.vaultItems = Array.isArray(res.data.vaultItems) ? res.data.vaultItems : [];
      if (state.profile) state.profile.bio = res.data.bio || "";
      _vaultCryptoKey = res.key;
      _vaultPassCache = pass;
      _vaultUnlocked = true;
      renderVaultSecurityUI();
      if (typeof renderVaultItems === "function") renderVaultItems();
      const bioEl = document.getElementById("vault-bio-text");
      if (bioEl && state.profile) bioEl.value = state.profile.bio || "";
      if (typeof toggleVaultBioEdit === "function") toggleVaultBioEdit(!(state.profile && state.profile.bio));
      showToast("Сейф разблокирован");
    } catch (e) {
      uiAlert("Неверный мастер-пароль.");
    }
  };

  window.lockVaultNow = function() {
    _vaultCryptoKey = null;
    _vaultPassCache = null;
    _vaultUnlocked = false;
    if (isVaultEncrypted()) {
      state.vaultItems = [];
      if (state.profile) state.profile.bio = "";
    }
    renderVaultSecurityUI();
    showToast("Сейф заблокирован");
  };

  window.disableVaultEncryption = async function() {
    if (!await uiConfirm("Снять шифрование с Сейфа? Записи снова будут храниться в обычном виде.")) return;
    delete state.vaultEncrypted;
    _vaultCryptoKey = null;
    _vaultPassCache = null;
    _vaultUnlocked = false;
    saveState();
    renderVaultSecurityUI();
    showToast("Шифрование сейфа отключено");
  };

  window.resetLockedVault = async function() {
    if (!await uiConfirm("Удалить зашифрованный сейф и все записи в нём без возможности восстановления?")) return;
    delete state.vaultEncrypted;
    state.vaultItems = [];
    if (state.profile) state.profile.bio = "";
    _vaultCryptoKey = null;
    _vaultPassCache = null;
    _vaultUnlocked = false;
    saveState();
    renderVaultSecurityUI();
    if (typeof renderVaultItems === "function") renderVaultItems();
    showToast("Сейф очищен");
  };

  // Hook vault mutators to re-encrypt before saving
  const _origSaveVaultItemV208 = window.saveVaultItem;
  if (typeof _origSaveVaultItemV208 === "function") {
    window.saveVaultItem = async function() {
      _origSaveVaultItemV208();
      if (isVaultEncrypted() && _vaultUnlocked) {
        await reEncryptInMemoryVault();
        saveState();
      }
    };
  }

  const _origDeleteVaultItemV208 = window.deleteVaultItem;
  if (typeof _origDeleteVaultItemV208 === "function") {
    window.deleteVaultItem = async function(id) {
      await _origDeleteVaultItemV208(id);
      if (isVaultEncrypted() && _vaultUnlocked) {
        await reEncryptInMemoryVault();
        saveState();
      }
    };
  }

  const _origSaveVaultBioV208 = window.saveVaultBio;
  if (typeof _origSaveVaultBioV208 === "function") {
    window.saveVaultBio = async function() {
      _origSaveVaultBioV208();
      if (isVaultEncrypted() && _vaultUnlocked) {
        await reEncryptInMemoryVault();
        saveState();
      }
    };
  }

  // Refresh vault security UI when opening Vault tab
  const _origSwitchTabV208 = window.switchSettingsTab;
  if (typeof _origSwitchTabV208 === "function") {
    window.switchSettingsTab = function(tab) {
      _origSwitchTabV208(tab);
      if (tab === "vault") renderVaultSecurityUI();
    };
  }
})();
