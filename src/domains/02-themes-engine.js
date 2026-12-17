/**
 * Конструктор тем, множественные пользовательские темы, скрытие встроенных тем и палитры.
 */
(function() {
  // ---------- 2. CUSTOM THEME BUILDER ----------
  const CUSTOM_THEME_PRESETS = {
    sand:  { bg: "#FAF9F6", card: "#F4F1EA", input: "#E6DAC8", btn: "#7d6750", shift: "#CBB9A4", text: "#2d251d" },
    slate: { bg: "#101720", card: "#182330", input: "#0c121a", btn: "#466a8f", shift: "#6f96bd", text: "#eef4f8" },
    sage:  { bg: "#f3f6f2", card: "#e8eee6", input: "#dae3d7", btn: "#4f6d55", shift: "#9cb5a0", text: "#1f2a21" },
    plum:  { bg: "#18101c", card: "#261a2d", input: "#120c16", btn: "#7c4d8a", shift: "#b58bc2", text: "#f5eff7" }
  };

  function _hexToRgb(hex) {
    const h = (hex || "#FAF9F6").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function _isLightHex(hex) {
    const { r, g, b } = _hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }
  function _applyCustomCssVars(cfg) {
    if (!cfg) return;
    const root = document.documentElement;
    const light = _isLightHex(cfg.bg);
    const shRgb = _hexToRgb(cfg.shift || cfg.btn);
    const btnLight = _isLightHex(cfg.btn);
    const txtRgb = _hexToRgb(cfg.text);
    const vars = {
      "--bg-primary": cfg.bg,
      "--bg-glow": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--bg-secondary": cfg.card,
      "--bg-card": cfg.card,
      "--bg-card-solid": cfg.card,
      "--bg-input": cfg.input,
      "--nav-bg": cfg.bg,
      "--border-color": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},${light ? 0.16 : 0.14})`,
      "--border-strong": cfg.shift,
      "--accent-soft": light ? cfg.btn : cfg.shift,
      "--accent-main": cfg.shift,
      "--accent-btn": cfg.btn,
      "--accent-btn-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--pill-active-bg": cfg.btn,
      "--pill-active-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--banner-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.16)`,
      "--text-primary": cfg.text,
      "--text-muted": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},0.65)`,
      "--shift-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--shift-border": cfg.shift,
      "--shift-text": cfg.text
    };
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    const meta = document.getElementById("meta-theme-color");
    if (meta) meta.setAttribute("content", cfg.bg);
  }
  function _clearCustomCssVars() {
    const root = document.documentElement;
    [
      "--bg-primary","--bg-glow","--bg-secondary","--bg-card","--bg-card-solid","--bg-input",
      "--nav-bg","--border-color","--border-strong","--accent-soft","--accent-main","--accent-btn",
      "--accent-btn-text","--pill-active-bg","--pill-active-text","--banner-bg","--text-primary",
      "--text-muted","--shift-bg","--shift-border","--shift-text"
    ].forEach(k => root.style.removeProperty(k));
  }

  const _origApplyThemeV7 = window.applyTheme;
  window.applyTheme = function(t) {
    if (t === "custom") {
      state.theme = "custom";
      if (!state.customTheme) state.customTheme = { ...CUSTOM_THEME_PRESETS.sand };
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
      saveState();
      renderThemeGallery();
      syncCustomThemeInputs();
      return;
    }
    _clearCustomCssVars();
    _origApplyThemeV7(t);
  };

  window.syncCustomThemeInputs = function() {
    const cfg = (state && state.customTheme) || CUSTOM_THEME_PRESETS.sand;
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV("cth-bg", cfg.bg); setV("cth-card", cfg.card); setV("cth-input", cfg.input);
    setV("cth-btn", cfg.btn); setV("cth-shift", cfg.shift); setV("cth-text", cfg.text);
  };
  window.previewCustomTheme = function() {
    const cfg = {
      bg: document.getElementById("cth-bg").value,
      card: document.getElementById("cth-card").value,
      input: document.getElementById("cth-input").value,
      btn: document.getElementById("cth-btn").value,
      shift: document.getElementById("cth-shift").value,
      text: document.getElementById("cth-text").value
    };
    state.customTheme = cfg;
    document.documentElement.setAttribute("theme", "custom");
    _applyCustomCssVars(cfg);
  };
  window.saveAndApplyCustomTheme = function() {
    previewCustomTheme();
    state.theme = "custom";
    saveState();
    renderThemeGallery();
    showToast("Своя тема сохранена и применена");
  };
  window.applyCustomThemePreset = function(key) {
    const p = CUSTOM_THEME_PRESETS[key];
    if (!p) return;
    state.customTheme = { ...p };
    syncCustomThemeInputs();
    saveAndApplyCustomTheme();
  };
  window.resetCustomThemeDefaults = function() {
    applyCustomThemePreset("sand");
  };


  const LS_HIDDEN_THEMES_KEY = "lt_hidden_builtin_themes_v1";

  // ---------- 2. MULTIPLE CUSTOM THEMES + LOCAL HIDE/RESTORE FOR BUILT-IN THEMES ----------
  function getHiddenBuiltins() {
    try {
      const raw = localStorage.getItem(LS_HIDDEN_THEMES_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return Array.isArray(state.hiddenBuiltinThemes) ? state.hiddenBuiltinThemes : [];
  }
  function setHiddenBuiltins(arr) {
    state.hiddenBuiltinThemes = arr;
    try { localStorage.setItem(LS_HIDDEN_THEMES_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function ensureCustomThemesArray() {
    if (!Array.isArray(state.customThemes)) state.customThemes = [];
    // Migrate legacy single state.customTheme if present and array empty
    if (state.customTheme && !state.customThemes.length && state.theme === "custom") {
      const id = "ct_legacy";
      state.customThemes.push({ id, name: "Моя тема", ...state.customTheme });
      state.theme = id;
    }
    return state.customThemes;
  }

  function _hexToRgbV8(hex) {
    const h = (hex || "#FAF9F6").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function _isLightHexV8(hex) {
    const { r, g, b } = _hexToRgbV8(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }
  function _applyVarsV8(cfg) {
    if (!cfg) return;
    const root = document.documentElement;
    const light = _isLightHexV8(cfg.bg);
    const shRgb = _hexToRgbV8(cfg.shift || cfg.btn);
    const btnLight = _isLightHexV8(cfg.btn);
    const txtRgb = _hexToRgbV8(cfg.text);
    const vars = {
      "--bg-primary": cfg.bg,
      "--bg-glow": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--bg-secondary": cfg.card,
      "--bg-card": cfg.card,
      "--bg-card-solid": cfg.card,
      "--bg-input": cfg.input,
      "--nav-bg": cfg.bg,
      "--border-color": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},${light ? 0.16 : 0.14})`,
      "--border-strong": cfg.shift,
      "--accent-soft": light ? cfg.btn : cfg.shift,
      "--accent-main": cfg.shift,
      "--accent-btn": cfg.btn,
      "--accent-btn-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--pill-active-bg": cfg.btn,
      "--pill-active-text": btnLight ? "#1a1a1a" : "#ffffff",
      "--banner-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.16)`,
      "--text-primary": cfg.text,
      "--text-muted": `rgba(${txtRgb.r},${txtRgb.g},${txtRgb.b},0.65)`,
      "--shift-bg": `rgba(${shRgb.r},${shRgb.g},${shRgb.b},0.22)`,
      "--shift-border": cfg.shift,
      "--shift-text": cfg.text
    };
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    const meta = document.getElementById("meta-theme-color");
    if (meta) meta.setAttribute("content", cfg.bg);
  }
  function _clearVarsV8() {
    const root = document.documentElement;
    [
      "--bg-primary","--bg-glow","--bg-secondary","--bg-card","--bg-card-solid","--bg-input",
      "--nav-bg","--border-color","--border-strong","--accent-soft","--accent-main","--accent-btn",
      "--accent-btn-text","--pill-active-bg","--pill-active-text","--banner-bg","--text-primary",
      "--text-muted","--shift-bg","--shift-border","--shift-text"
    ].forEach(k => root.style.removeProperty(k));
  }

  const _origApplyThemeV8 = window.applyTheme;
  window.applyTheme = function(t) {
    const customs = ensureCustomThemesArray();
    const foundCustom = customs.find(c => c.id === t);
    if (foundCustom) {
      state.theme = foundCustom.id;
      state.customTheme = { bg: foundCustom.bg, card: foundCustom.card, input: foundCustom.input, btn: foundCustom.btn, shift: foundCustom.shift, text: foundCustom.text };
      document.documentElement.setAttribute("theme", "custom");
      _applyVarsV8(foundCustom);
      const nameInp = document.getElementById("cth-name");
      if (nameInp) nameInp.value = foundCustom.name || "";
      if (window.syncCustomThemeInputs) syncCustomThemeInputs();
      saveState();
      renderThemeGallery();
      return;
    }
    _clearVarsV8();
    _origApplyThemeV8(t);
  };

  window.renderThemeGallery = function() {
    const grid = document.getElementById("theme-gallery-grid");
    if (!grid) return;
    const hidden = new Set(getHiddenBuiltins());
    const customs = ensureCustomThemesArray();
    const visibleBuiltins = THEMES_META.filter(t => !hidden.has(t.id));

    const builtinCards = visibleBuiltins.map(t => `
      <div class="theme-preview-card ${state.theme === t.id ? "active" : ""}" style="position:relative; background:${t.bg}; color:${t.light ? '#2d251d' : '#f4f5f7'};" onclick="applyTheme('${t.id}')">
        <button type="button" onclick="event.stopPropagation(); hideBuiltinThemeLocal('${t.id}')" title="Скрыть на этом устройстве" style="position:absolute; top:6px; right:6px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
        <div style="display:flex; gap:5px; margin-bottom:7px;">
          <span style="width:16px; height:16px; border-radius:50%; background:${t.card}; border:1px solid rgba(128,128,128,0.35);"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${t.acc};"></span>
        </div>
        <div style="font-size:12.5px; font-weight:700; padding-right:18px;">${t.name}</div>
        <div style="font-size:10px; opacity:0.75; margin-top:2px;">${t.sub}</div>
      </div>
    `).join("");

    const customCards = customs.map(c => `
      <div class="theme-preview-card ${state.theme === c.id ? "active" : ""}" style="position:relative; background:${c.bg}; color:${c.text};" onclick="applyTheme('${c.id}')">
        <button type="button" onclick="event.stopPropagation(); deleteCustomThemeById('${c.id}')" title="Удалить свою тему" style="position:absolute; top:6px; right:6px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.25); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
        <div style="display:flex; gap:5px; margin-bottom:7px;">
          <span style="width:16px; height:16px; border-radius:50%; background:${c.card}; border:1px solid rgba(128,128,128,0.35);"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${c.btn};"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${c.shift};"></span>
        </div>
        <div style="font-size:12.5px; font-weight:700; padding-right:18px;">${escapeHtml(c.name)}</div>
        <div style="font-size:10px; opacity:0.75; margin-top:2px;">Своя тема</div>
      </div>
    `).join("");

    grid.innerHTML = builtinCards + customCards;

    const restWrap = document.getElementById("hidden-themes-restore-wrap");
    if (restWrap) {
      if (hidden.size > 0) {
        restWrap.innerHTML = `<button class="btn btn-ghost btn-pill" style="width:100%;" onclick="restoreHiddenBuiltinThemes()">Вернуть скрытые встроенные темы (${hidden.size})</button>`;
      } else {
        restWrap.innerHTML = "";
      }
    }
  };

  window.hideBuiltinThemeLocal = async function(id) {
    const hidden = new Set(getHiddenBuiltins());
    const customs = ensureCustomThemesArray();
    const totalLeft = THEMES_META.filter(t => !hidden.has(t.id)).length + customs.length;
    if (totalLeft <= 1) return uiAlert("Нельзя скрыть последнюю оставшуюся тему.");
    const meta = THEMES_META.find(t => t.id === id);
    if (!await uiConfirm(`Скрыть тему «${meta ? meta.name : id}» на этом устройстве? Её всегда можно будет вернуть кнопкой ниже.`)) return;
    hidden.add(id);
    setHiddenBuiltins([...hidden]);
    if (state.theme === id) {
      const nextB = THEMES_META.find(t => !hidden.has(t.id));
      applyTheme(nextB ? nextB.id : customs[0].id);
    } else {
      saveState();
      renderThemeGallery();
    }
  };

  window.restoreHiddenBuiltinThemes = function() {
    setHiddenBuiltins([]);
    saveState();
    renderThemeGallery();
    showToast("Все встроенные темы возвращены");
  };

  window.createAndApplyNamedTheme = function() {
    const customs = ensureCustomThemesArray();
    const rawName = (document.getElementById("cth-name")?.value || "").trim();
    const name = rawName || `Моя тема #${customs.length + 1}`;
    const cfg = {
      id: "ct_" + Date.now(),
      name,
      bg: document.getElementById("cth-bg").value,
      card: document.getElementById("cth-card").value,
      input: document.getElementById("cth-input").value,
      btn: document.getElementById("cth-btn").value,
      shift: document.getElementById("cth-shift").value,
      text: document.getElementById("cth-text").value
    };
    customs.push(cfg);
    document.getElementById("cth-name").value = "";
    applyTheme(cfg.id);
    showToast(`Тема «${name}» создана`);
  };

  window.saveAndApplyCustomTheme = function() {
    const customs = ensureCustomThemesArray();
    const cur = customs.find(c => c.id === state.theme);
    if (!cur) {
      createAndApplyNamedTheme();
      return;
    }
    const rawName = (document.getElementById("cth-name")?.value || "").trim();
    if (rawName) cur.name = rawName;
    cur.bg = document.getElementById("cth-bg").value;
    cur.card = document.getElementById("cth-card").value;
    cur.input = document.getElementById("cth-input").value;
    cur.btn = document.getElementById("cth-btn").value;
    cur.shift = document.getElementById("cth-shift").value;
    cur.text = document.getElementById("cth-text").value;
    applyTheme(cur.id);
    showToast(`Тема «${cur.name}» обновлена`);
  };

  window.deleteCustomThemeById = async function(id) {
    const customs = ensureCustomThemesArray();
    const target = customs.find(c => c.id === id);
    if (!target) return;
    if (!await uiConfirm(`Удалить свою тему «${target.name}»?`)) return;
    state.customThemes = customs.filter(c => c.id !== id);
    if (state.theme === id) {
      const hidden = new Set(getHiddenBuiltins());
      const fallback = THEMES_META.find(t => !hidden.has(t.id)) || THEMES_META[0];
      applyTheme(fallback.id);
    } else {
      saveState();
      renderThemeGallery();
    }
    showToast(`Тема «${target.name}» удалена`);
  };


  // ---------- 5. THEMES: EDIT BUILT-IN THEMES, PRESERVE COLOR ON REOPEN, CURATED PALETTES ----------
  const CURATED_PRESETS_V14 = {
    graphite:  { name: "Графит",        bg: "#121316", card: "#1b1d22", input: "#0d0e11", btn: "#6e7b8f", shift: "#8f9eb3", text: "#eceef2" },
    linen:     { name: "Тёплый лён",    bg: "#f7f4ee", card: "#efeae0", input: "#e5ded1", btn: "#7a6652", shift: "#b69f88", text: "#2b241d" },
    dustyrose: { name: "Пыльная роза",  bg: "#161114", card: "#221a1f", input: "#100c0e", btn: "#a86f7c", shift: "#cfa0ab", text: "#f2eaec" },
    pine:      { name: "Хвойный туман", bg: "#0f1715", card: "#182421", input: "#0a100f", btn: "#5a8274", shift: "#8ab3a4", text: "#e7efec" },
    indigo:    { name: "Ночной индиго", bg: "#0f1220", card: "#191e33", input: "#0a0c17", btn: "#6776b8", shift: "#9aa7df", text: "#eaeef9" },
    cocoa:     { name: "Какао",         bg: "#171311", card: "#241e1b", input: "#110e0c", btn: "#9c765c", shift: "#c4a088", text: "#f2ebe6" }
  };

  function cssColorToHex(col, fallback) {
    if (!col) return fallback;
    const s = col.trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      return "#" + s.slice(1).split("").map(c => c + c).join("").toLowerCase();
    }
    const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      return "#" + [m[1], m[2], m[3]].map(n => Math.min(255, Math.max(0, parseInt(n, 10))).toString(16).padStart(2, "0")).join("");
    }
    return fallback;
  }

  function readComputedThemeHexes() {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg:    cssColorToHex(cs.getPropertyValue("--bg-main"), "#121316"),
      card:  cssColorToHex(cs.getPropertyValue("--bg-card-solid"), "#1b1d22"),
      input: cssColorToHex(cs.getPropertyValue("--bg-input"), "#0d0e11"),
      btn:   cssColorToHex(cs.getPropertyValue("--accent-btn"), "#6e7b8f"),
      shift: cssColorToHex(cs.getPropertyValue("--shift-border") || cs.getPropertyValue("--accent-soft"), "#8f9eb3"),
      text:  cssColorToHex(cs.getPropertyValue("--text-primary"), "#eceef2")
    };
  }

  function setColorInputVal(id, hex) {
    const el = document.getElementById(id);
    if (!el || !hex) return;
    el.value = hex;
    el.setAttribute("value", hex);
  }

  function syncInputsFromComputedTheme() {
    const cur = readComputedThemeHexes();
    setColorInputVal("cth-bg", cur.bg);
    setColorInputVal("cth-card", cur.card);
    setColorInputVal("cth-input", cur.input);
    setColorInputVal("cth-btn", cur.btn);
    setColorInputVal("cth-shift", cur.shift);
    setColorInputVal("cth-text", cur.text);
  }

  // Keep input value attribute synced on change too so Android color picker never resets to old value
  ["cth-bg", "cth-card", "cth-input", "cth-btn", "cth-shift", "cth-text"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const keepSync = () => {
      el.setAttribute("value", el.value);
      if (typeof window.previewCustomTheme === "function") window.previewCustomTheme();
    };
    el.addEventListener("input", keepSync);
    el.addEventListener("change", keepSync);
  });

  window.editBuiltinThemeInBuilder = function(id) {
    applyTheme(id);
    setTimeout(() => {
      const cols = readComputedThemeHexes();
      state.customTheme = { ...cols };
      syncInputsFromComputedTheme();
      const meta = (typeof THEMES_META !== "undefined") ? THEMES_META.find(x => x.id === id) : null;
      const nameEl = document.getElementById("cth-name");
      if (nameEl) nameEl.value = meta ? (meta.name + " (моя)") : "Моя тема";
      if (nameEl) nameEl.scrollIntoView({ behavior: "smooth", block: "center" });
      showToast("Цвета темы загружены в конструктор — можно править оттенки");
    }, 60);
  };

  window.applyCustomThemePreset = function(key) {
    const p = CURATED_PRESETS_V14[key] || CURATED_PRESETS_V14.graphite;
    state.customTheme = { bg: p.bg, card: p.card, input: p.input, btn: p.btn, shift: p.shift, text: p.text };
    const nameEl = document.getElementById("cth-name");
    if (nameEl && !nameEl.value.trim()) nameEl.value = p.name;
    setColorInputVal("cth-bg", p.bg);
    setColorInputVal("cth-card", p.card);
    setColorInputVal("cth-input", p.input);
    setColorInputVal("cth-btn", p.btn);
    setColorInputVal("cth-shift", p.shift);
    setColorInputVal("cth-text", p.text);
    if (typeof window.previewCustomTheme === "function") window.previewCustomTheme();
    showToast(`Палитра «${p.name}» загружена (нажми «+ Сохранить как тему»)`);
  };

  window.resetCustomThemeDefaults = function() {
    window.applyCustomThemePreset("graphite");
  };

  const _origRenderThemeGalleryV14 = window.renderThemeGallery;
  window.renderThemeGallery = function() {
    _origRenderThemeGalleryV14();
    const grid = document.getElementById("theme-gallery-grid");
    if (!grid) return;
    // Add an edit (✎) button on every built-in theme card next to the hide (✕) button
    grid.querySelectorAll(".theme-preview-card").forEach(card => {
      const oc = card.getAttribute("onclick") || "";
      const m = oc.match(/applyTheme\('([^']+)'\)/);
      if (!m) return;
      const tid = m[1];
      if (tid.startsWith("ct_")) return; // custom themes already editable
      if (card.querySelector(".btn-edit-builtin-theme")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-edit-builtin-theme";
      btn.title = "Редактировать цвета этой темы";
      btn.textContent = "✎";
      btn.style.cssText = "position:absolute; top:6px; right:30px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;";
      btn.onclick = (e) => { e.stopPropagation(); window.editBuiltinThemeInBuilder(tid); };
      card.appendChild(btn);
    });
  };

  const _origApplyThemeV14 = window.applyTheme;
  window.applyTheme = function(t) {
    _origApplyThemeV14(t);
    setTimeout(syncInputsFromComputedTheme, 40);
  };


  window.syncInputsFromComputedTheme = syncInputsFromComputedTheme;

  window.initThemeEngineOnBoot = function() {
    if (state.theme === "custom" && state.customTheme) {
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
    }
    syncCustomThemeInputs();
    const customs = ensureCustomThemesArray();
    const activeCustom = customs.find(c => c.id === state.theme);
    if (activeCustom) {
      document.documentElement.setAttribute("theme", "custom");
      _applyVarsV8(activeCustom);
    }
    renderThemeGallery();
  };
})();
