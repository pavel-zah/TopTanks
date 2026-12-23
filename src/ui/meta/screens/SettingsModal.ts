// Модалка настроек (S6): громкость музыки/эффектов, mute звука, язык ru/en,
// вибрация, тряска экрана и сброс прогресса с подтверждением. Закрытие — через
// «Назад», крестик, Esc или клик по фону; при закрытии настройки немедленно сбрасываются в storage.

import { createButton3D, createModal, el } from '../index';
import { tr } from '../../../i18n.ts';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import type { GameSettings, Language } from '../../../meta/types.ts';

const RESET_CONFIRM_TIMEOUT_MS = 4000;
const STYLE_ID = 'tt-s6-settings-styles';

const SETTINGS_CSS = `
.tt-settings-modal { width: min(540px, 100%); }
.tt-settings { display: flex; flex-direction: column; gap: 12px; }
.tt-settings__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 0;
  border-radius: 12px;
  background: rgba(12, 16, 26, 0.58);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}
.tt-settings__section-title {
  margin: 0;
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__row { display: flex; align-items: center; gap: 10px; min-height: 32px; min-width: 0; }
.tt-settings__label {
  flex: 0 0 auto;
  min-width: 96px;
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__slider {
  flex: 1 1 auto;
  min-width: 0;
  height: 26px;
  accent-color: var(--tt-pink);
  cursor: pointer;
}
.tt-settings__value {
  flex: 0 0 auto;
  width: 44px;
  color: #ffffff;
  font-size: 14px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  text-align: right;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__lang { display: inline-flex; gap: 6px; }
.tt-settings__lang-btn {
  min-height: 32px;
  padding: 4px 14px;
  border: 2px solid rgba(255, 255, 255, 0.24);
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  color: #ffffff;
  font-family: var(--tt-font);
  font-size: 13px;
  font-weight: 800;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  cursor: pointer;
  transition: transform 0.08s ease, border-color 0.12s ease, background 0.12s ease;
  -webkit-tap-highlight-color: transparent;
}
.tt-settings__lang-btn.is-active {
  border-color: #fde047;
  background: rgba(12, 16, 26, 0.78);
  color: #ffffff;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__lang-btn:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }
.tt-settings__toggles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.tt-settings__toggle {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 4px 8px;
  border: 0;
  border-radius: 12px;
  background: rgba(12, 16, 26, 0.58);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
}
.tt-settings__toggle input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.tt-settings__switch {
  position: relative;
  flex: 0 0 auto;
  width: 40px;
  height: 22px;
  border: 0;
  border-radius: 6px;
  background: rgba(12, 16, 26, 0.8);
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.28);
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.tt-settings__switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 4px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  transition: transform 0.15s ease, background 0.15s ease;
}
.tt-settings__toggle input:checked + .tt-settings__switch {
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.4);
  background: linear-gradient(180deg, #a3e635, #65a30d);
}
.tt-settings__toggle input:checked + .tt-settings__switch::after {
  transform: translateX(18px);
  background: #ffffff;
}
.tt-settings__toggle input:focus-visible + .tt-settings__switch {
  outline: 3px solid #ffffff;
  outline-offset: 2px;
}
.tt-settings__danger {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 0;
  border-radius: 12px;
  background: rgba(12, 16, 26, 0.58);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
}
.tt-settings__danger .tt-settings__section-title { color: #ffffff; }
.tt-settings__danger-text { margin: 0; color: #ffffff; font-size: 12px; font-weight: 600; line-height: 1.35; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45); }
.tt-settings__status {
  min-height: 16px;
  margin: 0;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.3;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-settings__status.is-error { color: #ffffff; }
.tt-settings__status.is-success { color: #ffffff; }
.tt-settings__danger .tt-settings__footer { justify-content: flex-start; }
.tt-settings__footer { display: flex; justify-content: flex-end; margin-top: 2px; }
.tt-settings__footer--sticky {
  position: sticky;
  bottom: -2px;
  z-index: 1;
  margin-top: 0;
  padding: 6px 0 2px;
  background: linear-gradient(180deg, rgba(12, 16, 26, 0), rgba(12, 16, 26, 0.96) 40%);
}

@media (max-height: 460px) {
  .tt-settings { gap: 8px; }
  .tt-settings__section, .tt-settings__danger { gap: 5px; padding: 6px 10px; }
  .tt-settings__row { min-height: 28px; gap: 8px; }
  .tt-settings__label { min-width: 84px; font-size: 12px; }
  .tt-settings__value { font-size: 12px; width: 38px; }
  .tt-settings__slider { height: 22px; }
  .tt-settings__toggle { min-height: 28px; gap: 6px; padding: 2px 6px; font-size: 12px; }
  .tt-settings__switch { width: 34px; height: 19px; }
  .tt-settings__switch::after { width: 13px; height: 13px; }
  .tt-settings__toggle input:checked + .tt-settings__switch::after { transform: translateX(15px); }
  .tt-settings__lang-btn { min-height: 28px; padding: 3px 10px; font-size: 12px; }
  .tt-settings__danger-text { font-size: 11px; }
}

@media (prefers-reduced-motion: reduce) {
  .tt-settings__lang-btn, .tt-settings__switch, .tt-settings__switch::after { transition: none; }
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
    { className: 'tt-settings__row' },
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
      { className: 'tt-settings__row' },
      el('span', { className: 'tt-settings__label', text: tr('Язык', 'Language') }),
      langGroup,
    ),
    el('div', { className: 'tt-settings__toggles' }, vibrationRow.row, shakeRow.row),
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

  content.append(soundSection, generalSection, dangerSection);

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
