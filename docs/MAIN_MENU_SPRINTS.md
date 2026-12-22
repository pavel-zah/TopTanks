# Спринты: главное меню, мета-игра и VK Games Storage

Рабочий план разбивает `main-menu.md` + требования VK Games Storage на независимые
вертикальные срезы (S0–S12), которые можно отдавать саб-агентам.

Исходные документы:

- `AGENTS.md` — правила курса (минимальные изменения, TypeScript strict, без лишних зависимостей);
- `main-menu.md` — ТЗ на мета-игру;
- `tank_stars_style.md` — визуальный стиль меню;
- `docs/ARCHITECTURE.md`, `docs/REDESIGN_CONTRACTS.md` — как устроен текущий код;
- этот файл — контракты, порядок спринтов и промпты для саб-агентов.

> В документе **S0–S12** — ID спринтов. Не путать с `M1–M6` из `main-menu.md`:
> соответствие указано в карточке каждого спринта.

---

## 1. Как пользоваться документом

1. Спринты выполняются **волнами** (раздел 5). В одной волне — только непересекающиеся файлы.
2. Каждому саб-агенту в промпт вставляется **общий контекст** (раздел 2) + ссылка на его
   спринт в этом документе. Полный `main-menu.md` в промпт копировать не нужно — агент
   читает его из репозитория.
3. Спринт считается сданным только после проверок из раздела 8 и отчёта из раздела 9.
4. Общие файлы (`src/main.ts`, `index.html`, `src/style.css`, `src/game/GameScene.ts`,
   `package.json`, `package-lock.json`) редактируются **только** в тех спринтах, где они
   явно указаны в поле «Владеет файлами». Остальные агенты их не трогают.

---

## 2. Общий контекст для каждого саб-агента (вставлять в промпт)

```text
Ты работаешь в проекте TopTanks (браузерная артиллерийская игра, Vite + TypeScript strict + Phaser 4).
Корень проекта: C:\Users\pzaha\Projects\games\TopTanks (или путь твоего worktree).

ПЕРЕД РАБОТОЙ ПРОЧИТАЙ:
- AGENTS.md
- main-menu.md (разделы, относящиеся к твоему спринту)
- docs/MAIN_MENU_SPRINTS.md — разделы 1–5 (общие контракты и VK-требования) и карточку СВОЕГО спринта
- docs/ARCHITECTURE.md / docs/REDESIGN_CONTRACTS.md — только если нужен контекст текущего кода

ЖЁСТКИЕ ПРАВИЛА ПРОЕКТА:
- Минимальное изменение, решающее задачу. Не переписывай проект целиком и не трогай файлы вне
  списка «Владеет файлами» своего спринта.
- TypeScript strict, 2 пробела, одинарные строки, `;` в конце строк, `import type` для типов,
  комментарии по-русски. Числа и тексты — в конфиги/константы, не магические числа в логике.
- Не добавляй зависимости. Единственное исключение — `@vkontakte/vk-bridge` в спринте S1.
- Не подключай UI-фреймворки: меню — чистый HTML + CSS + TypeScript поверх Phaser.
- Чистая логика (`src/meta/**`, кроме UI) не импортирует Phaser/DOM/VK Bridge и тестируется
  через `node --test` (Node 24). В относительных runtime-импортах таких модулей указывай
  расширение `.ts` (как в `src/game/core/*.ts`), иначе node --test не найдёт модуль.
- Не откатывай и не коммить чужие/незакоммиченные правки. Коммит/push делай только если это
  явно попросил пользователь.
- В конце отчёта: список изменённых файлов, что изменилось, как проверить вручную,
  какие риски/ограничения остались.

ПРОВЕРКИ ПОСЛЕ РАБОТЫ (обязательно):
- npm run typecheck
- npm run build
- npm test (или node --test <твои файлы>.test.mjs, если package.json ещё не обновлён)
- ручной smoke в браузере через npm run dev — для UI/интеграционных спринтов

ТРЕБОВАНИЯ VK GAMES (актуальны для всего проекта):
- При старте вызывается VK Bridge: `bridge.send('VKWebAppInit')` из `@vkontakte/vk-bridge`.
- Основное хранилище внутри ВК: `VKWebAppStorageGet` / `VKWebAppStorageSet`.
- Fallback вне ВК/при сетевой ошибке: `localStorage`; КАЖДОЕ обращение к localStorage в try/catch
  (Safari iframe/incognito может бросать SecurityError).
- Ровно 2 ключа: `game_settings` и `game_progress`. В каждом JSON верхнего уровня:
  `version: 1` и `updatedAt: Date.now()`. Лимит VK — 4096 байт на ключ (UTF-8, компактный JSON).
- Загрузка сохранений — только после `init()` VK Bridge (или после определения, что запуск
  локальный вне ВК). UI показывает состояние загрузки, не рисует кнопку «Играть»/прогресс до load.
- Изменения настроек сохраняются с debounce 500–1000 мс + сброс при закрытии настроек/уходе
  со страницы. Ошибка `VKWebAppStorageSet` не роняет игру: лог + копия в localStorage.
- Игра обязана одинаково работать и в VK Games (iframe/webview), и локально/GitHub Pages.

ТВОЙ СПРИНТ: <ID и название>
```

---

## 3. VK Games Storage — общий чек-лист

| Требование | Где реализуется | Как проверяется |
| --- | --- | --- |
| `VKWebAppInit` при старте, до загрузки сохранений | `StorageService.init()` (S1), вызов в `main.ts` (S6) | unit-тест порядка вызовов + ручной smoke |
| VK StorageGet/Set как основной backend | `StorageService` (S1) | мок VK Bridge в `StorageService.test.mjs` |
| `localStorage` fallback + try/catch везде | `StorageService` (S1) | мок, бросающий SecurityError |
| Ключи `game_settings`, `game_progress` | `STORAGE_KEYS` (S0/S1) | проверка raw JSON в тестах |
| `version: 1`, `updatedAt: Date.now()` в каждом JSON | сериализаторы (S1) | тест структуры сохранённой строки |
| Лимит 4096 байт UTF-8 на ключ | сериализатор/гард (S1) | тест максимального состояния < 4096 байт |
| Пустой/отсутствующий ключ → default state | `normalize*` + `defaults.ts` (S0/S1) | тесты null/""/битый JSON/мусор |
| Асинхронная загрузка без преждевременного UI | `MetaStore.init()` (S5), `MetaApp` loading gate (S6) | экран загрузки, кнопки скрыты до `ready` |
| Debounce сохранения настроек 500–1000 мс | `StorageService.saveSettings` + `flush()` (S1/S5) | тест с injected `debounceMs`, `flush()` |
| Ошибка StorageSet → лог + копия в localStorage | `StorageService` (S1) | мок reject + проверка localStorage |
| `resetProgress(): Promise<void>` | `StorageService` (S1), `MetaStore.resetProgress` (S5) | тест сброса в ВК и local |
| Работа вне ВК (local) и в ВК | `isVkEnvironment` + fallback (S1) | тесты обоих режимов |

---

## 4. Архитектура и общие контракты

### 4.1. Карта файлов

```text
src/
  meta/
    types.ts                  # S0: доменные типы, BattleLauncher, BattleStartRequest/BattleEndPayload
    defaults.ts               # S0: DEFAULT_SETTINGS, createDefaultProgress()
    storage/
      StorageService.ts       # S1: init/loadSettings/saveSettings/loadProgress/saveProgress/resetProgress/flush
      serialization.ts        # S1: компактная сериализация, version/updatedAt, нормализация, лимит 4096
      StorageService.test.mjs # S1
    config/
      tanks.ts                # S2: 5 танков, статы, цены, 6 пушек на танк
      weapons.ts              # S2: мета-описания оружия (иконка, battleWeaponId, урон/радиус по уровням)
      progression.ts          # S2: XP-кривая, награды шкалы прогресса, лиги, скейлинг врагов
      economy.ts              # S2: цены апгрейдов, сундуки, магазин, винстрик, лига
      achievements.ts         # S2: 4 достижения
      index.ts                # S2: реэкспорт
    logic/
      progression.ts          # S3: апгрейды/статы/мощь/мастерство/XP/достижения/лига/винстрик
      rewards.ts              # S3: награды за бой, лут сундуков, витрина магазина, shop refresh
      battle.ts               # S3: buildBattleRequest(progress, level) -> BattleStartRequest
      selectors.ts            # S3: красные точки (canUpgradeAny, freeChestReady, claimable...)
      *.test.mjs              # S3
    store/
      MetaStore.ts            # S5: состояние + действия + сохранение
      MetaStore.test.mjs      # S5
    app/
      MetaApp.ts              # S6: корневой контроллер HTML-меню, роутер, loading gate
      battleBridge.ts         # S6 заглушка -> S11 реальный launcher Phaser
      contracts.ts            # S6: ScreenContext, ScreenHandle, LootFlowOptions, типы UI
  ui/
    meta/
      theme.css               # S4: дизайн-система меню (Tank Stars style)
      dom.ts                  # S4: el(), clear(), formatNumber()
      icons.ts                # S4: inline SVG иконки
      tankSvg.ts              # S4: inline SVG 5 танков + мини-танк
      index.ts                # S4: реэкспорт + import './theme.css'
      components/
        Button3D.ts           # S4
        NotificationDot.ts    # S4
        CurrencyPill.ts       # S4
        Modal.ts              # S4
      screens/
        CampaignMap.ts        # S6
        SettingsModal.ts      # S6
        LootFlow.ts           # S6 stub -> S7
        Hangar.ts             # S6 stub -> S8
        WeaponModal.ts        # S8 (новый файл)
        Shop.ts               # S6 stub -> S9
        ProgressRoad.ts       # S6 stub -> S10
        Achievements.ts       # S6 stub -> S10
        League.ts             # S6 stub -> S10
  main.ts                     # S6 (S1 не трогает), затем S11 при необходимости
  game/
    GameScene.ts              # S11 (только интеграция боя)
    config.ts                 # S11 (при необходимости ленивого создания Phaser)
    view/AudioService.ts      # S11 (громкости)
```

### 4.2. Общие типы (`src/meta/types.ts`, S0)

Канонический контракт (менять только через явное обновление этого документа):

```ts
export type Language = 'ru' | 'en';
export type Currency = 'coins' | 'parts' | 'gems';
export type ChestKind = 'battle' | 'map' | 'free' | 'heroic' | 'epic';
export type BattleOutcome = 'win' | 'lose';

export interface GameSettings {
  musicVolume: number; // 0..1
  sfxVolume: number;   // 0..1
  language: Language;
  vibration: boolean;
  shake: boolean;      // существующая настройка тряски боя
}

export interface TankProgress {
  id: string;
  unlocked: boolean;
  level: number;        // 1..20
  stars: number;        // 1..5
  cards: number;        // накопленные карточки для следующей звезды
  weaponLevels: Record<string, number>; // weaponId -> 0..5 (0 = базовый, 5 ромбиков)
}

export interface AchievementProgress {
  progress: number;
  claimed: boolean;
}

export interface ShopCard {
  id: string;
  kind: 'tank_cards' | 'weapon_cards';
  tankId: string;
  weaponId?: string;
  amount: number;
  price: number;       // монеты
  purchased: boolean;
}

export interface ShopState {
  refreshAt: number;          // timestamp следующего обновления витрины
  battlesSinceRefresh: number; // 0..3
  cards: ShopCard[];           // ровно 3 после первого refreshShop
}

export interface PlayerSaveData {
  playerLevel: number;
  playerXp: number;
  claimedProgressLevels: number[];
  coins: number;
  parts: number;
  gems: number;
  currentCampaignLevel: number; // 1..CAMPAIGN.totalLevels — следующий бой
  maxCompletedLevel: number;    // 0..CAMPAIGN.totalLevels
  winStreak: number;
  bestWinStreak: number;
  chestWinsProgress: number;    // 0..4 — сундук на карте за 4 победы
  lastFreeChestAt: number;      // timestamp последнего открытия бесплатного сундука
  freeChestBattles: number;     // 0..3 — боёв до бесплатного сундука
  selectedTankId: string;
  selectedWeaponId: string;
  tanks: Record<string, TankProgress>;
  achievements: Record<string, AchievementProgress>;
  records: Record<string, number>; // ключ level_N -> лучший результат (урон за бой)
  shop: ShopState;
}

export type GameProgress = PlayerSaveData;

export interface BattleResultStats {
  outcome: BattleOutcome;
  level: number;                // 1-based уровень кампании
  weaponId: string;             // выбранное оружие (мета id)
  damageDealt: number;
  damageTaken: number;
  turns: number;
  durationSec: number;
  maxPlayerHitStreak: number;   // максимум попаданий игрока подряд
  acidDrops: number;            // сбросов врага в кислоту за бой
  barrelBlastsNearEnemy: number; // взрывов бочек, задевших врага
}

export interface BattleModifiers {
  hpMultiplier: number;
  damageMultiplier: number;
  fuelMultiplier: number;
  aimLengthMultiplier: number;
  goldenSkin: boolean;
}

export interface BattleStartRequest {
  campaignLevel: number;
  tankId: string;
  weaponId: string;
  modifiers: BattleModifiers;
  enemyScaling: { hpMultiplier: number; damageMultiplier: number };
}

export interface BattleEndPayload {
  outcome: BattleOutcome;
  stats: BattleResultStats;
}

export interface BattleLauncher {
  startBattle(request: BattleStartRequest): void;
  exitBattle(): void;
  applySettings(settings: GameSettings): void;
  onBattleEnd(listener: (payload: BattleEndPayload) => void): () => void;
  onExitRequest(listener: () => void): () => void;
  onOpenSettingsRequest(listener: () => void): () => void;
}
```

`src/meta/defaults.ts` (S0):

```ts
export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.7,
  sfxVolume: 0.8,
  language: 'ru',
  vibration: true,
  shake: true,
};

export function createDefaultProgress(): GameProgress;
```

Дефолтный прогресс: `playerLevel: 1`, `playerXp: 0`, `coins/parts/gems: 0`,
`currentCampaignLevel: 1`, `maxCompletedLevel: 0`, `selectedTankId: 'avanguard'`,
`selectedWeaponId: 'bazooka'`; все 5 танков присутствуют в `tanks`: `avanguard.unlocked = true`,
остальные `false`; у всех `level: 1`, `stars: 1`, `cards: 0`, `weaponLevels` по 6 пушек = 0;
`achievements` содержит 4 ключа `sniper`, `acid_bath`, `demolitionist`, `collector`
с `{ progress: 0, claimed: false }`; `records: {}`, `shop: { refreshAt: 0, battlesSinceRefresh: 0, cards: [] }`.

Канонические ID танков: `avanguard`, `cryo`, `inferno`, `titan`, `groza`.
Канонические ID оружия (S2 обязан использовать эти id):

- `avanguard`: `bazooka`, `grenade`, `airstrike`, `shotgun` (открыты), `mortar` (2★), `laser` (3★);
- `cryo`: `bazooka`, `grenade`, `ice_shell`, `shotgun`, `frost_mine` (2★), `blizzard` (3★);
- `inferno`: `bazooka`, `grenade`, `napalm`, `shotgun`, `firestorm` (2★), `meteor` (3★);
- `titan`: `bazooka`, `grenade`, `shotgun`, `bunker_buster`, `heavy_mine` (2★), `earthquake` (3★);
- `groza`: `bazooka`, `grenade`, `shotgun`, `rocket_salvo`, `homing_rocket` (2★), `barrage` (3★).

`weaponLevels` — **0..5**: 0 = базовый (не улучшен), 1..5 = заполненные ромбики. Сумма по 6 пушкам
= 0..30 → шкала мастерства `0/30` в ТЗ сходится (6 × 5 = 30).

### 4.3. StorageService (S1)

Файл `src/meta/storage/StorageService.ts`:

```ts
export const STORAGE_KEYS = {
  settings: 'game_settings',
  progress: 'game_progress',
} as const;

export const STORAGE_LIMIT_BYTES = 4096;
export const SETTINGS_SAVE_DEBOUNCE_MS = 700;

export interface StorageServiceOptions {
  /** Для тестов: мок VK Bridge; по умолчанию реальный @vkontakte/vk-bridge. */
  bridge?: VkBridgeLike;
  /** Для тестов: мок localStorage; по умолчанию window.localStorage (в try/catch). */
  local?: LocalStorageLike;
  /** Для тестов: mock окружения ВК; по умолчанию isVkEnvironment(). */
  isVk?: boolean;
  debounceMs?: number;
  now?: () => number;
}

export class StorageService {
  constructor(options?: StorageServiceOptions);
  readonly isVk: boolean;
  init(): Promise<void>;
  loadSettings(): Promise<GameSettings>;
  saveSettings(settings: GameSettings): Promise<void>; // debounce, затем запись
  loadProgress(): Promise<GameProgress>;
  saveProgress(progress: GameProgress): Promise<void>; // сразу, с очередью записей
  resetProgress(): Promise<void>;                      // запись default-прогресса
  flush(): Promise<void>;                              // немедленно сбросить отложенные записи
}

export function getStorageService(): StorageService; // singleton
export function isVkEnvironment(): boolean;
```

Поведение (обязательно к реализации и тестам):

1. **`init()` идемпотентен.** Всегда пытается вызвать `bridge.send('VKWebAppInit')` (обёрнуто
   в try/catch + таймаут ~2000 мс, чтобы вне ВК не зависнуть). Если окружение ВК — только после
   успешного `VKWebAppInit` читает оба ключа одним `VKWebAppStorageGet` (`{ keys: [..] }`,
   ответ `{ keys: [{ key, value }] }`). Вне ВК — читает `localStorage` в try/catch.
   Если `StorageGet` упал — лог + fallback на localStorage. Значение `""`/нет ключа → default.
2. **Кэш.** `init()` загружает и нормализует оба значения в память; `loadSettings/loadProgress`
   возвращают новые объекты (клон), не отдавая внутренний кэш. Можно вызывать после `init()`;
   до `init()` — либо авто-вызов `init()`, либо дефолты (не падать).
3. **Сохранение.** JSON = `JSON.stringify({ ...normalized, version: 1, updatedAt: now() })`.
   Для `game_settings` — debounce `SETTINGS_SAVE_DEBOUNCE_MS` (700 мс), повторный вызов
   перезапускает таймер; `flush()` пишет немедленно. Для `game_progress` — сразу (с очередью,
   чтобы два сохранения подряд не проиграли гонку). Регистрирует `pagehide`/`visibilitychange`
   в `init()` (если есть window) → `flush()`.
4. **VK Storage.** `VKWebAppStorageSet` payload `{ key, value }`. Если промис/reject/throw —
   `console.error('[StorageService] ...', error)`, игра не падает, копия строки пишется в
   `localStorage` (try/catch). Вне ВК или если VK не готов — пишет сразу в localStorage.
5. **Лимит 4096 байт.** Перед записью мерить UTF-8 длину (`TextEncoder` или `Blob`); если
   превышено — `console.error`, не отправлять битый ключ в VK, сохранить копию в localStorage.
   Тест обязан проверить, что максимальное валидное состояние (5 танков, 6 пушек, 30 уровней
   записей, 3 карточки магазина) < 4096 байт.
6. **Нормализация.** Битый JSON/не объект/массив → default; частично валидный объект сохраняет
   валидные поля, остальное чинится дефолтами/клампами (объёмы 0..1, уровни/звёзды в диапазонах).
   `version > 1` не ломает игру: читаем как v1 насколько возможно.
7. **Тесты** через `node --test`, без реального DOM/VK: моки bridge/local; сценарии:
   VK init→get→default, запись settings с debounce и flush, ошибка StorageSet → localStorage,
   SecurityError в localStorage, resetProgress, лимит 4096, нормализация мусора.
8. В `package.json` S1 добавляет `@vkontakte/vk-bridge` (точная версия, как у остальных deps) и
   меняет `test` на `node --test "src/**/*.test.mjs"`, чтобы новые тесты подхватывались сами.

### 4.4. Конфиги (S2) и чистая логика (S3)

S2 создаёт data-driven конфиги без Phaser/DOM. Обязательные экспорты:

```ts
// config/tanks.ts
export const TANK_IDS: readonly string[]; // 5 id из §4.2
export const TANK_CONFIGS: Readonly<Record<string, TankConfig>>;
export function getTankConfig(id: string): TankConfig | undefined;
export interface TankConfig {
  id: string; name: string; title: string; description: string;
  tier: 1 | 2; rarity: 'common' | 'rare' | 'epic' | 'legendary';
  colors: { primary: string; secondary: string; accent: string };
  baseStats: { hp: number; damage: number; fuel: number };
  statGrowth: { hp: number; damage: number; fuel: number };
  maxLevel: 20;
  starCards: readonly number[];      // карточки для звёзд 2,3,4,5
  unlock: { type: 'free' }
    | { type: 'coins'; amount: number }
    | { type: 'gems'; amount: number; freeAtPlayerLevel?: number };
  weaponIds: readonly [string, string, string, string, string, string];
  weaponUnlockStars: readonly [number, number]; // [2, 3]
  powerBase: number;
}

// config/weapons.ts
export const META_WEAPONS: Readonly<Record<string, MetaWeaponConfig>>;
export function getMetaWeapon(id: string): MetaWeaponConfig | undefined;
export interface MetaWeaponConfig {
  id: string; name: string; description: string;
  icon: string;
  battleWeaponId?: 'bazooka' | 'grenade' | 'shotgun'; // null/undefined = пока мета-оружие
  baseDamage: number; baseRadius: number;
  damagePerLevel: number; radiusPerLevel: number;
  maxLevel: 5;
}

// config/progression.ts
export const CAMPAIGN_TOTAL_LEVELS = 30;
export const MASTERY_BONUSES: readonly MasteryBonus[]; // 5/10/15/20/25/30 -> бонусы из ТЗ
export const PLAYER_PROGRESS_REWARDS: readonly ProgressReward[];
export function xpForPlayerLevel(level: number): number;
export function getEnemyScaling(level: number): { hpMultiplier: number; damageMultiplier: number };

// config/economy.ts
export const WEAPON_UPGRADE_COSTS: readonly number[]; // 5 ступеней 0->1 ... 4->5 (шестерёнки)
export const STARTING_UNLOCKED_TANK = 'avanguard';
export const CHESTS: Readonly<Record<ChestKind, ChestConfig>>; // лимиты/цены: free 0, heroic 10 gems, epic 20 gems
export const FREE_CHEST_COOLDOWN_MS = 4 * 60 * 60 * 1000;
export const FREE_CHEST_BATTLES = 3;
export const SHOP_REFRESH_MS = 15 * 60 * 1000;
export const SHOP_REFRESH_BATTLES = 3;
export const WIN_STREAK_MULTIPLIERS: readonly { minStreak: number; multiplier: number }[];
export const LEAGUES / LEAGUE_BOTS; // лиги и 10–15 локальных соперников

// config/achievements.ts
export const ACHIEVEMENT_DEFS: readonly AchievementDef[];
```

Числа из ТЗ обязательны: Авангард 600/150/200 с ростом +15/+5/+5; Крио 1000 монет;
Инферно 2500 монет; Титан 25 кристаллов или 3-й уровень; Гроза — Тир II; бонусы мастерства
5/10/15/20/25/30; 4 достижения (снайпер 3, кислотная ванна 3, подрывник 5, коллекционер 2-й танк);
героический сундук 10 кристаллов, эпический 20; бесплатный сундук раз в 4 часа или 3 боя;
витрина раз в 15 минут или 3 боя. Значения, которых нет в ТЗ (стартовые цифры Грозы, цены
апгрейдов, размеры наград), выбираются разумно и выносятся в конфиг.

S3 реализует чистые функции (без мутаций входа, возвращают новые объекты; все проверяются тестами):

```ts
// logic/progression.ts
calculateTankStats(tankId, progress): TankStats;          // уровень + звёзды + мастерство
getTankUpgradePreview(tankId, progress): { next: TankStats; deltas: TankStats; cost: number } | null;
getPowerRating(tankId, progress): number;
getMasteryUpgradeCount(tankId, progress): number;         // 0..30
getMasteryBonuses(tankId, progress): MasteryBonus[];
getWeaponLevel(tankId, weaponId, progress): number;       // 0..5
canUpgradeTank / canBuyTank / canUpgradeWeapon(...): boolean;
applyTankUpgrade(progress, tankId): { progress: GameProgress; ok: boolean };
buyTank(progress, tankId): { progress: GameProgress; ok: boolean };
applyWeaponUpgrade(progress, tankId, weaponId): { progress: GameProgress; ok: boolean };
getStarProgress(tankId, progress): { current: number; required: number | null };
getPlayerLevelProgress(progress): { level: number; xp: number; xpForNext: number };
claimProgressReward(progress, level): { progress: GameProgress; ok: boolean };
claimAchievement(progress, id): { progress: GameProgress; ok: boolean };
getLeague(progress): LeagueId;
getLeagueTable(progress): LeagueRow[];
// + battle modifiers для S11:
getBattleModifiers(progress): BattleModifiers;            // по выбранному танку/оружию/мастерству

// logic/rewards.ts
calculateBattleRewards(stats, progress): BattleRewardSummary; // монеты/xp/стрик/уровень/рекорд
applyBattleResult(progress, stats, now?): { progress: GameProgress; summary: BattleRewardSummary };
generateChestLoot(kind, progress, rng?): LootCard[];          // 3 карточки: монеты, карточки танка, оружие/детали
applyChestLoot(progress, loot): GameProgress;                 // начисление + авто-звёзды из карточек
canOpenChest(kind, progress, now): boolean;
openChest(progress, kind, now, rng?): { progress: GameProgress; loot: LootCard[] } | null;
generateShopCards(progress, rng?): ShopCard[];
refreshShopIfNeeded(progress, now): GameProgress;
buyShopCard(progress, cardId): { progress: GameProgress; ok: boolean };

// logic/battle.ts
buildBattleRequest(progress, level?): BattleStartRequest;

// logic/selectors.ts
shouldShowHangarBadge(progress): boolean;      // хватает монет хоть на один апгрейд
shouldShowShopBadge(progress, now): boolean;   // готов бесплатный сундук
shouldShowProgressBadge(progress): boolean;    // есть незабранная награда
shouldShowAchievementsBadge(progress): boolean;
getWinStreakMultiplier(progress): number;
```

Типы `BattleRewardSummary`, `LootCard`, `ChestOpenResult` S3 экспортирует из `logic/rewards.ts`
(или `types.ts`, если удобнее; тогда S0/S3 согласуют — S3 вправе добавить их в `src/meta/types.ts`
**только** в своём спринте, если S0 их не создал).

### 4.5. MetaStore (S5)

Файл `src/meta/store/MetaStore.ts`:

```ts
export type MetaStoreStatus = 'loading' | 'ready' | 'error';
export interface MetaStoreState {
  status: MetaStoreStatus;
  settings: GameSettings;
  progress: GameProgress;
}
export type Unsubscribe = () => void;

export class MetaStore {
  constructor(deps: { storage: StorageService; now?: () => number; rng?: () => number });
  init(): Promise<void>;                 // load settings + progress -> status ready; при ошибке default + ready
  getState(): Readonly<MetaStoreState>;
  subscribe(listener: (state: MetaStoreState) => void): Unsubscribe;

  updateSettings(patch: Partial<GameSettings>): void; // сразу state, storage.saveSettings (debounce внутри)
  flushSettings(): Promise<void>;

  applyBattleResult(stats: BattleResultStats): BattleRewardSummary; // обновляет state + сохраняет progress
  openChest(kind: ChestKind): ChestOpenResult | null;               // проверка доступности/цены, лут, сохранение
  upgradeTank(tankId: string): boolean;
  buyTank(tankId: string): boolean;
  selectTank(tankId: string): void;
  selectWeapon(tankId: string, weaponId: string): void;
  upgradeWeapon(tankId: string, weaponId: string): boolean;
  claimProgressReward(level: number): boolean;
  claimAchievement(id: string): boolean;
  buyShopCard(cardId: string): boolean;
  refreshShop(): void;                    // если пора — новые карточки + сохранение
  resetProgress(): Promise<void>;         // storage.resetProgress + state default progress
}
```

Правила: все действия обновляют state синхронно, уведомляют подписчиков и вызывают
`storage.saveProgress` (fire-and-forget с `.catch(console.error)`); `resetProgress` — async и
обновляет state после сброса. `applyBattleResult` также двигает `currentCampaignLevel` (при
победе), `maxCompletedLevel`, `records`, `chestWinsProgress`, `freeChestBattles`,
`battlesSinceRefresh`, достижения, XP/уровень, `refreshShopIfNeeded`. Поражение даёт
утешительные монеты и сбрасывает `winStreak`. `openChest('battle')` вызывается после победы;
`'map'` — при `chestWinsProgress >= 4` (обнуляет прогресс); `'free'` — раз в 4 часа или 3 боя;
`'heroic'/'epic'` — списывают 10/20 кристаллов. На старте `init()` и после боя проверять
`refreshShop()` (если `cards.length !== 3` или `now >= refreshAt` или 3 боя).

### 4.6. UI-контракты и UI-kit (S4 создаёт kit, S6 — contracts)

`src/ui/meta/index.ts` (S4) экспортирует:

```ts
el<K extends keyof HTMLElementTagNameMap>(tag: K, props?, ...children): HTMLElementTagNameMap[K];
clear(node: Element): void;
formatNumber(value: number): string;

type IconName = 'coin'|'parts'|'gem'|'star'|'lock'|'chest'|'settings'|'tank'|'fire'|'skull'
  |'crown'|'gift'|'play'|'back'|'close'|'check'|'plus'|'arrow-right'|'shop'|'progress'
  |'achievement'|'league'|'weapon';
icon(name: IconName, size?: number, className?: string): SVGElement;
tankSvg(tankId: string, opts?: { width?: number; height?: number; golden?: boolean; className?: string }): SVGElement;

createButton3D(opts: { label: string; scheme?: 'green'|'gold'|'blue'|'red'|'neutral'; size?: 'sm'|'md'|'lg'; icon?: IconName; disabled?: boolean; className?: string; onClick?: () => void }): {
  element: HTMLButtonElement; setDisabled(v: boolean): void; setLabel(t: string): void; destroy(): void;
};
createNotificationDot(opts?: { visible?: boolean }): { element: HTMLElement; setVisible(v: boolean): void; destroy(): void };
createCurrencyPill(opts: { kind: 'coins'|'parts'|'gems'; value: number }): { element: HTMLElement; setValue(v: number): void; destroy(): void };
createModal(opts: { title?: string; content: HTMLElement; onClose?: () => void; dismissible?: boolean; className?: string }): {
  element: HTMLElement; body: HTMLElement; close(): void; destroy(): void;
}; // монтируется в #meta-modals (fallback document.body), закрытие по Esc/фону
```

`src/meta/app/contracts.ts` (S6):

```ts
export type ScreenId = 'campaign' | 'hangar' | 'shop' | 'progress' | 'achievements' | 'league';

export interface ScreenContext {
  store: MetaStore;
  navigate(id: ScreenId): void;
  startBattle(): void;                 // запуск текущего уровня кампании
  openSettings(): void;                // HTML-модалка настроек
  showChestFlow(kind: ChestKind): void; // store.openChest + анимация сундука (LootFlow 'chest')
}

export interface ScreenHandle { destroy(): void; }
export type ScreenMount = (container: HTMLElement, ctx: ScreenContext) => ScreenHandle;
```

Каждый экран (`src/ui/meta/screens/<Name>.ts`) экспортирует `mount: ScreenMount`.
Экраны не используют глобальные синглтоны напрямую — только `ctx.store`, `ctx.navigate`,
`ctx.startBattle`, `ctx.openSettings`, `ctx.showChestFlow`. Подписка на store обязательна,
отписка и удаление таймеров/слушателей — в `destroy()`.

`LootFlow.ts` (S7) экспортирует:

```ts
export interface LootFlowOptions {
  mode: 'battle-win' | 'battle-lose' | 'chest';
  kind: ChestKind;
  summary?: BattleRewardSummary;
  ctx: { store: MetaStore };
  onAction(action: 'next' | 'retry' | 'menu' | 'close'): void;
}
export function openLootFlow(options: LootFlowOptions): ScreenHandle;
```

Сценарии:
- `battle-win`: шаг 1 «ПОБЕДА» с сундуком (и монеты/XP из summary), «ОТКРЫТЬ» →
  `ctx.store.openChest('battle')` → шаг 2 три карты `?` → шаг 3 переворот и награды →
  «ЗАКРЫТЬ» → кнопки «ДАЛЬШЕ» (`next`) / «В МЕНЮ» (`menu`).
- `battle-lose`: модалка поражения, утешительные монеты из summary, «ПОВТОРИТЬ» (`retry`) /
  «В МЕНЮ» (`menu`).
- `chest`: для сундуков карты/магазина; `store.openChest(kind)` вызывается при старте/по
  «ОТКРЫТЬ»; после раскрытия «ЗАКРЫТЬ» → `close`.

`MetaApp` (S6):
- `createMetaApp(options: { root: HTMLElement; store: MetaStore; battle: BattleLauncher }): MetaApp`;
- внутри создаёт `#meta-screen-root` и `#meta-modals` в `#ui-root`;
- loading gate: пока `store.getState().status === 'loading'` показывает экран загрузки,
  не рисует карту/кнопку «Играть»; после `ready` — экран `campaign`;
- подписан на `battle.onBattleEnd`: `applyBattleResult` → `openLootFlow` (win/lose) →
  по action: `next` → `startBattle()`, `retry` → `startBattle()`, `menu` → `battle.exitBattle()`
  + `navigate('campaign')`;
- подписан на `battle.onExitRequest` → выход в меню; `battle.onOpenSettingsRequest` → settings modal;
- `startBattle()`: собирает `buildBattleRequest(store.getState().progress)`, ставит
  `document.body.dataset.appScreen = 'battle'`, вызывает `battle.startBattle(request)`;
- `exitBattle`: `dataset.appScreen = 'menu'`;
- CSS-состояния (`theme.css`, S4): `body[data-app-screen="menu"]` — виден `#ui-root`, `#game`
  скрыт; `body[data-app-screen="battle"]` — виден `#game`, `#meta-screen-root` скрыт,
  `#meta-modals` перекрывает canvas и пропускает клики только в модалки. `#rotate-overlay`
  остаётся с z-index выше.

Заглушка `battleBridge.ts` (создаётся S6, заменяется S11):

```ts
export function createBattleLauncher(): BattleLauncher; // S6: no-op/лог; S11: реальный Phaser
```

`battleLauncher` S11: при первом `startBattle` создаёт/показывает Phaser-игру, передаёт
`BattleStartRequest` в `GameScene`, слушает `onBattleEnd`; `exitBattle` останавливает/прячет
игру и возвращает меню; `applySettings` применяет `GameSettings` к звуку/тряске.

### 4.7. Как бой получает мета-данные (S11)

- Выбранный танк/уровень/мастерство → `BattleStartRequest`:
  - `modifiers` из `getBattleModifiers(progress)` (HP/урон/топливо/длина прицела/золотой скин);
  - `enemyScaling` из `getEnemyScaling(campaignLevel)` (рост сложности врага).
- В `GameScene` в мета-режиме:
  - не показывать встроенное меню/результат Phaser; старт сразу с переданным запросом;
  - применить множители: `playerMaxHp = round(TANK.maxHp * hpMultiplier)`,
    `enemyMaxHp = round(TANK.maxHp * enemyScaling.hpMultiplier)`,
    `playerDamage * damageMultiplier`, `fuelMax = MOVEMENT.maxFuel * fuelMultiplier`,
    длина предпросмотра траектории `* aimLengthMultiplier`, золотой скин — визуальный тинт/скин;
  - `weaponId` маппится на боевое оружие через `battleWeaponId ?? 'bazooka'`; уровень оружия
    даёт множитель урона/радиуса (если боевое оружие совпало), иначе fallback на базуку;
  - уровень кампании 1..30 маппится на существующие `LEVELS[(level - 1) % LEVELS.length]`
    (механики), номер уровня — в HUD/аналитику;
  - вести статистику `BattleResultStats` (серия попаданий игрока, сбросы врага в кислоту,
    взрывы бочек, задевшие врага, урон, ходы, длительность) и на `BATTLE_END` вызвать
    `emitBattleEnd({ outcome, stats })`, не показывая старый Phaser-результат;
  - кнопка «Выход» из паузы в мета-режиме → `onExitRequest`; «Настройки» → `onOpenSettingsRequest`;
  - аналитика `level_start/level_win/level_fail/battle_end` сохраняется;
  - настройки читаются из `StorageService` (`game_settings`) и обновляются через `applySettings`.
- В `AudioService` добавить `setMusicVolume(volume: 0..1)` / `setSfxVolume(volume: 0..1)`
  (0 = выключено) с сохранением текущих `setMusicEnabled/setSoundEnabled` для совместимости.
- `main.ts` (S6/S11): `await storage.init()` → `store.init()` (UI показывает loading) →
  `createMetaApp`; подписка на store для применения настроек к `AudioService`/`battle.applySettings`.

---

## 5. Граф зависимостей и волны

```mermaid
flowchart TD
    S0["S0 Контракты и дефолты"] --> S1["S1 VK StorageService"]
    S0 --> S2["S2 Конфиги мета-игры"]
    S0 --> S4["S4 UI-kit и тема"]
    S2 --> S3["S3 Чистая логика + тесты"]
    S1 --> S5["S5 MetaStore"]
    S3 --> S5
    S4 --> S6["S6 Оболочка + Карта + Настройки"]
    S1 --> S6
    S5 --> S6
    S6 --> S7["S7 Loot Flow / Сундуки"]
    S6 --> S8["S8 Ангар + Оружие/Мастерство"]
    S6 --> S9["S9 Магазин"]
    S6 --> S10["S10 Прогресс + Достижения + Лига"]
    S6 --> S11["S11 Интеграция с боем (Phaser)"]
    S7 --> S12["S12 Финальная интеграция, VK QA, docs"]
    S8 --> S12
    S9 --> S12
    S10 --> S12
    S11 --> S12
```

| Волна | Спринты (параллельно) | Условие старта |
| --- | --- | --- |
| 0 | S0 | — |
| 1 | S1, S2, S4 | после S0; файлы не пересекаются |
| 2 | S3 затем S5 | S3 после S2; S5 после S1 + S3 |
| 3 | S6 | после S1, S4, S5 |
| 4 | S7, S8, S9, S10, S11 | после S6; каждый работает только в своих файлах (S6 уже создал stub-файлы) |
| 5 | S12 | после S7–S11 |

Правила параллельной работы:

- S7–S10 не редактируют `src/meta/**`, `src/ui/meta/index.ts`, `components/*`, `theme.css`,
  `MetaApp.ts`, `main.ts`, `index.html`, `style.css`. Только свои файлы экранов/модалок.
- S11 не редактирует UI-экраны и `MetaApp.ts`; при необходимости правки `main.ts` — только S11
  (S6 уже завершён).
- Если саб-агент обнаружил, что контракт из этого документа не подходит, он **не меняет**
  чужие файлы, а фиксирует проблему в отчёте; интегратор (S12/лид) правит контракт.

---

## 6. Спринты

### S0 — Контракты и дефолты (фундамент)

- **Цель:** зафиксировать типы, дефолты и общие контракты, чтобы S1/S2/S4 могли работать параллельно.
- **Зависит от:** ничего.
- **Владеет файлами:** `src/meta/types.ts`, `src/meta/defaults.ts`
  (и при желании `src/meta/defaults.test.mjs`).
- **Не трогает:** всё остальное.
- **Задачи:**
  1. Создать `src/meta/types.ts` ровно по §4.2 (включая `BattleLauncher`, `BattleStartRequest`,
     `BattleEndPayload`, `ShopState`, `BattleResultStats`).
  2. Создать `src/meta/defaults.ts` с `DEFAULT_SETTINGS` и `createDefaultProgress()` (см. §4.2):
     все 5 танков, 6 пушек на танк (id из §4.2), 4 достижения, пустые records/shop.
  3. Экспортировать канонические константы id (`TANK_IDS`, `ACHIEVEMENT_IDS`) из `types.ts`
     или `defaults.ts`, чтобы S2 использовал те же строки.
- **Критерии приёмки:** `npm run typecheck` и `npm run build` проходят; `createDefaultProgress()`
  возвращает новый объект при каждом вызове (нет общей мутации); структура соответствует §4.2.
- **Проверки:** `npm run typecheck`, `npm run build`, тест дефолтов (если добавлен).

---

### S1 — VK StorageService (VK Games storage + fallback)

- **Цель:** реализовать §4.3 целиком и закрыть все требования VK Storage.
- **Соответствие ТЗ:** техническая основа для M1.
- **Зависит от:** S0 (`types.ts`, `defaults.ts`).
- **Владеет файлами:** `package.json` (только зависимость `@vkontakte/vk-bridge` и `test`-скрипт),
  `package-lock.json`, `src/meta/storage/**`.
- **Не трогает:** `src/main.ts`, `index.html`, `src/style.css`, `src/game/**`, `src/ui/**`.
- **Задачи:**
  1. `npm install @vkontakte/vk-bridge` (зафиксировать точную версию, как у `phaser`).
     Обновить `test`-скрипт на `node --test "src/**/*.test.mjs"`.
  2. `StorageService.ts` + `serialization.ts` по §4.3: `init`, `loadSettings`, `saveSettings`
     (debounce 700 мс), `loadProgress`, `saveProgress` (очередь), `resetProgress`, `flush`,
     `getStorageService`, `isVkEnvironment`.
  3. Все обращения к `localStorage` — в try/catch. Ошибка VK StorageSet/Get — лог + fallback.
     `version: 1` + `updatedAt` в каждом JSON. Лимит 4096 байт UTF-8.
  4. Миграция необязательна, но приятна: если `game_settings` пуст, попробовать прочитать
     старый `toptanks.settings.v1` из localStorage (`music/sound/shake` boolean → объёмы 0.7/0.8
     или 0) и `shake`.
  5. `StorageService.test.mjs` с моками (VK-режим, local-режим, ошибки, SecurityError, debounce,
     reset, 4096, нормализация). Реальный импорт `@vkontakte/vk-bridge` не должен ломать node-тесты
     (инъекция мока / динамический импорт).
- **Критерии приёмки:**
  - вне ВК: `init()` не зависает (таймаут/детект), load/save работают через localStorage;
  - в ВК (мок): `VKWebAppInit` → `VKWebAppStorageGet` обоих ключей; `VKWebAppStorageSet` пишет
    `game_settings`/`game_progress`; при reject — копия в localStorage, игра не падает;
  - 10 быстрых `saveSettings` дают один StorageSet после debounce; `flush()` пишет сразу;
  - `loadProgress()` при пустом/битом значении возвращает валидный default;
  - максимальное состояние < 4096 байт;
  - `npm run typecheck`, `npm run build`, `npm test` зелёные.
- **Проверки:** unit-тесты + `npm run build`; ручной smoke через мини-скрипт/консоль не обязателен.

---

### S2 — Конфиги мета-игры (данные)

- **Цель:** вынести все игровые числа/описания мета-игры в data-driven конфиги.
- **Соответствие ТЗ:** M1 (часть: `tanksConfig`).
- **Зависит от:** S0.
- **Владеет файлами:** `src/meta/config/**` (`tanks.ts`, `weapons.ts`, `progression.ts`,
  `economy.ts`, `achievements.ts`, `index.ts`, при необходимости `*.test.mjs`).
- **Не трогает:** `src/game/**`, `src/ui/**`, `src/meta/storage/**`, `types.ts`, `defaults.ts`.
- **Задачи:**
  1. `tanks.ts`: 5 танков из §4.2 с цветами, статами, ростом, звёздами, ценами/условиями
     разблокировки (Крио 1000 монет, Инферно 2500, Титан 25 кристаллов/3-й уровень, Гроза —
     Тир II), списками 6 пушек, `weaponUnlockStars: [2,3]`.
  2. `weapons.ts`: `META_WEAPONS` на все id из §4.2 (названия, иконки, `battleWeaponId` только
     для `bazooka`/`grenade`/`shotgun`, статы и рост за уровень 0..5).
  3. `progression.ts`: `CAMPAIGN_TOTAL_LEVELS = 30`, бонусы мастерства (5/10/15/20/25/30),
     XP-кривая, награды шкалы прогресса (монеты/кристаллы/сундук/разблокировка класса),
     `getEnemyScaling(level)` (плавный рост HP/урона врага 1..30).
  4. `economy.ts`: стоимость апгрейдов танка (1..20), `WEAPON_UPGRADE_COSTS` (5 ступеней),
     конфиги сундуков (`free/heroic/epic/battle/map`), кулдауны/лимиты, витрина, винстрик
     множители, лиги и 10–15 локальных ботов.
  5. `achievements.ts`: 4 достижения с целями/наградами.
  6. `index.ts` — реэкспорт; при желании config-тесты на инварианты (все 6 пушек существуют,
     цены > 0, ранги валидны, нет дублей id).
- **Критерии приёмки:** все числа из ТЗ присутствуют; конфиги не импортируют Phaser/DOM;
  TypeScript strict; `npm run typecheck`, `npm run build`, `npm test` зелёные.
- **Проверки:** config-тесты (инварианты) + typecheck/build.

---

### S3 — Чистая логика мета-игры (экономика, награды, прогрессия)

- **Цель:** реализовать все правила мета-игры чистыми функциями с unit-тестами.
- **Соответствие ТЗ:** M1 (`rewards.ts`, расчёт наград/лута) + математика M4/M5.
- **Зависит от:** S2 (конфиги), S0 (типы).
- **Владеет файлами:** `src/meta/logic/**` (`progression.ts`, `rewards.ts`, `battle.ts`,
  `selectors.ts`, `*.test.mjs`).
- **Не трогает:** конфиги, storage, UI, `GameScene`.
- **Задачи:**
  1. `progression.ts`: апгрейды танка (стоимость, превью статов `+N`, лимит 20, списание монет),
     покупка танков (монеты/кристаллы/уровень), звёзды из карточек (авто-повышение при
     накоплении), мастерство `0..30`, бонусы мастерства, уровни оружия 0..5, мощь танка,
     XP/уровень игрока, выдача наград шкалы прогресса, достижения, лига, `getBattleModifiers`.
  2. `rewards.ts`: награды за бой (победа/поражение, винстрик-множитель, золото/XP, рекорд),
     сундуки (3 карточки: монеты, карточки танка, оружие/детали; battle/map/free/heroic/epic),
     витрина магазина (3 карточки, обновление по таймеру/3 боям, покупка), `applyBattleResult`.
  3. `battle.ts`: `buildBattleRequest(progress, level?)` — выбранный танк/оружие, модификаторы,
     `enemyScaling` для уровня.
  4. `selectors.ts`: красные точки и винстрик-множитель.
  5. Тесты на каждое правило: граничные случаи (не хватает валюты, максимальный уровень/звёзды,
     мастерство 0/30 и пороги 5..30, 4-я победа, 30-й уровень кампании, поражение, сброс стрика,
     лимит записей, детерминированный rng).
- **Критерии приёмки:** все функции не мутируют вход; тесты покрывают ключевые правила и
  пороги; `npm run typecheck`, `npm run build`, `npm test` зелёные.
- **Проверки:** unit-тесты (Node 24) + typecheck/build.

---

### S4 — UI-kit и визуальная тема меню (HTML/CSS)

- **Цель:** единая дизайн-система и переиспользуемые DOM-компоненты для всех экранов мета-игры.
- **Соответствие ТЗ:** §6 `main-menu.md`, `tank_stars_style.md` (3D-кнопки, стиль).
- **Зависит от:** S0 (типы для `tankSvg`/иконок; конфиги можно читать после S2, но лучше без
  жёсткой зависимости — цвета передавать/иметь fallback).
- **Владеет файлами:** `src/ui/meta/**` **кроме** `screens/**` и `contracts.ts`.
- **Не трогает:** `index.html`, `src/main.ts`, `src/style.css`, `src/game/**`, `src/meta/**`.
- **Задачи:**
  1. `theme.css`: фиолетово-индиговый фон `#4c1d95 → #2e1065` с диагональными полосами и
     паттерном, 3D-кнопки (градиенты green/gold/blue/red/neutral, нижняя грань `box-shadow`,
     блик, `:active` вдавливание `translateY(4px)`), красная точка `#ef4444` с пульсацией,
     панели/модалки/карточки, адаптив под мобильный ландшафт и safe-area, состояния
     `body[data-app-screen="menu"|"battle"]` (см. §4.6). Шрифт Rubik уже подключён в `style.css`.
  2. `dom.ts`, `icons.ts` (inline SVG иконки из списка §4.6), `tankSvg.ts` (5 уникальных
     inline-SVG силуэтов танков + мини-танк, цвета из конфига с fallback).
  3. Компоненты: `Button3D`, `NotificationDot`, `CurrencyPill`, `Modal` (API из §4.6).
  4. `index.ts` реэкспорт + `import './theme.css'`.
  5. Демо-проверка компонентов не обязательна в репозитории; можно временно проверить в
     `npm run dev` и не коммитить демо-страницу.
- **Критерии приёмки:** все экспорты из §4.6 существуют и типизированы; компоненты делают
  `destroy()` без утечек слушателей; вёрстка не ломает канвас/rotate-overlay; `typecheck/build`
  зелёные; на 640×360 и десктопе элементы читаемы.
- **Проверки:** `npm run typecheck`, `npm run build`; визуальный smoke (можно через временный
  HTML/консоль, не оставляя мусора).

---

### S5 — MetaStore: состояние, действия, сохранение

- **Цель:** единый реактивный store между storage, чистой логикой и UI.
- **Соответствие ТЗ:** M1 (связка сохранения), основа M2–M5.
- **Зависит от:** S1 (`StorageService`), S3 (логика), S0 (типы), S2 (конфиги косвенно).
- **Владеет файлами:** `src/meta/store/**`.
- **Не трогает:** UI, `GameScene`, `main.ts`, storage-файлы.
- **Задачи:**
  1. Реализовать `MetaStore` строго по API §4.5 (статусы `loading/ready/error`, подписки,
     действия, сохранение прогресса после каждого действия, debounce настроек внутри Storage).
  2. `init()`: параллельно/последовательно `loadSettings` + `loadProgress`, при ошибке —
     дефолты и `ready` (игра не должна зависнуть на загрузке). После загрузки — `refreshShop()`.
  3. Действия: `applyBattleResult`, `openChest`, `upgradeTank`, `buyTank`, `selectTank`,
     `selectWeapon`, `upgradeWeapon`, `claimProgressReward`, `claimAchievement`, `buyShopCard`,
     `refreshShop`, `resetProgress`, `updateSettings`, `flushSettings`.
  4. `MetaStore.test.mjs` с фейковым storage/injected now/rng: загрузка, действия, ошибки
     сохранения, сброс, подписки/отписки, debounce flush.
- **Критерии приёмки:** API совпадает с §4.5; state не мутируется извне (readonly/копии);
  все действия возвращают корректные `boolean`/результаты; `resetProgress()` сбрасывает и
  storage, и state; тесты зелёные; `typecheck/build` проходят.
- **Проверки:** `npm test`, `npm run typecheck`, `npm run build`.

---

### S6 — Оболочка приложения, Карта кампании, Настройки, загрузка

- **Цель:** HTML-меню поверх Phaser: загрузка → карта кампании → навигация/настройки/старт боя.
- **Соответствие ТЗ:** M2 + часть M6 (настройки/адаптив).
- **Зависит от:** S1, S4, S5.
- **Владеет файлами:** `index.html`, `src/main.ts`, `src/meta/app/MetaApp.ts`,
  `src/meta/app/contracts.ts`, `src/meta/app/battleBridge.ts` (заглушка),
  `src/ui/meta/screens/CampaignMap.ts`, `src/ui/meta/screens/SettingsModal.ts`,
  а также **stub-файлы** для будущих спринтов: `LootFlow.ts`, `Hangar.ts`, `Shop.ts`,
  `ProgressRoad.ts`, `Achievements.ts`, `League.ts` (каждый экспортирует корректный
  минимальный `mount`/`openLootFlow`-API-заглушку, чтобы router собирался).
- **Не трогает:** `src/meta/storage/**`, `src/meta/config/**`, `src/meta/logic/**`,
  `src/meta/store/**`, `src/ui/meta/theme.css`, `components/**`, `src/game/**`.
- **Задачи:**
  1. `index.html`: добавить `<div id="ui-root"></div>` рядом с `#game` (внутри `#app` или после,
     сохранив `#rotate-overlay`); `main.ts`: `await storage.init()` → `new MetaStore` →
     `createMetaApp`; показывать loading до `store.init()`, шрифты грузить параллельно.
     Phaser-игру в этом спринте ещё не создавать (это S11), `#game` скрыт CSS.
  2. `contracts.ts` по §4.6. `battleBridge.ts` — заглушка `createBattleLauncher(): BattleLauncher`
     (лог/no-op), чтобы `main.ts` собирался.
  3. `MetaApp`: loading gate, router с lazy/dynamic импортом экранов (stub-файлы уже есть),
     переключение `body.dataset.appScreen`, глобальные обработчики `battle.onBattleEnd`
     (вызывает `applyBattleResult` + `openLootFlow`), `onExitRequest`, `onOpenSettingsRequest`,
     `startBattle` через `buildBattleRequest(progress)`.
  4. `CampaignMap.ts` по §3.1 ТЗ: верхняя панель (настройки, звезда уровня + XP → прогресс,
     капсулы кристаллов/монет), извилистая дорога 30 узлов (стилизованный SVG/CSS, биомы
     каждые 10 уровней, пройденные/текущий с мини-танком/закрытые, босс каждый 5-й,
     подарок каждый 4-й/10-й), правый блок (сундук `0/4` с пульсацией и кликом
     `ctx.showChestFlow('map')`, кнопка «АНГАР» с точкой, большая зелёная кнопка `▶ N`),
     нижний блок («МАГАЗИН» с точкой, тизеры «ВЫЖИВАНИЕ (Откроется на ур. 5)» и
     «ТУРНИР БОТОВ (Нужно 2 танка)» с прогрессом, значок винстрика `🔥 N`).
  5. `SettingsModal.ts`: слайдеры громкости музыки/эффектов, язык ru/en, вибрация, тряска,
     кнопка сброса прогресса с подтверждением (`store.resetProgress()`); закрытие/изменение
     через `store.updateSettings`, при закрытии `void store.flushSettings()`; адаптив.
  6. Stub-экраны: `Hangar`, `Shop`, `ProgressRoad`, `Achievements`, `League` — простой
     placeholder с заголовком и кнопкой «Назад»; `LootFlow.ts` — заглушка `openLootFlow`,
     которая сразу вызывает `onAction('menu')` (или показывает простое сообщение).
- **Критерии приёмки:**
  - при загрузке виден экран загрузки, затем карта; кнопка «Играть» не видна до `ready`;
  - все экраны маршрутизируются (заглушки открываются/закрываются, `destroy()` чистит);
  - настройки меняются, сохраняются с debounce, после перезагрузки страницы восстанавливаются
    (локально); сброс прогресса работает и возвращает дефолт;
  - карта адаптивна под мобильный ландшафт 640×360+ и десктоп; нет горизонтального скролла body;
  - `typecheck/build/test` зелёные; в консоли нет ошибок.
- **Проверки:** ручной smoke (`npm run dev`): загрузка → карта → настройки → перезагрузка;
  `npm run typecheck`, `npm run build`, `npm test`.

---

### S7 — Loot Flow: победа/поражение и открытие сундука

- **Цель:** 3-шаговая анимация получения награды и переиспользуемое открытие сундуков.
- **Соответствие ТЗ:** M3 (экран победы и сундуки), §3.2.
- **Зависит от:** S4 (UI-kit), S5 (store), S6 (contracts, stub `LootFlow.ts`).
- **Владеет файлами:** `src/ui/meta/screens/LootFlow.ts` (заменяет stub целиком).
- **Не трогает:** все остальные файлы (включая `MetaApp.ts`).
- **Задачи:**
  1. Реализовать `openLootFlow(options)` по §4.6:
     - `battle-win`: фиолетово-золотая карточка «ПОБЕДА», лента, светящийся пульсирующий сундук,
       монеты/XP/уровень из `summary`, кнопка «ОТКРЫТЬ»;
     - шаг 2: затемнение с фиолетовым паттерном, 3 карты `?` (розовая/синяя/розовая), кнопка
       «ОТКРЫТЬ»/клик по картам; лут получается через `ctx.store.openChest('battle')`
       (если `null` — безопасно закрыть/сообщить);
     - шаг 3: CSS 3D-переворот карт с каскадом, вспышки, показ наград (монеты `xN`,
       карточки танка `НАЗВАНИЕ xN`, оружие/детали `xN`), кнопка «ЗАКРЫТЬ»;
     - после закрытия: «ДАЛЬШЕ» → `onAction('next')`, «В МЕНЮ» → `onAction('menu')`;
     - `battle-lose`: карточка поражения, утешительные монеты из `summary`, «ПОВТОРИТЬ» (`retry`) /
       «В МЕНЮ» (`menu`);
     - `chest`: для сундуков карты/магазина — карты `?` → переворот → «ЗАКРЫТЬ» (`close`).
  2. Анимации на CSS (transform/opacity), без тяжёлых библиотек; учитывать
     `prefers-reduced-motion`; блокировать клики под модалкой; корректный `destroy()`.
  3. Все тексты/иконки/цвета — через UI-kit и конфиги; маппинг `LootCard` в подписи/иконки.
- **Критерии приёмки:** все 3 режима работают; награды начисляются ровно один раз (повторный
  клик по «ОТКРЫТЬ» не открывает сундук дважды); после `destroy()` нет висящих таймеров/слушателей;
  `typecheck/build/test` зелёные; визуально читаемо на 640×360.
- **Проверки:** ручной smoke через временную точку входа/после S11 (или вызов `openLootFlow` с
  мок-store в консоли), `typecheck`, `build`.

---

### S8 — Ангар и модалка «Оружие и Мастерство»

- **Цель:** экран прокачки танков и оружия — главный экран траты валюты.
- **Соответствие ТЗ:** M4, §3.3–3.4.
- **Зависит от:** S3, S4, S5, S6 (contracts + stub `Hangar.ts`).
- **Владеет файлами:** `src/ui/meta/screens/Hangar.ts` (заменяет stub),
  `src/ui/meta/screens/WeaponModal.ts` (новый).
- **Не трогает:** остальные файлы (UI-kit, store, MetaApp).
- **Задачи:**
  1. `Hangar.ts` (`mount`):
     - подиум: крупный `tankSvg(selectedTankId)`, свечение, 5 звёзд;
     - полоса 6 иконок оружия под танком (4 открыты, 2 закрыты замком с подписью `2★`/`3★`);
       клик открывает `WeaponModal`; выбранное оружие для боя (`store.selectWeapon`);
     - правая панель: имя + Рейтинг Мощи, прогресс до следующей звезды, 3 параметра
       (Броня HP / Урон / Топливо) с зелёным превью `+N` из `getTankUpgradePreview`, цена в
       монетах и большая зелёная 3D-кнопка «УЛУЧШИТЬ» (`store.upgradeTank`); disabled если
       нельзя/максимум;
     - нижняя карусель 5 танков (мини-SVG, имя, звёзды/уровень, кнопка «КУПИТЬ» с ценой для
       закрытых → `store.buyTank`; выбор открытого → `store.selectTank`);
     - левый сайдбар: «ПРОГРЕСС», «ДОСТИЖЕНИЯ», «РЕЙТИНГ» (`ctx.navigate`), «Назад» на карту,
       красные точки по селекторам;
     - подписка на store и перерисовка при изменении; `destroy()`.
  2. `WeaponModal.ts`: правая часть — 6 пушек выбранного танка (иконка, имя, 5 ромбиков
     уровня, цена в шестерёнках, «УЛУЧШИТЬ» → `store.upgradeWeapon`), левая — шкала `0/30`,
     6 карточек бонусов мастерства с подсветкой активных; закрытие через `Modal`/`createModal`,
     кнопка «ВЫБРАТЬ» для оружия; обновление после апгрейда; `destroy()`.
  3. Все числа/лейблы из конфигов/логики, без дублирования формул в UI.
- **Критерии приёмки:** апгрейд танка/оружия списывает валюту и обновляет статы/мощь/превью;
  покупка танка разблокирует его и переключает; звёзды/замки пушек соответствуют прогрессу;
  мастерство `0/30` и бонусы считаются верно; модалка закрывается и чистит ресурсы;
  `typecheck/build/test` зелёные; адаптив 640×360+.
- **Проверки:** ручной smoke (после S6/S11 или через `store` в консоли), `typecheck`, `build`.

---

### S9 — Магазин (сундуки и карточки)

- **Цель:** экран магазина с двумя вкладками и покупками.
- **Соответствие ТЗ:** M5 (часть: магазин), §3.6.
- **Зависит от:** S3, S4, S5, S6 (contracts + stub `Shop.ts`).
- **Владеет файлами:** `src/ui/meta/screens/Shop.ts` (заменяет stub).
- **Не трогает:** остальные файлы.
- **Задачи:**
  1. Вкладка «СУНДУКИ»: бесплатный сундук (готов по 4 часам/3 боям, таймер/прогресс, красная
     точка), героический (10 кристаллов), эпический (20 кристаллов); клик →
     `ctx.showChestFlow('free'|'heroic'|'epic')`; при недоступности кнопка disabled/подсказка.
  2. Вкладка «КАРТОЧКИ»: 3 карточки из `progress.shop.cards` (танк/оружие, количество, цена в
     монетах, «КУПИТЬ» → `store.buyShopCard`, купленная помечается), таймер до обновления
     (`refreshAt`) и прогресс «боёв до обновления», вызов `store.refreshShop()` при монтировании
     и по таймеру; тикер очищается в `destroy()`.
  3. Верхняя панель валют (кристаллы/монеты/детали), кнопка «Назад» на карту, заголовок;
     подписка на store, обновление значений.
- **Критерии приёмки:** покупки списывают валюту корректно, повторная покупка той же карточки
  невозможна, таймер обновления работает без утечек, сундуки открываются через общий LootFlow;
  `typecheck/build/test` зелёные; адаптив.
- **Проверки:** ручной smoke, `typecheck`, `build`.

---

### S10 — Шкала прогресса, Достижения, Лига

- **Цель:** три экрана прогрессии/соревнования из левого сайдбара.
- **Соответствие ТЗ:** M5 (часть), §3.5, §5.
- **Зависит от:** S3, S4, S5, S6 (contracts + stubs `ProgressRoad.ts`, `Achievements.ts`, `League.ts`).
- **Владеет файлами:** `src/ui/meta/screens/ProgressRoad.ts`, `Achievements.ts`, `League.ts`
  (заменяют stubs).
- **Не трогает:** остальные файлы.
- **Задачи:**
  1. `ProgressRoad.ts`: горизонтальная лента уровней игрока с наградами (монеты/кристаллы/
     сундук/разблокировка класса), текущий уровень/XP, готовые награды подсвечены зелёной
     «ЗАБРАТЬ» (`store.claimProgressReward`), автопрокрутка к текущему уровню; кнопка «Назад»;
     заголовок.
  2. `Achievements.ts`: список 4 достижений с прогресс-барами (`progress/target`), наградой и
     кнопкой «ЗАБРАТЬ» (`store.claimAchievement`); забранные/неготовые состояния; «Назад».
  3. `League.ts`: звание/лига по прогрессу (`getLeague`), локальная таблица 10–15 соперников +
     строка игрока (`getLeagueTable`), подсветка игрока; «Назад».
  4. Все экраны подписываются на store, корректно чистят подписки/интервалы.
- **Критерии приёмки:** награды забираются один раз, прогресс обновляется реактивно; лига
  меняется при росте мощи/уровней; таблица детерминирована; `typecheck/build/test` зелёные;
  адаптив.
- **Проверки:** ручной smoke, `typecheck`, `build`.

---

### S11 — Интеграция с боем (Phaser Bridge, статы, статистика, настройки)

- **Цель:** связать HTML-меню с реальным боем на Phaser и передавать мета-прогресс в бой/из боя.
- **Соответствие ТЗ:** M1 (связь `GameScene` с сохранением), техническая часть M3.
- **Зависит от:** S1, S5, S6, существующего `GameScene`.
- **Владеет файлами:** `src/meta/app/battleBridge.ts` (заменяет заглушку),
  `src/game/GameScene.ts`, `src/game/config.ts` (при необходимости),
  `src/game/view/AudioService.ts`, `src/main.ts` (если нужны правки boot/подписок),
  `src/game/platform/PlatformAdapter.ts` (только если нужно аккуратно пометить legacy).
- **Не трогает:** UI-экраны, `MetaApp.ts` (кроме случая, если контракт требует — согласовать
  через отчёт), `src/meta/logic/**`, `src/meta/config/**`, storage.
- **Задачи:**
  1. `battleBridge.ts`: реализовать `createBattleLauncher(): BattleLauncher` (см. §4.6–4.7):
     ленивое создание Phaser-игры (`createGame('game')`) при первом бою; хранение текущего
     `BattleStartRequest`; `startBattle` показывает `#game`, ставит `data-app-screen="battle"`,
     запускает/перезапускает `GameScene` с запросом; `exitBattle` скрывает/останавливает игру и
     возвращает `data-app-screen="menu"`; события `onBattleEnd`, `onExitRequest`,
     `onOpenSettingsRequest`; `applySettings`.
  2. `GameScene` в мета-режиме:
     - не показывать стартовое меню и старый Phaser-результат; старт сразу с запросом;
     - применить `BattleModifiers`: HP игрока/врага, множитель урона игрока/врага, топливо,
       длину предпросмотра прицела, золотой скин; `enemyScaling` врага; маппинг `weaponId`
       (`battleWeaponId ?? 'bazooka'`, уровень оружия → урон/радиус для совпавшего боевого оружия);
     - уровень кампании 1..30 → `LEVELS[(level-1) % LEVELS.length]` + номер уровня в HUD/аналитике;
     - `BattleResultStats`: считать `damageDealt/damageTaken/turns/durationSec`,
       `maxPlayerHitStreak` (серия попаданий игрока подряд), `acidDrops` (ring-out врага в
       кислоту), `barrelBlastsNearEnemy` (взрывы бочек, задевшие врага); на `BATTLE_END` —
       `emitBattleEnd({ outcome, stats })` без старого result-слоя;
     - пауза: «Выход» → `onExitRequest`; «Настройки» → `onOpenSettingsRequest` (HTML-модалка);
       «Продолжить/Заново» работают как раньше;
     - настройки из `StorageService` (`game_settings`): применить при старте боя и по
       `applySettings`; убрать/отключить старый Phaser-оверлей настроек в мета-режиме, чтобы
       не было двух источников правды.
  3. `AudioService`: `setMusicVolume(volume)`/`setSfxVolume(volume)` (0 — тишина), совместимые
     `setMusicEnabled/setSoundEnabled`; `main.ts`/`GameScene` применяют `GameSettings` из store.
  4. Сохранить существующие аналитические события и стабильность рестартов (10 рестартов без
     утечек/ошибок консоли).
- **Критерии приёмки:**
  - из карты «Играть» запускает бой на Phaser поверх/вместо меню, победа/поражение возвращают
    HTML-модалку результата (LootFlow), «ДАЛЬШЕ»/«ПОВТОРИТЬ»/«В МЕНЮ» работают;
  - прокачанный танк заметно сильнее в бою (HP/урон/топливо/прицел), враг масштабируется по
    уровню кампании; золотой скин/мастерство применяются;
  - статистика боя доходит до `BattleResultStats` (проверить в консоли/тесте);
  - настройки из меню применяются в бою (громкость/тряска), пауза/выход/рестарт стабильны;
  - `typecheck/build/test` зелёные; ручной smoke полного цикла «меню → бой → победа → сундук →
    дальше → меню».
- **Проверки:** ручной smoke, 10 рестартов, `typecheck`, `build`, `test`.

---

### S12 — Финальная интеграция, уведомления, VK QA и документация

- **Цель:** довести всё до цельного продукта, закрыть уведомления/винстрик/документы и проверить VK-сценарии.
- **Соответствие ТЗ:** M6 + приёмка всего `main-menu.md` и VK-требований.
- **Зависит от:** S7–S11.
- **Владеет файлами:** `src/meta/app/MetaApp.ts`, `src/meta/app/contracts.ts`,
  `src/ui/meta/theme.css` (точечные правки), `src/ui/meta/screens/CampaignMap.ts` (точки/стрик),
  `index.html`, `src/main.ts`, `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `README.md` (кратко).
- **Не трогает:** `src/game/core/**` без необходимости; storage-контракт не меняет.
- **Задачи:**
  1. Проверить, что все экраны подключены к router (не заглушки), `ScreenContext` и
     `LootFlow`-контракты согласованы; при расхождениях исправить в `MetaApp.ts`/экранах.
  2. Красные точки уведомлений на всех кнопках (Ангар/Магазин/Прогресс/Достижения) через
     селекторы S3; винстрик `🔥 N` и множитель на карте; сундук `4/4` пульсирует и открывается.
  3. VK QA-чек: прогнать чек-лист §3 (моки/реальный local), проверить `version/updatedAt`/размер
     JSON, debounce/flush при закрытии настроек и `pagehide`, fallback при ошибке, загрузочный
     экран, отсутствие обращений к VK до `init`.
  4. Проверить адаптив мобильного ландшафта (640×360, 844×390, десктоп), safe-area, что
     `#rotate-overlay` работает в портрете, `#ui-root` не ломает canvas, нет горизонтального скролла.
  5. Проверить игру на GitHub Pages-сборке (`npm run build`, `npm run preview`), бюджет бандла
     (сравнить размер `dist/assets/*.js` gzip с ориентиром ≤ ~450–500 KB), отсутствие ошибок в
     консоли, 10 рестартов боя.
  6. Обновить `docs/ARCHITECTURE.md` (новая схема: meta-слой, StorageService, MetaStore, UI),
     `CHANGELOG.md`, кратко `README.md` (как открыть меню/настройки/сброс).
  7. Финальный отчёт: что реализовано, какие пункты `main-menu.md` покрыты, какие ограничения
     (например, сигнатурные оружия, чья боевая механика не входила в спринты), что нужно
     проверить в реальном VK Mini App.
- **Критерии приёмки:** полный сценарий из §1 `main-menu.md` проходится вручную без ошибок;
  все проверки зелёные; чек-лист VK §3 закрыт; документация обновлена.
- **Проверки:** `npm run typecheck`, `npm run build`, `npm test`, ручной smoke по сценарию
  «старт → загрузка → карта → бой → победа → сундук → ангар/апгрейд → магазин → прогресс/
  достижения → настройки → перезагрузка (прогресс сохранился) → сброс».

---

## 7. Правила владения файлами (сводка)

| Файл/зона | Владелец | Кто ещё читает | Кто НЕ редактирует |
| --- | --- | --- | --- |
| `src/meta/types.ts`, `defaults.ts` | S0 | все | все, кроме S0/S12 (через отчёт) |
| `package.json`, `package-lock.json` | S1 | все | остальные |
| `src/meta/storage/**` | S1 | S5/S6/S11 | остальные |
| `src/meta/config/**` | S2 | S3–S11 | остальные |
| `src/meta/logic/**` | S3 | S5–S11 | остальные |
| `src/ui/meta/theme.css`, `dom.ts`, `icons.ts`, `tankSvg.ts`, `index.ts`, `components/**` | S4 | S6–S10 | S6–S10, S12 (кроме точечных правок) |
| `src/meta/store/**` | S5 | S6–S11 | остальные |
| `index.html`, `src/main.ts` (shell boot), `MetaApp.ts`, `contracts.ts`, `CampaignMap.ts`, `SettingsModal.ts` | S6 | все | S7–S10 (S11 трогает `main.ts`/`MetaApp.ts` только при необходимости и после S6) |
| `src/ui/meta/screens/LootFlow.ts` | S7 | S6/S12 | остальные |
| `src/ui/meta/screens/Hangar.ts`, `WeaponModal.ts` | S8 | S6/S12 | остальные |
| `src/ui/meta/screens/Shop.ts` | S9 | S6/S12 | остальные |
| `src/ui/meta/screens/ProgressRoad.ts`, `Achievements.ts`, `League.ts` | S10 | S6/S12 | остальные |
| `src/meta/app/battleBridge.ts`, `src/game/GameScene.ts`, `src/game/view/AudioService.ts` | S11 | все | S7–S10 |
| `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `README.md`, финальные правки интеграции | S12 | все | остальные |

Если агенту нужна правка в чужом файле — он пишет об этом в отчёте и не трогает файл сам.

---

## 8. Definition of Done для каждого спринта

- [ ] Изменены только файлы из поля «Владеет файлами» (или причины отклонения описаны в отчёте).
- [ ] `npm run typecheck` — без ошибок.
- [ ] `npm run build` — без ошибок.
- [ ] `npm test` (или тесты своего модуля) — зелёные; для чистой логики есть новые тесты.
- [ ] Ручной smoke (для UI/интеграции): сценарий из критериев приёмки пройден, консоль чистая.
- [ ] Числа/тексты вынесены в конфиги/константы; нет новых зависимостей (кроме S1).
- [ ] Нет утечек слушателей/таймеров/твинов при `destroy()`/рестарте.
- [ ] Отчёт по шаблону ниже.

### Шаблон отчёта саб-агента

```text
Спринт: S<N> — <название>
1. Изменённые файлы: ...
2. Что именно изменилось: ...
3. Как проверить вручную: ...
4. Какие проверки запускались и результат: typecheck / build / test / smoke
5. Риски, ограничения, отклонения от контракта (если есть): ...
```

---

## 9. Что явно вне рамок спринтов (чтобы не раздувать задачи)

- Полная боевая реализация сигнатурных оружий (лёд, напалм, ракеты, бункер-бастер и т.п.) —
  мета-конфиги, уровни и UI-прокачка делаются, но в бою используются только существующие
  механики `bazooka/grenade/shotgun` (через `battleWeaponId`), остальные id — мета-уровень/UI
  с fallback на базуку. Если понадобится боевая механика — отдельный спринт после S12.
- Реальный сервер/облачные лиги, VK Ads/платежи, публикация в VK Mini Apps — вне рамок;
  готовим совместимость по storage/init и проверяем локально + моками.
- Генерация PNG-карточки «Поделиться танком» — опциональный пункт §5 ТЗ, не входит в S0–S12;
  можно добавить отдельным спринтом S13 при желании.
- Внешние ассеты/шрифты — не добавляем; всё SVG/Canvas/CSS, шрифт Rubik уже локальный.
