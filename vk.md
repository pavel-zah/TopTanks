# Инструкция для ИИ-агента: подготовка HTML5-игры к публикации в VK Игры

> **Цель:** Адаптировать кодовую базу, ассеты и сборку HTML5-игры так, чтобы она полностью соответствовала техническим требованиям и правилам модерации платформы **VK Игры** (`dev.vk.ru/ru/games`).

---

## 1. Архитектурные и технические требования

Перед интеграцией SDK проверь и исправь базовые технические аспекты проекта:

1. **Работа внутри `<iframe>` и HTTPS:**
   - Все ресурсы (скрипты, стили, изображения, аудио, шрифты, JSON) должны загружаться по **относительным путям** (`./assets/...`), без жёсткой привязки к корню домена (`/assets/...`) и без смешанного контента (`http://`).
   - Убери зависимости от внешних CDN (Google Fonts, внешние CDN скриптов и т.д.) — бандли всё локально, чтобы избежать блокировок и задержек загрузки.
2. **Адаптивность и управление экраном:**
   - Игра должна корректно отображаться на всех платформах: **Desktop (vk.com)**, **Mobile Web (m.vk.com)**, **VK iOS** и **VK Android**.
   - Отключи системный скролл, зум, выделение текста и контекстное меню на игровом канвасе:
     ```css
     html, body {
       margin: 0;
       padding: 0;
       width: 100%;
       height: 100%;
       overflow: hidden;
       user-select: none;
       -webkit-user-select: none;
       touch-action: none;
     }
     ```
   - Учитывай безопасные зоны (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`) на мобильных устройствах, чтобы важные элементы UI не перекрывались системной «чёлкой» или шапкой VK.
3. **Чистота консоли и стабильность:**
   - В консоли браузера не должно быть необработанных исключений (`Uncaught Error`, `Unhandled Promise Rejection`) и ошибок 404.
   - Обязательно оберни обращения к `localStorage` / `sessionStorage` в `try { ... } catch (e) {}`, так как в iframe (особенно в Safari/iOS) доступ к ним может быть ограничен.
4. **Производительность и загрузка:**
   - Обеспечь отображение экрана загрузки (прелоадера) при старте игры. Пользователь не должен видеть пустой белый или чёрный экран.

---

## 2. Обязательная интеграция VK Bridge

Для взаимодействия с платформой используется библиотека `@vkontakte/vk-bridge`.

### 2.1. Подключение
Установи через npm:
```bash
npm install @vkontakte/vk-bridge
```
Либо подключи локально/через скрипт в `<head>` файла `index.html`:
```html
<script src="https://unpkg.com/@vkontakte/vk-bridge/dist/browser.min.js"></script>
```
*(Предпочтительно устанавливать через npm и включать в бандл).*

### 2.2. Инициализация (КРИТИЧНО ДЛЯ МОДЕРАЦИИ)
Вызов `VKWebAppInit` **обязателен** при запуске приложения. Без него игра не пройдёт модерацию, а на мобильных устройствах не скроется системный экран загрузки.

```javascript
import bridge from '@vkontakte/vk-bridge';

async function initVK() {
  try {
    await bridge.send('VKWebAppInit');
    console.log('VK Bridge initialized');
  } catch (error) {
    console.warn('VKWebAppInit error (возможно, запуск вне VK):', error);
  }
}
```
> **Важно:** Вызывай `VKWebAppInit` как можно раньше, сразу после загрузки основного скрипта. Не блокируй запуск игры, если `VKWebAppInit` вернул ошибку (это позволит локально тестировать игру в браузере).

### 2.3. Обработка сворачивания и потери фокуса (КРИТИЧНО ДЛЯ МОДЕРАЦИИ)
При сворачивании приложения, переключении вкладки или открытии системного окна VK игра **обязана**:
1. Поставить геймплей на паузу.
2. Отключить весь звук (музыку и SFX).

Реализуй подписку на события VK Bridge и браузера:
```javascript
bridge.subscribe((event) => {
  if (!event.detail) return;
  const { type } = event.detail;

  if (type === 'VKWebAppViewHide') {
    pauseGameAndMuteAudio();
  } else if (type === 'VKWebAppViewRestore') {
    resumeAudioIfNotMutedByUser();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseGameAndMuteAudio();
  } else {
    resumeAudioIfNotMutedByUser();
  }
});
```

---

## 3. Сохранение прогресса игрока

Не полагайся исключительно на `localStorage` — при игре с разных устройств прогресс должен синхронизироваться через облачное хранилище VK (`VKWebAppStorageSet` / `VKWebAppStorageGet`).

### Правила работы с VK Storage:
- Ключи: только латинские буквы, цифры, `-` и `_`, длина до 100 символов.
- Значения: строки (сериализуй объект сохранения через `JSON.stringify`), размер значения до 4096 байт на один ключ.
- Реализуй **гибридное сохранение** (VK Storage + fallback на `localStorage`):

```javascript
const SAVE_KEY = 'game_save_v1';

export async function saveProgress(dataObj) {
  const value = JSON.stringify(dataObj);
  try {
    localStorage.setItem(SAVE_KEY, value);
  } catch (e) {}

  try {
    await bridge.send('VKWebAppStorageSet', { key: SAVE_KEY, value });
  } catch (e) {
    console.warn('VK Storage save failed:', e);
  }
}

export async function loadProgress() {
  try {
    const res = await bridge.send('VKWebAppStorageGet', { keys: [SAVE_KEY] });
    const item = res.keys?.find((k) => k.key === SAVE_KEY);
    if (item && item.value) {
      return JSON.parse(item.value);
    }
  } catch (e) {
    console.warn('VK Storage load failed, using localStorage:', e);
  }

  try {
    const local = localStorage.getItem(SAVE_KEY);
    return local ? JSON.parse(local) : null;
  } catch (e) {
    return null;
  }
}
```

---

## 4. Интеграция рекламы и монетизации

Если в игре предусмотрена реклама, используй **только** официальные методы VK Bridge. Сторонние рекламные сети (AdSense, Yandex Ads и др.) **строго запрещены** правилами VK.

### 4.1. Межстраничная (Interstitial) и с вознаграждением (Rewarded) реклама
1. Перед показом рекомендуется проверить доступность через `VKWebAppCheckNativeAds`.
2. На время показа рекламы **обязательно** ставь игру на паузу и выключай звук. После закрытия (в `finally`) возвращай звук (если пользователь сам его не выключил).
3. Всегда обрабатывай ошибки показа: на десктопе или при отсутствии рекламного инвентаря метод может вернуть ошибку — игра не должна зависать.

```javascript
export async function showInterstitialAd() {
  pauseGameAndMuteAudio();
  try {
    const check = await bridge.send('VKWebAppCheckNativeAds', { ad_format: 'interstitial' });
    if (check.result) {
      await bridge.send('VKWebAppShowNativeAds', { ad_format: 'interstitial' });
    }
  } catch (e) {
    console.warn('Interstitial ad error:', e);
  } finally {
    resumeGameAndAudio();
  }
}

export async function showRewardedAd() {
  pauseGameAndMuteAudio();
  try {
    const check = await bridge.send('VKWebAppCheckNativeAds', { ad_format: 'reward' });
    if (!check.result) return false;

    const data = await bridge.send('VKWebAppShowNativeAds', { ad_format: 'reward' });
    return Boolean(data.result); // Выдавать награду ТОЛЬКО если result === true
  } catch (e) {
    console.warn('Rewarded ad error:', e);
    return false;
  } finally {
    resumeGameAndAudio();
  }
}
```

### 4.2. Баннерная реклама (опционально)
```javascript
// Показать баннер внизу экрана
bridge.send('VKWebAppShowBannerAd', { banner_location: 'bottom' }).catch(() => {});

// Скрыть баннер
bridge.send('VKWebAppHideBannerAd').catch(() => {});
```
> **Важно:** Баннер не должен перекрывать кнопки управления или важные элементы интерфейса.

### 4.3. Правила показа рекламы для модерации:
- Не показывай Interstitial-рекламу сразу при первом входе в игру до начала игрового процесса.
- Не навязывай Rewarded-рекламу принудительно — она запускается только по явному действию пользователя (кнопка «Посмотреть рекламу за награду»).
- Награда за Rewarded-рекламу должна выдаваться гарантированно после успешного просмотра (`data.result === true`).

---

## 5. Социальные механики (рекомендуется)

Их наличие не всегда строго обязательно, но значительно повышает удержание и помогает пройти отбор на витрину/фичеринг:
- **Пригласить друзей:** `bridge.send('VKWebAppShowInviteBox')`
- **Поделиться результатом:** `bridge.send('VKWebAppShowWallPostBox', { message: '...' })`
- **Добавить в избранное:** `bridge.send('VKWebAppAddToFavorites')`
- **Рекомендовать игру:** `bridge.send('VKWebAppRecommend')`

Все вызовы социальных методов должны быть обёрнуты в `try/catch` и срабатывать только по клику пользователя.

---

## 6. Правила модерации каталога VK Игры (Критические проверки)

Агент должен проверить код и контент игры на отсутствие следующих нарушений:

1. **Никаких внешних ссылок:** Удали все ссылки на сторонние сайты, магазины (Google Play, App Store, Steam, Яндекс Игры), соцсети (Telegram, Discord, YouTube и др.) и кнопки «Другие игры» на внешних ресурсах.
2. **Никаких упоминаний других платформ:** В текстах, логотипах, спрайтах и коде не должно быть упоминаний конкурентов (например, логотипов Yandex Games, Poki, CrazyGames).
3. **Звук и управление:**
   - В игре должна быть заметная кнопка включения/выключения звука (Mute/Unmute).
   - Звук не должен воспроизводиться до первого взаимодействия пользователя (требование политик автовоспроизведения браузеров).
   - Если игра поддерживает десктоп, проверь удобство управления с мыши/клавиатуры; на мобильных — с тач-экрана.
4. **Язык и шрифты:**
   - Интерфейс должен быть переведён на **русский язык** (без непереведённых заглушек `TODO`, `Lorem ipsum`, английских системных сообщений).
   - Все шрифты должны корректно поддерживать кириллицу.
5. **Контент:**
   - Отсутствие запрещённого контента (18+, азартные игры на реальные деньги, нарушение авторских прав).

---

## 7. Сборка и подготовка к деплою

1. **Конфигурация сборщика (Vite / Webpack / др.):**
   - Установи `base: './'` (для Vite) или `publicPath: './'` (для Webpack), чтобы все пути в итоговом `index.html` были относительными.
2. **Структура финальной папки `dist/` (или `build/`):**
   - В корне папки должен лежать файл `index.html`.
   - Все ассеты, скрипты и стили находятся внутри этой папки.
   - Удали лишние файлы: `.map` (source maps), `.DS_Store`, исходники `.psd`/`.blend`, неиспользуемые ассеты.
3. **Деплой на VK Hosting (опционально):**
   - Если используется хостинг VK, подготовь конфигурацию для `@vkontakte/vk-miniapps-deploy` (`vk-hosting-config.json`):
     ```json
     {
       "static_path": "dist",
       "app_id": 0,
       "endpoints": {
         "mobile": "index.html",
         "mvk": "index.html",
         "web": "index.html"
       }
     }
     ```
     *(Поле `app_id` разработчик подставит из кабинета `dev.vk.ru`).*
   - Либо упакуй содержимое папки `dist/` в ZIP-архив (так, чтобы `index.html` был в корне архива, без вложенной папки `dist/`).

---

## 8. Чеклист графики и метаданных (для карточки в кабинете `dev.vk.ru`)

Подготовь или запроси у пользователя следующие материалы для заполнения карточки игры:
- **Название игры** (на русском языке, без лишних спецсимволов и CAPS LOCK).
- **Краткое и полное описание** (чётко объясняющее геймплей).
- **Иконка приложения:** квадратная, высокого разрешения (например, `512x512` px, PNG, без прозрачных краёв и мелкого текста).
- **Обложки для каталога:** горизонтальная и вертикальная (согласно актуальным полям в разделе «Внешний вид» кабинета разработчика).
- **Скриншоты геймплея:** 3–5 качественных скриншотов реального игрового процесса (без интерфейсных артефактов и чужих логотипов).

---

## 9. Финальный чеклист самопроверки агента

Перед тем как сообщить пользователю о готовности, проверь каждый пункт:

- [ ] `@vkontakte/vk-bridge` установлен и подключён.
- [ ] `VKWebAppInit` вызывается при старте приложения и не ломает локальный запуск.
- [ ] Реализована пауза и отключение звука при `VKWebAppViewHide` и `visibilitychange`.
- [ ] Сохранение прогресса работает через `VKWebAppStorageSet` / `VKWebAppStorageGet` с fallback на `localStorage` в `try/catch`.
- [ ] Реклама (если есть) работает через `VKWebAppShowNativeAds` / `VKWebAppShowBannerAd`, с паузой, отключением звука и обработкой ошибок.
- [ ] Удалены все внешние ссылки, сторонние SDK/реклама и упоминания других площадок.
- [ ] В игре есть кнопка Mute/Unmute и экран загрузки.
- [ ] Все пути в собранном проекте относительные (`./`), сборка проходит без ошибок.
- [ ] В консоли браузера нет ошибок при запуске собранного `dist/index.html`.
- [ ] Игра адаптируется под Desktop (16:9) и Mobile (9:16), нет системного скролла.