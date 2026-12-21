# CHANGELOG

Короткий журнал работы над проектом. Не нужно писать длинный отчёт.

## Подготовка к ДЗ №2 — срез 6: бочки, отбрасывание, урон от падения и ring-out

**Что сделано:**

- `src/game/core/damage.ts` — чистая детерминированная логика без Phaser/DOM/таймеров
  (обычные объекты/интерфейсы, импорты констант с `.ts` для Node 24):
  - `computeKnockbackVelocity(explosionX, explosionY, targetX, targetY, knockbackForce,
    blastRadius)` → `{ vx, vy }`: ноль при `knockbackForce <= 0`, `blastRadius <= 0`,
    нечисловых координатах или расстоянии > радиуса; линейное затухание `1 - distance /
    blastRadius`; скорость `min(knockbackForce * KNOCKBACK.velocityScale * falloff,
    KNOCKBACK.maxSpeed)`; направление по X от эпицентра (в нуле — строго вверх), вертикальный
    подброс `-KNOCKBACK.liftScale * speed` (вверх — отрицательный Y), итоговый модуль ограничен
    `KNOCKBACK.maxSpeed`;
  - `computeFallDamage(fallDistance)` → целое HP ≥ 0: до `FALL_DAMAGE.minDistance`
    включительно, 0 и отрицательные/NaN → 0; выше — `round(fallDistance *
    damagePerPixel)` с границами `minDamage`…`maxDamage`;
  - `isRingOut(y, acidTopY)` — `y >= acidTopY`;
  - `findBarrelsInBlast(barrels, x, y, blastRadius)` — живые бочки в
    `blastRadius + barrel.radius`; `collectBarrelChain(barrels, x, y, blastRadius,
    chainBlastRadius)` — BFS-порядок цепной детонации, каждая бочка ровно один раз (Set,
    без зацикливания), мёртвые пропускаются, вход не мутируется.
- `src/game/core/damage.test.mjs` — 14 unit-тестов на встроенном `node --test` (без
  зависимостей): нулевой knockback (force/radius/вне радиуса/NaN/граница), направления X и
  симметрия, строго вверх в эпицентре, подброс сильнее выше эпицентра, линейное затухание и
  граница радиуса, масштаб по `knockbackForce` оружий (базука 320 > граната 260 > дробовик
  80), лимит `maxSpeed`, детерминированность; fall damage (0/отрицательные/NaN/порог,
  линейность, монотонность, целочисленность, `maxDamage`); ring-out (граница и реальные
  `TERRAIN.acidTopY`/`GAME.height`); поиск и цепочка бочек (радиус, живые/мёртвые, цикл без
  повторов, BFS-порядок, профиль `BARREL` и пара 330/390). В `package.json` script `test`
  добавлен пятый набор; всего 54 теста.
- `src/game/constants.ts` — добавлены цвета бочек (`barrel`, `barrelDark`, `barrelBand`),
  `KNOCKBACK` (`gravity: 1000`, `velocityScale: 0.9`, `liftScale: 0.5`, `maxSpeed: 520`),
  `FALL_DAMAGE` (`minDistance: 90`, `damagePerPixel: 0.15`, `minDamage: 5`, `maxDamage: 40`),
  `BARREL` (`radius: 15`, `width: 24`, `height: 32`, позиции `x = 330/390/690`, `blastRadius:
  100`, `damage: 55`, `splashMaxDamage: 40`, `splashMinDamage: 10`, `craterRadius: 54`,
  `knockbackForce: 380`). Прежние константы и seed-конфиги оружия не менялись.
- `src/game/core/weapons.ts` — добавлен `ExplosionProfile` (`damage`, `blastRadius`,
  `splashMaxDamage`, `splashMinDamage`, `craterRadius`, `knockbackForce`), `getDirectDamage`/
  `computeSplashDamage` переведены на структурные `Pick<ExplosionProfile, ...>` (подходит и
  `WeaponConfig`, и `BARREL`); поведение и тесты оружия не изменились.
- `src/game/GameScene.ts`:
  - бочки: `createBarrels`/`createBarrelView` в `create()` после `TerrainMask`/
    `TerrainRenderer` (процедурный красно-жёлтый корпус в `Container`, depth 2, позиции из
    `BARREL.positions`, центр на `terrain.surfaceYAt(x) - BARREL.height / 2`), `syncBarrels`
    после кратеров; `findBarrelAt` (круг `barrel.radius`); попадание снаряда в бочку
    (`updateProjectile` → `resolveBarrelProjectileHit`) и луча дробовика (`traceHitscanRay` →
    `detonateBarrelAndChain`) останавливает снаряд/луч и детонирует бочку без дополнительного
    урона оружия; любой взрыв задевает живые бочки в `blastRadius + radius`
    (`triggerBarrelChain` через `collectBarrelChain`), цепная детонация синхронная, каждая
    бочка взрывается ровно один раз (`detonateBarrel`: `alive=false`, уничтожение визуала,
    `resolveBlast(BARREL, ...)`, `barrel_exploded` `{ x, y, owner }`); `projectile_hit`
    сохранён (в т.ч. `direct: false` при попадании в бочку);
  - взрывы обобщены в `resolveBlast(profile, x, y, owner, directHit, source)`: `spawnExplosion`,
    `applyDamage(profile, ...)` (прежние цифры урона сохранены), `applyKnockback` до кратера
    (танки помечаются `airborne` с `fallPeakY`, повторный взрыв суммирует импульс с clamp по
    `KNOCKBACK.maxSpeed`, событие `unit_knocked` `{ side, source, force, vx, vy }`),
    `applyCrater` (`destroyAt`/`redraw`, `syncTankGround` пропускает `airborne`, `syncBarrels`),
    `updateHud`; `applyDamage` принимает `ExplosionProfile` и использует фактические центры
    танков (`root.y - hitOffsetY`);
  - `TankView` расширен полями `vx`, `vy`, `airborne`, `fallPeakY`; в `update()` (кроме
    `BATTLE_END`) работают `updateAirborneTanks(dt)` (гравитация `KNOCKBACK.gravity`,
    интегрирование `x`/`y`, пик `fallPeakY`, ring-out `isRingOut(y, acidTopY)`, приземление на
    `surfaceYAt(x)` внутри карты, за краями карты — падение в кислоту) и
    `checkRetreatInterrupt()`; `handleFallLanding` (`computeFallDamage`, HP не ниже 0,
    всплывающий урон, `fall_damage` `{ side, damage, fallDistance }`); `handleRingOut` (HP = 0,
    скрытие танка, `spawnAcidSplash`, `ring_out` `{ side }`); падение активного юнита с уроном/
    ring-out (или гибель любого) в `RETREAT` завершает retreat досрочно после приземления всех
    танков (`finishTurn()` с защитой перехода; `scheduleRetreatEnd` проверяет тот же
    бой/сторону/номер хода через `isSameTurn`);
  - движение заблокировано, пока танк в воздухе (`canPlayerMove`); `syncTankGround` не
    телепортирует `airborne`-танки; `handlePointerAim`, `getMuzzle`, `getTankCenter(s)`,
    `updateProjectile`, `findEnemyShot`/`simulateEnemyShot` и `resolveHitscan` используют
    фактические позиции танков (`root`), чтобы попадания по подброшенному/падающему танку
    работали; `applyKnockback` использует `knockbackForce` базуки/гранаты/дробовика/бочки.
- Обновлены `docs/ARCHITECTURE.md` и `README.md`.

**Проверки:** `npm run test` — 5 наборов, 54 теста (14 новых в `damage.test.mjs`, все
проходят, ~0.2 с); `npm run typecheck` — без ошибок; `npm run build` — успешно; бандл
`dist/assets/index-*.js`: 1403.99 → 1410.01 kB (gzip 368.54 → 370.34 kB, +1.80 kB). Smoke в
headless Chrome (CDP, dev-сервер, временный отладочный хук удалён): на старте видны 3 бочки на
рельефе, не перекрывают танки; дробовик в −15° попал в бочку → `barrel_exploded` ×2 (цепочка
330→390), два кратера, третья бочка цела, `projectile_hit` ×2; базука прямым попаданием —
45 урона, `unit_knocked` (`force: 320`, враг отброшен x 810→877, приземлился), `hit_tank`/
`projectile_hit`; граната — 38 direct, `unit_knocked` (`force: 260`), взрыв по таймеру;
дробовик в центр врага — 2×16, 2 `projectile_hit`, заряд 2→1; падение активного игрока с
высоты 282 px в `RETREAT` — `fall_damage` 40, HP 100→60, ранний переход хода к противнику;
ring-out врага в кислоте в `RETREAT` — `ring_out`, HP 0, танк скрыт, `BATTLE_END` и экран
результата, один `battle_end`; 3 рестарта клавишей `R` — бочки (3 живых/видимых), танки
(позиции/видимость/HP 100) и состояние сбрасываются, `battle_end` не дублируется; ошибок
консоли нет (кроме ожидаемого 404 `favicon.ico`). Dev-сервер и Chrome остановлены.

**Что не менялось / не входит:** баланс/seed-значения оружия (`WEAPONS`, `knockbackForce`
320/80/260), HP 100, баллистика/ветер/движение/отступление 3 с, рельеф/рендер/кислота-зона,
автомат хода, HUD-раскладка, сетка/шум/тайминги ИИ (враг по-прежнему только базука), старые
события и их параметры (`shot_player`/`shot_enemy`, `hit_tank`, `projectile_hit`,
`turn_start`, `battle_start/end/restart`); `core/ballistics.ts`, `core/turnState.ts`,
`core/terrainMask.ts`, `core/events.ts`, `AnalyticsService`, `PlatformAdapter`, `config.ts`,
`main.ts`, `style.css`, `index.html`, `configs/types.ts`, `configs/weapons.ts`,
`configs/bots.ts`, `configs/levels.ts`, `configs/index.ts` не менялись. Не добавлялись: мины,
ящики/утилиты, огонь/напалм от бочек, Sudden Death/подъём кислоты, движение и выбор оружия
ИИ, профили ботов/пристрелка/фаза 2, таймер хода, пауза/настройки/звук, мета-прогрессия;
новых зависимостей, ассетов и имён событий нет (использованы зарегистрированные
`barrel_exploded`, `unit_knocked`, `fall_damage`, `ring_out`).

## Подготовка к ДЗ №2 — срез 5: оружие, боезапас и Turn Delay

**Что сделано:**

- `src/game/configs/types.ts` и `src/game/configs/weapons.ts` — `WeaponConfig` аккуратно
  расширен data-driven полями `splashMaxDamage`, `splashMinDamage`, `craterRadius` (урон,
  радиус взрыва и кратер теперь берутся из конфига оружия, а не из `PROJECTILE`/сцены):
  - базука: `damage: 45`, `splashMaxDamage: 32`, `splashMinDamage: 8`, `blastRadius: 72`,
    `craterRadius: 64`, `affectedByWind: true`, `ammo: -1`, `turnDelay: 0` (инвариант
    срезов 1–4 сохранён);
  - граната: `damage: 38`, `splashMaxDamage: 28`, `splashMinDamage: 8`, `blastRadius: 64`,
    `craterRadius: 56`, `fuseTime: 3`, `bounces: true`, `affectedByWind: false`, `ammo: -1`,
    `turnDelay: 0`;
  - дробовик: `category: 'hitscan'`, `damage: 16`, `splashMaxDamage: 12`,
    `splashMinDamage: 4`, `blastRadius: 26`, `craterRadius: 18`, `projectilesCount: 2`,
    `affectedByWind: false`, `bounces: false`, `fuseTime: 0`, `ammo: 2`, `turnDelay: 0`.
  `knockbackForce` сохранён в конфигах, но в бою пока не используется (срез 6).
- `src/game/core/weapons.ts` — чистая логика без Phaser/DOM/таймеров (обычные объекты,
  импорты с `.ts` для Node 24): `createWeaponAmmo`, `getOwnTurnNumber`
  (`Math.ceil(turnNumber / 2)`), `isWeaponUnlocked`, `canUseWeapon`, `consumeWeaponAmmo`
  (один заряд за атаку, не за снаряд; `-1` не меняется, конечный не ниже 0),
  `getDirectDamage`, `computeSplashDamage` (линейно `splashMaxDamage → splashMinDamage` в
  пределах `blastRadius`, `Math.round`, вне радиуса 0), `getSpreadAngles`.
- `src/game/core/weapons.test.mjs` — 10 unit-тестов на встроенном `node --test`:
  `getOwnTurnNumber` (1→1, 2→1, 3→2, 4→2, 5→3), `createWeaponAmmo` для `WEAPONS`,
  `consumeWeaponAmmo` (2→1→0→0, бесконечный −1, списание за атаку), `isWeaponUnlocked`/
  `canUseWeapon` (turnDelay 0 и синтетический 2, нулевой/бесконечный запас, комбинации),
  урон базуки 45 / 32→8 / 72 / вне радиуса 0 и монотонность, урон гранаты и дробовика из
  конфигов, контракт полей `WEAPONS`/`getWeaponConfig`, `getSpreadAngles`.
  В `package.json` script `test` добавлен четвёртый набор; всего 40 тестов.
- `src/game/constants.ts` — добавлены `AIM.minAngleHitscan: -15` (дробовику можно целиться
  чуть вниз; для базуки/гранаты остался `AIM.minAngle: 5`), `WEAPON_FX`
  (`grenadeRestitution: 0.55`, `shotgunSpreadDeg: 3`, `hitscanStep: 2`, `tracerWidth: 2`,
  `tracerDurationMs: 140`, `previewStep: 0.065`, `previewSteps: 30`,
  `hitscanPreviewDotEvery: 10`), `WEAPON_HUD` (раскладка карточек 112×54, gap 8,
  rightMargin 20, centerY 583), цвета `grenadeProjectile` и `tracer`. Из `PROJECTILE` удалены
  ставшие дублирующими `explosionRadius`, `maxDirectDamage`, `maxSplashDamage`,
  `minSplashDamage` (использовались только сценой); `gravity/minSpeed/maxSpeed/radius`,
  `AIM.maxAngle/minPower/maxPower` не менялись. `TERRAIN.craterRadius` оставлен (используется
  тестами маски), сцена режет кратер по `weapon.craterRadius`.
- `src/game/GameScene.ts`:
  - раздельные `playerWeapon`/`enemyWeapon` (враг всегда базука), `playerAmmo =
    createWeaponAmmo(WEAPONS)`; `resetState()` сбрасывает выбор на базуку и полный боезапас;
  - выбор оружия игроком: клавиши `1`/`2`/`3` (`KeyCodes.ONE/TWO/THREE`) и три кнопки-карточки
    HUD внизу справа (название, `∞`/число заряда или «Ход N» при `turnDelay`, жёлтая подсветка
    выбранного, серые недоступные с отключённым вводом); только в `PLAYER_CONTROL` +
    `activeSide === 'player'` и по `canUseWeapon`; успешный выбор меняет `playerWeapon`,
    прижимает угол к диапазону оружия и шлёт `weapon_selected` (`{ weapon_id }`); вне хода
    игрока/в полёте/отступлении выбор игнорируется; HUD обновляется только по изменениям
    (выбор/выстрел/начало хода/`create()`); нижняя подсказка обновлена;
  - авто-переключение на базуку при начале хода игрока и после расхода последнего заряда
    (`ensurePlayerWeaponAvailable`), дополнительная проверка `canUseWeapon` в `launchShot`;
  - `launchShot(owner)`: оружие стороны, проверка для игрока, угол/дуло/скорость до списания,
    `turn.beginProjectile()`, списание заряда один раз за атаку, обновление HUD, старые
    `shot_player`/`shot_enemy` (`{ angle, power }`) и новое `shot_fired`
    (`{ weapon_id, turn, affectedByWind, owner }`); для `hitscan` — `resolveHitscan` сразу,
    без летящего снаряда; иначе `Projectile` с `weapon` и `fuseRemaining = weapon.fuseTime`
    (цвет круга по категории);
  - граната: ветер `windAcceleration(wind, projectile.weapon.affectedByWind)` = 0; таймер
    `fuseRemaining` уменьшается на шаг подшага; по истечении — взрыв в текущей точке с
    `directHit = false`; прямое попадание — взрыв сразу; выход за границы — `resolveMiss`;
    столкновение с твёрдым рельефом при `bounces && fuseTime > 0` — возврат на предыдущую
    не-твёрдую позицию и `reflectVelocity(..., WEAPON_FX.grenadeRestitution)`, таймер идёт
    дальше; без `bounces` — взрыв при контакте как у базуки;
  - дробовик: `resolveHitscan` пускает `projectilesCount` лучей через `getSpreadAngles` из
    дула; `traceHitscanRay` шагает по 2 px до круга танка (`TANK.hitRadius`, `direct: true`),
    твёрдого рельефа (`direct: false`) или края экрана (мимо); на каждое попадание — трассер
    (`Graphics` + tween с `destroy`), `spawnExplosion`, урон/кратер из конфига,
    `projectile_hit` (`{ weapon_id, owner, direct }`), `redraw(dirty)`; после лучей —
    `syncTankGround()`, `updateHud()`, ровно один `turn.beginRetreat()`, статус и
    `scheduleRetreatEnd()`; урон/кратеры применяются последовательно;
  - `applyDamage`/`resolveExplosion` переведены на `weapon.damage`/`computeSplashDamage`/
    `weapon.craterRadius`; для базуки сохранены 45 / 32→8 / радиус 72 / кратер 64,
    `enemyDamageMultiplier`, `hit_tank` и прежние эффекты; `projectile_hit` отправляется на
    каждое попадание (взрыв снаряда и каждый луч дробовика);
  - `drawTrajectory()` использует `playerWeapon`: для базуки/гранаты `stepProjectile` с
    ветром по `affectedByWind` (граната без ветра), для хитскана — прямые лучи разброса до
    рельефа/края без гравитации/ветра; `previewMotion` переиспользуется;
  - ИИ (`findEnemyShot`/`simulateEnemyShot`) использует `enemyWeapon` (базука, ветер влияет);
    сетка, шум, задержки не менялись.
- Обновлены `docs/ARCHITECTURE.md` и `README.md`.

**Проверки:** `npm run test` — 4 набора, 40 тестов (все проходят); `npm run typecheck` — без
ошибок; `npm run build` — успешно; бандл `dist/assets/index-*.js`: 1397.46 kB → 1403.99 kB
(gzip 366.87 → 368.54 kB, +1.67 kB). Smoke в headless Chrome (CDP, dev-сервер): старт — выбрана
базука, карточки `∞`/2/`∞`; выбор клавишами `1`/`2`/`3` и кликом по карточке шлёт
`weapon_selected`; базука 50°/50 при ветре 0…−5 — прямое попадание 45, `projectile_hit`
`direct: true`; дробовик с чистого старта в центр врага — 2 луча, 2×16 = 32 урона, 2
`projectile_hit`, заряд 2→1; второй выстрел в землю — 2 луча, заряд 1→0 и авто-возврат базуки
без `weapon_selected`, пустой дробовик не выбирается клавишей и карточкой; выбор игнорируется
в ход врага и в отступлении; граната (низкий выстрел) — `affectedByWind: false`, взрыв по
таймеру через ~3016 мс, `projectile_hit` `direct: false`; бой завершается (победа/поражение),
`R` перезапускает бой и сбрасывает заряды/выбор (дробовик снова доступен); ошибок страницы,
исключений и warning/error в консоли нет. Dev-сервер остановлен.

**Что не менялось / не входит:** HP 100, генерация ветра и его правила, топливо/движение/
отступление 3 с, рельеф/кислота/отрисовка, сетка/шум/тайминги ИИ (враг по-прежнему только
базука), старые события и их параметры (`shot_player`/`shot_enemy` `{ angle, power }`,
`hit_tank` `{ target, damage, owner }`, `turn_start`, `battle_start/end/restart`);
`core/turnState.ts`, `core/terrainMask.ts`, `core/events.ts`, `AnalyticsService`,
`PlatformAdapter`, `config.ts`, `main.ts`, `style.css`, `index.html`, `configs/bots.ts`,
`configs/levels.ts`, `configs/index.ts` не менялись. Не добавлялись: отбрасывание/knockback,
fall damage, ring-out/урон кислоты, бочки/мины/ящики, Sudden Death, движение и выбор оружия
ИИ, профили ботов/пристрелка/фаза 2, таймер хода, пауза/настройки/звук, мета-прогрессия;
новых зависимостей, ассетов и имён событий нет.

## Подготовка к ДЗ №2 — срез 4: баллистика, ветер, топливо и движение

**Что сделано:**

- `src/game/core/ballistics.ts` — чистая логика без Phaser/DOM: `stepProjectile` (общий шаг
  для реального снаряда, предпросмотра траектории и симуляции ИИ; при ветре 0 совпадает с
  прежним циклом), `computeLaunchVelocity` (прежняя формула скорости/угла),
  `windAcceleration` (0 при `affectedByWind: false`, иначе `wind * WIND.accelPerUnit`),
  `reflectVelocity` (отражение от горизонтальной поверхности, пока только функция и тест),
  `generateWind` (целое −10…+10, анти-повтор, смещение к центру у края карты,
  детерминированность при переданном `random`, без циклов).
- `src/game/core/ballistics.test.mjs` — 15 unit-тестов на встроенном `node --test`:
  ветер/запуск/шаг/парабола/отклонение ±10 (~40–80 px), рикошет, генерация ветра (диапазон,
  анти-повтор, bias у левого/правого края, границы `edgeMargin`, крайние значения `random`).
  `npm run test` запускает три набора (`terrainMask`, `turnState`, `ballistics`).
- `src/game/constants.ts` — добавлены `WIND` (`min: -10`, `max: 10`, `accelPerUnit: 4`,
  `edgeMargin: 140`, `edgeCenterBiasChance: 0.65`) и `MOVEMENT` (`maxFuel: 150`, `speed: 110`,
  `fuelPerPixel: 1`, `minX: 36`, `maxX: 924`); в `TURN` заглушки `missRetreatMs`/
  `explosionRetreatMs` заменены на `retreatMs: 3000`, `battleEndDelayMs: 650` сохранён.
  Остальные значения констант не менялись.
- `src/game/GameScene.ts` — подключён `getWeaponConfig('bazooka')` из `configs/weapons.ts`
  (только `affectedByWind`); ветер генерируется один раз в `beginTurn()` (`TURN_START`) с
  позицией активной стороны, анти-повтором и bias у края, в `turn_start` добавлен параметр
  `wind`; ветер учитывается в реальном снаряде, `drawTrajectory` и `simulateEnemyShot`/
  `findEnemyShot`. Позиции танков в бою динамические (`playerTank.x`/`enemyTank.x`).
  Добавлены топливо и горизонтальное движение танка игрока (`Q`/`E` и экранные кнопки
  `◀`/`▶`, скорость 110 px/s, расход пропорционально пути, clamp по границам карты,
  привязка к рельефу) в `PLAYER_CONTROL` и `RETREAT`; `RETREAT` — 3 с с движением игрока
  (без прицела/выстрела), при гибели танка — 650 мс до экрана результата. Флаги зажатия
  сбрасываются на `pointerup`/`pointerout`/потере фокуса/рестарте, слушатели снимаются в
  `onShutdown`. HUD: шкала и подпись ветра (обновление при смене ветра), подпись и полоса
  топлива (обновление при изменении), кнопки движения, обновлённая нижняя подсказка.
- Обновлены `docs/ARCHITECTURE.md` и `README.md`.

**Что не менялось / не входит:** урон 45/32→8, радиус кратера 64, HP 100, скорости/углы/
мощность, тайминги ИИ (`turnDelayMs`/`shotDelayMs`) и шум прицеливания, стартовые позиции
`TANK.playerX`/`enemyX`, рельеф/кислота, экран результата, рестарт, старые 6 событий и
параметры `shot_*`/`hit_tank`; `core/turnState.ts`, `core/terrainMask.ts`, `core/events.ts`,
`AnalyticsService`, `PlatformAdapter`, `config.ts`, `main.ts`, `style.css`, `index.html`,
`configs/*` не менялись. Не добавлялись: переключение/выбор оружия, граната/дробовик/рикошет
и таймер взрыва в бою, отбрасывание/fall damage, ring-out/урон кислоты, бочки/мины/ящики,
Sudden Death, движение ИИ, профили ботов/фаза 2, таймер хода, пауза/настройки/звук,
мета-прогрессия; новых зависимостей и ассетов нет. Рикошет `reflectVelocity` в бою пока не
включён.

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
