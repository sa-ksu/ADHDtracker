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
    if (tryHandleCancelIntent(raw)) { if (inp) inp.value = ""; return; }

    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const addr = (state.profile && state.profile.addressForm) || (state.profile && state.profile.name) || "";
    const td = todayStr();
    const ctx = {
      today: td,
      time: new Date().toTimeString().slice(0, 5),
      tasksToday: (state.tasks || []).filter((t) => t.date === td).map((t) => ({ name: t.name, done: t.done, time: t.time })),
      reminders: (state.reminders || []).slice(0, 10)
    };

    if (typeof appendButlerChatBubble === "function") {
      appendButlerChatBubble("user", raw);
    }
    const thinkingBubble = typeof appendButlerChatBubble === "function"
      ? appendButlerChatBubble("bot", "Думаю...")
      : document.getElementById("bc-reply-box");
    if (inp) inp.value = "";

    try {
      const res = await fetch(HELPER_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
        body: JSON.stringify({ message: raw, helperName: h.name || "Помощник", persona: h.persona || "alfred", addressForm: addr, context: ctx })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.reply) {
          if (thinkingBubble) thinkingBubble.textContent = data.reply;
          executeHelperActions(data.actions || []);
          return;
        }
      }
    } catch (e) {}

    // Offline fallback to local handler
    if (thinkingBubble && thinkingBubble.id !== "bc-reply-box") thinkingBubble.remove();
    if (inp) inp.value = raw;
    if (typeof processButlerInputOffline === "function") processButlerInputOffline();
  };

  // Smart Native Local Notifications: cancel stale, fire ONLY for unfinished timed tasks & optional unfinished-tasks check-in, with cat icon
  async function scheduleNativeHelperNotifications() {
    try {
      const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN || !state) return;

      // Always clear previously scheduled notifications first so completed tasks never fire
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
      const td = todayStr();
      const now = Date.now();
      const notifs = [];

      // 1. Exact-time notifications for unfinished tasks & meds today
      let tid = 9100;
      const unfinishedToday = (state.tasks || []).filter((t) => t.date === td && !t.done && !t.failed);
      unfinishedToday.filter((t) => t.time).forEach((t) => {
        const at = new Date(`${td}T${t.time}:00`);
        if (!isNaN(at.getTime()) && at.getTime() > now) {
          notifs.push({
            id: tid++,
            title: h.name || "Трекер2000",
            body: `${t.medKey ? "Приём лекарства" : "По плану"} (${t.time}): ${t.name}`,
            smallIcon: "ic_stat_cat",
            schedule: { at }
          });
        }
      });

      // 2. Single reminder at chosen hour ONLY if there are unfinished tasks left today
      const eveningEnabled = !state.uiPrefs || state.uiPrefs.helperEveningNotif !== false;
      const openNonMed = unfinishedToday.filter((t) => !t.medKey);
      if (eveningEnabled && openNonMed.length > 0) {
        const targetHour = (state.uiPrefs && parseInt(state.uiPrefs.helperNotifHour, 10)) || 19;
        const hh = String(targetHour).padStart(2, "0");
        const checkAt = new Date(`${td}T${hh}:00:00`);
        if (!isNaN(checkAt.getTime()) && checkAt.getTime() > now) {
          const cnt = openNonMed.length;
          notifs.push({
            id: 9001,
            title: h.name || "Трекер2000",
            body: cnt === 1
              ? `На сегодня осталась 1 задача: ${openNonMed[0].name}`
              : `На сегодня остались невыполненные дела (${cnt}). Ближайшее: ${openNonMed[0].name}`,
            smallIcon: "ic_stat_cat",
            schedule: { at: checkAt }
          });
        }
      }

      if (notifs.length) {
        await LN.schedule({ notifications: notifs });
      }
    } catch (e) {}
  }

  window.ensureHelperVisibleInHeader = ensureHelperVisibleInHeader;
  window.enhanceHelperChatModal = enhanceHelperChatModal;
  window.scheduleNativeHelperNotifications = scheduleNativeHelperNotifications;
})();
