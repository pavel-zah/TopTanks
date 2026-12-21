# CHANGELOG

Короткий журнал работы над проектом. Не нужно писать длинный отчёт.

## Подготовка к ДЗ №2 — срез 3: конечный автомат хода

**Что сделано:**

- `src/game/core/turnState.ts` — чистый детерминированный `TurnStateMachine` без
  Phaser/DOM/таймеров/случайности: состояния `TURN_START → PLAYER_CONTROL → PROJECTILE_SIM →
  RETREAT → TURN_END` и терминальное `BATTLE_END` (объект `TURN_STATE` `as const`, не enum),
  таблица переходов `TURN_TRANSITIONS` и `canTransition`. Методы `completeTurnStart`,
  `beginProjectile`, `beginRetreat`, `finishRetreat`, `finishTurn(battleOver)`,
  `reset(firstSide)`; невалидный переход бросает `Error` и не меняет состояние.
- `src/game/core/turnState.test.mjs` — unit-тесты на встроенном `node --test`: начальное
  состояние, полные циклы игрока и врага, `BATTLE_END`, невалидные переходы, `reset`,
  детерминированность. `npm run test` запускает оба набора (рельеф + автомат хода).
- `src/game/GameScene.ts` — локальный `BattleState`, поле `state` и `lastShooter` заменены на
  `TurnStateMachine`: `update()` и ввод ветвятся по `turn.state`/`activeSide`; ИИ целится и
  стреляет по таймерам с проверкой состояния/стороны/номера хода; `launchShot` →
  `beginProjectile`, `resolveMiss`/`resolveExplosion` → `beginRetreat` + пауза → `finishTurn`
  → `TURN_END` → `BATTLE_END` или следующий ход. `RETREAT` — пока только пауза без движения.
  Добавлен вызов уже зарегистрированного события `turn_start` (`{ side, turn }`).
- `src/game/constants.ts` — добавлены тайминги фаз `TURN` (`missRetreatMs: 500`,
  `explosionRetreatMs: 750`, `battleEndDelayMs: 650`), хардкод задержек убран из сцены.
- Обновлены `docs/ARCHITECTURE.md` и `README.md`.

**Что не менялось:** баллистика и 4 подшага, урон 45/32→8, радиус кратера 64, HP 100, ИИ
(`findEnemyShot`/`simulateEnemyShot`, шум, задержки), стартовые позиции/высоты, HUD, экран
результата, рестарт, старые 6 событий аналитики; новые механики (ветер, топливо, движение,
отступление с движением, новое оружие, бочки/мины/ящики, ring-out и урон кислоты, fall
damage, Sudden Death, фаза 2) не добавлялись. `configs/*`, `core/events.ts`,
`AnalyticsService`, `PlatformAdapter`, `config.ts`, `main.ts` не менялись; новых
зависимостей нет.

## Подготовка к ДЗ №2 — срез 2: 2D-маска рельефа

**Что сделано:**

- `src/game/core/terrainMask.ts` — чистая 2D-маска рельефа без Phaser/DOM: сетка 4 px
  (`240×160 = 38 400` ячеек, `Uint8Array` ≈ 38 KB), типы `EMPTY`/`GROUND`/`ROCK`, стартовая
  поверхность по прежней формуле, неразрушаемый камень и зона кислоты. API: `cellAt`,
  `getCell`, `isSolid`, `isAcidAt`, `surfaceYAt`, `destroyAt` (круглый кратер только из грунта,
  возвращает dirty-прямоугольник или `null`).
- `src/game/core/terrainMask.test.mjs` — unit-тесты на встроенном `node --test` (без новых
  зависимостей): форма карты, грунт/камень/кислота, кратер и dirty-регион, симметрия,
  `surfaceYAt` после взрыва, границы и выход за карту. В `package.json` добавлен `npm run test`.
- `src/game/view/TerrainRenderer.ts` — отрисовка рельефа в `CanvasTexture` 960×640: грунт со
  слоями, сланец, кислота с яркой ватерлинией. При взрыве перерисовывается только
  dirty-регион (+1 ячейка на кромку) с `refresh()`, без полной перерисовки карты и работы в
  `update()`; текстура освобождается на `SHUTDOWN`/`destroy`.
- `src/game/GameScene.ts` — переведена на `TerrainMask` + `TerrainRenderer`: позиции танков и
  дула через `surfaceYAt(x)`, коллизия траектории/снаряда/симуляции ИИ через `isSolid(x, y)`,
  взрыв вызывает `destroyAt(x, y, TERRAIN.craterRadius)` и `redraw(dirty)`.
- `src/game/constants.ts` — `TERRAIN` обновлён под 2D-сетку (cellSize 4, параметры холмов и
  волны, `rockTopY`, `acidTopY`), добавлены цвета камня/кислоты и `TERRAIN_RENDER`.
- `src/game/terrain.ts` удалён (старая 1D-сетка высот).
- Обновлены `docs/ARCHITECTURE.md` и `README.md`.

**Что не менялось:** баллистика, урон, радиусы взрыва, ИИ, скорость/углы/HP/очки, ходы,
рестарт, экран результата; новые механики (ветер, топливо, новое оружие, отбрасывание,
ring-out кислоты) не добавлялись; кислота пока только данные/запрос/отрисовка. `configs/*`,
`core/events.ts`, `AnalyticsService`, `PlatformAdapter`, `config.ts`, `main.ts` не менялись,
события аналитики прежние.

## Подготовка к ДЗ №2 — срез 1: каркас конфигов, типов и событий

**Что добавлено (к бою пока не подключено):**

- `src/game/configs/types.ts` — типы `WeaponConfig`, `LevelConfig`, `BotProfile` и union-типы
  (категории оружия, архетипы карт и ботов, режимы Sudden Death, флаги механик).
- `src/game/configs/weapons.ts`, `bots.ts`, `levels.ts`, `index.ts` — seed-конфиги: 3 оружия
  (базука, граната, дробовик), 4 профиля ботов, 4 стартовых уровня (этапы 1–2 ГДД).
- `src/game/core/events.ts` — единый реестр `ANALYTICS_EVENTS`: 6 старых событий сохранены,
  добавлены 19 новых из `docs/PROJECT_PLAN.md` §7.
- `src/game/services/AnalyticsService.ts` — типы событий перенесены в `core/events.ts`,
  поведение `track()` не изменилось.
- `docs/ARCHITECTURE.md` — черновик: схема «как есть» (ДЗ1) и целевая структура ДЗ2 (план).

**Что не менялось:** `GameScene.ts`, `terrain.ts`, `config.ts`, `main.ts`, `constants.ts`;
поведение и баланс боя ДЗ1 прежние, конфиги и новые события в сцену не подключены.

## Практика / домашняя работа №1

**Что сделал:**

- Собрал играбельный бой TopTanks: прицеливание (угол + сила), траектория, выстрел, ответ ИИ.
- Добавил разрушаемый рельеф (сетка высот, воронки от взрывов), урон и полосы HP.
- Сделал экран победы/поражения и рестарт кнопкой или клавишей `R`.
- Оформление сразу в собственном стиле (песочно-бирюзовая палитра, свои фигуры и тексты).
- Заложил `constants.ts`, `AnalyticsService` и `PlatformAdapter` (mock/localStorage).
- Создал индивидуальный репозиторий `pavel-zah/TopTanks` и включил GitHub Pages.

**Что пришлось убрать или упростить:**

- Вместо полноценной физики — своя простая баллистика и сетка высот рельефа.
- Без меню/карты/метапрогрессии — только один бой, как требует прототип ДЗ №1.

**Что оказалось сложнее, чем ожидалось:**

- Подбор стартовых угла/силы и точности ИИ, чтобы бой был понятным и не затягивался.
- Проверка ввода в браузере: Phaser 4 слушает mouse/touch-события, а не PointerEvent.

**Где использовал AI и для чего:**

- AI предложил структуру сцены, код физики/рельефа, тексты README и разбор референса;
- проверял `npm run typecheck`, `npm run build` и проходил бой в браузере.

**Что пока не работает / что делать следующим:**

- Нет кампании, фазы 2, паузы, настроек и метапрогрессии — следующий шаг ДЗ №2.
- Яндекс Метрика и VK Bridge ещё не подключены (есть только заготовки сервисов).
