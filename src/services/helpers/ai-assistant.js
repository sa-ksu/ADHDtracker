/**
 * Помощники (Акакий, Альфред, Джарвис): отмена задач из чата, ИИ-чат через Supabase Edge Function и локальные пуши.
 */
(function() {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const HELPER_CHAT_URL = SUPABASE_URL + "/functions/v1/helper-chat";

  function tryHandleCancelIntent(raw) {
    const low = raw.toLowerCase().replace(/ё/g, "е");
    if (!/(отмен|удал|убер|убра|вычерк|не буду|уничтож)/.test(low)) return false;

    const stopWords = new Set(["отмени", "отменить", "удали", "удалить", "убери", "убрать", "дела", "дело", "задачу", "задачи", "пожалуйста", "сегодня", "все", "эти", "эту", "это", "не", "буду", "надо", "нужно", "мне", "просто"]);
    const stems = low.split(/[^а-яa-z0-9]+/)
      .filter(w => w.length >= 3 && !stopWords.has(w))
      .map(w => w.length > 5 ? w.slice(0, w.length - 1) : w);

    const td = todayStr();
    const removedNames = [];
    if (stems.length === 0 && /(все|эти)/.test(low)) {
      state.tasks = (state.tasks || []).filter(t => {
        if (t.date === td && !t.done) {
          removedNames.push(t.name);
          return false;
        }
        return true;
      });
    } else {
      state.tasks = (state.tasks || []).filter(t => {
        if (t.done) return true;
        const tLow = (t.name || "").toLowerCase().replace(/ё/g, "е");
        const tWords = tLow.split(/[^а-яa-z0-9]+/).filter(w => w.length >= 3);
        const hit = tWords.some(tw => stems.some(s => tw.includes(s) || s.includes(tw)));
        if (hit) {
          removedNames.push(t.name);
          return false;
        }
        return true;
      });
    }

    const msg = removedNames.length
      ? `Убрано из плана: ${[...new Set(removedNames)].join(", ")}.`
      : "Не нашёл подходящих невыполненных дел для отмены. Назовите ключевое слово из названия задачи.";
    if (removedNames.length) {
      saveState();
      if (typeof renderAll === "function") renderAll();
      showToast(msg);
    }
    if (typeof appendButlerChatBubble === "function") {
      appendButlerChatBubble("user", raw);
      appendButlerChatBubble("bot", msg);
    } else {
      const rb = document.getElementById("bc-reply-box");
      if (rb) rb.textContent = msg;
    }
    return true;
  }

  // ---------- ПОМОЩНИК: ИИ-ЧАТ, ДЕЙСТВИЯ И УМНЫЕ УВЕДОМЛЕНИЯ ---------- / ALFRED / JARVIS: HEADER RESTORE, AI CHAT, ACTIONS & LOCAL NOTIFICATIONS ----------
  function ensureHelperVisibleInHeader() {
    if (!state || !state.uiPrefs) return;
    const wrap = document.getElementById("corner-helper-wrap");
    if (!wrap) return;
    const show = state.uiPrefs.showHelperFab !== false;
    wrap.classList.toggle("dismissed", !show);
    wrap.style.display = show ? "inline-flex" : "none";
  }

  // Fix broken v11 buildContextualHelperPhrase (t.title -> t.name, t.isMed -> t.medKey, g.items -> g.subitems)
  window.buildContextualHelperPhrase = function () {
    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Помощник", persona: "alfred" };
    const p = (h && h.persona) || "alfred";
    const hName = (h && h.name) || "Помощник";
    const addr = (state.profile && state.profile.addressForm && state.profile.addressForm.trim()) || (state.profile && state.profile.name) || "";
    const addrSuf = addr ? `, ${addr}` : "";
    const hr = new Date().getHours();
    const td = todayStr();
    const openTasks = (state.tasks || []).filter((t) => !t.done && !t.failed && t.date === td && !t.medKey);
    const dueMeds = (state.tasks || []).filter((t) => !t.done && !t.failed && t.date === td && !!t.medKey);

    if (p === "cat") {
      if (dueMeds.length) return `Пора выпить «${dueMeds[0].name}». Не тяни.`;
      if (!openTasks.length) return hr >= 18 ? `На сегодня всё закрыто. Можно сворачиваться и спать.` : `Задач на сегодня нет. Тишина и покой.`;
      if (openTasks.length === 1) return `Осталось одно дело: «${openTasks[0].name}». Добей и отдыхай.`;
      return `Дел на сегодня: ${openTasks.length}. Начни с «${openTasks[0].name}».`;
    }

    if (dueMeds.length) {
      if (p === "akakiy") return `Напоминание: пора принять «${dueMeds[0].name}».`;
      if (p === "jarvis") return `${addr ? addr + ", а" : "А"}ктивное напоминание о приёме препарата: ${dueMeds[0].name}.`;
      return `Позвольте напомнить${addrSuf}: пора принять «${dueMeds[0].name}».`;
    }
    if (hr >= 18) {
      if (!openTasks.length) {
        if (p === "akakiy") return `Все дела на сегодня выполнены.`;
        if (p === "jarvis") return `Добрый вечер${addrSuf}. План дня выполнен полностью.`;
        return `Добрый вечер${addrSuf}. Безупречный день — все задачи закрыты.`;
      }
      const names = openTasks.slice(0, 3).map((t) => `«${t.name}»`).join(", ");
      if (p === "akakiy") return `Добрый вечер${addrSuf}! Осталось совсем чуть-чуть: ${names}. Может, закроем хоть одно?`;
      if (p === "jarvis") return `Добрый вечер${addrSuf}. Незакрытых задач: ${openTasks.length} (${names}).`;
      return `Добрый вечер${addrSuf}. На сегодня ещё значатся: ${names}.`;
    }
    if (openTasks.length) {
      if (p === "akakiy") return `В плане ${openTasks.length} дел. Следующее: «${openTasks[0].name}».`;
      if (p === "jarvis") return `${addr ? addr + ", а" : "А"}ктивных задач: ${openTasks.length}. Приоритет: «${openTasks[0].name}».`;
      return `К вашим услугам${addrSuf}. В плане на сегодня ${openTasks.length} дел, ближайшее — «${openTasks[0].name}».`;
    }
    return p === "akakiy" ? `${hName} на посту${addrSuf}! План чист.` : `На данный момент все задачи закрыты${addrSuf}.`;
  };

  function executeHelperActions(actions) {
    if (!Array.isArray(actions) || !actions.length) return;
    const td = todayStr();
    actions.forEach((act) => {
      if (!act || !act.type) return;
      if (act.type === "add_task" && act.name) {
        state.tasks.push({
          id: Date.now() + Math.random(),
          name: String(act.name).trim(),
          pts: (typeof window.isFarmEnabled === "function" ? window.isFarmEnabled() : true) ? (parseFloat(act.pts) || 5) : 0,
          done: false,
          date: act.date || td,
          time: act.time || "",
          highEnergy: false,
          postpones: 0
        });
      } else if (act.type === "complete_task" && act.query) {
        const q = String(act.query).toLowerCase();
        const t = (state.tasks || []).find((x) => !x.done && (x.name || "").toLowerCase().includes(q));
        if (t && typeof toggleTask === "function") toggleTask(t.id);
      } else if (act.type === "cancel_task" && act.query) {
        const q = String(act.query).toLowerCase();
        if (window.SyncPolicy) (state.tasks || []).filter((x) => !x.done && (x.name || "").toLowerCase().includes(q)).forEach((x) => SyncPolicy.noteDeleted(state, "tasks", x.id));
        state.tasks = (state.tasks || []).filter((x) => x.done || !(x.name || "").toLowerCase().includes(q));
      } else if (act.type === "add_reminder" && act.title) {
        if (!Array.isArray(state.reminders)) state.reminders = [];
        state.reminders.push({ id: Date.now() + Math.random(), title: String(act.title).trim(), freq: act.freq || "once", when: String(act.when || td) });
      } else if (act.type === "start_reader_timer") {
        const mins = Math.max(1, parseInt(act.minutes, 10) || 15);
        if (typeof readerTimerPresetMin !== "undefined") {
          readerTimerPresetMin = mins;
          readerTimerRemSec = mins * 60;
          state.readerTimerPresetMin = mins;
          if (typeof toggleReaderManualTimer === "function" && !readerTimerInterval) toggleReaderManualTimer();
        }
      }
    });
    saveState();
    if (typeof renderAll === "function") renderAll();
    scheduleNativeHelperNotifications();
  }

  // Clean helper chat modal (no analysis attachment clutter)
  function enhanceHelperChatModal() {
    const stray = document.getElementById("bc-attach-analysis-btn");
    if (stray && stray.parentNode) stray.parentNode.remove();
  }

  window.processButlerInput = async function () {
    const inp = document.getElementById("bc-user-msg");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return;

    if (typeof appendButlerChatBubble === "function") {
      appendButlerChatBubble("user", raw, { persist: true });
    }
    if (inp) inp.value = "";

    if (tryHandleCancelIntent(raw)) return;

    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const addr = (state.profile && state.profile.addressForm) || (state.profile && state.profile.name) || "";
    const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
    const ctx = {
      today: td,
      time: new Date().toTimeString().slice(0, 5),
      tasksToday: (state.tasks || []).filter((t) => t.date === td).map((t) => ({ name: t.name, done: t.done, failed: !!t.failed, time: t.time })),
      reminders: (state.reminders || []).slice(0, 10)
    };
    const recentHistory = (typeof getActiveHelperChatList === "function" ? getActiveHelperChatList() : [])
      .slice(-11, -1)
      .map((m) => ({ role: m.role === "user" ? "user" : "assistant", content: m.text }));

    const thinkingBubble = typeof appendButlerChatBubble === "function"
      ? appendButlerChatBubble("bot", "Думаю...", { persist: false })
      : null;

    try {
      const res = await fetch(HELPER_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
        body: JSON.stringify({
          message: raw,
          history: recentHistory,
          helperName: h.name || "Помощник",
          persona: h.persona || "alfred",
          addressForm: addr,
          context: ctx
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.reply) {
          if (thinkingBubble) thinkingBubble.textContent = data.reply;
          else if (typeof appendButlerChatBubble === "function") appendButlerChatBubble("bot", data.reply, { persist: false });
          if (typeof recordHelperChatMessage === "function") {
            recordHelperChatMessage("bot", data.reply);
            saveState();
          }
          executeHelperActions(data.actions || []);
          return;
        }
      }
    } catch (e) {}

    // Offline fallback
    if (thinkingBubble) thinkingBubble.remove();
    if (inp) inp.value = raw;
    if (typeof processButlerInputOffline === "function") processButlerInputOffline();
  };

  // Smart Native Local Notifications: cancel stale, fire ONLY for unfinished timed tasks & optional unfinished-tasks check-in, with cat icon
  function resolveNotifAt(logicalDs, timeStr) {
    if (!logicalDs || !timeStr) return null;
    const hNum = parseInt(String(timeStr).split(":")[0], 10);
    const wakeH = typeof getWakeHour === "function" ? getWakeHour() : 6;
    const wallDs = (!isNaN(hNum) && hNum < wakeH) ? addDaysToStr(logicalDs, 1) : logicalDs;
    const dt = new Date(`${wallDs}T${timeStr}:00`);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function formatAdvanceBody(remindBefore, timeStr, name) {
    const m = parseInt(remindBefore, 10) || 0;
    if (m >= 1440) return `Завтра в ${timeStr}: ${name}`;
    if (m === 60) return `Через 1 час (в ${timeStr}): ${name}`;
    if (m === 120) return `Через 2 часа (в ${timeStr}): ${name}`;
    if (m === 180) return `Через 3 часа (в ${timeStr}): ${name}`;
    if (m > 60) return `Через ${Math.round(m / 60)} ч (в ${timeStr}): ${name}`;
    return `Через ${m} мин (в ${timeStr}): ${name}`;
  }

  async function scheduleNativeHelperNotifications() {
    try {
      const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN || !state) return;

      try {
        const pending = await LN.getPending();
        if (pending && Array.isArray(pending.notifications) && pending.notifications.length) {
          await LN.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
        }
      } catch (e) {}

      if (state.uiPrefs && state.uiPrefs.showHelperFab === false) return;
      const perm = await LN.requestPermissions();
      if (!perm || perm.display !== "granted") return;

      const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Трекер2000", persona: "alfred" };
      const td = typeof logicalTodayStr === "function" ? logicalTodayStr() : todayStr();
      const horizonEnd = addDaysToStr(td, 14);
      const now = Date.now();
      const notifs = [];
      const seenKeys = new Set();
      let tid = 9100;

      // 1. Explicit unfinished timed tasks (today + up to 14 days ahead) with advance reminders
      const upcomingTimed = (state.tasks || []).filter((t) =>
        t.date && t.date >= td && t.date <= horizonEnd && !t.done && !t.failed && !t.hidden && t.time
      );
      upcomingTimed.forEach((t) => {
        const at = resolveNotifAt(t.date, t.time);
        if (!at) return;
        const advMin = parseInt(t.remindBefore, 10) || 0;
        if (advMin > 0) {
          const advAt = new Date(at.getTime() - advMin * 60000);
          const advKey = `adv|${t.date}|${t.time}|${advMin}|${t.name}`;
          if (advAt.getTime() > now && !seenKeys.has(advKey)) {
            seenKeys.add(advKey);
            notifs.push({
              id: tid++,
              title: h.name || "Трекер2000",
              body: formatAdvanceBody(advMin, t.time, t.name),
              smallIcon: "ic_stat_cat",
              schedule: { at: advAt }
            });
          }
        }
        // Fire exact-time reminder when no advance reminder is set, OR when reminded a full day ahead
        if (advMin === 0 || advMin >= 1440) {
          const key = `${t.date}|${t.time}|${t.name}`;
          if (at.getTime() > now && !seenKeys.has(key)) {
            seenKeys.add(key);
            notifs.push({
              id: tid++,
              title: h.name || "Трекер2000",
              body: `${t.medKey ? "Приём препарата" : "По расписанию"} (${t.time}): ${t.name}`,
              smallIcon: "ic_stat_cat",
              schedule: { at }
            });
          }
        }
      });

      // 2. Recurring & repeating tasks with time + daily check-in for today + next 3 days
      const eveningEnabled = !state.uiPrefs || state.uiPrefs.helperEveningNotif !== false;
      const targetHour = (state.uiPrefs && parseInt(state.uiPrefs.helperNotifHour, 10)) || 19;
      const hh = String(targetHour).padStart(2, "0");

      for (let offset = 0; offset <= 3; offset++) {
        const ds = addDaysToStr(td, offset);
        const dObj = new Date(ds + "T12:00:00");
        const dow = dObj.getDay();
        const dom = dObj.getDate();

        const dayExplicitOpen = (state.tasks || []).filter((t) => t.date === ds && !t.done && !t.failed && !t.hidden && !t.medKey);
        const dayRecOpen = [];

        (state.recurring || []).forEach((r) => {
          if (!(r.days || []).includes(dow)) return;
          const explicit = (state.tasks || []).find((t) => t.date === ds && (t.recId === r.id || t.name === r.name));
          if (explicit && (explicit.done || explicit.failed || explicit.hidden)) return;
          if (!explicit) dayRecOpen.push(r.name);
          if (!r.time) return;
          const key = `${ds}|${r.time}|${r.name}`;
          if (seenKeys.has(key)) return;
          const at = resolveNotifAt(ds, r.time);
          if (at && at.getTime() > now) {
            seenKeys.add(key);
            notifs.push({
              id: tid++,
              title: h.name || "Трекер2000",
              body: `Регулярная задача (${r.time}): ${r.name}`,
              smallIcon: "ic_stat_cat",
              schedule: { at }
            });
          }
        });

        if (offset > 0) {
          (state.tasks || []).forEach((t) => {
            if (!t.time || !t.repeat || t.repeat === "none") return;
            let hit = false;
            if (t.repeat === "daily") hit = true;
            else if (t.repeat === "weekly" && typeof t.repeatDow === "number") hit = (dow === t.repeatDow);
            else if (t.repeat === "monthly" && typeof t.repeatDom === "number") hit = (dom === t.repeatDom);
            if (!hit) return;
            const at = resolveNotifAt(ds, t.time);
            if (!at) return;
            const advMin = parseInt(t.remindBefore, 10) || 0;
            if (advMin > 0) {
              const advAt = new Date(at.getTime() - advMin * 60000);
              const advKey = `adv|${ds}|${t.time}|${advMin}|${t.name}`;
              if (advAt.getTime() > now && !seenKeys.has(advKey)) {
                seenKeys.add(advKey);
                notifs.push({
                  id: tid++,
                  title: h.name || "Трекер2000",
                  body: formatAdvanceBody(advMin, t.time, t.name),
                  smallIcon: "ic_stat_cat",
                  schedule: { at: advAt }
                });
              }
            }
            if (advMin === 0 || advMin >= 1440) {
              const key = `${ds}|${t.time}|${t.name}`;
              if (at.getTime() > now && !seenKeys.has(key)) {
                seenKeys.add(key);
                notifs.push({
                  id: tid++,
                  title: h.name || "Трекер2000",
                  body: `По расписанию (${t.time}): ${t.name}`,
                  smallIcon: "ic_stat_cat",
                  schedule: { at }
                });
              }
            }
          });
        }

        const totalOpenNames = dayExplicitOpen.map((x) => x.name).concat(dayRecOpen);
        if (eveningEnabled && totalOpenNames.length > 0) {
          const checkAt = new Date(`${ds}T${hh}:00:00`);
          if (!isNaN(checkAt.getTime()) && checkAt.getTime() > now) {
            notifs.push({
              id: 9001 + offset,
              title: h.name || "Трекер2000",
              body: totalOpenNames.length === 1
                ? `Незавершённая задача: ${totalOpenNames[0]}`
                : `Незавершённых задач: ${totalOpenNames.length}. Ближайшая: ${totalOpenNames[0]}`,
              smallIcon: "ic_stat_cat",
              schedule: { at: checkAt }
            });
          }
        }
      }

      if (notifs.length) {
        notifs.sort((a, b) => a.schedule.at.getTime() - b.schedule.at.getTime());
        await LN.schedule({ notifications: notifs.slice(0, 48) });
      }
    } catch (e) {}
  }

  window.ensureHelperVisibleInHeader = ensureHelperVisibleInHeader;
  window.enhanceHelperChatModal = enhanceHelperChatModal;
  window.scheduleNativeHelperNotifications = scheduleNativeHelperNotifications;
})();
