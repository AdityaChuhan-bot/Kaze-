import { useEffect, useState } from 'react';

interface DesktopClockProps {
  visible: boolean;
}

export function DesktopClock({ visible }: DesktopClockProps) {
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

  return (
    <div
      className="pointer-events-none fixed bottom-8 left-8 z-20 select-none"
      aria-label="Desktop clock"
    >
      <div className="rounded-2xl bg-black/35 px-5 py-3.5 backdrop-blur-md border border-white/[0.07]">
        <div className="font-mono-tabular text-4xl font-medium tracking-tight text-white/92 leading-none">
          {hours}
          <span className="opacity-60">:</span>
          {minutes}
        </div>
        <div className="mt-1.5 text-xs font-medium tracking-wide text-zinc-300/80">
          {dateLabel}
        </div>
      </div>
    </div>
  );
}
