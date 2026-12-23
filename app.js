/* ============================================================
   Zynora — Interactive ChatGPT-Style UI Controller
   Supports multilingual conversation tracking, live status updates,
   Edit & Regenerate, rich News/Crypto/Weather/Element/Image widgets,
   speaking assistant mode, auto-speak TTS, photo upload/vision,
   AI image generation, photo editor studio, bookmarks & themes.
   ============================================================ */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    chats: 'zynora_chats_v1',
    bookmarks: 'zynora_bookmarks_v1',
    settings: 'zynora_settings_v1'
  };

  const DEFAULT_SETTINGS = {
    engineMode: 'live',
    language: 'auto',
    apiKey: '',
    apiModel: '',
    apiBase: '',
    useRAG: true,
    theme: 'dark',
    fontSize: 'normal',
    autocomplete: true,
    stream: true,
    autoSpeak: false,
    voiceRate: 1.0,
    voiceName: '',
    depth: 'balanced'
  };

  const state = {
    chats: [],
    activeChatId: null,
    bookmarks: [],
    settings: { ...DEFAULT_SETTINGS },
    pendingImages: [],
    abortController: null,
    isGenerating: false,
    streamTimer: null,
    lastEntity: null,
    activeLang: 'en',
    recognition: null,
    isRecording: false,
    speakingMsgId: null,
    acItems: [],
    acIndex: -1,
    acTimer: null
  };

  const $ = (id) => document.getElementById(id);

  // ---------------- Persistence ----------------

  function loadState() {
    try {
      state.chats = JSON.parse(localStorage.getItem(STORAGE_KEYS.chats) || '[]');
      state.bookmarks = JSON.parse(localStorage.getItem(STORAGE_KEYS.bookmarks) || '[]');
      state.settings = {
        ...DEFAULT_SETTINGS,
        ...(JSON.parse(localStorage.getItem(STORAGE_KEYS.settings) || '{}'))
      };
    } catch {
      state.chats = [];
      state.bookmarks = [];
      state.settings = { ...DEFAULT_SETTINGS };
    }
  }

  function saveChats() {
    try { localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(state.chats)); } catch {}
  }

  function saveBookmarks() {
    try { localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(state.bookmarks)); } catch {}
    $('savedCount').textContent = String(state.bookmarks.length);
  }

  function saveSettings() {
    try { localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings)); } catch {}
  }

  // ---------------- UI Utilities ----------------

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('toastContainer').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function applyThemeAndPrefs() {
    document.documentElement.setAttribute('data-theme', state.settings.theme);
    document.documentElement.setAttribute('data-font-size', state.settings.fontSize);

    document.querySelectorAll('.depth-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.depth === state.settings.depth);
    });

    const langSel = $('languageSelect');
    if (langSel) langSel.value = state.settings.language || 'auto';

    $('autoSpeakBtn')?.classList.toggle('auto-speak-on', Boolean(state.settings.autoSpeak));

    const dot = $('statusDot');
    const lbl = $('engineStatusLabel');
    dot.classList.remove('llm', 'offline');

    if (state.settings.engineMode !== 'live' && (state.settings.engineMode === 'ollama' || state.settings.apiKey)) {
      dot.classList.add('llm');
      const map = { gemini: 'Gemini', openai: 'OpenAI', openrouter: 'OpenRouter', ollama: 'Ollama' };
      lbl.textContent = `${map[state.settings.engineMode] || 'LLM'}${state.settings.useRAG ? ' + Live RAG' : ''}`;
    } else if (!navigator.onLine) {
      dot.classList.add('offline');
      lbl.textContent = 'Offline Knowledge Mode';
    } else {
      lbl.textContent = 'Zynora Live AI';
    }

    $('networkIndicator').textContent = navigator.onLine ? '' : 'Offline';
  }

  function openModal(id) { $(id).classList.remove('hidden'); }
  function closeModal(id) { $(id).classList.add('hidden'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function formatTime(ts) { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

  function getActiveLangInfo() {
    const code = (state.settings.language && state.settings.language !== 'auto')
      ? state.settings.language
      : state.activeLang || 'en';
    return window.Zynora.I18n?.getLangInfo(code) || { code: 'en', name: 'English', native: 'English', speech: 'en-US', wiki: 'en', dir: 'ltr' };
  }

  // ---------------- Speech Synthesis Engine ----------------

  function populateVoicesList() {
    const sel = $('voiceSelect');
    if (!sel || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices() || [];
    const cur = state.settings.voiceName || '';
    sel.innerHTML = `<option value="">Auto (Match Language)</option>` +
      voices.map(v => `<option value="${window.Zynora.Engine.escapeHtml(v.name)}">${window.Zynora.Engine.escapeHtml(v.name)} (${v.lang})</option>`).join('');
    sel.value = cur;
  }

  function stripToSpeech(md) {
    return String(md || '')
      .replace(/```[\s\S]*?```/g, 'Code block.')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\|[\s:|-]+\|/g, ' ')
      .replace(/[#*_`|>\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function speakText(text, langSpeech = 'en-US', onEnd = null) {
    if (!('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = Number(state.settings.voiceRate) || 1.0;
    utter.lang = langSpeech;

    const voices = window.speechSynthesis.getVoices() || [];
    if (state.settings.voiceName) {
      const picked = voices.find(v => v.name === state.settings.voiceName);
      if (picked) utter.voice = picked;
    } else if (langSpeech) {
      const prefix = langSpeech.split('-')[0].toLowerCase();
      const matched = voices.find(v => v.lang.toLowerCase() === langSpeech.toLowerCase()) ||
                      voices.find(v => v.lang.toLowerCase().startsWith(prefix));
      if (matched) utter.voice = matched;
    }

    utter.onend = () => { if (onEnd) onEnd(); };
    utter.onerror = () => { if (onEnd) onEnd(); };
    window.speechSynthesis.speak(utter);
  }

  // ---------------- Pending Image Attachments ----------------

  function renderPendingImages() {
    const strip = $('attachmentsStrip');
    if (!strip) return;
    if (!state.pendingImages.length) {
      strip.classList.add('hidden');
      strip.innerHTML = '';
      return;
    }
    strip.classList.remove('hidden');
    const esc = window.Zynora.Engine.escapeHtml;
    strip.innerHTML = state.pendingImages.map((img, i) => `
      <div class="attachment-chip">
        <img src="${esc(img.dataUrl)}" alt="${esc(img.name)}">
        <div>
          <div style="max-width:110px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(img.name)}</div>
          <button type="button" class="msg-action-btn" style="padding:1px 0;color:var(--accent-3)" data-edit-pending="${i}">Edit Photo</button>
        </div>
        <button type="button" class="attachment-chip-remove" data-rm-pending="${i}" aria-label="Remove image">✕</button>
      </div>
    `).join('');

    strip.querySelectorAll('[data-rm-pending]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.pendingImages.splice(Number(btn.dataset.rmPending), 1);
        renderPendingImages();
      });
    });
    strip.querySelectorAll('[data-edit-pending]').forEach(btn => {
      btn.addEventListener('click', () => {
        const im = state.pendingImages[Number(btn.dataset.editPending)];
        if (im) window.Zynora.Studio?.openPhotoEditor(im.dataUrl);
      });
    });
  }

  function addImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 10 * 1024 * 1024) {
      toast('Image too large (max 10 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.pendingImages.push({ dataUrl: reader.result, name: file.name || 'photo.png', mimeType: file.type });
      renderPendingImages();
    };
    reader.readAsDataURL(file);
  }

  // ---------------- Sidebar & Domains ----------------

  function renderDomainsAndStarters() {
    const { DOMAINS, STARTER_PROMPTS } = window.Zynora.Knowledge;
    const dGrid = $('domainGrid');
    dGrid.innerHTML = '';
    DOMAINS.forEach(d => {
      const btn = document.createElement('button');
      btn.className = 'domain-chip';
      btn.innerHTML = `<span>${d.icon}</span><span>${d.label}</span>`;
      btn.addEventListener('click', () => { closeMobileDrawers(); sendMessage(d.query); });
      dGrid.appendChild(btn);
    });

    const sChips = $('starterChips');
    sChips.innerHTML = '';
    STARTER_PROMPTS.forEach(p => {
      const btn = document.createElement('button');
      btn.className = 'chip-btn';
      btn.textContent = p;
      btn.addEventListener('click', () => sendMessage(p));
      sChips.appendChild(btn);
    });
  }

  function renderChatList(filter = '') {
    const list = $('chatList');
    const q = filter.trim().toLowerCase();
    const items = state.chats.filter(c =>
      !q || c.title.toLowerCase().includes(q) || c.messages.some(m => (m.text || '').toLowerCase().includes(q))
    );

    if (!items.length) {
      list.innerHTML = `<div class="chat-list-empty">${q ? 'No matching chats.' : 'Your conversations appear here.'}</div>`;
      return;
    }

    list.innerHTML = '';
    items.forEach(chat => {
      const el = document.createElement('div');
      el.className = `chat-item${chat.id === state.activeChatId ? ' active' : ''}`;
      el.innerHTML = `
        <span class="chat-item-title">${window.Zynora.Engine.escapeHtml(chat.title)}</span>
        <button class="chat-item-del" title="Delete conversation" aria-label="Delete conversation">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>
        </button>
      `;
      el.addEventListener('click', (e) => {
        if (e.target.closest('.chat-item-del')) {
          e.stopPropagation();
          deleteChat(chat.id);
          return;
        }
        selectChat(chat.id);
        closeMobileDrawers();
      });
      list.appendChild(el);
    });
  }

  function createNewChat(switchView = true) {
    stopGeneration();
    state.activeChatId = null;
    state.lastEntity = null;
    state.pendingImages = [];
    renderPendingImages();
    state.activeLang = state.settings.language !== 'auto' ? state.settings.language : 'en';
    updateContextHint();
    renderChatList($('chatSearchInput').value);
    if (switchView) {
      $('welcomeView').classList.remove('hidden');
      $('messagesContainer').classList.add('hidden');
      $('messagesContainer').innerHTML = '';
      renderInspectorEntity(null);
      $('promptInput').focus();
    }
  }

  function selectChat(id) {
    stopGeneration();
    const chat = state.chats.find(c => c.id === id);
    if (!chat) return;
    state.activeChatId = id;
    state.activeLang = chat.lang || 'en';
    renderChatList($('chatSearchInput').value);
    $('welcomeView').classList.add('hidden');
    const container = $('messagesContainer');
    container.classList.remove('hidden');
    container.innerHTML = '';

    let latestEntity = null;
    chat.messages.forEach(m => {
      appendMessageEl(m, false);
      if (m.entity) latestEntity = m.entity;
    });
    state.lastEntity = latestEntity;
    renderInspectorEntity(latestEntity);
    updateContextHint();
    scrollStageToBottom(false);
  }

  function deleteChat(id) {
    state.chats = state.chats.filter(c => c.id !== id);
    saveChats();
    if (state.activeChatId === id) createNewChat(true);
    else renderChatList($('chatSearchInput').value);
    toast('Conversation deleted');
  }

  function updateContextHint() {
    const parts = [];
    const langInfo = getActiveLangInfo();
    if (state.settings.language === 'auto' && state.activeLang && state.activeLang !== 'en') {
      parts.push(`🌐 ${langInfo.native}`);
    }
    if (state.lastEntity?.title) parts.push(`Topic: ${state.lastEntity.title}`);
    $('composerContextHint').textContent = parts.join(' · ');
  }

  // ---------------- Rich Widget Rendering ----------------

  function renderWidgetHtml(widget) {
    if (!widget) return '';
    const esc = window.Zynora.Engine.escapeHtml;

    if (widget.type === 'ai_image') {
      return `
        <div class="ai-image-card" data-img-url="${esc(widget.url)}" data-img-prompt="${esc(widget.displayPrompt || widget.prompt)}" data-img-aspect="${esc(widget.aspect || '1:1')}">
          <div class="ai-image-stage">
            <div class="ai-image-loader">
              <span class="typing-dots"><span></span><span></span><span></span></span>
              <span>Painting your AI image…</span>
            </div>
            <img src="${esc(widget.url)}" alt="${esc(widget.displayPrompt || widget.prompt)}" loading="lazy" style="opacity:0;transition:opacity 0.35s">
          </div>
          <div class="ai-image-footer">
            <span class="muted" style="font-size:0.75rem">${esc(widget.provider || 'Zynora AI Image')} · ${esc(widget.aspect || '1:1')}</span>
            <div class="ai-image-actions">
              <button type="button" class="btn-secondary btn-sm" data-img-act="edit">🎨 Edit Photo</button>
              <button type="button" class="btn-secondary btn-sm" data-img-act="regen">↻ New</button>
              <a class="btn-primary btn-sm" href="${esc(widget.url)}" download="zynora_ai_${widget.seed || Date.now()}.png" target="_blank" rel="noopener noreferrer">↓ Download</a>
            </div>
          </div>
        </div>
      `;
    }

    if (widget.type === 'photo_info') {
      const swatches = (widget.palette || []).map(hex =>
        `<span class="swatch"><span class="swatch-dot" style="background:${esc(hex)}"></span>${esc(hex)}</span>`
      ).join('');
      return `
        <div class="rich-widget">
          <div class="palette-row">${swatches}</div>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn-primary btn-sm" data-photo-edit="${esc(widget.src)}">🎨 Edit in Photo Studio</button>
            <button type="button" class="btn-secondary btn-sm" data-photo-reimagine="Generate an image of a cinematic artistic reinterpretation of ${esc(widget.name)}">✨ AI Reimagine</button>
          </div>
        </div>
      `;
    }

    if (widget.type === 'calc') {
      return `
        <div class="rich-widget">
          <div class="calc-highlight">
            <span class="calc-expr">${esc(widget.expr)}</span>
            <span class="calc-result">${esc(widget.result)}</span>
          </div>
        </div>
      `;
    }

    if (widget.type === 'crypto') {
      return `
        <div class="rich-widget">
          <div class="crypto-hero">
            <div>
              <div style="font-size:0.76rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;font-weight:600">Live Crypto · ${esc(widget.name)}</div>
              <div class="crypto-price">${esc(widget.usd)}</div>
              <div style="font-size:0.82rem;color:var(--text-secondary)">${esc(widget.inr)} · ${esc(widget.eur)}</div>
            </div>
            <span class="crypto-change ${widget.positive ? 'pos' : 'neg'}">24h ${esc(widget.change)}</span>
          </div>
        </div>
      `;
    }

    if (widget.type === 'news') {
      const itemsHtml = (widget.items || []).map(it => `
        <a class="news-item-link" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">
          <div class="news-item-title">${esc(it.title)}</div>
          <div class="news-item-meta">${esc([it.source, it.time].filter(Boolean).join(' · '))}</div>
        </a>
      `).join('');
      return `
        <div class="rich-widget">
          <div class="news-widget-header">
            <span class="news-live-badge"><span class="live-pulse"></span>Live Updates</span>
            <span class="muted" style="font-size:0.74rem">${esc(widget.date || '')}</span>
          </div>
          <div class="news-widget-list">${itemsHtml}</div>
        </div>
      `;
    }

    if (widget.type === 'weather') {
      const daysHtml = (widget.days || []).map(d => `
        <div class="weather-day">
          <strong>${esc(d.label)}</strong>
          <div style="font-size:1.4rem;margin:2px 0">${d.emoji}</div>
          <div>${d.high}° / <span class="muted">${d.low}°</span></div>
          <div class="muted">${d.rain}% rain</div>
        </div>
      `).join('');
      return `
        <div class="rich-widget">
          <div class="weather-hero">
            <div class="weather-temp-block">
              <span class="weather-emoji">${widget.emoji}</span>
              <div>
                <div class="weather-temp">${widget.tempC}°C <span class="muted" style="font-size:1rem">/ ${widget.tempF}°F</span></div>
                <div style="font-size:0.84rem;color:var(--text-secondary)">${esc(widget.cond)} · ${esc(widget.place)}</div>
              </div>
            </div>
            <div class="weather-stats">
              <div>Feels like <strong>${widget.feelsLike}°C</strong></div>
              <div>Humidity <strong>${widget.humidity}%</strong></div>
              <div>Wind <strong>${widget.wind} km/h</strong></div>
            </div>
          </div>
          <div class="weather-days">${daysHtml}</div>
        </div>
      `;
    }

    if (widget.type === 'element') {
      const el = widget.element;
      return `
        <div class="rich-widget">
          <div class="element-badge-card">
            <div class="element-tile">
              <span class="el-num">${el.number}</span>
              <span class="el-sym">${esc(el.symbol)}</span>
              <span class="el-mass">${el.mass}</span>
            </div>
            <div>
              <h3 style="margin:0 0 4px">${esc(el.name)}</h3>
              <div style="color:var(--accent-3);font-size:0.84rem;font-weight:600;margin-bottom:6px">${esc(el.category)}</div>
              <div style="font-size:0.84rem;color:var(--text-secondary)">Phase: <strong>${esc(el.phase)}</strong> · Group ${el.group} · Period ${el.period}</div>
            </div>
          </div>
        </div>
      `;
    }

    if (widget.type === 'country') {
      return `
        <div class="rich-widget">
          <div class="country-hero">
            ${widget.flag ? `<img class="country-flag" src="${esc(widget.flag)}" alt="${esc(widget.name)} flag">` : ''}
            <div>
              <div style="font-size:1.1rem;font-weight:700">${esc(widget.name)}</div>
              <div style="font-size:0.8rem;color:var(--text-muted)">${esc(widget.official)} · ${esc(widget.region)}</div>
            </div>
          </div>
          <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:0.84rem;color:var(--text-secondary)">
            <span>Capital: <strong style="color:var(--text-primary)">${esc(widget.capital)}</strong></span>
            <span>Population: <strong style="color:var(--text-primary)">${esc(widget.pop)}</strong></span>
          </div>
        </div>
      `;
    }

    return '';
  }

  // ---------------- Messages Rendering ----------------

  function appendMessageEl(msg, isNew = true) {
    const container = $('messagesContainer');
    const esc = window.Zynora.Engine.escapeHtml;
    const div = document.createElement('div');
    div.className = `message ${msg.role}`;
    div.dataset.msgId = msg.id;

    if (msg.role === 'user') {
      const imgsHtml = (msg.images || []).length
        ? `<div class="user-bubble-images">${msg.images.map(im => `<img class="user-bubble-img" src="${esc(im.dataUrl)}" alt="${esc(im.name || 'photo')}">`).join('')}</div>`
        : '';
      div.innerHTML = `
        <div class="user-bubble">${imgsHtml}${esc(msg.text)}</div>
        <div class="user-msg-actions">
          <button type="button" class="msg-action-btn" data-user-action="edit" title="Edit & ask again">Edit</button>
          <button type="button" class="msg-action-btn" data-user-action="copy" title="Copy message">Copy</button>
        </div>
      `;
      div.querySelectorAll('.user-bubble-img').forEach(img => {
        img.addEventListener('click', () => window.Zynora.Studio?.openLightbox(img.src));
      });
      div.querySelector('[data-user-action="edit"]').addEventListener('click', () => {
        $('promptInput').value = msg.text;
        autoResizeTextarea();
        $('promptInput').focus();
      });
      div.querySelector('[data-user-action="copy"]').addEventListener('click', () => {
        navigator.clipboard?.writeText(msg.text).then(() => toast('Copied!'));
      });
      container.appendChild(div);
      return div;
    }

    const msgLangInfo = window.Zynora.I18n?.getLangInfo(msg.lang || 'en') || { dir: 'ltr' };
    const isBookmarked = state.bookmarks.some(b => b.msgId === msg.id);
    const sourcesHtml = (msg.sources || []).length
      ? `<div class="sources-strip">${msg.sources.map(s =>
          `<a class="source-card" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer"><span>↗ ${esc(s.title)}</span></a>`
        ).join('')}</div>`
      : '';

    const followUpsHtml = (msg.followUps || []).length
      ? `<div class="followup-strip">${msg.followUps.map(f =>
          `<button type="button" class="followup-chip" data-followup="${esc(f)}">↳ ${esc(f)}</button>`
        ).join('')}</div>`
      : '';

    div.innerHTML = `
      <div class="ai-avatar" aria-hidden="true">
        <svg viewBox="0 0 36 36" fill="none">
          <circle cx="18" cy="18" r="10.5" stroke="currentColor" stroke-width="2.4"/>
          <circle cx="18" cy="18" r="3.4" fill="currentColor"/>
        </svg>
      </div>
      <div class="ai-content">
        <div class="ai-meta">
          <span class="ai-name">Zynora</span>
          ${msg.sourceLabel ? `<span class="source-pill">${esc(msg.sourceLabel)}</span>` : ''}
          <span class="ai-time">${formatTime(msg.ts || Date.now())}</span>
        </div>
        ${renderWidgetHtml(msg.widget)}
        <div class="md-body" dir="${msgLangInfo.dir}">${window.Zynora.Engine.renderMarkdown(msg.text)}</div>
        ${sourcesHtml}
        ${followUpsHtml}
        <div class="msg-actions">
          <button type="button" class="msg-action-btn" data-action="copy" title="Copy answer">Copy</button>
          <button type="button" class="msg-action-btn" data-action="regenerate" title="Regenerate answer">Retry</button>
          <button type="button" class="msg-action-btn" data-action="speak" title="Read aloud">Listen</button>
          <button type="button" class="msg-action-btn ${isBookmarked ? 'active' : ''}" data-action="bookmark" title="Save to notes">${isBookmarked ? 'Saved' : 'Save'}</button>
          ${msg.entity?.wikiTitle ? `<button type="button" class="msg-action-btn" data-action="readfull">Full Article</button>` : ''}
        </div>
      </div>
    `;

    bindMessageActions(div, msg);
    container.appendChild(div);
    if (isNew) scrollStageToBottom(true);
    return div;
  }

  function bindMessageActions(el, msg) {
    // AI Image Card loader & buttons
    const aiCard = el.querySelector('.ai-image-card');
    if (aiCard) {
      const img = aiCard.querySelector('img');
      const loader = aiCard.querySelector('.ai-image-loader');
      if (img) {
        img.addEventListener('load', () => {
          img.style.opacity = '1';
          if (loader) loader.remove();
        });
        img.addEventListener('error', () => {
          if (loader) loader.innerHTML = `<span style="color:#f87171;padding:12px">Image server busy — click <strong>New</strong> to retry.</span>`;
        });
        img.addEventListener('click', () => window.Zynora.Studio?.openLightbox(img.src));
        if (img.complete && img.naturalWidth) {
          img.style.opacity = '1';
          if (loader) loader.remove();
        }
      }
      aiCard.querySelector('[data-img-act="edit"]')?.addEventListener('click', () => {
        window.Zynora.Studio?.openPhotoEditor(aiCard.dataset.imgUrl);
      });
      aiCard.querySelector('[data-img-act="regen"]')?.addEventListener('click', () => {
        sendMessage(`Generate an image of ${aiCard.dataset.imgPrompt}`, { aspectRatio: aiCard.dataset.imgAspect });
      });
    }

    el.querySelectorAll('[data-photo-edit]').forEach(btn => {
      btn.addEventListener('click', () => window.Zynora.Studio?.openPhotoEditor(btn.dataset.photoEdit));
    });
    el.querySelectorAll('[data-photo-reimagine]').forEach(btn => {
      btn.addEventListener('click', () => sendMessage(btn.dataset.photoReimagine));
    });

    el.querySelectorAll('.followup-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.followup === 'Open Photo Editor') {
          window.Zynora.Studio?.openPhotoEditor();
          return;
        }
        sendMessage(btn.dataset.followup);
      });
    });

    el.querySelectorAll('.copy-code-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const code = btn.closest('.code-block-wrap').querySelector('code').textContent;
        navigator.clipboard?.writeText(code).then(() => {
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
        });
      });
    });

    el.querySelectorAll('.msg-action-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.action;
        if (act === 'copy') {
          navigator.clipboard?.writeText(msg.text).then(() => toast('Answer copied to clipboard'));
        } else if (act === 'regenerate') {
          const chat = state.chats.find(c => c.id === state.activeChatId);
          if (!chat) return;
          const idx = chat.messages.findIndex(m => m.id === msg.id);
          if (idx > 0 && chat.messages[idx - 1].role === 'user') {
            sendMessage(chat.messages[idx - 1].text);
          }
        } else if (act === 'speak') {
          toggleSpeech(msg, btn);
        } else if (act === 'bookmark') {
          toggleBookmark(msg, btn);
        } else if (act === 'readfull' && msg.entity?.wikiTitle) {
          openFullArticle(msg.entity.wikiTitle, msg.entity.wikiLang || 'en');
        }
      });
    });
  }

  function scrollStageToBottom(smooth = true) {
    const stage = $('stage');
    requestAnimationFrame(() => {
      stage.scrollTo({ top: stage.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  // ---------------- Sending & Streaming ----------------

  async function sendMessage(rawText, opts = {}) {
    const attached = state.pendingImages.slice();
    const typed = (rawText !== undefined ? rawText : $('promptInput').value).trim();
    const text = typed || (attached.length ? 'Analyze this image' : '');
    if (!text) return;

    hideAutocomplete();
    stopGeneration();

    $('promptInput').value = '';
    state.pendingImages = [];
    renderPendingImages();
    autoResizeTextarea();
    $('welcomeView').classList.add('hidden');
    $('messagesContainer').classList.remove('hidden');

    const detectedLang = window.Zynora.I18n?.detectLanguage(text);
    let chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) {
      const initialLang = (state.settings.language && state.settings.language !== 'auto')
        ? state.settings.language
        : (detectedLang || 'en');
      chat = {
        id: uid(),
        title: text.length > 48 ? text.slice(0, 48) + '…' : text,
        lang: initialLang,
        createdAt: Date.now(),
        messages: []
      };
      state.chats.unshift(chat);
      state.activeChatId = chat.id;
      state.activeLang = initialLang;
    } else if (detectedLang && detectedLang !== 'en' && state.settings.language === 'auto') {
      chat.lang = detectedLang;
      state.activeLang = detectedLang;
    }

    const userMsg = { id: uid(), role: 'user', text, images: attached, ts: Date.now() };
    chat.messages.push(userMsg);
    saveChats();
    renderChatList($('chatSearchInput').value);
    appendMessageEl(userMsg, true);

    const thinkingEl = document.createElement('div');
    thinkingEl.className = 'message assistant';
    const initStatus = window.Zynora.I18n?.getCopy(state.activeLang)?.thinking || 'Thinking & checking live updates...';
    thinkingEl.innerHTML = `
      <div class="ai-avatar" aria-hidden="true">
        <svg viewBox="0 0 36 36" fill="none">
          <circle cx="18" cy="18" r="10.5" stroke="currentColor" stroke-width="2.4"/>
          <circle cx="18" cy="18" r="3.4" fill="currentColor"/>
        </svg>
      </div>
      <div class="ai-content">
        <div class="thinking-box">
          <span class="typing-dots"><span></span><span></span><span></span></span>
          <span class="thinking-status">${window.Zynora.Engine.escapeHtml(initStatus)}</span>
        </div>
      </div>
    `;
    $('messagesContainer').appendChild(thinkingEl);
    scrollStageToBottom(true);

    state.isGenerating = true;
    state.abortController = new AbortController();
    $('sendBtn').classList.add('hidden');
    $('stopBtn').classList.remove('hidden');

    try {
      const result = await window.Zynora.Engine.answerQuestion(text, {
        depth: state.settings.depth,
        settings: state.settings,
        history: chat.messages.slice(0, -1),
        lastTopic: state.lastEntity?.title || '',
        conversationLang: chat.lang || state.activeLang,
        images: attached,
        aspectRatio: opts.aspectRatio || '1:1',
        signal: state.abortController.signal,
        onStatus: (statusMsg) => {
          const st = thinkingEl.querySelector('.thinking-status');
          if (st) st.textContent = statusMsg;
        }
      });

      thinkingEl.remove();

      if (result.lang) {
        chat.lang = result.lang;
        state.activeLang = result.lang;
      }

      const aiMsg = {
        id: uid(),
        role: 'assistant',
        text: result.markdown,
        lang: result.lang || chat.lang || 'en',
        sourceLabel: result.sourceLabel,
        widget: result.widget || null,
        sources: result.sources || [],
        followUps: result.followUps || [],
        entity: result.entity || null,
        ts: Date.now()
      };

      chat.messages.push(aiMsg);
      saveChats();

      if (aiMsg.entity) {
        state.lastEntity = aiMsg.entity;
        renderInspectorEntity(aiMsg.entity);
      }
      updateContextHint();

      const onReplyDisplayed = () => {
        const plain = stripToSpeech(aiMsg.text);
        const langSpeech = window.Zynora.I18n?.getLangInfo(aiMsg.lang || 'en')?.speech || 'en-US';
        if (window.Zynora.Studio?.isVoiceModeActive()) {
          window.Zynora.Studio.onAssistantSpokenReply(plain, langSpeech);
        } else if (state.settings.autoSpeak) {
          speakText(plain, langSpeech);
        }
      };

      if (state.settings.stream && aiMsg.text.length > 40 && !aiMsg.widget?.type?.includes('image')) {
        streamMessage(aiMsg, onReplyDisplayed);
      } else {
        appendMessageEl(aiMsg, true);
        finishGeneration();
        onReplyDisplayed();
      }
    } catch (err) {
      thinkingEl.remove();
      if (err.name === 'AbortError') { finishGeneration(); return; }
      const errMsg = {
        id: uid(),
        role: 'assistant',
        text: `Something went wrong while answering your question (\`${err.message}\`). Please try again.`,
        sourceLabel: 'Error',
        sources: [],
        followUps: [],
        ts: Date.now()
      };
      chat.messages.push(errMsg);
      saveChats();
      appendMessageEl(errMsg, true);
      finishGeneration();
    }
  }

  function streamMessage(msg, onDone) {
    const placeholder = { ...msg, text: '', followUps: [] };
    const el = appendMessageEl(placeholder, true);
    const mdBody = el.querySelector('.md-body');
    const tokens = msg.text.split(/(\s+)/);
    let idx = 0;
    let built = '';

    const step = () => {
      const chunkSize = tokens.length > 260 ? 6 : 3;
      for (let c = 0; c < chunkSize && idx < tokens.length; c++) built += tokens[idx++];
      mdBody.innerHTML = window.Zynora.Engine.renderMarkdown(built);
      scrollStageToBottom(false);

      if (idx < tokens.length && state.isGenerating) {
        state.streamTimer = setTimeout(step, 20);
      } else {
        el.remove();
        appendMessageEl(msg, true);
        finishGeneration();
        if (onDone) onDone();
      }
    };
    step();
  }

  function stopGeneration() {
    if (state.abortController) { state.abortController.abort(); state.abortController = null; }
    if (state.streamTimer) { clearTimeout(state.streamTimer); state.streamTimer = null; }
    finishGeneration();
  }

  function finishGeneration() {
    state.isGenerating = false;
    $('sendBtn').classList.remove('hidden');
    $('stopBtn').classList.add('hidden');
  }

  // ---------------- Inspector, Saved Notes, Reader ----------------

  function renderInspectorEntity(entity) {
    const empty = $('inspectorEmpty');
    const card = $('inspectorCardContent');
    if (!entity) {
      empty.classList.remove('hidden');
      card.classList.add('hidden');
      card.innerHTML = '';
      return;
    }

    const esc = window.Zynora.Engine.escapeHtml;
    empty.classList.add('hidden');
    card.classList.remove('hidden');

    const factsHtml = (entity.facts || []).length
      ? `<div class="entity-facts">${entity.facts.map(f => `<div class="fact-row"><span class="fact-label">${esc(f.label)}</span><span class="fact-val">${esc(f.value)}</span></div>`).join('')}</div>`
      : '';

    const relatedHtml = (entity.related || []).length
      ? `<div><div class="mini-label" style="margin-bottom:6px">Explore Related</div><div class="related-list">${entity.related.map(r => `<button type="button" class="related-item" data-related="${esc(r)}">→ ${esc(r)}</button>`).join('')}</div></div>`
      : '';

    card.innerHTML = `
      <div class="entity-card">
        ${entity.image ? `<img class="entity-image" src="${esc(entity.image)}" alt="${esc(entity.title)}">` : ''}
        <div>
          <h3 class="entity-title">${esc(entity.title)}</h3>
          ${entity.subtitle ? `<p class="entity-subtitle">${esc(entity.subtitle)}</p>` : ''}
        </div>
        ${entity.summary ? `<p class="entity-summary">${esc(entity.summary)}</p>` : ''}
        ${factsHtml}
        <div class="entity-actions">
          ${entity.wikiTitle ? `<button type="button" class="btn-primary btn-sm" id="inspectorReadFullBtn">Read Full Article</button>` : ''}
          ${entity.url ? `<a href="${esc(entity.url)}" target="_blank" rel="noopener noreferrer" class="btn-secondary btn-sm">Open Source ↗</a>` : ''}
        </div>
        ${relatedHtml}
      </div>
    `;

    $('inspectorReadFullBtn')?.addEventListener('click', () => openFullArticle(entity.wikiTitle, entity.wikiLang || 'en'));
    card.querySelectorAll('.related-item').forEach(btn => {
      btn.addEventListener('click', () => { closeMobileDrawers(); sendMessage(btn.dataset.related); });
    });
  }

  function renderSavedNotes() {
    const list = $('savedNotesList');
    const esc = window.Zynora.Engine.escapeHtml;
    if (!state.bookmarks.length) {
      list.innerHTML = `<div class="inspector-empty"><p>No saved notes yet. Click <strong>Save</strong> beneath any answer to bookmark it here.</p></div>`;
      return;
    }
    list.innerHTML = state.bookmarks.map(b => `
      <div class="saved-note-card">
        <div class="saved-note-head">
          <div class="saved-note-title">${esc(b.title)}</div>
          <button class="chat-item-del" style="opacity:1" data-del-bm="${esc(b.id)}" title="Remove note">✕</button>
        </div>
        <div class="saved-note-excerpt">${esc(b.text.replace(/[#*`>]/g, ''))}</div>
        <div class="saved-note-foot">
          <span>${esc(b.sourceLabel || 'Saved Note')}</span>
          <button class="msg-action-btn" data-ask-bm="${esc(b.title)}">Ask again</button>
        </div>
      </div>
    `).join('');

    list.querySelectorAll('[data-del-bm]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.bookmarks = state.bookmarks.filter(b => b.id !== btn.dataset.delBm);
        saveBookmarks(); renderSavedNotes(); toast('Note removed');
      });
    });
    list.querySelectorAll('[data-ask-bm]').forEach(btn => {
      btn.addEventListener('click', () => { closeMobileDrawers(); sendMessage(btn.dataset.askBm); });
    });
  }

  function toggleBookmark(msg, btn) {
    const existing = state.bookmarks.findIndex(b => b.msgId === msg.id);
    if (existing >= 0) {
      state.bookmarks.splice(existing, 1);
      btn.classList.remove('active'); btn.textContent = 'Save'; toast('Removed from Saved Notes');
    } else {
      state.bookmarks.unshift({ id: uid(), msgId: msg.id, title: msg.entity?.title || msg.sourceLabel || 'Knowledge Note', text: msg.text, sourceLabel: msg.sourceLabel, ts: Date.now() });
      btn.classList.add('active'); btn.textContent = 'Saved'; toast('Saved to Knowledge Notes');
    }
    saveBookmarks(); renderSavedNotes();
  }

  async function openFullArticle(title, wikiLang = 'en') {
    $('readerTitle').textContent = title;
    $('readerSource').textContent = `Wikipedia (${wikiLang.toUpperCase()})`;
    $('readerExternalLink').href = `https://${wikiLang}.wikipedia.org/wiki/${encodeURIComponent(title)}`;
    $('readerBody').innerHTML = `<div class="thinking-box"><span class="typing-dots"><span></span><span></span><span></span></span><span>Loading full article...</span></div>`;
    openModal('readerModal');
    try {
      const art = await window.Zynora.Engine.fetchFullArticle(title, wikiLang);
      $('readerTitle').textContent = art.title;
      $('readerExternalLink').href = art.url;
      const md = art.text.replace(/===+\s*([^=]+?)\s*===+/g, '\n\n#### $1\n').replace(/==\s*([^=]+?)\s*==/g, '\n\n### $1\n');
      const imgHtml = art.image ? `<img src="${window.Zynora.Engine.escapeHtml(art.image)}" alt="${window.Zynora.Engine.escapeHtml(art.title)}">` : '';
      $('readerBody').innerHTML = imgHtml + window.Zynora.Engine.renderMarkdown(md);
    } catch (err) {
      $('readerBody').innerHTML = `<p class="muted">Could not load full article (${window.Zynora.Engine.escapeHtml(err.message)}).</p>`;
    }
  }

  // ---------------- Inline Voice Input & Speak Toggle ----------------

  function toggleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) { toast('Voice input is not supported in this browser.'); return; }
    if (state.isRecording && state.recognition) { state.recognition.stop(); return; }

    const langInfo = getActiveLangInfo();
    const rec = new SpeechRec();
    rec.lang = langInfo.speech || navigator.language || 'en-US';
    rec.interimResults = true;
    state.recognition = rec;

    rec.onstart = () => { state.isRecording = true; $('voiceBtn').classList.add('recording'); toast(`Listening (${langInfo.native})…`); };
    rec.onresult = (e) => {
      let transcript = '';
      for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript;
      $('promptInput').value = transcript;
      autoResizeTextarea();
    };
    rec.onerror = () => { state.isRecording = false; $('voiceBtn').classList.remove('recording'); };
    rec.onend = () => { state.isRecording = false; $('voiceBtn').classList.remove('recording'); if ($('promptInput').value.trim()) $('promptInput').focus(); };
    rec.start();
  }

  function toggleSpeech(msg, btn) {
    if (!('speechSynthesis' in window)) { toast('Text-to-speech not supported.'); return; }
    if (state.speakingMsgId === msg.id) {
      window.speechSynthesis.cancel();
      state.speakingMsgId = null;
      btn.classList.remove('active'); btn.textContent = 'Listen';
      return;
    }
    document.querySelectorAll('.msg-action-btn[data-action="speak"]').forEach(b => { b.classList.remove('active'); b.textContent = 'Listen'; });
    const langInfo = window.Zynora.I18n?.getLangInfo(msg.lang || 'en');
    state.speakingMsgId = msg.id;
    btn.classList.add('active'); btn.textContent = 'Stop';
    speakText(stripToSpeech(msg.text), langInfo?.speech || 'en-US', () => {
      state.speakingMsgId = null;
      btn.classList.remove('active'); btn.textContent = 'Listen';
    });
  }

  // ---------------- Autocomplete ----------------

  function hideAutocomplete() {
    $('autocompletePopover').classList.add('hidden');
    state.acItems = []; state.acIndex = -1;
  }

  function scheduleAutocomplete() {
    clearTimeout(state.acTimer);
    if (!state.settings.autocomplete || !navigator.onLine) { hideAutocomplete(); return; }
    const val = $('promptInput').value.trim();
    if (val.length < 3 || val.includes('\n') || /^\d/.test(val)) { hideAutocomplete(); return; }
    state.acTimer = setTimeout(async () => {
      const langCode = window.Zynora.I18n?.detectLanguage(val) || state.activeLang || 'en';
      const items = await window.Zynora.Engine.fetchAutocomplete(val, langCode);
      if (!items.length || $('promptInput').value.trim() !== val) { hideAutocomplete(); return; }
      state.acItems = items; state.acIndex = -1;
      const pop = $('autocompletePopover');
      const esc = window.Zynora.Engine.escapeHtml;
      pop.innerHTML = items.map((it, i) => `<button type="button" class="ac-item" data-idx="${i}"><span>${esc(it.title)}</span><small>${esc(it.desc)}</small></button>`).join('');
      pop.classList.remove('hidden');
      pop.querySelectorAll('.ac-item').forEach(btn => {
        btn.addEventListener('click', () => { const item = state.acItems[Number(btn.dataset.idx)]; if (item) sendMessage(item.title); });
      });
    }, 280);
  }

  // ---------------- Settings ----------------

  function populateSettingsModal() {
    populateVoicesList();
    $('engineModeSelect').value = state.settings.engineMode;
    $('apiKeyInput').value = state.settings.apiKey || '';
    $('apiModelInput').value = state.settings.apiModel || '';
    $('apiBaseInput').value = state.settings.apiBase || '';
    $('ragToggle').checked = state.settings.useRAG !== false;
    $('themeSelect').value = state.settings.theme;
    $('fontSizeSelect').value = state.settings.fontSize;
    $('autocompleteToggle').checked = state.settings.autocomplete !== false;
    $('streamToggle').checked = state.settings.stream !== false;
    $('autoSpeakToggle').checked = Boolean(state.settings.autoSpeak);
    $('voiceRateRange').value = state.settings.voiceRate || 1.0;
    $('voiceRateVal').textContent = Number(state.settings.voiceRate || 1.0).toFixed(2).replace(/\.00$/, '.0');
    $('voiceSelect').value = state.settings.voiceName || '';
    $('connectionTestStatus').textContent = '';
    updateLLMFieldVisibility();
  }

  function updateLLMFieldVisibility() {
    const mode = $('engineModeSelect').value;
    $('llmConfigFields').classList.toggle('hidden', mode === 'live');
    $('apiKeyGroup').classList.toggle('hidden', mode === 'ollama');
    $('apiBaseGroup').classList.toggle('hidden', mode === 'gemini');
    const modelInput = $('apiModelInput');
    if (mode === 'gemini') modelInput.placeholder = 'gemini-2.5-flash';
    if (mode === 'openai') modelInput.placeholder = 'gpt-4o-mini';
    if (mode === 'openrouter') modelInput.placeholder = 'openai/gpt-4o-mini';
    if (mode === 'ollama') modelInput.placeholder = 'llama3.2';
  }

  async function testLLMConnection() {
    const status = $('connectionTestStatus');
    status.className = 'test-status'; status.textContent = 'Testing...';
    const temp = {
      engineMode: $('engineModeSelect').value,
      apiKey: $('apiKeyInput').value.trim(),
      apiModel: $('apiModelInput').value.trim(),
      apiBase: $('apiBaseInput').value.trim(),
      depth: 'concise'
    };
    try {
      const reply = await window.Zynora.Engine.callLLM(temp, 'Reply with just: OK', '', []);
      status.className = 'test-status ok'; status.textContent = `Connected! (${reply.slice(0, 24).trim()})`;
    } catch (err) {
      status.className = 'test-status err'; status.textContent = err.message;
    }
  }

  function exportActiveChat() {
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) { toast('Start a conversation first to export it.'); return; }
    const md = [
      `# ${chat.title}`,
      `*Exported from Zynora on ${new Date().toLocaleString()}*`,
      '',
      ...chat.messages.map(m => m.role === 'user' ? `## You\n${m.text}\n` : `## Zynora (${m.sourceLabel || 'Assistant'})\n${m.text}\n`)
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${chat.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 40) || 'zynora_chat'}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('Conversation exported as Markdown');
  }

  function closeMobileDrawers() {
    $('appShell').classList.remove('sidebar-open-mobile', 'inspector-open-mobile');
  }

  function autoResizeTextarea() {
    const ta = $('promptInput');
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 170) + 'px';
  }

  function switchInspectorTab(tab) {
    $('tabContextBtn').classList.toggle('active', tab === 'context');
    $('tabSavedBtn').classList.toggle('active', tab === 'saved');
    $('inspectorContextTab').classList.toggle('hidden', tab !== 'context');
    $('inspectorSavedTab').classList.toggle('hidden', tab !== 'saved');
    if (tab === 'saved') renderSavedNotes();
  }

  // ---------------- Event Wiring ----------------

  function bindEvents() {
    $('brandHomeBtn').addEventListener('click', () => createNewChat(true));
    $('newChatBtn').addEventListener('click', () => { createNewChat(true); closeMobileDrawers(); });
    $('chatSearchInput').addEventListener('input', (e) => renderChatList(e.target.value));
    $('quickNewsBtn').addEventListener('click', () => { closeMobileDrawers(); sendMessage("What's today's latest news?"); });

    // Auto-speak quick toggle in topbar
    $('autoSpeakBtn').addEventListener('click', () => {
      state.settings.autoSpeak = !state.settings.autoSpeak;
      saveSettings();
      applyThemeAndPrefs();
      if (!state.settings.autoSpeak) window.speechSynthesis?.cancel();
      toast(state.settings.autoSpeak ? '🔊 Auto-speak enabled — Zynora will read replies aloud!' : 'Auto-speak turned off');
    });

    $('languageSelect').addEventListener('change', (e) => {
      state.settings.language = e.target.value;
      saveSettings();
      if (e.target.value !== 'auto') {
        state.activeLang = e.target.value;
        const info = window.Zynora.I18n?.getLangInfo(e.target.value);
        toast(`Replies set to ${info?.native || e.target.value}`);
      } else {
        toast('Auto-detect language enabled');
      }
      updateContextHint();
    });

    // Image Upload, Drag-and-Drop & Clipboard Paste
    $('attachImageBtn').addEventListener('click', () => $('imageFileInput').click());
    $('imageFileInput').addEventListener('change', (e) => {
      Array.from(e.target.files || []).forEach(addImageFile);
      e.target.value = '';
    });

    const box = $('composerForm');
    box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('drag-over'); });
    box.addEventListener('dragleave', () => box.classList.remove('drag-over'));
    box.addEventListener('drop', (e) => {
      e.preventDefault(); box.classList.remove('drag-over');
      Array.from(e.dataTransfer?.files || []).forEach(addImageFile);
    });

    $('promptInput').addEventListener('paste', (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      items.forEach(it => { if (it.type.startsWith('image/')) addImageFile(it.getAsFile()); });
    });

    $('composerForm').addEventListener('submit', (e) => { e.preventDefault(); sendMessage(); });
    $('stopBtn').addEventListener('click', stopGeneration);
    $('voiceBtn').addEventListener('click', toggleVoiceInput);

    const ta = $('promptInput');
    ta.addEventListener('input', () => { autoResizeTextarea(); scheduleAutocomplete(); });
    ta.addEventListener('keydown', (e) => {
      const popOpen = !$('autocompletePopover').classList.contains('hidden');
      if (popOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        state.acIndex = e.key === 'ArrowDown' ? (state.acIndex + 1) % state.acItems.length : (state.acIndex - 1 + state.acItems.length) % state.acItems.length;
        document.querySelectorAll('.ac-item').forEach((el, i) => el.classList.toggle('selected', i === state.acIndex));
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (popOpen && state.acIndex >= 0 && state.acItems[state.acIndex]) sendMessage(state.acItems[state.acIndex].title);
        else sendMessage();
      }
    });

    document.addEventListener('click', (e) => { if (!e.target.closest('.composer-dock')) hideAutocomplete(); });
    document.querySelectorAll('.depth-pill').forEach(btn => {
      btn.addEventListener('click', () => { state.settings.depth = btn.dataset.depth; saveSettings(); applyThemeAndPrefs(); });
    });
    document.querySelectorAll('[data-prompt]').forEach(btn => {
      btn.addEventListener('click', () => { closeMobileDrawers(); sendMessage(btn.dataset.prompt); });
    });

    $('toggleSidebarBtn').addEventListener('click', () => {
      if (window.innerWidth <= 820) $('appShell').classList.toggle('sidebar-open-mobile');
      else $('appShell').classList.toggle('sidebar-collapsed');
    });
    $('closeSidebarBtn').addEventListener('click', closeMobileDrawers);
    $('mobileBackdrop').addEventListener('click', closeMobileDrawers);
    $('togglePanelBtn').addEventListener('click', () => {
      if (window.innerWidth <= 1180) $('appShell').classList.toggle('inspector-open-mobile');
      else $('appShell').classList.toggle('panel-collapsed');
    });
    $('closePanelBtn').addEventListener('click', () => {
      if (window.innerWidth <= 1180) closeMobileDrawers();
      else $('appShell').classList.add('panel-collapsed');
    });

    $('tabContextBtn').addEventListener('click', () => switchInspectorTab('context'));
    $('tabSavedBtn').addEventListener('click', () => switchInspectorTab('saved'));
    $('openBookmarksBtn').addEventListener('click', () => {
      switchInspectorTab('saved');
      if (window.innerWidth <= 1180) {
        $('appShell').classList.remove('sidebar-open-mobile');
        $('appShell').classList.add('inspector-open-mobile');
      } else $('appShell').classList.remove('panel-collapsed');
    });

    $('themeToggleBtn').addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      saveSettings(); applyThemeAndPrefs();
    });
    $('exportChatBtn').addEventListener('click', exportActiveChat);
    $('shortcutsBtn').addEventListener('click', () => openModal('shortcutsModal'));

    const openSettings = () => { populateSettingsModal(); openModal('settingsModal'); };
    $('openSettingsBtn').addEventListener('click', openSettings);
    $('engineStatusPill').addEventListener('click', openSettings);
    $('engineModeSelect').addEventListener('change', updateLLMFieldVisibility);
    $('testConnectionBtn').addEventListener('click', testLLMConnection);
    $('voiceRateRange').addEventListener('input', (e) => { $('voiceRateVal').textContent = e.target.value; });

    $('saveSettingsBtn').addEventListener('click', () => {
      state.settings.engineMode = $('engineModeSelect').value;
      state.settings.apiKey = $('apiKeyInput').value.trim();
      state.settings.apiModel = $('apiModelInput').value.trim();
      state.settings.apiBase = $('apiBaseInput').value.trim();
      state.settings.useRAG = $('ragToggle').checked;
      state.settings.theme = $('themeSelect').value;
      state.settings.fontSize = $('fontSizeSelect').value;
      state.settings.autocomplete = $('autocompleteToggle').checked;
      state.settings.stream = $('streamToggle').checked;
      state.settings.autoSpeak = $('autoSpeakToggle').checked;
      state.settings.voiceRate = Number($('voiceRateRange').value) || 1.0;
      state.settings.voiceName = $('voiceSelect').value || '';
      saveSettings(); applyThemeAndPrefs(); closeModal('settingsModal'); toast('Preferences saved');
    });

    $('clearAllDataBtn').addEventListener('click', () => {
      if (!confirm('Clear all conversation history and saved notes?')) return;
      state.chats = []; state.bookmarks = [];
      saveChats(); saveBookmarks(); renderSavedNotes(); createNewChat(true);
      closeModal('settingsModal'); toast('All local data cleared');
    });

    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.add('hidden'); });
    });

    window.addEventListener('online', applyThemeAndPrefs);
    window.addEventListener('offline', applyThemeAndPrefs);
    if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = populateVoicesList;

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); createNewChat(true); }
      else if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); openModal('shortcutsModal'); }
      else if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
        window.Zynora.Studio?.closeVoiceMode();
        hideAutocomplete(); closeMobileDrawers();
        if (state.isRecording && state.recognition) state.recognition.stop();
      }
    });
  }

  function init() {
    loadState();
    applyThemeAndPrefs();
    renderDomainsAndStarters();
    renderChatList();
    saveBookmarks();
    renderSavedNotes();
    populateVoicesList();
    bindEvents();

    window.Zynora.Studio?.init({
      toast,
      getLangInfo: getActiveLangInfo,
      speakText,
      onVoiceQuery: (text) => sendMessage(text),
      onGenerateImage: (prompt, aspectRatio) => sendMessage(prompt, { aspectRatio }),
      onAttachImage: (img) => { state.pendingImages.push(img); renderPendingImages(); $('promptInput').focus(); }
    });

    $('promptInput').focus();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
