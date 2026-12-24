export type PwaPlatform = 'android' | 'ios' | 'desktop';

export interface PwaInstallInput {
  isInstalled: boolean;
  isInstallable: boolean;
  platform: PwaPlatform;
  isOnline: boolean;
  swReady: boolean;
}

export interface PwaGuideStep {
  title: string;
  detail: string;
}

export function detectPwaPlatform(userAgent: string): PwaPlatform {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function isPreviewEnvironment(hostname: string, isEmbedded: boolean): boolean {
  if (isEmbedded) return true;
  const host = hostname.toLowerCase();
  return host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
}

export function getPwaStatusSummary(input: PwaInstallInput): {
  modeLabel: string;
  cacheLabel: string;
  networkLabel: string;
  primaryActionLabel: string | null;
} {
  const modeLabel = input.isInstalled ? 'УСТАНОВЛЕНО (STANDALONE)' : 'БРАУЗЕР';
  const cacheLabel = input.swReady ? 'КЭШ ГОТОВ (ОФФЛАЙН)' : 'ОЖИДАНИЕ КЭША';
  const networkLabel = input.isOnline ? 'ОНЛАЙН' : 'ОФФЛАЙН';

  let primaryActionLabel: string | null = null;
  if (!input.isInstalled) {
    if (input.isInstallable) {
      primaryActionLabel = 'УСТАНОВИТЬ НА ANDROID';
    } else if (input.platform === 'ios') {
      primaryActionLabel = 'КАК УСТАНОВИТЬ (iOS)';
    } else if (input.platform === 'android') {
      primaryActionLabel = 'КАК УСТАНОВИТЬ (ANDROID)';
    } else {
      primaryActionLabel = 'УСТАНОВКА НА ANDROID';
    }
  }

  return {
    modeLabel,
    cacheLabel,
    networkLabel,
    primaryActionLabel,
  };
}

export function getInstallGuideSteps(platform: PwaPlatform): PwaGuideStep[] {
  if (platform === 'ios') {
    return [
      {
        title: '1. Откройте в Safari',
        detail: 'Откройте рабочую ссылку FLAT MIDI в браузере Safari при включённом интернете.',
      },
      {
        title: '2. Нажмите «Поделиться»',
        detail: 'В нижней панели Safari нажмите значок квадрата со стрелкой вверх.',
      },
      {
        title: '3. На экран «Домой»',
        detail: 'Выберите «На экран «Домой»» и подтвердите. После первого запуска кэш сохранится для оффлайн-работы.',
      },
    ];
  }

  return [
    {
      title: '1. Откройте в Chrome на Android',
      detail: 'Откройте опубликованную HTTPS-ссылку FLAT MIDI в Google Chrome (нужен интернет только для первого запуска).',
    },
    {
      title: '2. Установите на главный экран',
      detail: 'Нажмите меню «⋮» в правом верхнем углу Chrome → «Установить приложение» (или «Добавить на главный экран»).',
    },
    {
      title: '3. Запускайте оффлайн + USB-MIDI',
      detail: 'Запускайте FLAT MIDI с иконки на рабочем столе без интернета. Подключайте телефон по USB (режим MIDI) или через OTG-кабель.',
    },
  ];
}
