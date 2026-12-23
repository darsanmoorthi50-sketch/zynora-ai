/* ============================================================
   Zynora — Voice Assistant Overlay, Image Studio & Photo Editor UI
   Wires hands-free speaking assistant loop, AI Image Generator
   modal, HTML5 Canvas Photo Editor controls, and lightbox preview.
   ============================================================ */

(function (global) {
  'use strict';

  const $ = (id) => document.getElementById(id);

  let selectedAspect = '1:1';
  let voiceModeActive = false;
  let voiceRec = null;
  let callbacks = {};

  function openLightbox(src) {
    if (!src) return;
    $('lightboxImg').src = src;
    $('lightboxModal').classList.remove('hidden');
  }

  // ---------------- AI Image Generator Modal ----------------

  function openImageGenModal(prefill = '') {
    if (prefill) $('imageGenPrompt').value = prefill;
    $('imageGenModal').classList.remove('hidden');
    setTimeout(() => $('imageGenPrompt').focus(), 60);
  }

  function bindImageGen() {
    $('openImageGenBtn')?.addEventListener('click', () => openImageGenModal());

    document.querySelectorAll('#aspectPills .aspect-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedAspect = btn.dataset.aspect;
        document.querySelectorAll('#aspectPills .aspect-pill').forEach(b => b.classList.toggle('active', b === btn));
      });
    });

    $('runImageGenBtn')?.addEventListener('click', () => {
      const basePrompt = $('imageGenPrompt').value.trim();
      if (!basePrompt) {
        callbacks.toast?.('Please describe the image you want to create.');
        return;
      }
      const style = $('imageGenStyle').value;
      const fullPrompt = style ? `${basePrompt}, ${style}` : basePrompt;
      $('imageGenModal').classList.add('hidden');
      $('imageGenPrompt').value = '';
      callbacks.onGenerateImage?.(`Generate an image of ${fullPrompt}`, selectedAspect);
    });
  }

  // ---------------- Photo Editor Studio Modal ----------------

  function syncSlidersFromEditor() {
    const p = global.Zynora.Media.editor.params;
    $('edBrightness').value = p.brightness; $('valBrightness').textContent = `${p.brightness}%`;
    $('edContrast').value = p.contrast;     $('valContrast').textContent = `${p.contrast}%`;
    $('edSaturate').value = p.saturate;     $('valSaturate').textContent = `${p.saturate}%`;
    $('edSepia').value = p.sepia;           $('valSepia').textContent = `${p.sepia}%`;
    $('edHue').value = p.hue;               $('valHue').textContent = `${p.hue}°`;
    $('edBlur').value = p.blur;             $('valBlur').textContent = `${p.blur}px`;
    $('edVignette').value = p.vignette;     $('valVignette').textContent = `${p.vignette}%`;
    $('edTextInput').value = global.Zynora.Media.editor.textOverlay || '';
    $('edDrawModeToggle').checked = global.Zynora.Media.editor.drawMode;
    $('photoEditorCanvas').classList.toggle('draw-cursor', global.Zynora.Media.editor.drawMode);
  }

  async function openPhotoEditor(src = null) {
    $('photoEditorModal').classList.remove('hidden');
    const Media = global.Zynora.Media;
    Media.editor.canvas = $('photoEditorCanvas');
    Media.editor.ctx = $('photoEditorCanvas').getContext('2d');

    if (src) {
      try {
        await Media.loadImageIntoEditor(src);
        $('editorEmptyMsg').classList.add('hidden');
        $('photoEditorCanvas').classList.remove('hidden');
        syncSlidersFromEditor();
      } catch (err) {
        callbacks.toast?.(err.message);
      }
    } else if (!Media.editor.img) {
      $('editorEmptyMsg').classList.remove('hidden');
      $('photoEditorCanvas').classList.add('hidden');
    }
  }

  function bindPhotoEditor() {
    const Media = global.Zynora.Media;

    $('openPhotoEditorBtn')?.addEventListener('click', () => openPhotoEditor());

    const triggerUpload = () => $('editorUploadInput').click();
    $('editorUploadBtn')?.addEventListener('click', triggerUpload);
    $('editorEmptyUploadBtn')?.addEventListener('click', triggerUpload);

    $('editorUploadInput')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => openPhotoEditor(reader.result);
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    // Editor tabs
    document.querySelectorAll('.editor-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.edtab;
        document.querySelectorAll('.editor-tab').forEach(b => b.classList.toggle('active', b === btn));
        $('edPanelAdjust').classList.toggle('hidden', tab !== 'adjust');
        $('edPanelFilters').classList.toggle('hidden', tab !== 'filters');
        $('edPanelTransform').classList.toggle('hidden', tab !== 'transform');
        $('edPanelDraw').classList.toggle('hidden', tab !== 'draw');
      });
    });

    // Sliders
    const sliderMap = [
      ['edBrightness', 'brightness', 'valBrightness', '%'],
      ['edContrast', 'contrast', 'valContrast', '%'],
      ['edSaturate', 'saturate', 'valSaturate', '%'],
      ['edSepia', 'sepia', 'valSepia', '%'],
      ['edHue', 'hue', 'valHue', '°'],
      ['edBlur', 'blur', 'valBlur', 'px'],
      ['edVignette', 'vignette', 'valVignette', '%']
    ];
    sliderMap.forEach(([id, key, valId, unit]) => {
      $(id)?.addEventListener('input', (e) => {
        const v = Number(e.target.value);
        Media.editor.params[key] = v;
        $(valId).textContent = `${v}${unit}`;
        Media.renderEditor();
      });
    });

    // Filter presets
    document.querySelectorAll('#presetGrid .preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = Media.FILTER_PRESETS[btn.dataset.preset];
        if (!preset) return;
        Media.editor.params = { ...preset };
        document.querySelectorAll('#presetGrid .preset-btn').forEach(b => b.classList.toggle('active', b === btn));
        syncSlidersFromEditor();
        Media.renderEditor();
      });
    });

    // Transform & Crop
    $('edRotateLeftBtn')?.addEventListener('click', () => { Media.editor.rotate = (Media.editor.rotate - 90) % 360; Media.renderEditor(); });
    $('edRotateRightBtn')?.addEventListener('click', () => { Media.editor.rotate = (Media.editor.rotate + 90) % 360; Media.renderEditor(); });
    $('edFlipXBtn')?.addEventListener('click', () => { Media.editor.flipX = !Media.editor.flipX; Media.renderEditor(); });
    $('edFlipYBtn')?.addEventListener('click', () => { Media.editor.flipY = !Media.editor.flipY; Media.renderEditor(); });

    document.querySelectorAll('#cropGrid .preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        Media.editor.crop = btn.dataset.crop;
        document.querySelectorAll('#cropGrid .preset-btn').forEach(b => b.classList.toggle('active', b === btn));
        Media.renderEditor();
      });
    });

    // Text overlay
    $('edTextInput')?.addEventListener('input', (e) => { Media.editor.textOverlay = e.target.value; Media.renderEditor(); });
    $('edTextColor')?.addEventListener('input', (e) => { Media.editor.textColor = e.target.value; Media.renderEditor(); });
    $('edTextPos')?.addEventListener('change', (e) => { Media.editor.textPos = e.target.value; Media.renderEditor(); });

    // Freehand drawing
    $('edDrawModeToggle')?.addEventListener('change', (e) => {
      Media.editor.drawMode = e.target.checked;
      $('photoEditorCanvas').classList.toggle('draw-cursor', Media.editor.drawMode);
    });
    $('edBrushColor')?.addEventListener('input', (e) => { Media.editor.brushColor = e.target.value; });
    $('edBrushSize')?.addEventListener('input', (e) => { Media.editor.brushSize = Number(e.target.value); });
    $('edUndoStrokeBtn')?.addEventListener('click', () => { Media.editor.strokes.pop(); Media.renderEditor(); });

    const canvas = $('photoEditorCanvas');
    const getPos = (evt) => {
      const rect = canvas.getBoundingClientRect();
      const pt = evt.touches ? evt.touches[0] : evt;
      return {
        x: (pt.clientX - rect.left) / rect.width,
        y: (pt.clientY - rect.top) / rect.height
      };
    };
    const startDraw = (e) => {
      if (!Media.editor.drawMode || !Media.editor.img) return;
      e.preventDefault();
      Media.editor.isDrawing = true;
      Media.editor.currentStroke = { color: Media.editor.brushColor, size: Media.editor.brushSize, points: [getPos(e)] };
      Media.editor.strokes.push(Media.editor.currentStroke);
      Media.renderEditor();
    };
    const moveDraw = (e) => {
      if (!Media.editor.isDrawing || !Media.editor.currentStroke) return;
      e.preventDefault();
      Media.editor.currentStroke.points.push(getPos(e));
      Media.renderEditor();
    };
    const endDraw = () => {
      Media.editor.isDrawing = false;
      Media.editor.currentStroke = null;
    };
    canvas?.addEventListener('mousedown', startDraw);
    canvas?.addEventListener('mousemove', moveDraw);
    window.addEventListener('mouseup', endDraw);
    canvas?.addEventListener('touchstart', startDraw, { passive: false });
    canvas?.addEventListener('touchmove', moveDraw, { passive: false });
    window.addEventListener('touchend', endDraw);

    // Reset, Download, Send back to Chat
    $('edResetBtn')?.addEventListener('click', () => {
      Media.resetEditorState();
      document.querySelectorAll('#presetGrid .preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === 'original'));
      document.querySelectorAll('#cropGrid .preset-btn').forEach(b => b.classList.toggle('active', b.dataset.crop === 'original'));
      syncSlidersFromEditor();
      Media.renderEditor();
    });

    $('edDownloadBtn')?.addEventListener('click', () => {
      if (!Media.editor.img) { callbacks.toast?.('Upload a photo first.'); return; }
      try {
        const dataUrl = Media.exportEditorDataUrl('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `zynora_edited_${Date.now()}.png`;
        a.click();
        callbacks.toast?.('Edited photo downloaded!');
      } catch (err) {
        callbacks.toast?.(err.message);
      }
    });

    $('edSendToChatBtn')?.addEventListener('click', () => {
      if (!Media.editor.img) { callbacks.toast?.('Upload a photo first.'); return; }
      try {
        const dataUrl = Media.exportEditorDataUrl('image/png');
        $('photoEditorModal').classList.add('hidden');
        callbacks.onAttachImage?.({ dataUrl, name: `edited_photo_${Date.now()}.png`, mimeType: 'image/png' });
        callbacks.toast?.('Edited photo added to chat!');
      } catch (err) {
        callbacks.toast?.(err.message);
      }
    });
  }

  // ---------------- Hands-Free Speaking Voice Assistant ----------------

  function setVoiceState(mode, label, transcript) {
    const ov = $('voiceOverlay');
    ov.classList.remove('listening', 'speaking', 'thinking');
    if (mode) ov.classList.add(mode);
    if (label) $('voiceStateLabel').textContent = label;
    if (transcript !== undefined) $('voiceTranscript').textContent = transcript;
  }

  function stopVoiceRecognition() {
    if (voiceRec) {
      try { voiceRec.abort(); } catch {}
      voiceRec = null;
    }
  }

  function startVoiceListenLoop() {
    if (!voiceModeActive) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceState('', 'Voice not supported', 'Try Chrome or Edge for live speaking assistant mode.');
      return;
    }

    stopVoiceRecognition();
    window.speechSynthesis?.cancel();

    const langInfo = callbacks.getLangInfo?.() || { speech: 'en-US', native: 'English' };
    const rec = new SpeechRec();
    rec.lang = langInfo.speech || 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    voiceRec = rec;

    let finalSpoken = '';

    setVoiceState('listening', `Listening (${langInfo.native})…`, 'Go ahead — I am listening!');

    rec.onresult = (e) => {
      let interim = '';
      finalSpoken = '';
      for (let i = 0; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalSpoken += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      $('voiceTranscript').textContent = (finalSpoken || interim || '').trim() || 'Listening…';
    };

    rec.onerror = (e) => {
      if (!voiceModeActive) return;
      if (e.error === 'no-speech' || e.error === 'aborted') {
        setVoiceState('', 'Tap orb to speak again', 'No speech detected — tap the orb or "Speak Now".');
      } else {
        setVoiceState('', 'Mic issue', `Check microphone permission (${e.error}).`);
      }
    };

    rec.onend = () => {
      if (!voiceModeActive) return;
      const text = finalSpoken.trim();
      if (text) {
        setVoiceState('thinking', 'Zynora is thinking…', `"${text}"`);
        callbacks.onVoiceQuery?.(text);
      }
    };

    try { rec.start(); } catch {}
  }

  function openVoiceMode() {
    voiceModeActive = true;
    $('voiceOverlay').classList.remove('hidden');
    startVoiceListenLoop();
  }

  function closeVoiceMode() {
    voiceModeActive = false;
    stopVoiceRecognition();
    window.speechSynthesis?.cancel();
    $('voiceOverlay').classList.add('hidden');
  }

  function onAssistantSpokenReply(plainText, langSpeech) {
    if (!voiceModeActive) return;
    setVoiceState('speaking', 'Zynora is speaking…', plainText.slice(0, 240) + (plainText.length > 240 ? '…' : ''));
    callbacks.speakText?.(plainText, langSpeech, () => {
      if (voiceModeActive) {
        setTimeout(() => startVoiceListenLoop(), 350);
      }
    });
  }

  function bindVoiceOverlay() {
    $('voiceModeBtn')?.addEventListener('click', openVoiceMode);
    $('closeVoiceOverlayBtn')?.addEventListener('click', closeVoiceMode);
    $('voiceTalkAgainBtn')?.addEventListener('click', () => startVoiceListenLoop());
    $('voiceOrbTap')?.addEventListener('click', () => startVoiceListenLoop());
    $('voiceStopSpeakBtn')?.addEventListener('click', () => {
      window.speechSynthesis?.cancel();
      setVoiceState('', 'Paused — tap orb to speak', 'Audio stopped.');
    });
  }

  function init(cb) {
    callbacks = cb || {};
    bindImageGen();
    bindPhotoEditor();
    bindVoiceOverlay();
    $('lightboxModal')?.addEventListener('click', () => $('lightboxModal').classList.add('hidden'));
  }

  global.Zynora = global.Zynora || {};
  global.Zynora.Studio = {
    init,
    openImageGenModal,
    openPhotoEditor,
    openLightbox,
    openVoiceMode,
    closeVoiceMode,
    isVoiceModeActive: () => voiceModeActive,
    onAssistantSpokenReply
  };
})(window);
