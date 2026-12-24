export type AppTheme = 'roland' | 'studio';

export const THEME_STORAGE_KEY = 'flat_midi_theme_v1';

export interface ThemeMeta {
  id: AppTheme;
  name: string;
  shortLabel: string;
  subtitle: string;
  themeColor: string;
  swatchBg: string;
  swatchPanel: string;
  swatchAccent: string;
  traceAccent: string;
  traceAmber: string;
  traceRed: string;
  traceIvory: string;
  traceGrid: string;
}

export const THEME_OPTIONS: Record<AppTheme, ThemeMeta> = {
  roland: {
    id: 'roland',
    name: 'ROLAND DARK',
    shortLabel: '1',
    subtitle: 'Тёмный графит · Вермилион',
    themeColor: '#121216',
    swatchBg: '#121216',
    swatchPanel: '#202028',
    swatchAccent: '#E85D26',
    traceAccent: '#E85D26',
    traceAmber: '#D99B26',
    traceRed: '#D64040',
    traceIvory: '#EAE5D7',
    traceGrid: '#22222B',
  },
  studio: {
    id: 'studio',
    name: 'STUDIO LIGHT',
    shortLabel: '2',
    subtitle: 'Светлый алюминий · Кобальт',
    themeColor: '#E4E2DC',
    swatchBg: '#E4E2DC',
    swatchPanel: '#FFFFFF',
    swatchAccent: '#0057FF',
    traceAccent: '#4D8BFF',
    traceAmber: '#F0A820',
    traceRed: '#EF5350',
    traceIvory: '#F2F1EC',
    traceGrid: '#2A2D36',
  },
};

export function parseStoredTheme(raw: string | null | undefined): AppTheme {
  return raw === 'studio' ? 'studio' : 'roland';
}

export function getNextTheme(current: AppTheme): AppTheme {
  return current === 'roland' ? 'studio' : 'roland';
}

export function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', THEME_OPTIONS[theme].themeColor);
  }
}
