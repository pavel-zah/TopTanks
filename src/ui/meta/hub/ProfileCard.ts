// Слот профиля в Top Bar «Живого Хаба» (S6c): аватар (кнопка смены аватара),
// ник, уровень + полоса XP и значок текущей Лиги с местом/трофеями.
// Клик по аватарке или карточке открывает модалку коллекции аватаров.

import { avatarSvg, el, formatNumber } from '../index';
import type { ScreenContext, ScreenHandle } from '../../../meta/app/contracts';
import { getPlayerLevelProgress } from '../../../meta/logic/progression.ts';
import { getLeagueSummary } from '../../../meta/logic/selectors.ts';
import { DEFAULT_AVATAR_ID, DEFAULT_PLAYER_NAME } from '../../../meta/types.ts';
import type { GameProgress } from '../../../meta/types.ts';
import { tr } from '../../../i18n.ts';
import { openAvatarPicker } from './AvatarPicker';

const STYLE_ID = 'tt-s6c-profile-card-styles';
const AVATAR_SIZE = 44;
const DEFAULT_XP_NEEDED = 1;

// Маленький щит лиги: цвет задаётся через currentColor из конфига дивизиона.
const LEAGUE_SHIELD_SVG = `
<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d="M12 2.4 20 5.4V14L12 21.4 4 14V5.4Z" fill="currentColor" stroke="rgba(20,8,50,0.55)" stroke-width="1.4" stroke-linejoin="miter"/>
  <path d="M12 6.2 13.5 9.4 17 9.8 14.4 12.3 15.1 15.8 12 14.1 8.9 15.8 9.6 12.3 7 9.8 10.5 9.4Z" fill="rgba(255,255,255,0.88)"/>
</svg>`;

const PROFILE_CSS = `
.tt-profile {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 auto;
  width: 100%;
  max-width: 280px;
  min-width: 0;
  padding: 1px 8px 1px 1px;
  border: 0;
  border-radius: 10px;
  background: rgba(12, 16, 26, 0.58);
  -webkit-backdrop-filter: blur(4px);
  backdrop-filter: blur(4px);
  box-shadow:
    0 2px 8px rgba(8, 3, 28, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.14);
  -webkit-tap-highlight-color: transparent;
}
.tt-profile__avatar-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-profile__avatar {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 10px;
  filter: drop-shadow(0 2px 4px rgba(8, 3, 28, 0.45));
  transition: transform 0.12s ease, filter 0.12s ease;
}
.tt-profile__avatar svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-profile__avatar-btn:hover .tt-profile__avatar {
  filter: drop-shadow(0 2px 6px rgba(8, 3, 28, 0.5)) brightness(1.1);
  transform: scale(1.05);
}
.tt-profile__avatar-btn:active .tt-profile__avatar {
  transform: scale(0.97);
}
.tt-profile__avatar-btn:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: -2px;
}
.tt-profile__info {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 2px;
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  padding: 1px 2px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: #ffffff;
  font-family: var(--tt-font);
  font-weight: 700;
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.tt-profile__info:focus-visible {
  outline: 3px solid #ffffff;
  outline-offset: -1px;
}
.tt-profile__row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.tt-profile__name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.15;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
}
.tt-profile__info:hover .tt-profile__name {
  color: #ffffff;
}
.tt-profile__level {
  flex: 0 0 auto;
  padding: 1px 6px;
  border: 0;
  border-radius: 6px;
  background: rgba(12, 16, 26, 0.62);
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  line-height: 1.25;
  text-shadow: 0 2px 0 rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.tt-profile__xp {
  position: relative;
  display: block;
  height: 5px;
  overflow: hidden;
  border-radius: 6px;
  background: rgba(12, 16, 26, 0.62);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.45);
}
.tt-profile__xp-fill {
  display: block;
  width: 0%;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(180deg, #a3e635, #65a30d);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4);
  transition: width 0.25s ease;
}
.tt-profile__league {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.2;
}
.tt-profile__shield {
  display: inline-flex;
  flex: 0 0 auto;
  width: 13px;
  height: 13px;
  filter: drop-shadow(0 1px 2px rgba(8, 3, 28, 0.5));
}
.tt-profile__shield svg {
  display: block;
  width: 100%;
  height: 100%;
}
.tt-profile__league-name {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  color: #ffffff;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tt-profile__league-rank {
  flex: 0 0 auto;
  color: #ffffff;
  font-weight: 800;
  white-space: nowrap;
}
.tt-profile__trophies {
  flex: 0 0 auto;
  margin-left: auto;
  color: #ffffff;
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
@media (max-width: 420px) and (min-height: 461px) {
  .tt-profile__trophies {
    display: none;
  }
}
@media (max-height: 460px) {
  .tt-profile {
    gap: 5px;
    padding: 1px 6px 1px 1px;
    border-radius: 12px;
  }
  .tt-profile__avatar-btn {
    width: 30px;
    height: 30px;
  }
  .tt-profile__info {
    gap: 1px;
    padding: 0 1px;
  }
  .tt-profile__row {
    gap: 4px;
  }
  .tt-profile__name {
    font-size: 11.5px;
  }
  .tt-profile__level {
    padding: 0 5px;
    font-size: 9px;
  }
  .tt-profile__xp {
    height: 3px;
  }
  .tt-profile__league {
    gap: 3px;
    font-size: 9.5px;
  }
  .tt-profile__shield {
    width: 11px;
    height: 11px;
  }
  .tt-profile__trophies {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tt-profile__avatar,
  .tt-profile__xp-fill {
    transition: none;
  }
}
`;

function ensureProfileStyles(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = PROFILE_CSS;
  document.head.append(style);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function resolvePlayerName(progress: GameProgress): string {
  const raw = typeof progress.playerName === 'string' ? progress.playerName.trim() : '';
  return raw || tr(DEFAULT_PLAYER_NAME, 'Commander');
}

function resolveAvatarId(progress: GameProgress): string {
  const raw = progress.selectedAvatarId;
  return typeof raw === 'string' && raw.length > 0 ? raw : DEFAULT_AVATAR_ID;
}

/**
 * Слот профиля в Top Bar: аватар, ник, «Ур. N» + полоса XP, значок лиги/ранг/трофеи.
 * Клик по аватарке или карточке открывает модалку коллекции аватаров.
 */
export function mountProfileCard(slot: HTMLElement, ctx: ScreenContext): ScreenHandle {
  ensureProfileStyles();

  let destroyed = false;
  let pickerHandle: ScreenHandle | null = null;

  let lastAvatarId: string | null = null;
  let lastName: string | null = null;
  let lastLevel: number | null = null;
  let lastXpKey = '';
  let lastLeagueKey = '';

  const avatarEl = el('span', {
    className: 'tt-profile__avatar',
    attrs: { 'aria-hidden': 'true' },
  });
  const avatarButtonLabel = tr('Сменить аватар', 'Change avatar');
  const avatarButton = el('button', {
    className: 'tt-profile__avatar-btn',
    attrs: {
      type: 'button',
      'aria-label': avatarButtonLabel,
      title: avatarButtonLabel,
    },
    onClick: handleOpenPicker,
  }, avatarEl);

  const nameEl = el('span', { className: 'tt-profile__name' });
  const levelEl = el('span', { className: 'tt-profile__level' });
  const rowEl = el('span', { className: 'tt-profile__row' }, nameEl, levelEl);

  const xpFillEl = el('span', { className: 'tt-profile__xp-fill' });
  const xpBarEl = el('span', {
    className: 'tt-profile__xp',
    attrs: {
      role: 'progressbar',
      'aria-valuemin': '0',
      'aria-valuemax': String(DEFAULT_XP_NEEDED),
      'aria-valuenow': '0',
      'aria-label': tr('Опыт', 'XP'),
    },
  }, xpFillEl);

  const shieldEl = el('span', {
    className: 'tt-profile__shield',
    attrs: { 'aria-hidden': 'true' },
    html: LEAGUE_SHIELD_SVG,
  });
  const leagueNameEl = el('span', { className: 'tt-profile__league-name' });
  const leagueRankEl = el('span', { className: 'tt-profile__league-rank' });
  const trophiesEl = el('span', { className: 'tt-profile__trophies' });
  const leagueRowEl = el(
    'span',
    { className: 'tt-profile__league' },
    shieldEl,
    leagueNameEl,
    leagueRankEl,
    trophiesEl,
  );

  const infoButton = el('button', {
    className: 'tt-profile__info',
    attrs: { type: 'button' },
    onClick: handleOpenPicker,
  }, rowEl, xpBarEl, leagueRowEl);

  const root = el('div', { className: 'tt-profile' }, avatarButton, infoButton);

  function render(progress: GameProgress): void {
    if (destroyed) {
      return;
    }

    const avatarId = resolveAvatarId(progress);
    if (avatarId !== lastAvatarId) {
      lastAvatarId = avatarId;
      avatarEl.innerHTML = avatarSvg(avatarId, AVATAR_SIZE);
      root.dataset.avatar = avatarId;
    }

    const name = resolvePlayerName(progress);
    if (name !== lastName) {
      lastName = name;
      nameEl.textContent = name;
    }

    const levelInfo = getPlayerLevelProgress(progress);
    const level = Number.isFinite(levelInfo.level) ? Math.max(1, Math.floor(levelInfo.level)) : 1;
    if (level !== lastLevel) {
      lastLevel = level;
      levelEl.textContent = tr(`Ур. ${level}`, `Lv. ${level}`);
      root.dataset.level = String(level);
    }

    const xpForNext =
      Number.isFinite(levelInfo.xpForNext) && levelInfo.xpForNext > 0
        ? levelInfo.xpForNext
        : DEFAULT_XP_NEEDED;
    const xp = Number.isFinite(levelInfo.xp) ? clamp(Math.floor(levelInfo.xp), 0, xpForNext) : 0;
    const xpKey = `${xp}/${xpForNext}`;
    if (xpKey !== lastXpKey) {
      lastXpKey = xpKey;
      const percent = clamp((xp / xpForNext) * 100, 0, 100);
      xpFillEl.style.width = `${percent.toFixed(1)}%`;
      xpBarEl.setAttribute('aria-valuenow', String(xp));
      xpBarEl.setAttribute('aria-valuemax', String(xpForNext));
      xpBarEl.setAttribute(
        'aria-label',
        tr(`Опыт: ${xp} из ${xpForNext}`, `XP: ${xp} of ${xpForNext}`),
      );
      xpBarEl.title = tr(
        `Опыт: ${xp} / ${xpForNext}`,
        `XP: ${xp} / ${xpForNext}`,
      );
    }

    const summary = getLeagueSummary(progress);
    const leagueKey = `${summary.leagueIndex}|${summary.rank}|${summary.trophies}`;
    if (leagueKey !== lastLeagueKey) {
      lastLeagueKey = leagueKey;
      shieldEl.style.color = summary.league.color;
      leagueNameEl.textContent = summary.league.name;
      leagueRankEl.textContent = `#${summary.rank}`;
      trophiesEl.textContent = tr(
        `троф. ${formatNumber(summary.trophies)}`,
        `trophies ${formatNumber(summary.trophies)}`,
      );
      root.dataset.league = String(summary.leagueIndex);
    }

    const aria = tr(
      `Профиль: ${name}, уровень ${level}, лига ${summary.league.name}, место ${summary.rank}. Открыть коллекцию аватаров`,
      `Profile: ${name}, level ${level}, league ${summary.league.name}, rank ${summary.rank}. Open avatar collection`,
    );
    if (infoButton.getAttribute('aria-label') !== aria) {
      infoButton.setAttribute('aria-label', aria);
      infoButton.title = tr(
        'Открыть коллекцию аватаров',
        'Open avatar collection',
      );
    }
  }

  function handleOpenPicker(): void {
    if (destroyed || pickerHandle !== null) {
      return;
    }
    try {
      pickerHandle = openAvatarPicker(ctx, {
        onClose: () => {
          pickerHandle = null;
        },
      });
    } catch (error) {
      console.error('[ProfileCard] openAvatarPicker failed', error);
      pickerHandle = null;
    }
  }

  slot.append(root);
  render(ctx.store.getState().progress);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed) {
      return;
    }
    render(state.progress);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      const picker = pickerHandle;
      pickerHandle = null;
      if (picker) {
        try {
          picker.destroy();
        } catch (error) {
          console.error('[ProfileCard] avatar picker destroy failed', error);
        }
      }
      root.remove();
    },
  };
}
