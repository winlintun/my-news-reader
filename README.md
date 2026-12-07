# HY-MT Burmese Page Translator (Local GGUF)

[မြန်မာဘာသာ (Myanmar README)](README.my.md)

An unpacked Chrome/Brave Manifest V3 extension that translates visible web page paragraphs, headings, and list items into **Myanmar Unicode** using a local `llama.cpp` (`llama-server`) GGUF model.

Translations are inserted directly below each original block so you can read bilingual side-by-side without breaking page links or layout. Only extracted text blocks are sent to your local server—no page URLs, cookies, or full HTML.

---

## Table of Contents

1. [Quick Start](#1-quick-start)
2. [Running `llama-server` (Examples)](#2-running-llama-server-examples)
3. [Verifying the Server with `curl`](#3-verifying-the-server-with-curl)
4. [Installing & Reloading the Extension](#4-installing--reloading-the-extension)
5. [Detailed Usage Guide](#5-detailed-usage-guide)
6. [Running on a Linux Server (systemd + Cloudflare Tunnel / LAN)](#6-running-on-a-linux-server-systemd--cloudflare-tunnel--lan)
7. [GGUF Model Test Results & Alternatives](#7-gguf-model-test-results--alternatives)
8. [Troubleshooting](#8-troubleshooting)
9. [Project Structure & Limitations](#9-project-structure--limitations)

---

## 1. Quick Start

1. Install `llama` (provides `llama serve`):
   ```bash
   curl -LsSf https://llama.app/install.sh | sh
   ```
2. Download the **`Hy-MT3-1.8B`** GGUF model into `$HOME/Desktop/hf_models`:
   ```bash
   mkdir -p "$HOME/Desktop/hf_models"
   curl -L "https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/main/Hy-MT3-1.8B-Q4_K_M.gguf?download=true" \
     -o "$HOME/Desktop/hf_models/Hy-MT3-1.8B-Q4_K_M.gguf"
   ```
   Direct download link: [Hy-MT3-1.8B-Q4_K_M.gguf](https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/main/Hy-MT3-1.8B-Q4_K_M.gguf?download=true) *(or use `Hy-MT3-1.8B-Q8_0.gguf` from the same repo for higher precision)*.
3. Start the server using the included launcher script:
   ```bash
   ./run-llama.sh
   ```
   Or run `llama serve` directly:
   ```bash
   llama serve -m "$HOME/Desktop/hf_models/Hy-MT3-1.8B-Q4_K_M.gguf" \
     --host 127.0.0.1 --port 9931 \
     -c 8192 -ngl 99 \
     --temp 0.7 --top-p 0.6 --top-k 20 --repeat-penalty 1.05
   ```
4. Load this folder (`hy-mt-page-translator`) as an unpacked extension in `chrome://extensions` or `brave://extensions`.
5. Open any web page, click the extension icon (it auto-detects the running model from `/v1/models`), and click **Translate this page**.

---

## 2. Running `llama-server` (Examples)

### A. Default (GPU offload, 1 block at a time)
Best for most desktops/laptops with a GPU (CUDA, Vulkan, Metal, ROCm):

```bash
llama-server -m /path/to/Hy-MT3-1.8B-Q8_0.gguf \
  --host 127.0.0.1 --port 9931 \
  -c 8192 -ngl 99 \
  --temp 0.7 --top-p 0.6 --top-k 20 --repeat-penalty 1.05
```

### B. CPU-only (no GPU)
Set `-ngl 0` and match `-t` to your physical CPU core count (for example, `6` or `8`):

```bash
llama-server -m /path/to/Hy-MT3-1.8B-Q8_0.gguf \
  --host 127.0.0.1 --port 9931 \
  -c 4096 -ngl 0 -t 6 \
  --temp 0.7 --top-p 0.6 --top-k 20 --repeat-penalty 1.05
```

### C. Faster Parallel Translation (2–4 blocks at once)
If your GPU/CPU has headroom, enable multiple server slots with `--parallel` and set **Parallel** in the extension popup to the same number:

```bash
llama-server -m /path/to/Hy-MT3-1.8B-Q8_0.gguf \
  --host 127.0.0.1 --port 9931 \
  -c 8192 -ngl 99 --parallel 2 \
  --temp 0.7 --top-p 0.6 --top-k 20 --repeat-penalty 1.05
```

> **Note:** `--parallel 2` splits the `-c` context across 2 slots (4096 tokens per slot). For `--parallel 4`, use `-c 8192` or `-c 16384`.

### D. Recommended `Hy-MT3-1.8B` Parameters

| Flag / Field | Value | Purpose |
| --- | --- | --- |
| `--temp` / `temperature` | `0.7` | Official Hy-MT3 sampling temperature |
| `--top-p` / `top_p` | `0.6` | Nucleus sampling for natural phrasing |
| `--top-k` / `top_k` | `20` | Limits unlikely token choices |
| `--repeat-penalty` | `1.05` | Reduces repetitive Burmese phrases |
| `-c` | `8192` | Context window (4096 is enough for single-slot) |

---

## 3. Verifying the Server with `curl`

Before using the extension, verify the server responds at `http://127.0.0.1:9931/v1/chat/completions`:

```bash
curl -s http://127.0.0.1:9931/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{
    "model": "Hy-MT3-1.8B",
    "messages": [
      {
        "role": "user",
        "content": "Translate the following segment into Myanmar (Burmese) using strict Myanmar Unicode. Output ONLY the translation.\n\nGood morning. This local model translates web pages into Burmese."
      }
    ],
    "temperature": 0.7,
    "top_p": 0.6,
    "top_k": 20,
    "repeat_penalty": 1.05,
    "max_tokens": 256
  }'
```

You should receive a JSON response containing `choices[0].message.content` with Myanmar Unicode text. You can also open `http://127.0.0.1:9931` in your browser to see the built-in `llama-server` web UI.

---

## 4. Installing & Reloading the Extension

1. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder (`hy-mt-page-translator`).
4. Pin the extension icon to the toolbar for quick access.

**After editing code or updating files:** go back to `chrome://extensions` and click the **Reload** (circular arrow) button on **HY-MT Burmese Page Translator**, then refresh the target web page.

---

## 5. Detailed Usage Guide

### Popup Controls

| Control | Default | Description |
| --- | --- | --- |
| **Local model API endpoint** | `http://127.0.0.1:9931/v1/chat/completions` | Must be `http://` or `https://` and end with `/v1/chat/completions`. First use prompts for host permission. |
| **Cloudflare Access credentials** | blank | Optional Client ID and Client Secret for a Tunnel hostname protected by an Access Service Auth policy. Store both or leave both blank. |
| **Model name** | `Hy-MT3-1.8B` | Sent in the API payload and used to separate cached translations per model. Useful when switching GGUF models to compare output. |
| **Parallel** | `1` | Number of simultaneous requests (`1` to `4`). Match this with `llama-server --parallel N`. |
| **Translate this page** | — | Starts translating all untranslated visible blocks on the active tab. |
| **Stop** | — | Immediately cancels the active run and aborts in-flight server requests. |
| **Show / Hide** | — | Toggles visibility of inserted Burmese translations without deleting them. |
| **Clear** | — | Removes all Burmese translation blocks from the page so you can re-translate cleanly. |

### On-Page Floating Status Bar

An always-available floating **မြန်မာဘာသာပြန်** button appears near the bottom-right of supported pages. Tap it to translate without opening the extension toolbar popup; use the panel's **Settings** button to configure the API endpoint and optional Access token. When translation starts, a floating status box shows:
- Live progress (e.g., `Translated 12/45 · 3 cached`)
- **Stop** button while translating
- **Hide / Show** button once at least one block is translated
- **Clear** and dismiss (`×`) buttons when idle

### Example Walkthroughs

#### Example 1: Reading a Long Technical Article
1. Open a documentation page or blog post and scroll to the section you want to read.
2. Click **Translate this page** in the popup.
3. Because the extension uses **viewport-first ordering**, the paragraphs currently on your screen are translated first, followed by paragraphs below, and finally those above.
4. Code blocks (`<pre>`, `<code>`), navigation, headers, and footers are skipped automatically.
5. If you finish reading early, click **Stop** (or simply close/reload the tab)—in-flight requests are aborted immediately so your CPU/GPU stops generating right away. Clicking **Translate this page** later resumes only the remaining untranslated blocks.

#### Example 2: Comparing Two GGUF Models on the Same Page
1. Run `llama-server` with `Hy-MT3-1.8B-Q8_0.gguf`, set **Model name** to `Hy-MT3-1.8B`, and click **Translate this page**.
2. Click **Clear** to remove the translations.
3. Restart `llama-server` with another GGUF (for example, `translategemma-4b-it-Q4_K_M.gguf`).
4. Change **Model name** in the popup to `TranslateGemma-4B` (this avoids hitting the previous model's session cache) and click **Translate this page** again.

#### Example 3: Re-visiting Repeated Content
- The extension caches up to **500** translated blocks per browser session (keyed by `model::text`).
- Repeated headings, list items, or re-translated sections appear instantly and show as `cached` in the status counter.

---

## 6. Running on a Linux Server (`systemd` + Cloudflare Tunnel / LAN)

You can host the GGUF model on a headless Linux server (home server or VPS) and connect from your desktop or phone.

### A. Keep `llama-server` Running on Linux (`systemd`)

1. Download the model on your Linux server (for example into `~/hf_models`):
   ```bash
   mkdir -p "$HOME/hf_models"
   curl -L "https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/main/Hy-MT3-1.8B-Q8_0.gguf?download=true" \
     -o "$HOME/hf_models/Hy-MT3-1.8B-Q8_0.gguf"
   ```
2. Test `run-llama.sh` first:
   ```bash
   MODELS_DIR="$HOME/hf_models" ./run-llama.sh Hy-MT3-1.8B-Q8_0.gguf --cpu --threads 4
   ```
   *(Omit `--cpu` if your Linux server has a supported GPU.)*
3. Install the included [`hy-mt-llama.service`](hy-mt-llama.service) unit so the model starts automatically on boot and restarts on failure:
   ```bash
   sudo cp hy-mt-llama.service /etc/systemd/system/hy-mt-llama.service
   # Edit User, WorkingDirectory, MODELS_DIR, and --threads / --cpu as needed:
   sudo nano /etc/systemd/system/hy-mt-llama.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now hy-mt-llama.service
   sudo systemctl status hy-mt-llama.service
   ```
4. Verify locally on the Linux server:
   ```bash
   curl -s http://127.0.0.1:9931/v1/models
   ```

### B. Cloudflare Tunnel (remote access without router port forwarding)

Keep `llama-server` bound to `127.0.0.1:9931` (the default in `run-llama.sh` and `hy-mt-llama.service`). In Cloudflare Zero Trust, create a Tunnel published application route such as `translate.example.com` -> `http://127.0.0.1:9931`. Do not use `--lan`, bind the model server to `0.0.0.0`, or open/forward port 9931 for this setup; the `cloudflared` connector makes the outbound tunnel.

Protect the hostname with a Self-hosted Access application and a **Service Auth** policy whose Include selector is a **Service Token**. Create the token in Zero Trust > Access > Service Auth > Service Tokens. In the extension popup or the on-page **Settings** page, set the endpoint to `https://translate.example.com/v1/chat/completions`, and enter both the token's Client ID and Client Secret. The extension sends Cloudflare's `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers for `/v1/models` and translation requests. Keep the secret private; it is stored in this browser profile's extension storage and must not be committed or distributed in a public build. Revoke/rotate a leaked token.

The model inference remains on your Linux machine, but page text submitted for translation passes through Cloudflare's network. The extension only sends extracted text after you start translation; it does not send the page URL, cookies, or full HTML. The page-level floating control requires broad HTTP/HTTPS website access. Review that browser permission and use only on trusted pages.

### C. Direct LAN access (not needed when using Tunnel)

1. Find your desktop's local IPv4 address:
   ```bash
   hostname -I
   ```
   *(Example output: `192.168.1.20`)*
2. Start `llama-server` bound to all interfaces (`--host 0.0.0.0`):
   ```bash
   llama-server -m /path/to/Hy-MT3-1.8B-Q8_0.gguf \
     --host 0.0.0.0 --port 9931 \
     -c 8192 -ngl 99 \
     --temp 0.7 --top-p 0.6 --top-k 20 --repeat-penalty 1.05
   ```
3. Allow TCP port `9931` through your desktop firewall on your private LAN only (e.g., `sudo ufw allow from 192.168.1.0/24 to any port 9931 proto tcp`).
4. In the extension popup on the other device, set the endpoint to:
   ```text
   http://192.168.1.20:9931/v1/chat/completions
   ```
5. Approve the host permission prompt when clicking **Translate this page**.

> **Security Warning:** Do not expose port `9931` to the public internet or port-forward it on your router. `llama-server` has no authentication by default.

> **Android Browser Note:** Chrome for Android does not support regular Chrome extensions. As of 2026-12-07, Brave Android extension support is experimental and version-dependent; phone toolbar/popup UI may be unavailable. In a Brave Beta build that supports extension installation, the page's floating **မြန်မာဘာသာပြန်** launcher and **Settings** action provide an on-page path to configure the Tunnel and start translation. Check `brave://flags/#brave-android-extensions` and `brave://extensions`; some phone builds may still not support installing or operating extensions.

---

## 7. GGUF Model Test Results & Per-Model Prompts

### Tested Results (Local GGUF Models)

| Model | Speed | Quality / Notes |
| --- | --- | --- |
| `Hy-MT3-1.8B-Q8_0.gguf` | ~1.0 min | **Recommended** — best readable Myanmar quality |
| `Hy-MT3-7B-Q4_K_M.gguf` | ~5 min | Good quality, but too slow for interactive browsing |
| `MiLMMT-46-4B-v1.0.Q4_K_M.gguf` | ~1.22 s | Very fast; requires raw `/v1/completions` prompt (now auto-handled to prevent mixed Chinese/Myanmar) |
| `Index-Translate-2B.Q4_K_M.gguf` | ~1.16 s | Very fast, but Myanmar readability is weak |
| `translategemma-4b-it.Q4_K_M.gguf` | ~1 min 17 s | Confuses Thai, Burmese, English, Japanese, and other languages |
| `plamo-3-translate-0.8b-Q4_K_M.gguf` | Very fast | Japanese-focused; cannot translate Burmese |
| `Qwen-1.5B-Burmese-SFT-v2.Q4_K_M.gguf` | — | Bad quality (do not use) |
| `ShweYon-Qwen2.5-Burmese-1.5B-v1.2.i1-Q4_K_M.gguf` | Slow | Very bad quality (do not use) |

### Automatic Per-Model Prompt Templates

The extension queries `GET /v1/models` on your running `llama-server` and automatically selects the matching prompt and endpoint:

- **`Hy-MT3` (`hy-mt`, `hunyuan-mt`)** — `/v1/chat/completions`, `temp: 0.7`, `top_p: 0.6`, `top_k: 20`, `repeat_penalty: 1.05`
  - Chinese source:
    ```text
    将以下文本翻译为缅甸语，注意只需要输出翻译后的结果，不要额外解释：

    <source text>
    ```
  - Other source (English, Japanese, etc.):
    ```text
    Translate the following segment into Burmese, without additional explanation.

    <source text>
    ```

- **`MiLMMT-46-4B` (`milmmt`)** — raw `/v1/completions` (no chat template), `temp: 0`, `top_k: 1`
  ```text
  Translate this from <Source Language> to Burmese:
  <Source Language>: <source text>
  Burmese:
  ```
  *(Automatically sets `<Source Language>` to `English`, `Chinese (Traditional)`, `Chinese (Simplified)`, `Japanese`, or `Korean`.)*

- **`Index-Translate-2B` (`index-translate`)** — `/v1/chat/completions`, `temp: 0`, `enable_thinking: false`
  - Chinese source:
    ```text
    请将以下文本翻译为缅甸语，直接输出翻译结果，不要进行任何解释。
    <source text>
    ```
  - Other source:
    ```text
    Translate the following text into Burmese. Output the translation directly, without any explanation:
    <source text>
    ```

- **`TranslateGemma` (`translategemma`)** — `/v1/chat/completions`, `temp: 0.2`, `top_p: 0.9`
  ```text
  You are a professional <Source Language> (<code>) to Burmese (my) translator. Your goal is to accurately convey the meaning and nuances of the original <Source Language> text while adhering to Burmese grammar, vocabulary, and cultural sensitivities. Produce only the Burmese translation, without any additional explanations or commentary. Please translate the following <Source Language> text into Burmese:

  <source text>
  ```

- **`Qwen3` (`qwen3`)** — `/v1/chat/completions`, `temp: 0.3`, `/no_think` prefix + `<think>` tag stripping.

- **Other GGUF models** — `/v1/chat/completions`, `temp: 0.3`
  ```text
  Translate the following text into Myanmar (Burmese) using Myanmar Unicode. Output ONLY the Burmese translation, without additional explanation.

  <source text>
  ```

---

## 8. Troubleshooting

| Symptom | Cause & Fix |
| --- | --- |
| `Failed to fetch` | `llama-server` is not running, wrong port/IP, or host permission was denied. Verify with `curl` first. |
| `Endpoint must end with /v1/chat/completions` | Make sure the popup URL includes `/v1/chat/completions` at the end. |
| `Model server returned HTTP 404` | Server is not exposing OpenAI-compatible chat completions. Update `llama.cpp` to a recent version. |
| `No untranslated paragraphs found.` | The page has no visible `p`, `h1–h6`, or `li` blocks between 12 and 5,000 characters, all blocks are already Myanmar text, or the page was already translated (click **Clear** to re-translate). |
| Very slow translation | Lower `--parallel` to `1`, confirm GPU offload with `-ngl 99`, or use `Hy-MT3-1.8B-Q8_0.gguf` instead of 7B models. |
| Extension doesn't work on `chrome://` or Web Store pages | Chrome restricts extensions from injecting scripts into browser internal pages and the Chrome Web Store. Test on a normal `https://` website. |
| Old cached translation appears after changing model | Change the **Model name** field in the popup so the cache key changes, or restart the browser to clear session cache. |

---

## 9. Project Structure & Limitations

### Files
- `run-llama.sh` — Interactive/CLI launcher script for local `.gguf` models with per-model `llama serve` flags (`--cpu`, `--threads`, `--lan`, `--parallel`, `--port`)
- `hy-mt-llama.service` — `systemd` service template for running `llama-server` 24/7 on a Linux server
- `manifest.json` — Extension manifest (MV3, permissions, content script, popup, options page, service worker)
- `background.js` — Service worker handling `llama-server` requests, optional Cloudflare Access service-token headers, `Hy-MT3` sampling params, `AbortController` cancellation, and 500-entry session LRU cache
- `content.js` — DOM block extraction, Myanmar script detection, viewport-first sorting, parallel worker pool, shadow-DOM Burmese blocks (light/dark mode), and floating launcher/status bar
- `popup.html` & `popup.js` — Popup settings UI (endpoint, optional Cloudflare Access token, model name, concurrency) and page controls (Translate, Stop, Show/Hide, Clear)
- `options.html` & `options.js` — Full-tab Settings page reachable from the on-page floating panel (useful on mobile/Android browsers)

### Limitations
- Only visible `p`, `h1`–`h6`, and `li` elements outside `nav`, `header`, `footer`, `aside`, `pre`, and `code` are translated.
- Images, `<canvas>`, PDFs, and text inside closed shadow roots or custom non-semantic `<div>` layouts are not extracted.
- Blocks shorter than 12 characters or longer than 5,000 characters are skipped.
- `Hy-MT3-1.8B` does not use a system prompt, so translation rules are prepended to each user message.
