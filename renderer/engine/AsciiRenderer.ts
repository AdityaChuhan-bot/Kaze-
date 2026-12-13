import {
  BuiltInSceneId,
  CharsetId,
  ColorFilterId,
  EngineStats,
  WallpaperConfig,
} from '../types/wallpaper';
import { buildRgb64Palette, CHARSETS, COLOR_FILTERS, SPECIAL_GLYPHS } from './charsets';
import { renderBuiltInScene, SCENE_MAP } from './scenes';

const BAYER_2X2 = [
  [0, 2],
  [3, 1],
];

const RGB64_PALETTE = buildRgb64Palette();

export class AsciiRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  // Pre-baked glyph sprite atlas
  private atlasCanvas: HTMLCanvasElement;
  private atlasCtx: CanvasRenderingContext2D;
  private atlasKey = '';

  // Low-res offscreen sampler for uploaded videos
  private samplerCanvas: HTMLCanvasElement;
  private samplerCtx: CanvasRenderingContext2D;

  // Flat typed arrays for zero-allocation per-frame rendering
  private cols = 0;
  private rows = 0;
  private cellW = 10;
  private cellH = 16;
  private offsetX = 0;
  private offsetY = 0;
  private dpr = 1;

  private nextGlyphs = new Uint8Array(0);
  private nextColors = new Uint8Array(0);
  private prevGlyphs = new Uint8Array(0);
  private prevColors = new Uint8Array(0);

  private config: WallpaperConfig;
  private videoElement: HTMLVideoElement | null = null;
  private imageElement: HTMLImageElement | null = null;
  private onStats: (stats: EngineStats) => void;

  private rafId: number | null = null;
  private running = false;
  private lastRafTime = 0;
  private simTime = 0;
  private forceFullRedraw = true;

  // Smoothed pointer parallax
  private targetPx = 0;
  private targetPy = 0;
  private currentPx = 0;
  private currentPy = 0;

  // Measured performance counters (emitted every 500ms)
  private statsAccumFrames = 0;
  private statsAccumRenderMs = 0;
  private statsAccumSkipped = 0;
  private statsLastEmit = 0;
  private pausedByHidden = false;
  private ignoreVisibilityPause = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialConfig: WallpaperConfig,
    onStats: (stats: EngineStats) => void,
    options?: { ignoreVisibilityPause?: boolean },
  ) {
    this.ignoreVisibilityPause = Boolean(options?.ignoreVisibilityPause);
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;

    this.atlasCanvas = document.createElement('canvas');
    const aCtx = this.atlasCanvas.getContext('2d');
    if (!aCtx) throw new Error('Could not initialize atlas context');
    this.atlasCtx = aCtx;

    this.samplerCanvas = document.createElement('canvas');
    const sCtx = this.samplerCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) throw new Error('Could not initialize video sampler context');
    this.samplerCtx = sCtx;

    this.config = initialConfig;
    this.onStats = onStats;

    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    // Rebuild pre-baked glyph atlas once JetBrains Mono finishes loading
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (this.running) {
          this.atlasKey = '';
          this.rebuildAtlasIfNeeded();
          this.forceFullRedraw = true;
        }
      });
    }

    this.resize();
  }

  public requestFrame(): void {
    this.forceFullRedraw = true;
    if (!this.config.isPlaying) {
      this.renderSingleFrame(0);
    }
  }

  public setVideoElement(video: HTMLVideoElement | null): void {
    this.videoElement = video;
    this.forceFullRedraw = true;
  }

  public setImageElement(image: HTMLImageElement | null): void {
    this.imageElement = image;
    this.forceFullRedraw = true;
    this.renderSingleFrame(0);
  }

  public setPointer(nx: number, ny: number): void {
    this.targetPx = nx;
    this.targetPy = ny;
  }

  public updateConfig(nextConfig: WallpaperConfig): void {
    const prev = this.config;
    this.config = nextConfig;

    const layoutChanged =
      prev.cellSize !== nextConfig.cellSize ||
      prev.performance !== nextConfig.performance;

    const visualChanged =
      prev.charset !== nextConfig.charset ||
      prev.colorFilter !== nextConfig.colorFilter ||
      prev.activeSource.type !== nextConfig.activeSource.type ||
      prev.activeSource.id !== nextConfig.activeSource.id;

    if (layoutChanged) {
      this.resize();
    } else if (visualChanged) {
      this.rebuildAtlasIfNeeded();
      this.forceFullRedraw = true;
    }

    if (!nextConfig.isPlaying && prev.isPlaying) {
      this.emitStats(0, 0, 100);
    }
  }

  private getEffectiveCellHeight(): number {
    const base = this.config.cellSize;
    if (this.config.performance === 'eco') return Math.max(14, Math.round(base * 1.25));
    if (this.config.performance === 'ultra') return Math.max(9, Math.round(base * 0.85));
    return base;
  }

  private getTargetFps(): number {
    return this.config.performance === 'eco' ? 30 : 60;
  }

  private getActivePalette(): { bg: string; colors: string[]; isRgb64: boolean } {
    const isMedia =
      this.config.activeSource.type === 'video' || this.config.activeSource.type === 'image';
    const filter: ColorFilterId = this.config.colorFilter;

    if (isMedia && (filter === 'original' || filter === 'scene')) {
      return { bg: '#050507', colors: RGB64_PALETTE, isRgb64: true };
    }

    if (filter !== 'scene' && filter !== 'original') {
      const preset = COLOR_FILTERS[filter];
      if (preset?.palette) {
        return { bg: preset.palette[0], colors: preset.palette, isRgb64: false };
      }
    }

    const sceneId: BuiltInSceneId =
      this.config.activeSource.type === 'scene' ? this.config.activeSource.id : 'sakura-dusk';
    const scene = SCENE_MAP[sceneId];
    return { bg: scene.palette[0], colors: scene.palette, isRgb64: false };
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.round(rect.width || (parent ? parent.clientWidth : window.innerWidth));
    const height = Math.round(rect.height || (parent ? parent.clientHeight : window.innerHeight));
    if (width <= 0 || height <= 0) return;

    const baseDpr =
      this.config.performance === 'eco'
        ? 1
        : Math.min(window.devicePixelRatio || 1, 1.5);
    const MAX_BACKING_DIM = 8192;
    const maxAxis = Math.max(width, height);
    // Keep ultra-wide / multi-4K virtual desktops safely within GPU canvas limits while preserving exact aspect ratio.
    this.dpr = Math.max(0.5, Math.min(baseDpr, MAX_BACKING_DIM / maxAxis));

    this.canvas.width = Math.max(1, Math.round(width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(height * this.dpr));

    const effectiveFontPx = this.getEffectiveCellHeight();
    this.cellH = Math.max(8, Math.round(effectiveFontPx * this.dpr));
    this.cellW = Math.max(5, Math.round(this.cellH * 0.6));

    this.cols = Math.max(24, Math.floor(this.canvas.width / this.cellW));
    this.rows = Math.max(14, Math.floor(this.canvas.height / this.cellH));

    // Center grid symmetrically so edges never clip unevenly
    this.offsetX = Math.floor((this.canvas.width - this.cols * this.cellW) / 2);
    this.offsetY = Math.floor((this.canvas.height - this.rows * this.cellH) / 2);

    const total = this.cols * this.rows;
    this.nextGlyphs = new Uint8Array(total);
    this.nextColors = new Uint8Array(total);
    this.prevGlyphs = new Uint8Array(total);
    this.prevColors = new Uint8Array(total);
    this.prevGlyphs.fill(255); // Force initial full paint

    this.samplerCanvas.width = this.cols;
    this.samplerCanvas.height = this.rows;

    this.atlasKey = '';
    this.rebuildAtlasIfNeeded();
    this.forceFullRedraw = true;

    // Paint immediately so there is never a blank flash on resize
    this.renderSingleFrame(0);
  }

  private rebuildAtlasIfNeeded(): void {
    const { bg, colors, isRgb64 } = this.getActivePalette();
    const charsetId: CharsetId = this.config.charset;
    const key = `${charsetId}|${this.cellW}x${this.cellH}|${isRgb64 ? 'rgb64' : colors.join(',')}`;
    if (key === this.atlasKey) return;
    this.atlasKey = key;

    const spec = CHARSETS[charsetId];
    const allGlyphs = [...spec.ramp, ...SPECIAL_GLYPHS];
    const glyphCount = allGlyphs.length; // 24 glyphs
    const colorCount = colors.length; // 16 or 64

    this.atlasCanvas.width = glyphCount * this.cellW;
    this.atlasCanvas.height = colorCount * this.cellH;

    const actx = this.atlasCtx;
    actx.fillStyle = bg;
    actx.fillRect(0, 0, this.atlasCanvas.width, this.atlasCanvas.height);

    const fontSize = Math.floor(this.cellH * 0.84);
    actx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    actx.textAlign = 'center';
    actx.textBaseline = 'middle';

    const halfW = this.cellW * 0.5;
    const halfH = this.cellH * 0.52;

    for (let c = 0; c < colorCount; c++) {
      actx.fillStyle = colors[c];
      const py = c * this.cellH + halfH;
      for (let g = 1; g < glyphCount; g++) {
        actx.fillText(allGlyphs[g], g * this.cellW + halfW, py);
      }
    }
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastRafTime = performance.now();
    this.statsLastEmit = this.lastRafTime;
    this.loop(this.lastRafTime);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public destroy(): void {
    this.stop();
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public captureSnapshotDataUrl(): string {
    return this.canvas.toDataURL('image/png');
  }

  private handleVisibilityChange(): void {
    if (this.ignoreVisibilityPause) {
      this.pausedByHidden = false;
      return;
    }
    this.pausedByHidden = document.visibilityState === 'hidden';
    if (!this.pausedByHidden && this.running) {
      this.lastRafTime = performance.now();
      this.forceFullRedraw = true;
    } else if (this.pausedByHidden) {
      this.emitStats(0, 0, 100);
    }
  }

  private loop = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    if (this.pausedByHidden) return;

    const targetFps = this.getTargetFps();
    const minFrameInterval = 1000 / targetFps - 1.2;
    const elapsed = now - this.lastRafTime;

    if (elapsed < minFrameInterval && !this.forceFullRedraw) {
      return;
    }

    this.lastRafTime = now;

    if (!this.config.isPlaying && !this.forceFullRedraw) {
      return;
    }

    const dt = Math.min(elapsed / 1000, 0.05);
    if (this.config.isPlaying) {
      this.simTime += dt * this.config.speed;
    }

    // Smoothly interpolate pointer parallax
    const pxGoal = this.config.parallax ? this.targetPx : 0;
    const pyGoal = this.config.parallax ? this.targetPy : 0;
    this.currentPx += (pxGoal - this.currentPx) * 0.08;
    this.currentPy += (pyGoal - this.currentPy) * 0.08;

    this.renderSingleFrame(now);
  };

  private renderSingleFrame(now: number): void {
    const t0 = performance.now();
    const { bg, isRgb64 } = this.getActivePalette();
    this.rebuildAtlasIfNeeded();

    const cols = this.cols;
    const rows = this.rows;
    const total = cols * rows;
    if (total === 0) return;

    if (this.config.activeSource.type === 'video' || this.config.activeSource.type === 'image') {
      this.sampleMediaToBuffers(isRgb64, this.config.activeSource.type);
    } else {
      renderBuiltInScene(this.config.activeSource.id, {
        cols,
        rows,
        time: this.simTime,
        px: this.currentPx,
        py: this.currentPy,
        glyphs: this.nextGlyphs,
        colors: this.nextColors,
      });

      // Apply user contrast/brightness remap on procedural scenes if non-default
      if (
        Math.abs(this.config.contrast - 1) > 0.02 ||
        Math.abs(this.config.brightness) > 0.02
      ) {
        const cMul = this.config.contrast;
        const bAdd = this.config.brightness * 11;
        for (let i = 0; i < total; i++) {
          const g = this.nextGlyphs[i];
          if (g > 0 && g < 12) {
            const adjusted = Math.round((g - 5.5) * cMul + 5.5 + bAdd);
            this.nextGlyphs[i] = adjusted < 1 ? 0 : adjusted > 11 ? 11 : adjusted;
          }
        }
      }
    }

    const ctx = this.ctx;
    const atlas = this.atlasCanvas;
    const cw = this.cellW;
    const ch = this.cellH;
    const ox = this.offsetX;
    const oy = this.offsetY;

    if (this.forceFullRedraw) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.prevGlyphs.fill(255);
      this.forceFullRedraw = false;
    }

    let drawn = 0;
    const nextG = this.nextGlyphs;
    const nextC = this.nextColors;
    const prevG = this.prevGlyphs;
    const prevC = this.prevColors;

    for (let y = 0; y < rows; y++) {
      const rowOffset = y * cols;
      const dy = oy + y * ch;
      for (let x = 0; x < cols; x++) {
        const i = rowOffset + x;
        const g = nextG[i];
        const c = nextC[i];

        if (g === prevG[i] && c === prevC[i]) {
          continue;
        }

        prevG[i] = g;
        prevC[i] = c;
        drawn++;

        // Atlas row 0..colorCount already has solid background baked into each cell!
        // Single hardware-accelerated drawImage blit clears and paints in one call.
        ctx.drawImage(atlas, g * cw, c * ch, cw, ch, ox + x * cw, dy, cw, ch);
      }
    }

    const renderMs = performance.now() - t0;
    const skippedPct = Math.round(((total - drawn) / total) * 100);

    if (now > 0) {
      this.statsAccumFrames++;
      this.statsAccumRenderMs += renderMs;
      this.statsAccumSkipped += skippedPct;

      const sinceEmit = now - this.statsLastEmit;
      if (sinceEmit >= 500) {
        const measuredFps = Math.round((this.statsAccumFrames * 1000) / sinceEmit);
        const avgRenderMs = this.statsAccumRenderMs / Math.max(1, this.statsAccumFrames);
        const avgSkipped = Math.round(
          this.statsAccumSkipped / Math.max(1, this.statsAccumFrames),
        );

        this.emitStats(measuredFps, avgRenderMs, avgSkipped);
        this.statsAccumFrames = 0;
        this.statsAccumRenderMs = 0;
        this.statsAccumSkipped = 0;
        this.statsLastEmit = now;
      }
    }
  }

  private sampleMediaToBuffers(isRgb64: boolean, kind: 'video' | 'image'): void {
    const cols = this.cols;
    const rows = this.rows;
    const total = cols * rows;

    let source: HTMLVideoElement | HTMLImageElement | null = null;
    let vw = 0;
    let vh = 0;

    if (kind === 'video') {
      const video = this.videoElement;
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        this.nextGlyphs.fill(0);
        this.nextColors.fill(0);
        return;
      }
      source = video;
      vw = video.videoWidth;
      vh = video.videoHeight;
    } else {
      const img = this.imageElement;
      if (!img || !img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
        this.nextGlyphs.fill(0);
        this.nextColors.fill(0);
        return;
      }
      source = img;
      vw = img.naturalWidth;
      vh = img.naturalHeight;
    }

    // Object-cover crop calculation so any video or image aspect ratio fills the desktop cleanly
    const targetAspect = (cols * this.cellW) / Math.max(1, rows * this.cellH);
    const mediaAspect = vw / vh;

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    if (mediaAspect > targetAspect) {
      sw = vh * targetAspect;
      sx = (vw - sw) * 0.5;
    } else {
      sh = vw / targetAspect;
      sy = (vh - sh) * 0.5;
    }

    this.samplerCtx.drawImage(source, sx, sy, sw, sh, 0, 0, cols, rows);
    const frameData = this.samplerCtx.getImageData(0, 0, cols, rows).data;

    const contrast = this.config.contrast;
    const brightness = this.config.brightness * 255;
    const nextG = this.nextGlyphs;
    const nextC = this.nextColors;

    for (let y = 0; y < rows; y++) {
      const bayerRow = BAYER_2X2[y & 1];
      const rowOffset = y * cols;

      for (let x = 0; x < cols; x++) {
        const i = rowOffset + x;
        const p = i * 4;

        let r = (frameData[p] - 128) * contrast + 128 + brightness;
        let g = (frameData[p + 1] - 128) * contrast + 128 + brightness;
        let b = (frameData[p + 2] - 128) * contrast + 128 + brightness;

        r = r < 0 ? 0 : r > 255 ? 255 : r;
        g = g < 0 ? 0 : g > 255 ? 255 : g;
        b = b < 0 ? 0 : b > 255 ? 255 : b;

        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const glyphIdx = luma < 0.035 ? 0 : Math.min(11, Math.floor(luma * 11.99) + 1);
        nextG[i] = glyphIdx;

        if (glyphIdx === 0) {
          nextC[i] = 0;
        } else if (isRgb64) {
          // 2x2 Bayer ordered dither into 4x4x4 = 64 color cube
          const dither = (bayerRow[x & 1] - 1.5) * 20;
          const qr = Math.max(0, Math.min(3, Math.floor((r + dither) / 64)));
          const qg = Math.max(0, Math.min(3, Math.floor((g + dither) / 64)));
          const qb = Math.max(0, Math.min(3, Math.floor((b + dither) / 64)));
          nextC[i] = (qr << 4) | (qg << 2) | qb;
        } else {
          // Map luminance cleanly to 16-stop curated monochrome/tinted palette
          nextC[i] = Math.max(1, Math.min(15, Math.floor(luma * 14.99) + 1));
        }
      }
    }

    // Ensure unused tail stays clean
    if (nextG.length > total) {
      nextG.fill(0, total);
    }
  }

  private emitStats(fps: number, renderMs: number, skippedPercent: number): void {
    this.onStats({
      fps,
      renderMs: Number(renderMs.toFixed(2)),
      cols: this.cols,
      rows: this.rows,
      skippedPercent,
      pausedByHidden: this.pausedByHidden,
    });
  }
}
