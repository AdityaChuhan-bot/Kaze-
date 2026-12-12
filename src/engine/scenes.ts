import { BuiltInSceneId, SceneMeta } from '../types/wallpaper';
import { GLYPH_SPECIAL } from './charsets';

export const BUILTIN_SCENES: SceneMeta[] = [
  {
    id: 'sakura-dusk',
    name: 'Sakura Dusk',
    subtitle: 'Mount Fuji, shrine torii & drifting blossoms',
    category: 'anime',
    accent: '#f48fb1',
    previewGradient: 'linear-gradient(180deg, #121024 0%, #3b2042 42%, #8e3b5c 72%, #1b1124 100%)',
    previewAscii: ['  ✦   *   .  ', '    /\\   *   ', '  ═╦══╦═  ,  ', ' ~~≈~~≈~~≈~~ '],
    palette: [
      '#0b0814', // 0: bg void
      '#161126', // 1: upper dusk indigo
      '#251938', // 2: mid twilight plum
      '#3e2249', // 3: violet dusk
      '#612c56', // 4: deep rose horizon
      '#8c3c5f', // 5: warm crimson cloud
      '#bd5a6d', // 6: sunset peach-rose
      '#e5897d', // 7: sunset coral glow
      '#f6be9a', // 8: warm horizon gold
      '#120d1d', // 9: mountain silhouette
      '#211630', // 10: torii / distant hill
      '#f8a5c2', // 11: sakura petal bright
      '#f36896', // 12: sakura petal vivid
      '#ffe3ec', // 13: snow cap / bright petal
      '#ffd180', // 14: shrine lantern glow
      '#7986cb', // 15: cool twilight water
    ],
  },
  {
    id: 'midnight-express',
    name: 'Midnight Express',
    subtitle: 'Coastal viaduct night train under crescent moon',
    category: 'anime',
    accent: '#fbbf24',
    previewGradient: 'linear-gradient(180deg, #050a18 0%, #0d1d3a 55%, #162e52 75%, #071022 100%)',
    previewAscii: [' ☾  ·   ✦  · ', ' ──═▓═▓═▓═── ', '  |  |  |  | ', ' ~ ≈ ~ ≈ ~ ≈ '],
    palette: [
      '#050811', // 0: night sky bg
      '#091124', // 1: deep indigo sky
      '#101e3a', // 2: horizon navy
      '#182d52', // 3: mist navy
      '#24406e', // 4: moonlight haze
      '#4a6b99', // 5: soft cloud / moon halo
      '#8fb2d9', // 6: bright cloud edge
      '#e6f0ff', // 7: crescent moon / star
      '#080e1c', // 8: coastal mountain silhouette
      '#131b2e', // 9: viaduct bridge steel
      '#2a3652', // 10: train chassis
      '#f59e0b', // 11: warm train window amber
      '#fde68a', // 12: bright train light core
      '#38bdf8', // 13: distant town cyan light
      '#1b3459', // 14: calm sea base
      '#60a5fa', // 15: moonlight water shimmer
    ],
  },
  {
    id: 'neon-rain',
    name: 'Shibuya Rain',
    subtitle: 'Late-night skyline, falling rain & glowing windows',
    category: 'anime',
    accent: '#38bdf8',
    previewGradient: 'linear-gradient(180deg, #060913 0%, #0f1b2e 55%, #152b3c 80%, #070b14 100%)',
    previewAscii: [' /  /  /  /  ', ' ▐▓▌ / ▐▒▌ / ', ' ▐░▌/  ▐▓▌/  ', ' ~~○~~~○~~~~ '],
    palette: [
      '#05070c', // 0: night void
      '#0b111e', // 1: overcast night cloud
      '#131e30', // 2: rainy haze
      '#1c2c42', // 3: distant tower silhouette
      '#0e1624', // 4: midground building
      '#080c14', // 5: foreground building
      '#38bdf8', // 6: cyan neon sign
      '#7dd3fc', // 7: raindrop highlight
      '#3b82f6', // 8: soft rain streak
      '#f472b6', // 9: magenta accent sign
      '#fbbf24', // 10: warm apartment window
      '#fde68a', // 11: bright apartment window
      '#22d3ee', // 12: puddle cyan reflection
      '#e2e8f0', // 13: splash crest
      '#1e293b', // 14: rooftop silhouette
      '#94a3b8', // 15: gentle rain streak
    ],
  },
  {
    id: 'karesansui-waves',
    name: 'Karesansui Waves',
    subtitle: 'Minimalist dawn sun over meditative ocean swells',
    category: 'minimal',
    accent: '#e2e8f0',
    previewGradient: 'linear-gradient(180deg, #0b0d12 0%, #1d222e 50%, #2d3340 72%, #0e1118 100%)',
    previewAscii: ['     (○)     ', ' ─────────── ', '  ~~≈~~~≈~~  ', ' ~~~≈~~~≈~~~ '],
    palette: [
      '#08090c', // 0: deep slate bg
      '#12151c', // 1: upper sky
      '#1c212b', // 2: mid sky
      '#29303d', // 3: horizon mist
      '#3e4756', // 4: pale cloud band
      '#647082', // 5: ocean trough
      '#8a96a8', // 6: ocean slope
      '#b4bfcf', // 7: wave ridge
      '#dce3ed', // 8: sea foam crest
      '#f8fafc', // 9: sun core / bright foam
      '#e2c29d', // 10: subtle dawn warmth
      '#f3dfc1', // 11: sun halo
      '#475569', // 12: distant swell
      '#94a3b8', // 13: gull / shimmer
      '#cbd5e1', // 14: sun reflection path
      '#ffffff', // 15: peak highlight
    ],
  },
  {
    id: 'alpine-fog',
    name: 'Alpine Fog',
    subtitle: 'Nordic layered ridges, drifting mist & quiet snow',
    category: 'minimal',
    accent: '#94a3b8',
    previewGradient: 'linear-gradient(180deg, #080c12 0%, #15202e 48%, #243447 76%, #0c121a 100%)',
    previewAscii: ['  *   ·   *  ', '   /\\    /\\  ', ' ░░░▒░░░▒░░░ ', '  /  \\  /  \\ '],
    palette: [
      '#070a0f', // 0: twilight sky bg
      '#0e1520', // 1: upper alpine sky
      '#172233', // 2: horizon cold blue
      '#24344a', // 3: far mountain
      '#344963', // 4: far fog bank
      '#4c6582', // 5: mid fog bank
      '#6b86a3', // 6: bright mist
      '#93aec9', // 7: pale frost mist
      '#1a2536', // 8: mid mountain ridge
      '#101824', // 9: near mountain ridge
      '#0a0f17', // 10: foreground ridge
      '#cbd5e1', // 11: snow rim light
      '#e2e8f0', // 12: snowfall flake
      '#f8fafc', // 13: bright snow / peak
      '#64748b', // 14: pine silhouette
      '#38bdf8', // 15: subtle aurora whisper
    ],
  },
  {
    id: 'dune-wind',
    name: 'Dune Wind',
    subtitle: 'Minimalist nocturnal desert ridges & drifting sand',
    category: 'minimal',
    accent: '#d9a46c',
    previewGradient: 'linear-gradient(180deg, #09080c 0%, #1d1720 48%, #4d3528 76%, #17100c 100%)',
    previewAscii: [' ·  ✦     ·  ', '      ~~     ', '  ___/  \\__  ', ' /         \\ '],
    palette: [
      '#08070a', // 0: desert night sky
      '#120f17', // 1: deep zenith
      '#1f1924', // 2: horizon indigo-umber
      '#33262c', // 3: warm twilight horizon
      '#543b32', // 4: distant dune shadow
      '#78533f', // 5: distant dune ridge
      '#9e6e4c', // 6: midground dune lit
      '#c48f62', // 7: sand crest highlight
      '#e2b588', // 8: bright windblown sand
      '#f5dcc0', // 9: shooting star / peak sand
      '#291c17', // 10: foreground dune shadow
      '#3d2920', // 11: foreground dune slope
      '#634433', // 12: foreground dune rim
      '#a8a29e', // 13: quiet star
      '#fef3c7', // 14: bright star
      '#d6d3d1', // 15: crescent shimmer
    ],
  },
];

export const SCENE_MAP: Record<BuiltInSceneId, SceneMeta> = BUILTIN_SCENES.reduce(
  (acc, scene) => {
    acc[scene.id] = scene;
    return acc;
  },
  {} as Record<BuiltInSceneId, SceneMeta>,
);

/** Deterministic fast hash in [0, 1) */
function hash2d(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 1D value noise for mountains & clouds */
function noise1d(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash2d(i, 17);
  const b = hash2d(i + 1, 17);
  return a + (b - a) * u;
}

function fbm1d(x: number): number {
  return noise1d(x) * 0.55 + noise1d(x * 2.13 + 7.1) * 0.3 + noise1d(x * 4.3 + 19.3) * 0.15;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export interface SceneRenderContext {
  cols: number;
  rows: number;
  time: number; // seconds
  px: number; // mouse parallax -1..1
  py: number; // mouse parallax -1..1
  glyphs: Uint8Array;
  colors: Uint8Array;
}

/**
 * 1. SAKURA DUSK (Anime)
 * Twilight sunset gradient, drifting cumulus clouds, Mount Fuji with snowcap,
 * silhouettes of shoreline shrine & Torii gate, shimmering lake reflection,
 * and floating cherry blossom petals riding soft sinusoidal wind currents.
 */
function renderSakuraDusk(ctx: SceneRenderContext): void {
  const { cols, rows, time, px, py, glyphs, colors } = ctx;
  const horizonRow = Math.floor(rows * 0.64 + py * 1.5);
  const fujiCenter = cols * 0.36 - px * 3.5;
  const fujiHalfWidth = cols * 0.27;
  const fujiPeakHeight = rows * 0.36;

  // Torii gate position on right shoreline
  const toriiCenter = Math.floor(cols * 0.74 - px * 5.0);
  const toriiWidth = Math.max(8, Math.floor(cols * 0.085));
  const toriiHeight = Math.max(6, Math.floor(rows * 0.17));
  const toriiBase = horizonRow;

  for (let y = 0; y < rows; y++) {
    const rowOffset = y * cols;
    const ny = y / rows;

    for (let x = 0; x < cols; x++) {
      const idx = rowOffset + x;
      const nx = x / cols;

      if (y < horizonRow) {
        // --- SKY ---
        const skyT = y / Math.max(1, horizonRow);
        let g = 0;
        let c = 1;

        // Subtle horizon sunset gradient band
        if (skyT < 0.22) {
          c = 1;
          g = 0;
        } else if (skyT < 0.42) {
          c = 2;
          g = (x + y) % 4 === 0 ? 1 : 0;
        } else if (skyT < 0.6) {
          c = 3;
          g = (x + y) % 3 === 0 ? 1 : 0;
        } else if (skyT < 0.74) {
          c = 4;
          g = 1;
        } else if (skyT < 0.85) {
          c = 5;
          g = 2;
        } else if (skyT < 0.94) {
          c = 6;
          g = 2;
        } else {
          c = 7;
          g = 3;
        }

        // Upper dusk stars
        if (skyT < 0.38) {
          const s = hash2d(x, y);
          if (s > 0.992) {
            const twinkle = Math.sin(time * 2.2 + s * 80);
            g = twinkle > 0.3 ? GLYPH_SPECIAL.STAR : GLYPH_SPECIAL.DOT;
            c = twinkle > 0.3 ? 13 : 8;
          }
        }

        // Drifting anime cumulus clouds
        const cloudX = nx * 4.5 + time * 0.018 - px * 0.08;
        const cloudWave =
          Math.sin(cloudX * 2.2 + ny * 3.0) * 0.5 +
          Math.cos(cloudX * 4.8 - ny * 2.0 + time * 0.08) * 0.5;
        if (skyT > 0.26 && skyT < 0.76 && cloudWave > 0.52) {
          const density = clamp((cloudWave - 0.52) / 0.48, 0, 1);
          g = clamp(Math.floor(density * 6) + 2, 2, 7);
          c = skyT > 0.54 ? (density > 0.55 ? 8 : 7) : density > 0.55 ? 6 : 5;
        }

        // Mount Fuji silhouette
        const dxFuji = Math.abs(x - fujiCenter) / Math.max(1, fujiHalfWidth);
        if (dxFuji < 1.15) {
          // Graceful concave volcanic slope + flat caldera peak
          const slope = Math.exp(-dxFuji * dxFuji * 2.65);
          const calderaDip = dxFuji < 0.11 ? (0.11 - dxFuji) * 0.25 : 0;
          const mHeight = (slope - calderaDip) * fujiPeakHeight;
          const mTop = horizonRow - mHeight;
          if (y >= mTop) {
            const distFromTop = (y - mTop) / Math.max(1, fujiPeakHeight);
            const snowNoise = Math.sin(x * 0.45) * 0.035;
            if (distFromTop < 0.24 + snowNoise) {
              // Illuminated pink-white snow cap
              g = x > fujiCenter ? 7 : 9;
              c = x > fujiCenter ? 11 : 13;
            } else {
              // Deep purple-indigo volcanic body
              g = distFromTop < 0.5 ? 6 : 8;
              c = 9;
            }
          }
        }

        // Distant shoreline hills
        const hillH =
          (Math.sin(nx * 9.5 + 1.2 - px * 0.15) * 0.5 +
            Math.cos(nx * 18.0 - 0.4) * 0.25 +
            0.75) *
          rows *
          0.065;
        if (y >= horizonRow - hillH) {
          g = 7;
          c = 10;
        }

        // Torii Gate silhouette on right shoreline
        const tx = x - toriiCenter;
        const ty = y - (toriiBase - toriiHeight);
        if (ty >= 0 && ty <= toriiHeight && Math.abs(tx) <= toriiWidth) {
          const pillarOffset = Math.floor(toriiWidth * 0.58);
          const isTopKasagi = ty === 0 || (ty === 1 && Math.abs(tx) <= toriiWidth - 1);
          const isNuki = ty === Math.max(2, Math.floor(toriiHeight * 0.28)) && Math.abs(tx) <= toriiWidth - 2;
          const isPillar =
            ty >= 1 &&
            (Math.abs(Math.abs(tx) - pillarOffset) <= 0.6);
          const isCenterStrut = ty >= 1 && ty <= Math.floor(toriiHeight * 0.28) && tx === 0;

          if (isTopKasagi) {
            g = GLYPH_SPECIAL.DOUBLE_LINE;
            c = 10;
          } else if (isNuki) {
            g = GLYPH_SPECIAL.LINE;
            c = 10;
          } else if (isPillar || isCenterStrut) {
            g = GLYPH_SPECIAL.PIPE;
            c = 10;
          }

          // Warm hanging lantern glowing under the torii
          if (tx === 0 && ty === Math.floor(toriiHeight * 0.42)) {
            const flicker = Math.sin(time * 5.0) * 0.5 + 0.5;
            g = GLYPH_SPECIAL.ORB;
            c = flicker > 0.25 ? 14 : 8;
          }
        }

        glyphs[idx] = g;
        colors[idx] = c;
      } else {
        // --- SHIMMERING LAKE REFLECTION ---
        const waterT = (y - horizonRow) / Math.max(1, rows - horizonRow);
        const ripple =
          Math.sin(y * 0.9 - time * 2.4 + Math.sin(x * 0.14 + time * 0.7) * 2.2) * 0.5 + 0.5;
        const sunPath = Math.exp(-Math.pow((nx - 0.52) * 4.2, 2));
        const lanternPath = Math.exp(-Math.pow((x - toriiCenter) * 0.28, 2));

        let g = ripple > 0.58 ? GLYPH_SPECIAL.TILDE : waterT > 0.5 ? 1 : 2;
        let c = waterT < 0.25 ? 5 : waterT < 0.55 ? 3 : 15;

        if (sunPath > 0.35 && ripple > 0.42) {
          g = ripple > 0.78 ? GLYPH_SPECIAL.WAVE : GLYPH_SPECIAL.TILDE;
          c = ripple > 0.75 ? 8 : 7;
        } else if (lanternPath > 0.45 && waterT < 0.65 && ripple > 0.45) {
          g = GLYPH_SPECIAL.TILDE;
          c = 14;
        } else if (y === horizonRow) {
          g = GLYPH_SPECIAL.LINE;
          c = 7;
        }

        glyphs[idx] = g;
        colors[idx] = c;
      }
    }
  }

  // --- FLOATING SAKURA PETALS (Foreground & Midground layers) ---
  const petalCount = Math.min(72, Math.floor((cols * rows) / 68));
  for (let i = 0; i < petalCount; i++) {
    const seed = hash2d(i * 13 + 7, 91);
    const speedX = 0.055 + seed * 0.085;
    const speedY = 0.032 + hash2d(i, 33) * 0.045;
    const phase = seed * 62.8;

    const u = ((seed * 1.7 + time * speedX + Math.sin(time * 0.9 + phase) * 0.03) % 1 + 1) % 1;
    const v =
      ((hash2d(i, 59) + time * speedY + Math.cos(time * 1.4 + phase) * 0.018) % 1 + 1) % 1;

    const x = Math.floor(u * cols);
    const y = Math.floor(v * rows);
    if (x >= 0 && x < cols && y >= 0 && y < rows) {
      const idx = y * cols + x;
      const flutter = Math.sin(time * 4.5 + phase);
      glyphs[idx] =
        flutter > 0.35
          ? GLYPH_SPECIAL.PETAL
          : flutter > -0.35
          ? GLYPH_SPECIAL.COMMA
          : GLYPH_SPECIAL.DOT;
      colors[idx] = i % 3 === 0 ? 13 : i % 2 === 0 ? 11 : 12;
    }
  }
}

/**
 * 2. MIDNIGHT EXPRESS (Anime)
 * Studio-inspired coastal railway across calm moonlit ocean.
 * Glowing crescent moon, twinkling night stars, distant coastal village lights,
 * elevated viaduct bridge, and a luminous amber train gliding smoothly across the sea.
 */
function renderMidnightExpress(ctx: SceneRenderContext): void {
  const { cols, rows, time, px, py, glyphs, colors } = ctx;
  const horizonRow = Math.floor(rows * 0.62 + py * 1.2);
  const viaductRow = Math.floor(rows * 0.66 + py * 1.8);
  const moonX = Math.floor(cols * 0.78 - px * 2.5);
  const moonY = Math.floor(rows * 0.2 - py * 1.5);
  const moonR = Math.max(2.6, Math.min(rows * 0.11, 5.2));

  // Train animation cycle across the screen
  const trainLength = Math.max(24, Math.floor(cols * 0.36));
  const cycleSpan = cols + trainLength + 28;
  const trainHead = ((time * 24) % cycleSpan) - 10;
  const trainTail = trainHead - trainLength;

  for (let y = 0; y < rows; y++) {
    const rowOffset = y * cols;
    const ny = y / rows;

    for (let x = 0; x < cols; x++) {
      const idx = rowOffset + x;
      const nx = x / cols;

      if (y < horizonRow) {
        // --- NIGHT SKY ---
        const skyT = y / Math.max(1, horizonRow);
        let g = 0;
        let c = skyT < 0.45 ? 1 : skyT < 0.78 ? 2 : 3;

        // Stars
        const s = hash2d(x, y);
        if (s > 0.986 && skyT < 0.85) {
          const tw = Math.sin(time * 2.6 + s * 120);
          g = tw > 0.45 ? GLYPH_SPECIAL.STAR : GLYPH_SPECIAL.DOT;
          c = tw > 0.2 ? 7 : 6;
        }

        // Subtle drifting night clouds
        const cloudV =
          Math.sin(nx * 5.0 + time * 0.025 + ny * 2.2) *
          Math.cos(nx * 3.1 - time * 0.015 + 1.1);
        if (skyT > 0.32 && skyT < 0.85 && cloudV > 0.46) {
          g = cloudV > 0.66 ? 3 : 2;
          c = cloudV > 0.66 ? 5 : 4;
        }

        // Crescent moon (aspect-corrected)
        const mdx = (x - moonX) * 0.55;
        const mdy = y - moonY;
        const dist = Math.hypot(mdx, mdy);
        const shadowDist = Math.hypot(mdx - moonR * 0.42, mdy + moonR * 0.18);
        if (dist < moonR && shadowDist > moonR * 0.82) {
          g = dist < moonR * 0.72 ? 9 : 6;
          c = 7;
        } else if (dist < moonR * 1.75 && dist >= moonR) {
          if ((x + y) % 2 === 0) {
            g = GLYPH_SPECIAL.DOT;
            c = 5;
          }
        }

        // Distant coastal headland silhouette & tiny town lights
        const headland =
          fbm1d(nx * 5.2 - px * 0.08) * rows * 0.16 +
          (nx < 0.38 ? (0.38 - nx) * rows * 0.24 : 0);
        if (y >= horizonRow - headland) {
          g = 7;
          c = 8;
          // Sparkling distant town windows along the coastline base
          if (y >= horizonRow - 3 && y < horizonRow && hash2d(x, y + 77) > 0.84) {
            const blink = Math.sin(time * 1.4 + x * 0.7) > -0.6;
            if (blink) {
              g = GLYPH_SPECIAL.DOT;
              c = x % 3 === 0 ? 13 : 11;
            }
          }
        }

        glyphs[idx] = g;
        colors[idx] = c;
      } else {
        // --- MOONLIT OCEAN ---
        const waterT = (y - horizonRow) / Math.max(1, rows - horizonRow);
        const wave = Math.sin(y * 1.15 - time * 1.8 + Math.sin(x * 0.12 + time * 0.4) * 2.0);
        const moonReflect = Math.exp(-Math.pow((x - moonX) / (cols * 0.08 + waterT * 10), 2));

        // Warm glowing reflection directly beneath the passing train
        const underTrain = x >= trainTail && x <= trainHead;
        const trainGlow =
          underTrain && y > viaductRow && y < viaductRow + Math.floor(rows * 0.22);

        let g = wave > 0.35 ? GLYPH_SPECIAL.TILDE : (x + y) % 3 === 0 ? 1 : 0;
        let c = 14;

        if (moonReflect > 0.38 && wave > -0.15) {
          g = wave > 0.48 ? GLYPH_SPECIAL.WAVE : GLYPH_SPECIAL.TILDE;
          c = moonReflect > 0.72 ? 7 : 15;
        }

        if (trainGlow) {
          const fade = 1 - (y - viaductRow) / Math.max(1, rows * 0.22);
          const windowCell = ((Math.floor(x - trainTail) % 6) + 6) % 6;
          if (windowCell >= 1 && windowCell <= 3 && wave > -0.35 * fade) {
            g = fade > 0.5 ? GLYPH_SPECIAL.TILDE : GLYPH_SPECIAL.DOT;
            c = fade > 0.55 ? 11 : 12;
          }
        }

        glyphs[idx] = g;
        colors[idx] = c;
      }

      // --- VIADUCT BRIDGE & PILLARS ---
      if (y === viaductRow) {
        glyphs[idx] = GLYPH_SPECIAL.LINE;
        colors[idx] = 9;
      } else if (y === viaductRow + 1) {
        glyphs[idx] = x % 2 === 0 ? GLYPH_SPECIAL.DOUBLE_LINE : GLYPH_SPECIAL.LINE;
        colors[idx] = 9;
      } else if (y > viaductRow + 1) {
        // Repeating arched bridge pillars dipping into the sea
        const pillarSpacing = Math.max(10, Math.floor(cols * 0.11));
        const pxShift = Math.floor(px * 4);
        const mod = ((x + pxShift) % pillarSpacing + pillarSpacing) % pillarSpacing;
        if (mod === 0 || mod === 1) {
          glyphs[idx] = GLYPH_SPECIAL.PIPE;
          colors[idx] = 9;
        }
      }

      // --- CATENARY OVERHEAD POLES ---
      const poleSpacing = Math.max(16, Math.floor(cols * 0.17));
      const poleMod = ((x + Math.floor(px * 4)) % poleSpacing + poleSpacing) % poleSpacing;
      if (y >= viaductRow - 5 && y < viaductRow && poleMod === 0) {
        glyphs[idx] = GLYPH_SPECIAL.PIPE;
        colors[idx] = 9;
      } else if (y === viaductRow - 5 && (x + Math.floor(px * 4)) % 2 === 0) {
        glyphs[idx] = GLYPH_SPECIAL.LINE;
        colors[idx] = 4;
      }

      // --- GLOWING MIDNIGHT EXPRESS TRAIN ---
      if (x >= trainTail && x <= trainHead && y >= viaductRow - 3 && y <= viaductRow - 1) {
        const relX = Math.floor(x - trainTail);
        const isCarGap = relX > 0 && relX < trainLength - 1 && relX % 12 === 0;

        if (!isCarGap) {
          if (y === viaductRow - 3) {
            // Train roof
            glyphs[idx] = GLYPH_SPECIAL.LINE;
            colors[idx] = 10;
          } else if (y === viaductRow - 2) {
            // Warm glowing passenger windows
            const winPos = relX % 6;
            if (relX >= trainLength - 2) {
              // Headlight front cab
              glyphs[idx] = GLYPH_SPECIAL.BLOCK;
              colors[idx] = 12;
            } else if (winPos >= 1 && winPos <= 3) {
              glyphs[idx] = GLYPH_SPECIAL.DOUBLE_LINE;
              colors[idx] = winPos === 2 ? 12 : 11;
            } else {
              glyphs[idx] = 8;
              colors[idx] = 10;
            }
          } else if (y === viaductRow - 1) {
            // Lower body / bogie
            glyphs[idx] = relX % 4 === 0 ? 6 : 8;
            colors[idx] = 10;
          }
        }
      }

      // Soft headlight beam ahead of the train
      if (
        y >= viaductRow - 2 &&
        y <= viaductRow - 1 &&
        x > trainHead &&
        x < trainHead + 11
      ) {
        const beamFade = 1 - (x - trainHead) / 11;
        if (beamFade > 0.25) {
          glyphs[idx] = beamFade > 0.6 ? GLYPH_SPECIAL.LINE : GLYPH_SPECIAL.DOT;
          colors[idx] = beamFade > 0.55 ? 12 : 11;
        }
      }
    }
  }
}

/**
 * 3. SHIBUYA RAIN (Anime)
 * Layered urban Tokyo silhouette at night, warm lit apartment windows,
 * neon cyan/rose vertical signage, diagonal falling rain, and wet street splash ripples.
 */
function renderNeonRain(ctx: SceneRenderContext): void {
  const { cols, rows, time, px, py, glyphs, colors } = ctx;
  const streetRow = Math.floor(rows * 0.84 + py * 1.0);
  const shiftBack = Math.floor(px * 2.5);
  const shiftFront = Math.floor(px * 5.0);

  for (let y = 0; y < rows; y++) {
    const rowOffset = y * cols;

    for (let x = 0; x < cols; x++) {
      const idx = rowOffset + x;

      if (y < streetRow) {
        // Night overcast rain sky
        const skyT = y / Math.max(1, streetRow);
        let g = 0;
        let c = skyT < 0.4 ? 1 : 2;

        // Back layer skyscrapers
        const bx = x + shiftBack;
        const backBlock = Math.floor(bx / 7);
        const backH = Math.floor(rows * (0.28 + hash2d(backBlock, 11) * 0.36));
        const backTop = streetRow - backH;
        if (y >= backTop) {
          g = 5;
          c = 3;
          // Sparse distant windows
          const lx = ((bx % 7) + 7) % 7;
          if (lx > 0 && lx < 6 && y > backTop + 1 && (y - backTop) % 2 === 0) {
            const winHash = hash2d(bx, y);
            if (winHash > 0.82) {
              g = GLYPH_SPECIAL.DOT;
              c = winHash > 0.93 ? 10 : 6;
            }
          }
        }

        // Front layer detailed buildings
        const fx = x + shiftFront;
        const frontBlock = Math.floor(fx / 11);
        const hasBuilding = hash2d(frontBlock, 43) > 0.22;
        if (hasBuilding) {
          const frontH = Math.floor(rows * (0.22 + hash2d(frontBlock, 29) * 0.44));
          const frontTop = streetRow - frontH;
          const lx = ((fx % 11) + 11) % 11;

          // Rooftop antenna
          if (lx === 5 && y >= frontTop - 4 && y < frontTop) {
            g = y === frontTop - 4 ? GLYPH_SPECIAL.ORB : GLYPH_SPECIAL.PIPE;
            c = y === frontTop - 4 ? (Math.sin(time * 2.5 + frontBlock) > 0 ? 9 : 4) : 14;
          } else if (y >= frontTop && lx > 0 && lx < 10) {
            g = 7;
            c = frontBlock % 2 === 0 ? 4 : 5;

            // Vertical neon kanji-style sign strip on edge of select buildings
            const hasNeon = hash2d(frontBlock, 88) > 0.56;
            if (hasNeon && lx === 2 && y > frontTop + 2 && y < frontTop + 11) {
              const pulse = Math.sin(time * 3.0 + frontBlock * 2.1) > -0.82;
              if (pulse) {
                g = GLYPH_SPECIAL.BLOCK;
                c = frontBlock % 3 === 0 ? 9 : 6;
              }
            } else if (lx >= 3 && lx <= 8 && lx % 2 === 1 && (y - frontTop) % 2 === 1) {
              // Cozy lit apartment windows
              const w = hash2d(frontBlock * 19 + lx, y);
              if (w > 0.68) {
                g = GLYPH_SPECIAL.DOUBLE_LINE;
                c = w > 0.88 ? 11 : w > 0.78 ? 10 : 6;
              }
            }
          }
        }

        glyphs[idx] = g;
        colors[idx] = c;
      } else {
        // --- WET STREET REFLECTIONS & PUDDLE RIPPLES ---
        const streetT = (y - streetRow) / Math.max(1, rows - streetRow);
        const fx = x + shiftFront;
        const frontBlock = Math.floor(fx / 11);
        const hasNeon = hash2d(frontBlock, 88) > 0.56;
        const lx = ((fx % 11) + 11) % 11;
        const shimmer = Math.sin(y * 2.0 - time * 5.0 + x * 0.4);

        let g = y === streetRow ? GLYPH_SPECIAL.LINE : shimmer > 0.45 ? GLYPH_SPECIAL.TILDE : 1;
        let c = y === streetRow ? 14 : 2;

        if (hasNeon && lx >= 1 && lx <= 3 && shimmer > -0.3) {
          g = shimmer > 0.35 ? GLYPH_SPECIAL.WAVE : GLYPH_SPECIAL.TILDE;
          c = frontBlock % 3 === 0 ? 9 : 12;
        } else if (streetT > 0.25) {
          // Animated raindrop puddle rings
          const ringSeed = hash2d(Math.floor(x / 6), Math.floor(y / 2));
          const ringPhase = (time * 1.8 + ringSeed * 9.0) % 1.0;
          if (ringSeed > 0.72 && ringPhase < 0.38) {
            const centerX = Math.floor(x / 6) * 6 + 3;
            const dist = Math.abs(x - centerX);
            const targetR = ringPhase * 6;
            if (Math.abs(dist - targetR) < 0.75) {
              g = ringPhase < 0.14 ? GLYPH_SPECIAL.ORB : GLYPH_SPECIAL.TILDE;
              c = 13;
            }
          }
        }

        glyphs[idx] = g;
        colors[idx] = c;
      }
    }
  }

  // --- DIAGONAL FALLING RAIN LAYERS (Fast sparse stamp) ---
  const dropCount = Math.min(180, Math.floor((cols * rows) / 28));
  for (let i = 0; i < dropCount; i++) {
    const seedX = hash2d(i, 7);
    const seedY = hash2d(i, 23);
    const fast = i % 3 === 0;
    const speed = fast ? 1.55 : 0.95;

    const v = ((seedY + time * speed) % 1 + 1) % 1;
    const u = ((seedX - v * 0.16) % 1 + 1) % 1;

    const x = Math.floor(u * cols);
    const y = Math.floor(v * streetRow);

    if (x >= 0 && x < cols && y >= 0 && y < streetRow) {
      const idx = y * cols + x;
      glyphs[idx] = fast ? GLYPH_SPECIAL.SLASH : GLYPH_SPECIAL.COMMA;
      colors[idx] = fast ? 7 : i % 2 === 0 ? 8 : 15;
    }
  }
}

/**
 * 4. KARESANSUI WAVES (Minimalist)
 * Luminous minimalist rising sun on a tranquil horizon,
 * flowing multi-frequency ocean wave contours in soft monochrome & pearl tones,
 * and distant gliding birds.
 */
function renderKaresansuiWaves(ctx: SceneRenderContext): void {
  const { cols, rows, time, px, py, glyphs, colors } = ctx;
  const horizonRow = Math.floor(rows * 0.44 + py * 1.4);
  const sunX = cols * 0.5 - px * 3.0;
  const sunY = horizonRow - rows * 0.11;
  const sunR = Math.max(3.4, Math.min(rows * 0.16, 7.2));

  for (let y = 0; y < rows; y++) {
    const rowOffset = y * cols;
    const ny = y / rows;

    for (let x = 0; x < cols; x++) {
      const idx = rowOffset + x;
      const nx = x / cols;

      if (y < horizonRow) {
        const skyT = y / Math.max(1, horizonRow);
        const sdx = (x - sunX) * 0.52;
        const sdy = y - sunY;
        const dist = Math.hypot(sdx, sdy);

        let g = 0;
        let c = skyT < 0.4 ? 1 : skyT < 0.75 ? 2 : 3;

        if (dist < sunR) {
          // Crisp minimalist dawn sun disc
          const rim = dist / sunR;
          g = rim < 0.65 ? 10 : rim < 0.88 ? 7 : 4;
          c = rim < 0.7 ? 9 : 11;
        } else if (dist < sunR * 2.2) {
          // Soft concentric atmospheric halo
          const halo = 1 - (dist - sunR) / (sunR * 1.2);
          if (halo > 0.25 && (x + y) % 2 === 0) {
            g = halo > 0.6 ? 2 : GLYPH_SPECIAL.DOT;
            c = halo > 0.55 ? 10 : 4;
          }
        } else if (skyT > 0.68) {
          // Delicate horizon mist bands
          const mist = Math.sin(nx * 6.0 + time * 0.15) * 0.5 + 0.5;
          if (mist > 0.45) {
            g = 1;
            c = 4;
          }
        }

        glyphs[idx] = g;
        colors[idx] = c;
      } else if (y === horizonRow) {
        const sunGlow = Math.exp(-Math.pow((x - sunX) / (cols * 0.16), 2));
        glyphs[idx] = GLYPH_SPECIAL.LINE;
        colors[idx] = sunGlow > 0.45 ? 11 : 4;
      } else {
        // --- MEDITATIVE OCEAN SWELLS ---
        const depth = (y - horizonRow) / Math.max(1, rows - horizonRow);
        const perspective = 0.45 + depth * 1.8;

        const w1 = Math.sin(nx * 10.5 * perspective + time * 1.15 - depth * 6.5);
        const w2 = Math.sin(nx * 17.0 - time * 0.82 + depth * 9.0) * 0.5;
        const w3 = Math.cos(nx * 5.2 + time * 0.55 - depth * 3.5) * 0.45;
        const swell = (w1 + w2 + w3) / 1.95; // ~ -1..1

        const sunPath = Math.exp(-Math.pow((x - sunX) / (cols * (0.07 + depth * 0.12)), 2));

        let g = 0;
        let c = 5;

        if (swell > 0.62) {
          g = GLYPH_SPECIAL.WAVE;
          c = sunPath > 0.45 ? 15 : 8;
        } else if (swell > 0.28) {
          g = GLYPH_SPECIAL.TILDE;
          c = sunPath > 0.4 ? 14 : 7;
        } else if (swell > -0.1) {
          g = 2;
          c = sunPath > 0.5 ? 10 : 6;
        } else if (swell > -0.5) {
          g = 1;
          c = 12;
        } else {
          g = 0;
          c = 1;
        }

        glyphs[idx] = g;
        colors[idx] = c;
      }
    }
  }

  // Two tiny minimalist gliding sea birds in the upper left/right sky
  for (let b = 0; b < 3; b++) {
    const bx = Math.floor((((0.18 + b * 0.08 + time * 0.022) % 1.1) - 0.05) * cols);
    const by = Math.floor(
      (0.18 + b * 0.045 + Math.sin(time * 2.1 + b * 1.9) * 0.015) * rows,
    );
    if (bx >= 1 && bx < cols - 1 && by >= 1 && by < horizonRow - 2) {
      const wingUp = Math.sin(time * 4.2 + b * 2.1) > 0;
      const idx = by * cols + bx;
      glyphs[idx] = wingUp ? GLYPH_SPECIAL.TILDE : GLYPH_SPECIAL.LINE;
      colors[idx] = 13;
    }
  }
}

/**
 * 5. ALPINE FOG (Minimalist)
 * Multi-layered Nordic mountain silhouettes bathed in slowly drifting volumetric mist
 * and quiet falling winter snow.
 */
function renderAlpineFog(ctx: SceneRenderContext): void {
  const { cols, rows, time, px, py, glyphs, colors } = ctx;

  // Precompute 3 parallax ridge profiles per column (zero allocations — inline compute)
  for (let x = 0; x < cols; x++) {
    const nx = x / cols;

    // Far peak ridge
    const hFar =
      rows *
      (0.38 +
        Math.sin(nx * 5.4 + 0.6 - px * 0.06) * 0.1 +
        fbm1d(nx * 6.5 + 1.2 - px * 0.06) * 0.16);
    const topFar = Math.floor(hFar + py * 0.8);

    // Mid ridge
    const hMid =
      rows *
      (0.55 +
        Math.cos(nx * 7.2 - 0.8 - px * 0.14) * 0.08 +
        fbm1d(nx * 9.0 + 14.0 - px * 0.14) * 0.14);
    const topMid = Math.floor(hMid + py * 1.5);

    // Foreground ridge
    const hNear =
      rows *
      (0.73 +
        Math.sin(nx * 4.5 + 2.3 - px * 0.24) * 0.06 +
        fbm1d(nx * 11.5 + 31.0 - px * 0.24) * 0.1);
    const topNear = Math.floor(hNear + py * 2.2);

    // Drifting fog waves
    const fog1 = Math.sin(nx * 3.8 + time * 0.14) * 0.5 + 0.5;
    const fog2 = Math.cos(nx * 5.1 - time * 0.19 + 1.4) * 0.5 + 0.5;

    for (let y = 0; y < rows; y++) {
      const idx = y * cols + x;
      const ny = y / rows;

      let g = 0;
      let c = ny < 0.25 ? 1 : 2;

      // Subtle northern twilight aurora shimmer in upper sky
      if (y < topFar) {
        const aurora =
          Math.sin(nx * 4.2 + time * 0.28 + ny * 3.0) *
          Math.cos(nx * 2.4 - time * 0.18);
        if (ny > 0.06 && ny < 0.36 && aurora > 0.62) {
          g = aurora > 0.78 ? 2 : GLYPH_SPECIAL.DOT;
          c = aurora > 0.82 ? 15 : 4;
        }
      }

      // Layer 1: Far mountain
      if (y >= topFar && y < topMid) {
        const dist = y - topFar;
        if (dist === 0) {
          g = 4;
          c = 11;
        } else {
          // Volumetric fog rising from the valley between far and mid ridges
          const valleyFog = clamp((y - topFar) / Math.max(1, topMid - topFar), 0, 1);
          const fogStrength = valleyFog * (0.55 + fog1 * 0.45);
          if (fogStrength > 0.58) {
            g = fogStrength > 0.8 ? 4 : 3;
            c = fogStrength > 0.8 ? 7 : 6;
          } else {
            g = 5;
            c = 3;
          }
        }
      }

      // Layer 2: Mid mountain
      if (y >= topMid && y < topNear) {
        const dist = y - topMid;
        if (dist === 0) {
          g = 5;
          c = 7;
        } else {
          const valleyFog = clamp((y - topMid) / Math.max(1, topNear - topMid), 0, 1);
          const fogStrength = valleyFog * (0.5 + fog2 * 0.5);
          if (fogStrength > 0.62) {
            g = fogStrength > 0.82 ? 4 : 2;
            c = fogStrength > 0.82 ? 6 : 5;
          } else {
            g = 7;
            c = 8;
          }
        }
      }

      // Layer 3: Foreground ridge
      if (y >= topNear) {
        const dist = y - topNear;
        if (dist === 0) {
          g = 6;
          c = 14;
        } else {
          g = 8;
          c = dist < 3 ? 9 : 10;
        }
      }

      glyphs[idx] = g;
      colors[idx] = c;
    }
  }

  // Quiet drifting snowfall
  const snowCount = Math.min(85, Math.floor((cols * rows) / 58));
  for (let i = 0; i < snowCount; i++) {
    const sx = hash2d(i, 19);
    const sy = hash2d(i, 61);
    const drift = Math.sin(time * 0.8 + i) * 0.025;
    const u = ((sx + time * 0.015 + drift) % 1 + 1) % 1;
    const v = ((sy + time * (0.028 + (i % 4) * 0.012)) % 1 + 1) % 1;
    const x = Math.floor(u * cols);
    const y = Math.floor(v * rows);
    if (x >= 0 && x < cols && y >= 0 && y < rows) {
      const idx = y * cols + x;
      glyphs[idx] = i % 3 === 0 ? GLYPH_SPECIAL.PETAL : GLYPH_SPECIAL.DOT;
      colors[idx] = i % 3 === 0 ? 13 : 12;
    }
  }
}

/**
 * 6. DUNE WIND (Minimalist)
 * Sculpted nocturnal desert dunes under a vast starfield with ribbons of
 * wind-blown sand streaming across the illuminated crests and rare shooting stars.
 */
function renderDuneWind(ctx: SceneRenderContext): void {
  const { cols, rows, time, px, py, glyphs, colors } = ctx;

  // Periodic shooting star
  const meteorCycle = time % 7.5;
  const meteorActive = meteorCycle < 0.75;
  const meteorT = meteorCycle / 0.75;
  const meteorX = cols * (0.22 + meteorT * 0.36);
  const meteorY = rows * (0.1 + meteorT * 0.16);

  for (let x = 0; x < cols; x++) {
    const nx = x / cols;

    // Three sweeping minimalist S-curve dune crests
    const d1 =
      rows * (0.53 + Math.sin(nx * 4.2 + 0.3 - px * 0.08) * 0.07 + Math.cos(nx * 2.1) * 0.03) +
      py * 0.8;
    const d2 =
      rows * (0.67 + Math.sin(nx * 3.5 + 2.4 - px * 0.16) * 0.085) + py * 1.4;
    const d3 =
      rows * (0.81 + Math.cos(nx * 2.9 - 0.6 - px * 0.25) * 0.075) + py * 2.1;

    // Slope derivatives to separate lit windward vs shadowed leeward faces
    const slope1 = Math.cos(nx * 4.2 + 0.3 - px * 0.08);
    const slope2 = Math.cos(nx * 3.5 + 2.4 - px * 0.16);
    const slope3 = -Math.sin(nx * 2.9 - 0.6 - px * 0.25);

    for (let y = 0; y < rows; y++) {
      const idx = y * cols + x;
      const ny = y / rows;

      let g = 0;
      let c = ny < 0.25 ? 1 : ny < 0.44 ? 2 : 3;

      if (y < d1) {
        // Vast crisp desert starfield
        const s = hash2d(x, y);
        if (s > 0.985) {
          const tw = Math.sin(time * 2.0 + s * 95);
          g = tw > 0.55 ? GLYPH_SPECIAL.STAR : GLYPH_SPECIAL.DOT;
          c = tw > 0.55 ? 14 : 13;
        }

        // Subtle windblown sand veil lifting just above the distant ridge
        if (y >= d1 - 2.2) {
          const gust = Math.sin(nx * 14.0 - time * 3.8 + y * 0.8);
          if (gust > 0.52) {
            g = GLYPH_SPECIAL.TILDE;
            c = 8;
          }
        }
      } else if (y < d2) {
        // Distant dune
        const dist = y - d1;
        const lit = slope1 > 0;
        if (dist < 1.2) {
          g = GLYPH_SPECIAL.TILDE;
          c = 7;
        } else {
          const ripple = Math.sin(nx * 22.0 - time * 1.2 + dist * 0.8);
          g = lit ? (ripple > 0.3 ? 4 : 3) : 6;
          c = lit ? 6 : 4;
        }
      } else if (y < d3) {
        // Midground dune
        const dist = y - d2;
        const lit = slope2 > -0.1;
        if (dist < 1.3) {
          g = GLYPH_SPECIAL.WAVE;
          c = 8;
        } else {
          const windStreak = Math.sin(nx * 18.0 - time * 2.6 + dist * 1.2);
          g = lit ? (windStreak > 0.45 ? GLYPH_SPECIAL.TILDE : 5) : 7;
          c = lit ? (windStreak > 0.65 ? 8 : 7) : 5;
        }
      } else {
        // Foreground sculpted dune
        const dist = y - d3;
        const lit = slope3 > 0;
        if (dist < 1.4) {
          g = GLYPH_SPECIAL.TILDE;
          c = 9;
        } else {
          g = lit ? 7 : 8;
          c = lit ? 12 : dist < 4 ? 11 : 10;
        }
      }

      glyphs[idx] = g;
      colors[idx] = c;
    }
  }

  // Shooting star trail
  if (meteorActive) {
    for (let t = 0; t < 7; t++) {
      const mx = Math.floor(meteorX - t * 1.4);
      const my = Math.floor(meteorY - t * 0.6);
      if (mx >= 0 && mx < cols && my >= 0 && my < rows * 0.45) {
        const idx = my * cols + mx;
        glyphs[idx] = t === 0 ? GLYPH_SPECIAL.STAR : GLYPH_SPECIAL.DOT;
        colors[idx] = t < 2 ? 9 : 14;
      }
    }
  }
}

export function renderBuiltInScene(sceneId: BuiltInSceneId, ctx: SceneRenderContext): void {
  switch (sceneId) {
    case 'sakura-dusk':
      renderSakuraDusk(ctx);
      break;
    case 'midnight-express':
      renderMidnightExpress(ctx);
      break;
    case 'neon-rain':
      renderNeonRain(ctx);
      break;
    case 'karesansui-waves':
      renderKaresansuiWaves(ctx);
      break;
    case 'alpine-fog':
      renderAlpineFog(ctx);
      break;
    case 'dune-wind':
      renderDuneWind(ctx);
      break;
  }
}
