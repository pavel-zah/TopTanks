# Контракты визуального редизайна (Tank Stars style)

Рабочий документ для параллельной реализации `tank_stars_style.md`.
Описывает модули, их публичные API и порядок интеграции, чтобы спринты
разрабатывались независимо и без конфликтов.

## Общие правила

- Не коммитить и не откатывать существующие незакоммиченные правки репозитория.
- Не добавлять npm-зависимости. Бюджет бандла: ~450–500 KB gzip.
- Стиль: 2 пробела, одинарные кавычки, `;`, `import type` для типов, комментарии по-русски.
- Числа визуала — в `THEME`, `DEPTH` или именованные константы модуля (не россыпью в коде).
- Модули `src/render/*`, `src/ui/*` не меняют игровую логику `src/game/core/*`.
- Каждый модуль обязан корректно переживать `scene.restart()` (уникальные ключи текстур,
  очистка в `destroy()`).

## Файлы и владельцы

| Модуль | Файл | Назначение |
|---|---|---|
| Theme | `src/ui/theme.ts` | Палитра, шрифты, радиусы, `DEPTH`, хелперы |
| Background | `src/render/BackgroundRenderer.ts` | Небо, облака, холмы, силуэты, параллакс |
| Terrain | `src/game/view/TerrainRenderer.ts` | Новый рендер рельефа (API совместим) |
| Acid | `src/render/AcidRenderer.ts` | Живая кислота (волна, пузырьки) |
| Sprites | `src/render/SpriteFactory.ts` | SVG-спрайты танков, бочек, ящиков, снарядов, иконок |
| VFX | `src/render/VfxManager.ts` | Пулы эффектов: вспышка, шлейф, взрыв, урон, искры |
| Widgets | `src/ui/widgets.ts` | 3D-кнопка, «таблетка», вспомогательные UI-примитивы |
| Mobile | `src/style.css`, `index.html` | Шрифт, safe-area, оверлей поворота экрана |

## `src/ui/theme.ts`

```ts
export const THEME = {
  fontFamily: '"Rubik", "Segoe UI", system-ui, sans-serif',
  fonts: { xs: 12, sm: 14, md: 18, lg: 24, xl: 36, xxl: 48 },
  radii: { sm: 8, md: 14, lg: 20, pill: 999 },
  colors: {
    bg: { skyTop, skyMid, skyBottom, horizonGlow, hillsFar, hillsNear, tree, cloud, sun },
    terrain: { base, patchDark, patchLight, surface, highlight, scorched, rock, rockLight, rockDark },
    actors: {
      player: { main, light, dark, shadow, ink },
      enemy: { main, light, dark, shadow, ink },
      acid: { light, main, mid, dark, deep },
      barrel: { main, light, dark, band },
      crate: { wood, woodLight, woodDark, metal, metalDark, symbol },
      projectile: { bazooka, grenade, trail },
    },
    ui: { fireTop, fireBottom, fireEdge, fireText, hpPlayer, hpPlayerLight, hpEnemy, hpEnemyLight,
          hpBack, hpLag, pill, pillSolid, panel, panelLight, panelEdge, textLight, textMuted,
          textDark, gold, green, red, blue },
  },
} as const;

export const DEPTH = {
  SKY: 0, CLOUDS: 1, HILLS_FAR: 2, HILLS_NEAR: 3,
  TERRAIN: 5, SHADOW: 6, BARRELS: 7, CRATES: 8,
  TANKS: 10, ACID: 12, PROJECTILE: 15,
  VFX: 20, OVERLAY_FX: 25,
  HUD_BACK: 30, HUD_GRAPHICS: 31, HUD_TEXT: 32, HUD_BUTTON: 33, HUD_TOP: 35,
  RESULT: 50,
} as const;

export function toPhaserColor(hex: string): number; // '#rrggbb' -> 0xrrggbb
export function textResolution(): number; // Math.min(devicePixelRatio || 1, 2)
export function textStyle(sizePx: number, color: string, extra?: Partial<Phaser.Types.GameObjects.Text.TextStyle>): Phaser.Types.GameObjects.Text.TextStyle;
```

Палитра — из `tank_stars_style.md` §3.1 (точные hex можно уточнять в пределах описанной гаммы).

## `src/render/BackgroundRenderer.ts`

```ts
export class BackgroundRenderer {
  constructor(scene: Phaser.Scene);
  /** dtMs — время кадра; слои параллакса сами читают тряску камеры (shakeEffect) или дрейфуют. */
  update(dtMs: number): void;
  destroy(): void;
}
```

- Создаёт слои на `DEPTH.SKY/CLOUDS/HILLS_FAR/HILLS_NEAR`.
- Небо — CanvasTexture с плавным вертикальным градиентом (без шва `y=150`) и подсветкой у горизонта.
- Облака — мягкие вытянутые силуэты, alpha 0.15–0.25, медленный дрейф.
- Холмы — кривые Безье; ближний слой — деревья, кусты, 1–2 столба ЛЭП, приглушённые.
- Параллакс слоёв 0.15 / 0.35 (в т.ч. лёгкое смещение при тряске камеры).
- Ключи текстур уникальны, при `destroy()` текстуры удаляются, если они созданы модулем.

## `src/game/view/TerrainRenderer.ts` + `src/render/AcidRenderer.ts`

`TerrainRenderer` сохраняет публичный API:

```ts
export interface CraterVisual { x: number; y: number; radius: number; }
export class TerrainRenderer {
  constructor(scene: Phaser.Scene, mask: TerrainMask);
  redraw(dirty: DirtyCells | null, crater?: CraterVisual): void;
  destroy(): void;
}
```

- Физическая маска не меняется. Визуал — CanvasTexture 960×640 (`TERRAIN_RENDER.textureKey`).
- Земля: паттерн из крупных скруглённых пластов (`roundRect`, без попиксельного шума) + сглаженная
  верхняя кромка (толстая кисть + тонкий блик), холмы по сглаженному массиву высот.
- Камень: отдельный паттерн с угловатыми гранями/прожилками.
- Кратер: при `redraw(dirty, crater)` перерисовать dirty-регион (с запасом), затем
  `source-atop` — обгорелая кромка `radius + 7`, `destination-out` — вырез `radius`
  (+ 2–3 смещённых малых кружка для неровности), `texture.refresh()`.
- Без `crater` — просто перерисовать регион по маске (совместимость).
- Кислоту `TerrainRenderer` больше не рисует (это делает `AcidRenderer`).

```ts
export class AcidRenderer {
  constructor(scene: Phaser.Scene, acidTopY: number);
  update(dtMs: number): void;
  destroy(): void;
}
```

- `DEPTH.ACID`; вертикальный градиент, яркая полупрозрачная кромка, синусоидальная волна,
  5–8 всплывающих и лопающихся пузырьков. Плавно и дёшево (один Graphics/CanvasTexture).

## `src/render/SpriteFactory.ts`

```ts
export interface TankSprites {
  root: Phaser.GameObjects.Container;   // ставится в (x, поверхность), depth DEPTH.TANKS
  body: Phaser.GameObjects.Image;       // корпус + гусеницы, origin (0.5, 1) у земли
  turret: Phaser.GameObjects.Container; // башня, pivot в (0, -TANK.turretPivotY) внутри root
  barrel: Phaser.GameObjects.Image;     // ствол в turret, origin слева-по-центру, смотрит вправо (+X)
  shadow: Phaser.GameObjects.Image;     // отдельный объект depth DEPTH.SHADOW (эллипс под гусеницами)
}

export class SpriteFactory {
  static preload(scene: Phaser.Scene): void; // scene.load.svg для всех ключей (2x), пропускать существующие
  static createTank(scene: Phaser.Scene, side: 'player' | 'enemy'): TankSprites;
  static createBarrel(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container;
  static createCrate(scene: Phaser.Scene, kind: 'medkit' | 'weapon' | 'utility', x: number, y: number):
    { root: Phaser.GameObjects.Container; canopy: Phaser.GameObjects.GameObject };
  static createProjectile(scene: Phaser.Scene, kind: 'rocket' | 'grenade'): Phaser.GameObjects.Image;
  static createWeaponIcon(scene: Phaser.Scene, weaponId: string, size?: number): Phaser.GameObjects.Image;
  static createPickupIcon(scene: Phaser.Scene, kind: 'medkit' | 'weapon' | 'utility', size?: number): Phaser.GameObjects.Image;
}
```

- SVG-строки в коде, без внешних файлов; палитра из `THEME`.
- Танк: 3 отдельных SVG (body/turret/barrel), игрок — золотой, враг — алый, разные силуэты.
  Детали: катки, гусеницы, люк, антенна, дульный тормоз, блики/градиенты, без чёрных обводок.
- Бочка: объёмный цилиндр с бликом и знаком огня. Ящик: 3 варианта (аптечка/оружие/утилита)
  с объёмными уголками и иконкой; купол парашюта со стропами (можно скрывать `canopy.setVisible`).
- Иконки оружия: `bazooka`, `grenade`, `shotgun` (fallback для остальных id).
- Снаряды: `rocket` (базука/дробовик-трассер) и `grenade`.
- Геометрия совместима с логикой: точка дула = pivot `(0,-TANK.turretPivotY)` + `TANK.barrelLength + TANK.barrelTipOffset`
  вдоль оси ствола; ствол визуально ~50 px от pivot; корпус не выше ~45 px.
- `SpriteFactory.preload` вызывается из `GameScene.preload()`.

## `src/render/VfxManager.ts`

```ts
export class VfxManager {
  constructor(scene: Phaser.Scene, options?: { isShakeEnabled?: () => boolean });
  update(dtMs: number): void;
  /** Дульная вспышка; angleDeg — угол прицела (0° вправо, 90° вверх). */
  muzzleFlash(x: number, y: number, angleDeg: number): void;
  /** Шлейф снаряда; внутри троттлинг 25–35 мс, вызывать можно каждый кадр. */
  spawnProjectileTrail(x: number, y: number, kind: 'rocket' | 'grenade'): void;
  /** Многослойный взрыв (вспышка, ударная волна, огненные шары, дым, искры, осыпь) + тряска камеры. */
  explosion(x: number, y: number, radius: number): void;
  damageText(x: number, y: number, damage: number, kind?: 'normal' | 'crit' | 'heal'): void;
  pickupText(x: number, y: number, text: string, color?: string): void;
  acidSplash(x: number, y: number): void;
  tracer(x1: number, y1: number, x2: number, y2: number): void;
  destroy(): void;
}
```

- Пулы объектов/частиц, без создания Phaser-объектов каждый кадр; `update(dtMs)` двигает частицы.
- Тряска: `duration 180–260 ms`, `intensity 0.008–0.014`, масштаб от радиуса; учитывать `isShakeEnabled`.
- Глубины: `DEPTH.VFX` / `DEPTH.OVERLAY_FX`; цвета и шрифт из `THEME`.
- Звук не трогает (его вызывает `GameScene`).

## `src/ui/widgets.ts`

Экспортирует минимум:

```ts
export function create3DButton(scene, opts): Button3D; // фон-градиент/тень-грань, верхний блик, label, нажатие
export function createPill(scene, opts): PinPill;      // тёмная полупрозрачная «таблетка» (Graphics)
```

Точные типы — на усмотрение автора, но с методами `setEnabled`, `setLabel` и корректным `destroy()`.
Интегратор HUD читает фактический API файла.

## Порядок работ

1. **Волна 0:** `theme.ts`, шрифт Rubik, `config.ts`, `style.css`, `index.html`.
2. **Волна 1 (параллельно):** BackgroundRenderer, TerrainRenderer+AcidRenderer, SpriteFactory,
   VfxManager, widgets + мобильный CSS/оверлей.
3. **Волна 2 (последовательно, каждая трогает `GameScene.ts`):**
   I1 — фундамент+фон; I2 — рельеф+кислота; I3 — танки/объекты; I4 — VFX; I5 — HUD/результат/адаптив.
