import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  CornerDownLeft,
  Gauge,
  Maximize2,
  Mic,
  Palette,
  Search,
  Sparkles,
  Timer,
  Type,
} from 'lucide-react';
import {
  BuiltInSceneId,
  CharsetId,
  ColorFilterId,
  WallpaperConfig,
} from '../../types/wallpaper';
import { BUILTIN_SCENES } from '../../engine/scenes';
import { CHARSETS, COLOR_FILTERS } from '../../engine/charsets';

interface SpotlightCommand {
  id: string;
  label: string;
  category: string;
  keywords: string;
  icon: 'scene' | 'palette' | 'charset' | 'system' | 'timer' | 'voice' | 'calc';
  run: () => void;
}

interface SpotlightDrawerProps {
  config: WallpaperConfig;
  onClose: () => void;
  onSelectScene: (id: BuiltInSceneId) => void;
  onUpdateConfig: (patch: Partial<WallpaperConfig>) => void;
  onToggleFullscreen: () => void;
  onStartTimerPreset: (minutes: number) => void;
  onToggleVoiceMemo: () => void;
  onCopyResult: (value: string) => void;
}

/**
 * Pure safe recursive-descent math expression evaluator (no eval / Function).
 * Supports +, -, *, /, %, ^, parentheses, unary signs, and decimals.
 */
function evaluateMath(raw: string): string | null {
  const expr = raw.trim().replace(/×/g, '*').replace(/÷/g, '/');
  if (!expr || !/^[0-9+\-*/%^().\s]+$/.test(expr) || !/[+\-*/%^]/.test(expr)) {
    return null;
  }

  let pos = 0;
  const skipWs = () => {
    while (pos < expr.length && expr[pos] === ' ') pos++;
  };

  const parseExpr = (): number => {
    let val = parseTerm();
    while (true) {
      skipWs();
      const ch = expr[pos];
      if (ch === '+' || ch === '-') {
        pos++;
        const rhs = parseTerm();
        val = ch === '+' ? val + rhs : val - rhs;
      } else {
        break;
      }
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (true) {
      skipWs();
      const ch = expr[pos];
      if (ch === '*' || ch === '/' || ch === '%') {
        pos++;
        const rhs = parsePower();
        if (ch === '*') val *= rhs;
        else if (ch === '/') val = rhs === 0 ? NaN : val / rhs;
        else val = rhs === 0 ? NaN : val % rhs;
      } else {
        break;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    let base = parseUnary();
    skipWs();
    if (expr[pos] === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    skipWs();
    if (expr[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (expr[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    skipWs();
    if (expr[pos] === '(') {
      pos++;
      const inner = parseExpr();
      skipWs();
      if (expr[pos] !== ')') return NaN;
      pos++;
      return inner;
    }
    const start = pos;
    let seenDot = false;
    while (pos < expr.length) {
      const ch = expr[pos];
      if (ch >= '0' && ch <= '9') pos++;
      else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else break;
    }
    if (pos === start) return NaN;
    return Number(expr.slice(start, pos));
  };

  const result = parseExpr();
  skipWs();
  if (pos !== expr.length || !Number.isFinite(result)) return null;
  return Number.isInteger(result) ? String(result) : String(Number(result.toFixed(6)));
}

export function SpotlightDrawer({
  config,
  onClose,
  onSelectScene,
  onUpdateConfig,
  onToggleFullscreen,
  onStartTimerPreset,
  onToggleVoiceMemo,
  onCopyResult,
}: SpotlightDrawerProps) {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const calcResult = useMemo(() => evaluateMath(query), [query]);

  const commands = useMemo<SpotlightCommand[]>(() => {
    const list: SpotlightCommand[] = [];

    if (calcResult !== null) {
      list.push({
        id: 'calc-result',
        label: `= ${calcResult}`,
        category: 'Calculator · Enter to copy',
        keywords: query,
        icon: 'calc',
        run: () => {
          onCopyResult(calcResult);
          onClose();
        },
      });
    }

    for (const s of BUILTIN_SCENES) {
      list.push({
        id: `scene-${s.id}`,
        label: s.name,
        category: s.category === 'anime' ? 'Anime Scene' : 'Minimalist Scene',
        keywords: `${s.name} ${s.subtitle} ${s.category} wallpaper ascii`,
        icon: 'scene',
        run: () => {
          onSelectScene(s.id);
          onClose();
        },
      });
    }

    const paletteIds: ColorFilterId[] =
      config.activeSource.type === 'scene'
        ? ['scene', 'monochrome', 'sakura', 'matrix', 'amber']
        : ['original', 'monochrome', 'sakura', 'matrix', 'amber'];

    for (const pid of paletteIds) {
      const p = COLOR_FILTERS[pid];
      list.push({
        id: `palette-${pid}`,
        label: `${p.label} Palette`,
        category: 'Color Palette',
        keywords: `${p.label} color palette theme tint`,
        icon: 'palette',
        run: () => {
          onUpdateConfig({ colorFilter: pid });
          onClose();
        },
      });
    }

    for (const cid of Object.keys(CHARSETS) as CharsetId[]) {
      const c = CHARSETS[cid];
      list.push({
        id: `charset-${cid}`,
        label: c.label,
        category: 'ASCII Charset',
        keywords: `${c.label} charset glyphs font ascii`,
        icon: 'charset',
        run: () => {
          onUpdateConfig({ charset: cid });
          onClose();
        },
      });
    }

    list.push(
      {
        id: 'sys-eco',
        label: 'Eco 30 FPS Mode',
        category: 'System · Low CPU',
        keywords: 'eco 30 fps battery power low end pc',
        icon: 'system',
        run: () => {
          onUpdateConfig({ performance: 'eco' });
          onClose();
        },
      },
      {
        id: 'sys-60fps',
        label: '60 FPS Smooth Mode',
        category: 'System',
        keywords: '60 fps balanced smooth performance',
        icon: 'system',
        run: () => {
          onUpdateConfig({ performance: 'balanced' });
          onClose();
        },
      },
      {
        id: 'sys-notch',
        label: config.notchStyle === 'docked' ? 'Floating Hardware Pill' : 'Docked Top-Bezel Notch',
        category: 'Hardware Form Factor',
        keywords: 'notch macbook bezel docked floating pill',
        icon: 'system',
        run: () => {
          onUpdateConfig({
            notchStyle: config.notchStyle === 'docked' ? 'floating' : 'docked',
          });
          onClose();
        },
      },
      {
        id: 'sys-skin',
        label: config.islandSkin === 'glass' ? 'OLED Pitch Black Skin' : 'macOS Liquid Glass Skin',
        category: 'Surface Skin',
        keywords: 'liquid glass oled black skin frosted',
        icon: 'system',
        run: () => {
          onUpdateConfig({ islandSkin: config.islandSkin === 'glass' ? 'oled' : 'glass' });
          onClose();
        },
      },
      {
        id: 'sys-fullscreen',
        label: 'Toggle Fullscreen Wallpaper',
        category: 'System (F)',
        keywords: 'fullscreen desktop monitor screen',
        icon: 'system',
        run: () => {
          onToggleFullscreen();
          onClose();
        },
      },
      {
        id: 'act-pomo-25',
        label: 'Start 25m Pomodoro Timer',
        category: 'Live Activity',
        keywords: 'timer pomodoro 25m focus clock countdown',
        icon: 'timer',
        run: () => {
          onStartTimerPreset(25);
          onClose();
        },
      },
      {
        id: 'act-voice',
        label: 'Record Quick Voice Memo',
        category: 'Live Activity',
        keywords: 'voice memo mic microphone audio record',
        icon: 'voice',
        run: () => {
          onToggleVoiceMemo();
          onClose();
        },
      },
    );

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 8);
    if (calcResult !== null) {
      return [list[0], ...list.slice(1).filter((c) => c.keywords.toLowerCase().includes(q))].slice(0, 7);
    }
    return list
      .filter((c) => c.label.toLowerCase().includes(q) || c.keywords.toLowerCase().includes(q))
      .slice(0, 8);
  }, [
    calcResult,
    query,
    config.activeSource.type,
    config.notchStyle,
    config.islandSkin,
    onClose,
    onSelectScene,
    onUpdateConfig,
    onToggleFullscreen,
    onStartTimerPreset,
    onToggleVoiceMemo,
    onCopyResult,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (commands.length ? (i + 1) % commands.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (commands.length ? (i - 1 + commands.length) % commands.length : 0));
    } else if (e.key === 'Enter' && commands[selectedIdx]) {
      e.preventDefault();
      commands[selectedIdx].run();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const renderIcon = (kind: SpotlightCommand['icon']) => {
    const cls = 'h-3.5 w-3.5 shrink-0';
    switch (kind) {
      case 'calc':
        return <Calculator className={`${cls} text-emerald-400`} />;
      case 'scene':
        return <Sparkles className={`${cls} text-pink-300`} />;
      case 'palette':
        return <Palette className={`${cls} text-amber-300`} />;
      case 'charset':
        return <Type className={`${cls} text-sky-300`} />;
      case 'timer':
        return <Timer className={`${cls} text-amber-300`} />;
      case 'voice':
        return <Mic className={`${cls} text-orange-400`} />;
      default:
        return <Gauge className={`${cls} text-zinc-300`} />;
    }
  };

  return (
    <div key="spotlight" className="island-enter w-[min(404px,calc(100vw-24px))] p-3">
      <div className="flex items-center gap-2.5 border-b border-white/[0.09] pb-2.5 px-1">
        <Search className="h-4 w-4 text-zinc-400 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search scenes, palettes, commands, or math (1280 * 0.75)…"
          className="w-full bg-transparent text-[13px] text-white placeholder:text-zinc-500 focus:outline-none"
          aria-label="Spotlight quick command search"
        />
        <span className="tabular-nums text-[10px] text-zinc-500 shrink-0">ESC</span>
      </div>

      <div className="mt-2 max-h-[248px] overflow-y-auto no-scrollbar space-y-0.5">
        {commands.length === 0 ? (
          <div className="py-5 text-center text-[12px] text-zinc-500">
            No matching scenes or commands
          </div>
        ) : (
          commands.map((cmd, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={cmd.id}
                type="button"
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={cmd.run}
                className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  active ? 'bg-white/[0.14] text-white' : 'text-zinc-300 hover:bg-white/[0.07]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {renderIcon(cmd.icon)}
                  <span
                    className={`truncate text-[12.5px] font-medium ${
                      cmd.icon === 'calc' ? 'font-mono-tabular text-emerald-300' : ''
                    }`}
                  >
                    {cmd.label}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10.5px] text-zinc-400">{cmd.category}</span>
                  {active && <CornerDownLeft className="h-3 w-3 text-zinc-400" />}
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-white/[0.08] pt-2 px-1 text-[10px] text-zinc-500">
        <span>↑↓ Navigate · Enter Run</span>
        <span className="flex items-center gap-1">
          <Maximize2 className="h-2.5 w-2.5" />
          <span>Pull down or press /</span>
        </span>
      </div>
    </div>
  );
}
