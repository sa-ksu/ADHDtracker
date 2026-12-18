// ==================== 18. COMPASS & PRIORITY FOCUS BIG GOALS (DEADLINE CALENDAR, ADD TASK, FARM PICKER) ====================
function toggleQuestExpand(id) {
  expandedQuests[id] = !expandedQuests[id];
  renderQuests();
}

function formatDeadlineInfo(dl) {
  if (!dl) return "Без жёсткого срока";
  if (/^\d{4}-\d{2}-\d{2}$/.test(dl)) {
    const rem = diffDaysStr(todayStr(), dl);
    if (rem > 0) return `Дедлайн: ${dl} (осталось ${rem} дн.)`;
    if (rem === 0) return `Дедлайн: сегодня (${dl})`;
    return `Дедлайн: ${dl} (просрочено на ${Math.abs(rem)} дн.)`;
  }
  return `Срок: ${dl}`;
}

function renderQuests() {
  // Priority goal always rises to the top!
  const sorted = [...state.quests].sort((a, b) => (b.focus ? 1 : 0) - (a.focus ? 1 : 0));
  document.getElementById("quests-list").innerHTML = sorted.map(q => {
    const pct = Math.min(100, Math.round((q.cur / Math.max(1, q.target)) * 100));
    const isExp = !!expandedQuests[q.id];
    const linkedNames = (q.linkedHabits || []).map(hid => state.habits.find(h => h.id === hid)?.name).filter(Boolean);
    const dlText = formatDeadlineInfo(q.deadline || q.horizon);
    return `
      <div class="sub-card ${q.focus ? 'quest-priority-card' : ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <div style="min-width:0; flex:1; cursor:pointer;" onclick="toggleQuestExpand(${q.id})">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <strong style="font-size:13.5px;">${isExp ? "▾ " : "▸ "}${escapeHtml(q.title)}</strong>
            </div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${escapeHtml(dlText)} · Награда: ${escapeHtml(q.reward)}</div>
          </div>
          <div style="display:flex; gap:5px; align-items:center;">
            <button type="button" class="quest-flag-btn ${q.focus ? "active" : ""}" onclick="setFocusQuest(${q.id})" title="Отметить флажком" aria-label="Отметить флажком">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="${q.focus ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
            </button>
            <button type="button" class="mini-icon" onclick="openQuestModal(${q.id})">✎</button>
          </div>
        </div>
        <div class="bar-track" style="margin-top:8px;"><div class="bar-fill" style="width:${pct}%;"></div></div>
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:11px; color:var(--text-muted);">
          <span>Прогресс: ${q.cur} / ${q.target} (${pct}%)</span>
          <div style="display:flex; gap:6px;">
            <button class="mini-icon" onclick="stepQuest(${q.id},-1)">−</button>
            <button class="mini-icon" onclick="stepQuest(${q.id},1)">+</button>
          </div>
        </div>
        ${isExp ? `
          <div style="margin-top:10px; padding-top:8px; border-top:1px dashed var(--border-color); font-size:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <span style="font-weight:700; color:var(--accent-soft);">Задачи для достижения цели:</span>
              <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="addStepToQuest(${q.id})">+ Задача</button>
            </div>
            ${(q.steps && q.steps.length) ? q.steps.map((st, idx) => {
              const txt = typeof st === "string" ? st : st.text;
              const done = typeof st === "object" && st.done;
              return `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 0; border-bottom:1px solid var(--border-color);">
                <div style="display:flex; align-items:center; gap:7px; flex:1; cursor:pointer;" onclick="toggleQuestRoadmapStep(${q.id}, ${idx})">
                  <div class="chk ${done ? 'done' : ''}" style="width:17px; height:17px; font-size:11px;">${done ? '✓' : ''}</div>
                  <span style="${done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(txt)}</span>
                </div>
                <div style="display:flex; gap:4px;">
                  <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="pushQuestStepToToday(${q.id}, ${idx})">В план</button>
                  <button class="mini-icon" style="width:21px; height:21px; font-size:10px;" onclick="deleteQuestStep(${q.id}, ${idx})">✕</button>
                </div>
              </div>`;
            }).join("") : `<div style="font-size:11px; color:var(--text-muted);">Пока нет шагов. Нажми «+ Задача» выше.</div>`}
            ${linkedNames.length ? `<div style="font-size:11px; color:var(--text-muted); margin-top:7px;">Привязано из фарма: ${escapeHtml(linkedNames.join(", "))}</div>` : ""}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

async function addStepToQuest(qId) {
  const q = state.quests.find(x => x.id === qId);
  if (!q) return;
  const txt = await uiPrompt("Новая задача для достижения цели:");
  if (!txt || !txt.trim()) return;
  if (!q.steps) q.steps = [];
  q.steps.push({ text: txt.trim(), done: false });
  expandedQuests[qId] = true;
  saveState(); renderQuests();
}

function deleteQuestStep(qId, sIdx) {
  const q = state.quests.find(x => x.id === qId);
  if (!q || !q.steps) return;
  q.steps.splice(sIdx, 1);
  saveState(); renderQuests();
}

function pushQuestStepToToday(qId, sIdx) {
  const q = state.quests.find(x => x.id === qId);
  if (!q || !q.steps || !q.steps[sIdx]) return;
  const st = q.steps[sIdx];
  const txt = typeof st === "string" ? st : st.text;
  openTaskModal(null, `${q.title}: ${txt}`, 5);
}

function toggleQuestRoadmapStep(qId, sIdx) {
  const q = state.quests.find(x => x.id === qId);
  if (!q || !q.steps || q.steps[sIdx] === undefined) return;
  const cur = q.steps[sIdx];
  const obj = typeof cur === "string" ? { text: cur, done: false } : cur;
  obj.done = !obj.done;
  q.steps[sIdx] = obj;
  if (obj.done) q.cur = Math.min(q.target, q.cur + 1);
  else q.cur = Math.max(0, q.cur - 1);
  saveState(); renderQuests(); renderToday();
}

function setFocusQuest(id) {
  const target = state.quests.find(q => q.id === id);
  const wasFocused = !!(target && target.focus);
  state.quests.forEach(q => { q.focus = false; });
  if (target && !wasFocused) target.focus = true;
  saveState(); renderQuests(); renderToday();
}
function stepQuest(id, delta) {
  const q = state.quests.find(x => x.id === id);
  if (q) { q.cur = Math.max(0, Math.min(q.target, q.cur + delta)); saveState(); renderQuests(); renderToday(); }
}

let questModalLinkedDraft = [];
function openQuestModal(editId = null) {
  document.getElementById("q-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-quest");
  document.getElementById("q-habit-filter").value = "";
  if (editId) {
    const q = state.quests.find(x => x.id === editId);
    if (!q) return;
    document.getElementById("q-modal-title").textContent = "Редактировать цель";
    document.getElementById("q-title").value = q.title;
    document.getElementById("q-deadline").value = /^\d{4}-\d{2}-\d{2}$/.test(q.deadline || "") ? q.deadline : "";
    document.getElementById("q-target").value = q.target;
    document.getElementById("q-reward").value = q.reward;
    document.getElementById("q-steps-text").value = (q.steps || []).map(s => typeof s === "string" ? s : s.text).join("\n");
    questModalLinkedDraft = [...(q.linkedHabits || [])];
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("q-modal-title").textContent = "Новая большая цель";
    document.getElementById("q-title").value = "";
    document.getElementById("q-deadline").value = addDaysToStr(todayStr(), 30);
    document.getElementById("q-target").value = 15;
    document.getElementById("q-reward").value = "";
    document.getElementById("q-steps-text").value = "";
    questModalLinkedDraft = [];
    delBtn.style.display = "none";
  }
  filterQuestHabitChecklist();
  openModal("modal-quest");
}

function toggleQuestHabitDraft(hid, checked) {
  if (checked && !questModalLinkedDraft.includes(hid)) questModalLinkedDraft.push(hid);
  else if (!checked) questModalLinkedDraft = questModalLinkedDraft.filter(x => x !== hid);
}

function filterQuestHabitChecklist() {
  const q = (document.getElementById("q-habit-filter").value || "").trim().toLowerCase();
  const earnHabits = state.habits.filter(h => h.type === "earn" && (!q || h.name.toLowerCase().includes(q) || h.cat.toLowerCase().includes(q)));
  document.getElementById("q-linked-checklist").innerHTML = earnHabits.map(h => `
    <label style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 2px; border-bottom:1px solid var(--border-color); font-size:12px; cursor:pointer;">
      <div style="display:flex; align-items:center; gap:8px;">
        <input type="checkbox" ${questModalLinkedDraft.includes(h.id) ? "checked" : ""} onchange="toggleQuestHabitDraft(${h.id}, this.checked)">
        <span>${escapeHtml(h.name)}</span>
      </div>
      <span style="font-size:10.5px; color:var(--text-muted);">+${h.pts} б.</span>
    </label>
  `).join("");
}

function saveQuest() {
  const editId = document.getElementById("q-edit-id").value;
  const title = document.getElementById("q-title").value.trim();
  if (!title) return;
  const deadline = document.getElementById("q-deadline").value || "";
  const target = parseInt(document.getElementById("q-target").value) || 10;
  const reward = document.getElementById("q-reward").value.trim() || "Личная победа";
  const rawLines = document.getElementById("q-steps-text").value.split("\n").map(s => s.trim()).filter(Boolean);
  const linkedHabits = [...questModalLinkedDraft];

  if (editId) {
    const q = state.quests.find(x => String(x.id) === String(editId));
    if (q) {
      const oldMap = new Map((q.steps || []).map(s => [typeof s === "string" ? s : s.text, typeof s === "object" && s.done]));
      const steps = rawLines.map(txt => ({ text: txt, done: !!oldMap.get(txt) }));
      Object.assign(q, { title, deadline, target, reward, steps, linkedHabits });
    }
  } else {
    const steps = rawLines.map(txt => ({ text: txt, done: false }));
    state.quests.push({ id: Date.now(), title, deadline, cur: 0, target, reward, focus: state.quests.length === 0, steps, linkedHabits, linkedDoctors: [] });
  }
  saveState(); closeModal("modal-quest"); renderQuests(); renderToday();
}

function deleteQuest() {
  const editId = document.getElementById("q-edit-id").value;
  state.quests = state.quests.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-quest"); renderQuests(); renderToday();
}

function renderCompass() {
  document.getElementById("compass-sections").innerHTML = state.orientirs.map(sec => `
    <div class="sub-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <strong style="color:var(--accent-soft); font-size:13px;">${escapeHtml(sec.title)}</strong>
        <div style="display:flex; gap:4px;">
          <button class="mini-icon" onclick="renameOrientirBlock('${sec.id}')">✎</button>
          <button class="mini-icon" onclick="deleteOrientirBlock('${sec.id}')">✕</button>
        </div>
      </div>
      ${sec.items.map((it, idx) => `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; padding:4px 0; font-size:12.5px; border-bottom:1px solid var(--border-color);">
          <span style="flex:1;">• ${escapeHtml(it)}</span>
          <div style="display:flex; gap:4px;">
            <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="editCompassItem('${sec.id}',${idx})">✎</button>
            <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteCompassItem('${sec.id}',${idx})">✕</button>
          </div>
        </div>
      `).join("")}
    </div>
  `).join("");
  document.getElementById("ci-sec").innerHTML = state.orientirs.map(s => `<option value="${s.id}">${escapeHtml(s.title)}</option>`).join("");
}

async function addOrientirBlock() {
  const title = await uiPrompt("Название нового блока ориентиров:");
  if (!title || !title.trim()) return;
  state.orientirs.push({ id: "o" + Date.now(), title: title.trim(), items: [] });
  saveState(); renderCompass();
}

async function renameOrientirBlock(secId) {
  const sec = state.orientirs.find(s => s.id === secId);
  if (!sec) return;
  const nn = await uiPrompt("Новое название блока:", sec.title);
  if (nn && nn.trim()) { sec.title = nn.trim(); saveState(); renderCompass(); }
}

async function deleteOrientirBlock(secId) {
  if (!await uiConfirm("Удалить этот блок ориентиров?")) return;
  state.orientirs = state.orientirs.filter(s => s.id !== secId);
  saveState(); renderCompass();
}

function addCompassItem() {
  const secId = document.getElementById("ci-sec").value;
  const txt = document.getElementById("ci-text").value.trim();
  if (!txt) return;
  const sec = state.orientirs.find(s => s.id === secId);
  if (sec) sec.items.push(txt);
  document.getElementById("ci-text").value = "";
  saveState(); closeModal("modal-compass-item"); renderCompass();
}

async function editCompassItem(secId, idx) {
  const sec = state.orientirs.find(s => s.id === secId);
  if (!sec) return;
  const nt = await uiPrompt("Изменить пункт:", sec.items[idx]);
  if (nt && nt.trim()) { sec.items[idx] = nt.trim(); saveState(); renderCompass(); }
}

function deleteCompassItem(secId, idx) {
  const sec = state.orientirs.find(s => s.id === secId);
  if (sec) { sec.items.splice(idx, 1); saveState(); renderCompass(); }
}

// --- Пакетный ввод пунктов в Ориентирах ---
(function() {
  // ---------- 6. ORIENTIRS BATCH LIST INPUT ----------
  function upgradeOrientirModal() {
    const inp = document.getElementById("ci-text");
    if (!inp || inp.tagName === "TEXTAREA") return;
    const ta = document.createElement("textarea");
    ta.id = "ci-text";
    ta.className = "textarea";
    ta.style.minHeight = "120px";
    ta.placeholder = "Введи один пункт или вставь сразу весь список (каждый пункт с новой строки)...";
    inp.replaceWith(ta);
  }

  window.addCompassItem = function () {
    const secId = document.getElementById("ci-sec")?.value;
    const raw = (document.getElementById("ci-text")?.value || "").trim();
    if (!raw) return;
    const lines = raw.split(/\r?\n/).map((s) => s.replace(/^[\s•\-*—\d.)]+/, "").trim()).filter(Boolean);
    const sec = (state.orientirs || []).find((s) => s.id === secId);
    if (sec && lines.length) {
      sec.items.push(...lines);
      document.getElementById("ci-text").value = "";
      saveState();
      closeModal("modal-compass-item");
      renderCompass();
      showToast(lines.length > 1 ? `Добавлено пунктов: ${lines.length}` : "Ориентир добавлен");
    }
  };

  window.upgradeOrientirModal = upgradeOrientirModal;
})();
