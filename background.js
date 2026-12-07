const DEFAULT_ENDPOINT = "http://127.0.0.1:9931/v1/chat/completions";
const DEFAULT_MODEL = "Hy-MT3-1.8B";
const MAX_CACHE_ENTRIES = 500;
const SESSION_CACHE_KEY = "hy_translation_cache_v5";

const activeRequests = new Map();
const memoryCache = new Map();
let cacheLoaded = false;

function abortByTab(tabId) {
  if (typeof tabId !== "number") return;
  for (const [reqKey, entry] of activeRequests.entries()) {
    if (entry.tabId === tabId) {
      entry.controller.abort();
      activeRequests.delete(reqKey);
    }
  }
}

function abortByRun(runId) {
  for (const [reqKey, entry] of activeRequests.entries()) {
    if (!runId || entry.runId === runId) {
      entry.controller.abort();
      activeRequests.delete(reqKey);
    }
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  abortByTab(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    abortByTab(tabId);
  }
});

async function ensureCacheLoaded() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    if (!chrome.storage?.session) return;
    const stored = await chrome.storage.session.get(SESSION_CACHE_KEY);
    const entries = stored?.[SESSION_CACHE_KEY];
    if (Array.isArray(entries)) {
      for (const [key, value] of entries) {
        if (typeof key === "string" && typeof value === "string") {
          memoryCache.set(key, value);
        }
      }
    }
  } catch {
    // Session storage may be unavailable in some Chromium builds; memory cache still works.
  }
}

async function persistCache() {
  try {
    if (!chrome.storage?.session) return;
    await chrome.storage.session.set({
      [SESSION_CACHE_KEY]: [...memoryCache.entries()]
    });
  } catch {
    // Ignore storage quota/availability errors.
  }
}

function getCacheKey(model, text) {
  return `${model}::${text}`;
}

function getCached(key) {
  if (!memoryCache.has(key)) return null;
  const value = memoryCache.get(key);
  memoryCache.delete(key);
  memoryCache.set(key, value);
  return value;
}

function setCached(key, value) {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  } else if (memoryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, value);
  void persistCache();
}

function cleanTranslation(raw) {
  return String(raw || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim();
}

function detectSourceLang(text) {
  if (/[\u3040-\u30FF]/.test(text)) {
    return { code: "ja", name: "Japanese", milmmtName: "Japanese" };
  }
  if (/[\uAC00-\uD7AF]/.test(text)) {
    return { code: "ko", name: "Korean", milmmtName: "Korean" };
  }
  if (/[\u4E00-\u9FFF]/.test(text)) {
    // Distinguish Traditional vs Simplified Chinese heuristically for MiLMMT.
    const isTraditional = /[體國臺臺灣灣學發會點時後這與為將說關機嚴壓廣網權護與該個們來對開經產]/.test(text);
    return {
      code: "zh",
      name: "Chinese",
      milmmtName: isTraditional ? "Chinese (Traditional)" : "Chinese (Simplified)"
    };
  }
  return { code: "en", name: "English", milmmtName: "English" };
}

function estimateMaxTokens(text, srcCode) {
  // CJK characters pack more meaning per character and Burmese Unicode uses more tokens per word.
  if (srcCode === "zh" || srcCode === "ja" || srcCode === "ko") {
    return Math.min(4096, Math.max(1024, Math.ceil(text.length * 8)));
  }
  return Math.min(4096, Math.max(512, Math.ceil(text.length * 3)));
}

function getCompletionsUrl(endpoint) {
  const url = new URL(endpoint);
  const basePath = url.pathname.replace(/\/v1\/chat\/completions\/?$/, "");
  return `${url.origin}${basePath}/v1/completions`;
}

function buildRequest(endpoint, modelName, text) {
  const lower = String(modelName || "").toLowerCase();
  const src = detectSourceLang(text);
  const maxTokens = estimateMaxTokens(text, src.code);

  // 1. Tencent Hy-MT3 / HY-MT1.5 / Hunyuan-MT
  // Official Chinese prompt for Chinese source text (缅甸语) and English prompt ("Burmese") otherwise.
  if (lower.includes("hy-mt") || lower.includes("hunyuan-mt")) {
    const prompt =
      src.code === "zh"
        ? `将以下文本翻译为缅甸语，注意只需要输出翻译后的结果，不要额外解释：\n\n${text}`
        : `Translate the following segment into Burmese, without additional explanation.\n\n${text}`;
    return {
      url: endpoint,
      isCompletion: false,
      payload: {
        model: modelName,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.7,
        top_p: 0.6,
        top_k: 20,
        repeat_penalty: 1.05,
        max_tokens: maxTokens,
        stream: false
      }
    };
  }

  // 2. Xiaomi MiLMMT-46-4B (uses raw /v1/completions without chat template)
  if (lower.includes("milmmt")) {
    const prompt =
      `Translate this from ${src.milmmtName} to Burmese:\n` +
      `${src.milmmtName}: ${text}\n` +
      `Burmese:`;
    return {
      url: getCompletionsUrl(endpoint),
      isCompletion: true,
      payload: {
        model: modelName,
        prompt,
        temperature: 0,
        top_k: 1,
        repeat_penalty: 1.05,
        max_tokens: maxTokens,
        stop: ["\n\n", "Translate this from", `${src.milmmtName}:`],
        stream: false
      }
    };
  }

  // 3. Index-Translate-2B (official plain translation prompt + greedy decoding, thinking off)
  if (lower.includes("index-translate")) {
    const prompt =
      src.code === "zh"
        ? `请将以下文本翻译为缅甸语，直接输出翻译结果，不要进行任何解释。\n${text}`
        : `Translate the following text into Burmese. Output the translation directly, without any explanation:\n${text}`;
    return {
      url: endpoint,
      isCompletion: false,
      payload: {
        model: modelName,
        messages: [{ role: "user", content: prompt }],
        temperature: 0,
        chat_template_kwargs: { enable_thinking: false },
        max_tokens: maxTokens,
        stream: false
      }
    };
  }

  // 4. Google TranslateGemma (official Burmese target prompt)
  if (lower.includes("translategemma")) {
    return {
      url: endpoint,
      isCompletion: false,
      payload: {
        model: modelName,
        messages: [
          {
            role: "user",
            content:
              `You are a professional ${src.name} (${src.code}) to Burmese (my) translator. ` +
              `Your goal is to accurately convey the meaning and nuances of the original ${src.name} text ` +
              `while adhering to Burmese grammar, vocabulary, and cultural sensitivities. ` +
              `Produce only the Burmese translation, without any additional explanations or commentary. ` +
              `Please translate the following ${src.name} text into Burmese:\n\n${text}`
          }
        ],
        temperature: 0.2,
        top_p: 0.9,
        repeat_penalty: 1.05,
        max_tokens: maxTokens,
        stream: false
      }
    };
  }

  // 5. Qwen3 (disable thinking mode cleanly via /no_think)
  if (lower.includes("qwen3")) {
    return {
      url: endpoint,
      isCompletion: false,
      payload: {
        model: modelName,
        messages: [
          {
            role: "user",
            content: `/no_think\nTranslate the following text into Myanmar (Burmese) using Myanmar Unicode. Output ONLY the Burmese translation with no extra explanation.\n\n${text}`
          }
        ],
        temperature: 0.3,
        top_p: 0.8,
        repeat_penalty: 1.05,
        max_tokens: maxTokens,
        stream: false
      }
    };
  }

  // 6. Generic fallback for other GGUF models
  return {
    url: endpoint,
    isCompletion: false,
    payload: {
      model: modelName,
      messages: [
        {
          role: "user",
          content: `Translate the following text into Myanmar (Burmese) using Myanmar Unicode. Output ONLY the Burmese translation, without additional explanation.\n\n${text}`
        }
      ],
      temperature: 0.3,
      top_p: 0.9,
      repeat_penalty: 1.05,
      max_tokens: maxTokens,
      stream: false
    }
  };
}

function getModelsUrl(endpoint) {
  const url = new URL(endpoint);
  const basePath = url.pathname.replace(/\/v1\/chat\/completions\/?$/, "");
  return `${url.origin}${basePath}/v1/models`;
}

function getAccessHeaders(accessClientId, accessClientSecret) {
  if (!accessClientId && !accessClientSecret) return {};
  if (!accessClientId || !accessClientSecret) {
    throw new Error("Both Cloudflare Access service-token values are required.");
  }
  return {
    "CF-Access-Client-Id": accessClientId,
    "CF-Access-Client-Secret": accessClientSecret
  };
}

async function fetchServerModel(endpoint, accessClientId, accessClientSecret) {
  const modelsUrl = getModelsUrl(endpoint);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(modelsUrl, {
      method: "GET",
      headers: getAccessHeaders(accessClientId, accessClientSecret),
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from /v1/models`);
    }
    const data = await response.json();
    const rawId =
      data?.data?.[0]?.id ||
      data?.models?.[0]?.model ||
      data?.models?.[0]?.name ||
      "";
    const modelName = String(rawId).split(/[\\/]/).pop().trim();
    if (!modelName) {
      throw new Error("Server returned no active model.");
    }
    return modelName;
  } finally {
    clearTimeout(timeoutId);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "HY_OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage()
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }

  if (message?.type === "HY_ABORT_RUN") {
    abortByRun(message.runId);
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === "HY_CLEAR_CACHE") {
    memoryCache.clear();
    void persistCache();
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === "HY_FETCH_MODEL") {
    (async () => {
      try {
        const endpoint = String(message.endpoint || DEFAULT_ENDPOINT).trim();
        const { accessClientId = "", accessClientSecret = "" } =
          await chrome.storage.local.get({ accessClientId: "", accessClientSecret: "" });
        const model = await fetchServerModel(endpoint, accessClientId, accessClientSecret);
        await chrome.storage.local.set({ model });
        sendResponse({ ok: true, model });
      } catch (error) {
        sendResponse({ ok: false, error: error?.message || String(error) });
      }
    })();
    return true;
  }

  if (message?.type !== "HY_TRANSLATE_TEXT") return false;

  (async () => {
    const tabId = sender?.tab?.id;
    const runId = String(message.runId || "default");
    const requestId = String(message.requestId || Math.random().toString(36).slice(2));
    const reqKey = `${runId}:${requestId}`;

    try {
      const text = String(message.text || "").trim();
      if (!text) throw new Error("Empty text block.");
      if (text.length > 5000) {
        throw new Error("Text block is too long; split it into smaller paragraphs.");
      }

      const {
        endpoint = DEFAULT_ENDPOINT,
        model = DEFAULT_MODEL,
        accessClientId = "",
        accessClientSecret = ""
      } = await chrome.storage.local.get({
        endpoint: DEFAULT_ENDPOINT,
        model: DEFAULT_MODEL,
        accessClientId: "",
        accessClientSecret: ""
      });

      const activeModel = String(model || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
      await ensureCacheLoaded();

      const cacheKey = getCacheKey(activeModel, text);
      if (!message.bypassCache) {
        const cached = getCached(cacheKey);
        if (cached) {
          sendResponse({ ok: true, translation: cached, cached: true });
          return;
        }
      }

      const controller = new AbortController();
      activeRequests.set(reqKey, { controller, runId, tabId });

      const { url, payload, isCompletion } = buildRequest(endpoint, activeModel, text);
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAccessHeaders(accessClientId, accessClientSecret)
        },
        signal: controller.signal,
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const details = await response.text();
        throw new Error(`Model server returned HTTP ${response.status}: ${details.slice(0, 300)}`);
      }

      const data = await response.json();
      const rawOutput = isCompletion
        ? data?.choices?.[0]?.text
        : data?.choices?.[0]?.message?.content;
      const translation = cleanTranslation(rawOutput);
      if (!translation) throw new Error("The model returned an empty translation.");

      setCached(cacheKey, translation);
      sendResponse({ ok: true, translation, cached: false });
    } catch (error) {
      if (error?.name === "AbortError") {
        sendResponse({ ok: false, aborted: true, error: "Translation cancelled." });
      } else {
        sendResponse({ ok: false, error: error?.message || String(error) });
      }
    } finally {
      activeRequests.delete(reqKey);
    }
  })();

  return true;
});
