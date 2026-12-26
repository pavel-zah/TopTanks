import type Phaser from 'phaser';
import { THEME, textStyle, toPhaserColor } from './theme';

// Переиспользуемые Phaser-примитивы HUD: скруглённая 3D-кнопка, тёмная
// полупрозрачная scrim-подложка и хелперы мобильного масштаба.

export type Button3DScheme =
  | 'fire'
  | 'fireAction'
  | 'secondary'
  | 'green'
  | 'danger'
  | 'gold';

/** Векторные иконки компактных HUD-кнопок (пауза — две полосы, обзор — глаз). */
export type ButtonGlyph = 'pause' | 'overview';

export interface Button3DOptions {
  /** Центр кнопки по X в координатах сцены. */
  x: number;
  /** Центр кнопки по Y в координатах сцены. */
  y: number;
  width: number;
  height: number;
  label?: string;
  fontSize?: number;
  /** Цветовая схема; по умолчанию 'fire' (главная зелёная кнопка). */
  scheme?: Button3DScheme;
  /** Радиус скругления; по умолчанию 12, ограничивается шкалой 6–14. */
  radius?: number;
  onClick?: () => void;
  /** Ключ уже загруженной текстуры иконки (слева от подписи или по центру). */
  iconTexture?: string;
  /** Размер иконки по большей стороне; по умолчанию ~половина высоты кнопки. */
  iconSize?: number;
  /** Векторная иконка вместо подписи (для квадратных сенсорных кнопок HUD). */
  glyph?: ButtonGlyph;
  enabled?: boolean;
}

export interface Button3D {
  root: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image | null;
  /** Невидимый хитбокс кнопки: для кнопок с удержанием (pointerdown/up/out). */
  hitArea: Phaser.GameObjects.Rectangle;
  setEnabled(enabled: boolean): void;
  setLabel(text: string): void;
  setVisible(visible: boolean): void;
  setPosition(x: number, y: number): void;
  destroy(): void;
}

export interface PillOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Радиус скругления; по умолчанию 10 (не капсула). */
  radius?: number;
  /** Прозрачность всей подложки (0..1); по умолчанию 1. */
  alpha?: number;
  /** CSS-цвет подложки; по умолчанию THEME.colors.ui.pill. */
  fill?: string;
  /** Оставлен для совместимости API: подложка рисуется без рамки и блика. */
  borderAlpha?: number;
}

export interface Pill {
  root: Phaser.GameObjects.Container;
  background: Phaser.GameObjects.Graphics;
  setSize(width: number, height: number): void;
  setVisible(visible: boolean): void;
  destroy(): void;
}

interface ButtonSchemeColors {
  top: string;
  bottom: string;
  edge: string;
  highlight: string;
  text: string;
  /** Тёмная обводка подписи для читаемости на светлой заливке (например, жёлтой «ОГОНЬ!»). */
  textStroke?: string;
}

// Геометрия и поведение 3D-кнопки.
const BUTTON_3D = {
  defaultRadius: 12,
  maxRadius: 14,
  edgeDepth: 5,
  pressOffset: 3,
  highlightAlpha: 0.35,
  disabledAlpha: 0.5,
  iconGap: 8,
  iconSizeRatio: 0.5,
  fontSizeRatio: 0.42,
  minFontSize: 12,
  maxFontSize: 48,
  glossHeightRatio: 0.34,
  glossRadius: 6,
  hitAlpha: 0.001,
} as const;

// Параметры подложки HUD (чистое затемнение без рамки и блика).
const PILL = {
  defaultRadius: 10,
} as const;

// Порог мобильного HUD: сенсорный экран компактнее десктопного.
const HUD_SCALE = {
  touch: 1.25,
  narrowWidth: 1024,
  narrowHeight: 700,
} as const;

const UI = THEME.colors.ui;
const ACTORS = THEME.colors.actors;

// Оттенки схем кнопок: светлый верх -> основной цвет -> тёмная нижняя грань.
const BUTTON_SCHEMES: Record<Button3DScheme, ButtonSchemeColors> = {
  // Основная зелёная схема меню/паузы/результата.
  fire: {
    top: UI.green,
    bottom: ACTORS.acid.mid,
    edge: ACTORS.acid.dark,
    highlight: '#ffffff',
    text: UI.textLight,
  },
  // Боевая кнопка «ОГОНЬ!» в HUD: сочный жёлтый градиент THEME.ui.fire* и тёмная обводка текста.
  fireAction: {
    top: UI.fireTop,
    bottom: UI.fireBottom,
    edge: UI.fireEdge,
    highlight: '#fff7d6',
    text: UI.fireText,
    textStroke: '#7c2d12',
  },
  secondary: {
    top: UI.panelLight,
    bottom: UI.panel,
    edge: UI.panelEdge,
    highlight: '#ffffff',
    text: UI.textLight,
  },
  green: {
    top: '#86efac',
    bottom: ACTORS.acid.mid,
    edge: ACTORS.acid.dark,
    highlight: '#ffffff',
    text: UI.textLight,
  },
  danger: {
    top: ACTORS.enemy.light,
    bottom: ACTORS.enemy.dark,
    edge: ACTORS.enemy.shadow,
    highlight: '#ffffff',
    text: UI.textLight,
  },
  gold: {
    top: ACTORS.player.light,
    bottom: UI.gold,
    edge: ACTORS.player.shadow,
    highlight: '#ffffff',
    text: UI.textLight,
  },
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

// Разбор CSS-строки rgba(...) из THEME в числовой цвет и альфу для Graphics.
function parseRgba(css: string): { color: number; alpha: number } {
  const match = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(css);
  if (!match) {
    return { color: 0x0c101a, alpha: 0.58 };
  }

  const r = Number(match[1] ?? 0);
  const g = Number(match[2] ?? 0);
  const b = Number(match[3] ?? 0);
  const parsedAlpha = match[4] !== undefined ? Number(match[4]) : 1;
  return {
    color: (r << 16) | (g << 8) | b,
    alpha: Number.isFinite(parsedAlpha) ? clamp01(parsedAlpha) : 1,
  };
}

const PILL_FILL = parseRgba(THEME.colors.ui.pill);

// Слои кнопки: тёмная нижняя грань -> градиентная лицевая часть -> верхний блик.
function drawButtonSurface(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  radiusOption: number | undefined,
  scheme: ButtonSchemeColors,
): void {
  const edgeDepth = BUTTON_3D.edgeDepth;
  const left = -width / 2;
  const top = -height / 2;
  const faceHeight = Math.max(1, height - edgeDepth);
  const outerRadius = Math.max(
    0,
    Math.min(
      radiusOption ?? BUTTON_3D.defaultRadius,
      BUTTON_3D.maxRadius,
      width / 2,
      height / 2,
    ),
  );
  const faceRadius = Math.min(outerRadius, faceHeight / 2);

  g.clear();

  // 1. Тёмная нижняя грань — «толщина» кнопки.
  g.fillStyle(toPhaserColor(scheme.edge), 1);
  g.fillRoundedRect(left, top, width, height, outerRadius);

  // 2. Лицевая часть: вертикальный градиент (в Canvas-рендере останется нижний тон).
  const topColor = toPhaserColor(scheme.top);
  const bottomColor = toPhaserColor(scheme.bottom);
  g.fillStyle(bottomColor, 1);
  g.fillGradientStyle(topColor, topColor, bottomColor, bottomColor, 1, 1, 1, 1);
  g.fillRoundedRect(left, top, width, faceHeight, faceRadius);

  // 3. Светлый верхний блик-полоска с мягкой прозрачностью.
  const glossInset = Math.max(3, Math.min(6, width * 0.04));
  const glossTop = Math.max(2, Math.min(4, faceHeight * 0.08));
  const glossHeight = Math.min(
    faceHeight * BUTTON_3D.glossHeightRatio,
    faceHeight - glossTop - 4,
  );
  const glossWidth = width - glossInset * 2;

  if (glossWidth > 4 && glossHeight > 2) {
    g.fillStyle(toPhaserColor(scheme.highlight), BUTTON_3D.highlightAlpha);
    g.fillRoundedRect(
      left + glossInset,
      top + glossTop,
      glossWidth,
      glossHeight,
      Math.min(faceRadius, BUTTON_3D.glossRadius),
    );
  }
}

// Пропорции векторных иконок компактных кнопок HUD (от высоты кнопки).
const GLYPH = {
  color: 0xf8fafc,
  sizeRatio: 0.46,
  lineWidthRatio: 0.055,
  pauseBarWidthRatio: 0.26,
  pauseBarHeightRatio: 0.72,
  pauseBarGapRatio: 0.18,
  eyeWidthRatio: 1.15,
  eyeHeightRatio: 0.64,
  pupilRadiusRatio: 0.24,
} as const;

// Рисует иконку паузы (две вертикальные полосы) или обзора (глаз) по центру (0,0).
function drawButtonGlyph(
  g: Phaser.GameObjects.Graphics,
  glyph: ButtonGlyph,
  buttonHeight: number,
): void {
  const size = Math.max(12, buttonHeight * GLYPH.sizeRatio);
  g.clear();
  if (glyph === 'pause') {
    const barWidth = size * GLYPH.pauseBarWidthRatio;
    const barHeight = size * GLYPH.pauseBarHeightRatio;
    const gap = size * GLYPH.pauseBarGapRatio;
    g.fillStyle(GLYPH.color, 1);
    g.fillRoundedRect(-gap / 2 - barWidth, -barHeight / 2, barWidth, barHeight, barWidth * 0.3);
    g.fillRoundedRect(gap / 2, -barHeight / 2, barWidth, barHeight, barWidth * 0.3);
    return;
  }
  const eyeWidth = size * GLYPH.eyeWidthRatio;
  const eyeHeight = size * GLYPH.eyeHeightRatio;
  const lineWidth = Math.max(2, buttonHeight * GLYPH.lineWidthRatio);
  g.lineStyle(lineWidth, GLYPH.color, 1);
  g.strokeEllipse(0, 0, eyeWidth, eyeHeight, 18);
  g.fillStyle(GLYPH.color, 1);
  g.fillCircle(0, 0, size * GLYPH.pupilRadiusRatio);
}

// Подложка HUD: чистое тёмное затемнение (Dark Scrim) без рамки и верхнего блика.
function drawPillBackground(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  radius: number,
  fill: { color: number; alpha: number } = PILL_FILL,
): void {
  const left = -width / 2;
  const top = -height / 2;
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));

  g.clear();
  g.fillStyle(fill.color, fill.alpha);
  g.fillRoundedRect(left, top, width, height, r);
}

/** Сенсорный ввод: coarse-указатель или поддержка тач-точек (телефоны и планшеты). */
export function isCoarsePointer(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return coarse || touch;
}

/** Масштаб HUD: 1.25 на сенсорных экранах компактнее десктопа, иначе 1. */
export function getHudScale(): number {
  if (typeof window === 'undefined' || !isCoarsePointer()) {
    return 1;
  }
  const compact =
    window.innerWidth < HUD_SCALE.narrowWidth || window.innerHeight < HUD_SCALE.narrowHeight;
  return compact ? HUD_SCALE.touch : 1;
}

/**
 * «Пухлая» 3D-кнопка: тёмная нижняя грань, градиентная лицевая часть, верхний блик,
 * опциональная иконка и подпись Rubik bold. Контейнер root позиционируется в (x, y) как центр.
 */
export function create3DButton(scene: Phaser.Scene, opts: Button3DOptions): Button3D {
  const scheme = BUTTON_SCHEMES[opts.scheme ?? 'fire'];
  const { width, height } = opts;
  const fontSize =
    opts.fontSize ??
    Math.max(
      BUTTON_3D.minFontSize,
      Math.min(BUTTON_3D.maxFontSize, Math.round(height * BUTTON_3D.fontSizeRatio)),
    );

  const root = scene.add.container(opts.x, opts.y);
  root.setSize(width, height);

  // Визуальные слои живут в отдельном контейнере, чтобы «вдавливаться» при нажатии.
  const visual = scene.add.container(0, 0);
  const background = scene.add.graphics();
  drawButtonSurface(background, width, height, opts.radius, scheme);
  visual.add(background);

  const glyph = opts.glyph ?? null;
  const label = scene.add
    .text(0, 0, glyph ? '' : (opts.label ?? ''), textStyle(fontSize, scheme.text))
    .setOrigin(0.5, 0.5);
  if (scheme.textStroke) {
    label.setStroke(scheme.textStroke, Math.max(2, Math.round(fontSize * 0.16)));
  }
  let glyphGraphics: Phaser.GameObjects.Graphics | null = null;
  if (glyph) {
    glyphGraphics = scene.add.graphics();
    drawButtonGlyph(glyphGraphics, glyph, height);
    visual.add(glyphGraphics);
  }
  visual.add(label);

  let icon: Phaser.GameObjects.Image | null = null;
  let iconSize = 0;
  if (opts.iconTexture) {
    icon = scene.add.image(0, 0, opts.iconTexture).setOrigin(0.5, 0.5);
    iconSize = opts.iconSize ?? Math.round(height * BUTTON_3D.iconSizeRatio);
    const maxSide = Math.max(icon.width, icon.height, 1);
    icon.setScale(iconSize / maxSide);
    visual.add(icon);
  }

  root.add(visual);

  // Невидимый хитбокс остаётся на месте, пока визуал «вдавливается» вниз.
  const hitbox = scene.add
    .rectangle(0, 0, width, height, 0x000000, BUTTON_3D.hitAlpha)
    .setInteractive({ useHandCursor: true });
  root.add(hitbox);

  const centerY = -BUTTON_3D.edgeDepth / 2;

  // Центрирует иконку и подпись по горизонтали и вертикали лицевой части.
  const layoutContent = (): void => {
    if (glyphGraphics) {
      glyphGraphics.setPosition(0, centerY);
      label.setVisible(false);
      return;
    }
    const hasLabel = label.text.length > 0;
    const hasIcon = icon !== null;
    const gap = hasIcon && hasLabel ? BUTTON_3D.iconGap : 0;
    const iconWidth = hasIcon ? iconSize : 0;
    const labelWidth = hasLabel ? label.width : 0;
    const totalWidth = iconWidth + gap + labelWidth;
    let cursorX = -totalWidth / 2;

    if (icon) {
      icon.setPosition(cursorX + iconWidth / 2, centerY);
      cursorX += iconWidth + gap;
    }

    label.setVisible(hasLabel);
    if (hasLabel) {
      label.setPosition(cursorX + labelWidth / 2, centerY);
    }
  };

  layoutContent();

  let enabled = opts.enabled ?? true;
  let pressed = false;

  const applyVisualState = (): void => {
    visual.setY(pressed ? BUTTON_3D.pressOffset : 0);
    root.setAlpha(enabled ? 1 : BUTTON_3D.disabledAlpha);
  };

  const applyInputState = (): void => {
    if (hitbox.input) {
      hitbox.input.enabled = enabled;
    }
  };

  const release = (): void => {
    if (!pressed) {
      return;
    }
    pressed = false;
    applyVisualState();
  };

  hitbox.on('pointerdown', () => {
    if (!enabled) {
      return;
    }
    pressed = true;
    applyVisualState();
    opts.onClick?.();
  });
  hitbox.on('pointerup', release);
  hitbox.on('pointerout', release);

  applyVisualState();
  applyInputState();

  let destroyed = false;

  return {
    root,
    background,
    label,
    icon,
    hitArea: hitbox,
    setEnabled(next: boolean): void {
      enabled = next;
      if (!enabled) {
        pressed = false;
      }
      applyVisualState();
      applyInputState();
    },
    setLabel(text: string): void {
      // Кнопки с векторной иконкой не показывают текстовую подпись.
      if (glyph) {
        return;
      }
      label.setText(text);
      layoutContent();
    },
    setVisible(visible: boolean): void {
      if (!visible) {
        pressed = false;
        applyVisualState();
      }
      root.setVisible(visible);
    },
    setPosition(x: number, y: number): void {
      root.setPosition(x, y);
    },
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      root.destroy();
    },
  };
}

/**
 * Тёмная полупрозрачная «таблетка» под числа и подписи.
 * Контейнер root позиционируется в (x, y) как центр.
 */
export function createPill(scene: Phaser.Scene, opts: PillOptions): Pill {
  const root = scene.add.container(opts.x, opts.y);
  const background = scene.add.graphics();
  root.add(background);

  let width = opts.width;
  let height = opts.height;
  const fill = opts.fill ? parseRgba(opts.fill) : PILL_FILL;

  const redraw = (): void => {
    drawPillBackground(background, width, height, opts.radius ?? PILL.defaultRadius, fill);
    root.setSize(width, height);
  };

  redraw();

  if (opts.alpha !== undefined) {
    root.setAlpha(clamp01(opts.alpha));
  }

  return {
    root,
    background,
    setSize(nextWidth: number, nextHeight: number): void {
      width = nextWidth;
      height = nextHeight;
      redraw();
    },
    setVisible(visible: boolean): void {
      root.setVisible(visible);
    },
    destroy(): void {
      root.destroy();
    },
  };
}
