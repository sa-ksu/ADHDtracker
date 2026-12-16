/**
 * Мост Capacitor: шагомер, файлы и «поделиться», плюс полоска прогресса калорий.
 */
// ===== EXTRACTED: v12-native-bridge-patch =====
// ==================== 26. V12: CAPACITOR 7 REGISTERPLUGIN (PEDOMETER + FILESYSTEM + SHARE) & CALORIE PROGRESS BAR ====================
(function() {
  // ---------- 1. HELPER TO GET CAPACITOR 7 NATIVE PLUGINS WITHOUT BUNDLER ----------
  const _registeredPlugins = {};
  function getCapPlugin(name) {
    if (!window.Capacitor) return null;
    if (window.Capacitor.Plugins && window.Capacitor.Plugins[name]) {
      return window.Capacitor.Plugins[name];
    }
    if (_registeredPlugins[name]) return _registeredPlugins[name];
    if (typeof window.Capacitor.registerPlugin === "function") {
      try {
        const p = window.Capacitor.registerPlugin(name);
        if (p) {
          _registeredPlugins[name] = p;
          return p;
        }
      } catch (e) {}
    }
    return null;
  }

  function isNativeAndroid() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
    } catch (e) {
      return false;
    }
  }

  // (v12 sec 2 removed — replaced by NativeStepPlugin)

  // ---------- 3. NATIVE ANDROID JSON EXPORT & SHARE (FILESYSTEM + SHARE) ----------
  async function saveOrShareFileNative(fileName, textContent, shareTitle) {
    if (isNativeAndroid()) {
      const Filesystem = getCapPlugin("Filesystem");
      const Share = getCapPlugin("Share");
      if (Filesystem) {
        // First try writing to Documents so it stays on device, then offer Share sheet from Cache
        let savedPath = "";
        try {
          await Filesystem.writeFile({
            path: fileName,
            data: textContent,
            directory: "DOCUMENTS",
            encoding: "utf8"
          });
          savedPath = "Документы/" + fileName;
        } catch (docErr) {}

        if (Share) {
          try {
            const cacheRes = await Filesystem.writeFile({
              path: fileName,
              data: textContent,
              directory: "CACHE",
              encoding: "utf8"
            });
            const fileUri = cacheRes && cacheRes.uri ? cacheRes.uri : null;
            if (fileUri) {
              await Share.share({
                title: shareTitle || fileName,
                text: savedPath ? `Сохранено в ${savedPath}` : fileName,
                url: fileUri,
                dialogTitle: shareTitle || "Сохранить или отправить файл"
              });
              if (savedPath) showToast(`Копия сохранена в ${savedPath}`);
              return true;
            }
          } catch (shErr) {}
        }

        if (savedPath) {
          showToast(`Файл сохранён в ${savedPath}`);
          return true;
        }
      }
    }

    // Browser / fallback
    try {
      const blob = new Blob([textContent], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
      showToast(`Файл ${fileName} скачан`);
      return true;
    } catch (e) {
      uiAlert("Не удалось сохранить файл: " + (e && e.message ? e.message : String(e)));
      return false;
    }
  }

  window.exportBackup = async function() {
    state.lastBackupDate = todayStr();
    saveState();
    updateBackupStatusUI();
    const fileName = `tracker2000_backup_${todayStr()}.json`;
    const jsonStr = JSON.stringify(state, null, 2);
    await saveOrShareFileNative(fileName, jsonStr, "Резервная копия Трекер2000");
  };

  window.shareBackupToGoogleDrive = async function() {
    state.lastBackupDate = todayStr();
    saveState();
    updateBackupStatusUI();
    const fileName = `tracker2000_backup_${todayStr()}.json`;
    const jsonStr = JSON.stringify(state, null, 2);
    if (!isNativeAndroid()) {
      try {
        const file = new File([jsonStr], fileName, { type: "application/json" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Резервная копия Трекер2000" });
          return;
        }
      } catch (e) {}
    }
    await saveOrShareFileNative(fileName, jsonStr, "Поделиться копией Трекер2000");
  };

  // ---------- 4. CALORIE PROGRESS BAR (REPLACING INTERACTIVE RANGE SLIDER) ----------
  function updateTodayKcalBarV12() {
    const bar = document.getElementById("kcal-day-bar");
    if (!bar || typeof getKbzhuTargets !== "function") return;
    const td = todayStr();
    const tgt = getKbzhuTargets(td);
    const list = (state.foodLog || []).filter(e => e.date === td);
    const eatenK = list.reduce((s, it) => s + (it.kcal || 0), 0);
    const targetK = Math.max(1, tgt.targetKcal || 1500);
    const pct = Math.min(100, Math.max(0, Math.round((eatenK / targetK) * 100)));
    bar.style.width = pct + "%";
    bar.style.background = eatenK > targetK * 1.05
      ? "var(--danger)"
      : "linear-gradient(90deg, var(--accent-btn), var(--accent-mid))";
  }

  if (typeof window.renderTodayKcalWidget === "function") {
    const _origKcalW = window.renderTodayKcalWidget;
    window.renderTodayKcalWidget = function() {
      _origKcalW();
      updateTodayKcalBarV12();
    };
  }
  TodayScreen.after(updateTodayKcalBarV12);
  setTimeout(updateTodayKcalBarV12, 300);
})();
