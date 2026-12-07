const DEFAULT_ENDPOINT = "http://127.0.0.1:9931/v1/chat/completions";
const endpointInput = document.getElementById("endpoint");
const accessClientIdInput = document.getElementById("accessClientId");
const accessClientSecretInput = document.getElementById("accessClientSecret");
const concurrencyInput = document.getElementById("concurrency");
const saveButton = document.getElementById("save");
const testButton = document.getElementById("test");
const status = document.getElementById("status");

chrome.storage.local.get(
  {
    endpoint: DEFAULT_ENDPOINT,
    accessClientId: "",
    accessClientSecret: "",
    concurrency: 1
  },
  (saved) => {
    endpointInput.value = saved.endpoint || DEFAULT_ENDPOINT;
    accessClientIdInput.value = saved.accessClientId || "";
    accessClientSecretInput.value = saved.accessClientSecret || "";
    concurrencyInput.value = String(Math.max(1, Math.min(4, Number(saved.concurrency) || 1)));
  }
);

function readSettings() {
  const endpoint = endpointInput.value.trim();
  const url = new URL(endpoint);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Use an http:// or https:// endpoint.");
  }
  if (!url.pathname.endsWith("/v1/chat/completions")) {
    throw new Error("The endpoint must end with /v1/chat/completions.");
  }
  const accessClientId = accessClientIdInput.value.trim();
  const accessClientSecret = accessClientSecretInput.value.trim();
  if (Boolean(accessClientId) !== Boolean(accessClientSecret)) {
    throw new Error("Enter both Cloudflare Access service-token values, or leave both blank.");
  }
  return {
    endpoint,
    accessClientId,
    accessClientSecret,
    concurrency: Math.max(1, Math.min(4, Number(concurrencyInput.value) || 1))
  };
}

async function saveSettings() {
  const settings = readSettings();
  await chrome.storage.local.set(settings);
  return settings;
}

saveButton.addEventListener("click", async () => {
  saveButton.disabled = true;
  status.textContent = "Saving…";
  try {
    await saveSettings();
    status.textContent = "Settings saved in this browser profile.";
  } catch (error) {
    status.textContent = error?.message || String(error);
  } finally {
    saveButton.disabled = false;
  }
});

testButton.addEventListener("click", async () => {
  testButton.disabled = true;
  status.textContent = "Saving settings and checking /v1/models…";
  try {
    const settings = await saveSettings();
    const result = await chrome.runtime.sendMessage({
      type: "HY_FETCH_MODEL",
      endpoint: settings.endpoint
    });
    status.textContent = result?.ok
      ? `Connected. Active model: ${result.model}`
      : `Connection failed: ${result?.error || "Unknown error"}`;
  } catch (error) {
    status.textContent = error?.message || String(error);
  } finally {
    testButton.disabled = false;
  }
});
