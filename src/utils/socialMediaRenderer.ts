import { resolveApiUrl } from './apiBase';
import { getAdminAuthHeaders } from './sessionTokenStore';

export interface RenderPostVisualInput {
  postTitle: string;
  hook3Sec: string;
  carouselSlides: string[];
  instagramHandle: string;
  workshopName: string;
  botUsername: string;
  productPriceNote?: string;
  coverImageUrl?: string;
  maxSlides?: number;
}

export interface RenderReelVideoInput {
  postTitle: string;
  hook3Sec: string;
  reelVideoScript: string;
  carouselSlides: string[];
  instagramHandle: string;
  workshopName: string;
  botUsername: string;
  coverImageUrl?: string;
  narrationAudioBase64?: string;
  narrationMimeType?: string;
  onProgress?: (pct: number, stageLabel: string) => void;
}

export interface RenderedReelOutcome {
  videoDataUrl: string;
  blobUrl: string;
  mimeType: string;
  durationSec: number;
  scenesCount: number;
  transcodedMp4: boolean;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const clean = String(src || '').trim();
    if (!clean) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 9000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = clean;
  });
}

function wrapRtlLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 6
): string[] {
  const words = String(text || '')
    .replace(/\r/g, ' ')
    .replace(/\n+/g, ' \n ')
    .split(/\s+/)
    .filter(Boolean);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    if (word === '\n') {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = '';
      }
      if (lines.length >= maxLines) break;
      continue;
    }
    const candidate = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate;
    } else {
      if (currentLine) {
        lines.push(currentLine);
      }
      currentLine = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  img: HTMLImageElement | null,
  themeVariant = 0,
  scale = 1
) {
  const palettes: Array<[string, string, string]> = [
    ['#022c22', '#065f46', '#064e3b'],
    ['#042f2e', '#0f766e', '#064e3b'],
    ['#1c1917', '#065f46', '#022c22'],
    ['#052e16', '#166534', '#064e3b'],
  ];
  const [c1, c2, c3] = palettes[themeVariant % palettes.length];
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, c3);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const coverRatio = Math.max(w / img.naturalWidth, h / img.naturalHeight) * scale;
    const drawW = img.naturalWidth * coverRatio;
    const drawH = img.naturalHeight * coverRatio;
    const dx = (w - drawW) / 2;
    const dy = (h - drawH) / 2;
    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();
  }

  // Soft studio vignette + organic accent glow
  const radial = ctx.createRadialGradient(w * 0.25, h * 0.18, 40, w * 0.5, h * 0.5, w * 0.9);
  radial.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
  radial.addColorStop(0.5, 'rgba(6, 78, 59, 0.48)');
  radial.addColorStop(1, 'rgba(2, 24, 18, 0.88)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative golden border inset
  ctx.save();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 28, 28, w - 56, h - 56, 36);
  ctx.stroke();
  ctx.restore();
}

export async function renderInstagramPostSlides(
  input: RenderPostVisualInput
): Promise<string[]> {
  if (typeof document === 'undefined') return [];
  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch {
    // ignore font wait errors
  }

  const coverImg = input.coverImageUrl ? await loadImageElement(input.coverImageUrl) : null;
  const cleanHandle = (input.instagramHandle || 'fertilier.store').replace(/^@+/, '');
  const cleanBot = (input.botUsername || 'fertilierstorebot').replace(/^@+/, '');
  const cleanWorkshop = (input.workshopName || 'روستار').trim();

  const slideContents: Array<{
    badge: string;
    heading: string;
    body: string;
    variant: number;
    isCta?: boolean;
  }> = [
    {
      badge: 'نکته تخصصی و محصول منتخب',
      heading: input.postTitle,
      body: input.hook3Sec,
      variant: 0,
    },
  ];

  const extraSlides = Array.isArray(input.carouselSlides)
    ? input.carouselSlides.filter((s) => s && s.trim()).slice(0, Math.max(1, (input.maxSlides || 5) - 2))
    : [];
  extraSlides.forEach((slideText, idx) => {
    const cleanSlide = slideText
      .replace(/^اسلاید\s*[۰-۹0-9]+\s*(\([^)]*\))?\s*[:：\-]?\s*/i, '')
      .trim();
    slideContents.push({
      badge: `اسلاید ${(idx + 2).toLocaleString('fa-IR')}`,
      heading: idx === 0 ? 'چرا این فرمول تفاوت می‌سازد؟' : `گام ${(idx + 1).toLocaleString('fa-IR')} اجرایی`,
      body: cleanSlide || slideText,
      variant: idx + 1,
    });
  });

  slideContents.push({
    badge: 'سفارش مستقیم از کارگاه',
    heading: 'تضمین آنالیز آزمایشگاهی و ارسال سراسری',
    body: `${input.productPriceNote ? `${input.productPriceNote} — ` : ''}سفارش فوری در ربات تلگرام @${cleanBot} یا دایرکت @${cleanHandle}`,
    variant: 3,
    isCta: true,
  });

  const W = 1080;
  const H = 1080;
  const results: string[] = [];

  for (let i = 0; i < slideContents.length; i++) {
    const sc = slideContents[i];
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    drawCoverBackground(ctx, W, H, coverImg, sc.variant, 1.03);

    // Top bar: Slide index & brand badge
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
    drawRoundedRect(ctx, W - 440, 72, 368, 56, 18);
    ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 26px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(sc.badge, W - 100, 109);

    // Slide counter on top left
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    drawRoundedRect(ctx, 72, 72, 130, 56, 18);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 25px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(
      `${(i + 1).toLocaleString('fa-IR')} / ${slideContents.length.toLocaleString('fa-IR')}`,
      137,
      109
    );

    // Center glass card
    ctx.fillStyle = sc.isCta ? 'rgba(6, 78, 59, 0.86)' : 'rgba(12, 18, 16, 0.68)';
    drawRoundedRect(ctx, 72, 185, W - 144, 690, 40);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main heading
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fcd34d';
    ctx.font = '900 48px Vazirmatn, Tahoma, sans-serif';
    const titleLines = wrapRtlLines(ctx, sc.heading, W - 230, 3);
    let cursorY = 278;
    for (const line of titleLines) {
      ctx.fillText(line, W - 120, cursorY);
      cursorY += 68;
    }

    // Divider bar
    ctx.fillStyle = '#fbbf24';
    drawRoundedRect(ctx, W - 280, cursorY + 4, 160, 6, 3);
    ctx.fill();
    cursorY += 64;

    // Body copy
    ctx.fillStyle = '#f5f5f4';
    ctx.font = '600 35px Vazirmatn, Tahoma, sans-serif';
    const bodyLines = wrapRtlLines(ctx, sc.body, W - 230, 7);
    for (const line of bodyLines) {
      ctx.fillText(line, W - 120, cursorY);
      cursorY += 54;
    }

    // Bottom workshop brand strip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    drawRoundedRect(ctx, 72, 916, W - 144, 96, 26);
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ecfdf5';
    ctx.font = 'bold 27px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(`🌿 ${cleanWorkshop}`, W - 108, 974);

    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 26px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(`@${cleanHandle}  |  @${cleanBot}`, 108, 974);
    ctx.restore();

    results.push(canvas.toDataURL('image/jpeg', 0.92));
  }

  return results;
}

function parseReelScenes(input: RenderReelVideoInput): Array<{ badge: string; title: string; subtitle: string }> {
  const scenes: Array<{ badge: string; title: string; subtitle: string }> = [
    {
      badge: '⚡ قلاب ۳ ثانیه اول',
      title: input.postTitle,
      subtitle: input.hook3Sec,
    },
  ];

  const scriptLines = String(input.reelVideoScript || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of scriptLines) {
    if (scenes.length >= 4) break;
    const match = line.match(/^\[([^\]]+)\]\s*[:：]?\s*(.+)$/);
    if (match) {
      const label = match[1].trim();
      const body = match[2].trim();
      if (scenes.length === 1 && /قلاب|۰\s*تا\s*۳/.test(label)) continue;
      scenes.push({
        badge: label,
        title: body.split('.')[0].slice(0, 72),
        subtitle: body,
      });
    } else if (line.length > 14) {
      scenes.push({
        badge: `صحنه ${(scenes.length + 1).toLocaleString('fa-IR')}`,
        title: input.postTitle,
        subtitle: line,
      });
    }
  }

  if (scenes.length < 3 && Array.isArray(input.carouselSlides)) {
    for (const sl of input.carouselSlides.slice(0, 2)) {
      if (scenes.length >= 4) break;
      scenes.push({
        badge: `نکته ${(scenes.length).toLocaleString('fa-IR')}`,
        title: input.postTitle,
        subtitle: sl,
      });
    }
  }

  const cleanHandle = (input.instagramHandle || 'fertilier.store').replace(/^@+/, '');
  const cleanBot = (input.botUsername || 'fertilierstorebot').replace(/^@+/, '');
  scenes.push({
    badge: '🛒 سفارش مستقیم کارگاه',
    title: 'خرید بی‌واسطه و ارسال سراسری',
    subtitle: `برای قیمت روز و مشاوره رایگان: ربات @${cleanBot} و پیج @${cleanHandle}`,
  });

  return scenes.slice(0, 5);
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const clean = base64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  const bin = atob(clean);
  const buffer = new ArrayBuffer(bin.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function renderInstagramReelVideo(
  input: RenderReelVideoInput
): Promise<RenderedReelOutcome> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('مرورگر فعلی از موتور ساخت ویدیو پشتیبانی نمی‌کند.');
  }

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch {
    // ignore
  }

  input.onProgress?.(5, 'در حال آماده‌سازی صحنه‌ها و تصویر ریلز...');
  const coverImg = input.coverImageUrl ? await loadImageElement(input.coverImageUrl) : null;
  const scenes = parseReelScenes(input);

  // Setup optional WebAudio narration or subtle warm harmonic pulse
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const audioDest = audioCtx.createMediaStreamDestination();
  let narrationDurationSec = 0;
  let audioSourceNode: AudioBufferSourceNode | null = null;
  let bgGainNode: GainNode | null = null;

  if (input.narrationAudioBase64) {
    try {
      const bytes = base64ToUint8Array(input.narrationAudioBase64);
      const decoded = await audioCtx.decodeAudioData(bytes.buffer.slice(0));
      narrationDurationSec = Math.min(Math.max(decoded.duration, 10), 42);
      audioSourceNode = audioCtx.createBufferSource();
      audioSourceNode.buffer = decoded;
      audioSourceNode.connect(audioDest);
    } catch {
      narrationDurationSec = 0;
    }
  }

  // Gentle warm acoustic pad bed (keeps audio track valid for MP4/Instagram Reels even without voice)
  const osc = audioCtx.createOscillator();
  bgGainNode = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.value = 174.61; // soft calm low tone
  bgGainNode.gain.value = audioSourceNode ? 0.012 : 0.03;
  osc.connect(bgGainNode);
  bgGainNode.connect(audioDest);

  const durationSec = Math.max(15, Math.min(narrationDurationSec > 0 ? Math.ceil(narrationDurationSec + 0.8) : scenes.length * 4, 42));
  const W = 720;
  const H = 1280;
  const fps = 24;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('خطا در ایجاد بوم ویدیو.');
  }

  const canvasStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const mimeCandidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ];
  const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 2_600_000,
    audioBitsPerSecond: 96_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const cleanHandle = (input.instagramHandle || 'fertilier.store').replace(/^@+/, '');
  const cleanBot = (input.botUsername || 'fertilierstorebot').replace(/^@+/, '');
  const cleanWorkshop = (input.workshopName || 'روستار').trim();

  const renderFrame = (elapsedMs: number) => {
    const progress = Math.min(1, elapsedMs / (durationSec * 1000));
    const sceneFloat = progress * scenes.length;
    const sceneIdx = Math.min(scenes.length - 1, Math.floor(sceneFloat));
    const sceneLocal = sceneFloat - sceneIdx;
    const sc = scenes[sceneIdx];

    // Smooth Ken Burns zoom
    const zoomScale = 1.02 + Math.sin(progress * Math.PI) * 0.1 + sceneLocal * 0.04;
    drawCoverBackground(ctx, W, H, coverImg, sceneIdx, zoomScale);

    // Story-style top multi-segment progress bars
    const barGap = 8;
    const totalBarW = W - 64;
    const segW = (totalBarW - barGap * (scenes.length - 1)) / scenes.length;
    for (let b = 0; b < scenes.length; b++) {
      const bx = W - 32 - (b + 1) * segW - b * barGap;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      drawRoundedRect(ctx, bx, 34, segW, 7, 4);
      ctx.fill();
      const fillRatio = b < sceneIdx ? 1 : b === sceneIdx ? Math.min(1, sceneLocal) : 0;
      if (fillRatio > 0) {
        ctx.fillStyle = '#fbbf24';
        drawRoundedRect(ctx, bx + segW * (1 - fillRatio), 34, segW * fillRatio, 7, 4);
        ctx.fill();
      }
    }

    // Top workshop pill
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(2, 44, 34, 0.85)';
    drawRoundedRect(ctx, W - 460, 68, 428, 54, 27);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 22px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(`🌿 ${cleanWorkshop}`, W - 56, 102);

    // Center animated glass caption card (leave bottom right clear for Instagram Reels chrome)
    const slideLift = (1 - Math.min(1, sceneLocal * 4)) * 28;
    const fadeAlpha = Math.min(1, sceneLocal * 4.5);
    ctx.globalAlpha = fadeAlpha;

    const cardY = 265 + slideLift;
    ctx.fillStyle = 'rgba(10, 20, 16, 0.72)';
    drawRoundedRect(ctx, 42, cardY, W - 84, 590, 34);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Scene badge
    ctx.fillStyle = '#fbbf24';
    drawRoundedRect(ctx, W - 360, cardY + 34, 290, 48, 16);
    ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.font = 'bold 23px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(sc.badge, W - 90, cardY + 65);

    // Scene title
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 38px Vazirmatn, Tahoma, sans-serif';
    const tLines = wrapRtlLines(ctx, sc.title, W - 150, 3);
    let cy = cardY + 148;
    for (const tl of tLines) {
      ctx.fillText(tl, W - 76, cy);
      cy += 54;
    }

    // Accent line
    ctx.fillStyle = '#10b981';
    drawRoundedRect(ctx, W - 216, cy, 140, 5, 3);
    ctx.fill();
    cy += 50;

    // Scene body subtitle
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 28px Vazirmatn, Tahoma, sans-serif';
    const sLines = wrapRtlLines(ctx, sc.subtitle, W - 150, 6);
    for (const sl of sLines) {
      ctx.fillText(sl, W - 76, cy);
      cy += 44;
    }

    ctx.globalAlpha = 1;

    // Bottom CTA pill cleanly placed inside Reels safe zone
    ctx.fillStyle = 'rgba(6, 78, 59, 0.88)';
    drawRoundedRect(ctx, 42, H - 180, W - 140, 84, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ecfdf5';
    ctx.font = 'bold 22px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(`📲 سفارش مستقیم: @${cleanBot}`, W - 122, H - 142);
    ctx.fillStyle = '#fcd34d';
    ctx.font = 'bold 21px Vazirmatn, Tahoma, sans-serif';
    ctx.fillText(`اینستاگرام: @${cleanHandle}`, W - 122, H - 110);
    ctx.restore();
  };

  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }
  osc.start();
  if (audioSourceNode) {
    audioSourceNode.start();
  }

  const webmBlob = await new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime }));
    };
    recorder.onerror = () => reject(new Error('خطا در ضبط ویدیو ریلز'));

    recorder.start(250);
    const startedAt = performance.now();
    const totalMs = durationSec * 1000;
    const intervalMs = Math.round(1000 / fps);

    const tick = setInterval(() => {
      const elapsed = performance.now() - startedAt;
      renderFrame(elapsed);
      const pct = Math.min(82, 10 + Math.round((elapsed / totalMs) * 72));
      input.onProgress?.(
        pct,
        `در حال رندر ویدیوی ۹:۱۶ ریلز (${Math.min(durationSec, Math.ceil(elapsed / 1000)).toLocaleString('fa-IR')} از ${durationSec.toLocaleString('fa-IR')} ثانیه)...`
      );
      if (elapsed >= totalMs) {
        clearInterval(tick);
        try {
          recorder.stop();
        } catch {
          // ignore
        }
        try {
          osc.stop();
        } catch {
          // ignore
        }
        try {
          audioSourceNode?.stop();
        } catch {
          // ignore
        }
        try {
          void audioCtx.close();
        } catch {
          // ignore
        }
      }
    }, intervalMs);
  });

  const webmDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن ویدیو ناموفق بود'));
    reader.readAsDataURL(webmBlob);
  });

  // Try transcoding WebM -> universal H.264/AAC MP4 on server ffmpeg
  input.onProgress?.(88, 'در حال تبدیل ویدیو به فرمت استاندارد MP4 جهت انتشار در اینستاگرام و تلگرام...');
  try {
    const transResp = await fetch(resolveApiUrl('/api/social/transcode-mp4'), {
      method: 'POST',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ videoDataUrl: webmDataUrl }),
    });
    const transData = await transResp.json().catch(() => null);
    if (transResp.ok && transData?.ok && transData?.videoDataUrl) {
      const mp4Bytes = base64ToUint8Array(transData.videoDataUrl);
      const mp4Blob = new Blob([mp4Bytes], { type: 'video/mp4' });
      input.onProgress?.(100, 'ویدیوی ریلز با کیفیت MP4 آماده پیش‌نمایش و انتشار است ✓');
      return {
        videoDataUrl: String(transData.videoDataUrl),
        blobUrl: URL.createObjectURL(mp4Blob),
        mimeType: 'video/mp4',
        durationSec,
        scenesCount: scenes.length,
        transcodedMp4: true,
      };
    }
  } catch {
    // Graceful fallback to browser-playable WebM
  }

  input.onProgress?.(100, 'ویدیوی ریلز آماده پیش‌نمایش و انتشار است ✓');
  return {
    videoDataUrl: webmDataUrl,
    blobUrl: URL.createObjectURL(webmBlob),
    mimeType: webmBlob.type || 'video/webm',
    durationSec,
    scenesCount: scenes.length,
    transcodedMp4: false,
  };
}
