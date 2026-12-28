/**
 * Календарь цикла (индикатор фаз, выбранный день, обильность, сильная боль, внеплановые лекарства),
 * расчёт КБЖУ по дате рождения и облачные шаблоны чекапов.
 */
(function() {
  const HEALTH_TPL_URL = "https://raw.githubusercontent.com/sa-ksu/ADHDtracker/main/www/data/health-templates.json";

  // ---------- 1. CYCLE CALENDAR: PHASE COLORS + INTERACTIVE HERO ----------
  window.enhanceCycleCalendarHero = function() {
    if (typeof getCycleDayAndPhase !== "function") return;

    const td = todayStr();
    const activeDs = (typeof selectedCycleDayStr === "string" && selectedCycleDayStr) ? selectedCycleDayStr : td;
    const info = getCycleDayAndPhase(activeDs);
    if (!info) return;

    const dayNumEl = document.getElementById("flo-day-num");
    const titleEl = document.getElementById("flo-phase-title");
    const hintEl = document.getElementById("flo-phase-hint");
    const circle = document.querySelector(".flo-circle");

    const isToday = activeDs === td;
    const shortDate = isToday ? "Сегодня" : `${activeDs.slice(8,10)}.${activeDs.slice(5,7)}`;

    if (dayNumEl) dayNumEl.textContent = info.day;
    if (titleEl) {
      titleEl.innerHTML = `${escapeHtml(info.phase)} · ${info.day}-й день` +
        (!isToday ? ` <span style="font-size:11px; opacity:0.8;">(${shortDate})</span>` : "");
    }

    const log = (state && state.cycle && state.cycle.logs && state.cycle.logs[activeDs]) || null;
    const symps = (log && Array.isArray(log.symptoms) && log.symptoms.length) ? log.symptoms.join(", ") : "";
    const note = (log && log.note) ? log.note.trim() : "";

    if (hintEl) {
      let extra = [];
      if (symps) extra.push(`Симптомы: ${symps}`);
      if (note) extra.push(`Заметка: ${note}`);
      hintEl.textContent = extra.length ? extra.join(" · ") : (info.hint || "");
    }

    if (circle) {
      let borderCol = "#4ec9a0";
      let bgCol = "rgba(78, 201, 160, 0.14)";
      if (info.isPeriod || info.isDelay || info.cls === "period" || info.cls === "period-pred") {
        borderCol = "#e47a9e";
        bgCol = "rgba(214, 96, 134, 0.16)";
      } else if (info.cls === "ovul") {
        borderCol = "#e6b35c";
        bgCol = "rgba(230, 179, 92, 0.16)";
      } else if (info.cls === "luteal") {
        borderCol = "#9b8fe8";
        bgCol = "rgba(155, 143, 232, 0.15)";
      }
      circle.style.borderColor = borderCol;
      circle.style.background = bgCol;
      if (titleEl) titleEl.style.color = borderCol;
    }

    // Add or toggle compact "Сегодня" button right inside .flo-hero
    const hero = document.querySelector(".flo-hero");
    if (hero) {
      let btn = document.getElementById("btn-cycle-jump-today");
      if (!btn) {
        btn = document.createElement("button");
        btn.id = "btn-cycle-jump-today";
        btn.type = "button";
        btn.className = "btn btn-ghost btn-pill";
        btn.style.cssText = "font-size:10.5px; padding:4px 9px; flex-shrink:0; align-self:flex-start;";
        btn.textContent = typeof fmtDdMm === "function" ? fmtDdMm(todayStr()) : "Сегодня";
        btn.onclick = () => {
          if (typeof jumpCycleToMonth === "function") jumpCycleToMonth(todayStr());
          else if (typeof selectCycleDay === "function") selectCycleDay(todayStr());
        };
        hero.appendChild(btn);
      }
      btn.style.display = isToday ? "none" : "inline-flex";
    }
  };


  // ---------- 5. CYCLE FLOW INTENSITY (СКУДНЫЕ / УМЕРЕННЫЕ / ОБИЛЬНЫЕ) ----------
  window.setCycleFlowLevel = function(ds, level) {
    if (!state.cycle.logs) state.cycle.logs = {};
    if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "" };
    state.cycle.logs[ds].flow = state.cycle.logs[ds].flow === level ? "" : level;
    saveState();
    if (typeof renderCycleCalendar === "function") renderCycleCalendar();
  };

  window.enhanceCycleDayBarUI = function() {
      const bar = document.getElementById("cycle-selected-day-bar");
      if (!bar || !state) return;
      const ds = selectedCycleDayStr || todayStr();
      const log = (state.cycle && state.cycle.logs && state.cycle.logs[ds]) || {};
      const curFlow = log.flow || "";
      const levels = [
        ["light", "Скудные"],
        ["medium", "Умеренные"],
        ["heavy", "Обильные"]
      ];
      const flowDiv = document.createElement("div");
      flowDiv.style.cssText = "display:flex; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:8px;";
      flowDiv.innerHTML = `<span style="font-size:11px; color:var(--text-muted); margin-right:2px;">Обильность:</span>` +
        levels.map(([k, lbl]) => `
          <button type="button" class="seg-pill ${curFlow === k ? 'active' : ''}" style="padding:3px 9px; font-size:11px;" onclick="setCycleFlowLevel('${ds}', '${k}')">${lbl}</button>
        `).join("");
      const inp = bar.querySelector("input");
      if (inp) bar.insertBefore(flowDiv, inp);
      else bar.appendChild(flowDiv);

      if (!state.cycle.logs) state.cycle.logs = {};
      if (!log.symptoms) log.symptoms = [];
      if (!log.unplannedMeds) log.unplannedMeds = [];

    // Add "Сильная боль" chip right after "Тянет живот"
    const chips = [...bar.querySelectorAll(".seg-pill")];
    const hasSevere = chips.some((c) => c.textContent.trim() === "Сильная боль");
    const pullChip = chips.find((c) => c.textContent.trim() === "Тянет живот");
    if (!hasSevere && pullChip && pullChip.parentElement) {
      const sp = document.createElement("span");
      const active = (log.symptoms || []).includes("Сильная боль");
      sp.className = `seg-pill ${active ? "active" : ""}`;
      sp.style.cssText = "padding:4px 9px; font-size:11px; border-color:var(--danger);";
      sp.textContent = "Сильная боль";
      sp.onclick = () => toggleCycleSymptom(ds, "Сильная боль");
      pullChip.parentElement.insertBefore(sp, pullChip.nextSibling);
    }

    // Unplanned medications block
    if (!document.getElementById("cycle-unplanned-meds-box")) {
      const meds = Array.isArray(log.unplannedMeds) ? log.unplannedMeds : [];
      const box = document.createElement("div");
      box.id = "cycle-unplanned-meds-box";
      box.style.cssText = "margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-color);";
      box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
          <span style="font-size:11.5px; font-weight:700;">Незапланированные лекарства</span>
          <button type="button" class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="addUnplannedMedForDay('${ds}')">+ Лекарство</button>
        </div>
        ${meds.length ? meds.map((m, idx) => `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:11.5px; padding:3px 0;">
            <span>• <b>${escapeHtml(m.name)}</b>${m.dose ? " (" + escapeHtml(m.dose) + ")" : ""}${m.time ? " в " + escapeHtml(m.time) : ""}</span>
            <button type="button" class="mini-icon" style="width:20px; height:20px; font-size:10px;" onclick="removeUnplannedMedForDay('${ds}', ${idx})">✕</button>
          </div>
        `).join("") : `<div style="font-size:11px; color:var(--text-muted);">Не принимались (полезно фиксировать при сильной боли или для врача).</div>`}
      `;
      bar.appendChild(box);
    }
  };

  window.addUnplannedMedForDay = async function (ds) {
    const name = await uiPrompt("Какое лекарство принимала (например: Ибупрофен, Но-шпа):", "", "Незапланированное лекарство");
    if (!name || !name.trim()) return;
    const dose = await uiPrompt("Дозировка и время (например: 400 мг в 14:30, можно пусто):", "", "Детали приёма");
    if (!state.cycle.logs[ds]) state.cycle.logs[ds] = { symptoms: [], note: "", unplannedMeds: [] };
    if (!Array.isArray(state.cycle.logs[ds].unplannedMeds)) state.cycle.logs[ds].unplannedMeds = [];
    state.cycle.logs[ds].unplannedMeds.push({ name: name.trim(), dose: (dose || "").trim(), time: new Date().toTimeString().slice(0, 5) });
    saveState();
    renderCycleCalendar();
  };

  window.removeUnplannedMedForDay = function (ds, idx) {
    if (state.cycle.logs[ds] && Array.isArray(state.cycle.logs[ds].unplannedMeds)) {
      state.cycle.logs[ds].unplannedMeds.splice(idx, 1);
      saveState();
      renderCycleCalendar();
    }
  };




  // ---------- 8. DATE OF BIRTH + MALE/FEMALE BMR FIX + CLOUD HEALTH TEMPLATES ----------
  function calcAgeFromDob(dobStr, fallbackAge) {
    if (!dobStr || !/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return parseInt(fallbackAge, 10) || 26;
    const [y, m, d] = dobStr.split("-").map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
    return Math.max(0, age);
  }

  function syncDobInProfile() {
    const dob = document.getElementById("prof-dob");
    const ageInp = document.getElementById("prof-age");
    if (!dob) return;
    dob.value = (state && state.profile && state.profile.dob) || "";
    dob.onchange = () => {
      if (dob.value && ageInp) {
        ageInp.value = calcAgeFromDob(dob.value, ageInp.value);
      }
    };
  }



  // Fallback embedded health templates (loaded from cloud JSON first, falls back here if offline)
  const FALLBACK_HEALTH_TEMPLATES = {
    version: 1,
    groups: [
      { id: "v_adult", category: "Прививки (18+)", minAge: 18, maxAge: 120, gender: "all", title: "Прививки для взрослых (18+)", prep: "Нацкалендарь РФ (Приказ № 1122н) + платные рекомендации", groups: [
        { title: "Обязательные по ОМС", subitems: ["Дифтерия и столбняк (АДС-М) — каждые 10 лет (24, 34, 44...)", "Грипп — ежегодно осенью", "Корь (до 35 лет, если нет 2 прививок)", "Краснуха (женщинам до 25 лет)", "Гепатит B (до 55 лет, если не прививались)"] },
        { title: "Платные рекомендации врачей", subitems: ["Пневмококк (60+ или хронические болезни)", "Клещевой энцефалит (при выездах на природу)", "Опоясывающий лишай (после 50 лет)", "Антитела IgG к кори и ветрянке"] }
      ]},
      { id: "c_18_34", category: "Чекапы (18–34)", minAge: 18, maxAge: 34, gender: "all", title: "Чекап и диспансеризация (18–34 года)", prep: "Приказ Минздрава № 404н. Профосмотр ежегодно, диспансеризация раз в 3 года.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["Анкета, рост, вес, ИМТ, талия, давление", "Глюкоза и общий холестерин крови", "Флюорография (раз в 2 года)", "Осмотр кожи, щитовидки, лимфоузлов, терапевт", "ЭКГ и глазное давление (при первом визите)", "Антитела к гепатиту С (с 25 лет раз в 10 лет)", "Гинеколог / уролог и репродуктивный скрининг (ежегодно)", "Онкоцитология шейки матки (раз в 3 года) и ВПЧ (с 21 года раз в 5 лет)"] },
        { title: "Что проверить платно", subitems: ["Стоматолог и профгигиена (раз в 6–12 мес.)", "Кровь: ферритин, витамин D, ТТГ", "ВИЧ, сифилис, гепатиты B и C", "УЗИ брюшной полости, почек, щитовидки (раз в 2–3 года)", "УЗИ молочных желез и малого таза (женщинам раз в год)", "Дерматоскопия родинок"] }
      ]},
      { id: "c_35_39", category: "Чекапы (35–39)", minAge: 35, maxAge: 39, gender: "all", title: "Чекап и диспансеризация (35–39 лет)", prep: "Всё из 18–34 + ежегодное ЭКГ и липидограмма.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["Базовый профосмотр + глюкоза, холестерин, флюорография", "ЭКГ в покое — теперь ежегодно", "Гинеколог / уролог и онкоцитология по графику"] },
        { title: "Что проверить платно", subitems: ["Липидограмма (ЛПНП и ЛПВП)", "УЗИ сосудов шеи (БЦА) ближе к 40 годам", "Ферритин, витамин D, ТТГ, УЗИ органов"] }
      ]},
      { id: "c_40_44", category: "Чекапы (40–44)", minAge: 40, maxAge: 44, gender: "all", title: "Ежегодная диспансеризация (40–44 года)", prep: "С 40 лет диспансеризация по ОМС доступна каждый год + 1 оплачиваемый выходной.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["ОАК, глюкоза, холестерин, глазное давление, ЭКГ ежегодно", "Кал на скрытую кровь (раз в 2 года)", "Маммография (женщинам с 40 лет раз в 2 года)"] },
        { title: "Что проверить платно", subitems: ["Гликированный гемоглобин (HbA1c)", "Биохимия крови (АЛТ, АСТ, билирубин, креатинин, мочевая кислота)", "Колоноскопия (обсудить с врачом с 45 лет)"] }
      ]},
      { id: "c_45_64", category: "Чекапы (45–64)", minAge: 45, maxAge: 64, gender: "all", title: "Диспансеризация (45–64 года)", prep: "Ежегодная диспансеризация + ЭГДС в 45 лет.", groups: [
        { title: "По ОМС (бесплатно)", subitems: ["ЭГДС / гастроскопия (однократно в 45 лет)", "ПСА (мужчинам в 45, 50, 55, 60, 64 года)", "УЗИ сосудов шеи при факторах риска", "ОАК, ЭКГ, глазное давление, кал на скрытую кровь, маммография"] },
        { title: "Что проверить платно", subitems: ["УЗИ сердца (ЭхоКГ раз в 2–3 года)", "Денситометрия костей (женщинам в менопаузе)", "Низкодозовая КТ лёгких (для курильщиков)"] }
      ]},
      { id: "c_65_plus", category: "Чекапы (65+)", minAge: 65, maxAge: 120, gender: "all", title: "Диспансеризация (65+ лет)", prep: "Ежегодно: кал на скрытую кровь, скрининг старческой астении, гериатр.", groups: [
        { title: "По ОМС и платно", subitems: ["Кал на скрытую кровь ежегодно", "Анкетирование на астению, память и слух", "Офтальмолог с осмотром глазного дна ежегодно", "Аудиометрия, витамин B12 и фолиевая кислота"] }
      ]},
      { id: "child_all", category: "Детям (0–17 лет)", minAge: 0, maxAge: 17, gender: "all", title: "Детские прививки и профосмотры (0–17 лет)", prep: "Приказы № 1122н и № 514н.", groups: [
        { title: "Прививки по ОМС (0–14 лет)", subitems: ["Роддом: Гепатит B (1), БЦЖ-М (3–7 дн.)", "1–6 мес: Гепатит B, Пневмококк, АКДС, Полиомиелит, ХИБ", "12–20 мес: Корь-краснуха-паротит, ревакцинации", "6–7 и 14 лет: АДС-М, ревакцинация ККП и полиомиелита", "Платно: Ротавирус (до 12 нед.), Менактра, Ветрянка, Гепатит А, ВПЧ (9–13 лет)"] },
        { title: "Профосмотры по ОМС", subitems: ["1 мес: 5 видов УЗИ + специалисты", "1, 3, 6, 7, 10, 15–17 лет: ОАК, ОАМ, профильные врачи, ЭКГ", "Ежегодно 1–17 лет: Манту (до 7) / Диаскинтест (8–17), педиатр, стоматолог"] }
      ]},
      { id: "oms_rights", category: "Памятка ОМС", minAge: 0, maxAge: 120, gender: "all", title: "Права по ОМС и налоговый вычет 13%", prep: "Запись через Госуслуги или номер 122.", groups: [
        { title: "Что положено по закону", subitems: ["Оплачиваемый выходной на диспансеризацию (ст. 185.1 ТК РФ): до 40 лет 1 день раз в 3 года, с 40 лет — ежегодно, предпенсионерам — 2 дня", "Углубленная диспансеризация через 60 дней после COVID-19", "Налоговый вычет 13% за платные анализы, чекапы и вакцины (нужен договор и справка из клиники)"] }
      ]}
    ]
  };

  let cachedHealthTpls = null;
  function normalizeHealthTemplates(rawJson) {
    if (rawJson && Array.isArray(rawJson.packs)) {
      rawJson.groups = rawJson.packs.map((p) => ({
        ...p,
        groups: (p.groups || []).map((g) => ({
          title: g.title,
          subitems: (g.items || g.subitems || []).map((it) =>
            typeof it === "string" ? { name: it } : { ...it, name: it.name || "" }
          )
        }))
      }));
    } else if (rawJson && Array.isArray(rawJson.groups)) {
      rawJson.groups = rawJson.groups.map((p) => ({
        ...p,
        groups: (p.groups || []).map((g) => ({
          title: g.title,
          subitems: (g.subitems || g.items || []).map((it) =>
            typeof it === "string" ? { name: it } : { ...it, name: it.name || "" }
          )
        }))
      }));
    }
    return rawJson;
  }

  async function loadHealthTemplates() {
    if (cachedHealthTpls) return cachedHealthTpls;
    const urls = ["data/health-templates.json", HEALTH_TPL_URL + "?t=" + Date.now()];
    for (const url of urls) {
      try {
        const r = await fetch(url, { cache: "no-store" });
        if (r.ok) {
          const rawJson = await r.json();
          cachedHealthTpls = normalizeHealthTemplates(rawJson);
          return cachedHealthTpls;
        }
      } catch (e) {}
    }
    cachedHealthTpls = normalizeHealthTemplates(FALLBACK_HEALTH_TEMPLATES);
    return cachedHealthTpls;
  }

  function itemMatchesProfile(item, userAge, userGender) {
    const txt = typeof item === "string" ? item : (item && item.name) || "";
    const minA = typeof item === "object" && typeof item.minAge === "number" ? item.minAge : null;
    const maxA = typeof item === "object" && typeof item.maxAge === "number" ? item.maxAge : null;
    const gReq = typeof item === "object" && item.gender ? item.gender : "all";
    if (minA !== null && userAge < minA) return false;
    if (maxA !== null && userAge > maxA) return false;
    if (gReq !== "all" && userGender && userGender !== "other" && gReq !== userGender) return false;
    if (userGender === "male" && /маммограф|гинеколог|шейки матки|молочных жел|краснуха \(женщинам|менопауз/i.test(txt)) return false;
    if (userGender === "female" && /анализ крови на пса|\bпса\b|простат/i.test(txt)) return false;
    return true;
  }

  window.openHealthTemplatesModal = async function () {
    const data = await loadHealthTemplates();
    const hasDob = !!(state.profile && state.profile.dob);
    const userAge = calcAgeFromDob(state.profile?.dob, state.profile?.age);
    const userGender = (state.profile && state.profile.gender) || "other";
    let modal = document.getElementById("modal-health-tpls");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "modal-health-tpls";
      modal.className = "modal-backdrop";
      modal.innerHTML = `<div class="modal-sheet"><div class="modal-title"><span>Шаблоны чекапов и прививок</span><button type="button" class="btn btn-ghost btn-pill" onclick="closeModal('modal-health-tpls')">✕</button></div><div id="htpl-body"></div></div>`;
      document.body.appendChild(modal);
    }
    const renderBody = (onlyMyAge) => {
      const importedIds = new Set((state.doctors || []).filter((d) => d.templateId).map((d) => d.templateId));
      const list = (data.groups || []).filter((g) => {
        if (!onlyMyAge) return true;
        const ageOk = userAge >= g.minAge && userAge <= g.maxAge;
        const genderOk = !g.gender || g.gender === "all" || userGender === "other" || g.gender === userGender;
        return ageOk && genderOk;
      });
      document.getElementById("htpl-body").innerHTML = `
        <div class="pill-row" style="margin-bottom:8px;">
          <button type="button" class="seg-pill ${onlyMyAge ? "active" : ""}" id="htpl-f-my">Под мой возраст (${userAge} лет)</button>
          <button type="button" class="seg-pill ${!onlyMyAge ? "active" : ""}" id="htpl-f-all">Все возрасты</button>
        </div>
        ${!hasDob ? `<div style="font-size:11px; color:var(--text-muted); margin-bottom:8px;">Дата рождения не указана в Профиле — показан подбор на ${userAge} лет.</div>` : ""}
        ${list.map((g) => {
          const added = importedIds.has(g.id);
          return `
            <div class="sub-card" style="margin-bottom:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <div style="min-width:0; flex:1;">
                  <div style="font-weight:700; font-size:13px;">${escapeHtml(g.title)}</div>
                  <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(g.prep || "")}</div>
                </div>
                ${added
                  ? `<button type="button" class="btn btn-danger btn-pill" onclick="removeHealthTemplate('${g.id}')">Убрать</button>`
                  : `<button type="button" class="btn btn-pill" onclick="importHealthTemplate('${g.id}')">Загрузить</button>`}
              </div>
            </div>`;
        }).join("")}
      `;
      document.getElementById("htpl-f-my").onclick = () => renderBody(true);
      document.getElementById("htpl-f-all").onclick = () => renderBody(false);
    };
    window._rerenderHealthTplModal = () => renderBody(true);
    renderBody(true);
    openModal("modal-health-tpls");
  };

  window.importHealthTemplate = async function (tplId) {
    const data = await loadHealthTemplates();
    const tpl = (data.groups || []).find((g) => g.id === tplId);
    if (!tpl) return;
    if ((state.doctors || []).some((d) => d.templateId === tplId)) return;
    const userAge = calcAgeFromDob(state.profile?.dob, state.profile?.age);
    const userGender = (state.profile && state.profile.gender) || "other";
    const filterByAge = userAge >= tpl.minAge && userAge <= tpl.maxAge;
    const groups = (tpl.groups || []).map((gr, gi) => {
      const subitems = (gr.subitems || [])
        .filter((it) => filterByAge ? itemMatchesProfile(it, userAge, userGender) : itemMatchesProfile({ name: typeof it === "string" ? it : it.name, gender: it.gender }, userAge, userGender))
        .map((it, si) => ({ id: Date.now() + gi * 100 + si + 50, name: typeof it === "string" ? it : it.name, pts: 0, done: false }));
      return { id: Date.now() + gi + 10, title: gr.title, subitems };
    }).filter((gr) => gr.subitems.length > 0);

    const doc = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      templateId: tplId,
      name: tpl.title,
      prep: tpl.prep || "",
      groups
    };
    state.doctors.unshift(doc);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон загружен под ваш возраст и пол");
  };

  window.removeHealthTemplate = function (tplId) {
    state.doctors = (state.doctors || []).filter((d) => d.templateId !== tplId);
    saveState();
    renderDoctorsAndMeds();
    if (window._rerenderHealthTplModal) window._rerenderHealthTplModal();
    showToast("Шаблон удалён целиком");
  };


  window.calcAgeFromDob = calcAgeFromDob;
  window.syncDobInProfile = syncDobInProfile;
  window.injectDobInProfile = syncDobInProfile;
})();
