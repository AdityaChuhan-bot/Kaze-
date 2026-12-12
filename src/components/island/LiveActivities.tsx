import { useEffect, useRef, useState } from 'react';
import {
  Bell, Camera, Check, Copy, Download, ExternalLink, ListTodo,
  Mic, Pause, Play, Plus, RotateCcw, Sparkles, Square, Timer, Trash2, X,
} from 'lucide-react';
import {
  FileShelfItem, IslandAlert, TimerState, UploadedVideoItem, WallpaperConfig,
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

interface DeskNotchTask {
  id: string;
  text: string;
  done: boolean;
  dueAt: number | null;
  fired: boolean;
}

interface DeskNotchAppShortcut {
  id: string;
  name: string;
  url: string;
}

const DEFAULT_APPS: DeskNotchAppShortcut[] = [
  { id: 'ai-studio', name: 'AI Studio', url: 'https://aistudio.google.com' },
  { id: 'github', name: 'GitHub', url: 'https://github.com' },
  { id: 'youtube', name: 'YouTube', url: 'https://youtube.com' },
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com' },
];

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
  onCaptureSnapshot?: () => void;
  onShowAlert?: (alert: Omit<IslandAlert, 'id'>) => void;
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
  timer,
  voiceRecording,
  voiceDurationSec,
  voiceLevels,
  shelfItems,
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
  const prevRunningRef = useRef(timer.running);
  const [companionDone, setCompanionDone] = useState(false);

  useEffect(() => {
    if (prevRunningRef.current && !timer.running && timer.mode === 'timer' && timer.remainingSec === 0) {
      setCompanionDone(true);
      const t = window.setTimeout(() => setCompanionDone(false), 6500);
      return () => window.clearTimeout(t);
    }
    if (timer.running) setCompanionDone(false);
    prevRunningRef.current = timer.running;
  }, [timer.running, timer.mode, timer.remainingSec]);

  const [tasks, setTasks] = useState<DeskNotchTask[]>(() => {
    try {
      const raw = localStorage.getItem('kaze-desknotch-tasks');
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });
  const [taskInput, setTaskInput] = useState('');
  const [reminderMins, setReminderMins] = useState<number>(0);

  useEffect(() => {
    try { localStorage.setItem('kaze-desknotch-tasks', JSON.stringify(tasks)); } catch {}
  }, [tasks]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setTasks((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (!t.done && !t.fired && t.dueAt && now >= t.dueAt) {
            changed = true;
            window.dispatchEvent(new CustomEvent('kaze-desknotch-reminder', { detail: { text: t.text } }));
            return { ...t, fired: true };
          }
          return t;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = taskInput.trim();
    if (!clean) return;
    setTasks((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: clean, done: false, dueAt: reminderMins > 0 ? Date.now() + reminderMins * 60_000 : null, fired: false },
      ...prev,
    ]);
    setTaskInput('');
    setReminderMins(0);
  };

  const [caughtShot, setCaughtShot] = useState<{ dataUrl: string; name: string } | null>(null);
  const handleCatchScreenshot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
      setCaughtShot({ dataUrl, name: `kaze-shot-${stamp}` });
    } catch {}
  };

  const handleSaveCaughtShot = () => {
    if (!caughtShot) return;
    const safeName = (caughtShot.name.trim() || 'kaze-shot').replace(/\.png$/i, '');
    const link = document.createElement('a');
    link.href = caughtShot.dataUrl;
    link.download = `${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setCaughtShot(null);
  };

  const [apps, setApps] = useState<DeskNotchAppShortcut[]>(() => {
    try {
      const raw = localStorage.getItem('kaze-desknotch-apps');
      return raw ? JSON.parse(raw) : DEFAULT_APPS;
    } catch { return DEFAULT_APPS; }
  });
  const [addingApp, setAddingApp] = useState(false);
  const [appName, setAppName] = useState('');
  const [appUrl, setAppUrl] = useState('');

  useEffect(() => {
    try { localStorage.setItem('kaze-desknotch-apps', JSON.stringify(apps)); } catch {}
  }, [apps]);

  const handleAddApp = (e: React.FormEvent) => {
    e.preventDefault();
    const n = appName.trim();
    let u = appUrl.trim();
    if (!n || !u) return;
    if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
    setApps((prev) => [...prev, { id: `${Date.now()}`, name: n, url: u }]);
    setAppName(''); setAppUrl(''); setAddingApp(false);
  };

  const handleCopyAllShelf = () => {
    if (shelfItems.length === 0) return;
    onCopySnippet(shelfItems.map((item) => item.text || item.name).join('\n'));
  };
  return (
    <div className="pt-3 space-y-2.5 max-h-[370px] overflow-y-auto no-scrollbar">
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
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-all ${
                companionDone
                  ? 'bg-emerald-400 text-zinc-950 animate-bounce'
                  : timer.running
                    ? 'bg-amber-400/15 text-amber-200'
                    : 'bg-white/[0.06] text-zinc-400'
              }`}
            >
              {companionDone ? '★ Done!' : timer.running ? '(•̀ᴗ•́)و' : '(•‿•)'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-mono-tabular text-[13px] font-medium text-amber-200">{timerReadout}</span>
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

      <div className="rounded-2xl bg-white/[0.04] p-2.5 border border-white/[0.07] space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-zinc-200">
            <ListTodo className="h-3.5 w-3.5 text-sky-400" />
            <span>To-Dos & Reminders</span>
          </span>
          <span className="text-[10px] text-zinc-400">{tasks.filter((t) => !t.done).length} open</span>
        </div>

        <form onSubmit={handleAddTask} className="flex items-center gap-1.5">
          <input
            type="text"
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
            placeholder="Add task or reminder..."
            className="min-w-0 flex-1 rounded-xl bg-white/[0.06] px-2.5 py-1 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-sky-400/50"
          />
          <button
            type="button"
            onClick={() => setReminderMins((m) => (m === 0 ? 5 : m === 5 ? 15 : m === 15 ? 30 : 0))}
            title="Cycle reminder timer (pops notch open when due)"
            className={`flex items-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-medium cursor-pointer shrink-0 ${
              reminderMins > 0 ? 'bg-sky-400/20 text-sky-300 border border-sky-400/30' : 'bg-white/[0.06] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Bell className="h-3 w-3" />
            <span>{reminderMins > 0 ? `${reminderMins}m` : 'Off'}</span>
          </button>
          <button
            type="submit"
            className="flex h-6 w-6 items-center justify-center rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 shrink-0 cursor-pointer"
            aria-label="Add task"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>

        {tasks.length > 0 && (
          <div className="space-y-1 max-h-[96px] overflow-y-auto no-scrollbar">
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-2 py-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTasks((prev) => prev.map((item) => (item.id === t.id ? { ...item, done: !item.done } : item)))}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <span className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-md border ${t.done ? 'border-emerald-400 bg-emerald-400 text-zinc-950' : 'border-white/25'}`}>
                    {t.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                  <span className={`truncate ${t.done ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>{t.text}</span>
                </button>
                {t.dueAt && !t.done && (
                  <span className="font-mono-tabular text-[9.5px] text-sky-300 shrink-0">
                    {t.fired ? 'Due!' : `${Math.max(1, Math.ceil((t.dueAt - Date.now()) / 60000))}m`}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setTasks((prev) => prev.filter((item) => item.id !== t.id))}
                  className="text-zinc-500 hover:text-rose-400 cursor-pointer shrink-0"
                  aria-label="Delete task"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white/[0.04] p-2.5 border border-white/[0.07] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <div>
              <div className="text-[11.5px] font-medium text-zinc-100">Screenshot Catcher</div>
              <div className="text-[10px] text-zinc-400">Rename, save, or discard ASCII capture</div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCatchScreenshot}
            className="rounded-full bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/30 px-2.5 py-1 text-[11px] font-medium cursor-pointer"
          >
            Catch Shot
          </button>
        </div>

        {caughtShot && (
          <div className="rounded-xl bg-black/50 p-2 border border-white/10 space-y-2">
            <div className="flex items-center gap-2">
              <img src={caughtShot.dataUrl} alt="Captured ASCII wallpaper" className="h-10 w-16 rounded-lg object-cover border border-white/15 shrink-0" />
              <input
                type="text"
                value={caughtShot.name}
                onChange={(e) => setCaughtShot({ ...caughtShot, name: e.target.value })}
                className="min-w-0 flex-1 rounded-lg bg-white/[0.08] px-2 py-1 text-[11px] text-white focus:outline-none focus:ring-1 focus:ring-emerald-400"
                aria-label="Screenshot filename"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSaveCaughtShot}
                className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-emerald-400 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-300 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                <span>Save PNG</span>
              </button>
              <button
                type="button"
                onClick={() => setCaughtShot(null)}
                className="flex items-center justify-center gap-1 rounded-lg bg-white/[0.08] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>Discard</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white/[0.04] p-2.5 border border-white/[0.07] space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-zinc-200">
            <Sparkles className="h-3.5 w-3.5 text-violet-300" />
            <span>Apps Bar</span>
          </span>
          <button type="button" onClick={() => setAddingApp((v) => !v)} className="text-[10.5px] text-zinc-400 hover:text-white cursor-pointer">
            {addingApp ? 'Cancel' : '+ Add App'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {apps.map((app) => (
            <a key={app.id} href={app.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] hover:bg-white/[0.15] px-2.5 py-1 text-[11px] text-zinc-100 transition-colors">
              <span>{app.name}</span>
              <ExternalLink className="h-2.5 w-2.5 text-zinc-400" />
            </a>
          ))}
        </div>

        {addingApp && (
          <form onSubmit={handleAddApp} className="flex items-center gap-1.5 pt-0.5">
            <input type="text" value={appName} onChange={(e) => setAppName(e.target.value)} placeholder="Name" className="w-20 rounded-lg bg-white/[0.07] px-2 py-1 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none" />
            <input type="text" value={appUrl} onChange={(e) => setAppUrl(e.target.value)} placeholder="https://..." className="min-w-0 flex-1 rounded-lg bg-white/[0.07] px-2 py-1 text-[11px] text-white placeholder:text-zinc-500 focus:outline-none" />
            <button type="submit" className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-950 cursor-pointer">Add</button>
          </form>
        )}
      </div>

      <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-white/[0.04] px-2.5 py-2 border border-white/[0.07]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${voiceRecording ? 'bg-orange-500/25 text-orange-400' : 'bg-white/[0.08] text-zinc-300'}`}>
            <Mic className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-zinc-100">{voiceRecording ? 'Recording Memo' : 'Quick Voice Memo'}</div>
            <div className="tabular-nums text-[10.5px] text-zinc-400">{voiceRecording ? `${formatDuration(voiceDurationSec)} · Live mic` : 'Saves .webm locally'}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {voiceRecording && <VoiceWaveBars levels={voiceLevels} active={voiceRecording} />}
          <button
            type="button"
            onClick={onToggleVoiceMemo}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              voiceRecording ? 'bg-orange-500 text-zinc-950 hover:bg-orange-400' : 'bg-white/[0.1] text-white hover:bg-white/[0.18]'
            }`}
          >
            {voiceRecording ? (<><Square className="h-2.5 w-2.5 fill-current" /><span>Stop</span></>) : (<span>Record</span>)}
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        {shelfItems.length > 0 && (
          <div className="flex justify-end">
            <button type="button" onClick={handleCopyAllShelf} className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] px-2.5 py-0.5 text-[10.5px] text-zinc-200 cursor-pointer">
              <Copy className="h-2.5 w-2.5" />
              <span>Copy All ({shelfItems.length})</span>
            </button>
          </div>
        )}
        <FileShelfPanel items={shelfItems} onPinFiles={onPinFiles} onPinSnippet={onPinSnippet} onRemoveItem={onRemoveShelfItem} onCopySnippet={onCopySnippet} onPlayAsWallpaper={onPlayShelfWallpaper} />
      </div>
    </div>
  );
}