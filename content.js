(() => {
  if (globalThis.__HY_MY_TRANSLATOR_INSTALLED__) return;
  globalThis.__HY_MY_TRANSLATOR_INSTALLED__ = true;

  const STATUS_HOST_ID = "hy-my-translation-style-host";
  const TRANSLATION_CLASS = "hy-my-translation";
  const TARGETS = "p,h1,h2,h3,h4,h5,h6,li";
  const MYANMAR_CHAR_RE = /[\u1000-\u109F\uAA60-\uAA7F]/g;

  let running = false;
  let cancelled = false;
  let currentRunId = null;
  let translationsHidden = false;

  function getStatusHost() {
    let host = document.getElementById(STATUS_HOST_ID);
    if (!host) {
      host = document.createElement("div");
      host.id = STATUS_HOST_ID;
      host.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647";
      const shadow = host.attachShadow({ mode: "open" });

      const style = document.createElement("style");
      style.textContent = `
        #box {
          font: 13px/1.4 system-ui, -apple-system, sans-serif;
          padding: 9px 12px;
          border-radius: 10px;
          color: #fff;
          background: #2457a7;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
          max-width: 360px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        #launcher {
          border: 0;
          border-radius: 999px;
          padding: 12px 16px;
          background: #2457a7;
          color: #fff;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
          font: 600 14px/1.2 system-ui, -apple-system, sans-serif;
          min-height: 44px;
          cursor: pointer;
        }
        #launcher:hover { background: #1d4789; }
        #box.error { background: #a12622; }
        #row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        #text { white-space: pre-wrap; }
        #actions {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        button {
          appearance: none;
          border: 1px solid rgba(255, 255, 255, 0.35);
          background: rgba(255, 255, 255, 0.14);
          color: #fff;
          font: 12px system-ui, sans-serif;
          padding: 3px 8px;
          border-radius: 6px;
          cursor: pointer;
        }
        button:hover { background: rgba(255, 255, 255, 0.25); }
        #closeBtn {
          padding: 1px 6px;
          font-size: 14px;
          line-height: 1.2;
          border: none;
          background: transparent;
        }
        #closeBtn:hover { background: rgba(255, 255, 255, 0.2); }
      `;

      const launcher = document.createElement("button");
      launcher.id = "launcher";
      launcher.type = "button";
      launcher.textContent = "မြန်မာဘာသာပြန်";
      launcher.title = "Translate this page into Burmese";
      launcher.addEventListener("click", async () => {
        const { concurrency = 1 } = await chrome.storage.local.get({ concurrency: 1 });
        void translatePage({ concurrency });
      });

      const box = document.createElement("div");
      box.id = "box";
      box.style.display = "none";

      const row = document.createElement("div");
      row.id = "row";
      const textEl = document.createElement("div");
      textEl.id = "text";
      const closeBtn = document.createElement("button");
      closeBtn.id = "closeBtn";
      closeBtn.type = "button";
      closeBtn.title = "Dismiss";
      closeBtn.textContent = "×";
      closeBtn.addEventListener("click", () => {
        if (!running) {
          host.shadowRoot.getElementById("box").style.display = "none";
          host.shadowRoot.getElementById("launcher").style.display = "inline-block";
        }
      });
      row.append(textEl, closeBtn);

      const actions = document.createElement("div");
      actions.id = "actions";

      const stopBtn = document.createElement("button");
      stopBtn.id = "stopBtn";
      stopBtn.type = "button";
      stopBtn.textContent = "Stop";
      stopBtn.addEventListener("click", () => stopTranslation());

      const toggleBtn = document.createElement("button");
      toggleBtn.id = "toggleBtn";
      toggleBtn.type = "button";
      toggleBtn.textContent = "Hide";
      toggleBtn.addEventListener("click", () => toggleTranslations());

      const clearBtn = document.createElement("button");
      clearBtn.id = "clearBtn";
      clearBtn.type = "button";
      clearBtn.textContent = "Clear";
      clearBtn.addEventListener("click", () => clearTranslations());

      const settingsBtn = document.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.textContent = "Settings";
      settingsBtn.addEventListener("click", () => {
        chrome.runtime.sendMessage({ type: "HY_OPEN_OPTIONS" }).catch(() => {});
      });

      actions.append(stopBtn, toggleBtn, clearBtn, settingsBtn);
      box.append(row, actions);
      shadow.append(style, launcher, box);
      document.documentElement.appendChild(host);
    }
    return host;
  }

  function showStatus(text, isError = false) {
    const host = getStatusHost();
    const shadow = host.shadowRoot;
    const box = shadow.getElementById("box");
    const textEl = shadow.getElementById("text");
    const stopBtn = shadow.getElementById("stopBtn");
    const toggleBtn = shadow.getElementById("toggleBtn");
    const clearBtn = shadow.getElementById("clearBtn");
    const closeBtn = shadow.getElementById("closeBtn");
    const launcher = shadow.getElementById("launcher");

    textEl.textContent = text;
    box.className = isError ? "error" : "";
    box.style.display = "flex";
    launcher.style.display = "none";

    const hasTranslations = document.querySelector(`.${TRANSLATION_CLASS}`) !== null;
    stopBtn.style.display = running ? "inline-block" : "none";
    toggleBtn.style.display = hasTranslations ? "inline-block" : "none";
    toggleBtn.textContent = translationsHidden ? "Show" : "Hide";
    clearBtn.style.display = hasTranslations && !running ? "inline-block" : "none";
    closeBtn.style.display = running ? "none" : "inline-block";
  }

  function isMostlyMyanmar(text) {
    const matches = text.match(MYANMAR_CHAR_RE);
    if (!matches) return false;
    const nonSpaceLen = text.replace(/\s+/g, "").length;
    return nonSpaceLen > 0 && matches.length / nonSpaceLen >= 0.4;
  }

  function collectBlocks() {
    const elements = [...document.querySelectorAll(TARGETS)].filter((element) => {
      if (
        element.closest(
          `.${TRANSLATION_CLASS}, nav, header, footer, aside, button, pre, code, script, style, textarea, [aria-hidden="true"], [contenteditable="true"]`
        )
      ) {
        return false;
      }
      if (element.dataset.hyMyTranslated === "true" || element.dataset.hyMyTranslated === "pending") {
        return false;
      }
      if (
        element.matches("li") &&
        (element.parentElement?.closest("li") || element.querySelector("p,li"))
      ) {
        return false;
      }
      const style = getComputedStyle(element);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        element.getClientRects().length === 0
      ) {
        return false;
      }
      const text = (element.innerText || "").trim();
      if (text.length < 12 || text.length > 5000) return false;
      if (isMostlyMyanmar(text)) return false;
      return true;
    });

    // Prioritize blocks visible in the viewport, then below the viewport, then above.
    const vh = window.innerHeight || 800;
    return elements
      .map((element, index) => {
        const rect = element.getBoundingClientRect();
        let group = 1; // below viewport
        if (rect.bottom >= 0 && rect.top <= vh) {
          group = 0; // currently visible
        } else if (rect.bottom < 0) {
          group = 2; // above viewport
        }
        return { element, index, group, top: rect.top };
      })
      .sort((a, b) => a.group - b.group || a.top - b.top || a.index - b.index)
      .map((item) => item.element);
  }

  function insertTranslation(afterElement, text) {
    const host = document.createElement("div");
    host.className = TRANSLATION_CLASS;
    host.setAttribute("lang", "my");
    if (translationsHidden) host.style.display = "none";

    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      .hy-out {
        display: block;
        margin: 5px 0 14px;
        padding: 8px 10px;
        border-left: 3px solid #4f8c68;
        background: #f1f8f3;
        color: #183b25;
        font: inherit;
        line-height: 1.7;
        white-space: pre-wrap;
        border-radius: 0 4px 4px 0;
      }
      @media (prefers-color-scheme: dark) {
        .hy-out {
          background: #17271d;
          color: #d7f2e0;
          border-left-color: #63b080;
        }
      }
    `;
    const output = document.createElement("div");
    output.className = "hy-out";
    output.textContent = text;
    shadow.append(style, output);
    afterElement.insertAdjacentElement("afterend", host);
  }

  function toggleTranslations() {
    const nodes = document.querySelectorAll(`.${TRANSLATION_CLASS}`);
    if (!nodes.length) {
      showStatus("No translations on this page yet.");
      return { ok: true, count: 0, hidden: translationsHidden };
    }
    translationsHidden = !translationsHidden;
    for (const node of nodes) {
      node.style.display = translationsHidden ? "none" : "";
    }
    showStatus(translationsHidden ? `Hidden ${nodes.length} translations.` : `Showing ${nodes.length} translations.`);
    return { ok: true, count: nodes.length, hidden: translationsHidden };
  }

  function clearTranslations() {
    if (running) stopTranslation();
    const nodes = document.querySelectorAll(`.${TRANSLATION_CLASS}`);
    for (const node of nodes) node.remove();
    const marked = document.querySelectorAll("[data-hy-my-translated]");
    for (const el of marked) delete el.dataset.hyMyTranslated;
    translationsHidden = false;
    showStatus("Cleared page translations.");
    return { ok: true, cleared: nodes.length };
  }

  function stopTranslation() {
    if (!running) return { ok: true, wasRunning: false };
    cancelled = true;
    const runId = currentRunId;
    chrome.runtime.sendMessage({ type: "HY_ABORT_RUN", runId }).catch(() => {});
    showStatus("Stopping translation…");
    return { ok: true, wasRunning: true };
  }

  async function translatePage(options = {}) {
    if (running) return;
    running = true;
    cancelled = false;
    currentRunId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const blocks = collectBlocks();
    if (!blocks.length) {
      running = false;
      showStatus("No untranslated paragraphs found.");
      return;
    }

    const requestedConcurrency = Number(options.concurrency) || 1;
    const concurrency = Math.max(1, Math.min(4, Math.floor(requestedConcurrency)));

    let nextIndex = 0;
    let completed = 0;
    let cachedHits = 0;
    let failures = 0;
    let firstError = "";

    showStatus(`Translating ${blocks.length} blocks (parallel: ${concurrency})…`);

    async function worker() {
      while (!cancelled) {
        const idx = nextIndex;
        if (idx >= blocks.length) break;
        nextIndex += 1;

        const element = blocks[idx];
        const text = (element.innerText || "").trim();
        element.dataset.hyMyTranslated = "pending";

        try {
          const result = await chrome.runtime.sendMessage({
            type: "HY_TRANSLATE_TEXT",
            text,
            runId: currentRunId,
            requestId: String(idx)
          });

          if (cancelled || result?.aborted) {
            delete element.dataset.hyMyTranslated;
            break;
          }
          if (!result?.ok) {
            throw new Error(result?.error || "No response from the model server.");
          }

          insertTranslation(element, result.translation);
          element.dataset.hyMyTranslated = "true";
          if (result.cached) cachedHits += 1;
        } catch (error) {
          const msg = error?.message || String(error);
          if (
            cancelled ||
            /message port closed|context invalidated|cancelled/i.test(msg)
          ) {
            delete element.dataset.hyMyTranslated;
            break;
          }
          element.dataset.hyMyTranslated = "false";
          failures += 1;
          if (!firstError) firstError = msg;
          console.warn("HY-MT translation failed:", msg);
        }

        completed += 1;
        if (!cancelled) {
          const cacheSuffix = cachedHits ? ` · ${cachedHits} cached` : "";
          const failSuffix = failures ? ` · ${failures} failed` : "";
          showStatus(`Translated ${completed}/${blocks.length}${cacheSuffix}${failSuffix}`);
        }
      }
    }

    const workers = Array.from({ length: Math.min(concurrency, blocks.length) }, () => worker());
    await Promise.all(workers);

    const wasCancelled = cancelled;
    running = false;
    cancelled = false;
    currentRunId = null;

    if (wasCancelled) {
      const doneCount = Math.max(0, completed - failures);
      showStatus(`Stopped: ${doneCount} translated${failures ? `, ${failures} failed` : ""}.`);
    } else if (failures > 0 && completed === failures && firstError) {
      showStatus(`Failed (${failures}): ${firstError}`, true);
    } else {
      const cacheSuffix = cachedHits ? ` (${cachedHits} cached)` : "";
      showStatus(
        `Finished: ${completed - failures} translated${cacheSuffix}${failures ? `, ${failures} failed` : ""}.`,
        failures > 0
      );
    }
  }

  window.addEventListener("pagehide", () => {
    if (running) stopTranslation();
  });

  window.addEventListener("beforeunload", () => {
    if (running) stopTranslation();
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "HY_START_TRANSLATION") {
      void translatePage({ concurrency: message.concurrency });
      sendResponse({ ok: true });
      return false;
    }
    if (message?.type === "HY_STOP_TRANSLATION") {
      sendResponse(stopTranslation());
      return false;
    }
    if (message?.type === "HY_TOGGLE_TRANSLATIONS") {
      sendResponse(toggleTranslations());
      return false;
    }
    if (message?.type === "HY_CLEAR_TRANSLATIONS") {
      sendResponse(clearTranslations());
      return false;
    }
    return false;
  });

  getStatusHost();
})();
