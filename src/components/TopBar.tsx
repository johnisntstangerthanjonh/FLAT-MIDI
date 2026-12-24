import { useEffect, useRef, useState } from 'react';
import type { UsePWAInstallResult } from '../hooks/usePWAInstall';
import type { UsbMidiStatus } from '../midi/webMidiTransport';
import { THEME_OPTIONS, type AppTheme } from '../utils/theme';
import { PWAInstallButton } from './PWAInstallButton';

export type ControllerTab =
  | 'PADS'
  | 'KEYS'
  | 'XY'
  | 'FADERS'
  | 'CHORDS'
  | 'STRINGS'
  | 'ARP'
  | 'SEQ'
  | 'MOD'
  | 'BTNS'
  | 'SENSORS'
  | 'MCU'
  | 'SET';

const TABS: { id: ControllerTab; label: string }[] = [
  { id: 'PADS', label: 'PADS' },
  { id: 'KEYS', label: 'KEYS' },
  { id: 'XY', label: 'XY' },
  { id: 'FADERS', label: 'FADERS' },
  { id: 'CHORDS', label: 'CHORDS' },
  { id: 'STRINGS', label: 'STRINGS' },
  { id: 'ARP', label: 'ARP' },
  { id: 'SEQ', label: 'SEQ' },
  { id: 'MOD', label: 'MOD' },
  { id: 'BTNS', label: 'BTNS' },
  { id: 'SENSORS', label: 'SENSORS' },
  { id: 'MCU', label: 'MCU' },
  { id: 'SET', label: 'SET' },
];

interface TopBarProps {
  activeTab: ControllerTab;
  onSelectTab: (tab: ControllerTab) => void;
  usbStatus: UsbMidiStatus;
  sensorsActiveCount: number;
  arpRunning: boolean;
  seqRunning: boolean;
  modRunning: boolean;
  theme: AppTheme;
  onToggleTheme: () => void;
  pwa?: UsePWAInstallResult;
  onPanic: () => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  usbStatus,
  sensorsActiveCount,
  arpRunning,
  seqRunning,
  modRunning,
  theme,
  onToggleTheme,
  pwa,
  onPanic,
}: TopBarProps) {
  const [panicPressed, setPanicPressed] = useState(false);
  const tabRefs = useRef<Partial<Record<ControllerTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    const el = tabRefs.current[activeTab];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeTab]);

  const usbLabelFull =
    usbStatus === 'connected'
      ? 'USB: ON'
      : usbStatus === 'unsupported'
        ? 'USB: N/A'
        : usbStatus === 'denied'
          ? 'USB: ERR'
          : 'USB: OFF';

  const usbLabelShort =
    usbStatus === 'connected'
      ? 'ON'
      : usbStatus === 'unsupported'
        ? 'N/A'
        : usbStatus === 'denied'
          ? 'ERR'
          : 'OFF';

  const isConnected = usbStatus === 'connected';
  const nextTheme = theme === 'roland' ? 'studio' : 'roland';
  const currentMeta = THEME_OPTIONS[theme];

  return (
    <header className="h-[42px] [@media(max-height:460px)]:h-[38px] sm:h-[44px] w-full shrink-0 bg-[var(--c-header)] border-b border-[var(--c-line)] px-[4px] sm:px-[6px] flex items-center justify-between gap-[4px] sm:gap-[6px] select-none">
      <div className="relative flex-1 min-w-0 flex items-center">
        <nav
          aria-label="Контроллеры"
          className="flex-1 min-w-0 flex items-center gap-[3px] sm:gap-[4px] overflow-x-auto no-scrollbar pr-[14px]"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const isBgActive =
              !isActive &&
              ((tab.id === 'SENSORS' && sensorsActiveCount > 0) ||
                (tab.id === 'ARP' && arpRunning) ||
                (tab.id === 'SEQ' && seqRunning) ||
                (tab.id === 'MOD' && modRunning));

            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                type="button"
                aria-pressed={isActive}
                aria-label={tab.label}
                onClick={() => onSelectTab(tab.id)}
                className={`relative h-[30px] [@media(max-height:460px)]:h-[28px] sm:h-[32px] px-[7px] sm:px-[10px] text-[10px] sm:text-[11px] font-semibold tracking-[0.03em] whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-[4px] sm:gap-[5px] border rounded-[var(--r-control)] ${
                  isActive
                    ? 'bg-[var(--c-surface-hover)] text-[var(--c-fg-bright)] border-[var(--c-line-strong)] shadow-[var(--sh-btn)]'
                    : isBgActive
                      ? 'bg-[var(--c-amber-surface)] text-[var(--c-amber)] border-[var(--c-amber-border)]'
                      : 'bg-[var(--c-surface-alt)] text-[var(--c-muted)] border-[var(--c-line-subtle)] hover:text-[var(--c-fg)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block w-[4px] h-[4px] sm:w-[5px] sm:h-[5px] shrink-0 ${
                    isActive
                      ? 'hw-led-on'
                      : isBgActive
                        ? 'hw-led-amber'
                        : 'hw-led-off'
                  }`}
                />
                {tab.label}
              </button>
            );
          })}
        </nav>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 inset-y-0 w-[16px] bg-gradient-to-l from-[var(--c-header)] to-transparent"
        />
      </div>

      <div className="flex items-center gap-[3px] sm:gap-[5px] shrink-0">
        {pwa && <PWAInstallButton pwa={pwa} variant="compact" />}

        <button
          type="button"
          onClick={onToggleTheme}
          data-testid="theme-toggle"
          aria-label={`Переключить дизайн на ${THEME_OPTIONS[nextTheme].name}`}
          title={`Дизайн: ${currentMeta.name} (нажмите для сравнения)`}
          className="h-[30px] [@media(max-height:460px)]:h-[28px] sm:h-[32px] px-[6px] sm:px-[9px] hw-btn text-[10px] sm:text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-[4px]"
        >
          <span
            aria-hidden="true"
            style={{ backgroundColor: THEME_OPTIONS[nextTheme].swatchAccent }}
            className="inline-block w-[7px] h-[7px] rounded-full shrink-0 border border-black/20"
          />
          <span className="font-data">D{currentMeta.shortLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('SET')}
          aria-label={`Статус USB MIDI: ${usbLabelFull}. Открыть настройки`}
          data-usb-status={usbStatus}
          className={`h-[30px] [@media(max-height:460px)]:h-[28px] sm:h-[32px] px-[6px] sm:px-[10px] text-[10px] sm:text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-[4px] sm:gap-[5px] border rounded-[var(--r-control)] ${
            isConnected
              ? 'bg-[var(--c-green-surface)] text-[var(--c-fg)] border-[var(--c-green-border)]'
              : 'hw-btn text-[var(--c-muted)]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`inline-block w-[5px] h-[5px] rounded-[var(--r-led)] shrink-0 ${
              isConnected
                ? 'bg-[var(--c-green)]'
                : usbStatus === 'denied'
                  ? 'hw-led-red'
                  : 'hw-led-off'
            }`}
          />
          <span className="sm:hidden">{usbLabelShort}</span>
          <span className="hidden sm:inline">{usbLabelFull}</span>
        </button>

        <button
          type="button"
          onPointerDown={() => {
            setPanicPressed(true);
            onPanic();
          }}
          onPointerUp={() => setPanicPressed(false)}
          onPointerCancel={() => setPanicPressed(false)}
          onPointerLeave={() => setPanicPressed(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              setPanicPressed(true);
              onPanic();
            }
          }}
          onKeyUp={() => setPanicPressed(false)}
          className={`h-[30px] [@media(max-height:460px)]:h-[28px] sm:h-[32px] px-[7px] sm:px-[12px] text-[10px] sm:text-[11px] font-bold tracking-[0.04em] whitespace-nowrap shrink-0 cursor-pointer rounded-[var(--r-control)] border ${
            panicPressed
              ? 'bg-[var(--c-red)] text-white border-[var(--c-red)]'
              : 'bg-[var(--c-red-surface)] text-[var(--c-red-fg)] border-[var(--c-red-border)] hover:border-[var(--c-red)]'
          }`}
        >
          PANIC
        </button>
      </div>
    </header>
  );
}
