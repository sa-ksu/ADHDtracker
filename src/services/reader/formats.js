/**
 * Разбор книги в главы: FB2 (включая windows-1251 и zip), EPUB, DOCX, RTF, PDF, DOC, TXT, MD, HTML.
 */
// ==================== V2.0.8: UNIVERSAL BOOK PARSER (FB2+CP1251, FB2.ZIP, EPUB, DOCX, RTF, PDF, DOC, TXT, MD, HTML) ====================
(function() {
  // ---------- 1. SMART ENCODING DETECTION (UTF-8 / WINDOWS-1251 / UTF-16 / KOI8-R) ----------
  function decodeBytesSmart(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (!bytes.length) return "";

    // Check BOM
    if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      return new TextDecoder("utf-8").decode(bytes.subarray(3));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      return new TextDecoder("utf-16le").decode(bytes.subarray(2));
    }
    if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      return new TextDecoder("utf-16be").decode(bytes.subarray(2));
    }

    // Peek ASCII head for XML encoding="..."
    const headLen = Math.min(bytes.length, 512);
    let headAscii = "";
    for (let i = 0; i < headLen; i++) headAscii += String.fromCharCode(bytes[i]);
    const encMatch = headAscii.match(/encoding\s*=\s*["']([^"']+)["']/i);
    if (encMatch) {
      const rawEnc = encMatch[1].trim().toLowerCase();
      let normEnc = rawEnc;
      if (rawEnc === "cp1251" || rawEnc === "win-1251" || rawEnc === "windows-1251") normEnc = "windows-1251";
      else if (rawEnc === "koi8-r" || rawEnc === "koi8r") normEnc = "koi8-r";
      try {
        return new TextDecoder(normEnc).decode(bytes);
      } catch (e) {}
    }

    // Try strict UTF-8 first; if invalid bytes exist, fallback to windows-1251
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (e) {
      try {
        return new TextDecoder("windows-1251").decode(bytes);
      } catch (e2) {
        return new TextDecoder("utf-8").decode(bytes);
      }
    }
  }

  function decodeHtmlEntities(str) {
    return str
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }

  function splitLongTextToChapters(text, defaultTitle) {
    const clean = (text || "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!clean) return [];
    const CHUNK = 18000;
    if (clean.length <= CHUNK) {
      return [{ title: defaultTitle || "Текст", text: clean, charOffset: 0 }];
    }
    const chapters = [];
    let pos = 0, idx = 1;
    while (pos < clean.length) {
      let end = Math.min(clean.length, pos + CHUNK);
      if (end < clean.length) {
        const nl = clean.lastIndexOf("\n\n", end);
        if (nl > pos + 4000) end = nl;
      }
      chapters.push({ title: `Часть ${idx++}`, text: clean.slice(pos, end).trim(), charOffset: pos });
      pos = end;
    }
    return chapters;
  }

  // ---------- 2. RESILIENT FB2 PARSER (DOM + REGEX FALLBACK FOR BROKEN XML) ----------
  function parseFb2Smart(xmlStr, fallbackTitle) {
    let bookTitle = fallbackTitle;
    let chapters = [];

    // Strip invalid XML control chars
    const safeXml = (xmlStr || "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");

    try {
      const doc = new DOMParser().parseFromString(safeXml, "text/xml");
      const parseErr = doc.querySelector("parsererror");
      if (!parseErr) {
        const tEl = doc.querySelector("book-title");
        if (tEl && tEl.textContent.trim()) bookTitle = tEl.textContent.trim();
        const bodies = [...doc.querySelectorAll("body")];
        const mainBody = bodies.find(b => !b.getAttribute("name")) || bodies[0];
        if (mainBody) {
          const sections = [...mainBody.querySelectorAll(":scope > section")];
          if (sections.length) {
            let offset = 0;
            sections.forEach((sec, idx) => {
              const stEl = sec.querySelector(":scope > title");
              const chTitle = stEl ? stEl.textContent.replace(/\s+/g, " ").trim() : `Глава ${idx + 1}`;
              const paras = [...sec.querySelectorAll("p, v, subtitle, text-author")]
                .map(p => p.textContent.replace(/\s+/g, " ").trim())
                .filter(Boolean);
              if (paras.length) {
                const txt = paras.join("\n\n");
                chapters.push({ title: chTitle, text: txt, charOffset: offset });
                offset += txt.length;
              }
            });
          } else {
            const paras = [...mainBody.querySelectorAll("p, v, subtitle")]
              .map(p => p.textContent.replace(/\s+/g, " ").trim())
              .filter(Boolean);
            if (paras.length) chapters = splitLongTextToChapters(paras.join("\n\n"), bookTitle);
          }
        }
      }
    } catch (e) {}

    // Regex fallback if XML had broken tags (very common in Russian FB2 libraries)
    if (!chapters.length) {
      const btM = safeXml.match(/<book-title[^>]*>([\s\S]*?)<\/book-title>/i);
      if (btM && btM[1]) bookTitle = decodeHtmlEntities(btM[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()) || fallbackTitle;
      const bodyM = safeXml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const bodyChunk = bodyM ? bodyM[1] : safeXml;
      const pMatches = bodyChunk.match(/<(?:p|v|subtitle)[^>]*>([\s\S]*?)<\/(?:p|v|subtitle)>/gi) || [];
      const paras = pMatches
        .map(m => decodeHtmlEntities(m.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()))
        .filter(Boolean);
      if (paras.length) {
        chapters = splitLongTextToChapters(paras.join("\n\n"), bookTitle);
      }
    }

    return { title: bookTitle, chapters };
  }

  // ---------- 3. RTF PARSER WITH CP1251 HEX ESCAPES ----------
  const cp1251Decoder = (() => {
    try { return new TextDecoder("windows-1251"); } catch (e) { return null; }
  })();

  function parseRtfSmart(rtfStr, fallbackTitle) {
    let s = rtfStr || "";
    // Remove header groups like fonttbl, colortbl, stylesheet
    s = s.replace(/\{\\\*(?:[^{}]|\{[^{}]*\})*\}/g, "");
    s = s.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict)(?:[^{}]|\{[^{}]*\})*\}/g, "");
    // Decode \'xx hex bytes as windows-1251
    s = s.replace(/(?:\\'[0-9a-f]{2})+/gi, (seq) => {
      const hexes = seq.match(/[0-9a-f]{2}/gi) || [];
      const arr = new Uint8Array(hexes.map(h => parseInt(h, 16)));
      return cp1251Decoder ? cp1251Decoder.decode(arr) : String.fromCharCode(...arr);
    });
    // Decode \uNNNN?
    s = s.replace(/\\u(-?\d+)\??/g, (_, n) => {
      let code = parseInt(n, 10);
      if (code < 0) code += 65536;
      return String.fromCharCode(code);
    });
    s = s.replace(/\\par\b|\\line\b/g, "\n");
    s = s.replace(/\\tab\b/g, "  ");
    s = s.replace(/\\[a-z]+-?\d* ?/gi, "");
    s = s.replace(/[{}]/g, "");
    return { title: fallbackTitle, chapters: splitLongTextToChapters(s, fallbackTitle) };
  }

  // ---------- 4. PDF PARSER (LAZY PDF.JS WHEN ONLINE + OFFLINE FALLBACK) ----------
  let pdfJsPromise = null;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;
    pdfJsPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";
      sc.onload = () => {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
          resolve(window.pdfjsLib);
        } else reject(new Error("pdfjsLib not loaded"));
      };
      sc.onerror = () => reject(new Error("offline"));
      document.head.appendChild(sc);
    });
    return pdfJsPromise;
  }

  async function parsePdfSmart(arrayBuffer, fallbackTitle) {
    try {
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      const pages = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const txt = content.items.map(it => it.str).join(" ").replace(/\s+/g, " ").trim();
        if (txt) pages.push(txt);
      }
      if (pages.length) {
        return { title: fallbackTitle, chapters: splitLongTextToChapters(pages.join("\n\n"), fallbackTitle) };
      }
    } catch (e) {}

    // Offline fallback: extract readable text strings from uncompressed streams
    const raw = decodeBytesSmart(arrayBuffer);
    const parts = [];
    const re = /\(([^()]{3,300})\)\s*Tj/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const cleaned = m[1].replace(/\\([()\\])/g, "$1").trim();
      if (cleaned) parts.push(cleaned);
    }
    return {
      title: fallbackTitle,
      chapters: parts.length
        ? splitLongTextToChapters(parts.join(" "), fallbackTitle)
        : [{ title: fallbackTitle, text: "Не удалось извлечь текст из PDF (возможно, это скан или нет интернета для загрузки PDF-модуля).", charOffset: 0 }]
    };
  }

  // ---------- 5. LEGACY BINARY .DOC BEST-EFFORT TEXT EXTRACTOR ----------
  function parseLegacyDocSmart(arrayBuffer, fallbackTitle) {
    const bytes = new Uint8Array(arrayBuffer);
    // Try scanning UTF-16LE runs (Word 97-2003 stores Cyrillic in UTF-16LE)
    let runs = [];
    let cur = "";
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = bytes[i] | (bytes[i + 1] << 8);
      const isOk = (code >= 0x0410 && code <= 0x044F) || code === 0x0401 || code === 0x0451 ||
                   (code >= 0x0020 && code <= 0x007E) || code === 0x000D || code === 0x000A ||
                   code === 0x00AB || code === 0x00BB || code === 0x2014;
      if (isOk) {
        cur += code === 0x000D ? "\n" : String.fromCharCode(code);
      } else {
        if (cur.trim().length >= 25) runs.push(cur.trim());
        cur = "";
      }
    }
    if (cur.trim().length >= 25) runs.push(cur.trim());
    const text = runs.join("\n\n");
    return {
      title: fallbackTitle,
      chapters: text.length > 40
        ? splitLongTextToChapters(text, fallbackTitle)
        : [{ title: fallbackTitle, text: "Старый бинарный .doc содержит мало читаемого текста. Лучше пересохранить файл в .docx или .fb2.", charOffset: 0 }]
    };
  }

  // ---------- 6. UNIFIED FILE PARSER ----------
  window.parseAnyBookFileV208 = async function(file) {
    const fname = file.name || "Книга";
    const low = fname.toLowerCase();
    const baseTitle = fname.replace(/\.(fb2\.zip|fb2|zip|epub|docx|doc|rtf|txt|pdf|md|html|htm)$/i, "");
    const buf = await file.arrayBuffer();

    if (low.endsWith(".fb2")) {
      return parseFb2Smart(decodeBytesSmart(buf), baseTitle);
    }

    if (low.endsWith(".fb2.zip") || low.endsWith(".zip") || low.endsWith(".epub") || low.endsWith(".docx")) {
      const entries = await extractZipEntries(buf);
      if (low.endsWith(".docx")) {
        const docEnt = entries.find(e => e.name.toLowerCase() === "word/document.xml");
        if (docEnt) {
          const xml = decodeBytesSmart(docEnt.buffer);
          const paras = xml.split(/<\/w:p>/i)
            .map(p => decodeHtmlEntities(p.replace(/<[^>]+>/g, "").trim()))
            .filter(Boolean);
          return { title: baseTitle, chapters: splitLongTextToChapters(paras.join("\n\n"), baseTitle) };
        }
      }
      if (low.endsWith(".epub")) {
        const htmlEntries = entries
          .filter(e => /\.(xhtml|html|htm)$/i.test(e.name) && !e.name.toLowerCase().includes("toc") && !e.name.toLowerCase().includes("nav"))
          .sort((a, b) => a.name.localeCompare(b.name));
        let chapters = [];
        let offset = 0;
        htmlEntries.forEach((ent, idx) => {
          const raw = decodeBytesSmart(ent.buffer);
          const bodyM = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
          const chunk = bodyM ? bodyM[1] : raw;
          const txt = decodeHtmlEntities(
            chunk
              .replace(/<script[\s\S]*?<\/script>/gi, "")
              .replace(/<style[\s\S]*?<\/style>/gi, "")
              .replace(/<\/(?:p|div|h[1-6]|li|br)>/gi, "\n\n")
              .replace(/<[^>]+>/g, " ")
              .replace(/[ \t]+/g, " ")
              .replace(/\n{3,}/g, "\n\n")
              .trim()
          );
          if (txt.length > 30) {
            chapters.push({ title: `Глава ${idx + 1}`, text: txt, charOffset: offset });
            offset += txt.length;
          }
        });
        return { title: baseTitle, chapters };
      }
      // Generic .zip / .fb2.zip
      const fb2Ent = entries.find(e => e.name.toLowerCase().endsWith(".fb2"));
      if (fb2Ent) return parseFb2Smart(decodeBytesSmart(fb2Ent.buffer), baseTitle);
      const txtEnt = entries.find(e => /\.(txt|md|html|htm)$/i.test(e.name));
      if (txtEnt) return { title: baseTitle, chapters: splitLongTextToChapters(decodeBytesSmart(txtEnt.buffer), baseTitle) };
    }

    if (low.endsWith(".rtf")) {
      return parseRtfSmart(decodeBytesSmart(buf), baseTitle);
    }
    if (low.endsWith(".pdf")) {
      return await parsePdfSmart(buf, baseTitle);
    }
    if (low.endsWith(".doc")) {
      return parseLegacyDocSmart(buf, baseTitle);
    }
    if (low.endsWith(".html") || low.endsWith(".htm")) {
      const raw = decodeBytesSmart(buf);
      const txt = decodeHtmlEntities(
        raw.replace(/<script[\s\S]*?<\/script>/gi, "")
           .replace(/<style[\s\S]*?<\/style>/gi, "")
           .replace(/<\/(?:p|div|h[1-6]|li|br)>/gi, "\n\n")
           .replace(/<[^>]+>/g, " ")
           .replace(/[ \t]+/g, " ")
           .trim()
      );
      return { title: baseTitle, chapters: splitLongTextToChapters(txt, baseTitle) };
    }

    // Default: TXT / MD / unknown text (also check if it's actually an FB2 without extension)
    const text = decodeBytesSmart(buf);
    if (text.includes("<FictionBook") || text.includes("<fictionbook")) {
      return parseFb2Smart(text, baseTitle);
    }
    return { title: baseTitle, chapters: splitLongTextToChapters(text, baseTitle) };
  };

  // Override loadBookFile to use the new universal parser
  window.loadBookFile = async function(input) {
    if (typeof window.ensureReaderCategoryFolders === "function") window.ensureReaderCategoryFolders();
    const file = input && input.files && input.files[0];
    if (!file) return;
    try {
      showToast("Читаю файл...");
      const parsed = await window.parseAnyBookFileV208(file);
      const chapters = (parsed && parsed.chapters && parsed.chapters.length)
        ? parsed.chapters
        : [{ title: "Текст", text: "Не удалось извлечь текст из файла.", charOffset: 0 }];
      const targetFolder = (typeof activeReaderFolder !== "undefined" && activeReaderFolder && activeReaderFolder !== "read")
        ? activeReaderFolder
        : "unread";
      const newBook = {
        id: Date.now(),
        title: (parsed && parsed.title) || file.name,
        folderId: targetFolder,
        isRead: false,
        lastChapterIdx: 0,
        chapters,
        quotes: [],
        addedAt: todayStr()
      };
      if (!Array.isArray(state.readerBooks)) state.readerBooks = [];
      state.readerBooks.unshift(newBook);
      saveState();
      if (typeof window.onBookFileLoadedForeignMeta === "function") window.onBookFileLoadedForeignMeta(newBook);
      else if (typeof renderReaderLibrary === "function") renderReaderLibrary();
      showToast(`Книга «${newBook.title}» загружена (${chapters.length} гл.)`);
    } catch (e) {
      uiAlert("Не удалось разобрать файл: " + (e && e.message ? e.message : String(e)));
    } finally {
      if (input) input.value = "";
    }
  };
})();
