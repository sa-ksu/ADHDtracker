/**
 * Помощники (Акакий, Альфред, Джарвис): отмена задач из чата, ИИ-чат через Supabase Edge Function и локальные пуши.
 */
(function() {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const HELPER_CHAT_URL = SUPABASE_URL + "/functions/v1/helper-chat";

  // ---------- 4. FIX BUTLER / AKAKY CANCEL & DELETE INTENT ----------
  const _origProcessButlerV2102 = window.processButlerInput;
  window.processButlerInput = function() {
    const inp = document.getElementById("bc-user-msg");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return;
    const low = raw.toLowerCase().replace(/ё/g, "е");

    const isCancelIntent = /(отмен|удал|убер|убра|вычерк|не буду|уничтож)/.test(low);
    if (!isCancelIntent) {
      if (typeof _origProcessButlerV2102 === "function") _origProcessButlerV2102();
      return;
    }

    const stopWords = new Set(["отмени", "отменить", "удали", "удалить", "убери", "убрать", "дела", "дело", "задачу", "задачи", "пожалуйста", "сегодня", "все", "эти", "эту", "это", "не", "буду", "надо", "нужно", "мне", "просто"]);
    const stems = low.split(/[^а-яa-z0-9]+/)
      .filter(w => w.length >= 3 && !stopWords.has(w))
      .map(w => w.length > 5 ? w.slice(0, w.length - 1) : w);

    const td = todayStr();
    const removedNames = [];
    const beforeCount = (state.tasks || []).length;

    if (stems.length === 0 && /(все|эти)/.test(low)) {
      // Cancel all uncompleted tasks for today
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

    const replyBox = document.getElementById("bc-reply-box");
    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Помощник" };
    if (removedNames.length) {
      saveState();
      if (typeof renderAll === "function") renderAll();
      const uniq = [...new Set(removedNames)];
      const msg = `Убрано из плана: ${uniq.join(", ")}.`;
      if (replyBox) { replyBox.style.display = "block"; replyBox.textContent = msg; }
      showToast(msg);
    } else {
      const msg = "Не нашёл подходящих невыполненных дел для отмены. Назови ключевое слово из названия задачи.";
      if (replyBox) { replyBox.style.display = "block"; replyBox.textContent = msg; }
    }
    if (inp) inp.value = "";
  };


  // ---------- 11. AKAKIY / ALFRED / JARVIS: HEADER RESTORE, AI CHAT, ACTIONS & LOCAL NOTIFICATIONS ----------
  function ensureHelperVisibleInHeader() {
    if (!state || !state.uiPrefs) return;
    const wrap = document.getElementById("corner-helper-wrap");
    if (wrap && state.uiPrefs.showHelperFab !== false) {
      wrap.classList.remove("dismissed");
      wrap.style.display = "inline-flex";
    }
  }

  // Fix broken v11 buildContextualHelperPhrase (t.title -> t.name, t.isMed -> t.medKey, g.items -> g.subitems)
  window.buildContextualHelperPhrase = function () {
    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const p = (h && h.persona) || "akakiy";
    const addr = (state.profile && state.profile.addressForm && state.profile.addressForm.trim()) || (state.profile && state.profile.name) || "хозяйка";
    const hr = new Date().getHours();
    const td = todayStr();
    const openTasks = (state.tasks || []).filter((t) => !t.done && t.date === td && !t.medKey);
    const dueMeds = (state.tasks || []).filter((t) => !t.done && t.date === td && !!t.medKey);

    if (dueMeds.length) {
      if (p === "akakiy") return `Ой, ${addr}, Акакий на часы глянул — не забудьте принять «${dueMeds[0].name}»!`;
      if (p === "jarvis") return `${addr}, активное напоминание о приёме препарата: ${dueMeds[0].name}.`;
      return `Позвольте напомнить, ${addr}: пора принять «${dueMeds[0].name}».`;
    }
    if (hr >= 18) {
      if (!openTasks.length) {
        if (p === "akakiy") return `Всё-всё закрыто, ${addr}! Акакий счастлив, можно отдыхать со спокойной душой.`;
        if (p === "jarvis") return `Добрый вечер, ${addr}. План дня выполнен полностью.`;
        return `Добрый вечер, ${addr}. Безупречный день — все задачи закрыты.`;
      }
      const names = openTasks.slice(0, 3).map((t) => `«${t.name}»`).join(", ");
      if (p === "akakiy") return `Добрый вечер, ${addr}! Осталось совсем чуть-чуть: ${names}. Может, закроем хоть одно, чтобы хвостов не копить?`;
      if (p === "jarvis") return `Добрый вечер, ${addr}. Незакрытых задач: ${openTasks.length} (${names}).`;
      return `Добрый вечер, ${addr}. На сегодня ещё значатся: ${names}.`;
    }
    if (openTasks.length) {
      if (p === "akakiy") return `${addr}, Акакий всё записал: в плане ${openTasks.length} дел, начнём с «${openTasks[0].name}»?`;
      if (p === "jarvis") return `${addr}, активных задач: ${openTasks.length}. Приоритет: «${openTasks[0].name}».`;
      return `К вашим услугам, ${addr}. В плане на сегодня ${openTasks.length} дел, ближайшее — «${openTasks[0].name}».`;
    }
    return p === "akakiy" ? `Акакий на посту, ${addr}! План чист, как стёклышко.` : `На данный момент все задачи закрыты, ${addr}.`;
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

  // Wire helper chat to Supabase Edge Function helper-chat + paperclip for attaching analyses
  function enhanceHelperChatModal() {
    const msgEl = document.getElementById("bc-user-msg");
    if (!msgEl || document.getElementById("bc-attach-analysis-btn")) return;
    const bar = document.createElement("div");
    bar.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:8px;";
    bar.innerHTML = `
      <label id="bc-attach-analysis-btn" class="btn btn-ghost btn-pill" style="cursor:pointer; font-size:11px; padding:4px 9px;">
        <span>📎 Прикрепить анализ</span>
        <input type="file" accept="image/*,.pdf,.doc,.docx,.txt" style="display:none;" onchange="handleMedicalFileUpload(this)">
      </label>
      <span style="font-size:10.5px; color:var(--text-muted);">ИИ-помощник (OpenRouter)</span>
    `;
    msgEl.parentNode.insertBefore(bar, msgEl);
  }

  const _origProcessButler = window.processButlerInput;
  window.processButlerInput = async function () {
    const inp = document.getElementById("bc-user-msg");
    const replyBox = document.getElementById("bc-reply-box");
    const raw = inp ? inp.value.trim() : "";
    if (!raw) return;

    const h = typeof getActiveHelper === "function" ? getActiveHelper() : { persona: "akakiy" };
    const addr = (state.profile && state.profile.addressForm) || (state.profile && state.profile.name) || "хозяйка";
    const td = todayStr();
    const ctx = {
      today: td,
      time: new Date().toTimeString().slice(0, 5),
      tasksToday: (state.tasks || []).filter((t) => t.date === td).map((t) => ({ name: t.name, done: t.done, time: t.time })),
      reminders: (state.reminders || []).slice(0, 10)
    };

    if (replyBox) replyBox.textContent = "Думаю...";
    if (inp) inp.value = "";

    try {
      const res = await fetch(HELPER_CHAT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY },
        body: JSON.stringify({ message: raw, persona: h.persona || "akakiy", addressForm: addr, context: ctx })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.reply) {
          if (replyBox) replyBox.textContent = data.reply;
          executeHelperActions(data.actions || []);
          if (typeof summonButler === "function") summonButler(data.reply);
          return;
        }
      }
    } catch (e) {}

    // Offline fallback to local handler
    if (inp) inp.value = raw;
    if (typeof _origProcessButler === "function") _origProcessButler();
  };

  // Native Local Notifications (4 daily check-ins + exact times for tasks/meds)
  async function scheduleNativeHelperNotifications() {
    try {
      const LN = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
      if (!LN || !state || state.uiPrefs?.showHelperFab === false) return;
      const perm = await LN.requestPermissions();
      if (!perm || perm.display !== "granted") return;

      const h = typeof getActiveHelper === "function" ? getActiveHelper() : { name: "Акакий", persona: "akakiy" };
      const addr = (state.profile && state.profile.addressForm) || "хозяйка";
      const notifs = [
        { id: 9001, title: h.name, body: `Доброе утро, ${addr}! Пора взглянуть на план дня.`, schedule: { on: { hour: 9, minute: 0 }, repeats: true } },
        { id: 9002, title: h.name, body: `${addr}, середина дня — проверим, что уже закрыто?`, schedule: { on: { hour: 14, minute: 0 }, repeats: true } },
        { id: 9003, title: h.name, body: `Добрый вечер, ${addr}. Остались дела на сегодня — загляни в трекер.`, schedule: { on: { hour: 18, minute: 0 }, repeats: true } },
        { id: 9004, title: h.name, body: `${addr}, вечерняя сверка: отметим выполненное и можно отдыхать.`, schedule: { on: { hour: 21, minute: 0 }, repeats: true } }
      ];

      const td = todayStr();
      const now = Date.now();
      let tid = 9100;
      (state.tasks || []).filter((t) => t.date === td && !t.done && t.time).forEach((t) => {
        const at = new Date(`${td}T${t.time}:00`);
        if (at.getTime() > now) {
          notifs.push({ id: tid++, title: h.name, body: `${t.medKey ? "Приём лекарства" : "По расписанию"} (${t.time}): ${t.name}`, schedule: { at } });
        }
      });

      await LN.schedule({ notifications: notifs });
    } catch (e) {}
  }


  window.ensureHelperVisibleInHeader = ensureHelperVisibleInHeader;
  window.enhanceHelperChatModal = enhanceHelperChatModal;
  window.scheduleNativeHelperNotifications = scheduleNativeHelperNotifications;
})();
