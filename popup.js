const DEFAULT_ENDPOINT = "http://127.0.0.1:9931/v1/chat/completions";
const DEFAULT_MODEL = "Hy-MT3-1.8B";
const DEFAULT_CONCURRENCY = 1;

const endpointInput = document.getElementById("endpoint");
const modelInput = document.getElementById("model");
const detectButton = document.getElementById("detect");
const concurrencySelect = document.getElementById("concurrency");
const status = document.getElementById("status");
const translateButton = document.getElementById("translate");
const stopButton = document.getElementById("stop");
const toggleButton = document.getElementById("toggle");
const clearButton = document.getElementById("clear");

function validateEndpoint(raw) {
  const endpoint = raw.trim();
  const url = new URL(endpoint);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Use an http:// or https:// endpoint.");
  }
  if (!url.pathname.endsWith("/v1/chat/completions")) {
    throw new Error("Endpoint must end with /v1/chat/completions.");
  }
  return { endpoint, originPattern: `${url.protocol}//${url.hostname}/*` };
}

async function detectServerModel(endpoint, { silent = false } = {}) {
  try {
    const result = await chrome.runtime.sendMessage({
      type: "HY_FETCH_MODEL",
      endpoint
    });
    if (result?.ok && result.model) {
      modelInput.value = result.model;
      if (!silent) status.textContent = `Server model: ${result.model}`;
      return result.model;
    }
    if (!silent) {
      status.textContent = result?.error || "Could not detect model from server.";
    }
  } catch (error) {
    if (!silent) status.textContent = error?.message || String(error);
  }
  return null;
}

chrome.storage.local.get(
  {
    endpoint: DEFAULT_ENDPOINT,
    model: DEFAULT_MODEL,
    concurrency: DEFAULT_CONCURRENCY
  },
  async ({ endpoint, model, concurrency }) => {
    endpointInput.value = endpoint;
    modelInput.value = model;
    concurrencySelect.value = String(Math.max(1, Math.min(4, Number(concurrency) || 1)));

    try {
      const { originPattern } = validateEndpoint(endpoint);
      const hasPermission = await chrome.permissions.contains({ origins: [originPattern] });
      if (hasPermission) {
        await detectServerModel(endpoint, { silent: true });
      }
    } catch {
      // Ignore invalid saved endpoint until user edits it.
    }
  }
);

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("Could not find the active tab.");
  return tab;
}

async function ensureContentScript(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"]
  });
}

detectButton.addEventListener("click", async () => {
  detectButton.disabled = true;
  status.textContent = "Checking server…";
  try {
    const { endpoint, originPattern } = validateEndpoint(endpointInput.value);
    const hasPermission = await chrome.permissions.contains({ origins: [originPattern] });
    if (!hasPermission) {
      const granted = await chrome.permissions.request({ origins: [originPattern] });
      if (!granted) throw new Error("Permission to contact the local model server was not granted.");
    }
    await chrome.storage.local.set({ endpoint });
    await detectServerModel(endpoint);
  } catch (error) {
    status.textContent = error.message || String(error);
  } finally {
    detectButton.disabled = false;
  }
});

translateButton.addEventListener("click", async () => {
  translateButton.disabled = true;
  status.textContent = "Preparing…";

  try {
    const { endpoint, originPattern } = validateEndpoint(endpointInput.value);
    const concurrency = Math.max(1, Math.min(4, Number(concurrencySelect.value) || 1));

    const hasPermission = await chrome.permissions.contains({ origins: [originPattern] });
    if (!hasPermission) {
      const granted = await chrome.permissions.request({ origins: [originPattern] });
      if (!granted) throw new Error("Permission to contact the local model server was not granted.");
    }

    // Auto-detect the currently running model from /v1/models before translating.
    const detected = await detectServerModel(endpoint, { silent: true });
    const model = detected || modelInput.value.trim() || DEFAULT_MODEL;
    modelInput.value = model;

    await chrome.storage.local.set({ endpoint, model, concurrency });
    const tab = await getActiveTab();
    await ensureContentScript(tab.id);
    await chrome.tabs.sendMessage(tab.id, {
      type: "HY_START_TRANSLATION",
      concurrency
    });
    status.textContent = `Started (${model}). Visible blocks first.`;
  } catch (error) {
    status.textContent = error.message || String(error);
  } finally {
    translateButton.disabled = false;
  }
});

async function sendTabAction(type, doneText) {
  try {
    const tab = await getActiveTab();
    await ensureContentScript(tab.id);
    await chrome.tabs.sendMessage(tab.id, { type });
    status.textContent = doneText;
  } catch (error) {
    status.textContent = error.message || String(error);
  }
}

stopButton.addEventListener("click", () => {
  void sendTabAction("HY_STOP_TRANSLATION", "Stop requested.");
});

toggleButton.addEventListener("click", () => {
  void sendTabAction("HY_TOGGLE_TRANSLATIONS", "Toggled translations.");
});

clearButton.addEventListener("click", () => {
  void sendTabAction("HY_CLEAR_TRANSLATIONS", "Cleared translations on this page.");
});
