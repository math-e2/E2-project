import html2canvas from 'html2canvas';
import { domToCanvas } from 'modern-screenshot';

const NON_HTML_HOST_RE =
  /(youtube\.com|youtu\.be|vimeo\.com|wordwall\.net|quizizz\.com|kahoot\.it|blooket\.com|docs\.google\.com|drive\.google\.com|forms\.gle|canva\.com|padlet\.com|geogebra\.org|desmos\.com)/i;

const NON_HTML_EXT_RE = /\.(pdf|png|jpe?g|gif|webp|svg|mp4|webm|mov|pptx?|docx?|xlsx?|zip)(\?|#|$)/i;

let cachedWebpSupport: boolean | null = null;

export function supportsWebpEncoding(): boolean {
  if (cachedWebpSupport !== null) return cachedWebpSupport;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    cachedWebpSupport = c.toDataURL('image/webp', 0.6).startsWith('data:image/webp');
  } catch {
    cachedWebpSupport = false;
  }
  return cachedWebpSupport;
}

export function isCorsHtmlCandidate(url: string, format?: string): boolean {
  const s = String(url || '').trim();
  if (!s || !/^https?:\/\//i.test(s)) return false;
  if (NON_HTML_EXT_RE.test(s) || NON_HTML_HOST_RE.test(s)) return false;
  if (/\.(html?|xhtml)(\?|#|$)/i.test(s)) return true;
  if (format === 'html' || format === 'game_embed') {
    return /math-e2\.github\.io/i.test(s) || s.startsWith(window.location.origin);
  }
  return false;
}

export function injectBaseHref(html: string, sourceUrl: string): string {
  let baseHref = '';
  try {
    baseHref = new URL('./', sourceUrl).href;
  } catch {
    return html;
  }
  const safeBase = baseHref.replace(/"/g, '&quot;');
  const baseTag = `<base href="${safeBase}" />`;

  if (/<base\b[^>]*>/i.test(html)) {
    return html.replace(/<base\b[^>]*>/i, baseTag);
  }
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (match) => `${match}\n  ${baseTag}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (match) => `${match}\n<head>\n  ${baseTag}\n</head>`);
  }
  return `<!doctype html><html><head>${baseTag}</head><body>${html}</body></html>`;
}

export async function loadHtmlAsSameOriginSrcDoc(
  url: string,
  format?: string,
  signal?: AbortSignal
): Promise<string | null> {
  if (!isCorsHtmlCandidate(url, format)) return null;
  try {
    const res = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'default',
      signal,
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    const trimmed = text.trimStart();
    const looksLikeHtml =
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml') ||
      /^<!doctype\s+html/i.test(trimmed) ||
      /^<html\b/i.test(trimmed) ||
      /^<(head|body|div|style|script)\b/i.test(trimmed);

    if (!looksLikeHtml || trimmed.length < 40) return null;

    if (trimmed.includes('id="root"') && trimmed.includes('/src/main.tsx')) {
      return null;
    }

    return injectBaseHref(text, res.url || url);
  } catch {
    return null;
  }
}

function cleanLabel(raw: string | null | undefined): string {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

function resolveFieldLabel(el: Element, doc: Document, fallbackPrefix: string, idx: number): string {
  const aria = cleanLabel(el.getAttribute('aria-label'));
  if (aria) return aria;

  const id = el.getAttribute('id');
  if (id) {
    try {
      const labelEl = doc.querySelector(`label[for="${CSS.escape(id)}"]`);
      const labelText = cleanLabel(labelEl?.textContent);
      if (labelText) return labelText;
    } catch {
      // Ignore CSS.escape edge cases
    }
  }

  const wrappingLabel = el.closest('label');
  if (wrappingLabel) {
    const cloneText = cleanLabel(wrappingLabel.textContent);
    if (cloneText) return cloneText;
  }

  const dataLabel = cleanLabel(
    el.getAttribute('data-label') ||
      el.getAttribute('data-question') ||
      el.getAttribute('title') ||
      el.getAttribute('placeholder')
  );
  if (dataLabel) return dataLabel;

  const parentQuestion = el.closest('[data-question], .question, .question-card, .problem, .card, tr, li');
  if (parentQuestion) {
    const heading = parentQuestion.querySelector('h1, h2, h3, h4, .question-title, .q-title, th, legend');
    const headingText = cleanLabel(heading?.textContent);
    if (headingText) return `${headingText} (#${idx})`;
  }

  const name = cleanLabel(el.getAttribute('name') || id);
  if (name && !/^(input|field|ans|txt)[-_]?\d*$/i.test(name)) {
    return name;
  }

  return `${fallbackPrefix} ${idx}`;
}

export function extractIframeLiveFields(iframe: HTMLIFrameElement | null): Record<string, string> {
  const fields: Record<string, string> = {};
  if (!iframe) return fields;

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !doc.body) return fields;

    const addField = (label: string, value: string) => {
      const cleanVal = String(value || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!cleanVal) return;
      if (Object.keys(fields).length >= 24) return;
      let key = cleanLabel(label) || `Ô ${Object.keys(fields).length + 1}`;
      if (key in fields && fields[key] !== cleanVal) {
        let suffix = 2;
        while (`${key} (${suffix})` in fields) suffix++;
        key = `${key} (${suffix})`;
      }
      fields[key] = cleanVal;
    };

    const inputs = Array.from(doc.querySelectorAll('input, textarea, select'));
    let textIdx = 1;
    let choiceIdx = 1;
    const radioGroupsSeen = new Set<string>();

    for (const node of inputs) {
      const tag = node.tagName.toUpperCase();
      if (tag === 'INPUT') {
        const inp = node as HTMLInputElement;
        const type = (inp.type || 'text').toLowerCase();
        if (['hidden', 'button', 'submit', 'reset', 'file', 'image'].includes(type)) continue;

        if (type === 'radio' || type === 'checkbox') {
          if (!inp.checked) continue;
          const groupKey = type === 'radio' && inp.name ? `radio:${inp.name}` : '';
          if (groupKey && radioGroupsSeen.has(groupKey)) continue;
          if (groupKey) radioGroupsSeen.add(groupKey);
          const label = resolveFieldLabel(inp, doc, 'Lựa chọn', choiceIdx++);
          const valText =
            cleanLabel(inp.closest('label')?.textContent) ||
            cleanLabel(inp.value && inp.value !== 'on' ? inp.value : 'Đã chọn');
          addField(label, valText);
        } else {
          const val = inp.value.trim();
          if (!val) continue;
          const label = resolveFieldLabel(inp, doc, 'Ô nhập', textIdx++);
          addField(label, val);
        }
      } else if (tag === 'TEXTAREA') {
        const ta = node as HTMLTextAreaElement;
        const val = ta.value.trim();
        if (!val) continue;
        const label = resolveFieldLabel(ta, doc, 'Trả lời', textIdx++);
        addField(label, val);
      } else if (tag === 'SELECT') {
        const sel = node as HTMLSelectElement;
        const selectedOpt = sel.options[sel.selectedIndex];
        const val = (selectedOpt?.textContent || sel.value || '').trim();
        if (!val || (sel.selectedIndex <= 0 && !sel.value)) continue;
        const label = resolveFieldLabel(sel, doc, 'Chọn mục', choiceIdx++);
        addField(label, val);
      }
    }

    const editables = Array.from(doc.querySelectorAll('[contenteditable="true"]'));
    editables.forEach((el, i) => {
      const val = (el.textContent || '').trim();
      if (val) {
        addField(resolveFieldLabel(el, doc, 'Bài viết', i + 1), val);
      }
    });

    const selectedBtns = Array.from(
      doc.querySelectorAll(
        'button[aria-pressed="true"], button[aria-checked="true"], [role="radio"][aria-checked="true"], [role="option"][aria-selected="true"], .option.selected, .choice.selected, .answer-btn.selected, .option-btn.selected, .btn-option.selected, .option.active, .choice.active'
      )
    );
    selectedBtns.forEach((btn, i) => {
      const txt = cleanLabel(btn.textContent);
      if (txt) {
        addField(resolveFieldLabel(btn, doc, 'Đáp án chọn', i + 1), txt);
      }
    });

    const bodyText = doc.body.innerText || '';
    const scoreMatch = bodyText.match(/(?:Điểm|Score|Kết quả)\s*[:\-]?\s*(\d+(?:[.,]\d+)?\s*\/\s*\d+|\d+\s*%)/i);
    if (scoreMatch && scoreMatch[1]) {
      addField('Kết quả HTML', scoreMatch[1]);
    }
  } catch {
    // Cross-origin iframe: cannot inspect DOM
  }

  return fields;
}

export function isCanvasBlank(canvas: HTMLCanvasElement | null): boolean {
  if (!canvas || canvas.width <= 0 || canvas.height <= 0) return true;
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return true;
    const { width, height } = canvas;
    const sampleCols = 14;
    const sampleRows = 10;
    let firstR = -1;
    let firstG = -1;
    let firstB = -1;
    let firstA = -1;
    let nonEmptyFound = false;

    for (let r = 0; r < sampleRows; r++) {
      const y = Math.min(height - 1, Math.floor(((r + 0.5) / sampleRows) * height));
      for (let c = 0; c < sampleCols; c++) {
        const x = Math.min(width - 1, Math.floor(((c + 0.5) / sampleCols) * width));
        const px = ctx.getImageData(x, y, 1, 1).data;
        if (px[3] > 8) {
          nonEmptyFound = true;
        }
        if (firstR === -1) {
          firstR = px[0];
          firstG = px[1];
          firstB = px[2];
          firstA = px[3];
        } else if (
          Math.abs(px[0] - firstR) > 6 ||
          Math.abs(px[1] - firstG) > 6 ||
          Math.abs(px[2] - firstB) > 6 ||
          Math.abs(px[3] - firstA) > 10
        ) {
          return false;
        }
      }
    }
    return !nonEmptyFound || true;
  } catch {
    return true;
  }
}

export function computeCanvasFingerprint(canvas: HTMLCanvasElement): string {
  try {
    const thumb = document.createElement('canvas');
    thumb.width = 24;
    thumb.height = 16;
    const ctx = thumb.getContext('2d', { willReadFrequently: true });
    if (!ctx) return '';
    ctx.drawImage(canvas, 0, 0, 24, 16);
    const data = ctx.getImageData(0, 0, 24, 16).data;
    // Quantize luminance to buckets of 16 so sub-pixel jitter doesn't trigger false diffs
    let hash = 2166136261;
    for (let i = 0; i < data.length; i += 4) {
      const lum = ((data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10) >> 4;
      hash ^= lum;
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  } catch {
    return '';
  }
}

export type CaptureTier = 'grid' | 'zoom';

export interface CaptureResult {
  dataUrl: string;
  fingerprint: string;
  bytes: number;
  format: 'webp' | 'jpeg';
}

export function encodeCanvasCompressed(
  source: HTMLCanvasElement,
  tier: CaptureTier = 'grid'
): CaptureResult | null {
  if (!source || source.width <= 0 || source.height <= 0) return null;

  // Grid mode: max 380x236 (~7-12 KB); Zoom mode: max 800x490 (~18-32 KB)
  // Sized for 3 teachers × 10 students/day (max 300 student-sessions/month) within 5 GB Free Plan Egress
  const maxWidth = tier === 'zoom' ? 800 : 380;
  const maxHeight = tier === 'zoom' ? 490 : 236;
  const targetMaxBytes = tier === 'zoom' ? 32_000 : 12_500;

  const ratio = Math.min(1, maxWidth / source.width, maxHeight / source.height);
  const targetW = Math.max(1, Math.round(source.width * ratio));
  const targetH = Math.max(1, Math.round(source.height * ratio));

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(source, 0, 0, targetW, targetH);

  const fingerprint = computeCanvasFingerprint(out);
  const useWebp = supportsWebpEncoding();
  const mime = useWebp ? 'image/webp' : 'image/jpeg';
  const qualitySteps =
    tier === 'zoom'
      ? useWebp
        ? [0.66, 0.54, 0.42]
        : [0.62, 0.5, 0.4]
      : useWebp
      ? [0.58, 0.46, 0.36]
      : [0.54, 0.42, 0.34];

  let dataUrl = '';
  for (const q of qualitySteps) {
    dataUrl = out.toDataURL(mime, q);
    if (dataUrl.length <= targetMaxBytes) break;
  }

  return {
    dataUrl,
    fingerprint,
    bytes: dataUrl.length,
    format: useWebp ? 'webp' : 'jpeg',
  };
}

export async function compressPhotoFileToWebp(file: File, maxDim = 680): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh không hợp lệ'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const useWebp = supportsWebpEncoding();
        const mime = useWebp ? 'image/webp' : 'image/jpeg';
        let dataUrl = canvas.toDataURL(mime, useWebp ? 0.68 : 0.66);
        if (dataUrl.length > 48_000) {
          dataUrl = canvas.toDataURL(mime, 0.5);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function captureIframeDetailed(
  iframe: HTMLIFrameElement | null,
  tier: CaptureTier = 'grid'
): Promise<CaptureResult | null> {
  if (!iframe) return null;
  let doc: Document | null = null;
  try {
    doc = iframe.contentDocument || iframe.contentWindow?.document || null;
  } catch {
    return null;
  }
  if (!doc || !doc.body || doc.body.childElementCount === 0) return null;

  const win = iframe.contentWindow;
  const targetEl = doc.documentElement || doc.body;
  const rawW =
    iframe.clientWidth || doc.documentElement?.clientWidth || doc.body.scrollWidth || 1024;
  const rawH =
    iframe.clientHeight || doc.documentElement?.clientHeight || doc.body.clientHeight || 640;
  const viewW = Math.max(320, Math.min(rawW, 1440));
  const viewH = Math.max(240, Math.min(rawH, Math.round(viewW * 0.78)));

  // 1. Primary capture engine: modern-screenshot (domToCanvas) — native Tailwind v4 oklch + <canvas> support
  try {
    const captured = await domToCanvas(targetEl, {
      width: viewW,
      height: viewH,
      scale: tier === 'zoom' ? 1 : 0.75,
      backgroundColor: '#ffffff',
      timeout: 5500,
      fetch: {
        requestInit: {
          mode: 'cors',
          cache: 'force-cache',
        },
      },
      features: {
        restoreScrollPosition: true,
        fixSvgXmlDecode: true,
        removeAbnormalAttributes: true,
        removeControlCharacter: true,
      },
    });

    if (captured && !isCanvasBlank(captured)) {
      const encoded = encodeCanvasCompressed(captured, tier);
      if (encoded) return encoded;
    }
  } catch {
    // Fall through to html2canvas backup
  }

  // 2. Fallback capture engine: html2canvas
  try {
    const fallbackCanvas = await html2canvas(doc.body, {
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      scale: tier === 'zoom' ? 0.85 : 0.6,
      width: viewW,
      height: viewH,
      windowWidth: viewW,
      windowHeight: viewH,
      x: win?.scrollX || 0,
      y: win?.scrollY || 0,
    });
    if (fallbackCanvas && !isCanvasBlank(fallbackCanvas)) {
      return encodeCanvasCompressed(fallbackCanvas, tier);
    }
  } catch {
    // Both capture engines failed
  }

  return null;
}

export async function captureIframeToDataUrl(
  iframe: HTMLIFrameElement | null,
  tier: CaptureTier = 'grid'
): Promise<string | null> {
  const res = await captureIframeDetailed(iframe, tier);
  return res ? res.dataUrl : null;
}
