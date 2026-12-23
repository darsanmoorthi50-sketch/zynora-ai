# Zynora — Universal Speaking AI Assistant, Image Creator & Photo Editor

A zero-dependency, ChatGPT-style AI assistant that works in **any language**, speaks out loud like a live voice assistant, pulls **real-time current news/weather/crypto/currency**, **generates AI images**, **analyzes uploaded photos**, and includes a full **built-in Photo Editor Studio**.

## Quick Start (Local)

Open `index.html` directly in Chrome, Edge, Firefox, or Safari — **no install or build step needed**.

## Publish Publicly on GitHub Pages (Free Public Link)

This repo already includes `.nojekyll` and `.github/workflows/pages.yml` for automatic deployment.

1. Go to [github.com/new](https://github.com/new) and create a **Public** repository (e.g., `zynora-ai`).
2. Click **uploading an existing file**, drag-and-drop **all files and folders** from `C:\Users\Darsan\.gemini\antigravity\scratch\omni-ai-assistant` (including `.github` and `.nojekyll`), and click **Commit changes**.
3. Open **Settings → Pages**. Under **Build and deployment**, select **Source: Deploy from a branch** → **main** → **`/ (root)`** → **Save** (or select **GitHub Actions**).
4. Within 1–2 minutes your public link will be live at:
   `https://<your-username>.github.io/<repo-name>/`

## Key Capabilities

- **Speaking Voice Assistant Mode** — Tap **Voice Mode** for a hands-free orb loop (listen → think → speak back in your language → listen again), plus an **Auto-Speak** toggle, voice picker, and speech speed slider.
- **All-Languages Auto-Detection** — Start in Tamil, Hindi, Telugu, Kannada, Malayalam, Bengali, Spanish, French, German, Arabic, Chinese, Japanese, Korean, Russian, and 25+ more languages.
- **Live Current Updates** — Today's breaking news, Wikipedia *In the News*, trending topics, tech/AI headlines, live weather, live crypto prices (CoinGecko), and live currency rates (ExchangeRate-API).
- **AI Image Generation** — Type `"Generate an image of ..."` or click the Image icon (free via Pollinations.ai, or DALL·E 3 when OpenAI key is set).
- **Image Upload & Vision** — Attach button, drag-and-drop, or `Ctrl+V` paste (sends to Gemini/OpenAI Vision when connected, or analyzes dimensions/lighting/palette locally).
- **Built-in Photo Editor Studio** — Filters, brightness/contrast/saturation/warmth/hue/blur/vignette, rotate/flip, crop ratios, text overlay, freehand brush drawing, Undo/Reset, Download PNG, and Send back to Chat.
- **Optional LLM + Live RAG** — Connect Gemini, OpenAI, OpenRouter, or local Ollama in **Settings**. Keys stay strictly in browser `localStorage`.

## Files

- `index.html` — App shell, top bar, composer, voice overlay, modals
- `styles.css` — Dark obsidian & Studio Light design system + Studio/Voice UI
- `knowledge.js` — All 118 periodic table elements, offline encyclopedia, starters
- `tools.js` — Safe math parser, unit converter, clock/calendar, primes, JSON/Base64
- `i18n.js` — Language detection, localized greetings/small talk, live translation
- `live.js` — Breaking news, Wikipedia featured feed, Hacker News, crypto & currency
- `media.js` — AI image generator, local image analyzer, HTML5 Canvas photo editor engine
- `studio.js` — Voice mode loop, AI image modal, photo editor UI, lightbox
- `engine.js` — Universal router, Markdown renderer, multimodal LLM + RAG
- `app.js` — Chat state, attachments, streaming, speech synthesis, persistence
