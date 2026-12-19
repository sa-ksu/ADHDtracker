/**
 * Встроенный HSL + HEX пикер цветов для конструктора тем.
 */
(function() {
  // ---------- 4. CUSTOM HSL + HEX COLOR PICKER (REPLACES NATIVE ANDROID COLOR GRID) ----------
  let activeColorInputId = null;

  function hexToHsl(hex) {
    let hStr = (hex || "#121316").replace("#", "").trim();
    if (hStr.length === 3) hStr = hStr.split("").map(c => c + c).join("");
    if (!/^[0-9a-f]{6}$/i.test(hStr)) hStr = "121316";
    const r = parseInt(hStr.slice(0, 2), 16) / 255;
    const g = parseInt(hStr.slice(2, 4), 16) / 255;
    const b = parseInt(hStr.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return "#" + [f(0), f(8), f(4)].map(x => Math.round(255 * x).toString(16).padStart(2, "0")).join("");
  }

  function updateHslPickerUI(h, s, l, pushToInput = true) {
    const hex = hslToHex(h, s, l);
    const prev = document.getElementById("hsl-preview-bar");
    const hexLbl = document.getElementById("hsl-preview-hex");
    const infoLbl = document.getElementById("hsl-preview-info");
    const hVal = document.getElementById("hsl-h-val");
    const sVal = document.getElementById("hsl-s-val");
    const lVal = document.getElementById("hsl-l-val");
    const sRange = document.getElementById("hsl-s");
    const lRange = document.getElementById("hsl-l");
    const hexInp = document.getElementById("hsl-hex-input");

    if (prev) {
      prev.style.background = hex;
      prev.style.color = l > 55 ? "#151515" : "#f5f5f5";
    }
    if (hexLbl) hexLbl.textContent = hex.toUpperCase();
    if (infoLbl) infoLbl.textContent = `H:${h}° S:${s}% L:${l}%`;
    if (hVal) hVal.textContent = `${h}°`;
    if (sVal) sVal.textContent = `${s}%`;
    if (lVal) lVal.textContent = `${l}%`;
    if (sRange) sRange.style.background = `linear-gradient(to right, hsl(${h},0%,${l}%), hsl(${h},100%,${l}%))`;
    if (lRange) lRange.style.background = `linear-gradient(to right, #000, hsl(${h},${s}%,50%), #fff)`;
    if (hexInp && document.activeElement !== hexInp) hexInp.value = hex.toUpperCase();

    if (pushToInput && activeColorInputId) {
      const target = document.getElementById(activeColorInputId);
      if (target) {
        target.value = hex;
        target.setAttribute("value", hex);
        if (typeof window.previewCustomTheme === "function") window.previewCustomTheme();
      }
    }
  }

  window.openHslColorPicker = function(inputId, labelText) {
    const target = document.getElementById(inputId);
    if (!target) return;
    activeColorInputId = inputId;
    const titleEl = document.getElementById("hsl-picker-title");
    if (titleEl) titleEl.textContent = labelText || "Подбор оттенка";
    const { h, s, l } = hexToHsl(target.value);
    const hEl = document.getElementById("hsl-h");
    const sEl = document.getElementById("hsl-s");
    const lEl = document.getElementById("hsl-l");
    if (hEl) hEl.value = h;
    if (sEl) sEl.value = s;
    if (lEl) lEl.value = l;
    updateHslPickerUI(h, s, l, false);
    openModal("modal-hsl-picker");
  };

  function bindHslControls() {
    const hEl = document.getElementById("hsl-h");
    const sEl = document.getElementById("hsl-s");
    const lEl = document.getElementById("hsl-l");
    const hexInp = document.getElementById("hsl-hex-input");
    const onSlide = () => {
      updateHslPickerUI(
        parseInt(hEl.value, 10) || 0,
        parseInt(sEl.value, 10) || 0,
        parseInt(lEl.value, 10) || 0,
        true
      );
    };
    if (hEl) hEl.addEventListener("input", onSlide);
    if (sEl) sEl.addEventListener("input", onSlide);
    if (lEl) lEl.addEventListener("input", onSlide);
    if (hexInp) {
      hexInp.addEventListener("input", () => {
        const v = hexInp.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          const { h, s, l } = hexToHsl(v);
          if (hEl) hEl.value = h;
          if (sEl) sEl.value = s;
          if (lEl) lEl.value = l;
          updateHslPickerUI(h, s, l, true);
        }
      });
    }

    // Intercept clicks on all 6 theme color inputs so Android's ugly grid picker never opens
    const labels = {
      "cth-bg": "Фон экрана",
      "cth-card": "Карточки",
      "cth-input": "Поля ввода",
      "cth-btn": "Кнопки / Акцент",
      "cth-shift": "Выделение задач",
      "cth-text": "Основной текст"
    };
    Object.keys(labels).forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("click", (e) => {
        e.preventDefault();
        window.openHslColorPicker(id, labels[id]);
      });
    });
  }

  bindHslControls();
})();
