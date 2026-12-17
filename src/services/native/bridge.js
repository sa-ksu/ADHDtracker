/**
 * Мост Capacitor 7: доступ к нативным плагинам, экспорт и отправка резервных копий на Android.
 */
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

})();
