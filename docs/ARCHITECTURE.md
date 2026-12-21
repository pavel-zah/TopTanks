# Архитектура TopTanks

Документ ведём с ДЗ2. Здесь два раздела: **как устроен код сейчас (ДЗ1)** и **целевая
структура ДЗ2** — она пока не реализована и помечена как план.

Статус на срез 1 подготовки к ДЗ2:
- добавлены только контракты и данные: `src/game/configs/` (типы + seed-конфиги оружия,
  ботов, уровней) и `src/game/core/events.ts` (реестр событий аналитики);
- `AnalyticsService` использует типы событий из `core/events.ts`;
- `GameScene`, `terrain`, `constants`, `config`, `main` не менялись — бой работает как в ДЗ1;
- новые конфиги и `core/events.ts` (кроме типов в аналитике) к сцене **не подключены**.

## 1. Как есть сейчас (ДЗ1)

### 1.1. Схема

```mermaid
flowchart TD
    Main["main.ts"] --> Platform["createPlatformAdapter()<br/>PlatformAdapter.ts<br/>MockPlatformAdapter (localStorage)"]
    Main --> Config["createGame('game')<br/>config.ts → Phaser.Game"]
    Config --> Scene["GameScene.ts<br/>Phaser.Scene"]
    Scene --> Constants["constants.ts<br/>GAME, COLORS, TERRAIN, TANK, AIM, PROJECTILE, AI"]
    Scene --> Terrain["terrain.ts<br/>Terrain: 1D-сетка высот"]
    Scene --> Analytics["services/AnalyticsService.ts<br/>analytics.track()"]
    Scene --> Phaser["Phaser 4:<br/>ввод, update, графика, твины, таймеры"]
    Analytics --> Events["core/events.ts (срез 1)<br/>типы AnalyticsEvent / AnalyticsParams"]
    Analytics -. "console.debug (DEV) / ym() при ID > 0" .-> Console["Консоль / Яндекс Метрика"]

    Configs["configs/ (срез 1)<br/>types.ts, weapons.ts, bots.ts, levels.ts"] -. "пока не импортируются" .-> Scene
```

### 1.2. Текстовое описание

**Точка входа (`src/main.ts`)**
- подключает `style.css`;
- создаёт платформенный адаптер `createPlatformAdapter()` и вызывает `void platform.init()`
  (сейчас это `MockPlatformAdapter` на `localStorage`, сцена его не использует);
- вызывает `createGame('game')` из `src/game/config.ts`.

**Конфигурация Phaser (`src/game/config.ts`)**
- создаёт `Phaser.Game` (`Phaser.AUTO`) с размерами из `GAME`, фоном из `COLORS.sky`,
  масштабированием `FIT`/`CENTER_BOTH` и единственной сценой `GameScene`;
- ассетов, прелоада и дополнительных сцен нет.

**Сцена (`src/game/GameScene.ts`) — вся логика боя в одном классе**
- Состояние боя — локальный тип
  `BattleState = 'aiming' | 'flying' | 'enemyTurn' | 'resolving' | 'gameOver'`.
  Поля сцены: рельеф, `Graphics`-слои, два `TankView`, HP/углы/сила, точность и множитель
  урона ИИ, HUD, слой результата, клавиши и ссылка на снаряд.
- `create()`: `resetState()` → фон → `new Terrain()` и отрисовка → танки → HUD → слой
  результата → `bindInput()` → начальный статус → `analytics.track('battle_start')` →
  подписка на `SHUTDOWN`.
- `update(time, delta)`: `dt = min(delta / 1000, 0.05)`.
  - в `aiming`: ввод прицела (`handleAimInput`), поворот ствола, текст угла/силы, пунктирная
    траектория (`drawTrajectory`), `Пробел` → `launchShot('player')`;
  - в `flying`: `updateProjectile(dt)` (4 подшага, гравитация, проверка попадания в танк,
    выхода за экран и касания рельефа);
  - в `gameOver`: `R` → `restartBattle()`.
- Ввод:
  - мышь/палец — `pointerdown`/`pointermove` → `handlePointerAim` (только в `aiming`, не по HUD);
  - клавиатура — стрелки и `WASD` меняют угол/силу, `Пробел` — выстрел, `R` — рестарт;
  - кнопка «ОГОНЬ!» и кнопка «ЗАНОВО» — `pointerdown`.
- Выстрел и урон:
  - `launchShot(owner)` считает дуло и скорость от угла/силы, переводит сцену в `flying`,
    создаёт снаряд, отправляет `shot_player`/`shot_enemy`;
  - `updateProjectile` при попадании/касании земли вызывает `resolveExplosion()`:
    `spawnExplosion()` (тряска камеры, вспышка, 10 частиц), `applyDamage()` (прямое 45 или
    сплэш 32→8 в радиусе 72), `terrain.destroyAt(x, 64)`, перерисовка рельефа,
    `syncTankGround()`, `updateHud()`, затем `endBattle()` или `finishTurn()` по таймеру;
  - `applyDamage()` уменьшает HP и отправляет `hit_tank`; `resolveMiss()` ведёт к `finishTurn()`.
- Ход:
  - `finishTurn()` после выстрела игрока переводит в `enemyTurn`, через `AI.turnDelayMs`
    вызывает `findEnemyShot()` (перебор углов/сил с симуляцией `simulateEnemyShot()` и шумом
    по `AI.accuracy`), затем через `AI.shotDelayMs` → `launchShot('enemy')`;
  - после выстрела врага возвращает `aiming`.
- Конец боя и рестарт:
  - `endBattle(playerWon)` показывает слой результата и отправляет `battle_end`;
  - `restartBattle()` отправляет `battle_restart` и вызывает `this.scene.restart()`
    (`create()` заново создаёт объекты и сбрасывает состояние).
- Ограничения текущего кода: нет 2D-маски, ветра, движения, топлива, retreat-фазы, оружия из
  конфигов, ботов-профилей, Sudden Death; ходы держатся на локальных `state` и `time.delayedCall`.

**Рельеф (`src/game/terrain.ts`)**
- `Terrain` хранит массив высот по колонкам (`TERRAIN.cellWidth = 8` px);
- `heightAt(x)` — высота поверхности в точке;
- `destroyAt(centerX, radius)` — поднимает высоты (опускает грунт) в пределах радиуса;
- `draw(graphics)` — рисует грунт и кромку через `Graphics` (импортирует Phaser ради
  `Phaser.Math.Clamp` и типа `Graphics`);
- типов грунта (камня/бетона) и кислоты нет.

**Константы (`src/game/constants.ts`)**
- `GAME`, `COLORS`, `TERRAIN`, `TANK`, `AIM`, `PROJECTILE`, `AI` — все числа и цвета ДЗ1.

**Аналитика (`src/game/services/AnalyticsService.ts`)**
- `analytics.track(event, params)` — в DEV пишет `console.debug`, при `METRICA_COUNTER_ID > 0`
  и наличии `window.ym` отправляет `reachGoal`;
- типы `AnalyticsEvent`/`AnalyticsParams` теперь берутся из `src/game/core/events.ts`;
- события ДЗ1: `battle_start`, `shot_player`, `shot_enemy`, `hit_tank`, `battle_end`,
  `battle_restart`.

**Платформа (`src/game/platform/PlatformAdapter.ts`)**
- интерфейс `PlatformAdapter` (`name`, `init`, `load`, `save`) и `MockPlatformAdapter` на
  `localStorage`; создаётся в `main.ts`, для будущего VK-адаптера.

**Каркас среза 1 (пока не подключён к бою)**
- `src/game/configs/types.ts` — union-типы и `WeaponConfig`, `LevelConfig`, `BotProfile`;
- `src/game/configs/weapons.ts`, `bots.ts`, `levels.ts`, `index.ts` — seed-данные;
- `src/game/core/events.ts` — `ANALYTICS_EVENTS`, `AnalyticsEvent`, `AnalyticsParams`.

## 2. Целевая структура (план ДЗ2, ещё не реализовано)

### 2.1. Структура файлов

```text
src/game/
  constants.ts            # числа/цвета, общие для view и core
  configs/                # data-driven данные (ГДД §10.2)
    types.ts              # [срез 1] типы WeaponConfig / LevelConfig / BotProfile и др.
    weapons.ts            # [срез 1] WeaponConfig[]
    bots.ts               # [срез 1] BotProfile[]
    levels.ts             # [срез 1] LevelConfig[]
    index.ts              # [срез 1] реэкспорт
  core/                   # БЕЗ Phaser, детерминированное, проверяется без браузера
    terrainMask.ts        # [план] 2D-маска: грунт/камень/пусто, кратеры, кислота
    ballistics.ts         # [план] полёт, избирательный ветер, рикошет, таймер, хитскан
    turnState.ts          # [план] TURN_START → PLAYER_CONTROL → PROJECTILE_SIM → RETREAT → TURN_END
    damage.ts             # [план] урон, отбрасывание, fall damage, ring-out
    bot.ts                # [план] ошибка, пристрелка, веса архетипов
    events.ts             # [срез 1] имена событий аналитики
  view/                   # [план] Phaser: рендер, ввод, HUD, эффекты
  services/
    AnalyticsService.ts   # [есть] приём событий из core/events
  platform/
    PlatformAdapter.ts    # [есть] mock/localStorage, позже VK
  GameScene.ts            # [есть] станет тонкой обвязкой view + core
```

### 2.2. Поток данных (цель)

```mermaid
flowchart LR
    Input["Ввод игрока / ИИ"] --> Scene["GameScene / view<br/>рендер, HUD, звук"]
    Scene --> Core["core/<br/>turnState управляет ходом"]
    Configs["configs/<br/>weapons, levels, bots"] --> Core
    Configs --> Scene
    Core --> Mask["terrainMask"]
    Core --> Ballistics["ballistics"]
    Core --> Damage["damage"]
    Core --> Bot["bot"]
    Core --> Events["core/events.ts"]
    Events --> Analytics["AnalyticsService<br/>track()"]
    Scene --> Platform["PlatformAdapter<br/>хранение прогресса"]
```

### 2.3. Конечный автомат хода (ГДД §10.1)

```text
TURN_START → PLAYER_CONTROL → PROJECTILE_SIM → RETREAT → TURN_END → (следующий TURN_START)
```

- `TURN_START` — генерация ветра, спавн парашютных ящиков, декремент таймера Sudden Death и
  проверка его активации.
- `PLAYER_CONTROL` — ввод игрока: перемещение с расходом топлива, выбор оружия, прицеливание,
  мощность, выстрел/установка мины; таймер хода 25–30 с.
- `PROJECTILE_SIM` — управление отключено: полёт с гравитацией и избирательным ветром,
  рикошеты/таймер, деформация маски, отбрасывание, цепные детонации, урон от падения.
- `RETREAT` — 3–5 с после выстрела/мины: только базовое движение без стрельбы.
- `TURN_END` — подъём кислоты, урон от яда/радиации, проверка победы/поражения, передача хода.

Ходы ИИ идут по тому же циклу (без `PLAYER_CONTROL`: ИИ думает, двигается, целится и стреляет).

**Статус реализации:** в срезе 1 созданы только `configs/*` и `core/events.ts`. Модули
`terrainMask.ts`, `ballistics.ts`, `turnState.ts`, `damage.ts`, `bot.ts`, каталог `view/` и
интеграция в `GameScene.ts` ещё не написаны — это следующие срезы по `docs/AGENT_WORKFLOW.md` §7.

## 3. Инварианты

- `core/` и `configs/` не импортируют Phaser и не зависят от DOM/сцены; логика проверяется
  отдельно (см. `docs/AGENT_WORKFLOW.md` §2).
- `GameScene`/`view` только принимают ввод, рисуют и пробрасывают данные в `core`; правила боя
  в сцене не живут.
- Все игровые числа — в `constants.ts` и `configs/`; магических чисел в логике нет.
- Имена событий аналитики берутся только из `ANALYTICS_EVENTS` (`core/events.ts`), старые 6 имён
  не переименовываются.
- `AnalyticsService.track()` — единственная точка отправки событий.
- Конфиги — типизированные TS-объекты в коде, без сетевых JSON-загрузок.
- Один активный снаряд; шаг симуляции ограничен (`dt <= 0.05`); без физического движка.
- Рестарт/смена уровня очищают таймеры, твины, слушатели и ссылки; сцена переиспользуется.
- TypeScript strict, `noEmit: true`, `base: './'` в Vite — не менять; новых тяжёлых зависимостей
  нет; `core`/`configs` не должны попадать в стартовый бандл, пока не подключены.
- Публичная ссылка GitHub Pages остаётся играбельной после каждого среза.

## 4. Бюджет производительности и загрузки

Подробнее — `docs/PROJECT_PLAN.md` §9; здесь кратко целевые ориентиры:

| Метрика | Бюджет |
|---|---|
| JS/CSS (gzip) | ≤ 450–500 KB (сейчас ≈ 365 KB, почти всё Phaser; ассетов нет) |
| Первый запуск | < 2 с на десктопе/4G; повторно с кэшем < 0,5 с |
| FPS | 60 на десктопе (Chrome/Edge); ≥ 45–60 на iPhone 15 Pro Max (Safari) |
| JS-время кадра | ≤ 4–6 мс |
| Расчёт хода ИИ | ≤ 5 мс, один раз в начале хода (не в `update`) |
| Память | ≤ 100–150 MB; нет роста после 10 рестартов |
| 2D-маска рельефа | ячейка 4 px: `240×160 = 38 400` ячеек, `Uint8Array` ≈ 38 KB |

Правила для будущих срезов:
- взрыв меняет только dirty-регион маски; рельеф рисуется в текстуру/чанками, без полного
  `Graphics.clear()` каждый кадр;
- траектория пересчитывается только при изменении угла/силы (20–30 точек);
- HUD обновляется по изменениям, таймер — 4–10 раз в секунду;
- пулы объектов для снарядов, частиц, цифр урона и ящиков; лимит частиц на взрыв 10–16;
- симуляция ИИ/превью не создаёт игровые объекты и не меняет маску рельефа;
- VK Bridge/SDK и звук — лениво/после первого действия, не в стартовом бандле.
