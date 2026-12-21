# Архитектура TopTanks

Документ ведём с ДЗ2. Здесь два раздела: **как устроен код сейчас** и **целевая
структура ДЗ2** — она пока не реализована и помечена как план.

Статус на срез 3 подготовки к ДЗ2:
- срез 1: добавлены контракты и данные — `src/game/configs/` (типы + seed-конфиги оружия,
  ботов, уровней) и `src/game/core/events.ts` (реестр событий аналитики);
- срез 2: 1D-сетка высот заменена 2D-маской рельефа — `src/game/core/terrainMask.ts`
  (чистая логика: грунт/камень/кислота, кратеры, dirty-регионы), `src/game/view/TerrainRenderer.ts`
  (CanvasTexture 960×640, перерисовка только dirty-области) и интеграция в `GameScene.ts`;
  старый `src/game/terrain.ts` удалён;
- срез 3: управление ходом вынесено в чистый детерминированный `src/game/core/turnState.ts`
  (`TurnStateMachine`: `TURN_START → PLAYER_CONTROL → PROJECTILE_SIM → RETREAT → TURN_END`,
  терминальное `BATTLE_END`) + unit-тесты `src/game/core/turnState.test.mjs`; `GameScene.ts`
  использует автомат вместо локального `BattleState`, тайминги фаз вынесены в `TURN`
  (`constants.ts`). `RETREAT` пока только пауза-заглушка без движения, новых механик нет;
- `AnalyticsService` использует типы событий из `core/events.ts`; сцена дополнительно шлёт
  уже зарегистрированное событие `turn_start` (`{ side, turn }`), старые 6 событий сохранены;
- боевой цикл ДЗ1 (баллистика, урон, ИИ, ходы, рестарт) сохранён; кислота пока только
  данные/запрос/отрисовка, без урона и ring-out;
- новые конфиги и остальные новые события (кроме типов в аналитике и `turn_start`)
  к сцене **не подключены**.

## 1. Как есть сейчас (ДЗ1 + срезы 1–3)

### 1.1. Схема

```mermaid
flowchart TD
    Main["main.ts"] --> Platform["createPlatformAdapter()<br/>PlatformAdapter.ts<br/>MockPlatformAdapter (localStorage)"]
    Main --> Config["createGame('game')<br/>config.ts → Phaser.Game"]
    Config --> Scene["GameScene.ts<br/>Phaser.Scene"]
    Scene --> Constants["constants.ts<br/>GAME, COLORS, TERRAIN, TERRAIN_RENDER, TANK, AIM, PROJECTILE, AI, TURN"]
    Scene --> Mask["core/terrainMask.ts<br/>TerrainMask: 2D-маска 240×160<br/>Uint8Array ≈ 38 KB"]
    Scene --> Turn["core/turnState.ts (срез 3)<br/>TurnStateMachine:<br/>TURN_START → PLAYER_CONTROL → PROJECTILE_SIM<br/>→ RETREAT → TURN_END / BATTLE_END"]
    Scene --> Renderer["view/TerrainRenderer.ts<br/>CanvasTexture 960×640<br/>dirty-redraw"]
    Renderer --> Mask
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
- Состояние хода хранится в `TurnStateMachine` (`core/turnState.ts`), локального
  `BattleState` больше нет. Поля сцены: рельеф, `Graphics`-слои, два `TankView`,
  HP/углы/сила, точность и множитель урона ИИ, HUD, слой результата, клавиши и ссылка на
  снаряд.
- `create()`: `resetState()` (создаёт `new TurnStateMachine('player')`) → фон →
  `new TerrainMask()` + `new TerrainRenderer()` → танки → HUD → слой результата →
  `bindInput()` → начальный HUD → `analytics.track('battle_start')` → `beginTurn()` →
  подписка на `SHUTDOWN` (там снимаются слушатели ввода и освобождается текстура рельефа).
- `beginTurn()` (начало хода из `TURN_START`): отправляет `analytics.track('turn_start',
  { side, turn })`, вызывает `turn.completeTurnStart()` (`PLAYER_CONTROL`), очищает
  траекторию. Для игрока — статус «ВАШ ХОД», включение кнопки огня, обновление текста
  прицела. Для врага — статус «ХОД ПРОТИВНИКА», выключение огня и таймеры: через
  `AI.turnDelayMs` (с проверкой, что это всё ещё тот же бой/ход/сторона) `findEnemyShot()`,
  выставление угла/силы, `updateTurretAngles()`, затем через `AI.shotDelayMs` (с той же
  проверкой) `launchShot('enemy')`.
- `update(time, delta)`: `dt = min(delta / 1000, 0.05)`.
  - `PLAYER_CONTROL` + `activeSide === 'player'`: ввод прицела (`handleAimInput`), поворот
    ствола, текст угла/силы, пунктирная траектория (`drawTrajectory`, коллизия через
    `terrain.isSolid(x, y)`), `Пробел` → `launchShot('player')`;
  - `PLAYER_CONTROL` + `activeSide === 'enemy'`: игрок не управляет (ввод/огонь отключены),
    ИИ работает по таймерам, запущенным в `beginTurn()`;
  - `PROJECTILE_SIM`: `updateProjectile(dt)` (4 подшага, гравитация, проверка попадания в
    танк, выхода за экран и входа в твёрдую ячейку рельефа через `terrain.isSolid(x, y)`);
  - `RETREAT` / `TURN_END` / `TURN_START`: ввода и симуляции нет, только запланированные
    переходы (в `RETREAT` — пауза-заглушка без движения);
  - `BATTLE_END`: `R` → `restartBattle()`.
- Ввод:
  - мышь/палец — `pointerdown`/`pointermove` → `handlePointerAim` (только в
    `PLAYER_CONTROL` с `activeSide === 'player'`, не по HUD; центр ствола считается от
    `terrain.surfaceYAt(x)`);
  - клавиатура — стрелки и `WASD` меняют угол/силу, `Пробел` — выстрел, `R` — рестарт;
  - кнопка «ОГОНЬ!» (только в ход игрока) и кнопка «ЗАНОВО» — `pointerdown`.
- Выстрел и урон:
  - `launchShot(owner)` допускается только в `PLAYER_CONTROL` и только для
    `owner === turn.activeSide`; вызывает `turn.beginProjectile()` (`PROJECTILE_SIM`),
    считает дуло (`surfaceYAt`) и скорость от угла/силы, создаёт снаряд, отправляет
    `shot_player`/`shot_enemy`;
  - `updateProjectile` при попадании/входе в твёрдую ячейку вызывает `resolveExplosion(x, y, ...)`:
    `spawnExplosion()` (тряска камеры, вспышка, 10 частиц), `applyDamage()` (прямое 45 или
    сплэш 32→8 в радиусе 72), `terrain.destroyAt(x, y, TERRAIN.craterRadius)` →
    `terrainRenderer.redraw(dirty)`, `syncTankGround()` (по `surfaceYAt`), `updateHud()`;
  - `resolveMiss()` и `resolveExplosion()` переводят автомат в `RETREAT` (`turn.beginRetreat()`),
    ставят статус «Промах!»/«ВЗРЫВ!» и через `TURN.missRetreatMs` (500 мс) /
    `TURN.explosionRetreatMs` (750 мс) или `TURN.battleEndDelayMs` (650 мс при гибели танка)
    вызывают `finishTurn()`; перед вызовом таймер проверяет, что это тот же бой и
    состояние всё ещё `RETREAT`;
  - `applyDamage()` уменьшает HP и отправляет `hit_tank`.
- Ход (`finishTurn()`): из `RETREAT` вызывает `turn.finishRetreat()` (`TURN_END`), затем
  `turn.finishTurn(battleOver)`:
  - при `playerHp <= 0 || enemyHp <= 0` → `BATTLE_END` → `endBattle(playerWon)`;
  - иначе автомат меняет `activeSide` (`player ↔ enemy`), увеличивает `turnNumber` и
    переходит в `TURN_START` → снова `beginTurn()`.
  - `RETREAT` пока является только паузой-заглушкой: движения/отступления с управлением нет.
- Конец боя и рестарт:
  - `endBattle(playerWon)` вызывается только в `BATTLE_END`, идемпотентен (повторно не
    показывает результат и не шлёт событие), показывает слой результата и отправляет
    `battle_end`;
  - `restartBattle()` отправляет `battle_restart` и вызывает `this.scene.restart()`
    (`create()` заново создаёт объекты, сбрасывает состояние и пересоздаёт текстуру рельефа).
- Ограничения текущего кода: рельеф уже 2D-маска (грунт/камень/кислота), но кислота пока не
  наносит урон (ring-out не реализован); нет ветра, движения, топлива, retreat-движения,
  оружия из конфигов, ботов-профилей, Sudden Death; тайминги фаз хода — в `TURN`
  (`constants.ts`), а сами переходы — в `TurnStateMachine`.

**Рельеф (`src/game/core/terrainMask.ts` + `src/game/view/TerrainRenderer.ts`)**

`TerrainMask` — чистая логика без Phaser/DOM (импортирует только `constants.ts`):
- сетка с ячейкой `TERRAIN.cellSize = 4` px: `240×160 = 38 400` ячеек в `Uint8Array` (≈ 38 KB);
- типы ячеек — `TERRAIN_CELL = { EMPTY: 0, GROUND: 1, ROCK: 2 }` (обычный объект, не `enum`,
  чтобы Node 24 запускал модуль напрямую через type stripping);
- стартовая карта строится по прежней формуле поверхности (холмы у x=150 и x=810, центральная
  возвышенность, волна — параметры вынесены в `TERRAIN`): выше поверхности `EMPTY`, до
  `rockTopY` — `GROUND`, от `rockTopY` до `acidTopY` — неразрушаемый `ROCK`, ниже `acidTopY` —
  зона кислоты (ячейки `EMPTY`, отдельный запрос `isAcidAt`);
- API: `width/height` (px), `cellSize`, `columns/rows`, `rockTopY`, `acidTopY`,
  `cellAt(x, y)` / `getCell(col, row)` (вне карты/сетки — `EMPTY`), `isSolid(x, y)`
  (только `GROUND`/`ROCK`, кислота не solid), `isAcidAt(x, y)` (`y >= acidTopY`),
  `surfaceYAt(x)` (верх первой твёрдой ячейки сверху; X прижимается к крайнему столбцу,
  пустая колонка → `height`), `destroyAt(centerX, centerY, radius)` — вырезает круг из
  `GROUND` в `EMPTY`, `ROCK` не трогает, возвращает плотный `DirtyCells`
  (`minCol/minRow/maxCol/maxRow` включительно) или `null`, если изменений нет;
- кислота в этом срезе только хранится/запрашивается/рисуется; урона и ring-out пока нет.

`TerrainRenderer` — Phaser только здесь:
- один раз рисует маску в `CanvasTexture` 960×640 (`textures.createCanvas`), кладёт `Image` с
  `origin(0, 0)` и depth 1; цвета — из `COLORS` (`terrain*`, `rock*`, `acid*`), параметры
  отрисовки — из `TERRAIN_RENDER`;
- `redraw(dirty)` перерисовывает только dirty-прямоугольник (+1 ячейка на кромку поверхности) и
  вызывает `texture.refresh()`; полной перерисовки карты при взрыве и работы в `update()` нет;
- на `SHUTDOWN` сцены (`GameScene.onShutdown`) вызывается `destroy()`: удаляются `Image` и
  текстура (`textures.remove` с проверкой `exists`), при создании существующий ключ тоже
  безопасно удаляется — рестарт не плодит текстуры и не сыплет warning.

**Автомат хода (`src/game/core/turnState.ts` + `turnState.test.mjs`)**

`TurnStateMachine` — чистая детерминированная логика без Phaser/DOM/таймеров/случайности:
- `TURN_STATE` — обычный объект `as const` (не TS `enum`, чтобы Node 24 запускал модуль
  через type stripping): `TURN_START`, `PLAYER_CONTROL`, `PROJECTILE_SIM`, `RETREAT`,
  `TURN_END`, `BATTLE_END` (терминальное состояние победы/поражения);
- `TURN_TRANSITIONS` — таблица допустимых переходов, `canTransition(next)` — проверка;
- `constructor(firstSide = 'player')`: старт в `TURN_START`, `activeSide = firstSide`,
  `turnNumber = 1`; геттеры только для чтения `state`, `activeSide`, `turnNumber`;
- переходы с валидацией (невалидный переход бросает `Error` и не меняет состояние):
  `completeTurnStart()` (`TURN_START → PLAYER_CONTROL`), `beginProjectile()`
  (`PLAYER_CONTROL → PROJECTILE_SIM`), `beginRetreat()` (`PROJECTILE_SIM → RETREAT`),
  `finishRetreat()` (`RETREAT → TURN_END`), `finishTurn(battleOver = false)` (только из
  `TURN_END`: `BATTLE_END` без смены стороны/номера или смена `activeSide` + `turnNumber += 1`
  → `TURN_START`), `reset(firstSide = 'player')`;
- `BATTLE_END` — тупик: любые переходы из него бросают ошибку;
- кто вызывает в сцене: `beginTurn()` → `completeTurnStart()`, `launchShot()` →
  `beginProjectile()`, `resolveMiss()`/`resolveExplosion()` → `beginRetreat()`,
  `finishTurn()` → `finishRetreat()` и `finishTurn(battleOver)`;
- unit-тесты `turnState.test.mjs` запускаются встроенным `node --test` вместе с тестами
  рельефа (`npm run test`).

**Константы (`src/game/constants.ts`)**
- `GAME`, `COLORS` (включая цвета грунта, камня и кислоты), `TERRAIN` (2D-сетка, форма карты,
  `rockTopY`/`acidTopY`, `craterRadius`), `TERRAIN_RENDER` (ключ текстуры, depth, толщины
  кромок/ватерлинии), `TANK`, `AIM`, `PROJECTILE`, `AI`, `TURN` (тайминги фаз хода:
  `missRetreatMs`, `explosionRetreatMs`, `battleEndDelayMs`).

**Аналитика (`src/game/services/AnalyticsService.ts`)**
- `analytics.track(event, params)` — в DEV пишет `console.debug`, при `METRICA_COUNTER_ID > 0`
  и наличии `window.ym` отправляет `reachGoal`;
- типы `AnalyticsEvent`/`AnalyticsParams` теперь берутся из `src/game/core/events.ts`;
- события ДЗ1: `battle_start`, `shot_player`, `shot_enemy`, `hit_tank`, `battle_end`,
  `battle_restart`; в срезе 3 добавлен вызов уже зарегистрированного `turn_start`
  (`{ side, turn }`) в начале каждого хода.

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
    terrainMask.ts        # [срез 2] 2D-маска: грунт/камень/пусто, кратеры, кислота
    terrainMask.test.mjs  # [срез 2] unit-тесты маски (node --test)
    ballistics.ts         # [план] полёт, избирательный ветер, рикошет, таймер, хитскан
    turnState.ts          # [срез 3] TURN_START → PLAYER_CONTROL → PROJECTILE_SIM → RETREAT → TURN_END
    turnState.test.mjs    # [срез 3] unit-тесты автомата хода (node --test)
    damage.ts             # [план] урон, отбрасывание, fall damage, ring-out
    bot.ts                # [план] ошибка, пристрелка, веса архетипов
    events.ts             # [срез 1] имена событий аналитики
  view/                   # Phaser: рендер, ввод, HUD, эффекты
    TerrainRenderer.ts    # [срез 2] отрисовка 2D-рельефа в CanvasTexture (dirty-redraw)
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

**Статус реализации:** срез 1 — созданы `configs/*` и `core/events.ts`. Срез 2 — готовы
`core/terrainMask.ts` (+ unit-тесты), `view/TerrainRenderer.ts` и интеграция 2D-рельефа в
`GameScene.ts`. Срез 3 — готовы `core/turnState.ts` (+ unit-тесты) и интеграция
`TurnStateMachine` в `GameScene.ts`: поток хода идёт через автомат, но `RETREAT` пока
пауза-заглушка без движения, а содержимое `TURN_START` (ветер/ящики/Sudden Death) и
`PROJECTILE_SIM` (ветер/рикошеты/отбрасывание) — прежнее. Модули `ballistics.ts`,
`damage.ts`, `bot.ts`, остальной каталог `view/`, интеграция конфигов и новых событий ещё не
написаны — это следующие срезы по `docs/AGENT_WORKFLOW.md` §7.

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
- Рельеф меняется только через `TerrainMask.destroyAt`; рендер рельефа обновляет только
  dirty-область (`CanvasTexture.refresh()`), без полной перерисовки карты каждый кадр.
- TypeScript strict, `noEmit: true`, `base: './'` в Vite — не менять; новых тяжёлых зависимостей
  нет; `core/terrainMask.ts` и `core/turnState.ts` подключены к сцене, остальные `core`/`configs`
  не должны попадать в стартовый бандл, пока не подключены.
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
