// ==================== 17. FINANCE (LIVE WALLET 1500 ₽, SHIFT-BASED WEEKLY & BONUS FORECAST CALENDAR, WISHLISTS, CATEGORIES) ====================
function shiftFinMonth(delta) {
  finViewDate = new Date(finViewDate.getFullYear(), finViewDate.getMonth() + delta, 1);
  const y = finViewDate.getFullYear(), m = finViewDate.getMonth();
  selectedFinCalDay = `${y}-${String(m + 1).padStart(2, "0")}-01`;
  renderFinance();
}

function getLiveWalletBalance() {
  let incAll = 0, expAll = 0, invAll = 0;
  (state.transactions || []).forEach(t => {
    if (t.type === "income") incAll += t.amount;
    else if (t.type === "expense") expAll += t.amount;
    else if (t.type === "transfer") invAll += t.amount;
  });
  const initBal = (typeof state.initialBalance === "number") ? state.initialBalance : 0;
  return initBal + incAll - expAll - invAll;
}

function buildMonthForecastTimeline(year, monthIdx) {
  const sc = state.salaryConfig || { shiftBaseRate: 1500, dayRate: 1650, weekPayDow: 5, bonusPayDay: 5 };
  const shiftBase = parseFloat(sc.shiftBaseRate) || 0;
  const shiftBonus = parseFloat(sc.dayRate) || 0;
  const weekPayDow = sc.weekPayDow !== undefined ? parseInt(sc.weekPayDow, 10) : 5;
  const bonusPayDay = Math.min(28, Math.max(1, parseInt(sc.bonusPayDay, 10) || 5));

  const shifts = Array.isArray(state.workShifts) ? state.workShifts : [];
  const shiftSet = new Set(shifts);
  const prefix = `${year}-${String(monthIdx + 1).padStart(2, "0")}-`;
  const daysInM = new Date(year, monthIdx + 1, 0).getDate();

  // Prev month shifts -> bonus payout on bonusPayDay of this month
  const prevM = monthIdx === 0 ? 11 : monthIdx - 1;
  const prevY = monthIdx === 0 ? year - 1 : year;
  const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, "0")}-`;
  const prevMonthShifts = shifts.filter(ds => ds.startsWith(prevPrefix));
  const incomingPrevBonus = prevMonthShifts.length * shiftBonus;

  // Current month shifts -> next month bonus
  const curMonthShifts = shifts.filter(ds => ds.startsWith(prefix));
  const nextMonthBonus = curMonthShifts.length * shiftBonus;
  const nextM = monthIdx === 11 ? 0 : monthIdx + 1;
  const nextY = monthIdx === 11 ? year + 1 : year;
  const nextBonusDate = `${nextY}-${String(nextM + 1).padStart(2, "0")}-${String(bonusPayDay).padStart(2, "0")}`;

  // Calculate weekly paydays strictly from shifts in each 7-day pay cycle ending on weekPayDow
  const dayEvents = {};
  for (let d = 1; d <= daysInM; d++) {
    const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    dayEvents[ds] = { isShift: shiftSet.has(ds), autoItems: [], manualItems: [], inc: 0, exp: 0, endBal: 0 };

    if (d === bonusPayDay && incomingPrevBonus > 0) {
      dayEvents[ds].autoItems.push({
        kind: "prev_bonus",
        title: `Премия за прошл. мес. (${prevMonthShifts.length} смен × ${shiftBonus} ₽)`,
        amount: incomingPrevBonus,
        type: "income"
      });
      dayEvents[ds].inc += incomingPrevBonus;
    }

    const dtObj = new Date(year, monthIdx, d);
    if (dtObj.getDay() === weekPayDow) {
      let weekShiftsCnt = 0;
      for (let back = 0; back < 7; back++) {
        const chkDs = addDaysToStr(ds, -back);
        if (shiftSet.has(chkDs)) weekShiftsCnt++;
      }
      const weekPayAmt = weekShiftsCnt * shiftBase;
      if (weekPayAmt > 0) {
        dayEvents[ds].autoItems.push({
          kind: "week_pay",
          title: `Ставка за неделю (${weekShiftsCnt} смен × ${shiftBase} ₽)`,
          amount: weekPayAmt,
          type: "income"
        });
        dayEvents[ds].inc += weekPayAmt;
      }
    }
  }

  // Attach manual forecast items for this month
  (state.finForecast || []).forEach(item => {
    if (item.committed) return;
    const ds = item.date || todayStr();
    if (!dayEvents[ds]) return;
    dayEvents[ds].manualItems.push(item);
    if (item.type === "income") dayEvents[ds].inc += (parseFloat(item.amount) || 0);
    else dayEvents[ds].exp += (parseFloat(item.amount) || 0);
  });

  // Walk day by day from current live wallet balance (carrying forward intermediate months if viewing future)
  let startBal = getLiveWalletBalance();
  const nowDt = new Date();
  const curY = nowDt.getFullYear(), curM = nowDt.getMonth();
  if (year > curY || (year === curY && monthIdx > curM)) {
    let walkY = curY, walkM = curM;
    while (walkY < year || (walkY === year && walkM < monthIdx)) {
      const prevTl = buildMonthForecastTimelineSingle(walkY, walkM, startBal);
      startBal = prevTl.endMonthBal;
      walkM++;
      if (walkM > 11) { walkM = 0; walkY++; }
    }
  }
  return buildMonthForecastTimelineSingle(year, monthIdx, startBal);
}

function buildMonthForecastTimelineSingle(year, monthIdx, startBal) {
  const sc = state.salaryConfig || { shiftBaseRate: 1500, dayRate: 1650, weekPayDow: 5, bonusPayDay: 5 };
  const shiftBase = parseFloat(sc.shiftBaseRate) || 0;
  const shiftBonus = parseFloat(sc.dayRate) || 0;
  const weekPayDow = sc.weekPayDow !== undefined ? parseInt(sc.weekPayDow, 10) : 5;
  const bonusPayDay = Math.min(28, Math.max(1, parseInt(sc.bonusPayDay, 10) || 5));

  const shifts = Array.isArray(state.workShifts) ? state.workShifts : [];
  const shiftSet = new Set(shifts);
  const prefix = `${year}-${String(monthIdx + 1).padStart(2, "0")}-`;
  const daysInM = new Date(year, monthIdx + 1, 0).getDate();

  const prevM = monthIdx === 0 ? 11 : monthIdx - 1;
  const prevY = monthIdx === 0 ? year - 1 : year;
  const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, "0")}-`;
  const prevMonthShifts = shifts.filter(ds => ds.startsWith(prevPrefix));
  const incomingPrevBonus = prevMonthShifts.length * shiftBonus;

  const curMonthShifts = shifts.filter(ds => ds.startsWith(prefix));
  const nextMonthBonus = curMonthShifts.length * shiftBonus;
  const nextM = monthIdx === 11 ? 0 : monthIdx + 1;
  const nextY = monthIdx === 11 ? year + 1 : year;
  const nextBonusDate = `${nextY}-${String(nextM + 1).padStart(2, "0")}-${String(bonusPayDay).padStart(2, "0")}`;

  const dayEvents = {};
  for (let d = 1; d <= daysInM; d++) {
    const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    dayEvents[ds] = { isShift: shiftSet.has(ds), autoItems: [], manualItems: [], inc: 0, exp: 0, endBal: 0 };

    if (d === bonusPayDay && incomingPrevBonus > 0) {
      dayEvents[ds].autoItems.push({
        kind: "prev_bonus",
        title: `Премия за прошл. мес. (${prevMonthShifts.length} смен × ${shiftBonus} ₽)`,
        amount: incomingPrevBonus,
        type: "income"
      });
      dayEvents[ds].inc += incomingPrevBonus;
    }

    const dtObj = new Date(year, monthIdx, d);
    if (dtObj.getDay() === weekPayDow) {
      let weekShiftsCnt = 0;
      for (let back = 0; back < 7; back++) {
        const chkDs = addDaysToStr(ds, -back);
        if (shiftSet.has(chkDs)) weekShiftsCnt++;
      }
      const weekPayAmt = weekShiftsCnt * shiftBase;
      if (weekPayAmt > 0) {
        dayEvents[ds].autoItems.push({
          kind: "week_pay",
          title: `Ставка за неделю (${weekShiftsCnt} смен × ${shiftBase} ₽)`,
          amount: weekPayAmt,
          type: "income"
        });
        dayEvents[ds].inc += weekPayAmt;
      }
    }
  }

  (state.finForecast || []).forEach(item => {
    if (item.committed) return;
    const ds = item.date || todayStr();
    if (!dayEvents[ds]) return;
    dayEvents[ds].manualItems.push(item);
    if (item.type === "income") dayEvents[ds].inc += (parseFloat(item.amount) || 0);
    else dayEvents[ds].exp += (parseFloat(item.amount) || 0);
  });

  let running = startBal;
  let totalPlannedInc = 0, totalPlannedExp = 0;
  for (let d = 1; d <= daysInM; d++) {
    const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    running += dayEvents[ds].inc - dayEvents[ds].exp;
    dayEvents[ds].endBal = running;
    totalPlannedInc += dayEvents[ds].inc;
    totalPlannedExp += dayEvents[ds].exp;
  }

  return {
    dayEvents,
    startBal,
    endMonthBal: running,
    totalPlannedInc,
    totalPlannedExp,
    curShiftCount: curMonthShifts.length,
    nextMonthBonus,
    nextBonusDate,
    prevShiftCount: prevMonthShifts.length,
    incomingPrevBonus
  };
}

function renderFinance() {
  const months = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  const y = finViewDate.getFullYear(), m = finViewDate.getMonth();
  const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
  const mLabel = `${months[m]} ${y}`;
  document.getElementById("fin-month-label").textContent = mLabel;
  const topMLab = document.getElementById("fin-top-month-label");
  if (topMLab) topMLab.textContent = mLabel;
  const fcMLab = document.getElementById("fin-fc-month-label");
  if (fcMLab) fcMLab.textContent = `${months[m].slice(0,3)} ${y}`;

  let invAll = 0;
  state.transactions.forEach(t => {
    if (t.type === "transfer") invAll += t.amount;
    else if (t.type === "expense" && (t.cat === "Сбережения" || t.cat === "Инвестиции")) invAll += t.amount;
  });
  const bal = getLiveWalletBalance();

  const monthIncTx = state.transactions.filter(t => t.date.startsWith(prefix) && t.type === "income");
  const monthExpTx = state.transactions.filter(t => t.date.startsWith(prefix) && t.type === "expense");
  const monthInvTx = state.transactions.filter(t => t.date.startsWith(prefix) && (t.type === "transfer" || t.cat === "Сбережения"));
  const totalMonthInc = monthIncTx.reduce((s, t) => s + t.amount, 0);
  const totalMonthExp = monthExpTx.reduce((s, t) => s + t.amount, 0);
  const totalMonthInv = monthInvTx.reduce((s, t) => s + t.amount, 0);

  const plansTotalSaved = (state.finPlans || []).reduce((s, p) => s + (parseFloat(p.saved) || 0), 0);
  const totalSavingsDisplay = invAll + plansTotalSaved;

  document.getElementById("fin-balance").textContent = `${bal.toLocaleString("ru-RU")} ₽`;
  document.getElementById("fin-inc").textContent = `+${totalMonthInc.toLocaleString("ru-RU")} ₽`;
  document.getElementById("fin-exp").textContent = `−${totalMonthExp.toLocaleString("ru-RU")} ₽`;
  document.getElementById("fin-invested").textContent = `${totalSavingsDisplay.toLocaleString("ru-RU")} ₽`;
  document.getElementById("savings-progress-txt").textContent = `${state.savingsBank} / 1000 ₽`;

  const expLim = state.finGoals.monthlyExpenseLimit || 15000;
  const invGoal = state.finGoals.monthlyInvestGoal || 10000;
  const expPct = Math.min(100, Math.round((totalMonthExp / Math.max(1, expLim)) * 100));
  const invPct = Math.min(100, Math.round((totalMonthInv / Math.max(1, invGoal)) * 100));

  document.getElementById("fin-exp-goal-pct").textContent = expPct + "%";
  document.getElementById("fin-exp-goal-bar").style.width = expPct + "%";
  document.getElementById("fin-exp-goal-bar").style.background = totalMonthExp > expLim ? "var(--danger)" : "linear-gradient(90deg,var(--accent-btn),var(--accent-main))";
  document.getElementById("fin-exp-goal-txt").textContent = `${totalMonthExp} / ${expLim} ₽`;

  document.getElementById("fin-inv-goal-pct").textContent = invPct + "%";
  document.getElementById("fin-inv-goal-bar").style.width = invPct + "%";
  document.getElementById("fin-inv-goal-txt").textContent = `${totalMonthInv} / ${invGoal} ₽`;

  // Render Forecast Calendar
  const tl = buildMonthForecastTimeline(y, m);
  document.getElementById("fin-forecast-summary").innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
      <span style="color:var(--text-muted);">Смен в этом мес.: <strong>${tl.curShiftCount} дн.</strong> · Премия ${tl.nextBonusDate.slice(5)}:</span>
      <strong style="color:var(--success);">+${tl.nextMonthBonus.toLocaleString("ru-RU")} ₽</strong>
    </div>
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <span style="color:var(--text-muted);">План за мес.: <span style="color:var(--success);">+${tl.totalPlannedInc.toLocaleString("ru-RU")}</span> / <span style="color:var(--danger);">−${tl.totalPlannedExp.toLocaleString("ru-RU")}</span></span>
      <span style="color:var(--accent-soft); font-weight:800;">К концу: ${tl.endMonthBal.toLocaleString("ru-RU")} ₽</span>
    </div>
  `;

  if (!selectedFinCalDay || !selectedFinCalDay.startsWith(prefix)) {
    selectedFinCalDay = todayStr().startsWith(prefix) ? todayStr() : `${prefix}-01`;
  }

  const firstDay = new Date(y, m, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInM = new Date(y, m + 1, 0).getDate();
  let calHtml = "";
  for (let i = 0; i < offset; i++) calHtml += `<div></div>`;
  for (let d = 1; d <= daysInM; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const ev = tl.dayEvents[ds];
    const cls = [
      "fin-cal-cell",
      selectedFinCalDay === ds ? "selected-day" : "",
      ev.isShift ? "is-shift" : "",
      ev.inc > 0 ? "has-inc" : "",
      ev.exp > 0 ? "has-exp" : "",
      ev.endBal < 0 ? "neg-bal" : ""
    ].filter(Boolean).join(" ");
    const shortBal = Math.abs(ev.endBal) >= 1000 ? `${Math.round(ev.endBal / 100) / 10}к` : `${Math.round(ev.endBal)}`;
    calHtml += `
      <div class="${cls}" onclick="selectFinCalDay('${ds}')">
        <span class="fin-cal-d">${d}${ev.isShift ? "" : ""}</span>
        <span class="fin-cal-bal" style="color:${ev.endBal < 0 ? 'var(--danger)' : 'var(--text-muted)'};">${shortBal}</span>
      </div>
    `;
  }
  document.getElementById("fin-forecast-calendar").innerHTML = calHtml;
  renderFinCalDayDetail(selectedFinCalDay, tl);

  const fItemsBox = document.getElementById("fin-forecast-items");
  const allForecastSorted = [...(state.finForecast || [])].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  if (!allForecastSorted.length) {
    fItemsBox.innerHTML = `<div style="font-size:11.5px; color:var(--text-muted); text-align:center; padding:6px 0;">Нажми на любую дату в календаре выше, чтобы отметить смену, покупку из вишлиста или плановый доход.</div>`;
  } else {
    fItemsBox.innerHTML = allForecastSorted.map(item => {
      const sign = item.type === "income" ? "+" : "−";
      const clr = item.type === "income" ? "var(--success)" : item.type === "goal" ? "var(--info)" : "var(--danger)";
      const typeTag = item.type === "income" ? "Доход" : item.type === "goal" ? "Фин-цель" : "Покупка/трата";
      return `
        <div class="sub-card" style="padding:9px 10px; ${item.committed ? 'opacity:0.55;' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; font-size:12.5px; ${item.committed ? 'text-decoration:line-through;' : ''}">${escapeHtml(item.title)}</div>
              <div style="font-size:10.5px; color:var(--text-muted); margin-top:2px;">
                <span class="tag-pill">${typeTag}</span>
                <span class="tag-pill">${escapeHtml(item.date || todayStr())}</span>
                ${item.cat ? `<span>· ${escapeHtml(item.cat)}</span>` : ""}
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:4px;">
              <strong style="font-size:12.5px; color:${clr}; margin-right:2px;">${sign}${item.amount} ₽</strong>
              ${!item.committed ? `<button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:10px;" onclick="commitForecastItem(${item.id})" title="Записать в реальные операции">В факт ✓</button>` : `<span class="tag-pill tag-green">Проведено</span>`}
              <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="openForecastItemModal(${item.id})">✎</button>
              <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="deleteForecastItem(${item.id})">✕</button>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  renderWishlists();

  const byCat = {};
  monthExpTx.forEach(t => { byCat[t.cat] = (byCat[t.cat] || 0) + t.amount; });
  const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  document.getElementById("fin-chart-bars").innerHTML = sortedCats.length ? sortedCats.map(([cat, sum]) => {
    const pct = totalMonthExp ? Math.round((sum / totalMonthExp) * 100) : 0;
    return `<div style="margin-bottom:8px;">
      <div style="display:flex; justify-content:space-between; font-size:12px;"><span>${escapeHtml(cat)}</span><span>${sum.toLocaleString("ru-RU")} ₽ (${pct}%)</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
    </div>`;
  }).join("") : `<div style="font-size:12px; color:var(--text-muted);">За этот месяц расходов нет.</div>`;

  const fpBox = document.getElementById("finplans-list");
  if (!state.finPlans.length) {
    fpBox.innerHTML = `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px;">Копилок пока нет — нажми «+ Копилка» или отправь желание из вишлиста.</div>`;
  } else {
    fpBox.innerHTML = state.finPlans.map(p => {
      const pct = Math.min(100, Math.round((p.saved / Math.max(1, p.target)) * 100));
      return `
        <div class="sub-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="font-size:13px;">${escapeHtml(p.name)}</strong>
            <div style="display:flex; gap:5px; align-items:center;">
              <span style="font-size:11px; color:var(--accent-soft);">${p.saved} / ${p.target} ₽</span>
              <button class="btn btn-ghost btn-pill" style="padding:3px 8px; font-size:11px;" onclick="topUpFinPlan(${p.id})">+ ₽</button>
              <button class="mini-icon" onclick="openFinPlanModal(${p.id})">✎</button>
            </div>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
          ${p.note ? `<div style="font-size:11px; color:var(--text-muted);">${escapeHtml(p.note)}</div>` : ""}
        </div>
      `;
    }).join("");
  }
  const chartBox = document.getElementById("fin-chart-bars");
  if (chartBox) {
    const y = finViewDate.getFullYear(), m = finViewDate.getMonth();
    const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
    const monthExp = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const monthInv = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && (t.type === "transfer" || t.cat === "Сбережения" || t.cat === "Инвестиции")).reduce((s, t) => s + t.amount, 0);
    const monthInc = (state.transactions || []).filter(t => t.date && t.date.startsWith(prefix) && t.type === "income").reduce((s, t) => s + t.amount, 0);
    const invPct = monthInc > 0 ? Math.min(100, Math.round((monthInv / monthInc) * 100)) : (monthInv > 0 ? 100 : 0);

    const savingsBlock = `
      <div style="margin-top:12px; padding-top:10px; border-top:1px dashed var(--border-color);">
        <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700; color:var(--info); cursor:pointer;" onclick="openFinTypeHistory('invest')">
          <span>Сбережения за месяц ▸</span>
          <span>${monthInv.toLocaleString("ru-RU")} ₽${monthInc > 0 ? ` (${invPct}% от дохода)` : ""}</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${invPct}%; background:var(--info);"></div></div>
        <div style="display:flex; justify-content:space-between; font-size:11px; color:var(--text-muted); margin-top:4px;">
          <span>Доходы: +${monthInc.toLocaleString("ru-RU")} ₽</span>
          <span>Расходы: −${monthExp.toLocaleString("ru-RU")} ₽</span>
        </div>
        <button class="btn btn-ghost btn-sm" style="width:100%; margin-top:10px;" onclick="openFinTypeHistory('all')">Общая история (доходы, расходы, сбережения)</button>
      </div>`;
    chartBox.insertAdjacentHTML("beforeend", savingsBlock);
    if (typeof curSym === "function" && curSym() !== "₽") {
      chartBox.innerHTML = chartBox.innerHTML.replace(/₽/g, curSym());
    }
  }
  if (typeof window.scrubPointsUI === "function") window.scrubPointsUI();
}

function selectFinCalDay(ds) {
  selectedFinCalDay = ds;
  renderFinance();
}

function renderFinCalDayDetail(ds, tl) {
  const box = document.getElementById("fin-cal-day-detail");
  if (!box) return;
  const ev = tl.dayEvents[ds] || { isShift: false, autoItems: [], manualItems: [], endBal: tl.startBal };
  const rows = [];
  ev.autoItems.forEach(a => {
    rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; padding:3px 0; border-bottom:1px solid var(--border-color);">
      <span>${escapeHtml(a.title)}</span>
      <div style="display:flex; gap:5px; align-items:center;">
        <strong style="color:var(--success);">+${a.amount.toLocaleString("ru-RU")} ₽</strong>
        <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="commitAutoShiftPayout(${a.amount}, '${escapeAttr(a.title)}', '${ds}')">В факт ✓</button>
      </div>
    </div>`);
  });
  ev.manualItems.forEach(m => {
    const sign = m.type === "income" ? "+" : "−";
    const clr = m.type === "income" ? "var(--success)" : "var(--danger)";
    rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; padding:3px 0; border-bottom:1px solid var(--border-color);">
      <span>${escapeHtml(m.title)}</span>
      <div style="display:flex; gap:4px; align-items:center;">
        <strong style="color:${clr};">${sign}${m.amount.toLocaleString("ru-RU")} ₽</strong>
        <button class="btn btn-ghost btn-pill" style="padding:2px 7px; font-size:10px;" onclick="commitForecastItem(${m.id})">В факт ✓</button>
        <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="openForecastItemModal(${m.id})">✎</button>
        <button class="mini-icon" style="width:22px; height:22px; font-size:10px;" onclick="deleteForecastItem(${m.id})">✕</button>
      </div>
    </div>`);
  });

  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; gap:6px; flex-wrap:wrap;">
      <strong>${ds} ${ev.isShift ? "·  Рабочая смена" : ""}</strong>
      <span>Остаток к вечеру: <strong style="color:${ev.endBal < 0 ? 'var(--danger)' : 'var(--accent-soft)'};">${ev.endBal.toLocaleString("ru-RU")} ₽</strong></span>
    </div>
    ${rows.length ? rows.join("") : `<div style="color:var(--text-muted); font-size:11.5px;">На эту дату нет плановых выплат или покупок.</div>`}
    <div style="display:flex; justify-content:space-between; gap:6px; margin-top:7px;">
      <button class="btn btn-ghost btn-pill" onclick="toggleWorkShift('${ds}')">${ev.isShift ? "Убрать смену" : " Отметить смену"}</button>
      <button class="btn btn-pill" onclick="openForecastItemModal(null, '${ds}')">+ План на ${ds.slice(5)}</button>
    </div>
  `;
}

function openFinGoalsModal() {
  document.getElementById("fg-exp-lim").value = state.finGoals.monthlyExpenseLimit || 15000;
  document.getElementById("fg-inv-goal").value = state.finGoals.monthlyInvestGoal || 10000;
  openModal("modal-fin-goals");
}

function saveFinGoals() {
  const lim = parseFloat(document.getElementById("fg-exp-lim").value);
  const inv = parseFloat(document.getElementById("fg-inv-goal").value);
  if (!isNaN(lim) && lim >= 0) state.finGoals.monthlyExpenseLimit = lim;
  if (!isNaN(inv) && inv >= 0) state.finGoals.monthlyInvestGoal = inv;
  saveState(); closeModal("modal-fin-goals"); renderFinance();
  showToast("Месячные лимиты обновлены");
}

function syncForecastCategorySelect() {
  const type = document.getElementById("fi-type").value;
  const sel = document.getElementById("fi-cat-select");
  if (!sel) return;
  if (type === "income") {
    const cats = (state.finCategories.income || []).map(c => c.name);
    sel.innerHTML = cats.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");
  } else if (type === "expense") {
    const cats = (state.finCategories.expense || []).map(c => c.name);
    const wishes = (state.wishlists || []).filter(w => !w.bought);
    let html = cats.map(c => `<option value="${escapeAttr(c)}">Категория: ${escapeHtml(c)}</option>`).join("");
    if (wishes.length) {
      html += wishes.map(w => `<option value="__WISH__${w.id}"> Вишлист: ${escapeHtml(w.title)} (${w.price || 0} ₽)</option>`).join("");
    }
    sel.innerHTML = html;
  } else {
    const plans = (state.finPlans || []).map(p => p.name);
    sel.innerHTML = `<option value="__NEW_PLAN__">+ Новая цель в копилку</option>` + plans.map(p => `<option value="${escapeAttr(p)}">${escapeHtml(p)}</option>`).join("");
  }
}

function onForecastCatSelectChange() {
  const sel = document.getElementById("fi-cat-select");
  const titleInp = document.getElementById("fi-title");
  const amtInp = document.getElementById("fi-amount");
  if (!sel || !sel.value) return;
  if (sel.value.startsWith("__WISH__")) {
    const wid = parseInt(sel.value.replace("__WISH__", ""), 10);
    const w = (state.wishlists || []).find(x => x.id === wid);
    if (w) {
      titleInp.value = w.title;
      if (w.price) amtInp.value = w.price;
    }
  } else if (sel.value !== "__NEW_PLAN__" && !titleInp.value.trim()) {
    titleInp.value = sel.value;
  }
}

function openForecastItemModal(editId = null, presetDate = null) {
  document.getElementById("fi-edit-id").value = editId || "";
  if (editId) {
    const item = state.finForecast.find(x => String(x.id) === String(editId));
    if (!item) return;
    document.getElementById("fi-modal-title").textContent = "Редактировать пункт прогноза";
    document.getElementById("fi-type").value = item.type;
    syncForecastCategorySelect();
    document.getElementById("fi-title").value = item.title;
    document.getElementById("fi-amount").value = item.amount;
    document.getElementById("fi-date").value = item.date || todayStr();
    const sel = document.getElementById("fi-cat-select");
    if (sel && [...sel.options].some(o => o.value === item.cat)) sel.value = item.cat;
  } else {
    document.getElementById("fi-modal-title").textContent = "Добавить в прогноз бюджета";
    document.getElementById("fi-type").value = "expense";
    syncForecastCategorySelect();
    document.getElementById("fi-title").value = "";
    document.getElementById("fi-amount").value = "";
    document.getElementById("fi-date").value = presetDate || selectedFinCalDay || todayStr();
  }
  openModal("modal-forecast-item");
}

function saveForecastItem() {
  const editId = document.getElementById("fi-edit-id").value;
  const type = document.getElementById("fi-type").value;
  const selVal = document.getElementById("fi-cat-select").value;
  const title = document.getElementById("fi-title").value.trim();
  const amount = parseFloat(document.getElementById("fi-amount").value);
  const dt = document.getElementById("fi-date").value || todayStr();
  if (!title || isNaN(amount) || amount <= 0) return uiAlert("Заполни название и сумму.");

  let catName = selVal || title;
  if (selVal && selVal.startsWith("__WISH__")) {
    catName = "Одежда";
  } else if (type === "goal") {
    if (selVal === "__NEW_PLAN__" || !selVal) {
      catName = title;
      if (!(state.finPlans || []).some(p => p.name.toLowerCase() === title.toLowerCase())) {
        state.finPlans.push({ id: Date.now() + Math.random(), name: title, target: amount, saved: 0, note: "Из прогноза бюджета" });
      }
    } else {
      catName = selVal;
    }
  }

  if (editId) {
    const item = state.finForecast.find(x => String(x.id) === String(editId));
    if (item) Object.assign(item, { type, title, amount, date: dt, cat: catName });
  } else {
    state.finForecast.push({ id: Date.now(), type, title, amount, date: dt, cat: catName, committed: false });
  }
  selectedFinCalDay = dt;
  saveState(); closeModal("modal-forecast-item"); renderAll();
}

function sendWishToForecast(wishId) {
  const w = (state.wishlists || []).find(x => x.id === wishId);
  if (!w) return;
  openForecastItemModal(null, selectedFinCalDay || todayStr());
  document.getElementById("fi-type").value = "expense";
  syncForecastCategorySelect();
  document.getElementById("fi-title").value = w.title;
  document.getElementById("fi-amount").value = w.price || "";
}

function sendWishToPlan(wishId) {
  const w = (state.wishlists || []).find(x => x.id === wishId);
  if (!w) return;
  if (!(state.finPlans || []).some(p => p.name.toLowerCase() === w.title.toLowerCase())) {
    state.finPlans.push({ id: Date.now(), name: w.title, target: w.price || 1000, saved: 0, note: `Из вишлиста (${w.cat})` });
    saveState(); renderFinance();
    showToast(`«${w.title}» добавлено в копилки`);
  } else {
    showToast("Эта цель уже есть в копилках");
  }
}

function commitForecastItem(id) {
  const item = state.finForecast.find(x => String(x.id) === String(id));
  if (!item || item.committed) return;
  item.committed = true;
  const txType = item.type === "income" ? "income" : item.type === "goal" ? "transfer" : "expense";
  state.transactions.unshift({
    id: Date.now(),
    type: txType,
    amount: item.amount,
    cat: item.cat || (txType === "income" ? "Зарплата" : txType === "transfer" ? "Сбережения" : "Бытовые"),
    desc: `${item.title} (${item.date || todayStr()})`,
    date: item.date || todayStr()
  });
  if (item.type === "goal") {
    const plan = (state.finPlans || []).find(p => p.name.toLowerCase() === (item.cat || item.title).toLowerCase());
    if (plan) plan.saved = (parseFloat(plan.saved) || 0) + item.amount;
  }
  saveState(); renderAll();
  showToast(`Проведено в факт: ${item.title}`);
}

function deleteForecastItem(id) {
  state.finForecast = state.finForecast.filter(x => String(x.id) !== String(id));
  saveState(); renderFinance();
}

function openFinTypeHistory(type = "all") {
  const titles = { all: "Вся история операций", income: "История доходов", expense: "История расходов", invest: "История сбережений и переводов" };
  document.getElementById("fth-title").textContent = titles[type] || "История операций";
  ["all", "income", "expense", "invest"].forEach(k => {
    const pill = document.getElementById("fth-pill-" + k);
    if (pill) pill.classList.toggle("active", k === type);
  });
  const items = type === "all"
    ? state.transactions
    : type === "invest"
      ? state.transactions.filter(t => t.type === "transfer" || t.cat === "Сбережения")
      : state.transactions.filter(t => t.type === type);

  document.getElementById("fth-list").innerHTML = items.length ? items.map(t => {
    const sign = t.type === "income" ? "+" : "−";
    const clr = t.type === "income" ? "var(--success)" : (t.type === "transfer" || t.cat === "Сбережения") ? "var(--info)" : "var(--danger)";
    return `
      <div class="task-row">
        <div style="min-width:0; flex:1; cursor:pointer;" onclick="closeModal('modal-fin-type-hist'); openTxModal(${t.id})">
          <div style="font-weight:600; font-size:13px;">${escapeHtml(t.cat)} ${t.desc ? `· ${escapeHtml(t.desc)}` : ""}</div>
          <div style="font-size:11px; color:var(--text-muted);">${t.date}</div>
        </div>
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="font-weight:700; color:${clr};">${sign}${t.amount.toLocaleString("ru-RU")} ₽</span>
          <button class="mini-icon" onclick="deleteTx(${t.id}); openFinTypeHistory('${type}');">✕</button>
        </div>
      </div>
    `;
  }).join("") : `<div style="font-size:12px; color:var(--text-muted); text-align:center; padding:14px;">Записей пока нет.</div>`;
  openModal("modal-fin-type-hist");
}

// Wishlists
function toggleWishCat(cat) {
  openWishCats[cat] = !openWishCats[cat];
  renderWishlists();
}

async function addWishCategory() {
  const name = await uiPrompt("Название новой категории вишлиста:");
  if (!name || !name.trim()) return;
  const clean = name.trim();
  if (!state.wishCategories.includes(clean)) state.wishCategories.push(clean);
  openWishCats[clean] = true;
  saveState(); renderWishlists();
}

async function renameWishCategory(oldName) {
  const nn = await uiPrompt("Новое название категории вишлиста:", oldName);
  if (!nn || !nn.trim() || nn.trim() === oldName) return;
  const clean = nn.trim();
  const idx = state.wishCategories.indexOf(oldName);
  if (idx !== -1) state.wishCategories[idx] = clean;
  state.wishlists.forEach(w => { if (w.cat === oldName) w.cat = clean; });
  (state.birthdays || []).forEach(b => { if (b.wishCat === oldName) b.wishCat = clean; });
  openWishCats[clean] = true;
  saveState(); renderWishlists();
}

async function deleteWishCategory(cat) {
  if (state.wishCategories.length <= 1) return uiAlert("Оставь хотя бы одну категорию.");
  if (!await uiConfirm(`Удалить категорию «${cat}» и все желания внутри неё?`)) return;
  state.wishCategories = state.wishCategories.filter(c => c !== cat);
  state.wishlists = state.wishlists.filter(w => w.cat !== cat);
  saveState(); renderWishlists();
}

function renderWishlists() {
  const box = document.getElementById("wishlists-container");
  if (!state.wishCategories.length) state.wishCategories = ["Общее"];
  box.innerHTML = state.wishCategories.map(cat => {
    const items = state.wishlists.filter(w => w.cat === cat);
    const catSum = items.filter(x => !x.bought).reduce((s, x) => s + (x.price || 0), 0);
    const isOpen = !!openWishCats[cat];
    return `
      <div class="sub-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <div style="flex:1; min-width:0; cursor:pointer;" onclick="toggleWishCat('${escapeAttr(cat)}')">
            <strong style="font-size:13px; color:var(--accent-soft);">${isOpen ? "▾ " : "▸ "}${escapeHtml(cat)} <span style="font-weight:400; color:var(--text-muted);">(${items.length} · ${catSum} ₽)</span></strong>${(typeof window.getBirthdaysLinkedToWishCat === "function" && window.getBirthdaysLinkedToWishCat(cat).length) ? ` <span class="tag-pill" style="margin-left:4px; font-size:10px;">ДР: ${escapeHtml(window.getBirthdaysLinkedToWishCat(cat).map(b => b.name + " " + String(b.day).padStart(2,"0") + "." + String(b.month).padStart(2,"0")).join(", "))}</span>` : ""}
          </div>
          <div style="display:flex; gap:4px; align-items:center;">
            <button class="btn btn-ghost btn-pill" style="padding:2px 8px; font-size:10.5px;" onclick="openWishModal(null, '${escapeAttr(cat)}')">+ Желание</button>
            <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="renameWishCategory('${escapeAttr(cat)}')" title="Переименовать">✎</button>
            <button class="mini-icon" style="width:24px; height:24px; font-size:11px;" onclick="deleteWishCategory('${escapeAttr(cat)}')" title="Удалить категорию">✕</button>
          </div>
        </div>
        ${isOpen ? `
          <div style="margin-top:6px;">
            ${items.length ? items.map(w => `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:6px 0; border-top:1px solid var(--border-color); font-size:12.5px;">
                <div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">
                  <div class="chk ${w.bought ? 'done' : ''}" style="width:18px; height:18px;" onclick="toggleWishBought(${w.id})">${w.bought ? '✓' : ''}</div>
                  <div style="min-width:0;">
                    <span style="${w.bought ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(w.title)}</span>
                    ${w.price ? `<span class="tag-pill" style="margin-left:4px;">${w.price} ₽</span>` : ""}
                    ${w.url ? `<a href="${escapeAttr(w.url)}" target="_blank" rel="noopener" style="color:var(--info); font-size:11px; margin-left:4px;">ссылка ↗</a>` : ""}
                  </div>
                </div>
                <div style="display:flex; gap:4px; flex-shrink:0;">
                  <button class="btn btn-ghost btn-pill" style="padding:2px 6px; font-size:10px;" onclick="sendWishToForecast(${w.id})" title="В календарь прогноза"></button>
                  <button class="btn btn-ghost btn-pill" style="padding:2px 6px; font-size:10px;" onclick="sendWishToPlan(${w.id})" title="В копилку"></button>
                  <button class="mini-icon" onclick="openWishModal(${w.id})">✎</button>
                  <button class="mini-icon" onclick="deleteWishItem(${w.id})">✕</button>
                </div>
              </div>
            `).join("") : `<div style="font-size:11px; color:var(--text-muted); padding-top:4px; border-top:1px solid var(--border-color);">В этой категории пока пусто.</div>`}
          </div>
        ` : ""}
      </div>
    `;
  }).join("");
}

function openWishModal(editId = null, presetCat = null) {
  document.getElementById("ws-edit-id").value = editId || "";
  const sel = document.getElementById("ws-cat-select");
  sel.innerHTML = state.wishCategories.map(c => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join("");
  if (editId) {
    const w = state.wishlists.find(x => x.id === editId);
    if (!w) return;
    document.getElementById("ws-modal-title").textContent = "Редактировать желание";
    sel.value = w.cat;
    document.getElementById("ws-title").value = w.title;
    document.getElementById("ws-price").value = w.price || "";
    document.getElementById("ws-url").value = w.url || "";
  } else {
    document.getElementById("ws-modal-title").textContent = "Новое желание";
    if (presetCat && state.wishCategories.includes(presetCat)) sel.value = presetCat;
    document.getElementById("ws-title").value = "";
    document.getElementById("ws-price").value = "";
    document.getElementById("ws-url").value = "";
  }
  const bdSel = document.getElementById("ws-birthday-select");
  if (bdSel) {
    const bds = Array.isArray(state.birthdays) ? state.birthdays : [];
    bdSel.innerHTML = `<option value="">Не привязывать</option>` + bds.map(b =>
      `<option value="${b.id}">${escapeHtml(b.name)} (${String(b.day).padStart(2, "0")}.${String(b.month).padStart(2, "0")})</option>`
    ).join("");
    const curCat = sel.value;
    const matched = editId
      ? bds.find(b => String(b.wishItemId) === String(editId) || b.wishCat === curCat)
      : bds.find(b => b.wishCat === curCat);
    bdSel.value = matched ? String(matched.id) : "";
  }
  openModal("modal-wish");
}

function saveWishItem() {
  const editId = document.getElementById("ws-edit-id").value;
  const cat = document.getElementById("ws-cat-select").value;
  const title = document.getElementById("ws-title").value.trim();
  const price = parseFloat(document.getElementById("ws-price").value) || 0;
  const url = document.getElementById("ws-url").value.trim();
  if (!title) return uiAlert("Введи название желания.");
  let savedId = editId ? Number(editId) : Date.now();
  if (editId) {
    const w = state.wishlists.find(x => String(x.id) === String(editId));
    if (w) { Object.assign(w, { cat, title, price, url }); savedId = w.id; }
  } else {
    state.wishlists.unshift({ id: savedId, cat, title, price, url, bought: false });
  }
  const bdVal = document.getElementById("ws-birthday-select")?.value || "";
  if (Array.isArray(state.birthdays)) {
    state.birthdays.forEach(b => {
      if (bdVal && String(b.id) === String(bdVal)) {
        b.wishCat = cat;
        b.wishItemId = savedId;
      } else if (String(b.wishItemId) === String(savedId)) {
        b.wishItemId = null;
      }
    });
  }
  openWishCats[cat] = true;
  saveState(); closeModal("modal-wish"); renderWishlists();
  if (typeof renderProgressCalendar === "function") renderProgressCalendar();
}

function toggleWishBought(id) {
  const w = state.wishlists.find(x => x.id === id);
  if (w) { w.bought = !w.bought; saveState(); renderWishlists(); }
}

function deleteWishItem(id) {
  state.wishlists = state.wishlists.filter(x => x.id !== id);
  saveState(); renderWishlists();
}

function openQuickExpense() { openTxModal(); setTxType("expense"); }

function openTxModal(editId = null) {
  document.getElementById("tx-edit-id").value = editId || "";
  document.getElementById("tx-calc-hint").textContent = "";
  if (editId) {
    const t = state.transactions.find(x => x.id === editId);
    if (!t) return;
    document.getElementById("tx-modal-title").textContent = "Редактировать операцию";
    setTxType(t.type);
    document.getElementById("tx-amt").value = t.amount;
    document.getElementById("tx-date").value = t.date;
    selectedTxCat = t.cat;
    renderTxCats();
    document.getElementById("tx-desc").value = t.desc || "";
  } else {
    document.getElementById("tx-modal-title").textContent = "Новая операция";
    document.getElementById("tx-amt").value = "";
    document.getElementById("tx-date").value = todayStr();
    document.getElementById("tx-desc").value = "";
    setTxType("expense");
  }
  openModal("modal-tx");
}

function evalMathAmount(str) {
  const clean = String(str || "").replace(/,/g, ".").replace(/[^0-9.+\-*/()\s]/g, "").trim();
  if (!clean) return NaN;
  try {
    const res = Function('"use strict";return (' + clean + ')')();
    return typeof res === "number" && isFinite(res) ? Math.round(res * 100) / 100 : NaN;
  } catch (e) { return parseFloat(clean); }
}

function previewTxCalc() {
  const raw = document.getElementById("tx-amt").value;
  const val = evalMathAmount(raw);
  const hint = document.getElementById("tx-calc-hint");
  hint.textContent = (!isNaN(val) && /[+\-*/]/.test(raw)) ? `= ${val} ₽` : "";
}

function setTxType(tp) {
  curTxType = tp;
  ["expense", "income", "transfer"].forEach(k => document.getElementById("tx-type-" + k).classList.toggle("active", k === tp));
  const cats = state.finCategories[tp] || [];
  if (cats.length && !cats.some(c => c.name === selectedTxCat)) selectedTxCat = cats[0].name;
  renderTxCats();
}

function renderTxCats() {
  const cats = state.finCategories[curTxType] || [];
  document.getElementById("tx-cat-grid").innerHTML = cats.map(c => `
    <div class="cat-tile ${selectedTxCat === c.name ? "selected" : ""}" onclick="selectedTxCat='${escapeAttr(c.name)}'; renderTxCats();">
      ${c.icon ? `<div style="font-size:15px; line-height:1.1; margin-bottom:3px;">${escapeHtml(c.icon)}</div>` : `<div class="cat-dot dot-${c.color}"></div>`}
      <div>${escapeHtml(c.name)}</div>
    </div>
  `).join("");
}

function saveTx() {
  const editId = document.getElementById("tx-edit-id").value;
  const amt = evalMathAmount(document.getElementById("tx-amt").value);
  const dt = document.getElementById("tx-date").value || todayStr();
  if (isNaN(amt) || amt <= 0) return uiAlert("Введи корректную сумму.");
  const desc = document.getElementById("tx-desc").value.trim();

  if (editId) {
    const t = state.transactions.find(x => String(x.id) === String(editId));
    if (t) Object.assign(t, { type: curTxType, amount: amt, cat: selectedTxCat, desc, date: dt });
    saveState(); closeModal("modal-tx"); renderAll();
    return;
  }

  state.transactions.unshift({ id: Date.now(), type: curTxType, amount: amt, cat: selectedTxCat, desc, date: dt });
  closeModal("modal-tx");

  if (curTxType === "transfer" && (selectedTxCat === "Сбережения" || selectedTxCat === "Инвестиции")) {
    state.savingsBank = (state.savingsBank || 0) + amt;
    const blocks = Math.floor(state.savingsBank / 1000);
    if (blocks > 0) {
      state.savingsBank -= blocks * 1000;
      earnAction(blocks * 10, `Отложила ${blocks * 1000} ₽`, { habitId: 601 });
      return;
    }
  }
  saveState(); renderAll();
  const txTypeVal = document.getElementById("tx-type")?.value;
  if (txTypeVal === "expense" && typeof window.triggerButlerEvent === "function") {
    const td = todayStr();
    const spent = (state.transactions || []).filter(t => t.date === td && t.type === "expense").reduce((s, t) => s + t.amount, 0);
    if (spent > (state.dailyBudget || 300)) {
      window.triggerButlerEvent("budget_over", { over: Math.round(spent - (state.dailyBudget || 300)) });
    }
  }
}

function deleteTx(id) {
  SyncPolicy.noteDeleted(state, "transactions", id);
  state.transactions = state.transactions.filter(x => x.id !== id);
  saveState(); renderAll();
}

// Finance Categories Manager (Add, Rename with Icon, Delete for Expense, Income & Transfer)
function openFinCatsManager() { renderFinCatsManager("expense"); openModal("modal-fincats-mgr"); }

function renderFinCatsManager(type) {
  fcmActiveType = type;
  ["expense", "income", "transfer"].forEach(k => document.getElementById("fcm-tab-" + k).classList.toggle("active", k === type));
  if (!Array.isArray(state.finCategories[type])) state.finCategories[type] = [];
  const list = state.finCategories[type];
  document.getElementById("fcm-list").innerHTML = list.map((c, idx) => `
    <div class="task-row" style="padding:7px 2px; gap:6px;">
      <input type="text" class="input" style="margin:0; width:44px; padding:5px 4px; text-align:center; font-size:14px;" value="${escapeAttr(c.icon || "")}" onchange="updateFinCatInline('${type}', ${idx}, 'icon', this.value)" title="Иконка">
      <input type="text" class="input" style="margin:0; flex:1; padding:5px 8px; font-size:12.5px;" value="${escapeAttr(c.name)}" onchange="updateFinCatInline('${type}', ${idx}, 'name', this.value)" title="Название категории">
      ${type === "expense" ? `
        <label style="display:flex; align-items:center; gap:3px; font-size:10px; color:var(--text-muted); cursor:pointer; white-space:nowrap;">
          <input type="checkbox" ${c.countsBudget !== false ? "checked" : ""} onchange="toggleFinCatBudgetFlag(${idx}, this.checked)">
          <span>Лимит</span>
        </label>
      ` : ""}
      <button class="mini-icon" onclick="deleteFinCat('${type}', ${idx})" title="Удалить">✕</button>
    </div>
  `).join("");
}

function toggleFinCatBudgetFlag(idx, val) {
  if (state.finCategories.expense[idx]) {
    state.finCategories.expense[idx].countsBudget = val;
    saveState(); renderToday();
  }
}

function addFinCatFromMgr() {
  const icon = (document.getElementById("fcm-new-icon")?.value || "").trim() || "";
  const name = document.getElementById("fcm-new-name").value.trim();
  if (!name) return;
  if (!Array.isArray(state.finCategories[fcmActiveType])) state.finCategories[fcmActiveType] = [];
  if (state.finCategories[fcmActiveType].some(c => c.name.toLowerCase() === name.toLowerCase())) {
    return uiAlert("Такая категория уже есть.");
  }
  const colors = ["peach", "sky", "mint", "lavender", "blush", "sage"];
  const color = colors[Math.floor(Math.random() * colors.length)];
  state.finCategories[fcmActiveType].push({ name, icon, color, countsBudget: true });
  document.getElementById("fcm-new-name").value = "";
  saveState(); renderFinCatsManager(fcmActiveType); renderTxCats();
  showToast(`Категория «${icon} ${name}» добавлена`);
}

function updateFinCatInline(type, idx, field, val) {
  const list = state.finCategories[type] || [];
  if (!list[idx]) return;
  const clean = String(val || "").trim();
  if (!clean) return;
  if (field === "icon") {
    list[idx].icon = clean;
  } else if (field === "name") {
    const oldName = list[idx].name;
    if (clean !== oldName) {
      list[idx].name = clean;
      state.transactions.forEach(t => { if (t.type === type && t.cat === oldName) t.cat = clean; });
      if (selectedTxCat === oldName) selectedTxCat = clean;
    }
  }
  saveState(); renderTxCats(); renderFinance();
  showToast("Категория обновлена");
}

async function renameFinCat(type, idx) {
  const list = state.finCategories[type] || [];
  if (!list[idx]) return;
  const oldName = list[idx].name;
  const ni = await uiPrompt("Иконка категории (эмодзи):", list[idx].icon || "");
  if (ni !== null && ni.trim()) list[idx].icon = ni.trim();
  const nn = await uiPrompt("Название категории:", oldName);
  if (nn && nn.trim() && nn.trim() !== oldName) {
    const clean = nn.trim();
    list[idx].name = clean;
    state.transactions.forEach(t => { if (t.type === type && t.cat === oldName) t.cat = clean; });
    if (selectedTxCat === oldName) selectedTxCat = clean;
  }
  saveState(); renderFinCatsManager(type); renderTxCats(); renderFinance();
}

function deleteFinCat(type, idx) {
  if ((state.finCategories[type] || []).length <= 1) return uiAlert("Оставь хотя бы одну категорию.");
  state.finCategories[type].splice(idx, 1);
  saveState(); renderFinCatsManager(type); renderTxCats();
}

function openFinPlanModal(editId = null) {
  document.getElementById("fp-edit-id").value = editId || "";
  const delBtn = document.getElementById("btn-del-fp");
  if (editId) {
    const p = state.finPlans.find(x => x.id === editId);
    if (!p) return;
    document.getElementById("fp-modal-title").textContent = "Редактировать копилку";
    document.getElementById("fp-name").value = p.name;
    document.getElementById("fp-target").value = p.target;
    document.getElementById("fp-saved").value = p.saved;
    document.getElementById("fp-note").value = p.note || "";
    delBtn.style.display = "inline-flex";
  } else {
    document.getElementById("fp-modal-title").textContent = "Новая копилка";
    document.getElementById("fp-name").value = "";
    document.getElementById("fp-target").value = "";
    document.getElementById("fp-saved").value = 0;
    document.getElementById("fp-note").value = "";
    delBtn.style.display = "none";
  }
  openModal("modal-finplan");
}

function saveFinPlan() {
  const editId = document.getElementById("fp-edit-id").value;
  const name = document.getElementById("fp-name").value.trim();
  const target = parseFloat(document.getElementById("fp-target").value) || 1000;
  const saved = parseFloat(document.getElementById("fp-saved").value) || 0;
  const note = document.getElementById("fp-note").value.trim();
  if (!name) return;
  if (editId) {
    const p = state.finPlans.find(x => String(x.id) === String(editId));
    if (p) Object.assign(p, { name, target, saved, note });
  } else {
    state.finPlans.push({ id: Date.now(), name, target, saved, note });
  }
  saveState(); closeModal("modal-finplan"); renderFinance();
}

async function topUpFinPlan(id) {
  const p = state.finPlans.find(x => x.id === id);
  if (!p) return;
  const add = parseFloat(await uiPrompt(`Сколько добавить в «${p.name}»?`));
  if (isNaN(add) || add <= 0) return;
  p.saved += add;
  saveState(); renderFinance();
}

function deleteFinPlan() {
  const editId = document.getElementById("fp-edit-id").value;
  state.finPlans = state.finPlans.filter(x => String(x.id) !== String(editId));
  saveState(); closeModal("modal-finplan"); renderFinance();
}

// --- Универсальные зарплатные правила, палитра категорий и блок сбережений ---
(function() {
  // ---------- 8. UNIVERSAL SALARY & BONUS RULES (WEEKLY CROSS-MONTH) ----------
  function ensureSalaryRules() {
    if (Array.isArray(state.salaryRules) && state.salaryRules.length) return state.salaryRules;
    const sc = state.salaryConfig || {};
    const rules = [];
    if (sc.mode === "fixed") {
      if (sc.advanceAmt > 0) rules.push({ id: 1, name: "Аванс", period: "half_1", calc: "fixed", amount: sc.advanceAmt, payDom: sc.advanceDay || 20, payDow: 5 });
      if (sc.salaryAmt > 0) rules.push({ id: 2, name: "Основная зарплата", period: "monthly_prev", calc: "fixed", amount: sc.salaryAmt, payDom: sc.salaryDay || 5, payDow: 5 });
    } else if (sc.mode !== "free") {
      const baseRate = parseFloat(sc.shiftBaseRate);
      const bonusRate = parseFloat(sc.dayRate);
      if (baseRate > 0) rules.push({ id: 1, name: "Зарплата за неделю", period: "weekly", calc: "per_shift", amount: baseRate, payDow: sc.weekPayDow !== undefined ? parseInt(sc.weekPayDow, 10) : 5, payDom: 1 });
      if (bonusRate > 0) rules.push({ id: 2, name: "Премия за месяц", period: "monthly_prev", calc: "per_shift", amount: bonusRate, payDow: 5, payDom: sc.bonusPayDay || 5 });
    }
    state.salaryRules = rules;
    return state.salaryRules;
  }

  window.onSalRulePeriodChange = function() {
    const p = document.getElementById("sr-period").value;
    document.getElementById("sr-paydow-wrap").style.display = p === "weekly" ? "block" : "none";
    document.getElementById("sr-paydom-wrap").style.display = p === "weekly" ? "none" : "block";
  };

  function formatRuleDateRange(r) {
    if (r.startDate && r.endDate) return `с ${r.startDate} по ${r.endDate}`;
    if (r.startDate) return `с ${r.startDate}`;
    if (r.endDate) return `по ${r.endDate}`;
    return "без ограничения по дате";
  }

  window.renderSalaryRulesList = function() {
    const rules = ensureSalaryRules();
    const box = document.getElementById("sal-rules-list");
    if (!box) return;
    if (!rules.length) {
      box.innerHTML = `<div class="sub-card" style="font-size:12px; color:var(--text-muted); text-align:center;">Правил авторасчёта нет (свободный учёт). Добавьте правило ниже.</div>`;
      return;
    }
    const dowNames = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
    const pLabels = { weekly: "Неделя (Пн–Вс)", monthly_prev: "Прошлый месяц", half_1: "1–15 числа", half_2_prev: "16–конец прошл. мес." };
    box.innerHTML = rules.map(r => `
      <div class="sub-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
        <div style="min-width:0; flex:1;">
          <div style="font-weight:700; font-size:13px;">${escapeHtml(r.name)}</div>
          <div style="font-size:11px; color:var(--text-muted);">
            ${pLabels[r.period] || r.period} · ${r.calc === "fixed" ? (r.amount + " " + curSym() + " фикс.") : (r.amount + " " + curSym() + " / смена")} · Выплата: ${r.period === "weekly" ? dowNames[r.payDow] : (r.payDom + "-го числа")}
          </div>
          <div style="font-size:10.5px; color:var(--accent-soft); margin-top:2px;">Действует: ${escapeHtml(formatRuleDateRange(r))}</div>
        </div>
        <div style="display:flex; gap:4px; flex-shrink:0;">
          <button type="button" class="mini-icon" onclick="editSalaryRule(${r.id})" title="Редактировать">✎</button>
          <button type="button" class="mini-icon" onclick="deleteSalaryRule(${r.id})" title="Удалить">✕</button>
        </div>
      </div>
    `).join("");
  };

  window.ensureSalaryRules = ensureSalaryRules;

  function resetSalaryRuleForm() {
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV("sr-edit-id", "");
    setV("sr-name", "");
    setV("sr-amount", "");
    setV("sr-start-date", "");
    setV("sr-end-date", "");
    const titleEl = document.getElementById("sr-form-title");
    if (titleEl) titleEl.textContent = "Добавить правило выплаты";
    const btnEl = document.getElementById("sr-add-btn");
    if (btnEl) btnEl.textContent = "+ Добавить правило";
  }

  window.editSalaryRule = function(id) {
    const r = ensureSalaryRules().find(x => String(x.id) === String(id));
    if (!r) return;
    const setV = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v; };
    setV("sr-edit-id", String(r.id));
    setV("sr-name", r.name || "");
    setV("sr-period", r.period || "weekly");
    setV("sr-calc", r.calc || "per_shift");
    setV("sr-amount", r.amount || "");
    setV("sr-paydow", r.payDow !== undefined ? String(r.payDow) : "5");
    setV("sr-paydom", r.payDom !== undefined ? String(r.payDom) : "5");
    setV("sr-start-date", r.startDate || "");
    setV("sr-end-date", r.endDate || "");
    onSalRulePeriodChange();
    const titleEl = document.getElementById("sr-form-title");
    if (titleEl) titleEl.textContent = "Редактировать правило";
    const btnEl = document.getElementById("sr-add-btn");
    if (btnEl) btnEl.textContent = "Сохранить правило";
  };

  window.addSalaryRuleFromForm = function() {
    const editId = document.getElementById("sr-edit-id")?.value || "";
    const nameEl = document.getElementById("sr-name");
    const periodEl = document.getElementById("sr-period");
    const calcEl = document.getElementById("sr-calc");
    const amtEl = document.getElementById("sr-amount");
    const dowEl = document.getElementById("sr-paydow");
    const domEl = document.getElementById("sr-paydom");
    const startDate = (document.getElementById("sr-start-date")?.value || "").trim();
    const endDate = (document.getElementById("sr-end-date")?.value || "").trim();

    const name = (nameEl && nameEl.value ? nameEl.value.trim() : "") || "Зарплата за неделю";
    const period = periodEl ? periodEl.value : "weekly";
    const calc = calcEl ? calcEl.value : "per_shift";
    const rawAmt = (amtEl && amtEl.value ? String(amtEl.value) : "").replace(",", ".").replace(/\s+/g, "");
    const amount = parseFloat(rawAmt) || 0;
    const payDow = dowEl ? parseInt(dowEl.value, 10) : 5;
    const payDom = Math.min(28, Math.max(1, parseInt(domEl ? domEl.value : "10", 10) || 10));
    if (amount <= 0) {
      uiAlert("Укажите сумму или ставку за смену больше нуля.");
      return false;
    }
    if (startDate && endDate && endDate < startDate) {
      uiAlert("Дата окончания правила не может быть раньше даты начала.");
      return false;
    }
    if (!Array.isArray(state.salaryRules)) state.salaryRules = [];
    const rulePayload = {
      name, period, calc, amount,
      payDow: isNaN(payDow) ? 5 : payDow,
      payDom,
      startDate,
      endDate
    };
    if (editId) {
      const existing = state.salaryRules.find(x => String(x.id) === String(editId));
      if (existing) Object.assign(existing, rulePayload);
    } else {
      state.salaryRules.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        ...rulePayload
      });
    }
    resetSalaryRuleForm();
    saveState();
    if (typeof renderSalaryRulesList === "function") renderSalaryRulesList();
    if (typeof renderFinance === "function") renderFinance();
    showToast(editId ? `Правило «${name}» обновлено` : `Правило «${name}» добавлено`);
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

  window.deleteSalaryRule = function(id) {
    if (window.SyncPolicy) SyncPolicy.noteDeleted(state, "salaryRules", id);
    state.salaryRules = ensureSalaryRules().filter(r => r.id !== id);
    saveState();
    renderSalaryRulesList();
    renderFinance();
  };

  window.openSalaryConfigModal = function() {
    ensureSalaryRules();
    resetSalaryRuleForm();
    onSalRulePeriodChange();
    renderSalaryRulesList();
    openModal("modal-salary-config");
  };
  window.buildMonthForecastTimelineSingle = function(year, monthIdx, startBal) {
    const rules = ensureSalaryRules();
    const shifts = Array.isArray(state.workShifts) ? state.workShifts : [];
    const shiftSet = new Set(shifts);
    const prefix = `${year}-${String(monthIdx + 1).padStart(2, "0")}-`;
    const daysInM = new Date(year, monthIdx + 1, 0).getDate();

    const prevM = monthIdx === 0 ? 11 : monthIdx - 1;
    const prevY = monthIdx === 0 ? year - 1 : year;
    const prevDaysInM = new Date(prevY, prevM + 1, 0).getDate();
    const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, "0")}-`;
    const prevMonthShifts = shifts.filter(ds => ds.startsWith(prevPrefix));
    const curMonthShifts = shifts.filter(ds => ds.startsWith(prefix));

    const dayEvents = {};
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      dayEvents[ds] = { isShift: shiftSet.has(ds), autoItems: [], manualItems: [], inc: 0, exp: 0, endBal: 0 };
      const dtObj = new Date(year, monthIdx, d);
      const dow = dtObj.getDay();

      const shiftInRule = (sDs, rule) => (!rule.startDate || sDs >= rule.startDate) && (!rule.endDate || sDs <= rule.endDate);
      const fixedActiveOn = (pDs, rule) => (!rule.startDate || pDs >= rule.startDate) && (!rule.endDate || pDs <= rule.endDate);

      rules.forEach(rule => {
        if (rule.startDate && ds < rule.startDate) return;
        if (rule.calc === "fixed" && !fixedActiveOn(ds, rule)) return;

        if (rule.period === "weekly" && dow === rule.payDow) {
          const isoDow = dow === 0 ? 7 : dow;
          const mondayOffset = (dow >= 1 && dow <= 4) ? -(isoDow - 1 + 7) : -(isoDow - 1);
          const monDs = addDaysToStr(ds, mondayOffset);
          let wShifts = 0;
          for (let k = 0; k < 7; k++) {
            const chk = addDaysToStr(monDs, k);
            if (shiftSet.has(chk) && shiftInRule(chk, rule)) wShifts++;
          }
          const amt = rule.calc === "fixed" ? rule.amount : (wShifts * rule.amount);
          if (amt > 0) {
            const sunDs = addDaysToStr(monDs, 6);
            dayEvents[ds].autoItems.push({
              kind: "week_pay",
              title: `${rule.name} (${monDs.slice(5)}–${sunDs.slice(5)}: ${wShifts} см.)`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        } else if (rule.period === "monthly_prev" && d === Math.min(daysInM, rule.payDom || 5)) {
          const cnt = prevMonthShifts.filter(s => shiftInRule(s, rule)).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            dayEvents[ds].autoItems.push({
              kind: "prev_bonus",
              title: `${rule.name} (прошл. мес.: ${cnt} см.)`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        } else if (rule.period === "half_1" && d === Math.min(daysInM, rule.payDom || 20)) {
          const cnt = curMonthShifts.filter(s => parseInt(s.slice(8), 10) <= 15 && shiftInRule(s, rule)).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            dayEvents[ds].autoItems.push({
              kind: "half_1",
              title: `${rule.name} (1–15 числа${rule.calc === "per_shift" ? ": " + cnt + " см." : ""})`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        } else if (rule.period === "half_2_prev" && d === Math.min(daysInM, rule.payDom || 5)) {
          const cnt = prevMonthShifts.filter(s => parseInt(s.slice(8), 10) >= 16 && shiftInRule(s, rule)).length;
          const amt = rule.calc === "fixed" ? rule.amount : (cnt * rule.amount);
          if (amt > 0) {
            dayEvents[ds].autoItems.push({
              kind: "half_2",
              title: `${rule.name} (16–${prevDaysInM} прошл. мес.${rule.calc === "per_shift" ? ": " + cnt + " см." : ""})`,
              amount: amt,
              type: "income"
            });
            dayEvents[ds].inc += amt;
          }
        }
      });
    }

    (state.finForecast || []).forEach(item => {
      if (item.committed) return;
      const ds = item.date || todayStr();
      if (!dayEvents[ds]) return;
      dayEvents[ds].manualItems.push(item);
      if (item.type === "income") dayEvents[ds].inc += (parseFloat(item.amount) || 0);
      else dayEvents[ds].exp += (parseFloat(item.amount) || 0);
    });

    let running = startBal;
    let totalPlannedInc = 0, totalPlannedExp = 0;
    for (let d = 1; d <= daysInM; d++) {
      const ds = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      running += dayEvents[ds].inc - dayEvents[ds].exp;
      dayEvents[ds].endBal = running;
      totalPlannedInc += dayEvents[ds].inc;
      totalPlannedExp += dayEvents[ds].exp;
    }

    const monthlyBonusRule = rules.find(r => r.period === "monthly_prev");
    const nextMonthBonus = monthlyBonusRule ? (monthlyBonusRule.calc === "fixed" ? monthlyBonusRule.amount : curMonthShifts.length * monthlyBonusRule.amount) : 0;
    const nextM = monthIdx === 11 ? 0 : monthIdx + 1;
    const nextY = monthIdx === 11 ? year + 1 : year;
    const nextBonusDate = `${nextY}-${String(nextM + 1).padStart(2, "0")}-${String((monthlyBonusRule && monthlyBonusRule.payDom) || 5).padStart(2, "0")}`;

    return {
      dayEvents, startBal, endMonthBal: running, totalPlannedInc, totalPlannedExp,
      curShiftCount: curMonthShifts.length, nextMonthBonus, nextBonusDate
    };
  };


  // ---------- 10. FINANCE CATEGORIES: COLOR PALETTE + OPTIONAL EMOJIS ----------
  const FIN_SWATCHES = [
    "#7d6750", "#8aaec4", "#6e98eb", "#5c8a72", "#9b6b7a", "#b57c5c",
    "#8e7bb0", "#5b7a8c", "#a38c5a", "#6d8c65", "#c4747e", "#788496"
  ];
  const COLOR_NAME_MAP = {
    blush: "#c4747e", sky: "#8aaec4", mint: "#5c8a72", lavender: "#8e7bb0", peach: "#b57c5c", sage: "#6d8c65"
  };
  function getCatHex(c) {
    if (c && c.hex) return c.hex;
    if (c && c.color && COLOR_NAME_MAP[c.color]) return COLOR_NAME_MAP[c.color];
    return "#8aaec4";
  }

  window.toggleFinCatEmojiMode = function(on) {
    state.finUseEmoji = !!on;
    saveState();
    const iconInp = document.getElementById("fcm-new-icon");
    if (iconInp) iconInp.style.display = on ? "block" : "none";
    renderFinCatsManager(fcmActiveType || "expense");
    renderTxCats();
  };

  window.renderTxCats = function() {
    const cats = state.finCategories[curTxType] || [];
    const useEmoji = !!state.finUseEmoji;
    document.getElementById("tx-cat-grid").innerHTML = cats.map(c => {
      const hex = getCatHex(c);
      return `
        <div class="cat-tile ${selectedTxCat === c.name ? "selected" : ""}" onclick="selectedTxCat='${escapeAttr(c.name)}'; renderTxCats();">
          ${useEmoji && c.icon ? `<div style="font-size:15px; line-height:1.1; margin-bottom:3px;">${escapeHtml(c.icon)}</div>` : `<div class="cat-dot" style="background:${hex};"></div>`}
          <div>${escapeHtml(c.name)}</div>
        </div>
      `;
    }).join("");
  };

  window.renderFinCatsManager = function(type) {
    fcmActiveType = type;
    ["expense", "income", "transfer"].forEach(k => {
      const el = document.getElementById("fcm-tab-" + k);
      if (el) el.classList.toggle("active", k === type);
    });
    const useEmoji = !!state.finUseEmoji;
    const chk = document.getElementById("fcm-use-emoji");
    if (chk) chk.checked = useEmoji;
    const iconInp = document.getElementById("fcm-new-icon");
    if (iconInp) iconInp.style.display = useEmoji ? "block" : "none";

    const swBox = document.getElementById("fcm-palette-swatches");
    const curNewHex = document.getElementById("fcm-new-color")?.value || "#8aaec4";
    if (swBox) {
      swBox.innerHTML = FIN_SWATCHES.map(hex => `
        <span class="swatch-dot ${curNewHex.toLowerCase() === hex.toLowerCase() ? "active" : ""}" style="background:${hex};" onclick="document.getElementById('fcm-new-color').value='${hex}'; renderFinCatsManager('${type}');"></span>
      `).join("");
    }

    if (!Array.isArray(state.finCategories[type])) state.finCategories[type] = [];
    const list = state.finCategories[type];
    document.getElementById("fcm-list").innerHTML = list.map((c, idx) => {
      const hex = getCatHex(c);
      return `
        <div class="task-row" style="padding:7px 2px; gap:6px;">
          <input type="color" value="${hex}" style="width:28px; height:28px; border:none; background:transparent; cursor:pointer; flex-shrink:0;" onchange="updateFinCatInline('${type}', ${idx}, 'hex', this.value)" title="Цвет категории">
          ${useEmoji ? `<input type="text" class="input" style="margin:0; width:40px; padding:4px; text-align:center; font-size:13px;" value="${escapeAttr(c.icon || "")}" onchange="updateFinCatInline('${type}', ${idx}, 'icon', this.value)" title="Эмодзи">` : ""}
          <input type="text" class="input" style="margin:0; flex:1; padding:5px 8px; font-size:12.5px;" value="${escapeAttr(c.name)}" onchange="updateFinCatInline('${type}', ${idx}, 'name', this.value)">
          ${type === "expense" ? `
            <label style="display:flex; align-items:center; gap:3px; font-size:10px; color:var(--text-muted); cursor:pointer; white-space:nowrap;">
              <input type="checkbox" ${c.countsBudget !== false ? "checked" : ""} onchange="toggleFinCatBudgetFlag(${idx}, this.checked)">
              <span>Лимит</span>
            </label>
          ` : ""}
          <button class="mini-icon" onclick="deleteFinCat('${type}', ${idx})" title="Удалить">✕</button>
        </div>
      `;
    }).join("");
  };

  window.addFinCatFromMgr = function() {
    const hex = document.getElementById("fcm-new-color")?.value || "#8aaec4";
    const icon = (document.getElementById("fcm-new-icon")?.value || "").trim();
    const name = (document.getElementById("fcm-new-name")?.value || "").trim();
    if (!name) return uiAlert("Введи название категории.");
    if (!Array.isArray(state.finCategories[fcmActiveType])) state.finCategories[fcmActiveType] = [];
    state.finCategories[fcmActiveType].push({ name, hex, color: "sky", icon, countsBudget: fcmActiveType === "expense" });
    document.getElementById("fcm-new-name").value = "";
    saveState();
    renderFinCatsManager(fcmActiveType);
    renderTxCats();
  };


  // ---------- 7. FINANCE: SAVINGS -> HISTORY, MONTHLY ANALYTICS + SAVINGS + FULL HISTORY BUTTON ----------
  window.openSavingsFocus = function() {
    openFinTypeHistory("invest");
  };


})();


// --- Настройки остатка на карте и дневного бюджета (внутри раздела «Финансы») ---
function openFinanceBudgetModal() {
  const wEl = document.getElementById("fin-cfg-wallet");
  const dEl = document.getElementById("fin-cfg-daily-budget");
  if (wEl) wEl.value = Math.round(getLiveWalletBalance());
  if (dEl) dEl.value = state.dailyBudget || 300;
  openModal("modal-finance-budget");
}

function saveFinanceBudgetModal() {
  const wVal = parseFloat(document.getElementById("fin-cfg-wallet")?.value);
  if (!isNaN(wVal)) {
    const curWallet = getLiveWalletBalance();
    state.initialBalance = ((typeof state.initialBalance === "number") ? state.initialBalance : 0) + (wVal - curWallet);
  }
  const dVal = parseInt(document.getElementById("fin-cfg-daily-budget")?.value, 10);
  if (!isNaN(dVal) && dVal >= 0) state.dailyBudget = dVal;
  saveState();
  closeModal("modal-finance-budget");
  renderAll();
  showToast("Настройки бюджета сохранены");
}
