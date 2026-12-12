import { CharsetId, ColorFilterId } from '../types/wallpaper';

export interface CharsetSpec {
  id: CharsetId;
  label: string;
  sample: string;
  /** Exactly 12 characters ordered from empty (index 0 = space) to densest (index 11) */
  ramp: string[];
}

/**
 * Special atmospheric glyphs appended at indices 12..23 in every atlas
 * so scenes can draw delicate rain streaks, drifting petals, stars, waves, and highlights.
 */
export const SPECIAL_GLYPHS = [
  '·', // 12: soft star / mist speck
  '✦', // 13: bright star / sparkle
  '*', // 14: sakura petal / snow flake
  ',', // 15: falling petal / drizzle
  '/', // 16: diagonal rain streak
  '|', // 17: vertical pillar / pole / reflection
  '~', // 18: water ripple / wind ribbon
  '≈', // 19: wave crest
  '─', // 20: horizontal rail / horizon / torii beam
  '═', // 21: bright train window / beam
  '▓', // 22: dense illuminated block
  '○', // 23: soft lantern / distant orb
] as const;

export const GLYPH_SPECIAL = {
  DOT: 12,
  STAR: 13,
  PETAL: 14,
  COMMA: 15,
  SLASH: 16,
  PIPE: 17,
  TILDE: 18,
  WAVE: 19,
  LINE: 20,
  DOUBLE_LINE: 21,
  BLOCK: 22,
  ORB: 23,
} as const;

export const CHARSETS: Record<CharsetId, CharsetSpec> = {
  classic: {
    id: 'classic',
    label: 'Classic ASCII',
    sample: '.:-=+*#%@',
    ramp: [' ', '.', ':', '-', '=', '+', '*', 'x', '#', '%', '&', '@'],
  },
  minimal: {
    id: 'minimal',
    label: 'Minimal Dots',
    sample: '·∙∘•◦○◎●',
    ramp: [' ', '·', '∙', ':', ';', '∘', '•', '◦', '○', '◎', '◉', '●'],
  },
  blocks: {
    id: 'blocks',
    label: 'Fine Blocks',
    sample: '░▒▓█▀▄',
    ramp: [' ', '·', ':', '░', '░', '▒', '▒', '▓', '▓', '▀', '▄', '█'],
  },
  katakana: {
    id: 'katakana',
    label: 'Katakana',
    sample: '・ノリミカサ',
    ramp: [' ', '・', 'ヽ', 'ノ', 'イ', 'リ', 'ト', 'ミ', 'カ', 'サ', 'ホ', 'ヲ'],
  },
};

export const COLOR_FILTERS: Record<
  ColorFilterId,
  { id: ColorFilterId; label: string; swatch: string; palette?: string[] }
> = {
  scene: {
    id: 'scene',
    label: 'Original',
    swatch: 'linear-gradient(135deg, #f472b6 0%, #fbbf24 50%, #38bdf8 100%)',
  },
  original: {
    id: 'original',
    label: 'Original',
    swatch: 'linear-gradient(135deg, #34d399 0%, #60a5fa 50%, #f43f5e 100%)',
  },
  monochrome: {
    id: 'monochrome',
    label: 'Monochrome',
    swatch: 'linear-gradient(135deg, #18181b 0%, #a1a1aa 60%, #fafafa 100%)',
    palette: [
      '#060608',
      '#18181b',
      '#27272a',
      '#3f3f46',
      '#52525b',
      '#71717a',
      '#8b8b94',
      '#a1a1aa',
      '#b8b8c0',
      '#d4d4d8',
      '#e4e4e7',
      '#f4f4f5',
      '#fafafa',
      '#ffffff',
      '#d4d4d8',
      '#ffffff',
    ],
  },
  sakura: {
    id: 'sakura',
    label: 'Sakura',
    swatch: 'linear-gradient(135deg, #160a14 0%, #ec4899 55%, #fce7f3 100%)',
    palette: [
      '#090509',
      '#1a0f1c',
      '#2a162d',
      '#3e1f41',
      '#552a57',
      '#71366f',
      '#8f4488',
      '#b0549f',
      '#cf68b4',
      '#e382c6',
      '#f09fd4',
      '#f7bce2',
      '#fbd6ee',
      '#fdeef8',
      '#fb7185',
      '#fff1f2',
    ],
  },
  matrix: {
    id: 'matrix',
    label: 'Matrix',
    swatch: 'linear-gradient(135deg, #031209 0%, #10b981 55%, #bbf7d0 100%)',
    palette: [
      '#030805',
      '#06190e',
      '#0a2917',
      '#0e3c22',
      '#13522e',
      '#186a3b',
      '#1d8348',
      '#239d56',
      '#2cb966',
      '#40d07a',
      '#5ee192',
      '#84eeac',
      '#acf6c8',
      '#d5fce4',
      '#34d399',
      '#ecfdf5',
    ],
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    swatch: 'linear-gradient(135deg, #1c1208 0%, #d97706 55%, #fef3c7 100%)',
    palette: [
      '#090604',
      '#1c130a',
      '#2e1f10',
      '#452d14',
      '#5e3d19',
      '#784e1e',
      '#946224',
      '#b4782a',
      '#d49134',
      '#e5ab4b',
      '#f0c26b',
      '#f7d794',
      '#fce7b8',
      '#fff4db',
      '#f59e0b',
      '#fef3c7',
    ],
  },
};

/**
 * Generates the 64-color (4x4x4) RGB cube palette used for ultra-fast
 * true-color video-to-ASCII atlas blitting.
 */
export function buildRgb64Palette(): string[] {
  const levels = [24, 96, 174, 248];
  const colors: string[] = new Array(64);
  let idx = 0;
  for (let r = 0; r < 4; r++) {
    for (let g = 0; g < 4; g++) {
      for (let b = 0; b < 4; b++) {
        colors[idx++] = `rgb(${levels[r]},${levels[g]},${levels[b]})`;
      }
    }
  }
  return colors;
}
