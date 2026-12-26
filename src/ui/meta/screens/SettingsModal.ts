// Модалка настроек (S6): громкость музыки/эффектов, mute звука, язык ru/en,
// вибрация, тряска экрана и сброс прогресса с подтверждением. Закрытие — через
// «Назад», крестик, Esc или клик по фону; при закрытии настройки немедленно сбрасываются в storage.

import { createButton3D, createModal, el } from '../index';
import { tr } from '../../../i18n.ts';
import { addToFavorites, showInviteBox } from '../../../platform/vkPlatform.ts';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import type { GameSettings, Language } from '../../../meta/types.ts';

const RESET_CONFIRM_TIMEOUT_MS = 4000;
const STYLE_ID = 'tt-s6-settings-styles';

const SETTINGS_CSS = `
.tt-modal.tt-settings-modal { width: min(600px, 100%); }
.tt-settings-modal .tt-modal__close {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.9);
  box-shadow: inset 0 0 0 2px rgba(148, 163, 184, 0.3);
}
.tt-settings-modal .tt-modal__close svg { width: 22px; height: 22px; }
.tt-settings-modal .tt-modal__close:hover { background: #1e293b; }
.tt-settings { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.tt-settings__section,
.tt-settings__danger {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 12px;
  background: rgba(30, 41, 59, 0.92);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}
.tt-settings__danger { border-color: rgba(248, 113, 113, 0.34); }
.tt-settings__section-title {
  margin: 0;
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  min-width: 0;
}
.tt-settings__row--lang { min-height: 58px; }
.tt-settings__label {
  flex: 0 0 112px;
  min-width: 0;
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.2;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__slider {
  flex: 1 1 auto;
  min-width: 0;
  height: 40px;
  margin: 0;
  accent-color: #38bdf8;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
  background: transparent;
}
.tt-settings__slider::-webkit-slider-runnable-track {
  height: 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.9);
  box-shadow: inset 0 0 0 2px rgba(148, 163, 184, 0.32);
}
.tt-settings__slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  box-sizing: border-box;
  width: 28px;
  height: 28px;
  margin-top: -8px;
  border: 3px solid #ffffff;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 2px 6px rgba(2, 6, 23, 0.55);
}
.tt-settings__slider::-moz-range-track {
  height: 12px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.9);
  box-shadow: inset 0 0 0 2px rgba(148, 163, 184, 0.32);
}
.tt-settings__slider::-moz-range-thumb {
  box-sizing: border-box;
  width: 28px;
  height: 28px;
  border: 3px solid #ffffff;
  border-radius: 50%;
  background: #38bdf8;
  box-shadow: 0 2px 6px rgba(2, 6, 23, 0.55);
}
.tt-settings__slider:focus-visible { outline: 3px solid #ffffff; outline-offset: 4px; border-radius: 8px; }
.tt-settings__value {
  flex: 0 0 auto;
  width: 80px;
  color: #ffffff;
  font-size: 26px;
  font-weight: 900;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  text-align: right;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__lang { display: inline-flex; gap: 10px; }
.tt-settings__lang-btn {
  min-height: 58px;
  padding: 12px 24px;
  border: 2px solid rgba(148, 163, 184, 0.36);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.72);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 20px;
  font-weight: 800;
  line-height: 1.1;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  cursor: pointer;
  transition: transform 0.08s ease, border-color 0.12s ease, background 0.12s ease, box-shadow 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-settings__lang-btn:active { transform: translateY(2px); }
.tt-settings__lang-btn.is-active {
  border-color: #fbbf24;
  background: rgba(251, 191, 36, 0.16);
  color: #ffffff;
  box-shadow: inset 0 0 0 1px rgba(251, 191, 36, 0.35);
}
.tt-settings__lang-btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }
.tt-settings__toggles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.tt-settings__toggle {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 60px;
  min-width: 0;
  padding: 10px 12px;
  border: 2px solid rgba(148, 163, 184, 0.22);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.68);
  color: #ffffff;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.15;
  text-align: left;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  transition: border-color 0.12s ease, background 0.12s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-settings__toggle input {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: 0;
  opacity: 0;
  pointer-events: none;
}
.tt-settings__switch {
  position: relative;
  flex: 0 0 auto;
  width: 52px;
  height: 30px;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.92);
  box-shadow: inset 0 0 0 2px rgba(148, 163, 184, 0.42);
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.tt-settings__switch::after {
  content: "";
  position: absolute;
  top: 4px;
  left: 4px;
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  transition: transform 0.15s ease, background 0.15s ease;
}
.tt-settings__toggle input:checked + .tt-settings__switch {
  box-shadow: inset 0 0 0 2px rgba(163, 230, 53, 0.65);
  background: linear-gradient(180deg, #a3e635, #65a30d);
}
.tt-settings__toggle input:checked + .tt-settings__switch::after {
  transform: translateX(22px);
  background: #ffffff;
}
.tt-settings__toggle input:focus-visible + .tt-settings__switch {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}
.tt-settings__danger-text {
  margin: 0;
  color: #ffffff;
  font-size: 18px;
  font-weight: 700;
  line-height: 1.4;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__status {
  min-height: 24px;
  margin: 0;
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  line-height: 1.35;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__status.is-error { color: #fca5a5; }
.tt-settings__status.is-success { color: #86efac; }
.tt-settings__footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 0;
}
.tt-settings__danger .tt-settings__footer { justify-content: flex-start; }
.tt-settings .tt-btn {
  min-height: 60px;
  padding: 12px 24px;
  border-radius: 12px;
  font-size: 21px;
  line-height: 1.1;
  letter-spacing: 0.03em;
  white-space: normal;
  text-align: center;
}
.tt-settings__danger .tt-btn,
.tt-settings__footer--sticky .tt-btn { width: 100%; }
.tt-settings__vk-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  min-width: 0;
}
.tt-settings__vk-actions .tt-btn {
  flex: 1 1 220px;
  min-width: 0;
  min-height: 52px;
  padding: 10px 16px;
  border-radius: 12px;
  font-size: 19px;
  line-height: 1.1;
  white-space: normal;
}
.tt-settings__footer--sticky {
  position: sticky;
  bottom: 0;
  z-index: 2;
  margin-top: 0;
  padding: 10px 0 2px;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0), rgba(15, 23, 42, 0.96) 45%);
}

@media (hover: hover) {
  .tt-settings__lang-btn:hover {
    border-color: rgba(203, 213, 225, 0.56);
    background: rgba(30, 41, 59, 0.96);
  }
  .tt-settings__toggle:hover {
    border-color: rgba(203, 213, 225, 0.42);
    background: rgba(30, 41, 59, 0.9);
  }
}

@media (max-width: 520px) {
  .tt-settings__row--lang {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }
  .tt-settings__row--lang .tt-settings__label { flex: 0 0 auto; }
  .tt-settings__row--lang .tt-settings__lang { display: flex; }
  .tt-settings__lang-btn {
    flex: 1 1 0;
    padding-left: 12px;
    padding-right: 12px;
  }
  .tt-settings__row--range {
    flex-wrap: wrap;
    row-gap: 4px;
  }
  .tt-settings__row--range .tt-settings__label { flex: 0 0 auto; }
  .tt-settings__row--range .tt-settings__value {
    order: 2;
    margin-left: auto;
  }
  .tt-settings__row--range .tt-settings__slider {
    order: 3;
    flex: 1 1 100%;
    width: 100%;
  }
  .tt-settings__toggles { grid-template-columns: 1fr; }
  .tt-settings__section,
  .tt-settings__danger {
    gap: 10px;
    padding: 12px;
  }
  .tt-settings .tt-btn {
    padding-left: 14px;
    padding-right: 14px;
    font-size: 20px;
  }
  .tt-settings__vk-actions .tt-btn {
    flex-basis: 100%;
    min-height: 52px;
    padding: 10px 14px;
    font-size: 19px;
  }
}

@media (max-height: 460px) {
  .tt-settings { gap: 8px; }
  .tt-settings__section,
  .tt-settings__danger { gap: 8px; padding: 10px 12px; }
  .tt-settings__row { min-height: 40px; gap: 10px; }
  .tt-settings__row--lang { min-height: 58px; }
  .tt-settings__slider { height: 34px; }
  .tt-settings__toggle { min-height: 58px; gap: 10px; padding: 8px 10px; }
  .tt-settings__danger-text { font-size: 16px; }
  .tt-settings__status { min-height: 22px; font-size: 16px; }
  .tt-settings .tt-btn { min-height: 58px; font-size: 20px; }
  .tt-settings__vk-actions .tt-btn { min-height: 48px; font-size: 18px; }
  .tt-settings__footer--sticky { padding-top: 8px; }
  .tt-settings-modal .tt-modal__close { width: 44px; height: 44px; }
  .tt-settings-modal .tt-modal__close svg { width: 20px; height: 20px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-settings__lang-btn,
  .tt-settings__toggle,
  .tt-settings__switch,
  .tt-settings__switch::after { transition: none; }
  .tt-settings__lang-btn:active { transform: none; }
}
`;

function ensureSettingsStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = SETTINGS_CSS;
  document.head.append(style);
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

function toPercent(volume: number): number {
  return clampPercent(Math.round(volume * 100));
}

interface RangeRowHandle {
  row: HTMLElement;
  input: HTMLInputElement;
  valueEl: HTMLElement;
}

function createRangeRow(labelText: string, inputId: string, initialPercent: number): RangeRowHandle {
  const input = el('input', {
    className: 'tt-settings__slider',
    attrs: {
      id: inputId,
      type: 'range',
      min: '0',
      max: '100',
      step: '1',
      value: String(initialPercent),
      'aria-label': labelText,
    },
  });
  const valueEl = el('span', {
    className: 'tt-settings__value',
    text: `${initialPercent}%`,
  });
  const row = el(
    'div',
    { className: 'tt-settings__row tt-settings__row--range' },
    el('label', {
      className: 'tt-settings__label',
      attrs: { for: inputId },
      text: labelText,
    }),
    input,
    valueEl,
  );
  return { row, input, valueEl };
}

interface ToggleRowHandle {
  row: HTMLElement;
  input: HTMLInputElement;
}

function createToggleRow(labelText: string, inputId: string, checked: boolean): ToggleRowHandle {
  const input = el('input', { attrs: { id: inputId, type: 'checkbox' } });
  input.checked = checked;
  const row = el(
    'label',
    { className: 'tt-settings__toggle', attrs: { for: inputId } },
    input,
    el('span', { className: 'tt-settings__switch', attrs: { 'aria-hidden': 'true' } }),
    el('span', { text: labelText }),
  );
  return { row, input };
}

/**
 * Открывает модалку настроек поверх текущего экрана.
 * createModal сам монтирует её в #meta-modals; container оставлен в сигнатуре для единообразия.
 */
export function openSettingsModal(
  _container: HTMLElement,
  ctx: ScreenContext,
  onClose?: () => void,
): ScreenHandle {
  ensureSettingsStyles();

  const store = ctx.store;
  const initial: GameSettings = store.getState().settings;

  let destroyed = false;
  let closed = false;
  let resetArmed = false;
  let resetting = false;
  let resetTimer: number | null = null;

  const content = el('div', { className: 'tt-settings' });

  const musicRow = createRangeRow(
    tr('Музыка', 'Music'),
    'tt-settings-music',
    toPercent(initial.musicVolume),
  );
  const sfxRow = createRangeRow(
    tr('Эффекты', 'SFX'),
    'tt-settings-sfx',
    toPercent(initial.sfxVolume),
  );
  const soundRow = createToggleRow(
    tr('Звук включён', 'Sound on'),
    'tt-settings-sound',
    !initial.soundMuted,
  );

  const soundSection = el(
    'section',
    { className: 'tt-settings__section' },
    el('h3', { className: 'tt-settings__section-title', text: tr('Звук', 'Sound') }),
    musicRow.row,
    sfxRow.row,
    soundRow.row,
  );

  const langGroup = el('div', {
    className: 'tt-settings__lang',
    attrs: { role: 'group', 'aria-label': tr('Язык', 'Language') },
  });
  const langButtons: Array<{ lang: Language; button: HTMLButtonElement }> = [];
  for (const lang of ['ru', 'en'] as const) {
    const button = el('button', {
      className: 'tt-settings__lang-btn',
      attrs: { type: 'button', 'aria-pressed': String(initial.language === lang) },
      text: lang === 'ru' ? 'Русский' : 'English',
      onClick: () => {
        store.updateSettings({ language: lang });
      },
    });
    langButtons.push({ lang, button });
    langGroup.append(button);
  }

  const vibrationRow = createToggleRow(
    tr('Вибрация', 'Vibration'),
    'tt-settings-vibration',
    initial.vibration,
  );
  const shakeRow = createToggleRow(
    tr('Тряска экрана', 'Screen shake'),
    'tt-settings-shake',
    initial.shake,
  );

  const generalSection = el(
    'section',
    { className: 'tt-settings__section' },
    el('h3', {
      className: 'tt-settings__section-title',
      text: tr('Интерфейс и управление', 'Interface & controls'),
    }),
    el(
      'div',
      { className: 'tt-settings__row tt-settings__row--lang' },
      el('span', { className: 'tt-settings__label', text: tr('Язык', 'Language') }),
      langGroup,
    ),
    el('div', { className: 'tt-settings__toggles' }, vibrationRow.row, shakeRow.row),
  );

  const favoriteButton = createButton3D({
    label: tr('ДОБАВИТЬ В ИЗБРАННОЕ', 'ADD TO FAVORITES'),
    scheme: 'blue',
    size: 'sm',
    icon: 'star',
    className: 'tt-settings__favorite-btn',
    onClick: () => {
      if (closed || destroyed) {
        return;
      }
      void addToFavorites();
    },
  });
  const inviteButton = createButton3D({
    label: tr('ПРИГЛАСИТЬ ДРУГА', 'INVITE FRIEND'),
    scheme: 'blue',
    size: 'sm',
    icon: 'profile',
    className: 'tt-settings__invite-btn',
    onClick: () => {
      if (closed || destroyed) {
        return;
      }
      void showInviteBox();
    },
  });
  const vkSection = el(
    'section',
    { className: 'tt-settings__section' },
    el('h3', {
      className: 'tt-settings__section-title',
      text: tr('ВКонтакте', 'VKontakte'),
    }),
    el(
      'div',
      { className: 'tt-settings__vk-actions' },
      favoriteButton.element,
      inviteButton.element,
    ),
  );

  const statusEl = el('p', {
    className: 'tt-settings__status',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  const resetButton = createButton3D({
    label: tr('Сбросить прогресс', 'Reset progress'),
    scheme: 'red',
    size: 'sm',
    onClick: () => {
      handleResetClick();
    },
  });

  const dangerSection = el(
    'section',
    { className: 'tt-settings__danger' },
    el('h3', {
      className: 'tt-settings__section-title',
      text: tr('Сброс прогресса', 'Reset progress'),
    }),
    el('p', {
      className: 'tt-settings__danger-text',
      text: tr(
        'Будут удалены монеты, кристаллы, шестерёнки, открытые танки и прогресс кампании. Настройки останутся прежними.',
        'Coins, gems, gears, unlocked tanks, and campaign progress will be deleted. Your settings will be kept.',
      ),
    }),
    el('div', { className: 'tt-settings__footer' }, resetButton.element),
    statusEl,
  );

  content.append(soundSection, generalSection, vkSection, dangerSection);

  const modalHandle = createModal({
    title: tr('Настройки', 'Settings'),
    content,
    dismissible: true,
    className: 'tt-settings-modal',
    onClose: () => {
      finishClose();
    },
  });

  const backButton = createButton3D({
    label: tr('Назад', 'Back'),
    scheme: 'neutral',
    size: 'md',
    icon: 'back',
    onClick: () => {
      modalHandle.close();
    },
  });
  content.append(
    el(
      'div',
      { className: 'tt-settings__footer tt-settings__footer--sticky' },
      backButton.element,
    ),
  );

  function setStatus(text: string, kind: '' | 'error' | 'success'): void {
    statusEl.textContent = text;
    statusEl.className = kind ? `tt-settings__status is-${kind}` : 'tt-settings__status';
  }

  function syncControls(next: GameSettings): void {
    const musicPercent = toPercent(next.musicVolume);
    const sfxPercent = toPercent(next.sfxVolume);
    musicRow.input.value = String(musicPercent);
    musicRow.valueEl.textContent = `${musicPercent}%`;
    sfxRow.input.value = String(sfxPercent);
    sfxRow.valueEl.textContent = `${sfxPercent}%`;
    for (const entry of langButtons) {
      const active = next.language === entry.lang;
      entry.button.classList.toggle('is-active', active);
      entry.button.setAttribute('aria-pressed', String(active));
    }
    vibrationRow.input.checked = next.vibration;
    shakeRow.input.checked = next.shake;
    soundRow.input.checked = !next.soundMuted;
  }

  function handleMusicInput(): void {
    const percent = clampPercent(Number(musicRow.input.value));
    musicRow.valueEl.textContent = `${percent}%`;
    store.updateSettings({ musicVolume: percent / 100 });
  }

  function handleSfxInput(): void {
    const percent = clampPercent(Number(sfxRow.input.value));
    sfxRow.valueEl.textContent = `${percent}%`;
    store.updateSettings({ sfxVolume: percent / 100 });
  }

  function handleVibrationChange(): void {
    store.updateSettings({ vibration: vibrationRow.input.checked });
  }

  function handleShakeChange(): void {
    store.updateSettings({ shake: shakeRow.input.checked });
  }

  function handleSoundChange(): void {
    store.updateSettings({ soundMuted: !soundRow.input.checked });
  }

  function clearResetTimer(): void {
    if (resetTimer !== null) {
      window.clearTimeout(resetTimer);
      resetTimer = null;
    }
  }

  function disarmReset(): void {
    clearResetTimer();
    if (resetArmed) {
      resetArmed = false;
      if (!resetting) {
        resetButton.setLabel(tr('Сбросить прогресс', 'Reset progress'));
      }
    }
  }

  function armReset(): void {
    resetArmed = true;
    resetButton.setLabel(tr('Точно сбросить?', 'Confirm reset?'));
    setStatus(
      tr(
        'Нажмите кнопку ещё раз, чтобы подтвердить сброс прогресса.',
        'Press the button again to confirm the progress reset.',
      ),
      '',
    );
    clearResetTimer();
    resetTimer = window.setTimeout(() => {
      resetTimer = null;
      disarmReset();
    }, RESET_CONFIRM_TIMEOUT_MS);
  }

  async function runReset(): Promise<void> {
    resetting = true;
    resetButton.setDisabled(true);
    setStatus(tr('Сбрасываем прогресс…', 'Resetting progress…'), '');
    try {
      await store.resetProgress();
      if (!closed && !destroyed) {
        setStatus(
          tr('Прогресс сброшен. Настройки сохранены.', 'Progress reset. Settings saved.'),
          'success',
        );
      }
    } catch (error) {
      console.error('[SettingsModal] resetProgress failed', error);
      if (!closed && !destroyed) {
        setStatus(
          tr(
            'Не удалось сбросить прогресс. Попробуйте ещё раз.',
            'Could not reset progress. Please try again.',
          ),
          'error',
        );
      }
    } finally {
      resetting = false;
      if (!closed && !destroyed) {
        resetButton.setDisabled(false);
        resetButton.setLabel(tr('Сбросить прогресс', 'Reset progress'));
      }
    }
  }

  function handleResetClick(): void {
    if (resetting) {
      return;
    }
    if (!resetArmed) {
      armReset();
      return;
    }
    disarmReset();
    void runReset();
  }

  function finishClose(): void {
    if (closed) {
      return;
    }
    closed = true;
    unsubscribe();
    clearResetTimer();
    musicRow.input.removeEventListener('input', handleMusicInput);
    sfxRow.input.removeEventListener('input', handleSfxInput);
    vibrationRow.input.removeEventListener('change', handleVibrationChange);
    shakeRow.input.removeEventListener('change', handleShakeChange);
    soundRow.input.removeEventListener('change', handleSoundChange);
    backButton.destroy();
    resetButton.destroy();
    favoriteButton.destroy();
    inviteButton.destroy();
    void store.flushSettings().catch((error) => {
      console.error('[SettingsModal] flushSettings failed', error);
    });
    onClose?.();
  }

  musicRow.input.addEventListener('input', handleMusicInput);
  sfxRow.input.addEventListener('input', handleSfxInput);
  vibrationRow.input.addEventListener('change', handleVibrationChange);
  shakeRow.input.addEventListener('change', handleShakeChange);
  soundRow.input.addEventListener('change', handleSoundChange);

  syncControls(initial);

  const unsubscribe = store.subscribe((state) => {
    if (closed || destroyed) {
      return;
    }
    syncControls(state.settings);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      modalHandle.destroy();
      finishClose();
    },
  };
}
