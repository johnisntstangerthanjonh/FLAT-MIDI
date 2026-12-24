import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="fixed bottom-[max(8px,env(safe-area-inset-bottom))] left-[max(8px,env(safe-area-inset-left))] z-50 flex items-center gap-[6px] rounded-[var(--r-control)] bg-[var(--c-amber-surface)] border border-[var(--c-amber-border)] px-[8px] py-[4px] text-[10px] sm:text-[11px] font-semibold tracking-[0.04em] text-[var(--c-amber-fg)] shadow-[0_4px_14px_rgba(0,0,0,0.28)] pointer-events-none select-none"
    >
      <span
        aria-hidden="true"
        className="inline-block w-[6px] h-[6px] rounded-[var(--r-led)] hw-led-amber shrink-0"
      />
      <span>ОФФЛАЙН — РАБОТА ИЗ КЭША</span>
    </div>
  );
}
