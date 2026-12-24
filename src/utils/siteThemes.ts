export type SiteThemeId = 'original' | 'oscuro' | 'cian' | 'magenta' | 'solar';

export interface SiteThemeOption {
  id: SiteThemeId;
  label: string;
  swatch: string;
  ring: string;
}

export const SITE_THEMES: SiteThemeOption[] = [
  { id: 'original', label: 'Original', swatch: '#FFFFFF', ring: '#0B0D12' },
  { id: 'oscuro', label: 'Oscuro', swatch: '#0B101D', ring: '#22D3EE' },
  { id: 'cian', label: 'Cian', swatch: '#00A8C8', ring: '#00647A' },
  { id: 'magenta', label: 'Magenta', swatch: '#EE3B88', ring: '#AE0D58' },
  { id: 'solar', label: 'Solar', swatch: '#FFD13B', ring: '#B45309' },
];

export const SITE_THEME_STORAGE_KEY = 'ilumina_estudio_theme_v1';

export function loadSavedTheme(): SiteThemeId {
  try {
    const raw = window.localStorage.getItem(SITE_THEME_STORAGE_KEY);
    if (
      raw === 'original' ||
      raw === 'oscuro' ||
      raw === 'cian' ||
      raw === 'magenta' ||
      raw === 'solar'
    ) {
      return raw;
    }
    return 'original';
  } catch {
    return 'original';
  }
}
