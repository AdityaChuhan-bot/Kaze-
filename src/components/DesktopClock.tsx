import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { TimerState } from '../types/wallpaper';
import { formatDuration } from './island/LiveActivities';

interface DesktopClockProps {
  visible: boolean;
  timer: TimerState;
}

export function DesktopClock({ visible, timer }: DesktopClockProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!visible) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [visible]);

  if (!visible) return null;

  const hours = now.getHours().toString().padStart(2, '0');
  const minutes = now.getMinutes().toString().padStart(2, '0');
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const showActiveTimer =
    timer.running || (timer.mode === 'stopwatch' && timer.elapsedSec > 0);
  const timerValue =
    timer.mode === 'timer'
      ? formatDuration(timer.remainingSec)
      : formatDuration(timer.elapsedSec);

  return (
    <div
      className="pointer-events-none fixed bottom-8 left-8 z-20 select-none"
      aria-label="Desktop clock"
    >
      <div className="rounded-2xl bg-black/40 px-5 py-3.5 backdrop-blur-xl border border-white/[0.09]">
        <div className="font-mono-tabular text-4xl font-medium tracking-tight text-white/92 leading-none">
          {hours}
          <span className="opacity-60">:</span>
          {minutes}
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-xs font-medium tracking-wide text-zinc-300/80">
          <span>{dateLabel}</span>
          {showActiveTimer && (
            <>
              <span aria-hidden="true">·</span>
              <span className="flex items-center gap-1 font-mono-tabular text-amber-300">
                <Timer className="h-3 w-3" />
                <span>{timerValue}</span>
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
