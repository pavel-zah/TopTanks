# Архитектура TopTanks

Документ ведём с ДЗ2. Здесь два раздела: **как устроен код сейчас** и **целевая
структура ДЗ2** — она реализована срезами 1–9; ниже отмечено, что осталось на ДЗ3/ДЗ4.
Поверх среза 9 выполнен визуальный редизайн в стиле Tank Stars (`7c3cf97`, см. отдельный
раздел ниже и `docs/REDESIGN_CONTRACTS.md`); игровая логика `core/*` и `configs/*` при этом
не менялась. Поверх боя добавлен HTML/CSS-мета-слой (главное меню, прогрессия, магазин,
ангар, VK Games Storage, спринты S0–S12 из `docs/MAIN_MENU_SPRINTS.md`) — см. §1.3; ядро
боя `core/*` и `configs/*` не переписывалось (в `GameScene.ts` только мета-интеграция S11).

Статус на срез 9 + редизайн `7c3cf97` (финальная сборка ДЗ2):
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
- срез 8: добавлена чистая логика ИИ `src/game/core/bot.ts` (+ unit-тесты `bot.test.mjs`):
  `getAiPhase`, `getPhaseProfile`, `getPhaseDamageMultiplier`, `getAimErrorScale`,
  `applyAimError`, `createAimCorrectionState`/`updateAimCorrection`/`getEffectiveMissStreak`,
  `chooseBotWeapon`, `planBotMove`, `getBotMuzzlePoint`, `planBotShot`. В `constants.ts` —
  `AI_PHASE`, `AI_ERROR`, `AI_BEHAVIOR`, `BOT_FX`, новые тайминги/предпочтения в `AI`,
  `TANK.barrelTipOffset`, цвета бейджа/шкалы. В `GameScene.ts` подключены 4 уровня кампании
  из `configs/levels.ts` (профили `configs/bots.ts`: sniper → sniper → loot_hunter →
  demolitionist, флаги `enabledMechanics`: ветер/бочки/ящики/отбрасывание), кампания в памяти
  сцены (`levelIndex`, `wins`), фаза 2 после 3 побед (точность ×0.65 к `accuracyError`, урон
  ×1.3), управляемая ошибка и пристрелка с `bot_aim_corrected`, читаемая цепочка хода ИИ
  (пауза → бейдж оружия → движение → плавный поворот ствола → шкала силы → выстрел; отмена
  при рестарте/бое), выбор оружия и боезапас ИИ (`enemyAmmo`), движение ИИ с топливом, общий
  подбор ящиков обеими сторонами и утилиты врага (`damage_x2`, `low_gravity`, `laser_sight`),
  строка HUD `УРОВЕНЬ N/4 · НАЗВАНИЕ · ФАЗА N`, экран результата с переходами
  (`ДАЛЬШЕ`/`ПОВТОРИТЬ`/`ЗАНОВО`), события `level_start`, `level_win`, `level_fail`,
  `bot_aim_corrected` и `level_id`/`phase` в `battle_start`/`battle_end`/`turn_start`;
- срез 9 (готовность ДЗ2, стабильность и UX):
  - `src/game/core/settings.ts` (+ `settings.test.mjs`, 8-й набор тестов) — чистая логика
    настроек `GameSettings { music, sound, shake }`: `parseSettings` (null/пусто/битый JSON/
    массив/не объект → дефолты `SETTINGS.defaults`; каждое поле только строго `boolean`,
    частично валидный объект сохраняет валидные поля, лишние поля игнорируются),
    `serializeSettings` (JSON ровно с 3 булевыми полями), `toggleSetting`/`setSetting` (новый
    объект без мутации входа), `normalizeSettings`, `SETTING_KEYS`; ключ
    `SETTINGS.storageKey = 'toptanks.settings.v1'` и дефолты — в `constants.ts`;
  - `src/game/platform/PlatformAdapter.ts` — общий singleton `getPlatformAdapter()`
    (`createPlatformAdapter()` делегирует ему); `main.ts` и `GameScene.ts` используют один
    экземпляр; настройки сохраняются через `save(SETTINGS.storageKey, serializeSettings(...))`
    при каждом переключении и загружаются через `load(SETTINGS.storageKey)` при `create()`
    (сначала модульный кэш/дефолты, затем асинхронный `parseSettings` с проверкой токена и
    `scene.isActive()`, чтобы не применять ответ к мёртвой/перезапущенной сцене);
  - `src/game/view/AudioService.ts` — процедурный Web Audio singleton без ассетов и без Phaser:
    ленивое создание `AudioContext` по первому жесту (`unlock()` из `pointerdown`/`keydown` и
    кнопок UI), один `AudioContext` и один `setInterval` музыки на время жизни страницы;
    `setMusicEnabled` (выкл. очищает интервал, вкл. возобновляет), `setSoundEnabled`,
    `playSfx('shot'|'explosion'|'hit'|'pickup'|'click'|'turn')`; все вызовы в try/catch
    (нет Web Audio — тихий no-op); вызовы SFX из `GameScene` (`launchShot`, `spawnExplosion`,
    `spawnDamageText`, `pickupCrate`, кнопки UI, начало хода игрока);
  - режимы сцены `mode: 'menu' | 'playing' | 'paused' | 'settings'` и `settingsReturnMode:
    'menu' | 'paused'`; в `campaign` добавлен `showMenu` (в памяти сцены, переживает
    `scene.restart()`, при загрузке страницы `true`): при старте показывается стартовое меню
    (`TOPTANKS`, уровень/фаза, «ИГРАТЬ», «НАЧАТЬ ЗАНОВО» при прогрессе, «НАСТРОЙКИ»);
    `level_start`/`battle_start`/`beginTurn()` вызываются только после «ИГРАТЬ»/Enter/Пробела;
    после победы/поражения и переходов `showMenu = false` — следующий бой стартует сразу, как
    раньше;
  - пауза (`Esc` в `playing` кроме `BATTLE_END` или кнопка «ПАУЗА» в HUD): `mode = 'paused'`,
    `time.paused = true`, `tweens.pauseAll()`, `update` ничего не обновляет, ввод игрока
    игнорируется, `botTurn` сохраняется; оверлей «ПАУЗА» с кнопками «Продолжить» (Esc),
    «Заново» (`battle_restart` + `scene.restart()` без сброса кампании), «Настройки»,
    «Выход» (`showMenu = true`, прогресс сохраняется, новый бой не начинается); перед любым
    `scene.restart()` из паузы и в `create()`/`onShutdown()` снимаются `time.paused` и
    `tweens.resumeAll()` (Clock/TweenManager переживают shutdown сцены);
  - настройки в одном оверлее (из меню и паузы, `settingsReturnMode`): «Музыка», «Звук»,
    «Тряска экрана» с подписями ВКЛ/ВЫКЛ и подсветкой; переключение сразу применяет
    `audio.setMusicEnabled/setSoundEnabled`, гейт `settings.shake` в `spawnExplosion`
    (при выключении — `cameras.main.shakeEffect.reset()`), сохраняет настройки; «Назад»/Esc
    возвращают в меню/паузу; скрытые оверлеи отключают ввод своих кнопок;
  - HUD таймера хода игрока (`TURN.turnTimeSec = 30`, `TURN.timerWarnSec = 5`,
    `TURN_TIMER_HUD`): «ВРЕМЯ N» и полоса справа под HP-баром врага, обновление раз в 150 мс
    (не каждый кадр), предупреждение ≤ 5 с цветом `COLORS.timerWarn`/`#b23a1f`; тикает только
    в `PLAYER_CONTROL` игрока в `playing`, замирает в паузе, сбрасывается на каждом ходу/при
    рестарте; при 0 — автовыстрел `launchShot('player')` текущим прицелом (с
    `ensurePlayerWeaponAvailable()` и защитой от повтора); вне хода игрока — «ВРЕМЯ —»;
  - «призрак» прошлого выстрела (ГДД §10.3): `lastPlayerShot { angle, power }` (сброс в
    `resetState()`, запись в `launchShot('player')` до выстрела — для баллистики, хитскана и
    автовыстрела); в `PLAYER_CONTROL` игрока в `trajectoryGraphics` рисуется полупрозрачная
    пунктирная линия прошлого угла от пивота башни (`GHOST_AIM`: длина 140 px, alpha 0.35,
    `COLORS.ghostAim`), а в `powerGhostGraphics` рядом с «СИЛА» — шкала силы с заполнением
    текущей силы и вертикальной риской прошлой (`POWER_GHOST_HUD`); очищается при выстреле,
    смене хода, паузе, меню, рестарте и конце боя;
  - кнопка «ПАУЗА» в HUD (`PAUSE_BUTTON_HUD`, справа под таймером), клик только в `playing`
    и не в `BATTLE_END`; `handlePointerAim` игнорирует клик по ней и подавляет прицел для
    указателя, которым нажата кнопка оверлея (`aimSuppressedPointerId`), чтобы клик
    «ИГРАТЬ»/«Продолжить» не менял угол/силу;
  - гигиена рестарта: `onShutdown` снимает слушатели `input`/`game.events`/`once`-жест,
    инвалидирует токен загрузки настроек, отменяет ИИ, сбрасывает `time.paused`/`tweens`,
    `time.removeAllEvents()`/`tweens.killAll()`, чистит графику «призрака», освобождает
    текстуру рельефа; `resetState()` сбрасывает режим/паузу/таймер/призрак; 10 рестартов
    подряд — без ошибок консоли и роста слушателей/интервалов/AudioContext (см.
    `docs/PERFORMANCE_NOTES.md`);
  - новые константы (`SETTINGS`, `TURN.turnTimeSec/timerWarnSec`, `TURN_TIMER_HUD`,
    `PAUSE_BUTTON_HUD`, `GHOST_AIM`, `POWER_GHOST_HUD`, `SCREEN_SHAKE`, `OVERLAY_UI`,
    `MENU_UI`, `PAUSE_UI`, `SETTINGS_UI`, цвета `ghostAim`/`ghostAimTick`/`timerWarn`), новый
    чистый модуль `core/settings.ts` (+ тесты) и `view/AudioService.ts`; новые имена событий
    аналитики не добавлялись, `battle_restart` отправляется из паузы «Заново» и с экрана
    результата;
  - готовность ДЗ2: 4 уровня + фаза 2, 3 оружия, ветер/бочки/ящики/отбрасывание, 2D-маска с
    кислотой, ИИ с ошибкой/пристрелкой, пауза/настройки (3 параметра)/музыка/звук, стабильный
    рестарт, `ARCHITECTURE.md`/`README.md`/`CHANGELOG.md`/`PERFORMANCE_NOTES.md`, 8 наборов
    unit-тестов (103 теста). На ДЗ3 — UX-срез этапов 1–2 и `PLAYTEST_NOTES.md`; на ДЗ4 —
    Sudden Death/подъём кислоты и предупреждение, мины, огонь/напалм от бочек, боссы/1v2/1v3,
    разные геометрии карт по `mapType`, 9 уровней + босс, сохранение кампании между
    перезагрузками страницы, VK Bridge/Метрика/мета-экраны;
- визуальный редизайн `7c3cf97` (Tank Stars style, без изменения логики):
  - дизайн-система `src/ui/theme.ts` (`THEME`: палитра/шрифты/радиусы, `DEPTH` — единые слои
    сцены, `textStyle`, `toPhaserColor`, `textResolution`), локальные шрифты Rubik
    (`src/assets/fonts/*.woff2`, `@font-face` в `style.css`), `main.ts` ждёт шрифты до 1.5 с
    перед `createGame()`, фон Phaser берётся из `THEME` (`config.ts`);
  - рендер-модули без игровой логики: `src/render/BackgroundRenderer.ts` (небо-градиент,
    облака, холмы, силуэты, параллакс), `src/render/AcidRenderer.ts` (живая кислота: волна,
    пузырьки), `src/render/SpriteFactory.ts` (SVG-спрайты 2x: танки, бочки, 3 вида ящиков с
    куполом, снаряды, иконки), `src/render/VfxManager.ts` (пулы VFX: вспышка, шлейф,
    слоистый взрыв, тряска с учётом настройки, тексты урона/подбора, трассер, всплеск
    кислоты), `src/game/view/TerrainRenderer.ts` 2.0 (пласты грунта, сглаженная кромка,
    камень, обгорелые кратеры, dirty-redraw);
  - UI-примитивы `src/ui/widgets.ts` (`create3DButton`, `createPill`, `getHudScale`), HUD на
    «таблетках» с HP-полосами/lag-полосой, 3D-кнопками, карточкой оружия и селектором,
    обновлённые меню/пауза/настройки/результат со статистикой; мобильные `safe-area`,
    `touch-action`, оверлей поворота экрана (`index.html`, `style.css`);
  - в `GameScene.ts` добавлены `preload()` (`SpriteFactory.preload`), `BackgroundRenderer`,
    `AcidRenderer`, `VfxManager`, спрайты танков/бочек/ящиков/снарядов, наклон танка по
    склону, отдача ствола и плавный поворот башни; глубина и тексты — через `DEPTH`/
    `textStyle`/`THEME`; бандл после редизайна 1563.72 kB raw / 414.18 kB gzip + 2 woff2
    50.45 kB raw (см. `docs/PERFORMANCE_NOTES.md`);
- `AnalyticsService` использует типы событий из `core/events.ts`; сцена шлёт `turn_start`,
  `weapon_selected`, `shot_fired`, `projectile_hit`, `barrel_exploded`, `unit_knocked`,
  `fall_damage`, `ring_out`, `crate_spawned`, `crate_picked`, `crate_destroyed`,
  `level_start`, `level_win`, `level_fail`, `bot_aim_corrected` и прежние 6 событий ДЗ1;
- боевой цикл ДЗ1 (баллистика, урон, ходы, рестарт) сохранён; кислота внизу карты —
  мгновенный ring-out при падении в неё (подъём кислоты/Sudden Death — следующие срезы);
- остальные конфиги (`index.ts` — реэкспорт), мины, огонь от бочек, Sudden Death, боссы/1v2/
  1v3, разные геометрии карт по `mapType`, сохранение кампании между перезагрузками страницы
  не входят в ДЗ2 — это ДЗ3/ДЗ4; пауза/настройки/звук/таймер/«призрак» реализованы в срезе 9.

## 1. Как есть сейчас (ДЗ1 + срезы 1–9 + визуальный редизайн `7c3cf97`, готовность ДЗ2)

### 1.1. Схема

```mermaid
flowchart TD
    Main["main.ts<br/>getPlatformAdapter() + ожидание шрифтов Rubik ≤ 1.5 с"] --> Platform["PlatformAdapter.ts<br/>singleton MockPlatformAdapter (localStorage)"]
    Main --> Config["createGame('game')<br/>config.ts → Phaser.Game<br/>фон из THEME"]
    Main --> Fonts["assets/fonts/*.woff2 + @font-face<br/>Rubik (кириллица + латиница)"]
    Config --> Scene["GameScene.ts<br/>Phaser.Scene<br/>mode: menu | playing | paused | settings"]
    Scene --> Theme["ui/theme.ts<br/>THEME (палитра/шрифты), DEPTH,<br/>textStyle, toPhaserColor"]
    Scene --> Widgets["ui/widgets.ts<br/>create3DButton, createPill, getHudScale"]
    Scene --> Render2D["render/*<br/>BackgroundRenderer (параллакс)<br/>AcidRenderer (волна/пузырьки)<br/>SpriteFactory (SVG 2x)<br/>VfxManager (пулы VFX)"]
    Scene --> Constants["constants.ts<br/>все числа/цвета: SETTINGS, TURN, HUD, GHOST_AIM, POWER_GHOST_HUD, MENU_UI, PAUSE_UI, SETTINGS_UI и др."]
    Scene --> SettingsCore["core/settings.ts (срез 9)<br/>parseSettings, serializeSettings,<br/>toggleSetting, setSetting"]
    Scene --> Audio["view/AudioService.ts (срез 9)<br/>singleton Web Audio: музыка + SFX<br/>без ассетов"]
    Scene --> Overlays["Оверлеи UI (срез 9)<br/>меню / пауза / настройки<br/>depth 50/60/70"]
    Scene --> Platform
    Platform --> Storage["localStorage<br/>toptanks.settings.v1"]
    Scene --> Mask["core/terrainMask.ts<br/>TerrainMask: 2D-маска 240×160<br/>Uint8Array ≈ 38 KB"]
    Scene --> Turn["core/turnState.ts (срез 3)<br/>TurnStateMachine:<br/>TURN_START → PLAYER_CONTROL → PROJECTILE_SIM<br/>→ RETREAT → TURN_END / BATTLE_END"]
    Scene --> Ballistics["core/ballistics.ts (срез 4)<br/>stepProjectile, computeLaunchVelocity,<br/>windAcceleration, generateWind, reflectVelocity"]
    Scene --> WeaponsCore["core/weapons.ts (срез 5)<br/>createWeaponAmmo, getOwnTurnNumber,<br/>canUseWeapon, consumeWeaponAmmo,<br/>computeSplashDamage, getSpreadAngles, ExplosionProfile"]
    Scene --> Damage["core/damage.ts (срез 6)<br/>computeKnockbackVelocity, computeFallDamage,<br/>isRingOut, findBarrelsInBlast, collectBarrelChain"]
    Scene --> CratesCore["core/crates.ts (срез 7)<br/>shouldSpawnCrate, pickCrateKind/Utility/WeaponReward,<br/>stepFallingCrate, isCratePicked, findCrateAt, collectCrateChain,<br/>applyMedkit, addUtility, expireUtilities, getUtilityExpiry,<br/>getUtilityDamageMultiplier, getEffectiveGravity"]
    Scene --> BotCore["core/bot.ts (срез 8)<br/>getAiPhase, getPhaseProfile, getPhaseDamageMultiplier,<br/>getAimErrorScale, applyAimError, updateAimCorrection,<br/>chooseBotWeapon, planBotMove, planBotShot, getBotMuzzlePoint"]
    Scene --> Weapons["configs/weapons.ts (срез 5)<br/>WEAPONS (3 оружия), getWeaponConfig"]
    Scene --> LevelConfigs["configs/levels.ts + bots.ts (срез 8)<br/>LEVELS (4 уровня), BOT_PROFILES, getBotProfile"]
    BotCore --> Weapons
    BotCore --> Ballistics
    BotCore --> WeaponsCore
    BotCore --> Constants
    WeaponsCore --> Weapons
    Damage --> Constants
    CratesCore --> Constants
    Scene --> Renderer["view/TerrainRenderer.ts 2.0<br/>CanvasTexture 960×640<br/>пласты/кромка/камень/обгорелые кратеры<br/>dirty-redraw"]
    Renderer --> Mask
    Renderer --> Theme
    Render2D --> Theme
    Scene --> Analytics["services/AnalyticsService.ts<br/>analytics.track()"]
    Scene --> Phaser["Phaser 4:<br/>ввод, update, графика, твины, таймеры"]
    Analytics --> Events["core/events.ts (срез 1)<br/>типы AnalyticsEvent / AnalyticsParams"]
    Analytics -. "console.debug (DEV) / ym() при ID > 0" .-> Console["Консоль / Яндекс Метрика"]

    Configs["configs/ (срез 1)<br/>types.ts, index.ts"] -. "типы/реэкспорт" .-> Scene
```

### 1.2. Текстовое описание

**Точка входа (`src/main.ts`)**
- подключает `style.css`;
- создаёт платформенный синглтон `getPlatformAdapter()` и вызывает `void platform.init()`
  (`MockPlatformAdapter` на `localStorage`; тот же экземпляр использует `GameScene` для
  загрузки/сохранения настроек);
- ждёт загрузку шрифтов Rubik (`document.fonts.load` для 700/800, таймаут 1.5 с — при
  медленной сети/ошибке игра стартует без них) и затем вызывает `createGame('game')` из
  `src/game/config.ts` (canvas-тексты Phaser не перерисовываются после подмены шрифта).

**Конфигурация Phaser (`src/game/config.ts`)**
- создаёт `Phaser.Game` (`Phaser.AUTO`) с размерами из `GAME`, фоном из `THEME.colors.bg.skyTop`,
  масштабированием `FIT`/`CENTER_BOTH` и единственной сценой `GameScene`;
- ассетов, прелоада и дополнительных сцен нет (SVG-спрайты создаются кодом в `preload()`
  сцены через `SpriteFactory.preload`, шрифты подключены через `@font-face` в `style.css`).

**Сцена (`src/game/GameScene.ts`) — вся логика боя в одном классе**
- Состояние хода хранится в `TurnStateMachine` (`core/turnState.ts`), локального
  `BattleState` больше нет. Поля сцены: рельеф, `Graphics`-слои, два `TankView`
  (динамические `x`, `root` на земле или в воздухе и с среза 6 — `vx`, `vy`, `airborne`,
  `fallPeakY`), массив бочек `barrels` (`BarrelView`: `x`, `y`, `radius`, `alive`, `root`),
  массив ящиков `crates` (`CrateView`: `kind`, `utilityId`, `weaponReward`, `x`, `y`, `radius`,
  `alive`, `landed`, `root`, `canopy`), активные утилиты сторон `playerUtilities` и
  `enemyUtilities` (`ActiveUtility[]`: `id`, `expiresAfterTurn`), флаг `retreatInterrupted`,
  HP/углы/сила, множитель урона ИИ (`enemyDamageMultiplier` — 1 в фазе 1, 1.3 в фазе 2),
  раздельные оружия (`playerWeapon` — выбор игрока, `enemyWeapon` — выбор ИИ из
  `chooseBotWeapon`), боезапас обеих сторон (`playerAmmo`, `enemyAmmo` —
  `createWeaponAmmo(WEAPONS)`), ветер (`wind`, `previousWind`), топливо игрока (`playerFuel`),
  флаги зажатия кнопок движения, переиспользуемый объект `previewMotion`, HUD (HP, ветер,
  строка уровня/фазы `levelText`, топливо, строка утилит игрока `utilityText`, кнопки
  движения, карточки оружия `weaponCards`), слой результата (`resultButtonLabel`,
  `resultAction: 'next' | 'retry' | 'reset'`), клавиши (включая `weaponKeys` `1`/`2`/`3`) и
  ссылка на снаряд (`Projectile` хранит `weapon` и `fuseRemaining`). Кампания хранится в
  поле `campaign = { levelIndex, wins }` (переживает `scene.restart()` и не сбрасывается в
  `resetState()`), рядом — `level` (`LevelConfig`), `levelMechanics: Set<MechanicFlag>`,
  `botProfile`, `effectiveBotProfile`, `aiPhase`; для ИИ (срез 8) — `botAim:
  AimCorrectionState`, `botPlayerHpBeforeShot`, `botFiredThisTurn`, `botTurn: BotTurnState |
  null` (`stage`, `elapsedMs`, `moveTargetX`, `moveRemaining`, `aimFromAngle`, `aimToAngle`,
  `powerFrom`, `powerTo`) и визуальные объекты цепочки `botBadge`/`botPowerBar`/
  `botPowerFill`/`botPowerText`.
- `create()`: `loadLevelState()` (валидирует `campaign.levelIndex`, берёт `LEVELS[index]`,
  `new Set(level.enabledMechanics)`, профиль `getBotProfile(level.botProfiles[0]) ??
  BOT_PROFILES[0]`, `aiPhase = getAiPhase(campaign.wins)`, `effectiveBotProfile =
  getPhaseProfile(profile, aiPhase)`, а также `campaign.showMenu` — `true` при первой загрузке
  страницы и после «Выход» из паузы) → `resetState()` (сбрасывает режим `menu/playing`,
  `settingsReturnMode`, таймер хода, `lastPlayerShot = null`, `aimSuppressedPointerId`, снимает
  паузу `time.paused = false`/`tweens.resumeAll()`; создаёт `new TurnStateMachine('player')`,
  находит конфиг `bazooka` для `playerWeapon`/`enemyWeapon`, создаёт `playerAmmo` и
  `enemyAmmo = createWeaponAmmo(WEAPONS)`, выставляет `enemyDamageMultiplier =
  getPhaseDamageMultiplier(aiPhase)`, сбрасывает HP/углы/ветер/топливо/флаги движения/
  `barrels`/`crates`/`playerUtilities`/`enemyUtilities`/`retreatInterrupted`, `botAim =
  createAimCorrectionState()`, `botFiredThisTurn = false`, `botTurn = null`, ссылки бейджа/
  шкалы, `resultAction = 'retry'`) → `preload()` (`SpriteFactory.preload`) → фон
  (`new BackgroundRenderer(this)`) → `new TerrainMask()` + `new TerrainRenderer()` +
  `new AcidRenderer(this, terrain.acidTopY)` + `new VfxManager(this, { isShakeEnabled: () =>
  settings.shake })` → `createBarrels()` только если есть флаг
  `barrels` (3 бочки из `BARREL.positions` на `terrain.surfaceYAt(x) - BARREL.height / 2`,
  спрайты `SpriteFactory.createBarrel`) → танки на стартовых
  `TANK.playerX`/`TANK.enemyX` (`root` на поверхности, `airborne: false`, спрайты
  `SpriteFactory.createTank`) → HUD (включая
  карточки оружия, таймер, шкалу ветра/топлива, кнопку «ПАУЗА») → `createOverlays()` (меню,
  пауза, настройки; скрыты, ввод скрытых кнопок выключен) → `createResultLayer()` →
  `updateLevelHud()` → `bindInput()` (клавиши, `Esc`, `Enter`, `pointerdown`/`pointermove`/
  `pointerup`, `once`-жест для `audio.unlock()`) → `updateHud()`/`updateWindHud()`/
  `updateFuelHud()`/`updateWeaponHud()`/`updateUtilityHud()`/`updateTurnTimerHud()` →
  `startSettingsLoad()` (сразу кэш/дефолты + `applySettings()`, затем асинхронный
  `PlatformAdapter.load` с проверкой токена и `scene.isActive()`) → `hideAllOverlays()` →
  подписка на `SHUTDOWN` (`onShutdown`). Далее: если `campaign.showMenu` — `mode = 'menu'`,
  `setFireEnabled(false)`, статус пуст, `showMenuOverlay()` (бой не начат, аналитика
  `level_start`/`battle_start` не отправляется); иначе `mode = 'playing'` и `startBattle()`
  (`analytics.track('level_start', ...)`, `analytics.track('battle_start', ...)`,
  `beginTurn()`).
- `startSettingsLoad()`/`saveSettings()`/`applySettings()`: настройки (`core/settings.ts`)
  хранятся в модульном кэше `cachedSettings` и в `PlatformAdapter` под
  `SETTINGS.storageKey = 'toptanks.settings.v1'`; переключение в оверлее:
  `toggleSetting` → `saveSettings` (`serializeSettings`) → `applySettings`
  (`audio.setMusicEnabled/setSoundEnabled`, сброс `shakeEffect` при выключенной тряске) →
  `updateSettingsHud()`; `spawnExplosion` вызывает `cameras.main.shake(SCREEN_SHAKE...)` только
  при `settings.shake`.
- `beginTurn()` (начало хода из `TURN_START`): если на уровне включён флаг `wind` — один раз
  генерирует ветер `generateWind(previousWind, activeX, GAME.width)` (`activeX` — позиция
  активной стороны) и запоминает его в `previousWind`; без флага `wind` ветер всегда 0
  (`generateWind` не вызывается), HUD показывает `ВЕТЕР 0`; обновляет HUD ветра; отправляет
  `analytics.track('turn_start', { side, turn, wind, level_id, phase })`; вызывает
  `spawnCrateIfDue()` (только при флаге `crates` и если `shouldSpawnCrate(turnNumber,
  activeCount)`), затем `turn.completeTurnStart()` (`PLAYER_CONTROL`), очищает «призрак» и
  шкалу силы (`clearGhostAim()`), сбрасывает флаги зажатия кнопок движения и обновляет HUD
  утилит (`updateUtilityHud()`). Для игрока — сбрасывает топливо до `MOVEMENT.maxFuel`,
  обновляет HUD топлива, проверяет доступность выбранного оружия
  (`ensurePlayerWeaponAvailable()` — при нуле зарядов/блокировке возвращает базуку) и
  обновляет HUD оружия (в т.ч. разблокировку по `turnDelay`), статус «ВАШ ХОД», включает
  кнопку огня, обновляет текст прицела и шкалу силы, сбрасывает таймер хода
  (`turnTimeLeftMs = TURN.turnTimeSec * 1000`, `turnTimerFired = false`),
  `updateTurnTimerHud()`, звук начала хода `audio.playSfx('turn')`. Для врага — выключает
  огонь, сбрасывает таймер (`ВРЕМЯ —`) и запускает `startBotTurn()` (единая цепочка ИИ в
  `update`, без таймеров сцены; см. раздел про ИИ).
- `update(time, delta)`: `handleOverlayHotkeys()` (`Esc` — пауза/продолжить/назад, `Enter`/
  `Пробел` в меню — «ИГРАТЬ»; в `playing` `Enter`/`Пробел` не перехватываются); если
  `mode !== 'playing'` — ранний выход (в паузе/меню/настройках не идут ни снаряды, ни ИИ, ни
  таймер, ни ящики, ни падение). Далее `dt = min(delta / 1000, 0.05)`.
  - в любом состоянии, кроме `BATTLE_END`, сначала `updateAirborneTanks(dt)` (гравитация
    `KNOCKBACK.gravity`, `x += vx*dt`, `y += vy*dt`, поиск пика `fallPeakY`, ring-out при
    `isRingOut(y, acidTopY)`, приземление на `terrain.surfaceYAt(x)` в пределах карты X или
    падение в кислоту за её пределами, `computeFallDamage`, `fall_damage`), `updateCrates(dt)`
    (падение ящиков под ветром, приземление/скрытие купола, подбор любым живым приземлённым
    танком — игроком или врагом) и
    `checkRetreatInterrupt()` (если в `RETREAT` активный танк получил урон от падения/ring-out
    или бой окончен, и все танки уже на земле — досрочный `finishTurn()`);
  - `PLAYER_CONTROL` + `activeSide === 'player'`: ввод оружия (`handleWeaponInput` — `1`/`2`/`3`),
    ввод прицела (`handleAimInput`), движение (`handleMovement`), поворот ствола, текст
    угла/силы и шкала силы с риской прошлого выстрела (`updateAimText` →
    `drawPowerScaleHud`), предпросмотр траектории выбранного оружия (`drawTrajectory` — для
    базуки/гранаты общий `stepProjectile` + ветер по `playerWeapon.affectedByWind` и
    эффективная гравитация игрока `getEffectiveGravity`; для хитскана `drawHitscanPreview` —
    прямые лучи разброса без гравитации/ветра до рельефа/края; при активной `laser_sight`
    дополнительно `drawLaserSight(g)`; перед предпросмотром `drawGhostAim(g)` рисует пунктир
    прошлого угла из `lastPlayerShot`), `Пробел` → `launchShot('player')`,
    `updateTurnTimer(delta)` (уменьшает `turnTimeLeftMs`, обновляет HUD не чаще
    `TURN_TIMER_HUD.refreshMs = 150` мс, при 0 — `ensurePlayerWeaponAvailable()` +
    `launchShot('player')` ровно один раз за ход);
  - уровни сцены и оверлеи: `paused` — `time.paused = true`, `tweens.pauseAll()`, `update`
    выходит до игровой логики, `Esc`/«Продолжить» снимают паузу, «Заново» —
    `battle_restart` + `scene.restart()` (`campaign.showMenu = false`), «Настройки» —
    `mode = 'settings'` (`settingsReturnMode = 'paused'`, время остаётся на паузе, «Назад»/Esc
    возвращают в паузу), «Выход» — `showMenu = true` + `scene.restart()`; `menu` —
    «ИГРАТЬ» (`campaign.showMenu = false`, `mode = 'playing'`, `startBattle()`), «НАЧАТЬ
    ЗАНОВО» (только при `wins > 0 || levelIndex > 0`: сброс кампании и сразу бой уровня 1),
    «НАСТРОЙКИ» (`settingsReturnMode = 'menu'`); `settings` — три тумблера и «Назад»/Esc;
    скрытые слои отключают `input.enabled` своих кнопок; клик по кнопке оверлея помечает
    `aimSuppressedPointerId`, чтобы тот же `pointerdown` не менял прицел;
  - `PLAYER_CONTROL` + `activeSide === 'enemy'`: игрок не управляет (ввод/огонь/движение/выбор
    оружия отключены), `updateBotTurn(dt)` ведёт читаемую цепочку ИИ (размышление → оружие →
    движение → прицел → сила → выстрел);
  - `PROJECTILE_SIM`: `updateProjectile(dt)` (4 подшага через `stepProjectile` с гравитацией и
    `windAcceleration(wind, projectile.weapon.affectedByWind)`, проверка попадания в динамическую
    позицию танка, выхода за экран, истечения `fuseRemaining` и входа в твёрдую ячейку рельефа
    через `terrain.isSolid(x, y)`);
  - `RETREAT`: если `activeSide === 'player'`, бой не окончен и танк не в воздухе — доступно
    только движение (`handleMovement`), прицел/выстрел/выбор оружия отключены, траектория
    очищена;
  - `TURN_START` / `TURN_END`: ввода и симуляции нет, только запланированные переходы;
  - `BATTLE_END`: `R` (или кнопка результата) → `continueFromResult()` (дальше / повторить /
    заново со сбросом кампании) → `scene.restart()`.
- Ввод:
  - мышь/палец — `pointerdown`/`pointermove` → `handlePointerAim` (только в
    `PLAYER_CONTROL` с `activeSide === 'player'`, не по нижней HUD-зоне
    `pointer.y > GAME.height - 140`; центр ствола считается от `this.playerTank.x` и
    `terrain.surfaceYAt(x)`; нижний предел угла — `getAimMinAngle()`: `AIM.minAngle` (5°) для
    базуки/гранаты и `AIM.minAngleHitscan` (−15°) для дробовика);
  - клавиатура — стрелки и `WASD` меняют угол/силу, `1`/`2`/`3` — выбор оружия
    (`WEAPONS[0..2]`), `Пробел` — выстрел, `R` на экране результата — дальше/повторить/
    заново (`continueFromResult()`), `Q`/`E` — движение влево/вправо (только в разрешённых
    фазах);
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
  - движение ИИ (срез 8): `planBotMove` планирует `targetX` по архетипу в пределах
    `MOVEMENT.maxFuel / MOVEMENT.fuelPerPixel` px; в фазе `move` цепочки `updateBotMove(dt)`
    двигает врага со скоростью `MOVEMENT.speed` по рельефу (`setEnemyTankX`: `root.x/y`), не
    дальше плана и границ `MOVEMENT.minX..maxX`, не двигая танк в воздухе; ствол и
    бейдж/шкала следуют за танком.
- Оружие, боезапас и Turn Delay (срез 5 + срез 8):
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
    недоступно, и HUD обновляется;
  - оружие ИИ (срез 8): `enemyAmmo = createWeaponAmmo(WEAPONS)` в `resetState` (дробовик 2
    заряда, базука/граната `-1`); на ходу врага `chooseBotWeapon(effectiveBotProfile, WEAPONS,
    enemyAmmo, getOwnTurnNumber(turnNumber))` выбирает оружие по предпочтениям архетипа
    (`AI.weaponPreferences`) и доступности (`canUseWeapon`, `turnDelay`); в `launchShot`
    для `owner === 'enemy'` заряд списывается один раз за атаку
    (`consumeWeaponAmmo(weapon, enemyAmmo)`), `shot_enemy`/`shot_fired` получают выбранный
    `weapon_id`; работают все 3 категории (базука, граната с рикошетом/таймером, дробовик —
    `resolveHitscan` для `owner: 'enemy'`), бесконечный `-1` не меняется.
- Выстрел и урон:
  - `launchShot(owner)` допускается только в `mode === 'playing'`, в `PLAYER_CONTROL` и только
    для `owner === turn.activeSide`; проверяется `canUseWeapon` (игрок — `playerAmmo`, враг —
    `enemyAmmo`; при недоступном оружии ИИ страховочно берётся базука); оружие — `playerWeapon`
    или `enemyWeapon` (выбор `chooseBotWeapon`); угол/сила/дуло/скорость считаются до списания
    заряда и авто-переключения; для игрока перед `turn.beginProjectile()` сохраняется
    `lastPlayerShot = { angle, power }` (для «призрака», включая хитскан и автовыстрел по
    таймеру), `turnTimerFired = true`, HUD таймера гаснет; звук `audio.playSfx('shot')`;
    затем `turn.beginProjectile()` (`PROJECTILE_SIM`), для игрока
    `consumeWeaponAmmo(weapon, playerAmmo)` один раз за атаку (не за луч),
    `ensurePlayerWeaponAvailable()` и `updateWeaponHud()`, для врага —
    `consumeWeaponAmmo(weapon, enemyAmmo)`, запоминание `botPlayerHpBeforeShot = playerHp` и
    `botFiredThisTurn = true`; отправляются `shot_player`/`shot_enemy` (`{ angle, power }`) и
    `shot_fired` (`{ weapon_id, turn, affectedByWind, owner }`);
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
  - `updateProjectile`: гравитация снаряда стороны — `getEffectiveGravity(PROJECTILE.gravity,
    playerUtilities | enemyUtilities, turnNumber)` (утилита `low_gravity` действует у обеих
    сторон); при `fuseTime > 0` `fuseRemaining`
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
  - ящики и утилиты (срез 7 + срез 8): `spawnCrateIfDue()` в `beginTurn()` (только
    `TURN_START` и только при флаге `crates` уровня) проверяет
    `shouldSpawnCrate(turnNumber, activeCount)` (ходы 1, 3, 5, … с шагом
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
    `RETREAT`) для живого приземлённого ящика проверяется подбор любым живым танком
    (`canPickupCrate(crate, side)` для `player` и `enemy`: HP стороны > 0, не `airborne`,
    `isCratePicked(crate, center.x, center.y)` — расстояние до центра танка
    `<= CRATE.pickupRadius = 36`); `syncCrates()` после кратера садит приземлённые живые ящики
    на новую поверхность (падающие не трогает);
  - `pickupCrate(crate, side)`: `alive = false`, `root.destroy()`, эффект по типу и событие
    `crate_picked` с `side: 'player' | 'enemy'`: `medkit` — `applyMedkit(hp стороны,
    TANK.maxHp, CRATE.medkitHeal = 25)`, `updateHud()`, всплывающий текст `+N`,
    `{ kind: 'medkit', side, heal }` (фактически вылечено); `weapon` — добавляет
    `weaponReward.ammo` к `playerAmmo[weaponId]` или `enemyAmmo[weaponId]` (если было 0 —
    оружие снова доступно; бесконечный `-1` не меняется), для игрока
    `ensurePlayerWeaponAvailable()` (не переключает, если выбранное оружие доступно) и
    `updateWeaponHud()`, всплывающий текст `ДРОБОВИК +2`, `{ kind: 'weapon', side, weapon_id,
    ammo }`; `utility` — `expiresAfterTurn = getUtilityExpiry(turnNumber, activeSide, side)`
    (свой ход — `turn + 2`, ход противника — `turn + 1`), `addUtility(playerUtilities |
    enemyUtilities, id, expiresAfterTurn)` (продление без дублей), `updateUtilityHud()` только
    для игрока, всплывающий текст с названием, `{ kind: 'utility', side, utility_id,
    expiresAfterTurn }`; всплывающий текст — `spawnPickupText` (tween + `destroy` по
    завершении);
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
  - утилиты в бою (обе стороны, срез 8): `damage_x2` — в `applyDamage` для `owner ===
    'player'` базовый direct/splash-урон умножается на `getUtilityDamageMultiplier(
    playerUtilities, turnNumber)` (×2), для `owner === 'enemy'` — на `enemyDamageMultiplier`
    (фаза 2: ×1.3) и `getUtilityDamageMultiplier(enemyUtilities, turnNumber)` (×2), всё с
    `Math.round`; урон от падения не меняется; взрывы бочек/ящиков получают множители
    владельца; `low_gravity` — в `updateProjectile` гравитация снарядов стороны
    `getEffectiveGravity(PROJECTILE.gravity, utilities стороны, turnNumber)` (520 → 260), в
    `drawTrajectory` игрок и `beginBotAim`/`planBotShot` враг используют ту же эффективную
    гравитацию; супер-прыжков нет (прыжка в игре ещё нет); `laser_sight` — у игрока при
    `isPlayerControl()` в `trajectoryGraphics` после предпросмотра рисуется `drawLaserSight(g)`
    (цвет `COLORS.laserSight`, `CRATE_FX.laserWidth = 2`, `laserAlpha = 0.85`), у врага во
    время фаз прицеливания/набора силы — `drawEnemyLaserIfActive()` (та же функция с `owner:
    'enemy'`, `weapon: enemyWeapon`, `angle: enemyAngle`); для хитскана — точные лучи разброса
    (`getSpreadAngles` + `traceHitscanRay`), для остальных оружий — одна прямая вдоль ствола
    до первой преграды (танк/бочка/ящик/рельеф) или до края экрана; линии очищаются
    `launchShot`/`beginTurn`/`endBattle`/`cancelBotTurn`, в `RETREAT`/`BATTLE_END` не остаются;
    срок действия: `finishTurn()` запоминает номер завершающегося хода и вызывает
    `expireUtilities` для обеих сторон (`playerUtilities` и `enemyUtilities`) +
    `updateUtilityHud()`; подобранная в свой ход (включая RETREAT после выстрела) утилита
    действует на текущий и следующий ход стороны (истекает в конце следующего своего хода),
    подобранная в ход противника — до конца ближайшего своего хода; HUD `УТИЛИТЫ:` показывает
    только утилиты игрока;
  - `resolveMiss()` и `resolveExplosion()`/`resolveHitscan()` переводят автомат в `RETREAT`
    (`turn.beginRetreat()`), ставят понятный статус (`Промах!`/`ВЗРЫВ!` + «ОТСТУПЛЕНИЕ — можно
    двигаться» для игрока или «Ход противника…» для врага) и планируют завершение через
    `scheduleRetreatEnd()`: при `battleOver` (`playerHp <= 0 || enemyHp <= 0`) —
    `TURN.battleEndDelayMs` (650 мс), иначе `TURN.retreatMs` (3000 мс); таймер запоминает
    `turn`, сторону и номер хода и вызывает `finishTurn()` только если `isSameTurn(...,
    RETREAT, ...)` ещё актуален (досрочно завершённый retreat или рестарт его игнорируют);
  - `applyDamage()` уменьшает HP, отправляет `hit_tank` (`{ target, damage, owner }`), для
    урона врага применяет `enemyDamageMultiplier` (1 / 1.3) и `damage_x2` врага; центры
    танков — фактические (`getTankCenters()` по `root.y - TANK.hitOffsetY`); `handlePointerAim`,
    `getMuzzle`, `getTankCenter` и `updateProjectile` тоже используют `root` танка, поэтому
    попадания по подброшенному/падающему танку работают.
- Ход (`finishTurn()`): из `RETREAT` отменяет цепочку ИИ, вызывает `turn.finishRetreat()`
  (`TURN_END`), затем `turn.finishTurn(battleOver)`:
  - если завершившийся ход был ходом врага и `botFiredThisTurn` — определяет
    `hit = playerHp < botPlayerHpBeforeShot` и обновляет
    `botAim = updateAimCorrection(botAim, enemyTank.x, hit)` (попадание → 0, промах → +1 до
    `AI_ERROR.maxMissStreak`, смена позиции > `positionResetDistance` сбрасывает базу);
  - при `playerHp <= 0 || enemyHp <= 0` → `BATTLE_END` → `endBattle(playerWon)`;
  - иначе автомат меняет `activeSide` (`player ↔ enemy`), увеличивает `turnNumber` и
    переходит в `TURN_START` → снова `beginTurn()`;
  - перед/после перехода (с запомненным номером завершающегося хода) истёкшие утилиты обеих
    сторон удаляются через `expireUtilities`, HUD утилит игрока обновляется.
- Конец боя, кампания и рестарт:
  - `endBattle(playerWon)` вызывается только в `BATTLE_END`, идемпотентен (guard
    `resultLayer.visible`), отменяет цепочку ИИ, сбрасывает флаги движения, при победе
    увеличивает `campaign.wins += 1` один раз, отправляет `level_win`/`level_fail` и
    `battle_end` (`{ result, level_id, phase }`), показывает слой результата:
    * победа на уровне 1–3: `УРОВЕНЬ ПРОЙДЕН!`, подзаголовок со следующим уровнем (на
      переходе 3→4 добавляется ` · ФАЗА 2`), кнопка `ДАЛЬШЕ (R)`, `resultAction = 'next'`;
    * победа на 4-м уровне: `КАМПАНИЯ ПРОЙДЕНА!`, подзаголовок про все 4 уровня и фазу 2,
      кнопка `ЗАНОВО (R)`, `resultAction = 'reset'`;
    * поражение: `ПОРАЖЕНИЕ`, подзаголовок «Ваш танк уничтожен.», кнопка `ПОВТОРИТЬ (R)`,
      `resultAction = 'retry'` (wins/phase не меняются);
  - `continueFromResult()` (R или кнопка результата) отправляет `battle_restart`, применяет
    действие (`next` → `levelIndex + 1`, `reset` → `levelIndex = 0, wins = 0`, `retry` — без
    изменений) и вызывает `scene.restart()`; `create()` заново читает уровень/фазу из
    кампании, создаёт объекты, сбрасывает состояние/ветер/топливо/боезапас обеих сторон, выбор
    оружия, ящики `crates`, утилиты `playerUtilities`/`enemyUtilities`, `botAim`/`botTurn`,
    пересоздаёт карточки оружия и текстуру рельефа; слушатели и объекты ИИ чистятся в
    `onShutdown`; `beginTurn()` хода 1 заново спавнит ящик (если есть флаг `crates`).
- HUD (обновляется по изменениям, не каждый кадр): HP-бары (как раньше); строка уровня/фазы
  `levelText` по центру между HP-барами (x = 480, y = 40, 13 px bold, `#12303a`; в фазе 2 —
  `#b23a1f`): `УРОВЕНЬ N/4 · НАЗВАНИЕ · ФАЗА N` (обновление в `create()`/`updateLevelHud()`);
  ветер — подпись «ВЕТЕР ±N →/←» и двусторонняя шкала по центру под HP-барами (перерисовка
  только в `beginTurn()`/`create()`; без механики ветра — `ВЕТЕР 0`); таймер хода игрока —
  `turnTimerText` справа (x = 936, y = 64, 15 px bold, `#12303a`/`#b23a1f` при ≤ 5 с:
  «ВРЕМЯ N» / «ВРЕМЯ —») и полоса `turnTimerGraphics` (x = 786, y = 88, 150×8, заполнение
  `COLORS.fireButton`/`COLORS.timerWarn`, обновление раз в `TURN_TIMER_HUD.refreshMs = 150` мс
  в `updateTurnTimer`); кнопка «ПАУЗА» (`PAUSE_BUTTON_HUD`: центр 896×124, 80×28, depth 22/23)
  справа под таймером; шкала силы игрока `powerGhostGraphics` рядом с «СИЛА»
  (`POWER_GHOST_HUD`: x = 140, y = 555, 92×8, заполнение текущей силы + белая риска
  `COLORS.ghostAimTick` на прошлой силе при наличии `lastPlayerShot`); строка утилит
  `utilityText` слева под HP-баром (x = 24, y = 66, 14 px, цвет `#12303a`):
  `УТИЛИТЫ: ×2 УРОН · ЛАЗЕР · НИЗКАЯ ГРАВ.` или пусто — только утилиты игрока (обновление в
  `create()`, `beginTurn()`, при подборе утилиты, в `finishTurn()` при истечении); топливо —
  подпись «ТОПЛИВО N» и полоса внизу слева (обновление при изменении топлива/начале хода);
  кнопки движения `◀`/`▶` слева от «ОГОНЬ!»; карточки оружия справа от «ОГОНЬ!» (обновление
  только при выборе/выстреле/начале хода/подборе оружейного ящика/`create()`); нижняя
  подсказка по управлению (включая `ESC — пауза`). В простое `update()` HUD не
  перерисовывается (кроме уже существовавших предпросмотра траектории/прицела в
  `PLAYER_CONTROL`).
- Ограничения текущего кода (после среза 9): кислота внизу карты убивает при падении
  (ring-out), но урона от нахождения/подъёма кислоты и Sudden Death пока нет; мины, огонь от
  бочек, боссы/1v2/1v3 не реализованы; все 4 уровня кампании используют текущий рельеф
  (`mapType` хранится в конфиге, но геометрия карт по архетипам не строится); состояние
  кампании (`levelIndex`, `wins`, `showMenu`) — только в памяти сцены (настройки сохраняются в
  `localStorage`, кампания между перезагрузками страницы — нет); сохранённые настройки
  применяются и к музыке, и к тряске, и к звуку; утилиты «двойное время хода»/«ускорение
  движения» и супер-прыжки (прыжка ещё нет; `low_gravity` влияет на гравитацию снарядов и
  предпросмотра/планирования) не реализованы; тайминги фаз хода — в `TURN`
  (`constants.ts`), а сами переходы — в `TurnStateMachine`.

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
  `weapons`, `damage` (54 теста); срез 7 добавил шестой набор `crates`; срез 8 — седьмой
  набор `bot` (всего 89 тестов; 72 теста срезов 1–7 зелёные).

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
  конфига `CRATE`. Срез 8 добавил седьмой набор `bot`: `npm run test` запускает
  `terrainMask`, `turnState`, `ballistics`, `weapons`, `damage`, `crates`, `bot` — всего
  89 тестов.

**ИИ (`src/game/core/bot.ts` + `bot.test.mjs`, срез 8)**

Чистая детерминированная логика без Phaser/DOM/таймеров/случайности (случайность — параметр
`random`; импортирует `constants.ts`, `ballistics.ts`, `weapons.ts` с `.ts`, типы — `import
type`; не мутирует рельеф, бочки, ящики и профили):
- фаза и профиль: `getAiPhase(wins)` — `2` при `wins >= AI_PHASE.winsForPhaseTwo (3)`, иначе
  `1` (отрицательные/NaN → 1); `getPhaseProfile(profile, phase)` — копия профиля, в фазе 2
  только `accuracyError *= AI_PHASE.phaseTwoAccuracyErrorScale (0.65)`; `getPhaseDamageMultiplier(phase)`
  — `1` / `AI_PHASE.phaseTwoDamageMultiplier (1.3)`; ровно два меняемых параметра ИИ в фазе 2;
- ошибка и пристрелка: `getAimErrorScale(profile, missStreak)` =
  `(1 - aimCorrectionRate) ^ min(max(0, missStreak), AI_ERROR.maxMissStreak (4))` (0→1, 1→0.5,
  2→0.25, cap, защита от NaN/отрицательных); `applyAimError(bestAngle, bestPower, profile,
  missStreak, { weapon, random })` — амплитуды `AI_ERROR.maxAngleErrorDeg (20) * accuracyError
  * errorScale` и `AI_ERROR.maxPowerError (18) * accuracyError * errorScale`, шум
  `(random()*2 - 1) * амплитуда`, округление угла/силы до целых, clamp угла (hitscan —
  `AIM.minAngleHitscan..AIM.maxAngle`, остальные — `AI.minAngle..AI.maxAngle`) и силы
  (`AI.minPower..AI.maxPower`), при `accuracyError = 0`/`errorScale = 0` ошибка 0 и `random`
  не вызывается; результат `{ angle, power, errorScale, angleError, powerError }`;
  `AimCorrectionState { missStreak, lastShotX }`, `createAimCorrectionState()`,
  `updateAimCorrection(state, shotX, hit)` (новая копия: смена позиции > `AI_ERROR.
  positionResetDistance (6)` сбрасывает базу в 0, попадание → 0, промах → `min(cap, base + 1)`,
  `lastShotX = shotX`; граница ровно 6 не сбрасывает), `getEffectiveMissStreak(state,
  currentX)` (0, если позиция изменилась);
- выбор оружия: `chooseBotWeapon(profile, weapons, ammo, ownTurn)` — идёт по
  `AI.weaponPreferences[profile.archetype]` (sniper `['shotgun','bazooka','grenade']`,
  demolitionist `['bazooka','grenade','shotgun']`, loot_hunter `['bazooka','shotgun','grenade']`,
  aggressor `['shotgun','bazooka','grenade']`) и берёт первое доступное через `canUseWeapon`;
  если из списка ничего нет — первое доступное из `weapons`; пустой список → `undefined`;
- движение: `planBotMove(params)` → `{ targetX, distance, reason }` (`reason`: `'loot' |
  'sniper' | 'aggressor' | 'hold' | 'airborne' | 'no_fuel'`), параметры — профиль,
  `botX/botY` (фактические `root`), `playerX/playerY`, `crates`, `surfaceYAt(x)`, `airborne`,
  `maxDistance` (по умолчанию `MOVEMENT.maxFuel / MOVEMENT.fuelPerPixel` = 150 px), `minX/maxX`:
  loot_hunter идёт к ближайшему живому приземлённому ящику в пределах топлива, останавливаясь
  внутри радиуса подбора (`AI_BEHAVIOR.lootStopOffset = 18`), без ящиков — `hold`; sniper
  сканирует позиции в пределах топлива с шагом `moveScanStep (6)` и максимизирует
  `surfaceYAt`-высоту (`sniperHeightWeight = 1`) и дистанцию до игрока
  (`sniperDistanceWeight = 0.35`), двигается только при выигрыше > `sniperMinGain (16)`;
  aggressor сокращает дистанцию, не подходя ближе `aggressorStopDistance (130)` и не проезжая
  игрока; demolitionist — `hold`; в воздухе (`airborne` или `botY` выше поверхности больше
  `airborneTolerance = 2`) — `'airborne'`, при нулевом/NaN топливе — `'no_fuel'`;
- выстрел: `getBotMuzzlePoint(side, tankX, tankY, angleDeg)` — точка дула, совпадает с
  `getMuzzle` сцены (пивот `tankY - TANK.turretPivotY`, длина `TANK.barrelLength +
  TANK.barrelTipOffset (4)`, поворот `-angle` для player, `Math.PI + angle` для enemy);
  `planBotShot(params)` — перебор сетки `AI.angleStep = 3`/`AI.powerStep = 5` (21 угол 15..75 ×
  16 сил 25..100; для hitscan углы от `AIM.minAngleHitscan` шагом 3 до `AI.maxAngle` и
  фиксированная сила `AI_BEHAVIOR.hitscanPower = AIM.defaultPower`) с ранним выходом при
  максимальном уроне и переиспользуемыми `motion`/`outcome`-объектами (без массивов в шаге
  симуляции): симуляция шагом `AI_BEHAVIOR.simStepSec = 0.04` до `simMaxSteps = 140` (≈5.6 с):
  * баллистика — `computeLaunchVelocity`, `stepProjectile`, `windAcceleration(wind,
    weapon.affectedByWind)`, `gravity` владельца (с учётом `low_gravity`), взрыв при попадании
    в танк (`TANK.hitRadius`)/бочку/ящик/рельеф или вылете за карту (`-40..width+40`,
    `height+200`);
  * граната (`bounces && fuseTime > 0`) — без ветра по конфигу, отскок
    `reflectVelocity(vx, vy, WEAPON_FX.grenadeRestitution)` от твёрдого рельефа с возвратом на
    предыдущую точку, отсчёт `fuseTime`, взрыв по таймеру или прямом попадании;
  * хитскан — лучи из дула `getSpreadAngles(side === 'player' ? -angle : 180 + angle,
    projectilesCount, WEAPON_FX.shotgunSpreadDeg)` шагом `WEAPON_FX.hitscanStep` до первого
    попадания: танк → бочка → ящик → рельеф → край экрана (порядок как у `traceHitscanRay`);
  оценка урона — `getDirectDamage`/`computeSplashDamage` (для бочки — профиль `BARREL`, для
  ящика — `CRATE`); выбор цели: танк игрока с весом `profile.aggressionWeight` или живая
  бочка в радиусе поражения игрока (`computeSplashDamage(BARREL, distance) > 0`) с весом
  `profile.hazardTargetWeight`; при отсутствии попаданий по танку берётся план с ближайшей к
  цели точкой падения; к лучшему плану применяется `applyAimError`; результат `BotShotPlan`
  (`angle`, `power`, `baseAngle`, `basePower`, `targetKind: 'tank' | 'barrel'`, `targetX/Y`,
  `targetBarrelIndex`, `impactX/Y`, `expectedScore`, `expectedDamage`, `errorScale`,
  `angleError`, `powerError`);
- unit-тесты `bot.test.mjs` (`node --test`, 17 тестов, ~0.03–0.16 с): фаза/профиль/множитель;
  шкала ошибки; `applyAimError` (нулевая ошибка без вызова random, границы амплитуд random
  0/1, детерминизм, clamp hitscan/баллистики, округление, пристрелка и фаза 2 уменьшают
  разброс); `updateAimCorrection`/`getEffectiveMissStreak` (серия, cap, сброс по позиции,
  граница `positionResetDistance`, попадание, без мутации); `chooseBotWeapon` (порядок
  предпочтений, боезапас, Turn Delay, fallback, пустой список); `getBotMuzzlePoint`; `planBotShot`
  (базука на реальной `TerrainMask`, ветер, граната под навесом против баллистики без
  отскока, хитскан с отрицательным углом, выбор бочки подрывником и танка снайпером,
  ошибка/фаза 2/пристрелка, отсутствие мутации рельефа/бочек/ящиков, время < 50 мс); `planBotMove`
  (все архетипы, границы/топливо, воздух, отсутствие мутации). Замер на реальной `TerrainMask`
  с 3 бочками и 2 ящиками: первый вызов 0.21–1.78 мс, медиана 0.015–0.16 мс, p95 ≤ 0.19 мс,
  максимум 0.83 мс (бюджет ≤ 5 мс).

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
  `getSpreadAngles`. Срез 8 добавил седьмой набор `bot`: `npm run test` запускает
  `terrainMask`, `turnState`, `ballistics`, `weapons`, `damage`, `crates`, `bot` (89 тестов).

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
- кислота хранится/запрашивается в `TerrainMask`, рисуется отдельным `AcidRenderer` (с редизайна
  `7c3cf97`); мгновенный ring-out при падении в неё реализован в сцене через `isRingOut`
  (`core/damage.ts`, срез 6). Подъём кислоты и урон вне падения (Sudden Death) — следующие срезы.

`TerrainRenderer` 2.0 (редизайн `7c3cf97`) — Phaser только здесь:
- рисует маску в `CanvasTexture` 960×640 (`textures.createCanvas`), кладёт `Image` с
  `origin(0, 0)` и depth `DEPTH.TERRAIN`; цвета — из `THEME.colors.terrain`, геометрия/запас
  dirty-региона — локальные константы `TERRAIN_ART`, ключ текстуры — `TERRAIN_RENDER.textureKey`;
- крупные скруглённые пласты грунта (детерминированный seed), два прохода сглаживания
  массива высот, толстая кромка грунта с бликом, камень с гранями/трещинами/прожилками;
- API `redraw(dirty, crater?)`: перерисовывает только dirty-прямоугольник (+ запас на кромку
  и обгорелую зону), при переданном `crater { x, y, radius }` накладывает обгорелую кромку
  (`source-atop`, `radius + 7`) и неровный вырез (`destination-out`), затем `texture.refresh()`;
  без `crater` — совместимая перерисовка по маске; полной перерисовки карты и работы в
  `update()` нет;
- кислоту больше не рисует (её ведёт `AcidRenderer`); на `SHUTDOWN` сцены
  (`GameScene.onShutdown`) вызывается `destroy()`: удаляются `Image` и текстура (`textures.remove`
  с проверкой `exists`), рестарт не плодит текстуры и warning.

**Визуальный слой (редизайн `7c3cf97`: `src/ui/*`, `src/render/*`, шрифты, мобильный CSS)**

Модули не меняют игровую логику `core/*`/`configs/*`; контракты — в `docs/REDESIGN_CONTRACTS.md`:
- `src/ui/theme.ts` — `THEME` (палитра фона/рельефа/актёров/UI, `fontFamily: Rubik`, размеры
  шрифтов, радиусы), `DEPTH` (единые слои: SKY/CLOUDS/HILLS/TERRAIN/SHADOW/BARRELS/CRATES/
  TANKS/ACID/PROJECTILE/VFX/OVERLAY_FX/HUD_*/RESULT), `textStyle(sizePx, color, extra?)`
  (Rubik + `textResolution` = `min(devicePixelRatio, 2)`), `toPhaserColor('#rrggbb')`;
- `src/ui/widgets.ts` — `create3DButton` (`Button3D`: градиент/грань/тень/иконка/label,
  `setEnabled`/`setLabel`/`setVisible`/`setPosition`/`destroy`), `createPill` (`Pill`:
  тёмная полупрозрачная «таблетка» с рамкой), `getHudScale()` (масштаб HUD для touch-экранов);
- `src/render/BackgroundRenderer.ts` — небо-градиент (CanvasTexture), облака, холмы Безье,
  силуэты деревьев/столбов, параллакс слоёв (лёгкое смещение от тряски камеры), `update(dtMs)`,
  `destroy()`;
- `src/render/AcidRenderer.ts` — живая кислота на `DEPTH.ACID`: вертикальный градиент, яркая
  кромка, синусоидальная волна, всплывающие пузырьки; `update(dtMs)`, `destroy()`;
- `src/render/SpriteFactory.ts` — SVG-строки в коде, растеризуются 2x через `scene.load.svg`
  (`preload(scene)`): `createTank` (body/turret/barrel/shadow), `createBarrel`,
  `createCrate` (3 вида + купол), `createProjectile`, `createWeaponIcon`, `createPickupIcon`;
  геометрия согласована с логикой (дуло = pivot + `TANK.barrelLength + TANK.barrelTipOffset`);
- `src/render/VfxManager.ts` — пулы эффектов: `muzzleFlash`, `spawnProjectileTrail` (троттлинг),
  `explosion` (слоистый взрыв + тряска с учётом `isShakeEnabled`), `damageText`, `pickupText`,
  `acidSplash`, `tracer`; `update(dtMs)`, `destroy()`;
- шрифты/мобильный слой: `src/assets/fonts/rubik-{cyrillic,latin}.woff2` + `@font-face` в
  `style.css`; `#app` учитывает `env(safe-area-inset-*)`, `touch-action: none` на `#game`/
  `canvas`, `#rotate-overlay` в `index.html` показывается в портретной ориентации на узких
  экранах (`@media (orientation: portrait) and (max-width: 639px)`), есть
  `prefers-reduced-motion`;
- интеграция в `GameScene.ts`: `preload()` вызывает `SpriteFactory.preload(this)`; в
  `create()` создаются `BackgroundRenderer`, `AcidRenderer` (обновляются в `update`),
  `VfxManager`; танки/бочки/ящики/снаряды используют спрайты `SpriteFactory` (наклон танка
  по склону, плавное следование рельефу, idle-дыхание, отдача ствола, плавный поворот башни);
  HUD переведён на `createPill`/`create3DButton`/`HUD_LAYOUT`/`RESULT_UI` (HP-полосы с
  lag-полосой, статус/ветер/угол/сила/топливо в «таблетках», карточка оружия с селектором,
  3D-кнопки), меню/пауза/настройки/результат стилизованы через `THEME`/`textStyle`, результат
  показывает статистику боя; `spawnExplosion`/`spawnDamageText`/`spawnAcidSplash`/`drawTracer`/
  `spawnPickupText` делегируют в `VfxManager`. Игровые константы и `constants.ts` при редизайне
  не менялись (`HUD_LAYOUT`, `RESULT_UI` — локальные константы `GameScene.ts`).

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
  анти-повтор, край карты, детерминированность). Срез 8 добавил седьмой набор
  `bot.test.mjs`: `npm run test` запускает `terrainMask`, `turnState`, `ballistics`,
  `weapons`, `damage`, `crates`, `bot` (89 тестов).

**Константы (`src/game/constants.ts`)**
- `GAME`, `COLORS` (включая цвета грунта, камня, кислоты, с среза 5 — `grenadeProjectile` и
  `tracer`, с среза 6 — `barrel`, `barrelDark`, `barrelBand`, с среза 7 — `crateBody`,
  `crateDark`, `crateBand`, `crateCanopy`, `crateCanopyLight`, `crateRope`, `crateMedkit`,
  `crateWeapon`, `crateUtility`, `crateSymbol`, `laserSight`, с среза 8 — `botBadge`,
  `botPower`, `botPowerBack`), `TERRAIN` (2D-сетка, форма
  карты, `rockTopY`/`acidTopY`, `craterRadius` — остаётся для тестов маски, сцена использует
  `weapon.craterRadius`), `TERRAIN_RENDER` (ключ текстуры, depth, толщины кромок/ватерлинии),
  `TANK` (стартовые `playerX`/`enemyX`, `maxHp`, с среза 8 — `barrelTipOffset: 4`), `AIM`
  (`minAngle: 5`,
  `minAngleHitscan: -15`, `maxAngle: 85`, сила/скорости), `PROJECTILE` (`gravity: 520`,
  `minSpeed: 360`, `maxSpeed: 760`, `radius: 6`; дублирующие урон/радиус удалены — они теперь в
  `WeaponConfig`), `WEAPON_FX` (`grenadeRestitution: 0.55`, `shotgunSpreadDeg: 3`,
  `hitscanStep: 2`, `tracerWidth: 2`, `tracerDurationMs: 140`, `previewStep: 0.065`,
  `previewSteps: 30`, `hitscanPreviewDotEvery: 10`), `WEAPON_HUD` (раскладка карточек оружия:
  112×54, gap 8, rightMargin 20, centerY 583), `WIND` (`min: -10`, `max: 10`,
  `accelPerUnit: 4`, `edgeMargin: 140`, `edgeCenterBiasChance: 0.65`), `MOVEMENT`
  (`maxFuel: 150`, `speed: 110`, `fuelPerPixel: 1`, `minX: 36`, `maxX: 924`), `AI` (тайминги
  читаемой цепочки `thinkMs: 650`, `weaponShowMs: 600`, `aimTurnMs: 520`, `powerChargeMs: 560`,
  `moveEpsilon: 2`, сетка `minAngle: 15`/`maxAngle: 75`/`minPower: 25`/`maxPower: 100`/
  `angleStep: 3`/`powerStep: 5`, `weaponPreferences` по 4 архетипам; старые `accuracy`/
  `turnDelayMs`/`shotDelayMs` удалены), `AI_PHASE` (`winsForPhaseTwo: 3`,
  `phaseTwoAccuracyErrorScale: 0.65`, `phaseTwoDamageMultiplier: 1.3`), `AI_ERROR`
  (`maxAngleErrorDeg: 20`, `maxPowerError: 18`, `maxMissStreak: 4`, `positionResetDistance: 6`),
  `AI_BEHAVIOR` (симуляция `simStepSec: 0.04`/`simMaxSteps: 140`, `hitscanPower: 50`,
  `moveScanStep: 6`, `airborneTolerance: 2`, `sniperHeightWeight: 1`,
  `sniperDistanceWeight: 0.35`, `sniperMinGain: 16`, `aggressorStopDistance: 130`,
  `lootStopOffset: 18`, `defaultMoveDistance: 150`), `BOT_FX` (бейдж 128×30 со смещением 112,
  шкала силы 104×26 со смещением 78, depth 12), `TURN`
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
  `CRATE_TEXT_COLORS` (CSS-цвета текста аптечки/оружия/утилиты); срез 9 — `SETTINGS`,
  `TURN.turnTimeSec: 30`, `TURN.timerWarnSec: 5`, `TURN_TIMER_HUD`, `PAUSE_BUTTON_HUD`,
  `GHOST_AIM`, `POWER_GHOST_HUD`, `SCREEN_SHAKE`, `OVERLAY_UI`, `MENU_UI`, `PAUSE_UI`,
  `SETTINGS_UI` и цвета `ghostAim`, `ghostAimTick`, `timerWarn`.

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
    side, heal }` / `{ kind: 'weapon', side, weapon_id, ammo }` / `{ kind: 'utility', side,
    utility_id, expiresAfterTurn }`, с среза 8 `side: 'player' | 'enemy'`), `crate_destroyed`
    (`{ kind, x, y, owner }`); `projectile_hit` с `direct: false` отправляется и при
    попадании снаряда/луча в ящик (урон оружия не начисляется, взрыв — по профилю `CRATE`);
  - срез 8: `level_start` (`{ level_id, index, phase, bot_profile }`) при `create()`,
    `level_win`/`level_fail` (`{ level_id, phase }`) и `bot_aim_corrected` (`{ level_id,
    miss_streak, error_scale }`) при планировании с пристрелкой; в `battle_start`
    (`{ level_id, phase }`), `battle_end` (`{ result, level_id, phase }`) и `turn_start`
    (`{ side, turn, wind, level_id, phase }`) добавлены поля уровня/фазы при сохранении
    прежних; `battle_restart` отправляется из `continueFromResult()` при перезапуске с экрана
    результата.
  Новых имён событий нет — используются уже зарегистрированные в `core/events.ts`.
  Срез 9: `level_start`/`battle_start`/первый `turn_start` отправляются только после
  «ИГРАТЬ» в стартовом меню (или сразу при `showMenu = false`); `battle_restart` — из паузы
  «Заново» и с экрана результата; «Выход» из паузы новых событий не шлёт.

**Настройки (`src/game/core/settings.ts` + `settings.test.mjs`, срез 9)**

Чистая логика без Phaser/DOM/таймеров (импортирует `constants.ts` с `.ts` для Node 24):
- `GameSettings { music: boolean; sound: boolean; shake: boolean }`, `SettingKey`,
  `SETTING_KEYS = ['music', 'sound', 'shake']`;
- `parseSettings(raw: string | null)` — null/пустая строка/пробелы/битый JSON/не объект/
  массив → новый объект дефолтов `SETTINGS.defaults`; поле принимается только при
  `typeof value === 'boolean'`, иначе дефолт этого поля (частично валидный JSON сохраняет
  валидные поля); лишние поля игнорируются; всегда новый объект ровно с 3 полями;
- `serializeSettings(settings)` — JSON ровно с 3 булевыми полями; `normalizeSettings(value)`
  — приведение произвольного значения; `toggleSetting(settings, key)` и
  `setSetting(settings, key, value)` — новый объект без мутации входа;
- `settings.test.mjs` (`node --test`, 14 тестов): дефолты, null/пусто/битый JSON/массив/
  числа/строки/частичный объект/лишние поля, `serialize → parse` round-trip всех 8
  комбинаций, `toggleSetting` всех ключей без мутации, `setSetting`, `normalizeSettings`,
  непустой `SETTINGS.storageKey`; `npm run test` запускает 8 наборов (103 теста).

**Звук (`src/game/view/AudioService.ts`, срез 9)**
- модульный singleton без Phaser и ассетов: один `AudioContext` (лениво по первому жесту
  через `audio.unlock()`) и один `window.setInterval` музыки на время жизни страницы; все
  вызовы в try/catch, при отсутствии Web Audio — тихий no-op;
- музыка — тихий процедурный цикл нот-осцилляторов (`triangle`, 460 мс, gain 0.035) по
  `MUSIC.notesHz`; `setMusicEnabled(false)` очищает интервал (`clearInterval`),
  `setMusicEnabled(true)` запускает его снова после `unlock`; `setSoundEnabled` управляет
  SFX; `playSfx(name)`: `shot`, `explosion`, `hit`, `pickup`, `click`, `turn` — короткие
  осцилляторы с огибающей из `SFX`; `stopAll`/`destroy` — опциональная очистка (сценой не
  вызывается, чтобы 10 рестартов не пересоздавали контекст/интервал);
- вызовы из `GameScene`: `shot` в `launchShot`, `explosion` в `spawnExplosion`, `hit` в
  `spawnDamageText` (урон/падение), `pickup` в `pickupCrate`, `turn` в начале хода игрока,
  `click` в UI-кнопках/оверлеях; `unlock` — `once('pointerdown')`/`once('keydown')` на сцене
  и `playUiClick()`.

**Платформа (`src/game/platform/PlatformAdapter.ts`)**
- интерфейс `PlatformAdapter` (`name`, `init`, `load`, `save`), `MockPlatformAdapter` на
  `localStorage` и общий singleton `getPlatformAdapter()` (`createPlatformAdapter()`
  делегирует ему); один экземпляр используется в `main.ts` и `GameScene.ts` для загрузки/
  сохранения настроек (`toptanks.settings.v1`); для будущего VK-адаптера.

**Конфиги (`src/game/configs/`, срезы 1, 5, 8)**
- `src/game/configs/types.ts` — union-типы и `WeaponConfig` (с полями `splashMaxDamage`,
  `splashMinDamage`, `craterRadius`), `LevelConfig`, `BotProfile`;
- `src/game/configs/weapons.ts` — `WEAPONS` (базука, дробовик, граната) и `getWeaponConfig`;
  с срез 5 все три оружия подключены к `GameScene.ts` через `core/weapons.ts`;
- `src/game/configs/bots.ts` — `BOT_PROFILES` (4 архетипа: sniper, demolitionist, loot_hunter,
  aggressor) и `getBotProfile`; с срез 8 подключены к сцене (профиль уровня → фаза);
- `src/game/configs/levels.ts` — `LEVELS` (4 уровня этапов 1–2: `level_1` sniper, `level_2`
  sniper, `level_3` loot_hunter, `level_4` demolitionist; у 1–2 только `movement_fuel` +
  `acid_zone`, у 3–4 добавлены `wind`, `barrels`, `crates`, `knockback`) и `getLevelConfig`;
  с срез 8 подключены к сцене (кампания подряд, флаги `enabledMechanics`);
- `src/game/configs/index.ts` — реэкспорт типов/конфигов (сцена импортирует напрямую);
- `src/game/core/events.ts` — `ANALYTICS_EVENTS`, `AnalyticsEvent`, `AnalyticsParams`.

### 1.3. Мета-слой: главное меню, прогрессия и VK Games Storage (S0–S12)

Мета-слой — HTML/CSS/TS-обвязка вокруг Phaser-боя; ядро боя (`core/*`, `configs/*`) им не
переписывается. Контракты и спринты — `docs/MAIN_MENU_SPRINTS.md`, ТЗ — `main-menu.md`.

**Поток запуска (`src/main.ts`, `index.html`)**
- `index.html`: `#game` + `#ui-root` (+ `#rotate-overlay`), inline data-favicon;
  `body.dataset.appScreen = 'menu' | 'battle'`.
- `boot()`: `dataset.appScreen = 'menu'`, `installAudioUnlock()` (первый `pointerdown`/`keydown`
  → `audio.unlock()`), параллельно `waitForFonts(1.5 с)`; `getStorageService()` →
  `new MetaStore` → `createBattleLauncher({ getWeaponLevel })` → `createMetaApp(...)`
  (сразу монтирует loading gate, пока `store.status === 'loading'`), подписка
  `store → battle.applySettings(settings)`; затем `await storage.init()` и `await store.init()`
  (ошибки ловятся; `MetaStore` при ошибке отдаёт дефолты и статус `ready`).
- Phaser-игра при загрузке не создаётся: `config.ts` импортируется лениво из `battleBridge`
  при первом `startBattle`.

**Хранилище (`src/meta/storage/StorageService.ts`, `serialization.ts`)**
- Ключи ровно `game_settings` и `game_progress`; JSON верхнего уровня
  `{ ...data, version: 1, updatedAt }` (компактный, `updatedAt: number`).
- `init()` идемпотентен: в ВК-окружении (`isVkEnvironment()` — `vk_app_id`/`vk_user_id`/
  `vk_platform` в query/hash или VK User-Agent) ждёт `VKWebAppInit` (таймаут 2 с) и только
  потом вызывает `VKWebAppStorageGet({ keys })`; вне ВК загрузка не блокируется — читает
  `localStorage` сразу (фоновая попытка `VKWebAppInit` молча игнорируется). Ошибка
  `VKWebAppInit`/`StorageGet` → `console.error` и fallback на `localStorage`; все обращения к
  `localStorage` в try/catch (SecurityError не роняет игру).
- `saveSettings` — debounce 700 мс (500–1000 по чек-листу), повторный вызов перезапускает
  таймер; `flush()` пишет немедленно; `pagehide`/`visibilitychange(hidden)` → `flush()`;
  закрытие настроек вызывает `flushSettings()`. `saveProgress` — сразу через очередь записей;
  `resetProgress()` пишет дефолтный прогресс (VK `VKWebAppStorageSet` или local). Ошибка
  `VKWebAppStorageSet` → лог + копия в `localStorage`.
- Лимит 4096 байт UTF-8 проверяется перед записью (`TextEncoder`); превышение → лог + копия в
  `localStorage`, в VK не отправляется. Максимальное валидное состояние < 4096 (тест).
- Нормализация: битый JSON/не объект/массив → дефолты; частично валидные поля сохраняются,
  диапазоны/уровни/звёзды/объёмы клампятся, id проверяются; миграция legacy
  `toptanks.settings.v1` (`{ music, sound, shake }` → объёмы/shake) при пустом `game_settings`.
- `getStorageService()` — singleton; опции для тестов (мок bridge/local, `debounceMs`, `now`,
  `initTimeoutMs`). Тесты `StorageService.test.mjs` — 29 тестов (порядок VK init→get, debounce/
  flush, ошибки Set/Get, SecurityError, reset, лимит, максимальное состояние, нормализация,
  legacy).

**Конфиги и чистая логика (`src/meta/config/*`, `src/meta/logic/*`)**
- `config/tanks.ts` — 5 танков (`avanguard`, `cryo`, `inferno`, `titan`, `groza`): тир,
  редкость, цвета, статы/рост (Авангард 600/150/200, +15/+5/+5), цены (Крио 1000 монет,
  Инферно 2500, Титан 25 кристаллов/3-й уровень, Гроза — Тир II), 6 пушек, звёзды.
- `config/weapons.ts` — мета-пушки (6 слотов на танк; слоты 5/6 за 2★/3★), `battleWeaponId`
  только у `bazooka`/`grenade`/`shotgun`; остальные — мета-уровень/UI + fallback на базуку.
- `config/progression.ts` — 30 уровней кампании, `PLAYER_PROGRESS_REWARDS` (уровни 1–20:
  монеты/детали/кристаллы/сундуки/Тир II), `MASTERY_BONUSES` (5/10/15/20/25/30),
  `xpForPlayerLevel`, `getEnemyScaling(1..30)`, биомы/боссы/подарки.
- `config/economy.ts` — цены апгрейда танка (1..20) и оружия (0..5), сундуки (`battle`, `map`,
  `free` — 4 ч/3 боя, `heroic` — 10 кристаллов, `epic` — 20), витрина из 3 карточек
  (15 мин/3 боя), множители винстрика, лиги и локальные боты.
- `config/achievements.ts` — 4 достижения (`sniper`, `acid_bath`, `demolitionist`, `collector`).
- `logic/progression.ts` — статы (уровень + звёзды + мастерство), превью апгрейда, мощь,
  покупка/апгрейд танков и оружия, звёзды из карточек, XP/уровень, награды шкалы, достижения,
  лига, `getBattleModifiers`.
- `logic/rewards.ts` — `calculateBattleRewards`/`applyBattleResult` (победа/поражение,
  винстрик, сундук 0..4, XP, рекорды, витрина), `generateChestLoot` (ровно 3 карточки),
  `applyChestLoot`, `canOpenChest`/`openChest`, `generateShopCards`/`refreshShopIfNeeded`/
  `buyShopCard`.
- `logic/battle.ts` — `buildBattleRequest(progress, level?)`; `logic/selectors.ts` —
  `shouldShowHangarBadge`, `shouldShowShopBadge`, `shouldShowProgressBadge`,
  `shouldShowAchievementsBadge`, `getWinStreakMultiplier`, `isHangarWeaponUnlocked`.
- Модули без Phaser/DOM/VK; тесты — `config/config.test.mjs`, `logic/*.test.mjs`
  (набор конфигов + 4 набора логики).

**Состояние (`src/meta/store/MetaStore.ts`)**
- `state = { status: 'loading' | 'ready' | 'error', settings, progress }` (deep-freeze);
  `init()` грузит settings+progress, обновляет витрину и ставит `ready`; ошибки → дефолты +
  `ready`.
- Действия: `updateSettings` (сразу state + `storage.saveSettings`), `flushSettings`,
  `applyBattleResult`, `openChest`, `upgradeTank`, `buyTank`, `selectTank`, `selectWeapon`,
  `upgradeWeapon`, `claimProgressReward`, `claimAchievement`, `buyShopCard`, `refreshShop`,
  `resetProgress(): Promise<void>`. Сохранение прогресса — `storage.saveProgress`; подписчики
  уведомляются синхронно. `MetaStore.test.mjs` — 19 тестов.

**Приложение и роутер (`src/meta/app/MetaApp.ts`, `contracts.ts`)**
- `SCREEN_LOADERS` — ленивые `import()` шести экранов: `campaign`, `hangar`, `shop`,
  `progress`, `achievements`, `league`; stub-экранов больше нет.
- Loading gate (`.tt-app-gate`): пока `status === 'loading'` — спиннер и «Загрузка
  прогресса…», карта/кнопка «Играть» не рендерятся; после `ready` монтируется `campaign`;
  `error` — экран с «Повторить» (`store.init()`); ошибка загрузки чанка экрана — «Не удалось
  открыть экран» / «Повторить» / «На карту».
- `mountScreen`/`destroyActiveScreen`: перед сменой экрана вызывается `handle.destroy()`
  предыдущего; `navToken` отбрасывает устаревшие async-загрузки; `destroy()` приложения
  снимает подписки store/battle, закрывает LootFlow/SettingsModal и чистит таймеры тостов.
- `ScreenContext`: `store`, `navigate(id)`, `startBattle()`, `openSettings()`,
  `showChestFlow(kind)`; `ScreenHandle { destroy() }`, `ScreenMount`, `LootFlowOptions`.
- `startBattle()`: `buildBattleRequest(progress)` → `body.dataset.appScreen = 'battle'` →
  `battle.startBattle(request)` (при исключении — возврат в меню). `returnToMenu()`: закрывает
  LootFlow, `battle.exitBattle()`, `appScreen = 'menu'`, `navigate('campaign')`.
- `battle.onBattleEnd`: `store.applyBattleResult(stats)` → `openLootFlow({ mode: 'battle-win' |
  'battle-lose', summary })`; действия LootFlow: `next` → следующий бой (после 30-го уровня
  кампании — возврат на карту, не перезапуск 30-го), `retry` → тот же бой, `menu` → карта.
  `onExitRequest` → `returnToMenu()`, `onOpenSettingsRequest` → HTML-модалка настроек.
- `showChestFlow(kind)`: заранее вызывает `store.openChest(kind)`; при `null` — toast с
  причиной; для LootFlow store оборачивается в Proxy, чтобы повторный `openChest(kind)` вернул
  тот же результат и награда не начислилась дважды.

**Мост боя (`src/meta/app/battleBridge.ts`)**
- `createBattleLauncher()`: Phaser-игра создаётся лениво (`import('../../game/config')` →
  `createGame('game')`) при первом `startBattle`; `game.loop.wake()/sleep()` и
  `sceneHandle.scene.stop()/start()/restart()` обеспечивают цикл меню↔бой↔рестарт без
  пересоздания игры. `BattleRuntime` (`getBattleRuntime()`) отдаёт сцене активную
  `MetaBattleSession` (нормализованный `BattleStartRequest`, `battleWeaponId`, уровень оружия,
  множители урона/радиуса), настройки с подпиской и `emitBattleEnd`/`emitExitRequest`/
  `emitOpenSettingsRequest`.
- `applySettings(settings)` нормализует `GameSettings` и вызывает
  `audio.setMusicVolume/setSfxVolume`; `GameScene` через `subscribeSettings` синхронизирует
  `shake` (и флаги музыки/звука по громкости > 0). Ошибка создания Phaser → лог и возврат в
  меню через `emitExitRequest`.

**Экраны и UI (`src/ui/meta/**`)**
- `theme.css`: фиолетово-индиговый фон с паттерном, 3D-кнопки, красные точки, прогресс-бары,
  модалки, адаптив (`max-width: 720px`, `max-height: 460px`, `min-width: 1280px`),
  `prefers-reduced-motion`. Слои: `#ui-root` z-index 40 (fixed inset 0, `pointer-events: none`),
  `#meta-modals` z-index 45 (бэкдроп `pointer-events: auto`), `#rotate-overlay` z-index 50.
  `body[data-app-screen="menu"]` скрывает `#game`, `"battle"` скрывает `#meta-screen-root` и
  фон меню, оставляя `#meta-modals` для LootFlow/настроек поверх canvas.
- UI-kit: `dom.ts` (`el`, `clear`, `formatNumber`), `icons.ts` (inline SVG), `tankSvg.ts`
  (SVG 5 танков), `components/Button3D`, `NotificationDot`, `CurrencyPill`, `Modal`
  (монтируется в `#meta-modals`, Esc закрывает верхнюю модалку, возврат фокуса).
- `CampaignMap.ts`: верхняя панель (настройки, звезда уровня + XP → Progress, капсулы
  кристаллов/монет/деталей); svg-дорога из 30 узлов по 3 биомам (каждые 10), босс каждый 5-й,
  подарок каждый 4-й/10-й, мини-танк на текущем уровне; сундук `0/4` (при 4/4 пульсирует
  `.is-ready` и открывает `showChestFlow('map')`); кнопка «Ангар» + точка
  (`shouldShowHangarBadge`); большая кнопка `▶ N` / «Пройдено» (заблокирована при завершённой
  кампании); нижний блок «Магазин» + точка (`shouldShowShopBadge`, тикер 30 с) и тизеры
  «Выживание»/«Турнир ботов»; значок винстрика `🔥 N ×множитель`. Подписка на store,
  ResizeObserver, очистка в `destroy()`.
- `Hangar.ts` + `WeaponModal.ts`: подиум с танком и 5 звёздами, полоса 6 пушек (4 открыты,
  2 за 2★/3★), правая панель (имя, мощь, прогресс до звезды, 3 стата с `+N` из
  `getTankUpgradePreview`, цена, «Улучшить»), нижняя карусель 5 танков (выбор/покупка),
  сайдбар «Прогресс»/«Достижения»/«Рейтинг»/«Назад» с точками; WeaponModal — мастерство
  `0/30`, 6 бонусов, прокачка пушек за детали и выбор оружия.
- `Shop.ts`: вкладки «Сундуки» (бесплатный с таймером/3 боями и точками, героический — 10,
  эпический — 20 кристаллов) и «Карточки» (3 товара витрины, покупка за монеты, таймер
  обновления и прогресс 3 боёв, тикер 1 с → `refreshShop`).
- `ProgressRoad.ts` (лента наград ур. 1–20, «Забрать», автоскролл к текущему/доступному),
  `Achievements.ts` (4 карточки с прогрессом, наградой и «Забрать»), `League.ts` (звание,
  таблица 14 строк с игроком, автоскролл).
- `LootFlow.ts`: `mode: 'battle-win' | 'battle-lose' | 'chest'`. Победа — карточка «ПОБЕДА»
  с сундуком и сводкой наград → «ОТКРЫТЬ» (`openChest('battle')` один раз) → 3 карты `?`
  (розовая/синяя/розовая) → переворот с каскадом/вспышкой → «ЗАКРЫТЬ» → «ДАЛЬШЕ»/«В МЕНЮ»;
  поражение — «ПОРАЖЕНИЕ», утешительные награды, «ПОВТОРИТЬ»/«В МЕНЮ»; сундук — сразу 3 карты
  → переворот → «ЗАКРЫТЬ» (`onAction('close')`). Таймеры/слушатели чистятся в `destroy()`.
- `SettingsModal.ts`: слайдеры музыки/эффектов 0–100%, язык `ru`/`en`, тумблеры вибрации и
  тряски, сброс прогресса с подтверждением («Сбросить прогресс» → «Точно сбросить?», 4 с),
  строка статуса. Закрытие любым способом → `store.flushSettings()`; `pagehide`/
  `visibilitychange` дополнительно сбрасывают настройки в `StorageService`.

**Интеграция боя (`src/game/GameScene.ts`, S11 + S12)**
- В `create()` при наличии `getBattleRuntime()` и активной `MetaBattleSession`:
  `applyMetaCampaign(campaignLevel)` мапит уровень 1..30 на
  `LEVELS[(level - 1) % LEVELS.length]`; `resetState()` применяет `hpMultiplier`/
  `fuelMultiplier` к `playerMaxHp`/`playerMaxFuel`, `enemyScaling.hpMultiplier` к
  `enemyMaxHp`, `enemyScaling.damageMultiplier` к `enemyDamageMultiplier`; `applyDamage`
  умножает урон игрока на `modifiers.damageMultiplier` и `weaponDamageMultiplier`, золотой скин
  — тинт/скин; `getAimLengthMultiplier()` влияет на длину предпросмотра/«призрака»;
  стартовое оружие — `getWeaponConfig(battleWeaponId) ?? bazooka`, `getEffectiveBlastProfile`
  масштабирует радиус/кратер по уровню оружия; HUD уровня показывает
  `УРОВЕНЬ N/30 · NAME`. BattleStartRequest не менялся — уровень оружия подставляется через
  опцию `getWeaponLevel` в `battleBridge` из `main.ts`.
- `BattleResultStats` копится в `metaStats` (урон, урон по игроку, ходы, длительность, серия
  попаданий, сбросы в кислоту, взрывы бочек рядом с врагом); `endBattle()` в мета-режиме не
  показывает старый Phaser-результат, а вызывает `runtime.emitBattleEnd({ outcome, stats })`
  (MetaApp открывает LootFlow).
- Пауза: «Выход» → `emitExitRequest()` (MetaApp → `battle.exitBattle()` → карта), «Настройки»
  → `emitOpenSettingsRequest()` (HTML-модалка; Phaser-оверлей настроек в мета-режиме не
  показывается), «Продолжить»/«Заново» работают как раньше (сцена перезапускается с тем же
  `BattleStartRequest`). `syncMetaSettings` подписан на настройки моста, `onShutdown`
  отписывается. Legacy-режим без runtime (Phaser-меню/настройки/результат и
  `PlatformAdapter` с `toptanks.settings.v1`) сохранён для обратной совместимости; в обычном
  запуске runtime всегда есть.

**VK-чек-лист (§3 `docs/MAIN_MENU_SPRINTS.md`) и бандл:** порядок `VKWebAppInit` →
`StorageGet` и debounce/flush покрыты `StorageService.test.mjs`; в браузере проверены loading
gate (VK-режим с `?vk_app_id=1` без моста: gate ~2 с, таймаут `VKWebAppInit`, fallback на
`localStorage`), отсутствие VK-запросов до `init`, запись `game_settings`/`game_progress` с
`version`/`updatedAt`, сброс прогресса и отсутствие Web Audio. Реальный VK Mini App не
запускался — проверено моками и локальным fallback. Production-сборка S12: Phaser-чанк
`dist/assets/config-*.js` — 1523.14 KiB raw / 398.71 KiB gzip (в выводе Vite — 1559.69 kB /
412.56 kB), грузится лениво только при входе в бой; стартовая загрузка — ≈49 KiB JS gzip
(+5 KiB CSS), суммарно все JS-чанки ≈ 492 KiB gzip (zlib). Тесты: `npm test` — 15 наборов,
195 тестов.

## 2. Целевая структура (план ДЗ2 реализован срезами 1–9; дальше — ДЗ3/ДЗ4)

### 2.1. Структура файлов

```text
src/game/
  constants.ts            # числа/цвета, общие для view и core
  configs/                # data-driven данные (ГДД §10.2)
    types.ts              # [срез 1 + 5] типы WeaponConfig (splash/crater) / LevelConfig / BotProfile и др.
    weapons.ts            # [срез 1 + 5] WEAPONS (3 оружия) + getWeaponConfig, подключены в GameScene
    bots.ts               # [срез 1 + 8] BotProfile[] + getBotProfile, подключены в GameScene
    levels.ts             # [срез 1 + 8] LevelConfig[] + getLevelConfig, подключены в GameScene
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
    bot.ts                # [срез 8] фаза 2, ошибка/пристрелка, выбор оружия, план выстрела/движения
    bot.test.mjs          # [срез 8] unit-тесты ИИ (node --test)
    settings.ts           # [срез 9] чистая логика настроек: parse/serialize/toggle/set/normalize
    settings.test.mjs     # [срез 9] unit-тесты настроек (node --test)
    events.ts             # [срез 1] имена событий аналитики
  view/                   # Phaser: рендер, ввод, HUD, эффекты, звук
    TerrainRenderer.ts    # [срез 2 + редизайн] рельеф 2.0: пласты, кромка, камень, обгорелые кратеры (dirty-redraw)
    AudioService.ts       # [срез 9] процедурный Web Audio singleton: музыка + SFX без ассетов
  render/                 # [редизайн 7c3cf97] визуальный слой без игровой логики
    BackgroundRenderer.ts # фон: небо-градиент, облака, холмы Безье, силуэты, параллакс
    AcidRenderer.ts       # живая кислота: градиент, волна, пузырьки (DEPTH.ACID)
    SpriteFactory.ts      # SVG 2x: танки, бочки, ящики/купол, снаряды, иконки; preload()
    VfxManager.ts         # пулы VFX: вспышка, шлейф, взрывы, тряска, тексты, трассер, всплеск
  ui/                     # [редизайн 7c3cf97] UI-примитивы и тема
    theme.ts              # THEME (палитра/шрифты/радиусы), DEPTH, textStyle, toPhaserColor
    widgets.ts            # create3DButton, createPill, getHudScale
  assets/fonts/           # Rubik woff2 (кириллица + латиница), @font-face в style.css
  services/
    AnalyticsService.ts   # [есть] приём событий из core/events
  platform/
    PlatformAdapter.ts    # [есть + срез 9] singleton mock/localStorage, позже VK
  GameScene.ts            # [есть + срезы 3–9 + редизайн] обвязка view + core; режимы меню/бой/пауза/
                          # настройки, HUD, оверлеи, таймер хода, «призрак», ИИ, результат,
                          # интеграция render/*, ui/*, спрайтов, VFX и шрифтов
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
    Core --> Settings["settings"]
    Core --> Events["core/events.ts"]
    Events --> Analytics["AnalyticsService<br/>track()"]
    Scene --> Audio["view/AudioService.ts<br/>Web Audio singleton"]
    Scene --> Overlays["Оверлеи меню/пауза/настройки"]
    Scene --> Platform["PlatformAdapter<br/>singleton: настройки в localStorage"]
    Settings --> Scene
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
`crate_destroyed`. Срез 8 — готовы `core/bot.ts` (+ unit-тесты), `AI_PHASE`/`AI_ERROR`/
`AI_BEHAVIOR`/`BOT_FX`/обновлённый `AI`, кампания из 4 уровней и флаги механик, профили ботов
и фаза 2 (точность ×0.65, урон ×1.3), ошибка/пристрелка/`bot_aim_corrected`, читаемая цепочка
ИИ (пауза → бейдж оружия → движение → плавный поворот ствола → шкала силы → выстрел),
движение/выбор оружия/боезапас/подбор ящиков/утилиты ИИ, HUD уровня/фазы, экран результата
(`ДАЛЬШЕ`/`ПОВТОРИТЬ`/`ЗАНОВО`) и события `level_start`/`level_win`/`level_fail`. Срез 9 —
готовы `core/settings.ts` (+ unit-тесты, 8-й набор), `view/AudioService.ts` (процедурные
музыка/звук без ассетов, singleton), singleton `getPlatformAdapter()`, стартовое меню,
пауза («Продолжить / Заново / Настройки / Выход»), экран настроек (музыка/звук/тряска) с
сохранением в `localStorage`, таймер хода 30 с с автовыстрелом, «призрак» прошлого выстрела
(линия угла + риска силы), кнопка «ПАУЗА», подавление прицела при клике по кнопкам
оверлеев, гигиена рестарта (`time.paused`/`tweens`/`removeAllEvents`/`killAll`/токен
загрузки настроек), `docs/PERFORMANCE_NOTES.md`; 10 рестартов подряд без ошибок/утечек.
Визуальный редизайн `7c3cf97` — готовы `ui/theme.ts`, `ui/widgets.ts`,
`render/BackgroundRenderer.ts`, `render/AcidRenderer.ts`, `render/SpriteFactory.ts`,
`render/VfxManager.ts`, `view/TerrainRenderer.ts` 2.0, локальные шрифты Rubik, мобильный CSS
и оверлей поворота; логика `core/*`/`configs/*` не менялась, тесты (103) и сборка зелёные.
Оставшееся на ДЗ3/ДЗ4: содержимое `TURN_START`/`TURN_END` (подъём кислоты и Sudden Death с
предупреждением), мины, огонь/напалм от бочек, боссы/1v2/1v3, разные геометрии карт по
`mapType`, сохранение кампании между перезагрузками страницы, утилиты «двойное время
хода»/«ускорение движения», прыжок/джетпак, остальной каталог оружия, 9 уровней + босс,
VK Bridge/Метрика/мета-экраны — по `docs/AGENT_WORKFLOW.md` §7 и `docs/PROJECT_PLAN.md` §3.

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
  `core/damage.ts`, `core/crates.ts`, `core/bot.ts`, `configs/weapons.ts` (`WEAPONS` +
  `getWeaponConfig`), `configs/bots.ts` (`BOT_PROFILES` + `getBotProfile`) и
  `configs/levels.ts` (`LEVELS`) подключены к сцене.
- Урон/радиус взрыва/кратер/отбрасывание оружия, бочки и ящика берутся из `ExplosionProfile`
  (`WeaponConfig`, `BARREL` или `CRATE`: `damage`, `blastRadius`, `splashMaxDamage`,
  `splashMinDamage`, `craterRadius`, `knockbackForce`), а не из магических чисел сцены;
  параметры ящиков/утилит (ветер, расписание, награды, множители, срок действия) — в `CRATE`;
  коэффициенты физики (гравитация, falloff, подброс, урон от падения, лимит скорости) — в
  `KNOCKBACK`/`FALL_DAMAGE`.
- Утилиты обеих сторон живут в `playerUtilities`/`enemyUtilities` до конца хода
  `expiresAfterTurn`; срок считается чистой `getUtilityExpiry` (свой ход — `turn + 2`, ход
  противника — `turn + 1`), истечение — в `finishTurn()` через `expireUtilities`; при рестарте
  оба массива пусты; HUD `УТИЛИТЫ:` показывает только утилиты игрока.
- Кампания (`campaign.levelIndex`, `campaign.wins`) живёт в памяти сцены и переживает
  `scene.restart()`, но не перезагрузку страницы; уровень и механики читаются из
  `configs/levels.ts`, профиль — из `configs/bots.ts`; фаза 2 (`wins >= 3`) меняет ровно 2
  параметра ИИ — `accuracyError` (×0.65) и множитель урона (×1.3); вся случайность ИИ —
  через `applyAimError`/`planBotShot` (в сцене `Math.random`, в тестах — детерминированный
  `random`); цепочка ИИ отменяется в `resetState`/`endBattle`/`finishTurn`/`onShutdown`.
- Публичная ссылка GitHub Pages остаётся играбельной после каждого среза.

## 4. Бюджет производительности и загрузки

Подробнее — `docs/PROJECT_PLAN.md` §9; здесь кратко целевые ориентиры:

| Метрика | Бюджет |
|---|---|
| JS/CSS (gzip) | ≤ 450–500 KB (срез 8: ≈ 379.5 KB, почти всё Phaser; ассетов нет) |
| Первый запуск | < 2 с на десктопе/4G; повторно с кэшем < 0,5 с |
| FPS | 60 на десктопе (Chrome/Edge); ≥ 45–60 на iPhone 15 Pro Max (Safari) |
| JS-время кадра | ≤ 4–6 мс |
| Расчёт хода ИИ | ≤ 5 мс, один раз за ход (срез 8: первый вызов 0.21–1.78 мс, медиана 0.015–0.16 мс, p95 ≤ 0.19 мс, max 0.83 мс; не в `update`) |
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
