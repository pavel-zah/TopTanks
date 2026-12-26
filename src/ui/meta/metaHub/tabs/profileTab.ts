// Вкладка «Профиль» единого хаба мета-экранов (R4).
// Сохраняет логику экрана «Рейтинг / Лига» (S9): аватар через openAvatarPicker,
// имя и статистика игрока, текущий дивизион с прогрессом и наградой перехода,
// правила трофеев в модалке и таблица лиги из 20 участников с живым обновлением.

import { avatarSvg, clear, createButton3D, createModal, el, formatNumber, icon } from '../../index';
import type { IconName, ModalHandle } from '../../index';
import type { ScreenContext, ScreenHandle } from '../../../../meta/app/contracts';
import {
  LEAGUE_DIVISIONS,
  LEAGUE_DIVISION_COUNT,
  LEAGUE_TABLE_SIZE,
  MAX_LEAGUE_INDEX,
  PROMOTION_ZONE_SIZE,
  TROPHY_LOSS_PENALTY,
  TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES,
  TROPHY_WIN_BASE,
  TROPHY_WIN_STREAK_BONUS,
  TROPHY_WIN_STREAK_MIN,
  buildLeagueTable,
  getLeagueByIndex,
  getLeagueTableRewardText,
  getLeagueTrophyRange,
} from '../../../../meta/logic/leagues.ts';
import type { LeagueTableRow } from '../../../../meta/logic/leagues.ts';
import { getLeagueSummary } from '../../../../meta/logic/selectors.ts';
import type { LeagueSummary } from '../../../../meta/logic/selectors.ts';
import { DEFAULT_AVATAR_ID, DEFAULT_PLAYER_NAME } from '../../../../meta/types.ts';
import type { GameProgress } from '../../../../meta/types.ts';
import { openAvatarPicker } from '../../hub/AvatarPicker';
import { tr } from '../../../../i18n.ts';
import { showInviteBox, showLeaderBoardBox } from '../../../../platform/vkPlatform.ts';

const AVATAR_ART_SIZE = 76;
const TABLE_AVATAR_SIZE = 44;
const LEAGUE_SHIELD_SIZE = 64;
const AVATAR_BADGE_ICON_SIZE = 16;
const STAT_ICON_SIZE = 22;
const SCORE_ICON_SIZE = 22;
const CROWN_ICON_SIZE = 20;
const RANK_ICON_SIZE = 24;
const TABLE_ZONE_ICON_SIZE = 18;
const PROMO_ICON_SIZE = 20;
const ZONE_ICON_SIZE = 18;
const NOTICE_DURATION_MS = 3200;

const NUMERIC_COLUMN_FROM = 2;

function getTableColumns(): readonly string[] {
  return [tr('Место', 'Rank'), tr('Игрок', 'Player'), tr('Трофеи', 'Trophies')];
}

type TrophyRuleTone = 'win' | 'loss' | 'protect';

interface TrophyRule {
  key: string;
  tone: TrophyRuleTone;
  text: string;
}

/** Компактные правила начисления трофеев; все числа берутся из конфига лиг. */
function getTrophyRules(): readonly TrophyRule[] {
  const protectedNames = TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES.map(
    (index) => LEAGUE_DIVISIONS[index]?.name,
  ).filter((name): name is string => typeof name === 'string' && name.length > 0);
  const protectedText = protectedNames.join(tr(' и ', ' and '));
  const rules: TrophyRule[] = [
    {
      key: 'win',
      tone: 'win',
      text: tr(`Победа: +${TROPHY_WIN_BASE}`, `Victory: +${TROPHY_WIN_BASE}`),
    },
    {
      key: 'streak',
      tone: 'win',
      text: tr(
        `Серия побед: +${TROPHY_WIN_STREAK_BONUS} (с ${TROPHY_WIN_STREAK_MIN}-й победы подряд)`,
        `Win streak: +${TROPHY_WIN_STREAK_BONUS} (from ${TROPHY_WIN_STREAK_MIN} wins in a row)`,
      ),
    },
    {
      key: 'loss',
      tone: 'loss',
      text: tr(`Поражение: -${TROPHY_LOSS_PENALTY}`, `Defeat: -${TROPHY_LOSS_PENALTY}`),
    },
  ];
  if (protectedNames.length > 0) {
    rules.push({
      key: 'protect',
      tone: 'protect',
      text: tr(
        `Без штрафа за поражение: ${protectedText}`,
        `No defeat penalty: ${protectedText}`,
      ),
    });
  }
  return rules;
}

function buildRulesContent(): HTMLElement {
  return el(
    'div',
    { className: 'tt-profile-rules', attrs: { role: 'list' } },
    ...getTrophyRules().map((rule) =>
      el('div', {
        className: `tt-profile-rule tt-profile-rule--${rule.tone}`,
        attrs: { role: 'listitem' },
        text: rule.text,
      }),
    ),
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function resolvePlayerName(progress: GameProgress): string {
  const raw = typeof progress.playerName === 'string' ? progress.playerName.trim() : '';
  return localizeDefaultPlayerName(raw.length > 0 ? raw : DEFAULT_PLAYER_NAME);
}

/** Локализует дефолтное имя «Командир», не меняя сохранённое значение. */
function localizeDefaultPlayerName(name: string): string {
  return name === DEFAULT_PLAYER_NAME ? tr(DEFAULT_PLAYER_NAME, 'Commander') : name;
}

/** Подстраховка имени строки игрока в таблице лиги. */
function resolveLeagueRowName(row: LeagueTableRow): string {
  if (row.name === 'Вы' || row.name === 'You') {
    return tr('Вы', 'You');
  }
  return localizeDefaultPlayerName(row.name);
}

function resolveAvatarId(progress: GameProgress): string {
  const raw = progress.selectedAvatarId;
  return typeof raw === 'string' && raw.length > 0 ? raw : DEFAULT_AVATAR_ID;
}

/** Русская форма слова «трофей» для числа: 1 трофей, 2 трофея, 5 трофеев. */
function pluralizeTrophies(count: number): string {
  const abs = Math.abs(Math.round(count));
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) {
    return 'трофеев';
  }
  if (mod10 === 1) {
    return 'трофей';
  }
  if (mod10 >= 2 && mod10 <= 4) {
    return 'трофея';
  }
  return 'трофеев';
}

function formatTrophies(count: number): string {
  const abs = Math.abs(Math.round(count));
  return tr(
    `${formatNumber(count)} ${pluralizeTrophies(count)}`,
    `${formatNumber(count)} ${abs === 1 ? 'trophy' : 'trophies'}`,
  );
}

/** Английский порядковый номер: 1st, 2nd, 3rd, 11th, 21st. */
function formatOrdinal(value: number): string {
  const abs = Math.abs(Math.round(value));
  const mod100 = abs % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${abs}th`;
  }
  switch (abs % 10) {
    case 1:
      return `${abs}st`;
    case 2:
      return `${abs}nd`;
    case 3:
      return `${abs}rd`;
    default:
      return `${abs}th`;
  }
}

interface StatHandle {
  element: HTMLElement;
  textEl: HTMLElement;
}

function createStat(iconName: IconName, label: string, title: string): StatHandle {
  const textEl = el('span');
  const valueEl = el(
    'span',
    { className: 'tt-profile-stat__value' },
    icon(iconName, STAT_ICON_SIZE),
    textEl,
  );
  const element = el(
    'div',
    {
      className: 'tt-profile-stat',
      attrs: { role: 'group', 'aria-label': title, title },
    },
    valueEl,
    el('span', { className: 'tt-profile-stat__label', text: label }),
  );
  return { element, textEl };
}

/** Монтирует вкладку «Профиль» в контейнер контента MetaHub. */
export function mountProfileTab(container: HTMLElement, ctx: ScreenContext): ScreenHandle {
  let destroyed = false;
  let lastProgress: GameProgress = ctx.store.getState().progress;
  let lastRank: number | null = null;
  let lastLeagueIndex: number | null = null;
  let lastAvatarId: string | null = null;
  let lastName: string | null = null;
  let playerRowEl: HTMLTableRowElement | null = null;
  let scrollRaf: number | null = null;
  let noticeTimer: number | null = null;
  let pickerHandle: ScreenHandle | null = null;
  let rulesModal: ModalHandle | null = null;

  // --- Шапка: игрок слева, лига и прогресс справа ----------------------------

  const avatarArt = el('span', {
    className: 'tt-profile-avatar',
    attrs: { 'aria-hidden': 'true' },
  });
  const avatarBadge = el(
    'span',
    { className: 'tt-profile-avatar-badge', attrs: { 'aria-hidden': 'true' } },
    icon('profile', AVATAR_BADGE_ICON_SIZE),
  );
  const avatarButton = el(
    'button',
    {
      className: 'tt-profile-avatar-btn',
      attrs: {
        type: 'button',
        'aria-label': tr('Сменить аватар', 'Change avatar'),
        title: tr('Сменить аватар', 'Change avatar'),
      },
      onClick: handleOpenPicker,
    },
    avatarArt,
    avatarBadge,
  );

  const nameEl = el('h2', { className: 'tt-profile-name' });
  const headerRankText = el('span');
  const headerRank = el(
    'div',
    {
      className: 'tt-profile-rank-chip',
      attrs: { role: 'group', 'aria-label': tr('Место в таблице лиги', 'League table rank') },
    },
    icon('crown', RANK_ICON_SIZE),
    headerRankText,
  );
  const profileInfo = el('div', { className: 'tt-profile-info' }, nameEl, headerRank);
  const profileCard = el(
    'div',
    {
      className: 'tt-profile-card',
      attrs: { role: 'group', 'aria-label': tr('Профиль игрока', 'Player profile') },
    },
    avatarButton,
    profileInfo,
  );

  const leagueEmblem = el(
    'span',
    { className: 'tt-profile-league-emblem', attrs: { 'aria-hidden': 'true' } },
    icon('league', LEAGUE_SHIELD_SIZE),
  );
  const leagueDot = el('span', {
    className: 'tt-profile-league-dot',
    attrs: { 'aria-hidden': 'true' },
  });
  const leagueNameEl = el('span', { className: 'tt-profile-league-name' });
  const rulesButton = el('button', {
    className: 'tt-profile-rules-btn',
    attrs: {
      type: 'button',
      'aria-label': tr('Правила начисления трофеев', 'Trophy rules'),
      title: tr('Правила начисления трофеев', 'Trophy rules'),
      'aria-haspopup': 'dialog',
    },
    text: '?',
    onClick: handleOpenRules,
  });
  const leagueNameRow = el(
    'div',
    { className: 'tt-profile-league-namerow' },
    leagueDot,
    leagueNameEl,
    rulesButton,
  );
  const leagueFill = el('div', { className: 'tt-progress__fill' });
  const leagueBar = el(
    'div',
    {
      className: 'tt-progress tt-profile-league-bar',
      attrs: {
        role: 'progressbar',
        'aria-label': tr('Прогресс до следующего дивизиона', 'Progress to next division'),
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': '0',
      },
    },
    leagueFill,
  );
  const leagueNextEl = el('div', { className: 'tt-profile-league-next' });
  const leagueProgress = el(
    'div',
    { className: 'tt-profile-league-progress' },
    leagueBar,
    leagueNextEl,
  );
  const leagueInfo = el(
    'div',
    { className: 'tt-profile-league-info' },
    leagueNameRow,
    leagueProgress,
  );
  const leagueCard = el(
    'div',
    {
      className: 'tt-profile-league-card',
      attrs: { role: 'group', 'aria-label': tr('Лига игрока', 'Player league') },
    },
    leagueEmblem,
    leagueInfo,
  );

  const head = el(
    'section',
    {
      className: 'tt-profile-head',
      attrs: { 'aria-label': tr('Профиль и лига', 'Profile and league') },
    },
    profileCard,
    leagueCard,
  );

  // --- Статистика профиля и промо-строка наград ------------------------------

  const trophiesStat = createStat(
    'trophy',
    tr('Трофеи', 'Trophies'),
    tr('Трофеи', 'Trophies'),
  );
  const rankStat = createStat(
    'crown',
    tr('Место', 'Rank'),
    tr('Место в таблице лиги', 'League table rank'),
  );
  const divisionStat = createStat(
    'league',
    tr('Дивизион', 'Division'),
    tr('Дивизион', 'Division'),
  );
  const statsEl = el(
    'div',
    { className: 'tt-profile-stats' },
    trophiesStat.element,
    rankStat.element,
    divisionStat.element,
  );

  const promoLeadText = el('span');
  const promoRewardText = el('span');
  const promoRewardEl = el(
    'span',
    { className: 'tt-profile-promo__reward' },
    icon('gift', PROMO_ICON_SIZE),
    promoRewardText,
  );
  const zoneBadgeEl = el(
    'span',
    {
      className: 'tt-profile-promo__zone',
      attrs: { 'aria-label': tr('Вы в зоне повышения', 'You are in the promotion zone') },
    },
    icon('arrow-up', ZONE_ICON_SIZE),
    el('span', { text: tr('Вы в зоне повышения', 'You are in the promotion zone') }),
  );
  zoneBadgeEl.hidden = true;
  const promoRow = el(
    'div',
    { className: 'tt-profile-promo' },
    el(
      'span',
      { className: 'tt-profile-promo__lead' },
      icon('flag', PROMO_ICON_SIZE),
      promoLeadText,
    ),
    promoRewardEl,
    zoneBadgeEl,
  );

  const metaRow = el('div', { className: 'tt-profile-meta' }, statsEl, promoRow);

  // --- Социальные кнопки ВК: пригласить друга и лидерборд --------------------

  const inviteButton = createButton3D({
    label: tr('ПРИГЛАСИТЬ ДРУГА', 'INVITE FRIEND'),
    scheme: 'blue',
    size: 'sm',
    icon: 'profile',
    className: 'tt-profile-action-btn tt-profile-invite-btn',
    onClick: () => {
      if (destroyed) {
        return;
      }
      void showInviteBox();
    },
  });
  inviteButton.element.title = tr(
    'Пригласить друга в TopTanks',
    'Invite a friend to TopTanks',
  );
  const leaderboardButton = createButton3D({
    label: tr('ЛИДЕРБОРД', 'LEADERBOARD'),
    scheme: 'gold',
    size: 'sm',
    icon: 'trophy',
    className: 'tt-profile-action-btn tt-profile-leaderboard-btn',
    onClick: () => {
      if (destroyed) {
        return;
      }
      void showLeaderBoardBox(lastProgress.meta.trophies);
    },
  });
  leaderboardButton.element.title = tr(
    'Открыть лидерборд ВКонтакте',
    'Open the VK leaderboard',
  );
  const actionsRow = el(
    'div',
    { className: 'tt-profile-actions' },
    inviteButton.element,
    leaderboardButton.element,
  );

  // --- Таблица лиги (20 участников, 3 колонки) -------------------------------

  const tableHead = el(
    'div',
    { className: 'tt-profile-table-head' },
    el('h3', {
      className: 'tt-profile-table-title',
      text: tr('Таблица лиги', 'League table'),
    }),
    el(
      'span',
      { className: 'tt-profile-table-zone' },
      icon('arrow-up', TABLE_ZONE_ICON_SIZE),
      el('span', {
        text: tr(
          `Топ-${PROMOTION_ZONE_SIZE}: зона повышения`,
          `Top ${PROMOTION_ZONE_SIZE}: promotion zone`,
        ),
      }),
    ),
  );

  const colgroup = el(
    'colgroup',
    null,
    el('col', { className: 'tt-profile-col--rank' }),
    el('col', { className: 'tt-profile-col--player' }),
    el('col', { className: 'tt-profile-col--score' }),
  );
  const headRow = el(
    'tr',
    null,
    ...getTableColumns().map((label, index) =>
      el('th', {
        className: index >= NUMERIC_COLUMN_FROM ? 'tt-profile-th--num' : undefined,
        text: label,
        attrs: { scope: 'col' },
      }),
    ),
  );
  const thead = el('thead', null, headRow);
  const tbody = el('tbody');
  const table = el('table', { className: 'tt-profile-table' }, colgroup, thead, tbody);
  const scrollEl = el('div', { className: 'tt-profile-table-scroll' }, table);
  const tablePanel = el(
    'section',
    {
      className: 'tt-profile-table-panel',
      attrs: { 'aria-label': tr('Таблица лиги', 'League table') },
    },
    tableHead,
    scrollEl,
  );

  const noticeEl = el('div', {
    className: 'tt-profile-notice',
    attrs: { role: 'status', 'aria-live': 'polite' },
  });

  const root = el(
    'div',
    { className: 'tt-profile-tab', attrs: { 'data-tab': 'profile' } },
    head,
    metaRow,
    actionsRow,
    tablePanel,
    noticeEl,
  );
  container.append(root);

  // --- Логика вкладки --------------------------------------------------------

  function showNotice(message: string): void {
    if (destroyed) {
      return;
    }
    noticeEl.textContent = message;
    noticeEl.classList.add('is-visible');
    if (noticeTimer !== null) {
      window.clearTimeout(noticeTimer);
    }
    noticeTimer = window.setTimeout(() => {
      noticeTimer = null;
      noticeEl.classList.remove('is-visible');
    }, NOTICE_DURATION_MS);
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
      console.error('[ProfileTab] openAvatarPicker failed', error);
      pickerHandle = null;
    }
  }

  function handleOpenRules(): void {
    if (destroyed || rulesModal !== null) {
      return;
    }
    let modal: ModalHandle | null = null;
    try {
      modal = createModal({
        title: tr('Правила начисления трофеев', 'Trophy rules'),
        content: buildRulesContent(),
        className: 'tt-profile-modal',
        onClose: () => {
          if (rulesModal === modal) {
            rulesModal = null;
          }
        },
      });
      rulesModal = modal;
    } catch (error) {
      console.error('[ProfileTab] createModal failed', error);
      rulesModal = null;
    }
  }

  function createRow(row: LeagueTableRow): HTMLTableRowElement {
    const classes = ['tt-profile-row'];
    if (row.inPromotionZone || row.rank <= PROMOTION_ZONE_SIZE) {
      classes.push('is-promotion');
    }
    if (row.isPlayer) {
      classes.push('is-player');
    }
    if (row.rank >= 1 && row.rank <= PROMOTION_ZONE_SIZE) {
      classes.push(`is-top${row.rank}`);
    }

    const rowEl = el('tr', {
      className: classes.join(' '),
      attrs: {
        'aria-current': row.isPlayer ? 'true' : undefined,
        'data-player': row.isPlayer ? 'true' : undefined,
        'data-rank': String(row.rank),
      },
    });

    const isMedal = row.rank >= 1 && row.rank <= PROMOTION_ZONE_SIZE;
    const rankEl = el('span', {
      className: isMedal
        ? `tt-profile-rank is-medal tt-profile-rank--${row.rank}`
        : 'tt-profile-rank',
      text: `#${row.rank}`,
      attrs: { title: tr(`Место ${row.rank}`, `Rank ${row.rank}`) },
    });
    const rankTd = el('td', { className: 'tt-profile-cell tt-profile-cell--rank' }, rankEl);

    const avatarWrap = el('span', {
      className: 'tt-profile-table-avatar',
      attrs: { 'aria-hidden': 'true' },
      html: avatarSvg(row.avatarId, TABLE_AVATAR_SIZE),
    });
    const nameRow = el('span', { className: 'tt-profile-player__namerow' });
    if (row.rank === 1) {
      nameRow.append(icon('crown', CROWN_ICON_SIZE));
    }
    nameRow.append(
      el('span', { className: 'tt-profile-player__name', text: resolveLeagueRowName(row) }),
    );
    if (row.isPlayer) {
      nameRow.append(el('span', { className: 'tt-profile-you', text: tr('ВЫ', 'YOU') }));
    }
    const playerTd = el(
      'td',
      { className: 'tt-profile-cell tt-profile-cell--player' },
      el('div', { className: 'tt-profile-player' }, avatarWrap, nameRow),
    );

    const scoreTd = el(
      'td',
      { className: 'tt-profile-cell tt-profile-cell--num tt-profile-row__score' },
      el(
        'span',
        { className: 'tt-profile-score' },
        icon('trophy', SCORE_ICON_SIZE),
        el('span', { text: formatNumber(row.score) }),
      ),
    );

    rowEl.append(rankTd, playerTd, scoreTd);
    return rowEl;
  }

  function scheduleScrollToPlayer(): void {
    if (scrollRaf !== null) {
      window.cancelAnimationFrame(scrollRaf);
    }
    scrollRaf = window.requestAnimationFrame(() => {
      scrollRaf = null;
      if (destroyed || !playerRowEl) {
        return;
      }
      const viewRect = scrollEl.getBoundingClientRect();
      const rowRect = playerRowEl.getBoundingClientRect();
      if (scrollEl.clientHeight <= 0 || rowRect.height <= 0) {
        return;
      }
      const contentTop = rowRect.top - viewRect.top + scrollEl.scrollTop;
      const target = contentTop - (scrollEl.clientHeight - rowRect.height) / 2;
      const maxScroll = Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight);
      scrollEl.scrollTop = clamp(target, 0, maxScroll);
    });
  }

  function updateProfileHeader(progress: GameProgress, summary: LeagueSummary): void {
    const name = resolvePlayerName(progress);
    if (name !== lastName) {
      lastName = name;
      nameEl.textContent = name;
    }
    const avatarId = resolveAvatarId(progress);
    if (avatarId !== lastAvatarId) {
      lastAvatarId = avatarId;
      avatarArt.innerHTML = avatarSvg(avatarId, AVATAR_ART_SIZE);
      root.dataset.avatar = avatarId;
    }
    const avatarAria = tr(
      `Сменить аватар. Профиль: ${name}`,
      `Change avatar. Profile: ${name}`,
    );
    if (avatarButton.getAttribute('aria-label') !== avatarAria) {
      avatarButton.setAttribute('aria-label', avatarAria);
    }
    const rankText = `#${summary.rank}`;
    if (headerRankText.textContent !== rankText) {
      headerRankText.textContent = rankText;
    }
    const rankLabel = tr(
      `Место в таблице лиги: ${summary.rank} из ${LEAGUE_TABLE_SIZE}`,
      `League table rank: ${summary.rank} of ${LEAGUE_TABLE_SIZE}`,
    );
    headerRank.title = rankLabel;
    headerRank.setAttribute('aria-label', rankLabel);
    root.dataset.league = String(summary.leagueIndex);
  }

  function updateHero(summary: LeagueSummary, rows: readonly LeagueTableRow[]): void {
    const { leagueIndex, league, trophies, rank } = summary;
    const nextLeague = leagueIndex < MAX_LEAGUE_INDEX ? getLeagueByIndex(leagueIndex + 1) : null;
    const range = getLeagueTrophyRange(leagueIndex);
    const rewardText = getLeagueTableRewardText(leagueIndex);
    const playerRow = rows.find((row) => row.isPlayer);
    const inPromotionZone = playerRow
      ? playerRow.inPromotionZone
      : rank <= PROMOTION_ZONE_SIZE;

    leagueCard.style.setProperty('--league-color', league.color);
    leagueDot.style.background = league.color;
    leagueNameEl.textContent = league.name;
    leagueNameEl.title = tr(
      `${league.name}: ${formatNumber(range.min)}-${formatNumber(range.max)} трофеев`,
      `${league.name}: ${formatNumber(range.min)}-${formatNumber(range.max)} trophies`,
    );

    let percent = 100;
    if (nextLeague) {
      const span = Math.max(1, nextLeague.minTrophies - league.minTrophies);
      percent = clamp(((trophies - league.minTrophies) / span) * 100, 0, 100);
      const left = Math.max(0, nextLeague.minTrophies - trophies);
      leagueNextEl.textContent = `${formatNumber(trophies)} / ${formatNumber(nextLeague.minTrophies)} 🏆`;
      leagueNextEl.title = tr(
        `До «${nextLeague.name}»: ${formatTrophies(left)}`,
        `To "${nextLeague.name}": ${formatTrophies(left)}`,
      );
      leagueBar.setAttribute(
        'aria-label',
        tr(
          `Прогресс до дивизиона «${nextLeague.name}»`,
          `Progress to division "${nextLeague.name}"`,
        ),
      );
      leagueBar.setAttribute(
        'aria-valuetext',
        tr(
          `${formatTrophies(trophies)}; до «${nextLeague.name}» осталось ${formatTrophies(left)}`,
          `${formatTrophies(trophies)}; ${formatTrophies(left)} to "${nextLeague.name}"`,
        ),
      );
    } else {
      leagueNextEl.textContent = tr(
        `Максимум · ${formatNumber(trophies)} 🏆`,
        `Max · ${formatNumber(trophies)} 🏆`,
      );
      leagueNextEl.title = tr(
        'Максимальный дивизион достигнут',
        'Maximum division reached',
      );
      leagueBar.setAttribute(
        'aria-label',
        tr('Максимальный дивизион достигнут', 'Maximum division reached'),
      );
      leagueBar.setAttribute(
        'aria-valuetext',
        tr(
          `${formatTrophies(trophies)}; максимальный дивизион`,
          `${formatTrophies(trophies)}; maximum division`,
        ),
      );
    }
    leagueFill.style.width = `${percent.toFixed(1)}%`;
    leagueFill.style.background = `linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 55%), ${league.color}`;
    leagueBar.setAttribute('aria-valuenow', String(Math.round(percent)));

    trophiesStat.textEl.textContent = formatNumber(trophies);
    const trophiesLabel = tr(`Трофеи: ${formatNumber(trophies)}`, `Trophies: ${formatNumber(trophies)}`);
    trophiesStat.element.title = trophiesLabel;
    trophiesStat.element.setAttribute('aria-label', trophiesLabel);

    rankStat.textEl.textContent = `#${rank}`;
    const rankLabel = tr(
      `Место в лиге: ${rank} из ${LEAGUE_TABLE_SIZE}`,
      `League rank: ${rank} of ${LEAGUE_TABLE_SIZE}`,
    );
    rankStat.element.title = rankLabel;
    rankStat.element.setAttribute('aria-label', rankLabel);

    divisionStat.textEl.textContent = `${leagueIndex + 1} / ${LEAGUE_DIVISION_COUNT}`;
    const divisionLabel = tr(
      `Дивизион ${leagueIndex + 1} из ${LEAGUE_DIVISION_COUNT}: ${league.name}`,
      `Division ${leagueIndex + 1} of ${LEAGUE_DIVISION_COUNT}: ${league.name}`,
    );
    divisionStat.element.title = divisionLabel;
    divisionStat.element.setAttribute('aria-label', divisionLabel);

    if (rewardText) {
      promoLeadText.textContent = tr(
        `Топ-${PROMOTION_ZONE_SIZE}: повышение`,
        `Top ${PROMOTION_ZONE_SIZE}: promotion`,
      );
      promoRewardEl.hidden = false;
      promoRewardText.textContent = tr(`Награда: ${rewardText}`, `Reward: ${rewardText}`);
      promoRewardEl.title = tr(
        `Награда за переход в следующий дивизион: ${rewardText}`,
        `Reward for advancing to the next division: ${rewardText}`,
      );
    } else {
      promoLeadText.textContent = tr('Максимальный дивизион', 'Maximum division');
      promoRewardEl.hidden = true;
    }

    zoneBadgeEl.hidden = !inPromotionZone;
    table.setAttribute(
      'aria-label',
      tr(
        `Таблица лиги «${league.name}», ${LEAGUE_TABLE_SIZE} участников`,
        `League table "${league.name}", ${LEAGUE_TABLE_SIZE} participants`,
      ),
    );
  }

  function renderTable(rows: readonly LeagueTableRow[]): void {
    const prevScrollTop = scrollEl.scrollTop;
    clear(tbody);
    playerRowEl = null;
    for (const row of rows) {
      const rowEl = createRow(row);
      if (row.isPlayer) {
        playerRowEl = rowEl;
      }
      tbody.append(rowEl);
    }
    const playerRow = rows.find((row) => row.isPlayer);
    const rank = playerRow?.rank ?? null;
    if (lastRank === null || rank !== lastRank) {
      lastRank = rank;
      scheduleScrollToPlayer();
    } else {
      scrollEl.scrollTop = prevScrollTop;
    }
  }

  function applyProgress(progress: GameProgress, initial: boolean): void {
    const summary = getLeagueSummary(progress);
    const rows = buildLeagueTable(progress);
    const prevRank = lastRank;
    const prevLeagueIndex = lastLeagueIndex;

    updateProfileHeader(progress, summary);
    updateHero(summary, rows);
    renderTable(rows);
    lastLeagueIndex = summary.leagueIndex;

    if (!initial && prevRank !== null) {
      if (summary.leagueIndex !== prevLeagueIndex) {
        showNotice(
          tr(
            `Дивизион «${summary.league.name}»: вы на ${summary.rank}-м месте`,
            `Division "${summary.league.name}": you are in ${formatOrdinal(summary.rank)} place`,
          ),
        );
      } else if (summary.rank < prevRank) {
        showNotice(
          tr(
            `Вы поднялись на ${summary.rank}-е место в лиге «${summary.league.name}»`,
            `You moved up to ${formatOrdinal(summary.rank)} place in the "${summary.league.name}" league`,
          ),
        );
      } else if (summary.rank > prevRank) {
        showNotice(
          tr(
            `Вы опустились на ${summary.rank}-е место в лиге «${summary.league.name}»`,
            `You dropped to ${formatOrdinal(summary.rank)} place in the "${summary.league.name}" league`,
          ),
        );
      }
    }
  }

  applyProgress(lastProgress, true);

  const unsubscribe = ctx.store.subscribe((state) => {
    if (destroyed || state.progress === lastProgress) {
      return;
    }
    lastProgress = state.progress;
    applyProgress(state.progress, false);
  });

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }
      destroyed = true;
      unsubscribe();
      if (scrollRaf !== null) {
        window.cancelAnimationFrame(scrollRaf);
        scrollRaf = null;
      }
      if (noticeTimer !== null) {
        window.clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      const modal = rulesModal;
      rulesModal = null;
      if (modal) {
        try {
          modal.destroy();
        } catch (error) {
          console.error('[ProfileTab] rules modal destroy failed', error);
        }
      }
      const picker = pickerHandle;
      pickerHandle = null;
      if (picker) {
        try {
          picker.destroy();
        } catch (error) {
          console.error('[ProfileTab] avatar picker destroy failed', error);
        }
      }
      for (const button of [inviteButton, leaderboardButton]) {
        try {
          button.destroy();
        } catch (error) {
          console.error('[ProfileTab] action button destroy failed', error);
        }
      }
      playerRowEl = null;
      root.remove();
    },
  };
}
