/**
 * Конструктор тем, множественные пользовательские темы, скрытие встроенных тем и палитры.
 */
(function() {
  const LS_HIDDEN_THEMES_KEY = "lt_hidden_builtin_themes_v1";

  const CURATED_PRESETS = {
    graphite:  { name: "Графит",        bg: "#121316", card: "#1b1d22", input: "#0d0e11", btn: "#6e7b8f", shift: "#8f9eb3", text: "#eceef2" },
    linen:     { name: "Тёплый лён",    bg: "#f7f4ee", card: "#efeae0", input: "#e5ded1", btn: "#7a6652", shift: "#b69f88", text: "#2b241d" },
    dustyrose: { name: "Пыльная роза",  bg: "#161114", card: "#221a1f", input: "#100c0e", btn: "#a86f7c", shift: "#cfa0ab", text: "#f2eaec" },
    pine:      { name: "Хвойный туман", bg: "#0f1715", card: "#182421", input: "#0a100f", btn: "#5a8274", shift: "#8ab3a4", text: "#e7efec" },
    indigo:    { name: "Ночной индиго", bg: "#0f1220", card: "#191e33", input: "#0a0c17", btn: "#6776b8", shift: "#9aa7df", text: "#eaeef9" },
    cocoa:     { name: "Какао",         bg: "#171311", card: "#241e1b", input: "#110e0c", btn: "#9c765c", shift: "#c4a088", text: "#f2ebe6" },
    sand:      { name: "Песок",         bg: "#FAF9F6", card: "#F4F1EA", input: "#E6DAC8", btn: "#7d6750", shift: "#CBB9A4", text: "#2d251d" },
    slate:     { name: "Сланец",        bg: "#101720", card: "#182330", input: "#0c121a", btn: "#466a8f", shift: "#6f96bd", text: "#eef4f8" },
    sage:      { name: "Шалфей",        bg: "#f3f6f2", card: "#e8eee6", input: "#dae3d7", btn: "#4f6d55", shift: "#9cb5a0", text: "#1f2a21" },
    plum:      { name: "Слива",         bg: "#18101c", card: "#261a2d", input: "#120c16", btn: "#7c4d8a", shift: "#b58bc2", text: "#f5eff7" }
  };

  const CUSTOM_VAR_KEYS = [
    "--bg-primary", "--bg-glow", "--bg-secondary", "--bg-card", "--bg-card-solid", "--bg-input",
    "--nav-bg", "--border-color", "--border-strong", "--accent-soft", "--accent-main", "--accent-btn",
    "--accent-btn-text", "--pill-active-bg", "--pill-active-text", "--banner-bg", "--text-primary",
    "--text-muted", "--shift-bg", "--shift-border", "--shift-text"
  ];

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

  const LS_THEME_CACHE_KEY = "t2000_theme_cache_v1";

  function _cacheThemeForBoot(themeName, customCfg) {
    try {
      const payload = { theme: themeName || "oatmeal", custom: customCfg || null };
      localStorage.setItem(LS_THEME_CACHE_KEY, JSON.stringify(payload));
      const meta = document.getElementById("meta-theme-color");
      if (meta) {
        const bg = (customCfg && customCfg.bg) || getComputedStyle(document.documentElement).getPropertyValue("--bg-primary").trim();
        if (bg) meta.setAttribute("content", bg);
      }
    } catch (e) {}
  }

  function _clearCustomCssVars() {
    const root = document.documentElement;
    CUSTOM_VAR_KEYS.forEach(k => root.style.removeProperty(k));
  }

  function getHiddenBuiltins() {
    try {
      const raw = localStorage.getItem(LS_HIDDEN_THEMES_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) {}
    return [];
  }

  function setHiddenBuiltins(arr) {
    try { localStorage.setItem(LS_HIDDEN_THEMES_KEY, JSON.stringify(arr)); } catch (e) {}
  }

  function ensureCustomThemesArray() {
    if (!Array.isArray(state.customThemes)) state.customThemes = [];
    if (state.customTheme && !state.customThemes.length && state.theme === "custom") {
      const migrated = { id: "ct_legacy", name: "Моя тема", ...state.customTheme };
      state.customThemes.push(migrated);
      state.theme = migrated.id;
    }
    return state.customThemes;
  }

  function cssColorToHex(col, fallback) {
    if (!col) return fallback;
    const s = col.trim();
    if (s.startsWith("#")) {
      if (s.length === 4) return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
      return s.slice(0, 7).toLowerCase();
    }
    const m = s.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      const h = (v) => Math.max(0, Math.min(255, parseInt(v, 10))).toString(16).padStart(2, "0");
      return "#" + h(m[1]) + h(m[2]) + h(m[3]);
    }
    return fallback;
  }

  function readComputedThemeHexes() {
    const cs = getComputedStyle(document.documentElement);
    return {
      bg:    cssColorToHex(cs.getPropertyValue("--bg-primary"), "#121316"),
      card:  cssColorToHex(cs.getPropertyValue("--bg-card-solid") || cs.getPropertyValue("--bg-card"), "#1b1d22"),
      input: cssColorToHex(cs.getPropertyValue("--bg-input"), "#0d0e11"),
      btn:   cssColorToHex(cs.getPropertyValue("--accent-btn"), "#6e7b8f"),
      shift: cssColorToHex(cs.getPropertyValue("--accent-main") || cs.getPropertyValue("--shift-border"), "#8f9eb3"),
      text:  cssColorToHex(cs.getPropertyValue("--text-primary"), "#eceef2")
    };
  }

  function setColorInputVal(id, hex) {
    const el = document.getElementById(id);
    if (el && /^#[0-9a-f]{6}$/i.test(hex)) {
      el.value = hex.toLowerCase();
    }
  }

  function syncInputsFromComputedTheme() {
    const cur = readComputedThemeHexes();
    setColorInputVal("cth-bg", cur.bg);
    setColorInputVal("cth-card", cur.card);
    setColorInputVal("cth-input", cur.input);
    setColorInputVal("cth-btn", cur.btn);
    setColorInputVal("cth-shift", cur.shift);
    setColorInputVal("cth-text", cur.text);

    const nameInp = document.getElementById("cth-name");
    if (nameInp) {
      const customs = (state && Array.isArray(state.customThemes)) ? state.customThemes : [];
      const activeCustom = customs.find(c => c.id === state.theme);
      if (activeCustom) {
        nameInp.value = activeCustom.name || "";
      } else {
        const meta = (typeof THEMES_META !== "undefined") ? THEMES_META.find(t => t.id === state.theme) : null;
        nameInp.value = meta ? (meta.name + " (моя)") : "";
      }
    }
  }

  window.applyTheme = function(t) {
    const customs = ensureCustomThemesArray();
    const foundCustom = customs.find(c => c.id === t);
    if (foundCustom) {
      state.theme = foundCustom.id;
      state.customTheme = {
        bg: foundCustom.bg, card: foundCustom.card, input: foundCustom.input,
        btn: foundCustom.btn, shift: foundCustom.shift, text: foundCustom.text
      };
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(foundCustom);
      _cacheThemeForBoot("custom", foundCustom);
      const nameInp = document.getElementById("cth-name");
      if (nameInp) nameInp.value = foundCustom.name || "";
      window.syncCustomThemeInputs();
      saveState();
      window.renderThemeGallery();
      setTimeout(syncInputsFromComputedTheme, 40);
      return;
    }
    if (t === "custom") {
      state.theme = "custom";
      if (!state.customTheme) state.customTheme = { ...CURATED_PRESETS.sand };
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
      _cacheThemeForBoot("custom", state.customTheme);
      saveState();
      window.renderThemeGallery();
      window.syncCustomThemeInputs();
      setTimeout(syncInputsFromComputedTheme, 40);
      return;
    }
    _clearCustomCssVars();
    const safeTheme = t || "oatmeal";
    if (state) state.theme = safeTheme;
    document.documentElement.setAttribute("theme", safeTheme);
    _cacheThemeForBoot(safeTheme, null);
    if (typeof saveState === "function" && state) saveState();
    if (typeof window.renderThemeGallery === "function") window.renderThemeGallery();
    setTimeout(syncInputsFromComputedTheme, 40);
  };

  window.syncCustomThemeInputs = function() {
    const cfg = (state && state.customTheme) || CURATED_PRESETS.sand;
    setColorInputVal("cth-bg", cfg.bg);
    setColorInputVal("cth-card", cfg.card);
    setColorInputVal("cth-input", cfg.input);
    setColorInputVal("cth-btn", cfg.btn);
    setColorInputVal("cth-shift", cfg.shift);
    setColorInputVal("cth-text", cfg.text);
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

  window.renderThemeGallery = function() {
    const grid = document.getElementById("theme-gallery-grid");
    if (!grid) return;
    const hidden = new Set(getHiddenBuiltins());
    const customs = ensureCustomThemesArray();
    const visibleBuiltins = THEMES_META.filter(t => !hidden.has(t.id));

    const builtinCards = visibleBuiltins.map(t => `
      <div class="theme-preview-card ${state.theme === t.id ? "active" : ""}" style="position:relative; background:${t.bg}; color:${t.light ? '#2d251d' : '#f4f5f7'};" onclick="applyTheme('${t.id}')">
        <button type="button" class="btn-edit-builtin-theme" onclick="event.stopPropagation(); editBuiltinThemeInBuilder('${t.id}')" title="Редактировать цвета этой темы" style="position:absolute; top:6px; right:30px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✎</button>
        <button type="button" onclick="event.stopPropagation(); hideBuiltinThemeLocal('${t.id}')" title="Скрыть на этом устройстве" style="position:absolute; top:6px; right:6px; width:20px; height:20px; border-radius:50%; border:none; background:rgba(128,128,128,0.22); color:inherit; font-size:10px; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
        <div style="display:flex; gap:5px; margin-bottom:7px;">
          <span style="width:16px; height:16px; border-radius:50%; background:${t.card}; border:1px solid rgba(128,128,128,0.35);"></span>
          <span style="width:16px; height:16px; border-radius:50%; background:${t.acc};"></span>
        </div>
        <div style="font-size:12.5px; font-weight:700; padding-right:42px;">${t.name}</div>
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
      restWrap.innerHTML = hidden.size > 0
        ? `<button class="btn btn-ghost btn-pill" style="width:100%;" onclick="restoreHiddenBuiltinThemes()">Вернуть скрытые встроенные темы (${hidden.size})</button>`
        : "";
    }
  };

  window.hideBuiltinThemeLocal = async function(id) {
    const hidden = new Set(getHiddenBuiltins());
    const remaining = THEMES_META.filter(t => !hidden.has(t.id) && t.id !== id);
    if (!remaining.length && !ensureCustomThemesArray().length) {
      return uiAlert("Нельзя скрыть последнюю доступную тему.");
    }
    if (!await uiConfirm("Скрыть эту встроенную тему на этом устройстве? Её можно вернуть в любой момент.", "Скрыть тему")) return;
    hidden.add(id);
    setHiddenBuiltins([...hidden]);
    if (state.theme === id) {
      const fallback = remaining[0] ? remaining[0].id : ensureCustomThemesArray()[0].id;
      applyTheme(fallback);
    } else {
      renderThemeGallery();
    }
    showToast("Тема скрыта на этом устройстве");
  };

  window.restoreHiddenBuiltinThemes = function() {
    setHiddenBuiltins([]);
    renderThemeGallery();
    showToast("Все встроенные темы восстановлены");
  };

  window.createAndApplyNamedTheme = function() {
    const customs = ensureCustomThemesArray();
    const rawName = (document.getElementById("cth-name")?.value || "").trim();
    const name = rawName || `Моя тема ${customs.length + 1}`;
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
    applyTheme(cfg.id);
    showToast(`Тема «${name}» сохранена и применена`);
  };

  window.saveAndApplyCustomTheme = function() {
    const customs = ensureCustomThemesArray();
    const existing = customs.find(c => c.id === state.theme);
    const nameVal = (document.getElementById("cth-name")?.value || "").trim();
    if (existing) {
      existing.name = nameVal || existing.name;
      existing.bg = document.getElementById("cth-bg").value;
      existing.card = document.getElementById("cth-card").value;
      existing.input = document.getElementById("cth-input").value;
      existing.btn = document.getElementById("cth-btn").value;
      existing.shift = document.getElementById("cth-shift").value;
      existing.text = document.getElementById("cth-text").value;
      applyTheme(existing.id);
      showToast(`Тема «${existing.name}» обновлена`);
    } else {
      window.createAndApplyNamedTheme();
    }
  };

  window.deleteCustomThemeById = async function(id) {
    const customs = ensureCustomThemesArray();
    const target = customs.find(c => c.id === id);
    if (!target) return;
    if (!await uiConfirm(`Удалить свою тему «${target.name}»?`, "Удалить тему")) return;
    state.customThemes = customs.filter(c => c.id !== id);
    if (state.theme === id) {
      const hidden = new Set(getHiddenBuiltins());
      const firstBuiltin = THEMES_META.find(t => !hidden.has(t.id)) || THEMES_META[0];
      applyTheme(firstBuiltin.id);
    } else {
      saveState();
      renderThemeGallery();
    }
    showToast("Своя тема удалена");
  };

  window.editBuiltinThemeInBuilder = function(id) {
    applyTheme(id);
    setTimeout(() => {
      syncInputsFromComputedTheme();
      const box = document.getElementById("cth-name");
      if (box) {
        box.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      showToast("Цвета темы загружены в конструктор. Нажмите «Сохранить» после редактирования.");
    }, 60);
  };

  window.applyCustomThemePreset = function(key) {
    const p = CURATED_PRESETS[key];
    if (!p) return;
    setColorInputVal("cth-bg", p.bg);
    setColorInputVal("cth-card", p.card);
    setColorInputVal("cth-input", p.input);
    setColorInputVal("cth-btn", p.btn);
    setColorInputVal("cth-shift", p.shift);
    setColorInputVal("cth-text", p.text);
    const nameInp = document.getElementById("cth-name");
    if (nameInp) nameInp.value = p.name;
    if (typeof previewCustomTheme === "function") previewCustomTheme();
    showToast(`Палитра «${p.name}» применена. Нажмите «Сохранить» для закрепления.`);
  };

  window.resetCustomThemeDefaults = function() {
    window.applyCustomThemePreset("graphite");
  };

  window.syncInputsFromComputedTheme = syncInputsFromComputedTheme;

  window.initThemeEngineOnBoot = function() {
    if (state.theme === "custom" && state.customTheme) {
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(state.customTheme);
    }
    window.syncCustomThemeInputs();
    const customs = ensureCustomThemesArray();
    const activeCustom = customs.find(c => c.id === state.theme);
    if (activeCustom) {
      document.documentElement.setAttribute("theme", "custom");
      _applyCustomCssVars(activeCustom);
      _cacheThemeForBoot("custom", activeCustom);
    } else if (state.theme === "custom" && state.customTheme) {
      _cacheThemeForBoot("custom", state.customTheme);
    } else if (state.theme) {
      _cacheThemeForBoot(state.theme, null);
    }
    window.renderThemeGallery();
  };
})();
