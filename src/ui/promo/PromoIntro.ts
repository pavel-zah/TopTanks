// Промо-ролик при первом запуске игры: полноэкранное muted-видео с кнопкой
// «Пропустить», прогресс-баром и жёстким лимитом 30 секунд.
// Показывается один раз (флаг promoSeen в прогрессе), затем передаёт управление MetaApp.

import promoVideoUrl from '../../assets/promo/toptanks-promo.mp4?url';
import { tr } from '../../i18n.ts';
import './promoIntro.css';

/** Максимальная длительность промо-ролика по ТЗ, мс. */
export const PROMO_MAX_DURATION_MS = 30_000;

/** Если видео не начало играть за это время, показываем кнопку ручного запуска. */
const PROMO_AUTOPLAY_FALLBACK_MS = 2_500;

export interface PromoIntroHandle {
  destroy(): void;
}

export interface PromoIntroOptions {
  /** Куда монтировать оверлей (обычно корень #ui-root). */
  container: HTMLElement;
  /** Вызывается один раз: ролик закончился, пропущен или не смог воспроизвестись. */
  onDone: () => void;
}

function createSkipIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('tt-promo__icon');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M5 5l7 7-7 7M13 5l7 7-7 7');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '3');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

function createSoundIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('tt-promo__icon');
  const speaker = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  speaker.setAttribute('d', 'M4 9h4l5-4v14l-5-4H4z');
  speaker.setAttribute('fill', 'currentColor');
  const wave = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  wave.setAttribute('d', 'M16 8.5a5 5 0 0 1 0 7M18.8 6a8.5 8.5 0 0 1 0 12');
  wave.setAttribute('fill', 'none');
  wave.setAttribute('stroke', 'currentColor');
  wave.setAttribute('stroke-width', '2.4');
  wave.setAttribute('stroke-linecap', 'round');
  wave.classList.add('tt-promo__sound-wave');
  const slash = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  slash.setAttribute('d', 'M5 5l14 14');
  slash.setAttribute('fill', 'none');
  slash.setAttribute('stroke', 'currentColor');
  slash.setAttribute('stroke-width', '2.6');
  slash.setAttribute('stroke-linecap', 'round');
  slash.classList.add('tt-promo__sound-slash');
  svg.append(speaker, wave, slash);
  return svg;
}

/**
 * Показывает полноэкранный промо-ролик. Возвращает handle для принудительного закрытия
 * (например, при destroy MetaApp). onDone не вызывается после destroy.
 */
export function showPromoIntro(options: PromoIntroOptions): PromoIntroHandle {
  const { container, onDone } = options;

  const root = document.createElement('div');
  root.className = 'tt-promo';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', tr('Промо-ролик TopTanks', 'TopTanks promo video'));

  const video = document.createElement('video');
  video.className = 'tt-promo__video';
  video.src = promoVideoUrl;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('muted', '');
  video.setAttribute('preload', 'auto');
  video.setAttribute('aria-hidden', 'true');
  video.tabIndex = -1;

  const topBar = document.createElement('div');
  topBar.className = 'tt-promo__top';

  const brand = document.createElement('span');
  brand.className = 'tt-promo__brand';
  brand.textContent = 'TOP TANKS';

  const controls = document.createElement('div');
  controls.className = 'tt-promo__controls';

  const soundButton = document.createElement('button');
  soundButton.type = 'button';
  soundButton.className = 'tt-promo__sound';
  const soundLabel = document.createElement('span');
  soundLabel.textContent = tr('Звук', 'Sound');
  soundButton.append(createSoundIcon(), soundLabel);

  const skipButton = document.createElement('button');
  skipButton.type = 'button';
  skipButton.className = 'tt-promo__skip';
  const skipLabel = document.createElement('span');
  skipLabel.textContent = tr('Пропустить', 'Skip');
  skipButton.append(skipLabel, createSkipIcon());

  controls.append(soundButton, skipButton);
  topBar.append(brand, controls);

  const fallback = document.createElement('div');
  fallback.className = 'tt-promo__fallback';
  fallback.hidden = true;
  const watchButton = document.createElement('button');
  watchButton.type = 'button';
  watchButton.className = 'tt-promo__watch';
  watchButton.textContent = tr('Смотреть', 'Watch');
  fallback.append(watchButton);

  const progress = document.createElement('div');
  progress.className = 'tt-promo__progress';
  progress.setAttribute('aria-hidden', 'true');
  const progressFill = document.createElement('div');
  progressFill.className = 'tt-promo__progress-fill';
  progress.append(progressFill);

  root.append(video, topBar, fallback, progress);
  container.append(root);

  let finished = false;
  let started = false;
  let rafId = 0;
  let hardStopTimer = 0;
  let autoplayFallbackTimer = 0;

  const stopTimers = (): void => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (hardStopTimer) {
      window.clearTimeout(hardStopTimer);
      hardStopTimer = 0;
    }
    if (autoplayFallbackTimer) {
      window.clearTimeout(autoplayFallbackTimer);
      autoplayFallbackTimer = 0;
    }
  };

  const cleanup = (): void => {
    stopTimers();
    document.removeEventListener('keydown', handleKeydown, true);
    skipButton.removeEventListener('click', handleSkip);
    soundButton.removeEventListener('click', handleSoundToggle);
    watchButton.removeEventListener('click', handleWatch);
    video.removeEventListener('playing', handlePlaying);
    video.removeEventListener('ended', handleEnded);
    video.removeEventListener('error', handleError);
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // Игнорируем ошибки остановки видео в старых WebView.
    }
    root.remove();
  };

  const finish = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    cleanup();
    onDone();
  };

  function handleSkip(): void {
    finish();
  }

  function updateSoundButton(): void {
    const soundOn = !video.muted;
    soundButton.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    soundButton.setAttribute(
      'aria-label',
      soundOn ? tr('Выключить звук', 'Mute sound') : tr('Включить звук', 'Enable sound'),
    );
  }

  function handleSoundToggle(): void {
    // Клик — пользовательский жест, поэтому браузер разрешит звук.
    video.muted = !video.muted;
    updateSoundButton();
    if (!finished) {
      startPlayback();
    }
  }

  function handleEnded(): void {
    finish();
  }

  function handleError(): void {
    // Битое/неподдерживаемое видео не должно блокировать первый запуск.
    finish();
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      finish();
    }
  }

  function handlePlaying(): void {
    started = true;
    fallback.hidden = true;
    if (autoplayFallbackTimer) {
      window.clearTimeout(autoplayFallbackTimer);
      autoplayFallbackTimer = 0;
    }
  }

  function updateProgress(): void {
    if (finished) {
      return;
    }
    const durationSeconds =
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : PROMO_MAX_DURATION_MS / 1000;
    const progressValue = Math.min(1, Math.max(0, video.currentTime / durationSeconds));
    progressFill.style.transform = `scaleX(${progressValue})`;
    rafId = requestAnimationFrame(updateProgress);
  }

  function startPlayback(): void {
    if (finished) {
      return;
    }
    const playResult = video.play();
    if (playResult && typeof playResult.catch === 'function') {
      playResult.catch(() => {
        if (finished) {
          return;
        }
        // Звук не разрешился (например, нет пользовательского жеста) — возвращаем mute,
        // чтобы ролик не замер на паузе, и пробуем запустить снова.
        if (!video.muted) {
          video.muted = true;
          updateSoundButton();
          const retry = video.play();
          if (retry && typeof retry.catch === 'function') {
            retry.catch(() => {
              if (!finished) {
                fallback.hidden = false;
              }
            });
          }
          return;
        }
        fallback.hidden = false;
      });
    }
    if (!rafId) {
      rafId = requestAnimationFrame(updateProgress);
    }
  }

  function handleWatch(): void {
    fallback.hidden = true;
    startPlayback();
  }

  skipButton.addEventListener('click', handleSkip);
  soundButton.addEventListener('click', handleSoundToggle);
  watchButton.addEventListener('click', handleWatch);
  updateSoundButton();
  video.addEventListener('playing', handlePlaying);
  video.addEventListener('ended', handleEnded);
  video.addEventListener('error', handleError);
  document.addEventListener('keydown', handleKeydown, true);

  // Жёсткий лимит: даже если видео зависло или длится дольше, ролик закроется за 30 с.
  hardStopTimer = window.setTimeout(finish, PROMO_MAX_DURATION_MS);
  autoplayFallbackTimer = window.setTimeout(() => {
    autoplayFallbackTimer = 0;
    if (!finished && !started) {
      fallback.hidden = false;
    }
  }, PROMO_AUTOPLAY_FALLBACK_MS);

  startPlayback();

  return {
    destroy(): void {
      if (finished) {
        return;
      }
      finished = true;
      cleanup();
    },
  };
}
