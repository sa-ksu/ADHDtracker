/**
 * Вкладка «Данные» в профиле: бэкап не висит на общем экране настроек.
 */
// ==================== V2.10.1: PROFILE "DATA" TAB SUPPORT ====================
(function() {
  const _origSwitchSetTabV2101 = window.switchSettingsTab;
  window.switchSettingsTab = function(tab) {
    if (typeof _origSwitchSetTabV2101 === "function") {
      _origSwitchSetTabV2101(tab);
    }
    const allTabs = ["general", "reminders", "themes", "vault", "data"];
    allTabs.forEach(k => {
      const btn = document.getElementById("set-tab-" + k);
      const pane = document.getElementById("set-pane-" + k);
      if (btn) btn.classList.toggle("active", k === tab);
      if (pane) pane.style.display = k === tab ? "block" : "none";
    });
    const activePane = document.getElementById("set-pane-" + tab);
    if (activePane) activePane.scrollTop = 0;
    if (tab === "data" && typeof renderSnapshotsList === "function") {
      renderSnapshotsList();
    }
  };
})();
