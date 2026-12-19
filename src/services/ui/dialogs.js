/**
 * Кастомные модальные диалоги (uiAlert, uiConfirm, uiPrompt) вместо системных alert/confirm/prompt.
 */
(function() {
  // ---------- 1. CUSTOM DIALOGS ----------
  let _uidResolve = null;
  function _closeUiDialog(val) {
    const bd = document.getElementById("modal-ui-dialog");
    if (bd) bd.classList.remove("show");
    const r = _uidResolve;
    _uidResolve = null;
    if (r) r(val);
  }
  function _openUiDialog(mode, msg, defVal, title) {
    return new Promise(resolve => {
      _uidResolve = resolve;
      const bd = document.getElementById("modal-ui-dialog");
      const tEl = document.getElementById("uid-title");
      const mEl = document.getElementById("uid-msg");
      const inp = document.getElementById("uid-input");
      const bCancel = document.getElementById("uid-btn-cancel");
      const bOk = document.getElementById("uid-btn-ok");

      tEl.textContent = title || (mode === "confirm" ? "Подтверждение" : mode === "prompt" ? "Ввод данных" : "Уведомление");
      mEl.textContent = String(msg || "");
      inp.style.display = mode === "prompt" ? "block" : "none";
      bCancel.style.display = mode === "alert" ? "none" : "inline-flex";
      bOk.textContent = mode === "confirm" ? "Да" : "Готово";

      if (mode === "prompt") {
        inp.value = defVal !== undefined && defVal !== null ? String(defVal) : "";
        setTimeout(() => { inp.focus(); inp.select(); }, 40);
      }

      bOk.onclick = () => _closeUiDialog(mode === "prompt" ? inp.value : true);
      bCancel.onclick = () => _closeUiDialog(mode === "prompt" ? null : false);
      inp.onkeydown = (e) => {
        if (e.key === "Enter") { e.preventDefault(); bOk.click(); }
        if (e.key === "Escape") { e.preventDefault(); bCancel.click(); }
      };
      bd.classList.add("show");
    });
  }
  window.uiAlert = function(msg, title) { return _openUiDialog("alert", msg, "", title || "Уведомление"); };
  window.uiConfirm = function(msg, title) { return _openUiDialog("confirm", msg, "", title || "Подтверждение"); };
  window.uiPrompt = function(msg, defVal, title) { return _openUiDialog("prompt", msg, defVal || "", title || "Ввод"); };

})();
