// ==================== V2.10.4: AUTH PASSWORD EYE + DEEP-LINK PASSWORD RESET ====================
(function () {
  const SUPABASE_URL = "https://fsgeuxisqvndditsdtli.supabase.co";
  const SUPABASE_KEY = "sb_publishable_KfVf66EX-x6srIjRzTvS6w_o_fvtcF1";
  const DEEP_LINK_RESET = "tracker2000://reset-password";

  let authSb = null;
  function getAuthSb() {
    if (window.__t2000Supabase) return window.__t2000Supabase;
    if (authSb) return authSb;
    if (window.supabase && typeof window.supabase.createClient === "function") {
      authSb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storage: window.localStorage,
        },
      });
      window.__t2000Supabase = authSb;
    }
    return authSb;
  }

  function isNativeApp() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  window.translateAuthError = function translateAuthError(raw) {
    const m = String(raw || "").toLowerCase();
    if (m.includes("rate limit") || m.includes("over_email_send_rate_limit") || m.includes("too many requests")) {
      return "Слишком много писем за час (лимит Supabase). Подожди 15–30 минут и попробуй снова.";
    }
    if (m.includes("invalid login credentials")) return "Неверная почта или пароль.";
    if (m.includes("email not confirmed")) return "Почта ещё не подтверждена — проверь входящие.";
    if (m.includes("redirect") && m.includes("not allowed")) {
      return "В Supabase не добавлен Redirect URL: tracker2000://reset-password";
    }
    if (m.includes("password should be at least")) return "Пароль должен быть не короче 6 символов.";
    return raw || "Неизвестная ошибка авторизации.";
  }

  function attachPasswordEye(inputEl) {
    if (!inputEl || inputEl.dataset.eyeAttached === "1") return;
    inputEl.dataset.eyeAttached = "1";

    const wrap = document.createElement("div");
    wrap.style.cssText = "position:relative; width:100%; margin-bottom:10px;";
    inputEl.parentNode.insertBefore(wrap, inputEl);
    wrap.appendChild(inputEl);
    inputEl.style.marginBottom = "0";
    inputEl.style.paddingRight = "40px";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", "Показать или скрыть пароль");
    btn.style.cssText =
      "position:absolute; right:6px; top:50%; transform:translateY(-50%); width:30px; height:30px; border:none; background:transparent; color:var(--text-muted); cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0;";

    const eyeOpen =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    const eyeOff =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

    btn.innerHTML = eyeOpen;
    btn.onclick = () => {
      const hidden = inputEl.type === "password";
      inputEl.type = hidden ? "text" : "password";
      btn.innerHTML = hidden ? eyeOff : eyeOpen;
    };
    wrap.appendChild(btn);
  }

  function ensureNewPasswordModal() {
    if (document.getElementById("modal-new-password")) return;
    const div = document.createElement("div");
    div.id = "modal-new-password";
    div.className = "modal-backdrop";
    div.style.cssText = "align-items:center; z-index:4900;";
    div.innerHTML = `
      <div class="modal-sheet" style="max-width:400px;">
        <div class="modal-title">
          <span>Новый пароль</span>
          <button class="btn btn-ghost btn-pill" type="button" onclick="closeModal('modal-new-password')">✕</button>
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px; line-height:1.45;">
          Придумай новый пароль для аккаунта Трекер2000 (минимум 6 символов).
        </div>
        <label class="label">Новый пароль</label>
        <input type="password" id="np-pass-1" class="input" placeholder="Минимум 6 символов" autocomplete="new-password">
        <label class="label">Повтори новый пароль</label>
        <input type="password" id="np-pass-2" class="input" placeholder="Повтори пароль" autocomplete="new-password">
        <div id="np-error-box" style="display:none; font-size:11.5px; color:var(--danger); margin-bottom:10px;"></div>
        <button class="btn" id="btn-np-submit" type="button" onclick="submitNewPassword()">Сохранить новый пароль</button>
      </div>
    `;
    document.body.appendChild(div);
    attachPasswordEye(document.getElementById("np-pass-1"));
    attachPasswordEye(document.getElementById("np-pass-2"));
  }

  window.openNewPasswordModal = function () {
    ensureNewPasswordModal();
    const p1 = document.getElementById("np-pass-1");
    const p2 = document.getElementById("np-pass-2");
    const err = document.getElementById("np-error-box");
    if (p1) p1.value = "";
    if (p2) p2.value = "";
    if (err) {
      err.style.display = "none";
      err.textContent = "";
    }
    if (typeof closeModal === "function") closeModal("modal-auth");
    if (typeof openModal === "function") openModal("modal-new-password");
  };

  window.submitNewPassword = async function () {
    const sb = getAuthSb();
    const p1 = (document.getElementById("np-pass-1")?.value || "").trim();
    const p2 = (document.getElementById("np-pass-2")?.value || "").trim();
    const err = document.getElementById("np-error-box");
    const btn = document.getElementById("btn-np-submit");

    const showErr = (t) => {
      if (err) {
        err.textContent = t;
        err.style.display = "block";
      }
    };

    if (!sb) return showErr("Нет подключения к облаку.");
    if (p1.length < 6) return showErr("Пароль должен быть не короче 6 символов.");
    if (p1 !== p2) return showErr("Пароли не совпадают.");

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Сохраняю...";
    }
    try {
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) {
        showErr(translateAuthError(error.message));
      } else {
        if (typeof closeModal === "function") closeModal("modal-new-password");
        if (typeof showToast === "function") showToast("Пароль успешно изменён");
      }
    } catch (e) {
      showErr("Ошибка сети. Проверь интернет и попробуй ещё раз.");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Сохранить новый пароль";
      }
    }
  };

  window.sendPasswordReset = async function () {
    const sb = getAuthSb();
    if (!sb) return uiAlert("Нет подключения к сети.");
    const emailInput = (document.getElementById("auth-email")?.value || "").trim();
    const email = emailInput || (await uiPrompt("Введи почту, на которую зарегистрирован аккаунт:", "", "Восстановление пароля"));
    if (!email || !email.includes("@")) return uiAlert("Введи корректный Email.");

    const redirectTo = isNativeApp()
      ? DEEP_LINK_RESET
      : window.location.origin + window.location.pathname;

    try {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) return uiAlert(translateAuthError(error.message));
      uiAlert(
        "Письмо отправлено на " +
          email +
          ". Открой его на телефоне и нажми на ссылку — приложение откроется и предложит ввести новый пароль. Если письма нет, проверь папку «Спам»."
      );
    } catch (e) {
      uiAlert("Не удалось отправить письмо. Проверь интернет.");
    }
  };

  async function handleRecoveryUrl(rawUrl) {
    if (!rawUrl || !rawUrl.includes("reset-password")) return;
    const sb = getAuthSb();
    if (!sb) return;
    try {
      const hashIdx = rawUrl.indexOf("#");
      const queryIdx = rawUrl.indexOf("?");
      const hashParams = hashIdx >= 0 ? new URLSearchParams(rawUrl.slice(hashIdx + 1)) : new URLSearchParams();
      const queryStr = queryIdx >= 0 ? rawUrl.slice(queryIdx + 1, hashIdx >= 0 ? hashIdx : undefined) : "";
      const queryParams = new URLSearchParams(queryStr);

      const accessToken = hashParams.get("access_token");
      const refreshToken = hashParams.get("refresh_token");
      const code = queryParams.get("code");

      if (accessToken && refreshToken) {
        const { error } = await sb.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        if (!error) window.openNewPasswordModal();
        else uiAlert(translateAuthError(error.message));
      } else if (code) {
        const { error } = await sb.auth.exchangeCodeForSession(code);
        if (!error) window.openNewPasswordModal();
        else uiAlert(translateAuthError(error.message));
      }
    } catch (e) {
      uiAlert("Не удалось обработать ссылку сброса пароля.");
    }
  }

  function initAuthFix() {
    attachPasswordEye(document.getElementById("auth-password"));
    ensureNewPasswordModal();

    const sb = getAuthSb();
    if (sb) {
      sb.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") {
          window.openNewPasswordModal();
        }
      });
    }

    if (window.location.hash && window.location.hash.includes("type=recovery")) {
      window.openNewPasswordModal();
    }

    try {
      const CapApp =
        (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) ||
        (window.Capacitor && typeof window.Capacitor.registerPlugin === "function" && window.Capacitor.registerPlugin("App"));
      if (CapApp && typeof CapApp.getLaunchUrl === "function") {
        CapApp.getLaunchUrl().then((res) => { if (res && res.url) handleRecoveryUrl(res.url); }).catch(() => {});
      }
      if (CapApp && typeof CapApp.addListener === "function") {
        CapApp.addListener("appUrlOpen", (data) => {
          if (data && data.url) handleRecoveryUrl(data.url);
        });
      }
    } catch (e) {}
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAuthFix);
  } else {
    initAuthFix();
  }
})();

// --- Проверка ссылки сброса пароля при холодном старте приложения ---
(function() {
  // Cold-start deep link check for password reset
  async function checkColdStartRecoveryLink() {
    try {
      const CapApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
      if (CapApp && typeof CapApp.getLaunchUrl === "function") {
        const res = await CapApp.getLaunchUrl();
        if (res && res.url && res.url.includes("reset-password") && typeof window.openNewPasswordModal === "function") {
          window.openNewPasswordModal();
        }
      }
    } catch (e) {}
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", checkColdStartRecoveryLink);
  } else {
    setTimeout(checkColdStartRecoveryLink, 400);
  }
})();
