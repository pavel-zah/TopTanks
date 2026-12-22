// Вкладка «Профиль» единого хаба мета-экранов (R4).
// Сохраняет логику экрана «Рейтинг / Лига» (S9): аватар через openAvatarPicker,
// имя и статистика игрока, текущий дивизион с прогрессом и наградой перехода,
// правила трофеев и таблица лиги из 20 участников с живым обновлением.

import { avatarSvg, clear, el, formatNumber, icon } from '../../index';
import type { IconName } from '../../index';
import type { ScreenContext, ScreenHandle } from '../../../../meta/app/contracts';
import { getTankConfig } from '../../../../meta/config/tanks.ts';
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

const AVATAR_ART_SIZE = 88;
const TABLE_AVATAR_SIZE = 36;
const FALLBACK_TANK_NAME = 'Танк';
const NOTICE_DURATION_MS = 3200;
const STAT_ICON_SIZE = 20;
const SCORE_ICON_SIZE = 16;

const TABLE_COLUMNS = ['#', 'Игрок', 'Мощь', 'Трофеи'] as const;
const NUMERIC_COLUMN_FROM = 2;

/** Названия дивизионов, где поражение не штрафует трофеи (из конфига). */
const PROTECTED_LEAGUE_NAMES = TROPHY_LOSS_PROTECTED_LEAGUE_INDEXES.map(
  (index) => LEAGUE_DIVISIONS[index]?.name,
).filter((name): name is string => typeof name === 'string' && name.length > 0);
const PROTECTED_LEAGUES_TEXT = PROTECTED_LEAGUE_NAMES.join(' и ');

type TrophyRuleTone = 'win' | 'loss' | 'protect';

interface TrophyRule {
  key: string;
  tone: TrophyRuleTone;
  text: string;
}

/** Компактные правила начисления трофеев; все числа берутся из конфига лиг. */
const TROPHY_RULES: readonly TrophyRule[] = [
  { key: 'win', tone: 'win', text: `Победа: +${TROPHY_WIN_BASE}` },
  {
    key: 'streak',
    tone: 'win',
    text: `Серия побед: +${TROPHY_WIN_STREAK_BONUS} (с ${TROPHY_WIN_STREAK_MIN}-й победы подряд)`,
  },
  { key: 'loss', tone: 'loss', text: `Поражение: -${TROPHY_LOSS_PENALTY}` },
  ...(PROTECTED_LEAGUES_TEXT.length > 0
    ? [
        {
          key: 'protect',
          tone: 'protect' as const,
          text: `Без штрафа за поражение: ${PROTECTED_LEAGUES_TEXT}`,
        },
      ]
    : []),
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function resolvePlayerName(progress: GameProgress): string {
  const raw = typeof progress.playerName === 'string' ? progress.playerName.trim() : '';
  return raw.length > 0 ? raw : DEFAULT_PLAYER_NAME;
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
  return `${formatNumber(count)} ${pluralizeTrophies(count)}`;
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

  // --- Карточка профиля: аватар, имя, лига/место и статистика ----------------

  const avatarArt = el('span', {
    className: 'tt-profile-avatar',
    attrs: { 'aria-hidden': 'true' },
  });
  const avatarBadge = el(
    'span',
    { className: 'tt-profile-avatar-badge', attrs: { 'aria-hidden': 'true' } },
    icon('profile', 16),
  );
  const avatarButton = el(
    'button',
    {
      className: 'tt-profile-avatar-btn',
      attrs: { type: 'button', 'aria-label': 'Сменить аватар', title: 'Сменить аватар' },
      onClick: handleOpenPicker,
    },
    avatarArt,
    avatarBadge,
  );

  const nameEl = el('h2', { className: 'tt-profile-name' });
  const leagueChipText = el('span');
  const leagueChip = el(
    'span',
    { className: 'tt-profile-chip tt-profile-chip--league' },
    icon('league', 20),
    leagueChipText,
  );
  const rankChipText = el('span');
  const rankChip = el(
    'span',
    { className: 'tt-profile-chip tt-profile-chip--rank' },
    icon('trophy', 20),
    rankChipText,
  );
  const profileInfo = el(
    'div',
    { className: 'tt-profile-info' },
    nameEl,
    el('div', { className: 'tt-profile-chips' }, leagueChip, rankChip),
  );

  const trophiesStat = createStat('trophy', 'Трофеи', 'Трофеи');
  const rankStat = createStat('crown', 'Место', 'Место в таблице лиги');
  const divisionStat = createStat('league', 'Дивизион', 'Дивизион');
  const statsEl = el(
    'div',
    { className: 'tt-profile-stats' },
    trophiesStat.element,
    rankStat.element,
    divisionStat.element,
  );

  const profileCard = el(
    'section',
    {
      className: 'tt-profile-card',
      attrs: { 'aria-label': 'Профиль игрока' },
    },
    avatarButton,
    profileInfo,
    statsEl,
  );

  // --- Карточка дивизиона: прогресс, награда перехода, правила ----------------

  const leagueCard = el('section', {
    className: 'tt-profile-league-card',
    attrs: { 'aria-label': 'Текущий дивизион и награды' },
  });
  const leagueEmblem = el(
    'span',
    { className: 'tt-profile-league-emblem', attrs: { 'aria-hidden': 'true' } },
    icon('league', 48),
  );
  const leagueDot = el('span', {
    className: 'tt-profile-league-dot',
    attrs: { 'aria-hidden': 'true' },
  });
  const leagueNameEl = el('span', { className: 'tt-profile-league-name' });
  const leagueFill = el('div', { className: 'tt-progress__fill' });
  const leagueBar = el(
    'div',
    {
      className: 'tt-progress tt-profile-league-bar',
      attrs: {
        role: 'progressbar',
        'aria-label': 'Прогресс до следующего дивизиона',
        'aria-valuemin': '0',
        'aria-valuemax': '100',
        'aria-valuenow': '0',
      },
    },
    leagueFill,
  );
  const leagueNextEl = el('div', { className: 'tt-profile-league-next' });
  const leagueHead = el(
    'div',
    { className: 'tt-profile-league-head' },
    leagueEmblem,
    el(
      'div',
      { className: 'tt-profile-league-info' },
      el('span', { className: 'tt-profile-league-label', text: 'Текущий дивизион' }),
      el('div', { className: 'tt-profile-league-namerow' }, leagueDot, leagueNameEl),
      leagueBar,
      leagueNextEl,
    ),
  );

  const promoLeadText = el('span');
  const promoRewardText = el('span');
  const promoRewardEl = el(
    'span',
    { className: 'tt-profile-promo__reward' },
    icon('gift', 18),
    promoRewardText,
  );
  const zoneBadgeEl = el(
    'span',
    { className: 'tt-profile-promo__zone', attrs: { 'aria-label': 'Вы в зоне повышения' } },
    icon('arrow-up', 16),
    el('span', { text: 'Вы в зоне повышения' }),
  );
  zoneBadgeEl.hidden = true;
  const promoRow = el(
    'div',
    { className: 'tt-profile-promo' },
    el(
      'span',
      { className: 'tt-profile-promo__lead' },
      icon('flag', 18),
      promoLeadText,
    ),
    promoRewardEl,
    zoneBadgeEl,
  );

  const rulesEl = el(
    'div',
    {
      className: 'tt-profile-rules',
      attrs: { role: 'group', 'aria-label': 'Правила начисления трофеев' },
    },
    ...TROPHY_RULES.map((rule) =>
      el('span', {
        className: `tt-profile-rule tt-profile-rule--${rule.tone}`,
        text: rule.text,
        attrs: { title: rule.text },
      }),
    ),
  );

  leagueCard.append(leagueHead, promoRow, rulesEl);

  const head = el('div', { className: 'tt-profile-head' }, profileCard, leagueCard);

  // --- Таблица лиги (20 участников) -------------------------------------------

  const tableHead = el(
    'div',
    { className: 'tt-profile-table-head' },
    el('h3', { className: 'tt-profile-table-title', text: 'Таблица лиги' }),
    el('span', {
      className: 'tt-profile-table-meta',
      text: `${LEAGUE_TABLE_SIZE} участников`,
    }),
    el(
      'span',
      { className: 'tt-profile-table-zone' },
      icon('arrow-up', 14),
      el('span', { text: `Топ-${PROMOTION_ZONE_SIZE}: зона повышения` }),
    ),
  );

  const colgroup = el(
    'colgroup',
    null,
    el('col', { className: 'tt-profile-col--rank' }),
    el('col', { className: 'tt-profile-col--player' }),
    el('col', { className: 'tt-profile-col--power' }),
    el('col', { className: 'tt-profile-col--score' }),
  );
  const headRow = el(
    'tr',
    null,
    ...TABLE_COLUMNS.map((label, index) =>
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
    { className: 'tt-profile-table-panel', attrs: { 'aria-label': 'Таблица лиги' } },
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
      text: String(row.rank),
      attrs: { title: `Место ${row.rank}` },
    });
    const rankTd = el('td', { className: 'tt-profile-cell tt-profile-cell--rank' }, rankEl);

    const avatarWrap = el('span', {
      className: 'tt-profile-table-avatar',
      attrs: { 'aria-hidden': 'true' },
      html: avatarSvg(row.avatarId, TABLE_AVATAR_SIZE),
    });
    const nameRow = el('span', { className: 'tt-profile-player__namerow' });
    if (row.rank === 1) {
      nameRow.append(icon('crown', 15));
    }
    nameRow.append(el('span', { className: 'tt-profile-player__name', text: row.name }));
    if (row.isPlayer) {
      nameRow.append(el('span', { className: 'tt-profile-you', text: 'ВЫ' }));
    }

    const tankName = getTankConfig(row.tankId)?.name ?? FALLBACK_TANK_NAME;
    const tankRow = el(
      'span',
      {
        className: 'tt-profile-player__tank',
        attrs: { title: `Танк: ${tankName}` },
      },
      icon('tank', 14),
      el('span', { className: 'tt-profile-player__tanktext', text: tankName }),
    );
    const playerTd = el(
      'td',
      { className: 'tt-profile-cell tt-profile-cell--player' },
      el(
        'div',
        { className: 'tt-profile-player' },
        avatarWrap,
        el('span', { className: 'tt-profile-player__text' }, nameRow, tankRow),
      ),
    );

    const powerTd = el('td', {
      className: 'tt-profile-cell tt-profile-cell--num tt-profile-row__power',
      text: formatNumber(row.power),
    });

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

    rowEl.append(rankTd, playerTd, powerTd, scoreTd);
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
    const avatarAria = `Сменить аватар. Профиль: ${name}`;
    if (avatarButton.getAttribute('aria-label') !== avatarAria) {
      avatarButton.setAttribute('aria-label', avatarAria);
    }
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
    leagueNameEl.title = `${league.name}: ${formatNumber(range.min)}-${formatNumber(range.max)} трофеев`;

    let percent = 100;
    if (nextLeague) {
      const span = Math.max(1, nextLeague.minTrophies - league.minTrophies);
      percent = clamp(((trophies - league.minTrophies) / span) * 100, 0, 100);
      const left = Math.max(0, nextLeague.minTrophies - trophies);
      leagueNextEl.textContent = `До «${nextLeague.name}»: ${formatTrophies(left)}`;
      leagueBar.setAttribute('aria-label', `Прогресс до дивизиона «${nextLeague.name}»`);
      leagueBar.setAttribute(
        'aria-valuetext',
        `${formatTrophies(trophies)}; до «${nextLeague.name}» осталось ${formatTrophies(left)}`,
      );
    } else {
      leagueNextEl.textContent = 'Максимальный дивизион достигнут';
      leagueBar.setAttribute('aria-label', 'Максимальный дивизион достигнут');
      leagueBar.setAttribute(
        'aria-valuetext',
        `${formatTrophies(trophies)}; максимальный дивизион`,
      );
    }
    leagueNextEl.title = leagueNextEl.textContent ?? '';
    leagueFill.style.width = `${percent.toFixed(1)}%`;
    leagueFill.style.background = `linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 55%), ${league.color}`;
    leagueBar.setAttribute('aria-valuenow', String(Math.round(percent)));

    leagueChipText.textContent = league.name;
    leagueChip.title = `Лига: ${league.name}`;
    leagueChip.setAttribute('aria-label', `Лига: ${league.name}`);

    rankChipText.textContent = `#${rank}`;
    rankChip.title = `Место в таблице лиги: ${rank} из ${LEAGUE_TABLE_SIZE}`;
    rankChip.setAttribute(
      'aria-label',
      `Место в таблице лиги: ${rank} из ${LEAGUE_TABLE_SIZE}`,
    );

    trophiesStat.textEl.textContent = formatNumber(trophies);
    trophiesStat.element.title = `Трофеи: ${formatNumber(trophies)}`;
    trophiesStat.element.setAttribute('aria-label', `Трофеи: ${formatNumber(trophies)}`);

    rankStat.textEl.textContent = `#${rank}`;
    rankStat.element.title = `Место в лиге: ${rank} из ${LEAGUE_TABLE_SIZE}`;
    rankStat.element.setAttribute(
      'aria-label',
      `Место в лиге: ${rank} из ${LEAGUE_TABLE_SIZE}`,
    );

    divisionStat.textEl.textContent = `${leagueIndex + 1} / ${LEAGUE_DIVISION_COUNT}`;
    divisionStat.element.title = `Дивизион ${leagueIndex + 1} из ${LEAGUE_DIVISION_COUNT}: ${league.name}`;
    divisionStat.element.setAttribute(
      'aria-label',
      `Дивизион ${leagueIndex + 1} из ${LEAGUE_DIVISION_COUNT}: ${league.name}`,
    );

    if (rewardText) {
      promoLeadText.textContent = `Топ-${PROMOTION_ZONE_SIZE} переходят в следующую лигу`;
      promoRewardEl.hidden = false;
      promoRewardText.textContent = `Награда: ${rewardText}`;
      promoRewardEl.title = `Награда за переход в следующий дивизион: ${rewardText}`;
    } else {
      promoLeadText.textContent = 'Максимальный дивизион';
      promoRewardEl.hidden = true;
    }

    zoneBadgeEl.hidden = !inPromotionZone;
    table.setAttribute(
      'aria-label',
      `Таблица лиги «${league.name}», ${LEAGUE_TABLE_SIZE} участников`,
    );
  }

  function renderTable(
    rows: readonly LeagueTableRow[],
    playerRow: LeagueTableRow | undefined,
  ): void {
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
    const playerRow = rows.find((row) => row.isPlayer);
    const prevRank = lastRank;
    const prevLeagueIndex = lastLeagueIndex;

    updateProfileHeader(progress, summary);
    updateHero(summary, rows);
    renderTable(rows, playerRow);
    lastLeagueIndex = summary.leagueIndex;

    if (!initial && prevRank !== null) {
      if (summary.leagueIndex !== prevLeagueIndex) {
        showNotice(`Дивизион «${summary.league.name}»: вы на ${summary.rank}-м месте`);
      } else if (summary.rank < prevRank) {
        showNotice(`Вы поднялись на ${summary.rank}-е место в лиге «${summary.league.name}»`);
      } else if (summary.rank > prevRank) {
        showNotice(`Вы опустились на ${summary.rank}-е место в лиге «${summary.league.name}»`);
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
      const picker = pickerHandle;
      pickerHandle = null;
      if (picker) {
        try {
          picker.destroy();
        } catch (error) {
          console.error('[ProfileTab] avatar picker destroy failed', error);
        }
      }
      playerRowEl = null;
      root.remove();
    },
  };
}
