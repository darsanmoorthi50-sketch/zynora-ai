/* ============================================================
   Zynora — Media Studio (AI Image Generation, Vision & Photo Editor)
   Free AI image generation via Pollinations.ai (+ optional DALL·E 3),
   local image analysis & multimodal vision payload helper, and a
   full client-side HTML5 Canvas Photo Editor (filters, adjustments,
   crop, rotate/flip, draw brush, text overlay, download & resend).
   ============================================================ */

(function (global) {
  'use strict';

  // Detect AI image generation prompts naturally in any phrasing
  function parseImageGenIntent(raw) {
    const q = (raw || '').trim();
    if (!q) return null;

    // English & multilingual image generation triggers
    const m = q.match(/^(?:please\s+|can\s+you\s+|could\s+you\s+)?(?:generate|create|make|draw|paint|design|render|imagine|produce|illustrate)\s+(?:me\s+)?(?:an?\s+)?(?:ai\s+)?(?:image|photo|picture|pic|illustration|artwork|art|drawing|painting|portrait|wallpaper|logo|poster|sketch|icon|banner|avatar)\s+(?:of|showing|with|about|for|depicting|in)\s+(.+)$/i)
      || q.match(/^\/image\s+(.+)$/i)
      || q.match(/^\/imagine\s+(.+)$/i)
      || q.match(/^(?:draw|paint|sketch)\s+(?:me\s+)?(?:a|an|the)?\s*(.{3,})$/i)
      || q.match(/(?:படம்\s*உருவாக்கு|படத்தை\s*உருவாக்கு|चित्र\s*बनाओ|इमेज\s*बनाओ|तस्वीर\s*बनाओ|genera\s+una\s+imagen\s+de|crée\s+une\s+image\s+de|erstelle\s+ein\s+bild\s+von)\s*[:\-]?\s*(.+)$/i);

    if (!m) return null;
    const prompt = m[1].replace(/[?!.]+$/g, '').trim();
    if (prompt.length < 2) return null;
    return prompt;
  }

  // Build free Pollinations AI image URL
  function buildPollinationsUrl(prompt, options = {}) {
    const { width = 1024, height = 1024, seed = Math.floor(Math.random() * 9999999), model = 'flux' } = options;
    return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&seed=${seed}&nologo=true&model=${encodeURIComponent(model)}`;
  }

  // Generate AI image (OpenAI DALL-E 3 if OpenAI key is configured, else free Pollinations.ai!)
  async function generateImage(prompt, settings = {}, aspect = '1:1') {
    const dims = aspect === '16:9' ? { w: 1280, h: 720, sz: '1792x1024' }
      : aspect === '9:16' ? { w: 720, h: 1280, sz: '1024x1792' }
      : aspect === '4:3' ? { w: 1024, h: 768, sz: '1024x1024' }
      : { w: 1024, h: 1024, sz: '1024x1024' };

    const seed = Math.floor(Math.random() * 9999999);

    // Optional OpenAI DALL·E 3 when user connected an OpenAI key
    if (settings.engineMode === 'openai' && settings.apiKey) {
      try {
        const base = (settings.apiBase || 'https://api.openai.com/v1').replace(/\/$/, '');
        const res = await fetch(`${base}/images/generations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${settings.apiKey}`
          },
          body: JSON.stringify({
            model: 'dall-e-3',
            prompt,
            n: 1,
            size: dims.sz
          })
        });
        if (res.ok) {
          const data = await res.json();
          const url = data?.data?.[0]?.url;
          if (url) {
            return { url, prompt, width: dims.w, height: dims.h, seed, aspect, provider: 'DALL·E 3' };
          }
        }
      } catch {
        // Fall through cleanly to free Pollinations generator
      }
    }

    const url = buildPollinationsUrl(prompt, { width: dims.w, height: dims.h, seed });
    return { url, prompt, width: dims.w, height: dims.h, seed, aspect, provider: 'Zynora AI Image' };
  }

  // Extract helpful visual metadata & dominant colors locally from an uploaded dataURL
  function analyzeImageLocally(dataUrl, fileName = 'Uploaded Photo') {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const ratio = w && h ? (w / h).toFixed(2) : '1.00';
        const orient = w > h ? 'Landscape' : h > w ? 'Portrait' : 'Square';

        let brightness = 50;
        let palette = [];
        try {
          const c = document.createElement('canvas');
          const sw = 48;
          const sh = Math.max(1, Math.round((h / w) * sw));
          c.width = sw;
          c.height = sh;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, sw, sh);
          const pixels = ctx.getImageData(0, 0, sw, sh).data;
          let sumLum = 0;
          const buckets = new Map();
          const count = pixels.length / 4;
          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
            sumLum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
            // Quantize to 32-step buckets for dominant palette
            const qr = Math.min(255, Math.round(r / 32) * 32);
            const qg = Math.min(255, Math.round(g / 32) * 32);
            const qb = Math.min(255, Math.round(b / 32) * 32);
            const hex = '#' + [qr, qg, qb].map(v => v.toString(16).padStart(2, '0')).join('');
            buckets.set(hex, (buckets.get(hex) || 0) + 1);
          }
          brightness = Math.round((sumLum / count / 255) * 100);
          palette = Array.from(buckets.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(e => e[0]);
        } catch {}

        resolve({
          fileName,
          width: w,
          height: h,
          ratio,
          orientation: orient,
          brightness,
          tone: brightness > 65 ? 'Bright / High-key' : brightness < 35 ? 'Dark / Moody' : 'Balanced',
          palette
        });
      };
      img.onerror = () => resolve({ fileName, width: 0, height: 0, orientation: 'Unknown', brightness: 50, tone: 'Balanced', palette: [] });
      img.src = dataUrl;
    });
  }

  // ---------------- Interactive Photo Editor Studio ----------------

  const FILTER_PRESETS = {
    original: { brightness: 100, contrast: 100, saturate: 100, sepia: 0, grayscale: 0, hue: 0, blur: 0, vignette: 0 },
    vivid:    { brightness: 106, contrast: 118, saturate: 145, sepia: 0, grayscale: 0, hue: 0, blur: 0, vignette: 10 },
    cinematic:{ brightness: 96,  contrast: 122, saturate: 92,  sepia: 12, grayscale: 0, hue: -8, blur: 0, vignette: 42 },
    noir:     { brightness: 104, contrast: 130, saturate: 0,   sepia: 0, grayscale: 100, hue: 0, blur: 0, vignette: 35 },
    vintage:  { brightness: 105, contrast: 92,  sepia: 48, saturate: 85, grayscale: 0, hue: 0, blur: 0, vignette: 30 },
    sunset:   { brightness: 108, contrast: 112, saturate: 135, sepia: 28, grayscale: 0, hue: -14, blur: 0, vignette: 20 },
    cool:     { brightness: 102, contrast: 108, saturate: 110, sepia: 0, grayscale: 0, hue: 18, blur: 0, vignette: 12 },
    cyber:    { brightness: 105, contrast: 132, saturate: 165, sepia: 0, grayscale: 0, hue: 35, blur: 0, vignette: 38 },
    dreamy:   { brightness: 114, contrast: 92,  saturate: 118, sepia: 10, grayscale: 0, hue: 0, blur: 1, vignette: 22 }
  };

  const editor = {
    img: null,
    canvas: null,
    ctx: null,
    params: { ...FILTER_PRESETS.original },
    rotate: 0,
    flipX: false,
    flipY: false,
    crop: 'original',
    textOverlay: '',
    textColor: '#ffffff',
    textSize: 42,
    textPos: 'bottom',
    drawMode: false,
    brushColor: '#6366f1',
    brushSize: 8,
    strokes: [],
    currentStroke: null,
    isDrawing: false
  };

  function getCropBounds(srcW, srcH, cropMode) {
    if (cropMode === 'original') return { sx: 0, sy: 0, sw: srcW, sh: srcH };
    const ratioMap = { '1:1': 1, '16:9': 16 / 9, '4:3': 4 / 3, '9:16': 9 / 16 };
    const target = ratioMap[cropMode];
    if (!target) return { sx: 0, sy: 0, sw: srcW, sh: srcH };
    const cur = srcW / srcH;
    if (cur > target) {
      const sw = srcH * target;
      return { sx: (srcW - sw) / 2, sy: 0, sw, sh: srcH };
    }
    const sh = srcW / target;
    return { sx: 0, sy: (srcH - sh) / 2, sw: srcW, sh };
  }

  function renderEditor() {
    if (!editor.img || !editor.canvas) return;
    const img = editor.img;
    const canvas = editor.canvas;
    const ctx = editor.ctx;

    const { sx, sy, sw, sh } = getCropBounds(img.naturalWidth, img.naturalHeight, editor.crop);
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));

    const rotated = Math.abs(editor.rotate) % 180 === 90;
    canvas.width = rotated ? dh : dw;
    canvas.height = rotated ? dw : dh;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const p = editor.params;
    ctx.filter = `brightness(${p.brightness}%) contrast(${p.contrast}%) saturate(${p.saturate}%) sepia(${p.sepia}%) grayscale(${p.grayscale}%) hue-rotate(${p.hue}deg) blur(${p.blur}px)`;

    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((editor.rotate * Math.PI) / 180);
    ctx.scale(editor.flipX ? -1 : 1, editor.flipY ? -1 : 1);
    ctx.drawImage(img, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    // Vignette overlay
    if (p.vignette > 0) {
      const rad = Math.max(canvas.width, canvas.height) * 0.65;
      const g = ctx.createRadialGradient(
        canvas.width / 2, canvas.height / 2, rad * 0.25,
        canvas.width / 2, canvas.height / 2, rad
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${(p.vignette / 100) * 0.85})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Freehand drawing strokes
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of editor.strokes) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * canvas.width, s.points[0].y * canvas.height);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * canvas.width, s.points[i].y * canvas.height);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Text overlay
    if (editor.textOverlay.trim()) {
      ctx.save();
      const fontSize = Math.max(16, Math.round((editor.textSize / 500) * canvas.width));
      ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const y = editor.textPos === 'top' ? fontSize * 1.15
        : editor.textPos === 'center' ? canvas.height / 2
        : canvas.height - fontSize * 1.15;
      ctx.lineWidth = Math.max(3, fontSize * 0.14);
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(editor.textOverlay.trim(), canvas.width / 2, y, canvas.width * 0.9);
      ctx.fillStyle = editor.textColor;
      ctx.fillText(editor.textOverlay.trim(), canvas.width / 2, y, canvas.width * 0.9);
      ctx.restore();
    }
  }

  function loadImageIntoEditor(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        editor.img = img;
        resetEditorState();
        renderEditor();
        resolve(img);
      };
      img.onerror = () => {
        // Retry without crossOrigin if remote server blocked CORS
        const img2 = new Image();
        img2.onload = () => {
          editor.img = img2;
          resetEditorState();
          renderEditor();
          resolve(img2);
        };
        img2.onerror = () => reject(new Error('Could not load image into editor.'));
        img2.src = src;
      };
      img.src = src;
    });
  }

  function resetEditorState() {
    editor.params = { ...FILTER_PRESETS.original };
    editor.rotate = 0;
    editor.flipX = false;
    editor.flipY = false;
    editor.crop = 'original';
    editor.textOverlay = '';
    editor.strokes = [];
    editor.drawMode = false;
  }

  function exportEditorDataUrl(type = 'image/png') {
    if (!editor.canvas) return null;
    try {
      return editor.canvas.toDataURL(type, 0.94);
    } catch {
      throw new Error('Cannot export cross-origin image directly. Download or upload a local copy first.');
    }
  }

  global.Zynora = global.Zynora || {};
  global.Zynora.Media = {
    parseImageGenIntent,
    buildPollinationsUrl,
    generateImage,
    analyzeImageLocally,
    FILTER_PRESETS,
    editor,
    renderEditor,
    loadImageIntoEditor,
    resetEditorState,
    exportEditorDataUrl
  };
})(window);
