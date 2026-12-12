import {
  Mic,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FileShelfItem,
  TimerState,
  UploadedVideoItem,
  WallpaperConfig,
} from '../../types/wallpaper';
import { FileShelfPanel } from './FileShelf';

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function SpectrumBars({ playing, color }: { playing: boolean; color: string }) {
  return (
    <span className="flex h-3 items-center gap-[2px] shrink-0" aria-hidden="true">
      {(['island-wave-a', 'island-wave-b', 'island-wave-c'] as const).map((cls, i) => (
        <span
          key={cls}
          className={`w-[2px] h-full rounded-full origin-center ${playing ? cls : 'opacity-45'}`}
          style={{
            backgroundColor: color,
            transform: playing ? undefined : `scaleY(${i === 1 ? 0.55 : 0.3})`,
          }}
        />
      ))}
    </span>
  );
}

export function VoiceWaveBars({
  levels,
  active,
}: {
  levels: [number, number, number, number];
  active: boolean;
}) {
  return (
    <span className="flex h-3.5 items-center gap-[2px] shrink-0" aria-hidden="true">
      {levels.map((lv, idx) => (
        <span
          key={idx}
          className="w-[2.5px] h-full rounded-full bg-orange-400 origin-center transition-transform duration-75"
          style={{ transform: `scaleY(${active ? Math.max(0.22, lv) : 0.28})` }}
        />
      ))}
    </span>
  );
}

interface ActivityTabPanelProps {
  config: WallpaperConfig;
  activeTitle: string;
  activeAccent: string;
  activeGradient: string;
  activeVideo: UploadedVideoItem | null;
  videoProgress: { current: number; duration: number };
  timer: TimerState;
  voiceRecording: boolean;
  voiceDurationSec: number;
  voiceLevels: [number, number, number, number];
  shelfItems: FileShelfItem[];
  onUpdateConfig: (patch: Partial<WallpaperConfig>) => void;
  onPrevSource: () => void;
  onNextSource: () => void;
  onSeekVideo: (sec: number) => void;
  onStartTimerPreset: (minutes: number) => void;
  onToggleTimerRunning: () => void;
  onResetTimer: () => void;
  onSwitchTimerMode: (mode: 'timer' | 'stopwatch') => void;
  onToggleVoiceMemo: () => void;
  onPinFiles: (files: FileList | File[]) => void;
  onPinSnippet: (text: string) => void;
  onRemoveShelfItem: (id: string) => void;
  onCopySnippet: (text: string) => void;
  onPlayShelfWallpaper: (item: FileShelfItem) => void;
}

export function ActivityTabPanel({
  config,
  activeTitle,
  activeAccent,
  activeGradient,
  activeVideo,
  videoProgress,
  timer,
  voiceRecording,
  voiceDurationSec,
  voiceLevels,
  shelfItems,
  onUpdateConfig,
  onPrevSource,
  onNextSource,
  onSeekVideo,
  onStartTimerPreset,
  onToggleTimerRunning,
  onResetTimer,
  onSwitchTimerMode,
  onToggleVoiceMemo,
  onPinFiles,
  onPinSnippet,
  onRemoveShelfItem,
  onCopySnippet,
  onPlayShelfWallpaper,
}: ActivityTabPanelProps) {
  const timerReadout =
    timer.mode === 'timer' ? formatDuration(timer.remainingSec) : formatDuration(timer.elapsedSec);

  return (
    <div className="pt-3 space-y-2.5 max-h-[340px] overflow-y-auto no-scrollbar">
      {/* 1. NOW PLAYING & ASCII VISUALIZER */}
      <div className="rounded-2xl bg-white/[0.05] p-2.5 border border-white/[0.07] space-y-2">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-xl shrink-0 ring-1 ring-white/15"
              style={{ background: activeGradient }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="truncate text-[12.5px] font-medium text-white">{activeTitle}</div>
              <div className="text-[10.5px] text-zinc-400">
                {config.activeSource.type === 'video'
                  ? 'Local Video ASCII'
                  : config.activeSource.type === 'image'
                    ? 'Static Image ASCII'
                    : 'Live ASCII Landscape'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <SpectrumBars playing={config.isPlaying} color={activeAccent} />
            <button
              type="button"
              onClick={onPrevSource}
              className="ml-1 flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white cursor-pointer"
              aria-label="Previous wallpaper"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateConfig({ isPlaying: !config.isPlaying })}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-zinc-950 hover:bg-zinc-200 cursor-pointer"
              aria-label={config.isPlaying ? 'Pause' : 'Play'}
            >
              {config.isPlaying ? (
                <Pause className="h-3 w-3 fill-current" />
              ) : (
                <Play className="h-3 w-3 fill-current translate-x-[0.5px]" />
              )}
            </button>
            <button
              type="button"
              onClick={onNextSource}
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 hover:text-white cursor-pointer"
              aria-label="Next wallpaper"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {activeVideo && config.activeSource.type === 'video' && (
          <div className="flex items-center gap-2 pt-0.5">
            <span className="tabular-nums text-[10px] text-zinc-400 w-7">
              {formatDuration(videoProgress.current)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, videoProgress.duration || activeVideo.duration || 1)}
              step={0.1}
              value={Math.min(
                videoProgress.current,
                videoProgress.duration || activeVideo.duration || 1,
              )}
              onChange={(e) => onSeekVideo(Number(e.target.value))}
              className="island-slider flex-1"
              aria-label="Scrub video timeline"
            />
            <button
              type="button"
              onClick={() => onUpdateConfig({ videoMuted: !config.videoMuted })}
              className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 cursor-pointer"
              aria-label={config.videoMuted ? 'Unmute' : 'Mute'}
            >
              {config.videoMuted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => onUpdateConfig({ videoLoop: !config.videoLoop })}
              className={`flex h-6 w-6 items-center justify-center rounded-full cursor-pointer ${
                config.videoLoop ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:bg-white/12'
              }`}
              aria-label="Toggle loop"
            >
              <Repeat className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* 2. CLOCK TIMER / POMODORO & STOPWATCH + QUICK VOICE MEMO (Compact 2-row utility) */}
      <div className="grid grid-cols-1 gap-2">
        <div className="rounded-2xl bg-white/[0.04] p-2.5 border border-white/[0.07] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Timer className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <div className="flex rounded-full bg-white/[0.07] p-0.5 text-[10.5px]">
                {(['timer', 'stopwatch'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSwitchTimerMode(m)}
                    className={`rounded-full px-2 py-0.5 capitalize transition-colors cursor-pointer ${
                      timer.mode === m ? 'bg-white text-zinc-950 font-medium' : 'text-zinc-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-mono-tabular text-[13px] font-medium text-amber-200">
                {timerReadout}
              </span>
              <button
                type="button"
                onClick={onToggleTimerRunning}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/20 text-amber-200 hover:bg-amber-400/30 cursor-pointer"
                aria-label={timer.running ? 'Pause timer' : 'Start timer'}
              >
                {timer.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 translate-x-[0.5px]" />}
              </button>
              <button
                type="button"
                onClick={onResetTimer}
                className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Reset timer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          </div>

          {timer.mode === 'timer' && (
            <div className="flex items-center gap-1.5">
              {[5, 15, 25].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onStartTimerPreset(mins)}
                  className="flex-1 rounded-xl bg-white/[0.06] py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.13] hover:text-white transition-colors cursor-pointer"
                >
                  {mins}m
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 3. QUICK VOICE MEMO RECORDER */}
        <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-white/[0.04] px-2.5 py-2 border border-white/[0.07]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                voiceRecording ? 'bg-orange-500/25 text-orange-400' : 'bg-white/[0.08] text-zinc-300'
              }`}
            >
              <Mic className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-zinc-100">
                {voiceRecording ? 'Recording Memo' : 'Quick Voice Memo'}
              </div>
              <div className="tabular-nums text-[10.5px] text-zinc-400">
                {voiceRecording ? `${formatDuration(voiceDurationSec)} · Live mic` : 'Saves .webm locally'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {voiceRecording && <VoiceWaveBars levels={voiceLevels} active={voiceRecording} />}
            <button
              type="button"
              onClick={onToggleVoiceMemo}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                voiceRecording
                  ? 'bg-orange-500 text-zinc-950 hover:bg-orange-400'
                  : 'bg-white/[0.1] text-white hover:bg-white/[0.18]'
              }`}
            >
              {voiceRecording ? (
                <>
                  <Square className="h-2.5 w-2.5 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <span>Record</span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 4. PINNED FILE SHELF */}
      <FileShelfPanel
        items={shelfItems}
        onPinFiles={onPinFiles}
        onPinSnippet={onPinSnippet}
        onRemoveItem={onRemoveShelfItem}
        onCopySnippet={onCopySnippet}
        onPlayAsWallpaper={onPlayShelfWallpaper}
      />
    </div>
  );
}
