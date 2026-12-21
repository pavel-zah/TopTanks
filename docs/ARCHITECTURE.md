# Архитектура TopTanks

Документ ведём с ДЗ2. Здесь два раздела: **как устроен код сейчас** и **целевая
структура ДЗ2** — часть её уже реализована срезами 1–7, остальное помечено как план.

Статус на срез 7 подготовки к ДЗ2:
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
- срез 6: добавлена чистая логика урона/физики `src/game/core/damage.ts` (+ unit-тесты
  `src/game/core/damage.test.mjs`): `computeKnockbackVelocity`, `computeFallDamage`,
  `isRingOut`, `findBarrelsInBlast`, `collectBarrelChain`; в `constants.ts` — `KNOCKBACK`,
  `FALL_DAMAGE`, `BARREL` и цвета бочек; `core/weapons.ts` — `ExplosionProfile` и
  структурные типы урона (подходит и оружие, и бочка). В `GameScene.ts`: взрывные бочки на
  рельефе с цепной детонацией, прямое попадание снаряда/луча в бочку, отбрасывание танков
  (`knockbackForce` оружий и бочек), гравитация/полёт/приземление танков, урон от падения,
  ring-out в кислоте и досрочное завершение `RETREAT` при падении активного юнита; общий
  `resolveBlast` для профиля взрыва; фактические позиции танков (`root`) в прицеле, дуле,
  центрах попадания, ИИ и `applyDamage`; `syncTankGround` не сбрасывает `airborne`-танки;
  события `barrel_exploded`, `unit_knocked`, `fall_damage`, `ring_out`;
- срез 7: добавлена чистая логика ящиков и утилит `src/game/core/crates.ts` (+ unit-тесты
  `src/game/core/crates.test.mjs`): `shouldSpawnCrate`, `pickCrateKind`, `pickCrateSpawnX`,
  `pickUtility`, `pickWeaponReward`, `stepFallingCrate`, `isCratePicked`, `findCrateAt`,
  `collectCrateChain`, `applyMedkit`, `getUtilityExpiry`, `addUtility`, `isUtilityActive`,
  `expireUtilities`, `getUtilityDamageMultiplier`, `getEffectiveGravity`; в `constants.ts` —
  `CRATE` (геометрия/падение/расписание/типы/награды/утилиты/профиль взрыва), `CRATE_FX`,
  `CRATE_TEXT_COLORS` и цвета ящиков/парашюта/лазера. В `GameScene.ts`: парашютные ящики
  спавнятся в `TURN_START` (`beginTurn()` → `spawnCrateIfDue()`) на ходах 1, 3, 5, … (не больше
  `CRATE.maxActive = 2` живых), сносятся ветром при падении, приземляются на рельеф (купол
  скрывается); танк игрока подбирает приземлённый ящик движением (радиус 36 px); снаряд или
  луч хитскана останавливается на ящике и взрывает его по профилю `CRATE` (урон/сплэш, кратер,
  отбрасывание, цепочка с бочками и ящиками; каждая цель взрывается ровно один раз); типы
  ящиков — аптечка (+25 HP, не выше `TANK.maxHp`), оружие (дробовик +2 заряда из
  `CRATE.weaponRewards`) и утилита (`damage_x2`, `laser_sight`, `low_gravity`); утилиты игрока
  действуют до конца следующего хода игрока, отображаются строкой в HUD и истекают в
  `finishTurn()`; события `crate_spawned`, `crate_picked`, `crate_destroyed`;
- `AnalyticsService` использует типы событий из `core/events.ts`; сцена шлёт `turn_start`,
  `weapon_selected`, `shot_fired`, `projectile_hit`, `barrel_exploded`, `unit_knocked`,
  `fall_damage`, `ring_out`, `crate_spawned`, `crate_picked`, `crate_destroyed` и прежние
  6 событий ДЗ1;
- боевой цикл ДЗ1 (баллистика, урон, ИИ, ходы, рестарт) сохранён; кислота внизу карты —
  мгновенный ring-out при падении в неё (подъём кислоты/Sudden Death — следующие срезы);
- остальные конфиги (`bots.ts`, `levels.ts`, `index.ts`) и будущие модули (`bot.ts`), мины,
  огонь от бочек, подбор ящиков и выбор оружия ИИ, фаза 2 — следующие срезы.

## 1. Как есть сейчас (ДЗ1 + срезы 1–7)

### 1.1. Схема

```mermaid
flowchart TD
    Main["main.ts"] --> Platform["createPlatformAdapter()<br/>PlatformAdapter.ts<br/>MockPlatformAdapter (localStorage)"]
    Main --> Config["createGame('game')<br/>config.ts → Phaser.Game"]
    Config --> Scene["GameScene.ts<br/>Phaser.Scene"]
    Scene --> Constants["constants.ts<br/>GAME, COLORS, TERRAIN, TERRAIN_RENDER, TANK, AIM, PROJECTILE, WEAPON_FX, WEAPON_HUD, WIND, MOVEMENT, AI, TURN, KNOCKBACK, FALL_DAMAGE, BARREL, CRATE, CRATE_FX"]
    Scene --> Mask["core/terrainMask.ts<br/>TerrainMask: 2D-маска 240×160<br/>Uint8Array ≈ 38 KB"]
    Scene --> Turn["core/turnState.ts (срез 3)<br/>TurnStateMachine:<br/>TURN_START → PLAYER_CONTROL → PROJECTILE_SIM<br/>→ RETREAT → TURN_END / BATTLE_END"]
    Scene --> Ballistics["core/ballistics.ts (срез 4)<br/>stepProjectile, computeLaunchVelocity,<br/>windAcceleration, generateWind, reflectVelocity"]
    Scene --> WeaponsCore["core/weapons.ts (срез 5)<br/>createWeaponAmmo, getOwnTurnNumber,<br/>canUseWeapon, consumeWeaponAmmo,<br/>computeSplashDamage, getSpreadAngles, ExplosionProfile"]
    Scene --> Damage["core/damage.ts (срез 6)<br/>computeKnockbackVelocity, computeFallDamage,<br/>isRingOut, findBarrelsInBlast, collectBarrelChain"]
    Scene --> CratesCore["core/crates.ts (срез 7)<br/>shouldSpawnCrate, pickCrateKind/Utility/WeaponReward,<br/>stepFallingCrate, isCratePicked, findCrateAt, collectCrateChain,<br/>applyMedkit, addUtility, expireUtilities, getUtilityExpiry,<br/>getUtilityDamageMultiplier, getEffectiveGravity"]
    Scene --> Weapons["configs/weapons.ts (срез 5)<br/>WEAPONS (3 оружия), getWeaponConfig"]
    WeaponsCore --> Weapons
    Damage --> Constants
    CratesCore --> Constants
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
  (динамические `x`, `root` на земле или в воздухе и с среза 6 — `vx`, `vy`, `airborne`,
  `fallPeakY`), массив бочек `barrels` (`BarrelView`: `x`, `y`, `radius`, `alive`, `root`),
  массив ящиков `crates` (`CrateView`: `kind`, `utilityId`, `weaponReward`, `x`, `y`, `radius`,
  `alive`, `landed`, `root`, `canopy`) и активные утилиты игрока `playerUtilities`
  (`ActiveUtility[]`: `id`, `expiresAfterTurn`), флаг `retreatInterrupted`,
  HP/углы/сила, точность и множитель урона ИИ,
  раздельные оружия сторон (`playerWeapon` — выбор игрока, `enemyWeapon` — всегда базука),
  боезапас игрока `playerAmmo` (`createWeaponAmmo(WEAPONS)`), ветер (`wind`, `previousWind`),
  топливо игрока (`playerFuel`), флаги зажатия кнопок движения, переиспользуемый объект
  `previewMotion`, HUD (HP, ветер, топливо, строка утилит `utilityText`, кнопки движения,
  карточки оружия `weaponCards`), слой результата, клавиши (включая `weaponKeys` `1`/`2`/`3`)
  и ссылка на снаряд (`Projectile` хранит `weapon` и `fuseRemaining`).
- `create()`: `resetState()` (создаёт `new TurnStateMachine('player')`, находит конфиг
  `bazooka` для `playerWeapon`/`enemyWeapon`, создаёт `playerAmmo = createWeaponAmmo(WEAPONS)`,
  сбрасывает HP/углы/ветер/топливо/флаги движения/`barrels`/`crates`/`playerUtilities`/
  `retreatInterrupted`) → фон →
  `new TerrainMask()` + `new TerrainRenderer()` → `createBarrels()` (3 бочки из
  `BARREL.positions` на `terrain.surfaceYAt(x) - BARREL.height / 2`, процедурный `Graphics` в
  `Container` depth 2) → танки на стартовых `TANK.playerX`/`TANK.enemyX` (`root` на
  поверхности, `airborne: false`) → HUD (включая карточки оружия) → слой результата →
  `bindInput()` → `updateHud()`/`updateWindHud()`/`updateFuelHud()`/`updateWeaponHud()`/
  `updateUtilityHud()` → `analytics.track('battle_start')` → `beginTurn()` (спавнит первый
  ящик хода 1) → подписка на `SHUTDOWN` (там снимаются
  слушатели ввода/`pointerup`/`pointerupoutside`/`BLUR` и освобождается текстура рельефа).
- `beginTurn()` (начало хода из `TURN_START`): один раз генерирует ветер
  `generateWind(previousWind, activeX, GAME.width)` (`activeX` — позиция активной стороны),
  запоминает его в `previousWind` и обновляет HUD ветра; отправляет
  `analytics.track('turn_start', { side, turn, wind })`; вызывает `spawnCrateIfDue()` (спавн
  парашютного ящика, если `shouldSpawnCrate(turnNumber, activeCount)`), затем
  `turn.completeTurnStart()` (`PLAYER_CONTROL`), очищает траекторию, сбрасывает флаги зажатия
  кнопок движения и обновляет HUD утилит (`updateUtilityHud()`). Для
  игрока — сбрасывает топливо до `MOVEMENT.maxFuel`, обновляет HUD топлива, проверяет
  доступность выбранного оружия (`ensurePlayerWeaponAvailable()` — при нуле зарядов/блокировке
  возвращает базуку) и обновляет HUD оружия (в т.ч. разблокировку по `turnDelay`), статус
  «ВАШ ХОД», включает кнопку огня, обновляет текст прицела. Для врага — статус «ХОД
  ПРОТИВНИКА», выключает огонь и запускает таймеры: через `AI.turnDelayMs` (с проверкой, что
  это всё ещё тот же бой/ход/сторона) `findEnemyShot()` (базука `enemyWeapon`, текущая позиция
  игрока и ветер), выставление угла/силы, `updateTurretAngles()`, затем через `AI.shotDelayMs`
  (с той же проверкой) `launchShot('enemy')`.
- `update(time, delta)`: `dt = min(delta / 1000, 0.05)`.
  - в любом состоянии, кроме `BATTLE_END`, сначала `updateAirborneTanks(dt)` (гравитация
    `KNOCKBACK.gravity`, `x += vx*dt`, `y += vy*dt`, поиск пика `fallPeakY`, ring-out при
    `isRingOut(y, acidTopY)`, приземление на `terrain.surfaceYAt(x)` в пределах карты X или
    падение в кислоту за её пределами, `computeFallDamage`, `fall_damage`), `updateCrates(dt)`
    (падение ящиков под ветром, приземление/скрытие купола, подбор танком игрока) и
    `checkRetreatInterrupt()` (если в `RETREAT` активный танк получил урон от падения/ring-out
    или бой окончен, и все танки уже на земле — досрочный `finishTurn()`);
  - `PLAYER_CONTROL` + `activeSide === 'player'`: ввод оружия (`handleWeaponInput` — `1`/`2`/`3`),
    ввод прицела (`handleAimInput`), движение (`handleMovement`), поворот ствола, текст
    угла/силы, предпросмотр траектории выбранного оружия (`drawTrajectory` — для базуки/гранаты
    общий `stepProjectile` + ветер по `playerWeapon.affectedByWind` и эффективная гравитация
    игрока `getEffectiveGravity`; для хитскана `drawHitscanPreview` — прямые лучи разброса без
    гравитации/ветра до рельефа/края; при активной `laser_sight` дополнительно
    `drawLaserSight(g)`), `Пробел` → `launchShot('player')`;
  - `PLAYER_CONTROL` + `activeSide === 'enemy'`: игрок не управляет (ввод/огонь/движение/выбор
    оружия отключены), ИИ работает по таймерам, запущенным в `beginTurn()`;
  - `PROJECTILE_SIM`: `updateProjectile(dt)` (4 подшага через `stepProjectile` с гравитацией и
    `windAcceleration(wind, projectile.weapon.affectedByWind)`, проверка попадания в динамическую
    позицию танка, выхода за экран, истечения `fuseRemaining` и входа в твёрдую ячейку рельефа
    через `terrain.isSolid(x, y)`);
  - `RETREAT`: если `activeSide === 'player'`, бой не окончен и танк не в воздухе — доступно
    только движение (`handleMovement`), прицел/выстрел/выбор оружия отключены, траектория
    очищена;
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
    `playerHp > 0 && enemyHp > 0` и танк не `airborne` (в воздухе движение запрещено);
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
    первого попадания: круг танка-цели `TANK.hitRadius` (`direct: true`) → живая бочка
    (`findBarrelAt`) → живой ящик (`findCrateAt`, поле `crate` в `HitscanHit`) → твёрдый
    рельеф (`direct: false`) → выход за экран (`null`); для каждого попадания рисуется трассер
    (`drawTracer`, `Graphics` + tween альфы с `onComplete → destroy`), `spawnExplosion`,
    `resolveBlast` (взрыв, урон, отбрасывание, кратер), `projectile_hit`
    (`{ weapon_id, owner, direct }`), `triggerBarrelChain` и `triggerCrateChain`; при
    попадании луча в живую бочку — `detonateBarrelAndChain`, в живой ящик — `destroyCrate`;
    в обоих случаях `projectile_hit` с `direct: false`, урон оружия в этой точке не начисляется;
    после всех лучей — `syncTankGround()`, `updateHud()`, ровно один
    `turn.beginRetreat()`, статус `ВЗРЫВ!`/`Промах!` через `getRetreatStatus` и
    `scheduleRetreatEnd()`; центр цели-танка перед каждым лучом берётся фактический
    (`getTankCenter`);
  - иначе создаётся `Projectile` с `weapon` и `fuseRemaining = weapon.fuseTime` (цвет круга:
    `COLORS.grenadeProjectile` для `ricochet_timer`, иначе `COLORS.projectile`);
  - `updateProjectile`: гравитация снаряда игрока — `getEffectiveGravity(PROJECTILE.gravity,
    playerUtilities, turnNumber)` (у врага — базовая); при `fuseTime > 0` `fuseRemaining`
    уменьшается на шаг `h` в каждом подшаге; прямое попадание в танк —
    `resolveExplosion(x, y, true)` сразу; после бочек проверяется живой ящик
    (`findCrateAt(crates, x, y)` → `resolveCrateProjectileHit`: остановка снаряда, ровно один
    `beginRetreat()`, `destroyCrate`, `projectile_hit` с `direct: false`, HUD/статус/
    `scheduleRetreatEnd()`); выход за границы — `resolveMiss()`; истечение таймера —
    `resolveExplosion(x, y, false)` в текущей точке;
    столкновение с твёрдым рельефом: если `weapon.bounces && fuseTime > 0` — снаряд
    возвращается на предыдущую не-твёрдую позицию и скорость отражается через
    `reflectVelocity(vx, vy, WEAPON_FX.grenadeRestitution)` (0.55), таймер продолжает идти;
    иначе (базука, `bounces: false`) — взрыв при контакте как раньше;
  - `resolveExplosion(x, y, directHit)`: берёт `weapon` из снаряда, `turn.beginRetreat()`,
    вызывает общий `resolveBlast(weapon, x, y, owner, directHit, weapon.id)`, отправляет
    `projectile_hit` (`{ weapon_id, owner, direct }`), `triggerBarrelChain(x, y,
    weapon.blastRadius, owner)` и `triggerCrateChain(x, y, weapon.blastRadius, owner)`; для
    прямого попадания снаряда в бочку (`findBarrelAt`) — `resolveBarrelProjectileHit`: снаряд
    уничтожается, ровно один `beginRetreat()`, `detonateBarrelAndChain`, `projectile_hit` с
    `direct: false`, статус/`scheduleRetreatEnd()`; урон оружия поверх взрыва бочки (и ящика)
    не начисляется;
  - `resolveBlast(profile, x, y, owner, directHit, source)` — единая обработка взрыва для
    оружия, бочки и ящика: `spawnExplosion`; `applyDamage(profile, ...)` (прямое —
    `getDirectDamage(profile)` = `profile.damage`, сплэш — `computeSplashDamage(profile,
    distance)` линейно от `splashMaxDamage` к `splashMinDamage` в пределах `blastRadius`, вне
    радиуса 0, `Math.round`; для базуки 45 / 32→8 в радиусе 72); `applyKnockback(profile, x, y,
    source)` (пока танк ещё на старой высоте, до кратера: помечает `airborne`, инициализирует
    `fallPeakY = root.y` или суммирует импульс, шлёт `unit_knocked`); `applyCrater(x, y,
    profile.craterRadius)` (`terrain.destroyAt` → `redraw(dirty)`, `syncTankGround()` только для
    не-`airborne`, `syncBarrels()` — живые бочки на новую поверхность, `syncCrates()` —
    приземлённые живые ящики); `updateHud()`; `syncTankGround()` не сбрасывает только что
    подброшенные танки на землю;
  - бочки: `createBarrels`/`createBarrelView` (3 процедурные красно-жёлтые бочки depth 2),
    `findBarrelAt` (круг `barrel.radius`), `triggerBarrelChain` (чистая
    `collectBarrelChain(barrels, x, y, blastRadius, BARREL.blastRadius)` — обход без повторов и
    циклов), `detonateBarrelAndChain`/`detonateBarrel` (помечает `alive=false`, уничтожает
    визуал, `resolveBlast(BARREL, ...)`, событие `barrel_exploded` `{ x, y, owner }`, затем
    `triggerHazardChains(barrel.x, barrel.y, BARREL.blastRadius, owner)`); взрыв
    оружия/бочки/ящика с радиусом `blastRadius` задевает живые бочки, чей круг входит в
    `blastRadius + barrel.radius`; каждая бочка взрывается ровно один раз;
  - отбрасывание и падение: `computeKnockbackVelocity` (линейное затухание, X — от эпицентра,
    вертикальный подброс, лимит `KNOCKBACK.maxSpeed`), `applyKnockback` (сумма импульсов в
    воздухе, clamp по `maxSpeed`, событие `unit_knocked` `{ side, source, force, vx, vy }`),
    `updateAirborneTanks`/`updateAirborneTank` (гравитация `KNOCKBACK.gravity`, интеграция,
    `fallPeakY`, `isRingOut(y, acidTopY)`, приземление на `surfaceYAt(x)` в пределах карты X,
    падение в кислоту за краями), `handleFallLanding` (`computeFallDamage`, урон HP,
    всплывающий текст, `fall_damage` `{ side, damage, fallDistance }`), `handleRingOut`
    (HP = 0, скрытие танка, `spawnAcidSplash`, `ring_out` `{ side }`), флаг
    `retreatInterrupted` и `checkRetreatInterrupt` (досрочный `finishTurn()` в `RETREAT`, когда
    все танки приземлились); `finishTurn` защищён проверкой перехода в `TURN_END`;
  - ящики и утилиты (срез 7): `spawnCrateIfDue()` в `beginTurn()` (только `TURN_START`)
    проверяет `shouldSpawnCrate(turnNumber, activeCount)` (ходы 1, 3, 5, … с шагом
    `CRATE.spawnIntervalTurns = 2`, не больше `CRATE.maxActive = 2` живых), выбирает
    `pickCrateKind()` по весам `CRATE.kindWeights`, для `utility` — `pickUtility()` из
    `CRATE.utilityIds`, для `weapon` — `pickWeaponReward(CRATE.weaponRewards)`, X —
    `pickCrateSpawnX()` (120…840); `createCrateView` создаёт процедурный ящик depth 2 (корпус,
    тёмные полосы, цветной круг с символом типа: крест/пуля/ромб; купол парашюта со стропами
    сверху, `CRATE_FX`), старт в `(x, CRATE.spawnY = -30)` с `landed: false`; событие
    `crate_spawned` (`{ kind, turn, x, wind }`);
  - `updateCrates(dt)` каждый кадр (кроме `BATTLE_END`): для падающего ящика
    `stepFallingCrate(crate, dt, wind, terrain.surfaceYAt(crate.x))` (снос
    `wind * CRATE.windDriftPerWind (4.5) * dt`, clamp по `CRATE.minX..maxX` 70…890,
    `y += CRATE.fallSpeed (70) * dt`, при `y + CRATE.height / 2 >= surfaceY` — посадка точно на
    `surfaceY - CRATE.height / 2` и `landed = true`), синхронизация `root.x/y`; при приземлении
    `canopy.setVisible(false)`; каждый кадр (включая кадр приземления, `PLAYER_CONTROL` и
    `RETREAT`) для живого приземлённого ящика проверяется подбор танком игрока
    (`playerHp > 0`, не `airborne`, `isCratePicked(crate, playerCenter.x, playerCenter.y)` —
    расстояние до центра танка `<= CRATE.pickupRadius = 36`); `syncCrates()` после кратера
    садит приземлённые живые ящики на новую поверхность (падающие не трогает);
  - `pickupCrate(crate)`: `alive = false`, `root.destroy()`, эффект по типу и событие
    `crate_picked`: `medkit` — `applyMedkit(playerHp, TANK.maxHp, CRATE.medkitHeal = 25)`,
    `updateHud()`, всплывающий текст `+N`, `{ kind: 'medkit', side: 'player', heal }` (фактически
    вылечено); `weapon` — добавляет `weaponReward.ammo` к `playerAmmo[weaponId]` (если было 0 —
    оружие снова доступно; бесконечный `-1` не меняется), `ensurePlayerWeaponAvailable()` (не
    переключает, если выбранное оружие доступно) и `updateWeaponHud()`, всплывающий текст
    `ДРОБОВИК +2`, `{ kind: 'weapon', side: 'player', weapon_id, ammo }`; `utility` —
    `expiresAfterTurn = getUtilityExpiry(turnNumber, activeSide, 'player')` (свой ход —
    `turn + 2`, ход противника — `turn + 1`), `addUtility(playerUtilities, id, expiresAfterTurn)`
    (продление без дублей), `updateUtilityHud()`, всплывающий текст с названием,
    `{ kind: 'utility', side: 'player', utility_id, expiresAfterTurn }`; всплывающий текст —
    `spawnPickupText` (tween + `destroy` по завершении);
  - расстрел и цепная детонация ящиков: `destroyCrate(crate, owner)` помечает `alive = false`,
    уничтожает визуал, вызывает `resolveBlast(CRATE, crate.x, crate.y, owner, false, 'crate')`
    (профиль `CRATE`: `blastRadius: 64`, `damage: 25`, сплэш 20→5, `craterRadius: 30`,
    `knockbackForce: 200`), отправляет `crate_destroyed` (`{ kind, x, y, owner }`), затем
    `triggerHazardChains(crate.x, crate.y, CRATE.blastRadius, owner)`; `triggerCrateChain`
    использует чистую `collectCrateChain(crates, x, y, blastRadius, CRATE.blastRadius)` (BFS,
    каждая цель один раз), `triggerHazardChains` = `triggerBarrelChain` затем
    `triggerCrateChain`; взрыв бочки задевает ящики в `BARREL.blastRadius + radius`, взрыв ящика
    — бочки и ящики в `CRATE.blastRadius + radius`; рекурсия не зацикливается, потому что
    `alive = false` выставляется до взрыва и цепочек, события не дублируются;
  - утилиты в бою (только игрок): `damage_x2` — в `applyDamage` после расчёта базового
    direct/splash-урона для `owner === 'player'` урон умножается на
    `getUtilityDamageMultiplier(playerUtilities, turnNumber)` (×2) с `Math.round`; урон врага
    (`enemyDamageMultiplier`) и урон от падения не меняются; взрывы бочек/ящиков с
    `owner === 'player'` тоже получают ×2; `low_gravity` — в `updateProjectile` гравитация
    снарядов игрока `getEffectiveGravity(PROJECTILE.gravity, playerUtilities, turnNumber)`
    (520 → 260), у врага — `PROJECTILE.gravity`, в `drawTrajectory` предпросмотр игрока
    использует ту же эффективную гравитацию; `simulateEnemyShot` не менялся; супер-прыжков нет
    (прыжка в игре ещё нет); `laser_sight` — пока активна и `isPlayerControl()`, в
    `trajectoryGraphics` после обычного предпросмотра рисуется `drawLaserSight(g)` цветом
    `COLORS.laserSight` (`CRATE_FX.laserWidth = 2`, `laserAlpha = 0.85`): для хитскана — точные
    лучи разброса (`getSpreadAngles` + `traceHitscanRay` для каждого луча), для остальных
    оружий — одна прямая вдоль ствола до первой преграды (танк/бочка/ящик/рельеф) или до края
    экрана; линии очищаются `launchShot`/`beginTurn`/`endBattle`, в `RETREAT`/`BATTLE_END` не
    остаются; срок действия: `finishTurn()` запоминает номер завершающегося хода и вызывает
    `expireUtilities(playerUtilities, endedTurnNumber)` + `updateUtilityHud()`; подобранная в
    свой ход (включая RETREAT после выстрела) утилита действует на текущий и следующий ход
    игрока (истекает в конце следующего своего хода), подобранная в ход противника — до конца
    ближайшего своего хода;
  - `resolveMiss()` и `resolveExplosion()`/`resolveHitscan()` переводят автомат в `RETREAT`
    (`turn.beginRetreat()`), ставят понятный статус (`Промах!`/`ВЗРЫВ!` + «ОТСТУПЛЕНИЕ — можно
    двигаться» для игрока или «Ход противника…» для врага) и планируют завершение через
    `scheduleRetreatEnd()`: при `battleOver` (`playerHp <= 0 || enemyHp <= 0`) —
    `TURN.battleEndDelayMs` (650 мс), иначе `TURN.retreatMs` (3000 мс); таймер запоминает
    `turn`, сторону и номер хода и вызывает `finishTurn()` только если `isSameTurn(...,
    RETREAT, ...)` ещё актуален (досрочно завершённый retreat или рестарт его игнорируют);
  - `applyDamage()` уменьшает HP, отправляет `hit_tank` (`{ target, damage, owner }`) и
    сохраняет `enemyDamageMultiplier` для урона врага; центры танков — фактические
    (`getTankCenters()` по `root.y - TANK.hitOffsetY`); `handlePointerAim`, `getMuzzle`,
    `getTankCenter`, `findEnemyShot`/`simulateEnemyShot` и `updateProjectile` тоже используют
    `root` танка, поэтому попадания по подброшенному/падающему танку работают.
- Ход (`finishTurn()`): из `RETREAT` вызывает `turn.finishRetreat()` (`TURN_END`), затем
  `turn.finishTurn(battleOver)`:
  - при `playerHp <= 0 || enemyHp <= 0` → `BATTLE_END` → `endBattle(playerWon)`;
  - иначе автомат меняет `activeSide` (`player ↔ enemy`), увеличивает `turnNumber` и
    переходит в `TURN_START` → снова `beginTurn()`;
  - перед/после перехода (с запомненным номером завершающегося хода) истёкшие утилиты
    удаляются через `expireUtilities`, HUD утилит обновляется.
- Конец боя и рестарт:
  - `endBattle(playerWon)` вызывается только в `BATTLE_END`, идемпотентен (повторно не
    показывает результат и не шлёт событие), сбрасывает флаги движения, показывает слой
    результата и отправляет `battle_end`;
  - `restartBattle()` отправляет `battle_restart` и вызывает `this.scene.restart()`
    (`create()` заново создаёт объекты, сбрасывает состояние/ветер/топливо/боезапас, выбор
    оружия, ящики `crates` и утилиты `playerUtilities`, пересоздаёт карточки оружия и текстуру
    рельефа; слушатели снимаются в `onShutdown`; `beginTurn()` хода 1 заново спавнит ящик).
- HUD (обновляется по изменениям, не каждый кадр): HP-бары (как раньше); ветер — подпись
  «ВЕТЕР ±N →/←» и двусторонняя шкала по центру под HP-барами (перерисовка только в
  `beginTurn()`/`create()`); строка утилит `utilityText` слева под HP-баром (x = 24, y = 66,
  14 px, цвет `#12303a`): `УТИЛИТЫ: ×2 УРОН · ЛАЗЕР · НИЗКАЯ ГРАВ.` или пусто (обновление в
  `create()`, `beginTurn()`, при подборе утилиты, в `finishTurn()` при истечении); топливо —
  подпись «ТОПЛИВО N» и полоса внизу слева (обновление при изменении топлива/начале хода);
  кнопки движения `◀`/`▶` слева от «ОГОНЬ!»; карточки оружия справа от «ОГОНЬ!» (обновление
  только при выборе/выстреле/начале хода/подборе оружейного ящика/`create()`); нижняя
  подсказка по управлению. В простое `update()` HUD не перерисовывается.
- Ограничения текущего кода: кислота внизу карты убивает при падении (ring-out), но урона от
  нахождения/подъёма кислоты и Sudden Death пока нет; ИИ стреляет только базукой, не двигается
  и не подбирает/не использует ящики (ящики подбирает только танк игрока); нет ботов-профилей,
  мин, огня от бочек, таймера хода; утилиты «двойное время хода»/«ускорение движения» и
  супер-прыжки (прыжка ещё нет; `low_gravity` влияет на гравитацию снарядов и предпросмотра
  игрока) не реализованы; тайминги фаз хода — в `TURN` (`constants.ts`), а сами переходы — в
  `TurnStateMachine`.

**Урон и физика (`src/game/core/damage.ts` + `damage.test.mjs`, срез 6)**

Чистая детерминированная логика без Phaser/DOM/таймеров/случайности (импортирует
`constants.ts` с `.ts` для Node 24):
- `KnockbackVelocity { vx, vy }`, `BarrelTarget { x, y, radius, alive }`;
- `computeKnockbackVelocity(explosionX, explosionY, targetX, targetY, knockbackForce,
  blastRadius)` — при `knockbackForce <= 0`, `blastRadius <= 0`, нечисловых координатах или
  расстоянии > `blastRadius` возвращает `{ vx: 0, vy: 0 }`; линейное затухание
  `falloff = 1 - distance / blastRadius`; скорость
  `Math.min(knockbackForce * KNOCKBACK.velocityScale * falloff, KNOCKBACK.maxSpeed)`; по X
  направление от эпицентра (при нулевом расстоянии — строго вверх), `vy = dirY * speed -
  KNOCKBACK.liftScale * speed` (подброс вверх); итоговый модуль ограничен
  `KNOCKBACK.maxSpeed` (520); нормализует `-0` к `0`;
- `computeFallDamage(fallDistance)` — целое HP ≥ 0: при `fallDistance <= FALL_DAMAGE.minDistance`
  (90 px, включительно), 0/отрицательных/NaN → 0; выше —
  `clamp(Math.round(fallDistance * FALL_DAMAGE.damagePerPixel), minDamage, maxDamage)` (0.15
  HP/px, 5…40 HP);
- `isRingOut(y, acidTopY)` — `y >= acidTopY` (мгновенная гибель в кислоте);
- `findBarrelsInBlast(barrels, x, y, blastRadius)` — живые бочки с расстоянием
  `<= blastRadius + barrel.radius` (при `blastRadius <= 0` — пусто);
- `collectBarrelChain(barrels, x, y, blastRadius, chainBlastRadius)` — порядок цепной
  детонации обходом в ширину: каждая бочка ровно один раз (Set посещённых, без зацикливания),
  мёртвые пропускаются, входные объекты не мутируются;
- unit-тесты `damage.test.mjs` (`node --test`): нулевой импульс (force/radius/вне радиуса/NaN),
  направления и симметрия X, подброс вверх (в т.ч. строго вверх в эпицентре и сильнее выше
  эпицентра), линейное затухание и граница радиуса, масштаб по `knockbackForce` оружий
  (базука 320 > граната 260 > дробовик 80), лимит `maxSpeed`, детерминированность; урон от
  падения (0/отрицательные/NaN/порог, линейность, монотонность, целочисленность, `maxDamage`);
  ring-out (границы и реальные `TERRAIN.acidTopY`/`GAME.height`); поиск и цепочка бочек
  (радиус, живые/мёртвые, цикл без повторов, BFS-порядок, профиль `BARREL` и пара 330/390).
  на срезе 6 `npm run test` запускал пять наборов: `terrainMask`, `turnState`, `ballistics`,
  `weapons`, `damage` (54 теста); срез 7 добавил шестой набор `crates` (всего 72 теста).

**Ящики и утилиты (`src/game/core/crates.ts` + `crates.test.mjs`, срез 7)**

Чистая детерминированная логика без Phaser/DOM/таймеров (импортирует `constants.ts` с `.ts`
для Node 24; типы `CrateKind = 'medkit' | 'weapon' | 'utility'`, `UtilityId = 'damage_x2' |
'laser_sight' | 'low_gravity'`, `WeaponReward { weaponId, ammo }`, `ActiveUtility { id,
expiresAfterTurn }`, `CrateTarget { x, y, radius, alive, landed }`, `FallingCrate { x, y,
landed }`):
- `shouldSpawnCrate(turnNumber, activeCount)` — `true` на ходах
  `CRATE.firstSpawnTurn + k * CRATE.spawnIntervalTurns` (1, 3, 5, …), если активных живых
  ящиков меньше `CRATE.maxActive` (2); ходы ≤ 0 / NaN и `activeCount >= maxActive` → `false`;
- `pickCrateKind(random)` — взвешенный выбор по `CRATE.kindWeights` в порядке
  `CRATE_KINDS = ['medkit', 'weapon', 'utility']` (random в `[0, 1)`: 0 → medkit, 0.999 →
  utility; при равных весах 1/1/1 границы 1/3 и 2/3; защита от 1/NaN/отрицательных значений);
- `pickCrateSpawnX(random)` — X в `CRATE.spawnMinX..spawnMaxX` (120…840);
- `pickUtility(random)` — `UtilityId` из `CRATE.utilityIds`;
- `pickWeaponReward(rewards, random)` — детерминированный выбор награды из списка, возвращает
  копию `{ weaponId, ammo }`; пустой список бросает понятную ошибку `Error`;
- `stepFallingCrate(crate, dt, wind, surfaceY)` — мутирует переданный объект (как
  `stepProjectile`): только для `!crate.landed` и `dt > 0`; `x += wind *
  CRATE.windDriftPerWind * dt` с clamp по `CRATE.minX..CRATE.maxX` (70…890), `y +=
  CRATE.fallSpeed * dt`; при `y + CRATE.height / 2 >= surfaceY` — `y = surfaceY -
  CRATE.height / 2`, `landed = true`; после приземления и при dt ≤ 0/NaN ничего не меняет;
- `isCratePicked(crate, tankCenterX, tankCenterY)` — `alive && landed && расстояние <=
  CRATE.pickupRadius` (36);
- `findCrateAt(crates, x, y)` — первый живой ящик (включая падающий), в круг радиуса которого
  попала точка; `findCratesInBlast(crates, x, y, blastRadius)` — живые ящики с расстоянием
  `<= blastRadius + crate.radius`; `collectCrateChain(crates, x, y, blastRadius,
  crateBlastRadius)` — BFS-цепочка без повторов/циклов (Set), вход не мутируется;
- `applyMedkit(hp, maxHp, heal)` — `min(maxHp, max(0, hp) + max(0, heal))` (не выше максимума,
  не ниже 0, отрицательный/NaN heal не лечит и не вредит);
- `getUtilityExpiry(turnNumber, activeSide, owner)` — `activeSide === owner ? turnNumber + 2 :
  turnNumber + 1` (в свой ход — до конца следующего своего хода, в ход противника — до конца
  ближайшего своего);
- `addUtility(utilities, id, expiresAfterTurn)` — новый массив без мутации входа; если id уже
  есть — продлевает срок до максимума без дублей, иначе добавляет запись;
- `isUtilityActive(utilities, id, turnNumber)` — есть запись с `id` и `turnNumber <=
  expiresAfterTurn`; `expireUtilities(utilities, turnNumber)` — новый массив без записей с
  `expiresAfterTurn <= turnNumber`;
- `getUtilityDamageMultiplier(utilities, turnNumber)` — `CRATE.utilities.damageX2Multiplier`
  (2) при активной `damage_x2`, иначе 1; `getEffectiveGravity(baseGravity, utilities,
  turnNumber)` — `baseGravity * CRATE.utilities.lowGravityScale` (0.5) при активной
  `low_gravity`, иначе `baseGravity`;
- unit-тесты `crates.test.mjs` (`node --test`, 18 тестов): расписание спавна и лимит
  активных, выбор типа по весам (края 0/0.999, границы 1/3 и 2/3, clamp random),
  `pickCrateSpawnX`, `pickUtility`, `pickWeaponReward` (включая копию и ошибку пустого
  списка), падение под ветром ±10/0, clamp краёв, приземление точно на `surfaceY - height/2`
  и `landed = true`, неизменность после приземления и при dt ≤ 0/NaN, подбор (`landed &&
  alive`, граница `pickupRadius`), аптечка (лечение, потолок `maxHp`, heal ≤ 0, hp ≤ 0),
  expiry в свой ход/ход противника, продление без дублей, активность/истечение,
  множитель урона и гравитация, `findCrateAt`/`findCratesInBlast`/`collectCrateChain`
  (радиус, живые/мёртвые, цикл, линейная цепочка, вход не мутируется), согласованность
  конфига `CRATE`. `npm run test` запускает шесть наборов (`terrainMask`, `turnState`,
  `ballistics`, `weapons`, `damage`, `crates`) — всего 72 теста.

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
- `ExplosionProfile` — общий профиль взрыва (`damage`, `blastRadius`, `splashMaxDamage`,
  `splashMinDamage`, `craterRadius`, `knockbackForce`); ему структурно соответствуют и
  `WeaponConfig`, и `BARREL` из `constants.ts`;
- `getDirectDamage(profile)` — `profile.damage` (`Pick<ExplosionProfile, 'damage'>`);
- `computeSplashDamage(profile, distance)` — линейно от `splashMaxDamage` (центр) до
  `splashMinDamage` (граница `blastRadius`) с `Math.round`; вне радиуса или при
  `blastRadius <= 0` — 0 (принимает `Pick<ExplosionProfile, 'blastRadius' |
  'splashMaxDamage' | 'splashMinDamage'>`);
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
  - `knockbackForce` (базука 320, граната 260, дробовик 80) применяется в бою через
    `computeKnockbackVelocity`/`applyKnockback` (срез 6);
- unit-тесты `weapons.test.mjs` (`node --test`): `getOwnTurnNumber`, `createWeaponAmmo`,
  `consumeWeaponAmmo` (2→1→0→0, бесконечный −1, списание за атаку), `isWeaponUnlocked`/
  `canUseWeapon` (turnDelay 0/2, нулевой/бесконечный запас, комбинации), урон базуки 45/32→8/72
  и монотонность, урон гранаты/дробовика из конфига, контракт полей `WEAPONS`/`getWeaponConfig`,
  `getSpreadAngles`. Срез 7 добавил шестой набор `crates`: `npm run test` запускает
  `terrainMask`, `turnState`, `ballistics`, `weapons`, `damage`, `crates` (72 теста).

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
- кислота хранится/запрашивается/рисуется в `TerrainMask`/`TerrainRenderer`; мгновенный
  ring-out при падении в неё реализован в сцене через `isRingOut` (`core/damage.ts`, срез 6).
  Подъём кислоты и урон вне падения (Sudden Death) — следующие срезы.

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
  анти-повтор, край карты, детерминированность). Срез 7 добавил шестой набор
  `crates.test.mjs`: `npm run test` запускает `terrainMask`, `turnState`, `ballistics`,
  `weapons`, `damage`, `crates` (72 теста).

**Константы (`src/game/constants.ts`)**
- `GAME`, `COLORS` (включая цвета грунта, камня, кислоты, с среза 5 — `grenadeProjectile` и
  `tracer`, с среза 6 — `barrel`, `barrelDark`, `barrelBand`, с среза 7 — `crateBody`,
  `crateDark`, `crateBand`, `crateCanopy`, `crateCanopyLight`, `crateRope`, `crateMedkit`,
  `crateWeapon`, `crateUtility`, `crateSymbol`, `laserSight`), `TERRAIN` (2D-сетка, форма
  карты, `rockTopY`/`acidTopY`, `craterRadius` — остаётся для тестов маски, сцена использует
  `weapon.craterRadius`), `TERRAIN_RENDER` (ключ текстуры, depth, толщины кромок/ватерлинии),
  `TANK` (стартовые `playerX`/`enemyX`, `maxHp` и т.д.), `AIM` (`minAngle: 5`,
  `minAngleHitscan: -15`, `maxAngle: 85`, сила/скорости), `PROJECTILE` (`gravity: 520`,
  `minSpeed: 360`, `maxSpeed: 760`, `radius: 6`; дублирующие урон/радиус удалены — они теперь в
  `WeaponConfig`), `WEAPON_FX` (`grenadeRestitution: 0.55`, `shotgunSpreadDeg: 3`,
  `hitscanStep: 2`, `tracerWidth: 2`, `tracerDurationMs: 140`, `previewStep: 0.065`,
  `previewSteps: 30`, `hitscanPreviewDotEvery: 10`), `WEAPON_HUD` (раскладка карточек оружия:
  112×54, gap 8, rightMargin 20, centerY 583), `WIND` (`min: -10`, `max: 10`,
  `accelPerUnit: 4`, `edgeMargin: 140`, `edgeCenterBiasChance: 0.65`), `MOVEMENT`
  (`maxFuel: 150`, `speed: 110`, `fuelPerPixel: 1`, `minX: 36`, `maxX: 924`), `AI`, `TURN`
  (`retreatMs: 3000`, `battleEndDelayMs: 650`), `KNOCKBACK` (`gravity: 1000`,
  `velocityScale: 0.9`, `liftScale: 0.5`, `maxSpeed: 520`), `FALL_DAMAGE` (`minDistance: 90`,
  `damagePerPixel: 0.15`, `minDamage: 5`, `maxDamage: 40`), `BARREL` (`radius: 15`,
  `width: 24`, `height: 32`, `positions: x=330/390/690`, `blastRadius: 100`, `damage: 55`,
  `splashMaxDamage: 40`, `splashMinDamage: 10`, `craterRadius: 54`, `knockbackForce: 380`),
  `CRATE` (`radius: 16`, `width: 28`, `height: 28`, `spawnY: -30`, `fallSpeed: 70`,
  `windDriftPerWind: 4.5`, `minX: 70`, `maxX: 890`, `spawnMinX: 120`, `spawnMaxX: 840`,
  `pickupRadius: 36`, `firstSpawnTurn: 1`, `spawnIntervalTurns: 2`, `maxActive: 2`,
  `kindWeights: { medkit: 1, weapon: 1, utility: 1 }`, `medkitHeal: 25`,
  `weaponRewards: [{ weaponId: 'shotgun', ammo: 2 }]`, `utilityIds: ['damage_x2',
  'laser_sight', 'low_gravity']`, `utilities: { damageX2Multiplier: 2, lowGravityScale: 0.5 }`,
  профиль взрыва `blastRadius: 64`, `damage: 25`, `splashMaxDamage: 20`, `splashMinDamage: 5`,
  `craterRadius: 30`, `knockbackForce: 200`), `CRATE_FX` (только view: depth 2, геометрия
  купола/строп, толщина/альфа лазера, тайминг всплывающего текста подбора) и
  `CRATE_TEXT_COLORS` (CSS-цвета текста аптечки/оружия/утилиты).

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
    попадание луча хитскана (включая попадание в бочку с `direct: false`); `hit_tank`
    (`{ target, damage, owner }`) сохранён;
  - срез 6: `barrel_exploded` (`{ x, y, owner }`), `unit_knocked`
    (`{ side, source, force, vx, vy }`), `fall_damage` (`{ side, damage, fallDistance }`),
    `ring_out` (`{ side }`);
  - срез 7: `crate_spawned` (`{ kind, turn, x, wind }`), `crate_picked` (`{ kind: 'medkit',
    side: 'player', heal }` / `{ kind: 'weapon', side: 'player', weapon_id, ammo }` /
    `{ kind: 'utility', side: 'player', utility_id, expiresAfterTurn }`), `crate_destroyed`
    (`{ kind, x, y, owner }`); `projectile_hit` с `direct: false` отправляется и при
    попадании снаряда/луча в ящик (урон оружия не начисляется, взрыв — по профилю `CRATE`).
  Новых имён событий нет — используются уже зарегистрированные в `core/events.ts`.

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

## 2. Целевая структура (план ДЗ2; часть реализована срезами 1–7)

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
    damage.ts             # [срез 6] отбрасывание, fall damage, ring-out, поиск/цепочка бочек
    damage.test.mjs       # [срез 6] unit-тесты урона/физики (node --test)
    crates.ts             # [срез 7] спавн/падение под ветром, подбор, цепочка, аптечка, утилиты
    crates.test.mjs       # [срез 7] unit-тесты ящиков/утилит (node --test)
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
    Core --> Crates["crates"]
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
`shot_fired`, `projectile_hit`; ИИ стреляет базукой через `enemyWeapon`. Срез 6 — готовы
`core/damage.ts` (+ unit-тесты), `KNOCKBACK`/`FALL_DAMAGE`/`BARREL` и цвета бочек, общий
`ExplosionProfile` для оружия и бочек, бочки на рельефе с цепной детонацией и прямым
попаданием снаряда/луча, отбрасывание (`knockbackForce`), гравитация/приземление/fall damage,
ring-out в кислоте и досрочное завершение `RETREAT` при падении активного юнита, фактические
позиции танков в прицеле/дуле/центрах/ИИ; события `barrel_exploded`, `unit_knocked`,
`fall_damage`, `ring_out`. Срез 7 — готовы `core/crates.ts` (+ unit-тесты),
`CRATE`/`CRATE_FX`/цвета, парашютные ящики в `TURN_START` со сносом ветром и приземлением,
подбор танком игрока (аптечка +25, оружие +2 заряда дробовика, утилиты `damage_x2`,
`laser_sight`, `low_gravity`), расстрел/цепные взрывы ящиков вместе с бочками, HUD утилит,
истечение утилит в конце следующего хода игрока; события `crate_spawned`, `crate_picked`,
`crate_destroyed`.
Оставшееся содержимое `TURN_START`/`TURN_END` (подъём кислоты и Sudden Death), мины, огонь/напалм
от бочек, подбор ящиков ИИ и выбор оружия ИИ, `bot.ts` (ошибка/пристрелка/профили, фаза 2),
таймер хода, пауза/настройки/звук, утилиты «двойное время хода»/«ускорение движения»,
прыжок/джетпак и остальной каталог `view/` ещё не реализованы — это следующие срезы по
`docs/AGENT_WORKFLOW.md` §7.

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
  нет; `core/terrainMask.ts`, `core/turnState.ts`, `core/ballistics.ts`, `core/weapons.ts`,
  `core/damage.ts`, `core/crates.ts` и `configs/weapons.ts` (`WEAPONS` + `getWeaponConfig`)
  подключены к сцене; остальные `core`/`configs` (`bot.ts`, `bots.ts`, `levels.ts`, `index.ts`)
  не должны попадать в стартовый бандл, пока не подключены.
- Урон/радиус взрыва/кратер/отбрасывание оружия, бочки и ящика берутся из `ExplosionProfile`
  (`WeaponConfig`, `BARREL` или `CRATE`: `damage`, `blastRadius`, `splashMaxDamage`,
  `splashMinDamage`, `craterRadius`, `knockbackForce`), а не из магических чисел сцены;
  параметры ящиков/утилит (ветер, расписание, награды, множители, срок действия) — в `CRATE`;
  коэффициенты физики (гравитация, falloff, подброс, урон от падения, лимит скорости) — в
  `KNOCKBACK`/`FALL_DAMAGE`.
- Утилиты игрока живут в `playerUtilities` до конца хода `expiresAfterTurn`; срок считается
  чистой `getUtilityExpiry` (свой ход — `turn + 2`, ход противника — `turn + 1`), истечение —
  в `finishTurn()` через `expireUtilities`; при рестарте массив пуст.
- Публичная ссылка GitHub Pages остаётся играбельной после каждого среза.

## 4. Бюджет производительности и загрузки

Подробнее — `docs/PROJECT_PLAN.md` §9; здесь кратко целевые ориентиры:

| Метрика | Бюджет |
|---|---|
| JS/CSS (gzip) | ≤ 450–500 KB (сейчас ≈ 373 KB, почти всё Phaser; ассетов нет) |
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
