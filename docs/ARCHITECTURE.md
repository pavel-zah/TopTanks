# Архитектура TopTanks

Документ ведём с ДЗ2. Здесь два раздела: **как устроен код сейчас** и **целевая
структура ДЗ2** — часть её уже реализована срезами 1–5, остальное помечено как план.

Статус на срез 5 подготовки к ДЗ2:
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
  (`constants.ts`);
- срез 4: добавлена чистая баллистика `src/game/core/ballistics.ts` (+ unit-тесты
  `src/game/core/ballistics.test.mjs`): общий шаг `stepProjectile`, `computeLaunchVelocity`,
  `windAcceleration`, `reflectVelocity` и `generateWind` (целое −10…+10, анти-повтор, смещение
  к центру у края карты). Ветер генерируется в `beginTurn()` (`TURN_START`), влияет на
  реальный снаряд, предпросмотр траектории и симуляцию ИИ; добавлены топливо и горизонтальное
  движение танка игрока (`Q`/`E` и экранные кнопки `◀`/`▶`) в `PLAYER_CONTROL` и `RETREAT`,
  `RETREAT` стал реальной фазой `TURN.retreatMs` (3000 мс) с движением игрока; добавлены HUD
  ветра и топлива; позиции танков в бою динамические (`playerTank.x`/`enemyTank.x`).
  Константы `WIND`, `MOVEMENT`, `TURN.retreatMs`; в `turn_start` добавлен параметр `wind`;
- срез 5: добавлена чистая логика оружия `src/game/core/weapons.ts` (+ unit-тесты
  `src/game/core/weapons.test.mjs`): `createWeaponAmmo`, `getOwnTurnNumber`, `isWeaponUnlocked`,
  `canUseWeapon`, `consumeWeaponAmmo`, `getDirectDamage`, `computeSplashDamage`,
  `getSpreadAngles`. `WeaponConfig` дополнен data-driven полями `splashMaxDamage`,
  `splashMinDamage`, `craterRadius` (заполнены для базуки, гранаты и дробовика); из
  `PROJECTILE` удалены дублирующие урон/радиусы. В `GameScene.ts` подключены все 3 оружия из
  `WEAPONS`: раздельные `playerWeapon`/`enemyWeapon`, боезапас игрока `playerAmmo`, Turn Delay,
  выбор оружия клавишами `1`/`2`/`3` и кнопками-карточками HUD, авто-переключение на базуку
  при нуле зарядов. Базука — прежняя баллистика с ветром (прямое 45, сплэш 32→8 в радиусе 72,
  кратер 64); граната — без ветра, рикошет через `reflectVelocity` (`WEAPON_FX.grenadeRestitution`)
  и таймер взрыва `fuseTime`; дробовик — хитскан, 2 луча с разбросом (`WEAPON_FX.shotgunSpreadDeg`),
  для него разрешены отрицательные углы (`AIM.minAngleHitscan`). Урон, радиус взрыва и кратер
  берутся из конфига оружия; добавлены вызовы уже зарегистрированных событий `weapon_selected`,
  `shot_fired`, `projectile_hit` (старые события и их параметры сохранены). ИИ по-прежнему
  стреляет базукой (`enemyWeapon`). Константы `AIM.minAngleHitscan`, `WEAPON_FX`, `WEAPON_HUD`,
  цвета `grenadeProjectile`/`tracer`;
- `AnalyticsService` использует типы событий из `core/events.ts`; сцена шлёт `turn_start`,
  `weapon_selected`, `shot_fired`, `projectile_hit` и прежние 6 событий ДЗ1;
- боевой цикл ДЗ1 (баллистика, урон, ИИ, ходы, рестарт) сохранён; кислота пока только
  данные/запрос/отрисовка, без урона и ring-out; `knockbackForce` из конфигов пока не
  используется;
- остальные конфиги (`bots.ts`, `levels.ts`, `index.ts`) и будущие модули (`damage.ts`,
  `bot.ts`), опасности, отбрасывание/fall damage, движение и выбор оружия ИИ, фаза 2 —
  следующие срезы.

## 1. Как есть сейчас (ДЗ1 + срезы 1–5)

### 1.1. Схема

```mermaid
flowchart TD
    Main["main.ts"] --> Platform["createPlatformAdapter()<br/>PlatformAdapter.ts<br/>MockPlatformAdapter (localStorage)"]
    Main --> Config["createGame('game')<br/>config.ts → Phaser.Game"]
    Config --> Scene["GameScene.ts<br/>Phaser.Scene"]
    Scene --> Constants["constants.ts<br/>GAME, COLORS, TERRAIN, TERRAIN_RENDER, TANK, AIM, PROJECTILE, WEAPON_FX, WEAPON_HUD, WIND, MOVEMENT, AI, TURN"]
    Scene --> Mask["core/terrainMask.ts<br/>TerrainMask: 2D-маска 240×160<br/>Uint8Array ≈ 38 KB"]
    Scene --> Turn["core/turnState.ts (срез 3)<br/>TurnStateMachine:<br/>TURN_START → PLAYER_CONTROL → PROJECTILE_SIM<br/>→ RETREAT → TURN_END / BATTLE_END"]
    Scene --> Ballistics["core/ballistics.ts (срез 4)<br/>stepProjectile, computeLaunchVelocity,<br/>windAcceleration, generateWind, reflectVelocity"]
    Scene --> WeaponsCore["core/weapons.ts (срез 5)<br/>createWeaponAmmo, getOwnTurnNumber,<br/>canUseWeapon, consumeWeaponAmmo,<br/>computeSplashDamage, getSpreadAngles"]
    Scene --> Weapons["configs/weapons.ts (срез 5)<br/>WEAPONS (3 оружия), getWeaponConfig"]
    WeaponsCore --> Weapons
    Scene --> Renderer["view/TerrainRenderer.ts<br/>CanvasTexture 960×640<br/>dirty-redraw"]
    Renderer --> Mask
    Scene --> Analytics["services/AnalyticsService.ts<br/>analytics.track()"]
    Scene --> Phaser["Phaser 4:<br/>ввод, update, графика, твины, таймеры"]
    Analytics --> Events["core/events.ts (срез 1)<br/>типы AnalyticsEvent / AnalyticsParams"]
    Analytics -. "console.debug (DEV) / ym() при ID > 0" .-> Console["Консоль / Яндекс Метрика"]

    Configs["configs/ (срез 1)<br/>bots.ts, levels.ts, index.ts"] -. "пока не импортируются" .-> Scene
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
  `BattleState` больше нет. Поля сцены: рельеф, `Graphics`-слои, два `TankView`
  (динамические `x` и `root` на поверхности), HP/углы/сила, точность и множитель урона ИИ,
  раздельные оружия сторон (`playerWeapon` — выбор игрока, `enemyWeapon` — всегда базука),
  боезапас игрока `playerAmmo` (`createWeaponAmmo(WEAPONS)`), ветер (`wind`, `previousWind`),
  топливо игрока (`playerFuel`), флаги зажатия кнопок движения, переиспользуемый объект
  `previewMotion`, HUD (HP, ветер, топливо, кнопки движения, карточки оружия `weaponCards`),
  слой результата, клавиши (включая `weaponKeys` `1`/`2`/`3`) и ссылка на снаряд
  (`Projectile` хранит `weapon` и `fuseRemaining`).
- `create()`: `resetState()` (создаёт `new TurnStateMachine('player')`, находит конфиг
  `bazooka` для `playerWeapon`/`enemyWeapon`, создаёт `playerAmmo = createWeaponAmmo(WEAPONS)`,
  сбрасывает HP/углы/ветер/топливо/флаги движения) → фон →
  `new TerrainMask()` + `new TerrainRenderer()` → танки на стартовых
  `TANK.playerX`/`TANK.enemyX` → HUD (включая карточки оружия) → слой результата →
  `bindInput()` → `updateHud()`/`updateWindHud()`/`updateFuelHud()`/`updateWeaponHud()` →
  `analytics.track('battle_start')` → `beginTurn()` → подписка на `SHUTDOWN` (там снимаются
  слушатели ввода/`pointerup`/`pointerupoutside`/`BLUR` и освобождается текстура рельефа).
- `beginTurn()` (начало хода из `TURN_START`): один раз генерирует ветер
  `generateWind(previousWind, activeX, GAME.width)` (`activeX` — позиция активной стороны),
  запоминает его в `previousWind` и обновляет HUD ветра; отправляет
  `analytics.track('turn_start', { side, turn, wind })`; вызывает `turn.completeTurnStart()`
  (`PLAYER_CONTROL`), очищает траекторию и сбрасывает флаги зажатия кнопок движения. Для
  игрока — сбрасывает топливо до `MOVEMENT.maxFuel`, обновляет HUD топлива, проверяет
  доступность выбранного оружия (`ensurePlayerWeaponAvailable()` — при нуле зарядов/блокировке
  возвращает базуку) и обновляет HUD оружия (в т.ч. разблокировку по `turnDelay`), статус
  «ВАШ ХОД», включает кнопку огня, обновляет текст прицела. Для врага — статус «ХОД
  ПРОТИВНИКА», выключает огонь и запускает таймеры: через `AI.turnDelayMs` (с проверкой, что
  это всё ещё тот же бой/ход/сторона) `findEnemyShot()` (базука `enemyWeapon`, текущая позиция
  игрока и ветер), выставление угла/силы, `updateTurretAngles()`, затем через `AI.shotDelayMs`
  (с той же проверкой) `launchShot('enemy')`.
- `update(time, delta)`: `dt = min(delta / 1000, 0.05)`.
  - `PLAYER_CONTROL` + `activeSide === 'player'`: ввод оружия (`handleWeaponInput` — `1`/`2`/`3`),
    ввод прицела (`handleAimInput`), движение (`handleMovement`), поворот ствола, текст
    угла/силы, предпросмотр траектории выбранного оружия (`drawTrajectory` — для базуки/гранаты
    общий `stepProjectile` + ветер по `playerWeapon.affectedByWind`; для хитскана
    `drawHitscanPreview` — прямые лучи разброса без гравитации/ветра до рельефа/края),
    `Пробел` → `launchShot('player')`;
  - `PLAYER_CONTROL` + `activeSide === 'enemy'`: игрок не управляет (ввод/огонь/движение/выбор
    оружия отключены), ИИ работает по таймерам, запущенным в `beginTurn()`;
  - `PROJECTILE_SIM`: `updateProjectile(dt)` (4 подшага через `stepProjectile` с гравитацией и
    `windAcceleration(wind, projectile.weapon.affectedByWind)`, проверка попадания в динамическую
    позицию танка, выхода за экран, истечения `fuseRemaining` и входа в твёрдую ячейку рельефа
    через `terrain.isSolid(x, y)`);
  - `RETREAT`: если `activeSide === 'player'` и бой не окончен (`playerHp > 0 && enemyHp > 0`) —
    доступно только движение (`handleMovement`), прицел/выстрел/выбор оружия отключены,
    траектория очищена;
  - `TURN_START` / `TURN_END`: ввода и симуляции нет, только запланированные переходы;
  - `BATTLE_END`: `R` → `restartBattle()`.
- Ввод:
  - мышь/палец — `pointerdown`/`pointermove` → `handlePointerAim` (только в
    `PLAYER_CONTROL` с `activeSide === 'player'`, не по нижней HUD-зоне
    `pointer.y > GAME.height - 140`; центр ствола считается от `this.playerTank.x` и
    `terrain.surfaceYAt(x)`; нижний предел угла — `getAimMinAngle()`: `AIM.minAngle` (5°) для
    базуки/гранаты и `AIM.minAngleHitscan` (−15°) для дробовика);
  - клавиатура — стрелки и `WASD` меняют угол/силу, `1`/`2`/`3` — выбор оружия
    (`WEAPONS[0..2]`), `Пробел` — выстрел, `R` — рестарт, `Q`/`E` — движение влево/вправо
    (только в разрешённых фазах);
  - кнопка «ОГОНЬ!» (только в ход игрока), кнопки движения `◀`/`▶` (pointer hold; флаг
    сбрасывается на `pointerup`/`pointerout`/потере фокуса/рестарте), карточки оружия
    (pointerdown → `selectPlayerWeapon(weapon)`, недоступные отключаются через
    `background.input.enabled = false`) и кнопка «ЗАНОВО».
- Движение и топливо:
  - `canPlayerMove()` — только `PLAYER_CONTROL` или `RETREAT`, `activeSide === 'player'`,
    `playerHp > 0 && enemyHp > 0`;
  - `handleMovement(dt)`: горизонтальная скорость `MOVEMENT.speed`, расход
    `MOVEMENT.fuelPerPixel` за пиксель пути (топливо `MOVEMENT.maxFuel` ≈ 150 px за ход),
    clamp по `MOVEMENT.minX`/`MOVEMENT.maxX`, привязка `root.y` к `terrain.surfaceYAt(x)` через
    `setPlayerTankX`; при топливе 0 или у границы движение останавливается, HUD топлива
    обновляется только при изменении; в `PLAYER_CONTROL` прицел и траектория сразу
    пересчитываются от новой позиции;
  - движение ИИ в этом срезе не реализовано (враг стоит на месте, но его прицел и симуляция
    учитывают текущую позицию игрока и ветер).
- Оружие, боезапас и Turn Delay (срез 5):
  - выбор оружия игроком (`selectPlayerWeapon`) разрешён только в `isPlayerControl()` и только
    если `canUseWeapon(weapon, playerAmmo, getOwnTurnNumber(turn.turnNumber))`; успешный выбор
    меняет `playerWeapon`, прижимает угол к диапазону нового оружия (`clampPlayerAngle`),
    обновляет HUD и отправляет `weapon_selected` (`{ weapon_id }`); повторный выбор того же
    оружия игнорируется; вне хода игрока (враг, полёт, отступление) выбор игнорируется;
  - HUD оружия: три карточки в нижней правой части (см. `WEAPON_HUD`: 112×54 px, центры
    x=644/764/884, y=583): `N. Название`, заряд `∞` (бесконечный) / число (конечный) /
    «Ход N» (ещё не открыто по `turnDelay`); выбранная — жёлтая `COLORS.fireButton` с тёмным
    текстом, доступная — тёмная `COLORS.panel`, недоступная (0 зарядов или не открыта) — серая
    `COLORS.fireButtonDisabled` с отключённым вводом; обновляется только при выборе, выстреле,
    начале хода игрока и в `create()`; нижняя подсказка —
    «1/2/3 — оружие · Q/E — движение · ПРОБЕЛ — выстрел»;
  - авто-переключение: в начале хода игрока и после списания последнего заряда в `launchShot`
    `ensurePlayerWeaponAvailable()` возвращает бесконечную базуку, если выбранное оружие стало
    недоступно, и HUD обновляется; для ИИ ограничения ammo/turnDelay базуки не применяются
    (боезапас врага не ведётся, `enemyWeapon` всегда базука).
- Выстрел и урон:
  - `launchShot(owner)` допускается только в `PLAYER_CONTROL` и только для
    `owner === turn.activeSide`; для игрока дополнительно проверяется
    `canUseWeapon(weapon, playerAmmo, ownTurn)`; оружие — `playerWeapon` или `enemyWeapon`
    (базука); угол/сила/дуло/скорость считаются до списания заряда и авто-переключения; затем
    `turn.beginProjectile()` (`PROJECTILE_SIM`), для игрока `consumeWeaponAmmo` один раз за
    атаку (не за луч), `ensurePlayerWeaponAvailable()` и `updateWeaponHud()`; отправляются
    `shot_player`/`shot_enemy` (`{ angle, power }`) и `shot_fired`
    (`{ weapon_id, turn, affectedByWind, owner }`);
  - если `weapon.category === 'hitscan'` (дробовик), `resolveHitscan(owner, weapon, angle)`
    сразу выполняет атаку без создания летящего снаряда: из дула (`getMuzzle`/`getBarrelRotation`)
    пускаются `weapon.projectilesCount` лучей с углами `getSpreadAngles(baseAngle, count,
    WEAPON_FX.shotgunSpreadDeg)`; `traceHitscanRay` шагает с `WEAPON_FX.hitscanStep` (2 px) до
    первого попадания: круг танка-цели `TANK.hitRadius` (`direct: true`) → твёрдый рельеф
    (`direct: false`) → выход за экран (`null`); для каждого попадания рисуется трассер
    (`drawTracer`, `Graphics` + tween альфы с `onComplete → destroy`), `spawnExplosion`,
    `applyDamage`, `projectile_hit` (`{ weapon_id, owner, direct }`), кратер
    `terrain.destroyAt(hit.x, hit.y, weapon.craterRadius)` → `terrainRenderer.redraw(dirty)`;
    после всех лучей — `syncTankGround()`, `updateHud()`, ровно один `turn.beginRetreat()`,
    статус `ВЗРЫВ!`/`Промах!` через `getRetreatStatus` и `scheduleRetreatEnd()`; урон и кратеры
    применяются последовательно, центры танков фиксируются на момент выстрела;
  - иначе создаётся `Projectile` с `weapon` и `fuseRemaining = weapon.fuseTime` (цвет круга:
    `COLORS.grenadeProjectile` для `ricochet_timer`, иначе `COLORS.projectile`);
  - `updateProjectile`: при `fuseTime > 0` `fuseRemaining` уменьшается на шаг `h` в каждом
    подшаге; прямое попадание в танк — `resolveExplosion(x, y, true)` сразу; выход за границы —
    `resolveMiss()`; истечение таймера — `resolveExplosion(x, y, false)` в текущей точке;
    столкновение с твёрдым рельефом: если `weapon.bounces && fuseTime > 0` — снаряд
    возвращается на предыдущую не-твёрдую позицию и скорость отражается через
    `reflectVelocity(vx, vy, WEAPON_FX.grenadeRestitution)` (0.55), таймер продолжает идти;
    иначе (базука, `bounces: false`) — взрыв при контакте как раньше;
  - `resolveExplosion(x, y, directHit)`: берёт `weapon` из снаряда, `turn.beginRetreat()`,
    `spawnExplosion()` (тряска камеры, вспышка, 10 частиц), `applyDamage(weapon, ...)` (прямое —
    `getDirectDamage(weapon)` = `weapon.damage`, сплэш — `computeSplashDamage(weapon, distance)`
    линейно от `splashMaxDamage` к `splashMinDamage` в пределах `weapon.blastRadius`, вне
    радиуса 0, `Math.round`; для базуки 45 / 32→8 в радиусе 72), `projectile_hit`
    (`{ weapon_id, owner, direct }`), `terrain.destroyAt(x, y, weapon.craterRadius)` (для базуки
    64) → `terrainRenderer.redraw(dirty)`, `syncTankGround()`, `updateHud()`;
  - `resolveMiss()` и `resolveExplosion()`/`resolveHitscan()` переводят автомат в `RETREAT`
    (`turn.beginRetreat()`), ставят понятный статус (`Промах!`/`ВЗРЫВ!` + «ОТСТУПЛЕНИЕ — можно
    двигаться» для игрока или «Ход противника…» для врага) и планируют завершение через
    `scheduleRetreatEnd()`: при `battleOver` (`playerHp <= 0 || enemyHp <= 0`) —
    `TURN.battleEndDelayMs` (650 мс), иначе `TURN.retreatMs` (3000 мс); перед вызовом
    `finishTurn()` таймер проверяет, что это тот же бой и состояние всё ещё `RETREAT`;
  - `applyDamage()` уменьшает HP, отправляет `hit_tank` (`{ target, damage, owner }`) и
    сохраняет `enemyDamageMultiplier` для урона врага; центры танков — динамические
    (`getTankCenters()`).
- Ход (`finishTurn()`): из `RETREAT` вызывает `turn.finishRetreat()` (`TURN_END`), затем
  `turn.finishTurn(battleOver)`:
  - при `playerHp <= 0 || enemyHp <= 0` → `BATTLE_END` → `endBattle(playerWon)`;
  - иначе автомат меняет `activeSide` (`player ↔ enemy`), увеличивает `turnNumber` и
    переходит в `TURN_START` → снова `beginTurn()`.
- Конец боя и рестарт:
  - `endBattle(playerWon)` вызывается только в `BATTLE_END`, идемпотентен (повторно не
    показывает результат и не шлёт событие), сбрасывает флаги движения, показывает слой
    результата и отправляет `battle_end`;
  - `restartBattle()` отправляет `battle_restart` и вызывает `this.scene.restart()`
    (`create()` заново создаёт объекты, сбрасывает состояние/ветер/топливо/боезапас и выбор
    оружия, пересоздаёт карточки оружия и текстуру рельефа; слушатели снимаются в `onShutdown`).
- HUD (обновляется по изменениям, не каждый кадр): HP-бары (как раньше); ветер — подпись
  «ВЕТЕР ±N →/←» и двусторонняя шкала по центру под HP-барами (перерисовка только в
  `beginTurn()`/`create()`); топливо — подпись «ТОПЛИВО N» и полоса внизу слева (обновление
  при изменении топлива/начале хода); кнопки движения `◀`/`▶` слева от «ОГОНЬ!»; карточки
  оружия справа от «ОГОНЬ!» (обновление только при выборе/выстреле/начале хода/`create()`);
  нижняя подсказка по управлению. В простое `update()` HUD не перерисовывается.
- Ограничения текущего кода: рельеф — 2D-маска (грунт/камень/кислота), но кислота пока не
  наносит урон (ring-out не реализован); `knockbackForce` из конфигов не используется
  (отбрасывание — срез 6); ИИ стреляет только базукой и не двигается; нет ботов-профилей,
  fall damage, опасностей, Sudden Death, таймера хода; тайминги фаз хода — в `TURN`
  (`constants.ts`), а сами переходы — в `TurnStateMachine`.

**Оружие (`src/game/core/weapons.ts` + `weapons.test.mjs`, срез 5)**

Чистая логика без Phaser/DOM/таймеров (импортирует только `import type` из
`configs/types.ts`, чтобы Node 24 запускал модуль через type stripping):
- `createWeaponAmmo(weapons)` — начальный боезапас `Record<id, number>` из `WeaponConfig.ammo`
  (`-1` — бесконечный);
- `getOwnTurnNumber(turnNumber)` — номер хода стороны (1-based) из общего номера хода
  `TurnStateMachine`: `Math.ceil(turnNumber / 2)` (1→1, 2→1, 3→2, 4→2, 5→3);
- `isWeaponUnlocked(weapon, ownTurn)` — `ownTurn >= weapon.turnDelay` (0 — доступно с 1-го хода
  стороны; например, `turnDelay: 2` — со 2-го хода стороны);
- `canUseWeapon(weapon, ammoByWeapon, ownTurn)` — оружие открыто по ходам и есть заряд
  (`ammo === -1` или остаток > 0; отсутствие id в карте = 0);
- `consumeWeaponAmmo(weapon, ammoByWeapon)` — списывает 1 заряд за атаку (мутирует карту,
  возвращает остаток): конечный запас уменьшается на 1, не ниже 0; `-1` не меняется;
- `getDirectDamage(weapon)` — `weapon.damage`;
- `computeSplashDamage(weapon, distance)` — линейно от `splashMaxDamage` (центр) до
  `splashMinDamage` (граница `blastRadius`) с `Math.round`; вне радиуса или при
  `blastRadius <= 0` — 0;
- `getSpreadAngles(baseAngle, count, spreadDeg)` — `count` углов, равномерно распределённых по
  `spreadDeg` симметрично вокруг `baseAngle` (`count <= 1` → `[baseAngle]`);
- `WeaponConfig` (data-driven, `configs/types.ts`) дополнен полями `splashMaxDamage`,
  `splashMinDamage`, `craterRadius`; seed-значения (`configs/weapons.ts`):
  - `bazooka` (`ballistic`): `affectedByWind: true`, `bounces: false`, `fuseTime: 0`,
    `blastRadius: 72`, `damage: 45`, `splashMaxDamage: 32`, `splashMinDamage: 8`,
    `craterRadius: 64`, `projectilesCount: 1`, `turnDelay: 0`, `ammo: -1`;
  - `shotgun` (`hitscan`): `affectedByWind: false`, `bounces: false`, `fuseTime: 0`,
    `blastRadius: 26`, `damage: 16`, `splashMaxDamage: 12`, `splashMinDamage: 4`,
    `craterRadius: 18`, `projectilesCount: 2`, `turnDelay: 0`, `ammo: 2`;
  - `grenade` (`ricochet_timer`): `affectedByWind: false`, `bounces: true`, `fuseTime: 3`,
    `blastRadius: 64`, `damage: 38`, `splashMaxDamage: 28`, `splashMinDamage: 8`,
    `craterRadius: 56`, `projectilesCount: 1`, `turnDelay: 0`, `ammo: -1`;
  - `knockbackForce` хранится в конфигах, но в бою пока не применяется (срез 6);
- unit-тесты `weapons.test.mjs` (`node --test`): `getOwnTurnNumber`, `createWeaponAmmo`,
  `consumeWeaponAmmo` (2→1→0→0, бесконечный −1, списание за атаку), `isWeaponUnlocked`/
  `canUseWeapon` (turnDelay 0/2, нулевой/бесконечный запас, комбинации), урон базуки 45/32→8/72
  и монотонность, урон гранаты/дробовика из конфига, контракт полей `WEAPONS`/`getWeaponConfig`,
  `getSpreadAngles`. `npm run test` запускает четыре набора: `terrainMask`, `turnState`,
  `ballistics`, `weapons`.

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
  `beginProjectile()`, `resolveMiss()`/`resolveExplosion()`/`resolveHitscan()` → `beginRetreat()`,
  `finishTurn()` → `finishRetreat()` и `finishTurn(battleOver)`; у хитскана (дробовик)
  `beginProjectile()` и `beginRetreat()` вызываются в одном `launchShot` (ровно один переход
  `PROJECTILE_SIM → RETREAT`);
- unit-тесты `turnState.test.mjs` запускаются встроенным `node --test` вместе с тестами
  рельефа, баллистики и оружия (`npm run test`).

**Баллистика (`src/game/core/ballistics.ts` + `ballistics.test.mjs`, срез 4)**

Чистая логика без Phaser/DOM (импортирует `constants.ts` и `import type` из `turnState.ts`):
- `ProjectileMotion { x, y, vx, vy }` — изменяемое состояние снаряда;
  `stepProjectile(motion, dt, { gravity, windAcceleration })` мутирует его без создания
  объектов. Порядок шага: ветер по X (`vx += a * dt` при `a !== 0`), гравитация по Y
  (`vy += g * dt`), затем координаты (`x += vx * dt`, `y += vy * dt`). При
  `windAcceleration === 0` шаг совпадает с прежним циклом ДЗ1;
- `windAcceleration(wind, affectedByWind)` → `0` при `affectedByWind === false`, иначе
  `wind * WIND.accelPerUnit` (4);
- `computeLaunchVelocity(side, angleDeg, power)` — прежняя формула скорости/угла
  (`minSpeed + power / AIM.maxPower * (maxSpeed - minSpeed)`, зеркальный угол врага);
- `reflectVelocity(vx, vy, restitution)` — отражение от горизонтальной поверхности: `vy`
  меняет знак и умножается на `restitution`, `vx` тоже затухает на `restitution` (трение);
  используется гранатой в `updateProjectile` (срез 5) с `WEAPON_FX.grenadeRestitution` (0.55);
- `generateWind(previousWind, activeX, width, random = Math.random)` — целое в
  `[WIND.min, WIND.max]` (−10…+10), не равное `previousWind`; у левого/правого края карты
  (в пределах `WIND.edgeMargin = 140`) выпавший ветер «наружу» с шансом
  `WIND.edgeCenterBiasChance = 0.65` заменяется ветром в сторону центра; детерминирована
  при переданном `random`, без циклов и лишних вызовов `random()`;
- unit-тесты `ballistics.test.mjs` (`node --test`): ветер, запуск, шаг/парабола/отклонение
  ветром (±10 → ~40–80 px за типичный полёт), рикошет, генерация ветра (диапазон,
  анти-повтор, край карты, детерминированность). `npm run test` запускает четыре набора:
  `terrainMask.test.mjs`, `turnState.test.mjs`, `ballistics.test.mjs`, `weapons.test.mjs`.

**Константы (`src/game/constants.ts`)**
- `GAME`, `COLORS` (включая цвета грунта, камня, кислоты, а с среза 5 — `grenadeProjectile` и
  `tracer`), `TERRAIN` (2D-сетка, форма карты, `rockTopY`/`acidTopY`, `craterRadius` — остаётся
  для тестов маски, сцена использует `weapon.craterRadius`), `TERRAIN_RENDER` (ключ текстуры,
  depth, толщины кромок/ватерлинии), `TANK` (стартовые `playerX`/`enemyX`, `maxHp` и т.д.),
  `AIM` (`minAngle: 5`, `minAngleHitscan: -15`, `maxAngle: 85`, сила/скорости), `PROJECTILE`
  (`gravity: 520`, `minSpeed: 360`, `maxSpeed: 760`, `radius: 6`; дублирующие урон/радиус
  удалены — они теперь в `WeaponConfig`), `WEAPON_FX` (`grenadeRestitution: 0.55`,
  `shotgunSpreadDeg: 3`, `hitscanStep: 2`, `tracerWidth: 2`, `tracerDurationMs: 140`,
  `previewStep: 0.065`, `previewSteps: 30`, `hitscanPreviewDotEvery: 10`), `WEAPON_HUD`
  (раскладка карточек оружия: 112×54, gap 8, rightMargin 20, centerY 583), `WIND` (`min: -10`,
  `max: 10`, `accelPerUnit: 4`, `edgeMargin: 140`, `edgeCenterBiasChance: 0.65`), `MOVEMENT`
  (`maxFuel: 150`, `speed: 110`, `fuelPerPixel: 1`, `minX: 36`, `maxX: 924`), `AI`, `TURN`
  (`retreatMs: 3000`, `battleEndDelayMs: 650`).

**Аналитика (`src/game/services/AnalyticsService.ts`)**
- `analytics.track(event, params)` — в DEV пишет `console.debug`, при `METRICA_COUNTER_ID > 0`
  и наличии `window.ym` отправляет `reachGoal`;
- типы `AnalyticsEvent`/`AnalyticsParams` берутся из `src/game/core/events.ts`;
- события ДЗ1: `battle_start`, `shot_player`, `shot_enemy`, `hit_tank`, `battle_end`,
  `battle_restart`; в срезе 3 добавлен вызов уже зарегистрированного `turn_start`
  (`{ side, turn }`) в начале каждого хода; в срезе 4 в `turn_start` добавлен параметр
  `wind`; в срезе 5 добавлены вызовы уже зарегистрированных событий:
  - `weapon_selected` (`{ weapon_id }`) — при успешном ручном выборе оружия игроком;
  - `shot_fired` (`{ weapon_id, turn, affectedByWind, owner }`) — на каждый выстрел
    (игрока и ИИ), старые `shot_player`/`shot_enemy` (`{ angle, power }`) сохранены;
  - `projectile_hit` (`{ weapon_id, owner, direct }`) — на каждый взрыв снаряда и на каждое
    попадание луча хитскана; `hit_tank` (`{ target, damage, owner }`) сохранён.
  Новых имён событий нет.

**Платформа (`src/game/platform/PlatformAdapter.ts`)**
- интерфейс `PlatformAdapter` (`name`, `init`, `load`, `save`) и `MockPlatformAdapter` на
  `localStorage`; создаётся в `main.ts`, для будущего VK-адаптера.

**Конфиги (`src/game/configs/`, срезы 1 и 5)**
- `src/game/configs/types.ts` — union-типы и `WeaponConfig` (с полями `splashMaxDamage`,
  `splashMinDamage`, `craterRadius`), `LevelConfig`, `BotProfile`;
- `src/game/configs/weapons.ts` — `WEAPONS` (базука, дробовик, граната) и `getWeaponConfig`;
  с срез 5 все три оружия подключены к `GameScene.ts` через `core/weapons.ts`;
- `src/game/configs/bots.ts`, `levels.ts`, `index.ts` — seed-данные, в сцену пока не
  импортируются;
- `src/game/core/events.ts` — `ANALYTICS_EVENTS`, `AnalyticsEvent`, `AnalyticsParams`.

## 2. Целевая структура (план ДЗ2; часть реализована срезами 1–5)

### 2.1. Структура файлов

```text
src/game/
  constants.ts            # числа/цвета, общие для view и core
  configs/                # data-driven данные (ГДД §10.2)
    types.ts              # [срез 1 + 5] типы WeaponConfig (splash/crater) / LevelConfig / BotProfile и др.
    weapons.ts            # [срез 1 + 5] WEAPONS (3 оружия) + getWeaponConfig, подключены в GameScene
    bots.ts               # [срез 1] BotProfile[]
    levels.ts             # [срез 1] LevelConfig[]
    index.ts              # [срез 1] реэкспорт
  core/                   # БЕЗ Phaser, детерминированное, проверяется без браузера
    terrainMask.ts        # [срез 2] 2D-маска: грунт/камень/пусто, кратеры, кислота
    terrainMask.test.mjs  # [срез 2] unit-тесты маски (node --test)
    ballistics.ts         # [срез 4] полёт, избирательный ветер, запуск, рикошет, генерация ветра
    ballistics.test.mjs   # [срез 4] unit-тесты баллистики (node --test)
    turnState.ts          # [срез 3] TURN_START → PLAYER_CONTROL → PROJECTILE_SIM → RETREAT → TURN_END
    turnState.test.mjs    # [срез 3] unit-тесты автомата хода (node --test)
    weapons.ts            # [срез 5] боезапас, Turn Delay, прямой/сплэш-урон, разброс лучей
    weapons.test.mjs      # [срез 5] unit-тесты оружия (node --test)
    damage.ts             # [план, срез 6+] отбрасывание, fall damage, ring-out (базовый урон уже в weapons.ts)
    bot.ts                # [план] ошибка, пристрелка, веса архетипов
    events.ts             # [срез 1] имена событий аналитики
  view/                   # Phaser: рендер, ввод, HUD, эффекты
    TerrainRenderer.ts    # [срез 2] отрисовка 2D-рельефа в CanvasTexture (dirty-redraw)
  services/
    AnalyticsService.ts   # [есть] приём событий из core/events
  platform/
    PlatformAdapter.ts    # [есть] mock/localStorage, позже VK
  GameScene.ts            # [есть] обвязка view + core; HUD/эффекты ещё в сцене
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
    Core --> Weapons["weapons"]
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
`TurnStateMachine` в `GameScene.ts`. Срез 4 — готовы `core/ballistics.ts` (+ unit-тесты),
ветер в `TURN_START`/`beginTurn()` (избирательное влияние через `affectedByWind`), топливо и
движение игрока в `PLAYER_CONTROL`/`RETREAT`, `RETREAT` 3 с с движением игрока, HUD
ветра/топлива, динамические позиции танков. Срез 5 — готовы `core/weapons.ts` (+ unit-тесты),
`WeaponConfig`-поля урона/кратера, выбор оружия (`1`/`2`/`3` и карточки HUD), боезапас и
Turn Delay, базука (ветер, 45/32→8/72, кратер 64), граната (без ветра, рикошет и таймер 3 с),
дробовик (хитскан, 2 луча с разбросом, угол до −15°), HUD оружия, события `weapon_selected`,
`shot_fired`, `projectile_hit`; ИИ стреляет базукой через `enemyWeapon`.
Содержимое `TURN_START` (кроме ветра), `TURN_END` (кислота/Sudden Death), отбрасывание/fall
damage/ring-out (`damage.ts`), опасности (бочки/мины), ящики, `bot.ts` (ошибка/пристрелка/
профили, фаза 2), движение и выбор оружия ИИ, таймер хода, пауза/настройки/звук и остальной
каталог `view/` ещё не реализованы — это следующие срезы по `docs/AGENT_WORKFLOW.md` §7.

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
  нет; `core/terrainMask.ts`, `core/turnState.ts`, `core/ballistics.ts`, `core/weapons.ts` и
  `configs/weapons.ts` (`WEAPONS` + `getWeaponConfig`) подключены к сцене; остальные
  `core`/`configs` (`damage.ts`, `bot.ts`, `bots.ts`, `levels.ts`, `index.ts`) не должны
  попадать в стартовый бандл, пока не подключены.
- Урон/радиус взрыва/кратер оружия берутся из `WeaponConfig` (`damage`, `blastRadius`,
  `splashMaxDamage`, `splashMinDamage`, `craterRadius`), а не из `constants.ts`/сцены;
  `knockbackForce` зарезервирован под срез 6.
- Публичная ссылка GitHub Pages остаётся играбельной после каждого среза.

## 4. Бюджет производительности и загрузки

Подробнее — `docs/PROJECT_PLAN.md` §9; здесь кратко целевые ориентиры:

| Метрика | Бюджет |
|---|---|
| JS/CSS (gzip) | ≤ 450–500 KB (сейчас ≈ 369 KB, почти всё Phaser; ассетов нет) |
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
