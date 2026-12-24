import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { UsePWAInstallResult } from '../hooks/usePWAInstall';
import { getInstallGuideSteps, getPwaStatusSummary } from '../utils/pwaStatus';

interface PWAInstallButtonProps {
  pwa: UsePWAInstallResult;
  variant?: 'panel' | 'compact';
}

export function PWAInstallButton({ pwa, variant = 'panel' }: PWAInstallButtonProps) {
  const isOnline = useOnlineStatus();
  const [showGuide, setShowGuide] = useState(false);

  const summary = getPwaStatusSummary({
    isInstalled: pwa.isInstalled,
    isInstallable: pwa.isInstallable,
    platform: pwa.platform,
    isOnline,
    swReady: pwa.swReady,
  });

  const guideSteps = getInstallGuideSteps(pwa.platform);

  const handlePrimaryClick = async () => {
    if (pwa.isInstallable) {
      await pwa.install();
      return;
    }
    setShowGuide(true);
  };

  if (variant === 'compact') {
    if (pwa.isInstalled || !pwa.isInstallable) return null;
    return (
      <button
        type="button"
        onClick={() => {
          void pwa.install();
        }}
        aria-label="Установить приложение FLAT MIDI"
        data-testid="pwa-install-topbar"
        className="h-[30px] [@media(max-height:460px)]:h-[28px] sm:h-[32px] px-[6px] sm:px-[9px] hw-btn-active text-[10px] sm:text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-[4px]"
      >
        <Download className="w-[12px] h-[12px] shrink-0" />
        <span className="hidden sm:inline">APP</span>
      </button>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-[8px]" data-testid="pwa-panel-content">
        <div className="grid grid-cols-3 gap-[4px] text-[10px] sm:text-[11px]">
          <div className="hw-well px-[6px] sm:px-[8px] py-[5px] sm:py-[6px] flex flex-col items-start gap-[2px] min-w-0">
            <span className="text-[8px] sm:text-[9px] text-[var(--c-muted)] tracking-[0.04em] truncate w-full">
              РЕЖИМ
            </span>
            <span className="font-semibold text-[var(--c-fg)] flex items-center gap-[4px] whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`inline-block w-[5px] h-[5px] rounded-[var(--r-led)] shrink-0 ${
                  pwa.isInstalled ? 'bg-[var(--c-green)]' : 'hw-led-off'
                }`}
              />
              {pwa.isInstalled ? 'PWA' : 'WEB'}
            </span>
          </div>

          <div className="hw-well px-[6px] sm:px-[8px] py-[5px] sm:py-[6px] flex flex-col items-start gap-[2px] min-w-0">
            <span className="text-[8px] sm:text-[9px] text-[var(--c-muted)] tracking-[0.04em] truncate w-full">
              КЭШ
            </span>
            <span className="font-semibold text-[var(--c-fg)] flex items-center gap-[4px] whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`inline-block w-[5px] h-[5px] rounded-[var(--r-led)] shrink-0 ${
                  pwa.swReady ? 'bg-[var(--c-green)]' : 'hw-led-amber'
                }`}
              />
              {pwa.swReady ? 'ГОТОВ' : 'ЖДИТЕ'}
            </span>
          </div>

          <div className="hw-well px-[6px] sm:px-[8px] py-[5px] sm:py-[6px] flex flex-col items-start gap-[2px] min-w-0">
            <span className="text-[8px] sm:text-[9px] text-[var(--c-muted)] tracking-[0.04em] truncate w-full">
              СЕТЬ
            </span>
            <span className="font-semibold text-[var(--c-fg)] flex items-center gap-[4px] whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`inline-block w-[5px] h-[5px] rounded-[var(--r-led)] shrink-0 ${
                  isOnline ? 'bg-[var(--c-green)]' : 'hw-led-amber'
                }`}
              />
              {summary.networkLabel}
            </span>
          </div>
        </div>

        {pwa.isPreview && !pwa.isInstalled && (
          <div
            data-testid="pwa-preview-warning"
            className="hw-well border-[var(--c-amber-border)] p-[8px] text-[11px] leading-[1.4] text-[#F2CE82]"
          >
            Открыта ссылка предпросмотра — Chrome поставит ярлык внешней оболочки без оффлайна.
            Чтобы установить именно FLAT MIDI, сначала опубликуйте приложение на отдельный
            HTTPS-адрес (или выгрузите сборку) и откройте его напрямую.
          </div>
        )}

        <p className="text-[11px] leading-[1.45] text-[var(--c-muted)]">
          Установите FLAT MIDI на главный экран Android: после первого запуска все контроллеры,
          пресеты и Web MIDI работают без интернета.
        </p>

        <div className="flex flex-wrap items-center gap-[6px]">
          {!pwa.isInstalled && summary.primaryActionLabel && (
            <button
              type="button"
              onClick={() => {
                void handlePrimaryClick();
              }}
              data-testid="pwa-install-btn"
              className="flex-1 min-w-[180px] h-[36px] px-[12px] hw-btn-active text-[11px] font-bold tracking-[0.03em] cursor-pointer flex items-center justify-center gap-[6px]"
            >
              {pwa.isInstallable ? (
                <Download className="w-[14px] h-[14px] shrink-0" />
              ) : (
                <Smartphone className="w-[14px] h-[14px] shrink-0" />
              )}
              {summary.primaryActionLabel}
            </button>
          )}

          {pwa.isInstalled && (
            <div className="flex-1 min-w-[180px] h-[36px] px-[12px] hw-well border-[var(--c-green-border)] text-[#77DB91] text-[11px] font-semibold flex items-center justify-center gap-[6px]">
              <WifiOff className="w-[14px] h-[14px] shrink-0" />
              {summary.modeLabel}
            </div>
          )}

          {(pwa.isInstallable || pwa.isInstalled) && (
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              data-testid="pwa-guide-btn"
              className="h-[36px] px-[10px] hw-btn text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              ИНСТРУКЦИЯ
            </button>
          )}
        </div>

        {pwa.offlineReadyNotice && (
          <div className="hw-well border-[var(--c-green-border)] px-[8px] py-[6px] flex items-center justify-between gap-[8px] text-[11px] text-[#77DB91]">
            <span>Кэш сохранён — можно запускать оффлайн</span>
            <button
              type="button"
              onClick={pwa.dismissOfflineReadyNotice}
              aria-label="Скрыть уведомление"
              className="text-[var(--c-muted)] hover:text-[var(--c-fg-bright)] cursor-pointer"
            >
              <X className="w-[14px] h-[14px]" />
            </button>
          </div>
        )}
      </div>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Установка FLAT MIDI на Android"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-[12px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            data-testid="pwa-guide-dialog"
            className="w-full max-w-[420px] hw-panel p-[14px] flex flex-col gap-[10px] shadow-[0_16px_48px_rgba(0,0,0,0.75)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-[8px] border-b border-[var(--c-line)] pb-[8px]">
              <h3 className="text-[12px] font-bold tracking-[0.06em] text-[var(--c-accent)]">
                {pwa.platform === 'ios'
                  ? 'ОФФЛАЙН-УСТАНОВКА НА iOS'
                  : 'ОФФЛАЙН-УСТАНОВКА НА ANDROID'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Закрыть инструкцию"
                className="h-[28px] w-[28px] hw-btn flex items-center justify-center cursor-pointer"
              >
                <X className="w-[14px] h-[14px]" />
              </button>
            </div>

            <div className="flex flex-col gap-[6px]">
              {guideSteps.map((step) => (
                <div key={step.title} className="hw-well p-[9px] flex flex-col gap-[3px]">
                  <span className="text-[11px] font-bold text-[var(--c-fg-bright)]">{step.title}</span>
                  <span className="text-[11px] leading-[1.4] text-[var(--c-well-muted)]">{step.detail}</span>
                </div>
              ))}
            </div>

            <div className="hw-well border-[var(--c-amber-border)] p-[8px] text-[10px] leading-[1.4] text-[#F2CE82]">
              Важно: для работы оффлайн и USB-MIDI нужен браузер Chrome на Android и HTTPS-адрес
              приложения.
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="h-[36px] w-full hw-btn-active text-[11px] font-bold cursor-pointer"
            >
              ПОНЯТНО
            </button>
          </div>
        </div>
      )}
    </>
  );
}
