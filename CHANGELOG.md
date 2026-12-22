# CHANGELOG

Короткий журнал работы над проектом. Не нужно писать длинный отчёт.

## Мета-игра, главное меню и VK Games Storage (S0–S12)

**Что сделано:**
- `src/meta/types.ts`, `defaults.ts` — контракты мета-игры (`GameSettings`, `GameProgress`,
  `BattleStartRequest`, `BattleLauncher`, `LootCard`, `BattleRewardSummary` и др.) и дефолты
  (5 танков, 6 пушек на танк, 4 достижения, пустой прогресс/витрина).
- `src/meta/config/*` — data-driven конфиги: 5 танков (`avanguard`, `cryo`, `inferno`,
  `titan`, `groza`), мета-пушки (`battleWeaponId` у базуки/гранаты/дробовика), 30 уровней
  кампании с биомами/боссами/подарками, награды шкалы 1–20, мастерство 0–30, экономика
  (апгрейды, сундуки, витрина, винстрик, лиги), 4 достижения.
- `src/meta/logic/*` — чистая логика без Phaser/DOM: статы/мощь/превью апгрейда/покупка/
  звёзды/XP/награды/достижения/лига (`progression.ts`), награды боя, лут сундуков (3 карточки),
  витрина и покупка карточек (`rewards.ts`), `buildBattleRequest` (`battle.ts`), селекторы
  красных точек/винстрика/доступности пушек (`selectors.ts`).
- `src/meta/storage/StorageService.ts` + `serialization.ts` — VK Games Storage и fallback:
  `VKWebAppInit` (таймаут 2 с) → `VKWebAppStorageGet` в ВК-окружении; вне ВК загрузка из
  `localStorage` без блокировки; ошибки `StorageGet/Set` → лог + копия в `localStorage`; все
  обращения к `localStorage` в try/catch; ключи ровно `game_settings`/`game_progress`, JSON с
  `version: 1` и `updatedAt`, компактный, лимит 4096 байт UTF-8 с проверкой перед записью;
  дефолты/нормализация мусора, миграция legacy `toptanks.settings.v1`; debounce настроек
  700 мс + `flush()` при закрытии/`pagehide`/`visibilitychange`; очередь записи прогресса;
  `resetProgress()` (VK и local).
- `src/meta/store/MetaStore.ts` — реактивный store (`loading/ready/error`, deep-freeze),
  `init()` с fallback на дефолты + `ready`, действия настроек/боя/сундуков/апгрейдов/покупок/
  наград/сброса и сохранение через `StorageService`.
- `src/meta/app/MetaApp.ts`, `contracts.ts`, `battleBridge.ts` — loading/error gate (кнопка
  «Играть»/карта не показываются до `ready`), ленивый роутер 6 экранов с `ScreenHandle.destroy()`
  и защитой от устаревших загрузок, HTML-модалка настроек, `showChestFlow` с однократным
  открытием сундука, обработка `onBattleEnd`/`onExitRequest`/`onOpenSettingsRequest`; мост
  лениво создаёт Phaser-игру, хранит `BattleStartRequest`, синхронизирует `GameSettings` в
  `AudioService`/сцену, усыпляет/будит цикл и останавливает/перезапускает сцену.
- `src/game/GameScene.ts` — мета-режим поверх существующего боя: `BattleModifiers`
  (HP/урон/топливо/прицел/золотой скин) и `enemyScaling`, маппинг уровня 1..30 на 4
  `LEVELS` по кругу, оружие `battleWeaponId ?? bazooka` + уровень прокачки (урон/радиус),
  накопление `BattleResultStats`, `emitBattleEnd` без старого Phaser-результата, пауза
  «Выход» → меню и «Настройки» → HTML-модалка (старый оверлей не открывается), синхронизация
  тряски/громкости; legacy-режим без runtime сохранён.
- `src/game/view/AudioService.ts` — `setMusicVolume(0..1)`/`setSfxVolume(0..1)` при сохранении
  `setMusicEnabled/setSoundEnabled`; всё в try/catch, без Web Audio — тихий no-op.
- `src/ui/meta/**` — дизайн-система `theme.css` (фиолетово-индиговый стиль, 3D-кнопки,
  красные точки, модалки, адаптив 640×360/844×390/1280×720, safe-area,
  `prefers-reduced-motion`), UI-kit (`dom`, `icons`, `tankSvg`, `Button3D`, `NotificationDot`,
  `CurrencyPill`, `Modal`) и экраны: `CampaignMap` (30 узлов, биомы, боссы/подарки, мини-танк,
  сундук 0/4 с пульсацией, винстрик `🔥 N ×множитель`, тизеры, точки Ангар/Магазин/Прогресс),
  `Hangar` + `WeaponModal` (подиум, звёзды, 6 пушек, статы с `+N`, мощь, карусель танков,
  мастерство 0/30 и бонусы), `Shop` (3 сундука + витрина 3 карточек, таймеры/тикер),
  `ProgressRoad`, `Achievements`, `League`, `LootFlow` (ПОБЕДА/ПОРАЖЕНИЕ/сундук: 3 карты `?`
  → 3D-переворот → награды, «ДАЛЬШЕ»/«В МЕНЮ»/«ПОВТОРИТЬ»), `SettingsModal` (громкость
  музыки/эффектов, язык ru/en, вибрация, тряска, сброс прогресса с подтверждением).
- `index.html`, `src/main.ts` — `#ui-root`, inline data-favicon, boot без создания Phaser:
  loading gate → `StorageService.init()` → `MetaStore.init()`, подписка настроек store →
  `battle.applySettings`, параллельная загрузка шрифтов; при 30-м уровне кампании «ДАЛЬШЕ» в
  LootFlow возвращает на карту (не перезапускает 30-й уровень).
- Обновлены `docs/ARCHITECTURE.md` (§1.3 — мета-слой), `README.md`; заполнен `CHANGELOG.md`.

**Проверки:** `npm run typecheck` — без ошибок; `npm run build` — успешно; `npm test` —
15 наборов, 195 тестов (8 наборов/103 теста боя и настроек + 7 наборов/92 теста мета-слоя),
все зелёные. Ручной smoke в headless Chrome (CDP, dev + production preview): loading gate
только до `ready`; карта/все 6 экранов/настройки; дебаунс 700 мс + flush при закрытии/
`pagehide`/`visibilitychange`; перезагрузка сохраняет настройки; прогресс/сброс прогресса;
покупка танков (Крио/Титан), апгрейд танка и оружия, покупка карточки магазина; бесплатный
сундук и боевой сундук (однократное начисление), 4 победы → сундук 4/4 пульсирует
(`tt-map-chest-pulse`) и открывается; винстрик `🔥 3 ×1.2`; LootFlow победа/поражение/сундук
и все переходы; бой на Phaser (ленивый чанк только при входе в бой), пауза → HTML-настройки
(старый Phaser-оверлей скрыт, Esc закрывает модалку без снятия паузы) → Заново/Выход;
10 рестартов без роста слушателей/интервалов/AudioContext; `#rotate-overlay` в портрете;
адаптив 640×360/844×390/1280×720 (исправлены обрезка «Пройдено»/точки на правом краю карты
и подписи цены в Ангаре на 640×360); VK-режим `?vk_app_id=1` без моста: gate ~2 с, таймаут
`VKWebAppInit`, fallback на `localStorage`, запись настроек в local; сценарий без Web Audio —
без ошибок; консоль без ошибок, favicon 404 устранён. Бандл: Phaser-чанк
`dist/assets/config-*.js` 1523.14 KiB raw / 398.71 KiB gzip (Vite: 1559.69 kB / 412.56 kB)
грузится лениво; старт ≈ 49 KiB JS gzip + 5 KiB CSS; суммарно все JS-чанки ≈ 492 KiB gzip
(zlib). Dev/preview-серверы и headless Chrome остановлены, временный smoke-хук удалён.

**Что не менялось / ограничения:** ядро боя `core/*` и `configs/*` не менялось; сигнатурные
оружия танков — только мета-конфиги/уровни/UI, в бою fallback на базуку (доступны
базука/граната/дробовик); язык `ru/en` и вибрация сохраняются в `game_settings`, но полной
локализации и вибрации в бою нет; реальный VK Mini App не запускался (VK Storage проверен
моками и локальным fallback); «Поделиться танком» (PNG-карточка) не входит; VK Ads/платежи/
облачные лиги не подключались.

## Визуальный редизайн в стиле Tank Stars (`7c3cf97`)

**Что сделано:**
- Дизайн-система: `src/ui/theme.ts` (`THEME`: палитра, шрифты, радиусы; `DEPTH` — единые слои
  сцены; `textStyle`, `toPhaserColor`, `textResolution`), локальные шрифты Rubik
  (`src/assets/fonts/rubik-cyrillic.woff2`, `rubik-latin.woff2`, `@font-face` в `style.css`),
  `main.ts` ждёт загрузку шрифтов до 1.5 с перед `createGame()`, `config.ts` берёт фон из
  `THEME`.
- Фон и окружение: `src/render/BackgroundRenderer.ts` (небо-градиент, облака, холмы Безье,
  силуэты, параллакс), `src/render/AcidRenderer.ts` (живая кислота: градиент, волна,
  пузырьки), `src/game/view/TerrainRenderer.ts` 2.0 (крупные пласты грунта, сглаженная
  кромка, камень с гранями/прожилками, обгорелые кратеры через `source-atop`/
  `destination-out`, dirty-redraw; API `redraw(dirty, crater?)` совместим).
- Спрайты и эффекты: `src/render/SpriteFactory.ts` (SVG 2x: корпус/башня/ствол танков с
  наклоном по склону, отдачей и плавным поворотом, бочки, 3 вида ящиков с куполом,
  снаряды, иконки), `src/render/VfxManager.ts` (пулы: дульная вспышка, шлейф, слоистый
  взрыв, тряска с учётом настройки, всплывающие тексты урона/подбора, трассер, всплеск
  кислоты).
- Интерфейс: `src/ui/widgets.ts` (`create3DButton`, `createPill`, `getHudScale`), HUD на
  «таблетках» с HP-полосами и lag-полосой, 3D-кнопками, карточкой оружия и селектором,
  обновлённые меню/пауза/настройки/результат со статистикой боя; мобильные `safe-area`,
  `touch-action` и оверлей поворота экрана (`index.html`, `style.css`).
- Контракты модулей — в `docs/REDESIGN_CONTRACTS.md`.

**Проверки:** `npm run test` — 8 наборов, 103 теста (все зелёные); `npm run typecheck` — без
ошибок; `npm run build` — успешно; бандл `dist/assets/index-*.js` 1563.72 kB raw / 414.18 kB
gzip (+ 2 woff2 50.45 kB raw, CSS 2.56 kB) — бюджет ДЗ2 (≤ 450–500 kB gzip) соблюдён.
Игровая логика, `core/*`, `configs/*`, баланс, события аналитики и функции среза 9 не
менялись; `GameScene.ts` переведён на `THEME`/`DEPTH`/`textStyle`, спрайты, VFX и виджеты.

## Подготовка к ДЗ №2 — срез 9: пауза, настройки, финальный HUD и стабильность

**Что сделано:**

- `src/game/core/settings.ts` + `src/game/core/settings.test.mjs` — чистая логика настроек
  без Phaser/DOM/таймеров (импорт `constants.ts` с `.ts` для Node 24):
  - `GameSettings { music, sound, shake }`, `SettingKey`, `SETTING_KEYS = ['music','sound','shake']`;
  - `parseSettings(raw: string | null)`: null/пустая строка/пробелы/битый JSON/не объект/массив
    → новый объект дефолтов `SETTINGS.defaults`; каждое поле принимается только при
    `typeof === 'boolean'`, иначе дефолт этого поля (частично валидный JSON сохраняет валидные
    поля); лишние поля игнорируются; всегда новый объект ровно с тремя полями;
  - `serializeSettings(settings)` — JSON ровно с 3 булевыми полями; `normalizeSettings(value)`;
    `toggleSetting(settings, key)` и `setSetting(settings, key, value)` — новый объект без
    мутации входа;
  - `settings.test.mjs` — 14 unit-тестов на встроенном `node --test`; в `package.json` script
    `test` добавлен восьмой набор; всего 103 теста (89 старых зелёные).
- `src/game/view/AudioService.ts` — процедурный звук на Web Audio без ассетов и без Phaser:
  модульный singleton (один `AudioContext` и один `setInterval` музыки на время жизни
  страницы), ленивое создание контекста по первому жесту (`audio.unlock()` из
  `pointerdown`/`keydown` и кнопок UI), все вызовы в try/catch (нет Web Audio — no-op).
  `setMusicEnabled` (выкл. очищает интервал, вкл. возобновляет), `setSoundEnabled`,
  `playSfx('shot' | 'explosion' | 'hit' | 'pickup' | 'click' | 'turn')`, `stopAll`/`destroy`.
  Музыка — тихий цикл коротких нот-осцилляторов, SFX — короткие тоны с огибающей. Вызовы в
  `GameScene`: выстрел (`launchShot`), взрыв (`spawnExplosion`), попадание/урон
  (`spawnDamageText`), подбор (`pickupCrate`), клик UI (`playUiClick`), начало хода игрока.
- `src/game/constants.ts` — добавлены (существующие значения не менялись):
  `SETTINGS` (`storageKey: 'toptanks.settings.v1'`, `defaults: { music: true, sound: true,
  shake: true }`), `TURN.turnTimeSec: 30`, `TURN.timerWarnSec: 5`, `TURN_TIMER_HUD` (текст
  936×64, полоса 786×88 150×8, `refreshMs: 150`), `PAUSE_BUTTON_HUD` (80×28 в 896×124),
  `GHOST_AIM` (длина 140, alpha 0.35, толщина 2, пунктир 14/8), `POWER_GHOST_HUD` (полоса
  140×555 92×8, риска 3×16), `SCREEN_SHAKE` (110 мс, 0.004), `OVERLAY_UI`, `MENU_UI`,
  `PAUSE_UI`, `SETTINGS_UI`, цвета `ghostAim`, `ghostAimTick`, `timerWarn`.
- `src/game/platform/PlatformAdapter.ts` — общий singleton `getPlatformAdapter()`
  (`createPlatformAdapter()` делегирует); `main.ts` и `GameScene.ts` используют один экземпляр
  для загрузки/сохранения настроек (`load`/`save` под `SETTINGS.storageKey`); при `create()`
  настройки сразу берутся из модульного кэша/дефолтов (без мигания) и асинхронно
  синхронизируются с `PlatformAdapter.load` + `parseSettings` с проверкой токена и
  `scene.isActive()`, чтобы поздний ответ не применялся к мёртвой/перезапущенной сцене.
- `src/game/GameScene.ts`:
  - режимы `mode: 'menu' | 'playing' | 'paused' | 'settings'`, `settingsReturnMode:
    'menu' | 'paused'`, в `campaign` добавлен `showMenu` (в памяти сцены, переживает
    `scene.restart()`, при загрузке страницы `true`); в меню/паузе/настройках `update()`
    выходит до игровой логики, `isPlayerControl()`/`canPlayerMove()`/`launchShot()` требуют
    `mode === 'playing'`;
  - стартовое меню (overlay depth 50): `TOPTANKS`, подзаголовок, строка уровня/фазы, кнопки
    «ИГРАТЬ» (также `Enter`/`Пробел`), «НАЧАТЬ ЗАНОВО» (только при `wins > 0 || levelIndex > 0`:
    сброс кампании + `scene.restart()` сразу в бой уровня 1), «НАСТРОЙКИ»; `level_start`,
    `battle_start` и `beginTurn()` вынесены в `startBattle()` и вызываются только после
    «ИГРАТЬ»; после победы/поражения/`R`/кнопок результата `showMenu = false` (следующий бой
    стартует сразу);
  - пауза (`Esc` в `playing` кроме `BATTLE_END` или кнопка «ПАУЗА» в HUD): `time.paused = true`,
    `tweens.pauseAll()`, очистка «призрака»/зажатых кнопок, `botTurn` не сбрасывается;
    оверлей «ПАУЗА» (depth 60): «Продолжить» (`Esc`), «Заново» (`battle_restart` +
    `campaign.showMenu = false` + `scene.restart()` без сброса кампании), «Настройки»
    (`mode = 'settings'`, `settingsReturnMode = 'paused'`, время остаётся на паузе), «Выход»
    (`campaign.showMenu = true` + `scene.restart()` в меню с сохранением прогресса, без
    `battle_restart`); перед каждым `scene.restart()` из паузы и в `create()`/`onShutdown()`
    снимаются `time.paused = false` и `tweens.resumeAll()` (Clock/TweenManager переживают
    shutdown сцены);
  - настройки (overlay depth 70, из меню и паузы): три кликабельные строки «Музыка: ВКЛ/ВЫКЛ»,
    «Звук: ВКЛ/ВЫКЛ», «Тряска экрана: ВКЛ/ВЫКЛ» с подсветкой, «Назад»/Esc возвращают в
    меню/паузу; переключение `toggleSetting` → `saveSettings` (`serializeSettings`) →
    `applySettings` (`audio.setMusicEnabled/setSoundEnabled`, при выключении тряски
    `cameras.main.shakeEffect.reset()`) → `updateSettingsHud()`; `spawnExplosion` вызывает
    `cameras.main.shake(TURN/SCREEN_SHAKE)` только при `settings.shake`; скрытые оверлеи
    отключают `input.enabled` своих кнопок; клик по кнопке оверлея помечает
    `aimSuppressedPointerId`, чтобы тот же `pointerdown` не менял прицел (клик «ИГРАТЬ»/
    «Продолжить» больше не сбивает угол/силу);
  - таймер хода игрока: `beginTurn()` для игрока сбрасывает `turnTimeLeftMs = 30000`,
    `turnTimerFired = false`, `updateTurnTimerHud()`; в `update()` в `PLAYER_CONTROL` игрока
    `updateTurnTimer(delta)` уменьшает остаток, обновляет HUD не чаще 150 мс (текст «ВРЕМЯ N»,
    полоса, предупреждение ≤ 5 с цветом `#b23a1f`/`COLORS.timerWarn`); при 0 —
    `ensurePlayerWeaponAvailable()` + `launchShot('player')` (один раз за ход); вне хода
    игрока — «ВРЕМЯ —», полоса скрыта; в паузе таймер не тикает;
  - «призрак» прошлого выстрела: `lastPlayerShot { angle, power }` (сброс в `resetState()`,
    запись в `launchShot('player')` после валидации до `beginProjectile()` — для баллистики,
    хитскана и автовыстрела); в `PLAYER_CONTROL` игрока в `trajectoryGraphics` рисуется
    пунктирная полупрозрачная линия прошлого угла от пивота башни, в `powerGhostGraphics`
    рядом с «СИЛА» — шкала силы с заполнением текущей силы и вертикальной риской прошлой;
    очищается при выстреле, смене хода, паузе, меню, рестарте и в `endBattle`;
  - HUD: таймер справа под HP-баром врага, кнопка «ПАУЗА» под таймером (клик только в
    `playing` и не в `BATTLE_END`, `handlePointerAim` игнорирует клик по ней), обновлена
    нижняя подсказка (`ESC — пауза`); `updateHud`/`updateWindHud`/`updateFuelHud` без
    изменений;
  - очистка/рестарт: `onShutdown` снимает слушатели `pointerdown`/`pointermove`/`pointerup`/
    `pointerupoutside`/`once`-жест/`BLUR`, инвалидирует токен загрузки настроек, отменяет
    `cancelBotTurn()`, сбрасывает `time.paused`/`tweens.resumeAll()`, вызывает
    `time.removeAllEvents()`/`tweens.killAll()`, чистит графику «призрака» и освобождает
    текстуру рельефа; `resetState()` сбрасывает режим/паузу/таймер/призрак/подавление прицела;
  - совместимость: кампания 4 уровня, фаза 2, ИИ, оружие/ветер/топливо/RETREAT/бочки/ящики/
    утилиты/физика/рельеф/HUD/результат и все прежние события и их параметры сохранены;
    новых имён событий нет (`battle_restart` используется в паузе «Заново» и на результате);
    `configs/*`, `core/*` (кроме нового `settings.ts`) и их тесты не менялись.
- Обновлены `docs/ARCHITECTURE.md` (финальная схема «как есть» среза 9), `README.md`;
  создан `docs/PERFORMANCE_NOTES.md`. `docs/PROJECT_PLAN.md`, `docs/DECISIONS.md` и ГДД не
  переписывались.

**Проверки:** `npm run test` — 8 наборов, 103 теста (14 новых в `settings.test.mjs`, 89
старых зелёные); `npm run typecheck` — без ошибок; `npm run build` — успешно. Бандл
`dist/assets/index-*.js` среза 9: 1440.97 → 1459.87 kB raw (gzip 379.52 → 384.67 kB,
+5.15 kB gzip, новых ассетов нет). Smoke в headless Chrome 159 (CDP,
dev-сервер, временный хук `window.__TOPTANKS_GAME` удалён, 57/57 проверок): старт → меню
(`TOPTANKS`, «ИГРАТЬ»/«НАСТРОЙКИ», `showMenu=true`, `TURN_START`, нет `level_start`/
`battle_start`/`turn_start`, «ОГОНЬ!» выключен); настройки из меню: 3 тумблера
переключаются, подписи/подсветка меняются, сохраняются в `toptanks.settings.v1`
(`{"music":false,"sound":false,"shake":false}`), выкл. музыки очищает интервал, после
перезагрузки страницы настройки загружаются из localStorage и отображаются, снова меню без
боя; вкл. музыки создаёт один новый `AudioContext` и один интервал (в dev +1 служебный
интервал Vite, +1 `AudioContext` Phaser); `Enter` в меню → бой уровня 1 (`level_start`,
`battle_start`, `turn_start`, `PLAYER_CONTROL`, «ВАШ ХОД», таймер «ВРЕМЯ 30», тикает
30→29 за ~1.2 с, `refreshMs=150`); `Esc`/кнопка «ПАУЗА» → `mode=paused`, `time.paused=true`,
`tweens.paused=true`, остаток таймера/угол/позиция/состояние хода не меняются за 1.1 с,
ввод `Q`/`ArrowLeft`/`Пробел` игнорируется; кнопка «ПАУЗА» не меняет прицел; пауза →
«Настройки» (время на паузе) → «Назад» → «Продолжить» (таймер продолжает с того же места,
прицел не меняется); тряска выкл. → `spawnExplosion` не запускает `camera.shake`, вкл. →
запускает; прицел клавишами, выстрел `Пробел`: `lastPlayerShot` записан, призрак/шкала
очищены, таймер «ВРЕМЯ —», `shot_player`/`shot_fired`; на 3-м ходу игрока таймер снова
«ВРЕМЯ 30», призрак (линия + риска силы) отрисован, пауза очищает графику и сохраняет
`lastPlayerShot`, после продолжения призрак возвращается; ускоренный остаток таймера 500 мс →
автовыстрел (ровно 1 `shot_player`, `PROJECTILE_SIM`/`RETREAT`, «ВРЕМЯ —», `lastPlayerShot`
обновлён), на 5-м ходу призрак снова есть; пауза → «Заново»: `battle_restart`+
`level_start`+`battle_start`+`turn_start`, уровень 1 с начала, HP 100/100, таймер 30,
призрак сброшен, `time.paused=false`/`tweens.paused=false`, `AudioContext`/интервал не
размножились; победа (симуляция) → «УРОВЕНЬ ПРОЙДЕН!»/`ДАЛЬШЕ (R)`, `Esc` на результате не
открывает паузу, `R` → уровень 2 сразу без меню (`showMenu=false`, `wins=1`); прогресс
(level 3, wins 3, фаза 2) → пауза → «Выход» → меню с прогрессом (`УРОВЕНЬ 3/4 · ВЕТРЕНЫЕ
ПЛАТО · ФАЗА 2`, цвет `#b23a1f`, «НАЧАТЬ ЗАНОВО» видна, настройки ниже), `battle_restart`/
`battle_start` не отправляются, `time.paused=false`; «ИГРАТЬ» из меню запускает `level_3`
заново, прицел 50°/50; «Выход» → меню → «НАЧАТЬ ЗАНОВО» → сброс на `level_1`/фазу 1 сразу в
бой; 10 рестартов через паузу → «Заново»: без ошибок/залипшей паузы, слушатели
`input.pointerdown` (2) и `game.events.blur` (4) не растут, активных интервалов 2 (Vite +
AudioService), `AudioContext` 2 (Phaser + AudioService), текстура/дети/твины/таймеры
сброшены; скрытые оверлеи неактивны; консоль без ошибок/исключений. Production-замеры на
preview-сборке (headless Chrome, CDP, без хука): загрузка локально DOMContentLoaded 138 мс /
load 151 мс / FCP 192 мс / готовность canvas ~258 мс; FPS меню 60.0 (мин 59.5), боя 60.0
(мин 59.5), JS-время шага ~1.4–1.5 мс задача / ~1.1–1.3 мс скрипт на кадр; память (после
`HeapProfiler.collectGarbage`) меню 16.4 MB → бой 15.5 MB → после 10 рестартов 16.0 MB;
`planBotShot` на реальной `TerrainMask` с 3 бочками и 2 ящиками: первый вызов 2.07 мс,
медиана 0.036 мс, p95 0.685 мс, максимум 0.775 мс (бюджет ≤ 5 мс); размер 2D-маски
240×160×1 = 38 400 байт. Dev-сервер, preview-сервер и headless Chrome остановлены.

**Что не менялось / не входит:** баланс/seed-значения оружия/бочек/ящиков/ИИ, HP 100,
физика/рельеф/автомат хода, `configs/*`, `core/ballistics.ts`, `core/turnState.ts`,
`core/terrainMask.ts`, `core/weapons.ts`, `core/damage.ts`, `core/crates.ts`,
`core/bot.ts`, `core/events.ts`, `AnalyticsService`, `TerrainRenderer`; срезом 9 не менялись
также `config.ts`, `index.html`, `style.css`. Не добавлялись: Sudden Death/подъём кислоты/предупреждение, мины,
огонь от бочек, боссы/1v2/1v3, разные геометрии карт, сохранение кампании между
перезагрузками страницы, VK Bridge/Метрика/платежи, мета-экраны, реальные аудиофайлы/ассеты,
новые зависимости и новые имена событий.

## Подготовка к ДЗ №2 — срез 8: ИИ, фаза 2 и 4 уровня

**Что сделано:**

- `src/game/core/bot.ts` — чистая детерминированная логика ИИ без Phaser/DOM/таймеров
  (импорты констант с `.ts`, случайность передаётся `random`; не мутирует рельеф/бочки/ящики):
  - фаза и профиль: `getAiPhase(wins)` (фаза 2 при `wins >= AI_PHASE.winsForPhaseTwo = 3`,
    отрицательные/NaN → 1), `getPhaseProfile(profile, phase)` (в фазе 2 только
    `accuracyError *= 0.65`, копия без мутации), `getPhaseDamageMultiplier(phase)` (1 / 1.3);
  - ошибка и пристрелка: `getAimErrorScale(profile, missStreak)` →
    `(1 - aimCorrectionRate) ^ min(max(0, missStreak), AI_ERROR.maxMissStreak)` (0→1, 1→0.5,
    2→0.25, cap 4, защита от NaN/отрицательных); `applyAimError(bestAngle, bestPower, profile,
    missStreak, { weapon, random })` — амплитуды `AI_ERROR.maxAngleErrorDeg (20) * accuracy *
    scale` и `AI_ERROR.maxPowerError (18) * accuracy * scale`, шум `(random()*2-1)*амплитуда`,
    округление до целых, clamp угла (hitscan `AIM.minAngleHitscan..AIM.maxAngle`, остальные
    `AI.minAngle..AI.maxAngle`) и силы `AI.minPower..AI.maxPower`, при нулевой ошибке random
    не вызывается; `AimCorrectionState`, `createAimCorrectionState`, `updateAimCorrection`
    (попадание → 0, промах → +1 до cap, смена позиции > `AI_ERROR.positionResetDistance = 6`
    сбрасывает базу в 0, вход не мутируется), `getEffectiveMissStreak(state, currentX)`
    (0 при смене позиции);
  - выбор оружия: `chooseBotWeapon(profile, weapons, ammo, ownTurn)` по
    `AI.weaponPreferences` (sniper `shotgun→bazooka→grenade`, demolitionist
    `bazooka→grenade→shotgun`, loot_hunter `bazooka→shotgun→grenade`, aggressor
    `shotgun→bazooka→grenade`) через `canUseWeapon`, fallback — первое доступное из списка,
    пустой список → `undefined`;
  - движение: `planBotMove(params)` → `{ targetX, distance, reason }` по архетипу
    (loot_hunter идёт к ближайшему живому приземлённому ящику в пределах топлива и
    останавливается внутри радиуса подбора; sniper ищет выше и дальше от игрока в пределах
    топлива с порогом выигрыша; aggressor сближается, не подходя ближе
    `AI_BEHAVIOR.aggressorStopDistance`; demolitionist остаётся) с границами карты,
    топливом `MOVEMENT.maxFuel / MOVEMENT.fuelPerPixel`, проверкой `airborne` и без мутации;
  - выстрел: `getBotMuzzlePoint(side, tankX, tankY, angleDeg)` (совпадает с `getMuzzle` сцены:
    пивот `rootY - TANK.turretPivotY`, длина `TANK.barrelLength + TANK.barrelTipOffset (4)`,
    поворот `-angle` у игрока и `PI + angle` у врага); `planBotShot(params)` — перебор сетки
    `AI.angleStep=3`/`AI.powerStep=5` (≈21×16; для хитскана углы от `AIM.minAngleHitscan`
    шагом 3 и фиксированная сила) с ранним выходом при попадании и переиспользуемыми
    объектами симуляции: баллистика (ветер по `affectedByWind`, гравитация владельца, взрыв о
    танк/бочку/ящик/рельеф/край), граната (`reflectVelocity` с
    `WEAPON_FX.grenadeRestitution` и таймер `fuseTime`), хитскан (`getSpreadAngles`, шаг
    `WEAPON_FX.hitscanStep`, остановка на танке/бочке/ящике/рельефе/краю); выбор цели — танк
    игрока (вес `aggressionWeight`) или живая бочка в радиусе поражения игрока (вес
    `hazardTargetWeight`, урон по профилю `BARREL`), при отсутствии попаданий — ближайшая
    точка падения; к лучшему плану применяется `applyAimError`; результат
    `{ angle, power, baseAngle, basePower, targetKind, targetX, targetY, targetBarrelIndex,
    impactX, impactY, expectedScore, expectedDamage, errorScale, angleError, powerError }`.
- `src/game/core/bot.test.mjs` — 17 unit-тестов на встроенном `node --test` (без
  зависимостей): фаза/профиль/множитель урона; шкала ошибки; `applyAimError` (нулевая ошибка,
  границы амплитуд, детерминизм, clamp hitscan/баллистики, округление, пристрелка/фаза 2);
  `updateAimCorrection`/`getEffectiveMissStreak` (серия, cap, сброс по позиции/границе,
  попадание, без мутации); `chooseBotWeapon` (предпочтения, боезапас, Turn Delay, fallback,
  пустой список); `getBotMuzzlePoint`; `planBotShot` (базука на реальной `TerrainMask`, ветер,
  граната под навесом против баллистики без отскока, хитскан с отрицательным углом, выбор
  цели подрывником/снайпером, ошибка/фаза 2/пристрелка, отсутствие мутации, время);
  `planBotMove` (все архетипы, границы/топливо, воздух, отсутствие мутации). В `package.json`
  script `test` добавлен седьмой набор; всего 89 тестов (72 старых зелёные).
- `src/game/constants.ts` — `AI_PHASE` (`winsForPhaseTwo: 3`, `phaseTwoAccuracyErrorScale:
  0.65`, `phaseTwoDamageMultiplier: 1.3`), `AI_ERROR` (`maxAngleErrorDeg: 20`,
  `maxPowerError: 18`, `maxMissStreak: 4`, `positionResetDistance: 6`), обновлённый `AI`
  (тайминги читаемой цепочки `thinkMs: 650`, `weaponShowMs: 600`, `aimTurnMs: 520`,
  `powerChargeMs: 560`, `moveEpsilon: 2`, сетка 15..75/25..100 шаг 3/5, `weaponPreferences`;
  старые `accuracy`/`turnDelayMs`/`shotDelayMs` удалены), `AI_BEHAVIOR` (шаг/предел симуляции
  `simStepSec: 0.04`, `simMaxSteps: 140`, `hitscanPower: 50`, сканирование позиций и веса
  sniper, `aggressorStopDistance: 130`, `lootStopOffset`, `defaultMoveDistance`),
  `BOT_FX` (бейдж 128×30 на высоте 112, шкала 104×26 на высоте 78, depth 12), `TANK.
  barrelTipOffset: 4`, цвета `botBadge`, `botPower`, `botPowerBack`.
- `src/game/GameScene.ts`:
  - кампания в памяти сцены `campaign = { levelIndex, wins }` (переживает `scene.restart()`,
    не сбрасывается в `resetState()`): `create()` берёт `LEVELS[levelIndex]`, профиль
    `getBotProfile(level.botProfiles[0]) ?? sniper`, фазу `getAiPhase(wins)`, эффективный
    профиль `getPhaseProfile`, множитель урона `getPhaseDamageMultiplier`; механики уровня
    `enabledMechanics`: без `wind` ветер всегда 0 (HUD `ВЕТЕР 0`), без `barrels` бочки не
    создаются, без `crates` `spawnCrateIfDue()` не спавнит, без `knockback` `applyKnockback`
    не отбрасывает (урон/кратер остаются); `fall_damage`/утилиты не гейтятся; `mapType` пока
    не влияет на рельеф;
  - HUD: строка `УРОВЕНЬ N/4 · НАЗВАНИЕ · ФАЗА N` по центру (x=480, y=40, 13px bold,
    `#12303a`, в фазе 2 — `#b23a1f`);
  - читаемая цепочка ИИ (`botTurn` в `update`, без `setTimeout`-логики): пауза
    `AI.thinkMs` (`ПРОТИВНИК ДУМАЕТ…`, ожидание приземления, если враг в воздухе) → один раз
    выбор оружия `chooseBotWeapon` по `enemyAmmo`/`getOwnTurnNumber` и план движения
    `planBotMove`, бейдж оружия над танком (depth 12) и статус `ПРОТИВНИК: <ОРУЖИЕ>` на
    `AI.weaponShowMs` → плавное движение по рельефу со скоростью `MOVEMENT.speed` к
    запланированной X (`ПРОТИВНИК ПЕРЕДВИГАЕТСЯ…`, не дальше плана/топлива, не в воздухе) →
    один раз `planBotShot` с эффективной гравитацией врага (`low_gravity`), ветром,
    фактическим дулом, танком и бочками/ящиками, `applyAimError` с `getEffectiveMissStreak`
    и событие `bot_aim_corrected` при пристрелке → плавный поворот ствола за `AI.aimTurnMs`
    (`ПРОТИВНИК ЦЕЛИТСЯ…`, интерполяция `enemyAngle`/`turret.rotation`) → шкала силы
    `СИЛА N` + полоса за `AI.powerChargeMs` (`ПРОТИВНИК НАБИРАЕТ СИЛУ…`) → уничтожение
    бейджа/шкалы и `launchShot('enemy')`; при активной утилите `laser_sight` врага во время
    прицела/набора силы рисуется его лазерная линия; отмена/очистка в `resetState`/
    `endBattle`/`onShutdown`/`finishTurn`;
  - оружие и боезапас ИИ: `enemyAmmo = createWeaponAmmo(WEAPONS)` в `resetState`,
    `enemyWeapon` из `chooseBotWeapon` (по умолчанию базука), списание заряда врага один раз
    за атаку в `launchShot`; работают базука/граната/дробовик (хитскан `resolveHitscan` для
    `owner: 'enemy'`), события `shot_enemy`/`shot_fired` с `weapon_id`, запас `-1` не
    меняется;
  - пристрелка: `botAim` сбрасывается в `resetState`; перед выстрелом врага
    запоминаются `botPlayerHpBeforeShot` и `botFiredThisTurn`; в `finishTurn()` для хода
    врага `hit = playerHp < botPlayerHpBeforeShot` и `updateAimCorrection(botAim, enemyTank.x,
    hit)`; при планировании после движения — `getEffectiveMissStreak(botAim, enemyTank.x)`,
    событие `bot_aim_corrected` `{ level_id, miss_streak, error_scale }` только при реальном
    сокращении ошибки;
  - фаза 2 и урон ИИ: `enemyDamageMultiplier = getPhaseDamageMultiplier(phase)` (1 / 1.3) в
    `applyDamage` для `owner: 'enemy'` вместе с `damage_x2` врага (×2), прямое 45 → 59;
    в фазе 2 эффективная ошибка ×0.65 (sniper 0.12→0.078, demolitionist 0.2→0.13);
  - ящики и утилиты обеих сторон: `canPickupCrate(crate, side)`/`pickupCrate(crate, side)` в
    `updateCrates` для `player` и `enemy` (приземлённый живой ящик, танк не в воздухе, не
    мёртв); для врага `medkit` лечит `enemyHp` до 100, `weapon` добавляет заряды в
    `enemyAmmo` (кроме `-1`), `utility` — в `enemyUtilities` с тем же `getUtilityExpiry`/
    `addUtility`; `crate_picked` с `side: 'player' | 'enemy'`; эффекты утилит врага:
    `damage_x2` в `applyDamage`, `low_gravity` в `updateProjectile` и планировании
    `planBotShot`, `laser_sight` — лазер в фазе прицела/силы; истечение утилит обеих сторон
    в `finishTurn()` по `endedTurnNumber`; HUD `УТИЛИТЫ:` показывает только игрока;
  - результат и кампания: победа `campaign.wins += 1` один раз; при наличии следующего
    уровня — `УРОВЕНЬ ПРОЙДЕН!`, подзаголовок со следующим уровнем (при переходе 3→4 —
    ` · ФАЗА 2`), кнопка `ДАЛЬШЕ (R)`; после 4-го — `КАМПАНИЯ ПРОЙДЕНА!` и `ЗАНОВО (R)` со
    сбросом кампании на уровень 1/фазу 1; поражение — `ПОРАЖЕНИЕ`/`ПОВТОРИТЬ (R)` тем же
    уровнем без изменения `wins`; R и кнопка вызывают `continueFromResult()` →
    `scene.restart()`;
  - аналитика (только имена из `core/events.ts`): `level_start` `{ level_id, index, phase,
    bot_profile }`, `level_win`/`level_fail`, `bot_aim_corrected` `{ level_id, miss_streak,
    error_scale }`; в `battle_start`/`battle_end` добавлены `level_id`/`phase`, в
    `turn_start` — `level_id`/`phase` (прежние поля сохранены); `battle_restart` при
    перезапуске с экрана результата; старые события (`shot_player`, `shot_enemy`,
    `shot_fired`, `weapon_selected`, `projectile_hit`, `hit_tank`, `crate_*`,
    `barrel_exploded`, `unit_knocked`, `fall_damage`, `ring_out`) сохранены.
- Обновлены `docs/ARCHITECTURE.md` и `README.md`.

**Проверки:** `npm run test` — 7 наборов, 89 тестов (17 новых в `bot.test.mjs`, все проходят,
~0.23 с); `npm run typecheck` — без ошибок; `npm run build` — успешно; бандл
`dist/assets/index-*.js`: 1419.97 → 1440.97 kB (gzip 373.19 → 379.52 kB, +6.33 kB). Замер
`planBotShot` на реальной `TerrainMask` с 3 бочками и 2 ящиками: первый вызов 0.21–1.78 мс,
медиана 0.015–0.16 мс, p95 ≤ 0.19 мс, максимум 0.83 мс (бюджет ≤ 5 мс). Smoke в headless
Chrome (CDP, dev-сервер, временный отладочный хук удалён, 55/55 проверок): старт уровня 1
(`УРОВЕНЬ 1/4 · ПЕРВЫЕ ДЮНЫ · ФАЗА 1`, ветер 0, нет бочек/ящиков, `level_start`/`battle_start`);
читаемая цепочка врага на уровне 1 (sniper → дробовик: `ПРОТИВНИК ДУМАЕТ…` ~650 мс → бейдж
`ПРОТИВНИК: ДРОБОВИК` → `ПРОТИВНИК ЦЕЛИТСЯ…` с плавными углами → `ПРОТИВНИК НАБИРАЕТ СИЛУ…`
со шкалой `СИЛА N` → выстрел, цепочка ~2.4 с, бейдж/шкала убраны, `shot_fired`/`shot_enemy`
`weapon_id: 'shotgun'`, заряд 2→1); пристрелка: попадание сбрасывает `missStreak` в 0, отъезд
за холм (Q в отступлении) → промах дробовиком (заряд 1→0, `missStreak: 1`), на следующем ходу
`bot_aim_corrected { miss_streak: 1, error_scale: 0.5 }` и стрельба базукой; смена позиции
врага (+10 px до планирования) сбрасывает пристрелку (события нет, серия с нуля); победа на
уровне 1 → `УРОВЕНЬ ПРОЙДЕН!`/`ДАЛЬШЕ (R)` → R открывает «Сухое ущелье» (`wins=1`, фаза 1,
ветер 0, без бочек/ящиков); победа на уровне 2 → уровень 3 «Ветреные плато» (`loot_hunter`,
ветер −9, 3 бочки, ящик): `loot_hunter` движется 810→778 к ящику и подбирает его
(`crate_picked side: 'enemy'`, оружейный ящик → `enemyAmmo.shotgun` 2→4), стреляет базукой;
победа на уровне 3 → подзаголовок «Бочки у обрыва» · ФАЗА 2 → уровень 4: `ФАЗА 2` цветом
`#b23a1f`, `level_start`/`battle_start`/`turn_start` с `phase: 2`, ошибка прицела 0.2→0.13,
урон ×1.3 (прямое 45→59 в `hit_tank`, игрок→враг 45), demolitionist стоит и стреляет базукой;
победа на уровне 4 → `КАМПАНИЯ ПРОЙДЕНА!`/`ЗАНОВО (R)` → сброс на уровень 1 фазу 1;
поражение → `ПОРАЖЕНИЕ`/`ПОВТОРИТЬ (R)` → тот же уровень 1, `wins` не изменился; 5 рестартов
с экрана результата — консоль без ошибок/исключений, бейдж/шкала/цепочка очищены. Dev-сервер
и Chrome остановлены.

**Что не менялось / не входит:** баланс/seed-значения оружия, HP 100, бочки/ящики (кроме
обобщения подбора на обе стороны), физика отбрасывания/падения/ring-out, рельеф/рендер,
автомат хода, старые события и их параметры; `core/ballistics.ts`, `core/turnState.ts`,
`core/terrainMask.ts`, `core/weapons.ts`, `core/damage.ts`, `core/crates.ts`, `core/events.ts`,
`AnalyticsService`, `PlatformAdapter`, `config.ts`, `style.css`, `index.html`, `configs/*`
не менялись (`bot.ts` лишь импортирует конфиги/модули). Не добавлялись: Sudden Death/подъём
кислоты, мины, огонь от бочек, боссы/1v2/1v3, разные геометрии карт по `mapType` (все 4
уровня используют текущий рельеф), сохранение прогресса кампании между перезагрузками
страницы (кампания в памяти сцены), пауза/настройки/звук, мета-прогрессия, новые оружия и
утилиты; новых зависимостей, ассетов и имён событий нет.

## Подготовка к ДЗ №2 — срез 7: ящики и утилиты

**Что сделано:**

- `src/game/core/crates.ts` — чистая детерминированная логика без Phaser/DOM/таймеров
  (обычные объекты/интерфейсы/строковые union-типы, импорт `constants.ts` с `.ts` для Node 24):
  - типы `CrateKind = 'medkit' | 'weapon' | 'utility'`, `UtilityId = 'damage_x2' | 'laser_sight' |
    'low_gravity'`, `WeaponReward { weaponId, ammo }`, `ActiveUtility { id, expiresAfterTurn }`,
    `CrateTarget { x, y, radius, alive, landed }`, `FallingCrate { x, y, landed }`;
    `CRATE_KINDS = ['medkit', 'weapon', 'utility']`;
  - `shouldSpawnCrate(turnNumber, activeCount)` — ходы `firstSpawnTurn + k * spawnIntervalTurns`
    (1, 3, 5, …), если активных меньше `CRATE.maxActive` (2); ходы ≤ 0/NaN и `activeCount >=
    maxActive` → `false`;
  - `pickCrateKind(random)` — взвешенный выбор по `CRATE.kindWeights` в порядке `CRATE_KINDS`
    (0 → medkit, 0.999 → utility, границы 1/3 и 2/3 при весах 1/1/1, clamp random);
    `pickCrateSpawnX(random)` — X в `CRATE.spawnMinX..spawnMaxX` (120…840);
    `pickUtility(random)` — `UtilityId` из `CRATE.utilityIds`; `pickWeaponReward(rewards,
    random)` — детерминированный выбор с возвратом копии `{ weaponId, ammo }`, пустой список
    бросает понятную `Error`;
  - `stepFallingCrate(crate, dt, wind, surfaceY)` — мутирует переданный объект: только для
    `!landed` и `dt > 0`, `x += wind * CRATE.windDriftPerWind * dt` с clamp по
    `CRATE.minX..maxX` (70…890), `y += CRATE.fallSpeed * dt`; при `y + CRATE.height / 2 >=
    surfaceY` — `y = surfaceY - CRATE.height / 2`, `landed = true`; после приземления и при
    dt ≤ 0/NaN ничего не меняет;
  - `isCratePicked(crate, tankCenterX, tankCenterY)` — `alive && landed && расстояние <=
    CRATE.pickupRadius` (36); `findCrateAt(crates, x, y)` — первый живой ящик в круге радиуса;
    `findCratesInBlast` и `collectCrateChain(crates, x, y, blastRadius, crateBlastRadius)` —
    BFS-цепочка без повторов/циклов (Set), мёртвые пропускаются, вход не мутируется;
  - `applyMedkit(hp, maxHp, heal)` — `min(maxHp, max(0, hp) + max(0, heal))` (не выше maxHp, не
    ниже 0, отрицательный/NaN heal не лечит); `getUtilityExpiry(turnNumber, activeSide, owner)`
    — `activeSide === owner ? turnNumber + 2 : turnNumber + 1`;
  - `addUtility(utilities, id, expiresAfterTurn)` — новый массив без мутации входа, продление
    до максимума без дублей; `isUtilityActive`, `expireUtilities(utilities, turnNumber)` (новый
    массив без записей с `expiresAfterTurn <= turnNumber`); `getUtilityDamageMultiplier`
    (`CRATE.utilities.damageX2Multiplier` при активной `damage_x2`, иначе 1);
    `getEffectiveGravity` (`baseGravity * CRATE.utilities.lowGravityScale` при активной
    `low_gravity`, иначе `baseGravity`).
- `src/game/core/crates.test.mjs` — 18 unit-тестов на встроенном `node --test` (без
  зависимостей, ~0.13 с): расписание 1/3/5 и лимит maxActive/границы; выбор типа по весам
  (0 → первый, 0.999 → последний, границы 1/3 и 2/3, clamp random, детерминированность);
  `pickCrateSpawnX`; `pickUtility`; `pickWeaponReward` (копия, пустой список → ошибка);
  падение под ветром +10/−10/0 и мутация объекта; clamp краёв; приземление точно на
  `surfaceY - height/2` и `landed = true`, неизменность после приземления; dt 0/отрицательный/
  NaN; подбор только `landed && alive` и граница `pickupRadius`; аптечка (лечение, потолок,
  heal ≤ 0/NaN, hp ≤ 0); expiry в свой ход/ход противника; добавление/продление/активность/
  истечение; множитель урона и гравитация; `findCrateAt`, `findCratesInBlast`,
  `collectCrateChain` (радиус, живые/мёртвые, цикл, линейная цепочка, вход не мутируется);
  согласованность конфига `CRATE`. В `package.json` script `test` добавлен шестой набор; всего
  72 теста (54 старых зелёные).
- `src/game/constants.ts` — добавлены цвета ящиков/парашюта/символов/лазера в `COLORS`
  (`crateBody`, `crateDark`, `crateBand`, `crateCanopy`, `crateCanopyLight`, `crateRope`,
  `crateMedkit`, `crateWeapon`, `crateUtility`, `crateSymbol`, `laserSight`); `CRATE` (`radius:
  16`, `width/height: 28`, `spawnY: -30`, `fallSpeed: 70`, `windDriftPerWind: 4.5`, `minX: 70`,
  `maxX: 890`, `spawnMinX: 120`, `spawnMaxX: 840`, `pickupRadius: 36`, `firstSpawnTurn: 1`,
  `spawnIntervalTurns: 2`, `maxActive: 2`, `kindWeights: { medkit: 1, weapon: 1, utility: 1 }`,
  `medkitHeal: 25`, `weaponRewards: [{ weaponId: 'shotgun', ammo: 2 }]`, `utilityIds:
  ['damage_x2', 'laser_sight', 'low_gravity']`, `utilities: { damageX2Multiplier: 2,
  lowGravityScale: 0.5 }`, профиль взрыва `blastRadius: 64`, `damage: 25`, `splashMaxDamage: 20`,
  `splashMinDamage: 5`, `craterRadius: 30`, `knockbackForce: 200`); `CRATE_FX` (только view:
  depth 2, купол/стропы, толщина/альфа лазера, тайминг всплывающего текста подбора) и
  `CRATE_TEXT_COLORS`. Прежние константы и seed-значения оружия/бочек/физики не менялись.
- `src/game/GameScene.ts`:
  - состояние: `crates: CrateView[]` (`kind`, `utilityId`, `weaponReward`, `x`, `y`, `radius`,
    `alive`, `landed`, `root`, `canopy`) и `playerUtilities: ActiveUtility[]`; сброс в
    `resetState()` (рестарт полностью очищает ящики/утилиты, HUD утилит пуст);
  - спавн/парашют: в `beginTurn()` (`TURN_START`, после ветра и `turn_start`) вызывается
    `spawnCrateIfDue()` — при `shouldSpawnCrate(turnNumber, activeCount)` выбираются тип,
    награда/утилита и X, процедурный ящик (`createCrateView`: корпус, полосы, цветной круг с
    символом типа, купол со стропами; depth 2) стартует в `(x, CRATE.spawnY)` с `landed:
    false`; событие `crate_spawned` `{ kind, turn, x, wind }`; в `BATTLE_END` не спавнится;
  - падение/подбор: `updateCrates(dt)` каждый кадр кроме `BATTLE_END` — для падающего ящика
    `stepFallingCrate(crate, dt, wind, terrain.surfaceYAt(crate.x))` + синхронизация `root`,
    при приземлении `canopy.setVisible(false)`; затем для живого приземлённого ящика проверка
    подбора танком игрока (`playerHp > 0`, не `airborne`, `isCratePicked(crate,
    playerCenter.x, playerCenter.y)` — работает в `PLAYER_CONTROL` и `RETREAT`, включая кадр
    приземления); `syncCrates()` в `applyCrater` после `syncBarrels` садит приземлённые живые
    ящики на новую поверхность (падающие не трогает);
  - `pickupCrate`: `alive = false`, `root.destroy()`, всплывающий текст `spawnPickupText`
    (tween + `destroy` по завершении); `medkit` — `applyMedkit(playerHp, TANK.maxHp,
    CRATE.medkitHeal)`, `updateHud()`, текст `+N`, `crate_picked` `{ kind: 'medkit', side:
    'player', heal: фактически вылечено }`; `weapon` — добавление `weaponReward.ammo` в
    `playerAmmo[weaponId]` (при 0 оружие снова доступно; `-1` не меняется),
    `ensurePlayerWeaponAvailable()` (не переключает, если выбранное оружие доступно),
    `updateWeaponHud()`, текст `ДРОБОВИК +2`, `crate_picked` `{ kind: 'weapon', side: 'player',
    weapon_id, ammo }`; `utility` — `getUtilityExpiry(turnNumber, activeSide, 'player')`,
    `addUtility`, `updateUtilityHud()`, текст с названием, `crate_picked` `{ kind: 'utility',
    side: 'player', utility_id, expiresAfterTurn }`;
  - расстрел и цепочки: прямое попадание снаряда в живой ящик (`findCrateAt` после проверки
    танка и бочек, до границ/таймера/рельефа) — `resolveCrateProjectileHit`: остановка
    снаряда, `beginRetreat()`, `destroyCrate`, `projectile_hit` с `direct: false`, HUD/статус
    отступления/`scheduleRetreatEnd()`; `traceHitscanRay` возвращает `HitscanHit.crate` (живой
    ящик проверяется после танка и бочки, до рельефа), `resolveHitscan` уничтожает ящик со
    взрывом и `projectile_hit` `direct: false`; `destroyCrate(crate, owner)` помечает
    `alive = false`, убирает визуал, вызывает `resolveBlast(CRATE, crate.x, crate.y, owner,
    false, 'crate')` (урон/сплэш, `unit_knocked` с `source: 'crate'`, кратер 30 с
    `syncCrates`), отправляет `crate_destroyed` `{ kind, x, y, owner }` и
    `triggerHazardChains(crate.x, crate.y, CRATE.blastRadius, owner)`; `triggerBarrelChain` и
    `triggerCrateChain` используют чистые `collectBarrelChain`/`collectCrateChain`, взрыв бочки
    задевает бочки и ящики в `BARREL.blastRadius`, взрыв ящика — бочки и ящики в
    `CRATE.blastRadius`; `resolveExplosion`/`resolveHitscan` после взрыва оружия вызывают обе
    цепочки; `alive = false` до взрыва и цепочек исключает повторы событий и зацикливание
    (каждая бочка/ящик взрываются ровно один раз);
  - утилиты игрока: `damage_x2` — в `applyDamage` базовый direct/splash-урон для `owner ===
    'player'` умножается на `getUtilityDamageMultiplier(playerUtilities, turnNumber)` с
    `Math.round` (урон врага через `enemyDamageMultiplier` сохранён; урон от падения не
    умножается; взрывы бочек/ящиков с `owner: 'player'` тоже ×2); `low_gravity` — в
    `updateProjectile` гравитация снарядов игрока `getEffectiveGravity(PROJECTILE.gravity,
    playerUtilities, turnNumber)`, для врага — `PROJECTILE.gravity`, в `drawTrajectory`
    предпросмотр игрока использует ту же эффективную гравитацию (`simulateEnemyShot` не
    менялся; супер-прыжки не реализованы — прыжка ещё нет); `laser_sight` — при активной
    утилите и `isPlayerControl()` в `trajectoryGraphics` рисуется `drawLaserSight`: для
    дробовика точные лучи разброса (`getSpreadAngles` + `traceHitscanRay` на каждый луч), для
    остальных оружий — одна прямая вдоль ствола до первой преграды (танк/бочка/ящик/рельеф)
    или до края экрана; цвет `COLORS.laserSight`, толщина/альфа из `CRATE_FX`; очищается
    `launchShot`/`beginTurn`/`endBattle`, в `RETREAT`/`BATTLE_END` не остаётся;
  - истечение и HUD: `finishTurn()` запоминает номер завершающегося хода, вызывает
    `expireUtilities(playerUtilities, endedTurnNumber)` и `updateUtilityHud()`; утилита из
    своего хода (включая RETREAT после выстрела) действует на текущий и следующий ход игрока,
    из хода противника — до конца ближайшего своего; `utilityText` (x=24, y=66, 14px,
    `#12303a`) показывает `УТИЛИТЫ: ×2 УРОН · ЛАЗЕР · НИЗКАЯ ГРАВ.` или пустую строку,
    обновляется в `create()`, `beginTurn()`, при подборе и истечении;
  - только зарегистрированные события `crate_spawned`, `crate_picked`, `crate_destroyed`;
    новых имён нет.
- Обновлены `docs/ARCHITECTURE.md` и `README.md`.

**Проверки:** `npm run test` — 6 наборов, 72 теста (18 новых в `crates.test.mjs`, все
проходят, ~0.2 с); `npm run typecheck` — без ошибок; `npm run build` — успешно; бандл
`dist/assets/index-*.js`: 1410.01 → 1419.97 kB (gzip 370.34 → 373.19 kB, +2.85 kB). Smoke в
headless Chrome (CDP, dev-сервер, временный отладочный хук удалён): на старте 1-го хода
спавнится ящик с куполом (`crate_spawned`), сносится ветром в сторону знака ветра, падает
~70 px/с, приземляется точно на `surfaceY - 14` с скрытием купола; подбор аптечки наездом
(`E`, топливо расходуется) — HP 60→85 (`heal: 25`), при HP 90 — 100 (`heal: 10`); оружейный
ящик — дробовик 0→2, карточка HUD `2`, выбор остался на базуке, `crate_picked` `weapon_id:
'shotgun'`; `damage_x2`: срок `expiresAfterTurn: 3` на ходу 1, HUD «УТИЛИТЫ: ×2 УРОН»,
прямое попадание базуки 45→90 (HP врага 100→10, `hit_tank` `damage: 90`); `low_gravity` +
`laser_sight`: предпросмотр совпал с гравитацией 260 (не 520), фактическая гравитация снаряда
по Δvy/Δt ≈ 256, HUD «УТИЛИТЫ: НИЗКАЯ ГРАВ. · ЛАЗЕР», лазер базуки — линия от дула к цели,
дробовика — 2 точных луча разброса; выстрел дробовика по ящику на x=520 — `crate_destroyed` +
`projectile_hit` (`direct: false`), кратер (surfaceY 480→496), заряд 2→1, лазер исчез в
RETREAT (`commandBuffer` 0); прямое попадание базуки в ящик у врага (x=760) — сплэш 8
(HP 100→92), `unit_knocked` (`source: 'crate'`, `force: 200`), кратер 30 (surfaceY 424→440),
`crate_destroyed`/`projectile_hit`; цепочка ящик A(250) → ящик B(300) → бочки 330/390 → ящик
C(430, после кратеров y 462→490) — по 1 событию на цель (3 `crate_destroyed`, 2
`barrel_exploded`), третья бочка цела; естественный ход ходами: `damage_x2` и подобранный в
RETREAT `laser_sight` активны на ходу 3 игрока, после его завершения на ходу 4
`playerUtilities` пуст и HUD очищен (дробовик 2→1→0 с авто-возвратом базуки); 4 рестарта
подряд — сбрасываются ящики (новый 1 падающий с куполом), утилиты, HUD, HP 100/100, бочки,
боезапас/выбор оружия, `battle_end` не дублируется; ошибок консоли нет (кроме ожидаемого
404 `favicon.ico`). Dev-сервер и Chrome остановлены.

**Что не менялось / не входит:** баланс/seed-значения оружия, HP 100, ИИ (враг по-прежнему
только базука, не двигается и не подбирает ящики), бочки, физика отбрасывания/падения/
ring-out, рельеф/рендер, автомат хода, старые события и их параметры; `core/ballistics.ts`,
`core/turnState.ts`, `core/terrainMask.ts`, `core/weapons.ts`, `core/damage.ts` (и его тесты),
`core/events.ts`, `AnalyticsService`, `PlatformAdapter`, `config.ts`, `main.ts`, `style.css`,
`index.html`, `configs/*` не менялись. Не добавлялись: подбор/использование ящиков ИИ и выбор
оружия ИИ, мины, Sudden Death/подъём кислоты, таймер хода, утилиты «двойное время
хода»/«ускорение движения», прыжок/джетпак (и супер-прыжки `low_gravity`), пауза/настройки/
звук, мета-прогрессия, новые оружия; новых зависимостей, ассетов и имён событий нет. Ящик при
расстреле наносит только сплэш-урон (directHit = false), как и бочка.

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
