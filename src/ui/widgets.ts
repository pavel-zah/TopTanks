import type Phaser from 'phaser';
import { THEME, textStyle, toPhaserColor } from './theme';

// Переиспользуемые Phaser-примитивы HUD в стиле Tank Stars:
// «пухлая» 3D-кнопка, тёмная полупрозрачная «таблетка» и хелперы мобильного масштаба.

export type Button3DScheme = 'fire' | 'secondary' | 'green' | 'danger' | 'gold';

export interface Button3DOptions {
  /** Центр кнопки по X в координатах сцены. */
  x: number;
  /** Центр кнопки по Y в координатах сцены. */
  y: number;
  width: number;
  height: number;
  label?: string;
  fontSize?: number;
  /** Цветовая схема; по умолчанию 'fire' (главная жёлтая кнопка). */
  scheme?: Button3DScheme;
  /** Радиус скругления; по умолчанию «таблетка» (height / 2). */
  radius?: number;
  onClick?: () => void;
  /** Ключ уже загруженной текстуры иконки (слева от подписи или по центру). */
  iconTexture?: string;
  /** Размер иконки по большей стороне; по умолчанию ~половина высоты кнопки. */
  iconSize?: number;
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
  /** Радиус скругления; по умолчанию height / 2. */
  radius?: number;
  /** Прозрачность всей «таблетки» (0..1); по умолчанию 1. */
  alpha?: number;
  /** Яркость внутренней кромки и верхнего блика (0.12–0.2); по умолчанию 0.16. */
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
}

// Геометрия и поведение 3D-кнопки.
const BUTTON_3D = {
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
  hitAlpha: 0.001,
} as const;

// Параметры подложки-«таблетки».
const PILL = {
  defaultBorderAlpha: 0.16,
  rimAlphaRatio: 0.6,
  glossInset: 3,
  glossHeightRatio: 0.28,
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
  fire: {
    top: UI.fireTop,
    bottom: UI.fireBottom,
    edge: UI.fireEdge,
    highlight: '#fff7c2',
    text: UI.fireText,
  },
  secondary: {
    top: UI.panelLight,
    bottom: UI.panel,
    edge: UI.panelEdge,
    highlight: '#d6ccff',
    text: UI.textLight,
  },
  green: {
    top: '#86efac',
    bottom: ACTORS.acid.mid,
    edge: ACTORS.acid.dark,
    highlight: '#dcfce7',
    text: UI.textLight,
  },
  danger: {
    top: ACTORS.enemy.light,
    bottom: ACTORS.enemy.dark,
    edge: ACTORS.enemy.shadow,
    highlight: '#ffe0e0',
    text: UI.textLight,
  },
  gold: {
    top: ACTORS.player.light,
    bottom: UI.gold,
    edge: ACTORS.player.shadow,
    highlight: '#fff7d6',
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
    return { color: 0x0f172a, alpha: 0.72 };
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
  const outerRadius = Math.max(0, Math.min(radiusOption ?? height / 2, width / 2, height / 2));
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
      Math.min(faceRadius, glossHeight / 2),
    );
  }
}

// Подложка-«таблетка»: тёмная заливка THEME.colors.ui.pill, внутренняя кромка и блик.
function drawPillBackground(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  radius: number,
  borderAlpha: number,
): void {
  const left = -width / 2;
  const top = -height / 2;
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));

  g.clear();
  g.fillStyle(PILL_FILL.color, PILL_FILL.alpha);
  g.fillRoundedRect(left, top, width, height, r);

  if (borderAlpha <= 0) {
    return;
  }

  // Тонкая светлая внутренняя кромка по контуру.
  const inset = 1;
  const innerRadius = Math.max(0, r - inset);
  g.lineStyle(1, 0xffffff, clamp01(borderAlpha * PILL.rimAlphaRatio));
  g.strokeRoundedRect(
    left + inset,
    top + inset,
    width - inset * 2,
    height - inset * 2,
    innerRadius,
  );

  // Верхний глянцевый блик.
  const glossInset = Math.min(PILL.glossInset, width / 4);
  const glossWidth = width - glossInset * 2;
  const glossHeight = Math.max(
    2,
    Math.min(height * PILL.glossHeightRatio, height - glossInset * 2 - 2),
  );

  if (glossWidth > 2 && glossHeight > 1) {
    g.fillStyle(0xffffff, borderAlpha);
    g.fillRoundedRect(
      left + glossInset,
      top + glossInset,
      glossWidth,
      glossHeight,
      Math.min(innerRadius, glossHeight / 2),
    );
  }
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

  const label = scene.add
    .text(0, 0, opts.label ?? '', textStyle(fontSize, scheme.text))
    .setOrigin(0.5, 0.5);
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
  const borderAlpha = clamp01(opts.borderAlpha ?? PILL.defaultBorderAlpha);
  const root = scene.add.container(opts.x, opts.y);
  const background = scene.add.graphics();
  root.add(background);

  let width = opts.width;
  let height = opts.height;

  const redraw = (): void => {
    drawPillBackground(background, width, height, opts.radius ?? height / 2, borderAlpha);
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
