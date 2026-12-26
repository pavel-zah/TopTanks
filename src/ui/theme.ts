import type Phaser from 'phaser';

// Единая дизайн-система визуального редизайна (Tank Stars style):
// палитра по уровням «фон / земля / активные объекты», типографика и радиусы.
export const THEME = {
  fontFamily: '"Rubik", "Segoe UI", system-ui, sans-serif',
  fonts: { xs: 12, sm: 14, md: 18, lg: 24, xl: 36, xxl: 48 },
  radii: { sm: 6, md: 10, lg: 12, xl: 14 },
  colors: {
    bg: {
      skyTop: '#0b2c3d',
      skyMid: '#103c48',
      skyBottom: '#144b52',
      horizonGlow: '#28706e',
      hillsFar: '#113f47',
      hillsNear: '#16544d',
      tree: '#124a44',
      cloud: '#8fd3d6',
      sun: '#ffe9a8',
    },
    terrain: {
      base: '#6c417a',
      patchDark: '#5c3569',
      patchLight: '#7b4c8a',
      surface: '#9b5eb0',
      highlight: '#b876cf',
      scorched: '#3a2042',
      rock: '#4a5568',
      rockLight: '#64748b',
      rockDark: '#334155',
    },
    actors: {
      player: {
        main: '#ffcb2f',
        light: '#ffe680',
        dark: '#f59e0b',
        shadow: '#b45309',
        ink: '#4a2408',
      },
      enemy: {
        main: '#ff4b4b',
        light: '#ff8a8a',
        dark: '#dc2626',
        shadow: '#7f1d1d',
        ink: '#4a1010',
      },
      acid: {
        light: '#b9ffd0',
        main: '#4ade80',
        mid: '#16a34a',
        dark: '#14532d',
        deep: '#0b2e1a',
      },
      barrel: {
        main: '#d6452f',
        light: '#ff8a66',
        dark: '#8f2418',
        band: '#f3c969',
      },
      crate: {
        wood: '#a16207',
        woodLight: '#d4a24c',
        woodDark: '#713f12',
        metal: '#94a3b8',
        metalDark: '#475569',
        symbol: '#fff7e6',
      },
      projectile: {
        bazooka: '#ffb703',
        grenade: '#64748b',
        trail: '#e2e8f0',
      },
    },
    ui: {
      fireTop: '#ffe033',
      fireBottom: '#f59e0b',
      fireEdge: '#b45309',
      fireText: '#ffffff',
      hpPlayer: '#3b82f6',
      hpPlayerLight: '#93c5fd',
      hpEnemy: '#ef4444',
      hpEnemyLight: '#fca5a5',
      hpBack: '#0f172a',
      hpLag: '#ffffff',
      pill: 'rgba(12, 16, 26, 0.58)',
      pillSolid: '#0c101a',
      // Панель топлива в боевом HUD: плотнее обычных таблеток, в стиле блока оружия.
      fuelPanel: 'rgba(12, 16, 28, 0.78)',
      fuelTrack: '#0a101c',
      fuelHigh: '#4ade80',
      fuelMid: '#fbbf24',
      fuelLow: '#ef4444',
      panel: '#141b28',
      panelLight: '#263041',
      panelEdge: '#080c14',
      textLight: '#ffffff',
      textMuted: '#ffffff',
      textDark: '#1e293b',
      gold: '#ffcb2f',
      green: '#4ade80',
      red: '#ef4444',
      blue: '#3b82f6',
    },
  },
} as const;

// Порядок отрисовки слоёв сцены: фон -> земля -> объекты -> эффекты -> HUD -> результат.
export const DEPTH = {
  SKY: 0,
  CLOUDS: 1,
  HILLS_FAR: 2,
  HILLS_NEAR: 3,
  TERRAIN: 5,
  SHADOW: 6,
  BARRELS: 7,
  CRATES: 8,
  TANKS: 10,
  ACID: 12,
  PROJECTILE: 15,
  VFX: 20,
  OVERLAY_FX: 25,
  HUD_BACK: 30,
  HUD_GRAPHICS: 31,
  HUD_TEXT: 32,
  HUD_BUTTON: 33,
  HUD_TOP: 35,
  RESULT: 50,
} as const;

// '#rrggbb' -> число 0xrrggbb для API Phaser.
export function toPhaserColor(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

// Плотность пикселей для чётких canvas-текстов (не выше 2x).
export function textResolution(): number {
  if (typeof window === 'undefined') {
    return 1;
  }
  return Math.min(window.devicePixelRatio || 1, 2);
}

// Базовый TextStyle в шрифте Rubik; extra перекрывает любые поля стиля.
export function textStyle(
  sizePx: number,
  color: string,
  extra?: Partial<Phaser.Types.GameObjects.Text.TextStyle>,
): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: THEME.fontFamily,
    fontSize: `${sizePx}px`,
    color,
    fontStyle: 'bold',
    resolution: textResolution(),
    ...extra,
  };
}
