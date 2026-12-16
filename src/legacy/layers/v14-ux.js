/**
 * Карточка шагов за 7 дней, заметки вуза, редактор тем, подписи сейфа, вкладки профиля и фикс зарплаты за смены.
 */
// ===== EXTRACTED: v14-ux-polish-patch =====
// ==================== 28. V14: STEPS CARD 7D, VUZ NOTES SAVE, THEME EDITOR, VAULT LABELS, PROFILE TABS, SHIFT SALARY FIX ====================
(function() {
  // ---------- 1. STEPS CARD: LAST 7 CALENDAR DAYS, REAL AVG, FIXED POINTS BADGE, CLEAR OLD MANUAL ----------
  function renderStepsCardV14() {
    if (!state || !state.body) return;
    const b = state.body;
    const td = todayStr();
    const todaySteps = b.stepsDate === td ? (b.steps || 0) : ((b.stepsLog && b.stepsLog[td]) || 0);
    const log = b.stepsLog || {};
    const legacy = state.stepsHistory || {};

    const pts7 = [];
    let sum7 = 0;
    for (let i = 6; i >= 0; i--) {
      const ds = addDaysToStr(td, -i);
      let v = 0;
      if (ds === td) {
        v = Math.max(todaySteps, log[ds] || 0);
      } else if (typeof log[ds] === "number") {
        v = log[ds];
      } else if (typeof legacy[ds] === "number") {
        v = legacy[ds];
      }
      sum7 += v;
      pts7.push([ds, v]);
    }
    const avg7 = Math.round(sum7 / 7);

    const disp = document.getElementById("steps-display");
    if (disp) disp.textContent = `${todaySteps.toLocaleString("ru-RU")} шагов`;

    const badge = document.getElementById("steps-points-badge");
    if (badge) badge.textContent = `+${formatPts(b.stepsPtsClaimed || 0)} б.`;

    const avgLbl = document.getElementById("steps-avg-label");
    if (avgLbl) avgLbl.textContent = `Среднее за 7 дн.: ${avg7.toLocaleString("ru-RU")} шаг. · 15 б. за 10 000`;

    const svg = document.getElementById("steps-chart");
    if (svg) {
      const maxS = Math.max(4000, ...pts7.map(x => x[1]));
      const W = 320, stepX = (W - 24) / 7, bw = 24;
      svg.innerHTML = pts7.map(([ds, cnt], i) => {
        const x = Math.round(12 + i * stepX + (stepX - bw) / 2);
        const bh = cnt > 0 ? Math.max(5, Math.round((cnt / maxS) * 40)) : 4;
        const y = 46 - bh;
        const fill = ds === td ? "var(--accent-btn)" : "var(--accent-main)";
        const op = cnt > 0 ? 0.92 : 0.22;
        return `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="4" fill="${fill}" opacity="${op}"/>
                <text x="${x + bw/2}" y="60" text-anchor="middle" fill="var(--text-muted)" font-size="9">${ds.slice(5)}</text>`;
      }).join("");
    }
  }

  const _origRenderBodyV14 = window.renderBody;
  window.renderBody = function() {
    if (typeof _origRenderBodyV14 === "function") _origRenderBodyV14();
    renderStepsCardV14();
  };

  window.clearOldManualSteps = async function() {
    if (!await uiConfirm("Удалить старые ручные записи шагов за прошлые дни? Сегодняшние шаги с датчика сохранятся.")) return;
    const td = todayStr();
    const curToday = state.body.stepsDate === td ? (state.body.steps || 0) : 0;
    state.stepsHistory = {};
    state.body.stepsLog = curToday > 0 ? { [td]: curToday } : {};
    saveState();
    renderBody();
    if (typeof renderPedometerModal === "function") renderPedometerModal();
    showToast("Старые ручные записи шагов очищены");
  };

  // ---------- 2. VUZ: CLEAN SAVED NOTE VIEW + EXPLICIT SAVE BUTTON ----------
  const _vuzEditingNoteIds = {};

  window.toggleVuzNoteEdit = function(id, editing) {
    _vuzEditingNoteIds[id] = !!editing;
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
  };

  window.saveVuzNoteExplicit = function(id) {
    const ta = document.getElementById("vuz-note-input-" + id);
    const v = (state.vuz || []).find(x => x.id === id);
    if (!v || !ta) return;
    v.notes = ta.value.trim();
    _vuzEditingNoteIds[id] = false;
    saveState();
    const card = document.getElementById("vuz-card-" + id);
    const wasOpen = card && card.classList.contains("open");
    renderVuz();
    if (wasOpen) {
      const c2 = document.getElementById("vuz-card-" + id);
      if (c2) c2.classList.add("open");
    }
    showToast(v.notes ? "Заметка по предмету сохранена" : "Заметка очищена");
  };

  const _origRenderVuzV14 = window.renderVuz;
  window.renderVuz = function() {
    const openIds = new Set();
    document.querySelectorAll('[id^="vuz-card-"].open').forEach(el => openIds.add(el.id));
    _origRenderVuzV14();
    (state.vuz || []).forEach(v => {
      const card = document.getElementById("vuz-card-" + v.id);
      if (!card) return;
      if (openIds.has(card.id)) card.classList.add("open");
      const drawer = card.querySelector(".drawer-body");
      if (!drawer) return;
      const oldTa = drawer.querySelector("textarea");
      const oldLbl = drawer.querySelector("label.label");
      if (!oldTa) return;
      const hasNote = !!(v.notes && v.notes.trim());
      const isEditing = !!_vuzEditingNoteIds[v.id] || !hasNote;
      const wrap = document.createElement("div");
      wrap.style.marginBottom = "10px";
      if (!isEditing && hasNote) {
        wrap.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <span class="label" style="margin:0;">Заметка по предмету / преподавателю</span>
            <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="toggleVuzNoteEdit(${v.id}, true)">Редактировать</button>
          </div>
          <div class="vuz-note-saved">${escapeHtml(v.notes)}</div>
        `;
      } else {
        wrap.innerHTML = `
          <label class="label">Заметка по предмету / преподавателю</label>
          <textarea id="vuz-note-input-${v.id}" class="textarea" style="min-height:68px; margin-bottom:6px;" placeholder="Досье, требования, задолженности...">${escapeHtml(v.notes || "")}</textarea>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-sm" style="flex:1;" onclick="saveVuzNoteExplicit(${v.id})">Сохранить заметку</button>
            ${hasNote ? `<button class="btn btn-ghost btn-sm" onclick="toggleVuzNoteEdit(${v.id}, false)">Отмена</button>` : ""}
          </div>
        `;
      }
      if (oldLbl) oldLbl.remove();
      oldTa.replaceWith(wrap);
    });
  };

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
    if (tab === "themes") syncInputsFromComputedTheme();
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

  // ---------- 6. FINANCIAL PLANNING: FIX SHIFT-BASED WEEKLY PAY RULE CREATION ----------
  window.addSalaryRuleFromForm = function() {
    const nameEl = document.getElementById("sr-name");
    const periodEl = document.getElementById("sr-period");
    const calcEl = document.getElementById("sr-calc");
    const amtEl = document.getElementById("sr-amount");
    const dowEl = document.getElementById("sr-paydow");
    const domEl = document.getElementById("sr-paydom");
    const name = (nameEl && nameEl.value ? nameEl.value.trim() : "") || "Зарплата за неделю";
    const period = periodEl ? periodEl.value : "weekly";
    const calc = calcEl ? calcEl.value : "per_shift";
    const rawAmt = (amtEl && amtEl.value ? String(amtEl.value) : "").replace(",", ".").replace(/\s+/g, "");
    const amount = parseFloat(rawAmt) || 0;
    const payDow = dowEl ? parseInt(dowEl.value, 10) : 5;
    const payDom = Math.min(28, Math.max(1, parseInt(domEl ? domEl.value : "10", 10) || 10));
    if (amount <= 0) {
      uiAlert("Укажи сумму или ставку за смену больше нуля.");
      return false;
    }
    if (!Array.isArray(state.salaryRules)) state.salaryRules = [];
    state.salaryRules.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      name,
      period,
      calc,
      amount,
      payDow: isNaN(payDow) ? 5 : payDow,
      payDom
    });
    if (nameEl) nameEl.value = "";
    if (amtEl) amtEl.value = "";
    saveState();
    if (typeof renderSalaryRulesList === "function") renderSalaryRulesList();
    if (typeof renderFinance === "function") renderFinance();
    showToast(`Правило «${name}» добавлено`);
    return true;
  };

  window.saveSalaryConfig = function() {
    const amtEl = document.getElementById("sr-amount");
    const rawAmt = (amtEl && amtEl.value ? String(amtEl.value) : "").replace(",", ".").replace(/\s+/g, "");
    if (parseFloat(rawAmt) > 0) {
      window.addSalaryRuleFromForm();
    }
    saveState();
    closeModal("modal-salary-config");
    if (typeof renderFinance === "function") renderFinance();
    showToast("Правила выплат сохранены");
  };

  // Run initial steps card refresh
  setTimeout(renderStepsCardV14, 250);
})();
