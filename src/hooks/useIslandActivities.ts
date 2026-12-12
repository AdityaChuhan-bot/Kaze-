import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BatteryStatus,
  FileShelfItem,
  IslandAlert,
  TimerState,
} from '../types/wallpaper';

interface UseIslandActivitiesOptions {
  onAlert: (alert: Omit<IslandAlert, 'id'>) => void;
  onEnableEco: () => void;
}

interface BatteryManagerLike extends EventTarget {
  charging: boolean;
  level: number;
}

const MAX_SHELF_ITEMS = 4;

export function useIslandActivities({ onAlert, onEnableEco }: UseIslandActivitiesOptions) {
  const onAlertRef = useRef(onAlert);
  onAlertRef.current = onAlert;
  const onEnableEcoRef = useRef(onEnableEco);
  onEnableEcoRef.current = onEnableEco;

  // 1. CLOCK TIMER & STOPWATCH
  const [timer, setTimer] = useState<TimerState>({
    mode: 'timer',
    running: false,
    remainingSec: 25 * 60,
    presetSec: 25 * 60,
    elapsedSec: 0,
  });

  useEffect(() => {
    if (!timer.running) return;
    const id = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev.running) return prev;
        if (prev.mode === 'timer') {
          if (prev.remainingSec <= 1) {
            onAlertRef.current({
              label: 'Timer Complete',
              sublabel: `${Math.round(prev.presetSec / 60)}m focus finished`,
              kind: 'timer',
              accent: '#fbbf24',
            });
            return { ...prev, running: false, remainingSec: 0 };
          }
          return { ...prev, remainingSec: prev.remainingSec - 1 };
        }
        return { ...prev, elapsedSec: prev.elapsedSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timer.running]);

  const startTimerPreset = useCallback((minutes: number) => {
    const sec = minutes * 60;
    setTimer({
      mode: 'timer',
      running: true,
      remainingSec: sec,
      presetSec: sec,
      elapsedSec: 0,
    });
    onAlertRef.current({
      label: `${minutes}m Focus Timer`,
      sublabel: 'Running in Dynamic Island',
      kind: 'timer',
      accent: '#fbbf24',
    });
  }, []);

  const toggleTimerRunning = useCallback(() => {
    setTimer((prev) => {
      if (prev.mode === 'timer' && prev.remainingSec <= 0) {
        return { ...prev, remainingSec: prev.presetSec, running: true };
      }
      return { ...prev, running: !prev.running };
    });
  }, []);

  const resetTimer = useCallback(() => {
    setTimer((prev) => ({
      ...prev,
      running: false,
      remainingSec: prev.presetSec,
      elapsedSec: 0,
    }));
  }, []);

  const switchTimerMode = useCallback((mode: 'timer' | 'stopwatch') => {
    setTimer((prev) => ({ ...prev, mode, running: false }));
  }, []);

  // 2. QUICK VOICE MEMO RECORDER (MediaRecorder + lightweight live audio level)
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceDurationSec, setVoiceDurationSec] = useState(0);
  const [voiceLevels, setVoiceLevels] = useState<[number, number, number, number]>([
    0.25, 0.4, 0.3, 0.25,
  ]);
  const [lastMemoUrl, setLastMemoUrl] = useState<{ url: string; name: string } | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterIntervalRef = useRef<number | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const cleanupVoiceResources = useCallback(() => {
    if (meterIntervalRef.current !== null) {
      window.clearInterval(meterIntervalRef.current);
      meterIntervalRef.current = null;
    }
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    recorderRef.current = null;
    setVoiceRecording(false);
    setVoiceLevels([0.25, 0.4, 0.3, 0.25]);
  }, []);

  const stopVoiceMemo = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      cleanupVoiceResources();
    }
  }, [cleanupVoiceResources]);

  const startVoiceMemo = useCallback(async () => {
    if (voiceRecording) {
      stopVoiceMemo();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onAlertRef.current({
        label: 'Mic Unavailable',
        sublabel: 'MediaRecorder not supported',
        kind: 'voice',
        accent: '#fb7185',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        chunksRef.current = [];
        cleanupVoiceResources();

        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '-');
          const name = `kaze-memo-${stamp}.webm`;

          setLastMemoUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev.url);
            return { url, name };
          });

          // Auto-download .webm immediately on stop as requested
          const a = document.createElement('a');
          a.href = url;
          a.download = name;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);

          onAlertRef.current({
            label: 'Voice Memo Saved',
            sublabel: name,
            kind: 'voice',
            accent: '#fb923c',
          });
        }
      };

      // Lightweight ~10fps audio level meter strictly while recording
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const actx = new AudioCtx();
          audioCtxRef.current = actx;
          const src = actx.createMediaStreamSource(stream);
          const analyser = actx.createAnalyser();
          analyser.fftSize = 32;
          src.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);

          meterIntervalRef.current = window.setInterval(() => {
            analyser.getByteFrequencyData(bins);
            const norm = (idx: number) => Math.max(0.2, Math.min(1, (bins[idx] ?? 0) / 180));
            setVoiceLevels([norm(1), norm(3), norm(5), norm(7)]);
          }, 95);
        }
      } catch {
        // Fallback CSS animation if AudioContext restricted
      }

      setVoiceDurationSec(0);
      voiceTimerRef.current = window.setInterval(() => {
        setVoiceDurationSec((s) => s + 1);
      }, 1000);

      recorder.start();
      setVoiceRecording(true);
      onAlertRef.current({
        label: 'Recording Voice Memo',
        sublabel: 'Tap stop to save .webm',
        kind: 'voice',
        accent: '#fb923c',
      });
    } catch {
      cleanupVoiceResources();
      onAlertRef.current({
        label: 'Mic Permission Denied',
        sublabel: 'Allow microphone to record',
        kind: 'voice',
        accent: '#fb7185',
      });
    }
  }, [voiceRecording, stopVoiceMemo, cleanupVoiceResources]);

  // 3. BATTERY & CHARGING MONITOR (Web Battery API + Electron IPC Bridge)
  const [battery, setBattery] = useState<BatteryStatus>({
    supported: false,
    level: 100,
    charging: false,
  });
  const prevChargingRef = useRef<boolean | null>(null);
  const lowBatteryNotifiedRef = useRef(false);

  const handlePowerUpdate = useCallback((levelPct: number, charging: boolean) => {
    const rounded = Math.round(levelPct);
    setBattery({ supported: true, level: rounded, charging });

    if (prevChargingRef.current !== null && !prevChargingRef.current && charging) {
      onAlertRef.current({
        label: `Charging · ${rounded}%`,
        sublabel: 'AC power connected',
        kind: 'charging',
        accent: '#34d399',
      });
    }
    prevChargingRef.current = charging;

    if (!charging && rounded <= 20 && !lowBatteryNotifiedRef.current) {
      lowBatteryNotifiedRef.current = true;
      onAlertRef.current({
        label: `Low Battery · ${rounded}%`,
        sublabel: 'Switch to Eco 30 FPS?',
        kind: 'low-battery',
        accent: '#fbbf24',
        actionLabel: 'Eco Mode',
        onAction: () => onEnableEcoRef.current(),
      });
    } else if (charging || rounded > 25) {
      lowBatteryNotifiedRef.current = false;
    }
  }, []);

  useEffect(() => {
    let cleanupElectron: (() => void) | undefined;
    if (window.electronAPI?.onPowerStatus) {
      cleanupElectron = window.electronAPI.onPowerStatus((ev) => {
        handlePowerUpdate(ev.level, ev.charging);
      });
    }

    let batteryObj: BatteryManagerLike | null = null;
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    const onChange = () => {
      if (!batteryObj) return;
      handlePowerUpdate(batteryObj.level * 100, batteryObj.charging);
    };

    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bm) => {
          batteryObj = bm;
          prevChargingRef.current = bm.charging;
          setBattery({
            supported: true,
            level: Math.round(bm.level * 100),
            charging: bm.charging,
          });
          if (!bm.charging && Math.round(bm.level * 100) <= 20) {
            lowBatteryNotifiedRef.current = true;
            onAlertRef.current({
              label: `Low Battery · ${Math.round(bm.level * 100)}%`,
              sublabel: 'Enable Eco 30 FPS to save power',
              kind: 'low-battery',
              accent: '#fbbf24',
              actionLabel: 'Eco Mode',
              onAction: () => onEnableEcoRef.current(),
            });
          }
          bm.addEventListener('chargingchange', onChange);
          bm.addEventListener('levelchange', onChange);
        })
        .catch(() => undefined);
    }

    return () => {
      cleanupElectron?.();
      if (batteryObj) {
        batteryObj.removeEventListener('chargingchange', onChange);
        batteryObj.removeEventListener('levelchange', onChange);
      }
    };
  }, [handlePowerUpdate]);

  // 4. MAGNETIC FILE SHELF (Up to 4 staged files or text snippets)
  const [shelfItems, setShelfItems] = useState<FileShelfItem[]>([]);
  const shelfRef = useRef(shelfItems);
  shelfRef.current = shelfItems;

  const pinFilesToShelf = useCallback((files: FileList | File[]) => {
    const arr = Array.from(files);
    if (arr.length === 0) return;

    const newItems: FileShelfItem[] = arr.map((f) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: f.name,
      kind: 'file',
      mimeType: f.type || 'application/octet-stream',
      sizeBytes: f.size,
      url: URL.createObjectURL(f),
      nativePath: window.electronAPI?.getNativeFilePath?.(f),
      addedAt: Date.now(),
    }));

    setShelfItems((prev) => {
      const merged = [...newItems, ...prev];
      const kept = merged.slice(0, MAX_SHELF_ITEMS);
      const evicted = merged.slice(MAX_SHELF_ITEMS);
      evicted.forEach((item) => {
        if (item.url) URL.revokeObjectURL(item.url);
      });
      return kept;
    });

    onAlertRef.current({
      label: arr.length === 1 ? `Pinned ${arr[0].name}` : `Pinned ${arr.length} files`,
      sublabel: 'Staged in Island File Shelf',
      kind: 'system',
      accent: '#38bdf8',
    });
  }, []);

  const pinSnippetToShelf = useCallback((text: string) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    const item: FileShelfItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: cleaned.slice(0, 28) + (cleaned.length > 28 ? '…' : ''),
      kind: 'text',
      mimeType: 'text/plain',
      sizeBytes: new Blob([cleaned]).size,
      textContent: cleaned,
      addedAt: Date.now(),
    };

    setShelfItems((prev) => {
      const merged = [item, ...prev];
      const kept = merged.slice(0, MAX_SHELF_ITEMS);
      merged.slice(MAX_SHELF_ITEMS).forEach((ev) => {
        if (ev.url) URL.revokeObjectURL(ev.url);
      });
      return kept;
    });

    onAlertRef.current({
      label: 'Snippet Pinned',
      sublabel: 'Saved to Island Shelf',
      kind: 'system',
      accent: '#a78bfa',
    });
  }, []);

  const removeShelfItem = useCallback((id: string) => {
    setShelfItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.url) URL.revokeObjectURL(target.url);
      return prev.filter((i) => i.id !== id);
    });
  }, []);

  // Cleanup all object URLs & active mic tracks on unmount
  useEffect(() => {
    return () => {
      cleanupVoiceResources();
      shelfRef.current.forEach((item) => {
        if (item.url) URL.revokeObjectURL(item.url);
      });
    };
  }, [cleanupVoiceResources]);

  return {
    timer,
    startTimerPreset,
    toggleTimerRunning,
    resetTimer,
    switchTimerMode,
    voiceRecording,
    voiceDurationSec,
    voiceLevels,
    lastMemoUrl,
    startVoiceMemo,
    stopVoiceMemo,
    battery,
    shelfItems,
    pinFilesToShelf,
    pinSnippetToShelf,
    removeShelfItem,
  };
}
