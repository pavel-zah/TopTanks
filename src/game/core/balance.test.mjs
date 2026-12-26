// Баланс TTK (время до убийства) на уровнях кампании 1–15 (node --test, без Phaser).
// Цель: ур. 1 — ваншот базовой базуки, ур. 2–4 — 2 попадания;
// ур. 5–11 — облегчённые 3–4 попадания базовой базуки (максимум 4, без 5+);
// ур. 12–15 — прежний допуск: типичный бой 3–4 хороших прямых попадания в обе стороны (допуск 2–5).
// Проверяется через реальные расчёты buildBattleLoadout/getEnemyScaling/конфиги.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultProgress } from '../../meta/defaults.ts';
import {
  AI_PHASE,
  CRATE,
  TANK,
} from '../constants.ts';
import { buildBattleLoadout } from '../battleLoadout.ts';
import {
  BASE_BOT_HP,
  DAMAGE_SCALE,
  FLAT_HEAL_SCALE,
  TANK_HP_SCALE,
} from '../../meta/config/balance.ts';
import { TITAN_SUDDEN_DEATH_SHIELD_HP } from '../../meta/config/captains.ts';
import { getEnemyScaling } from '../../meta/config/progression.ts';
import { TANK_CONFIGS } from '../../meta/config/tanks.ts';
import { META_WEAPONS } from '../../meta/config/weapons.ts';
import { getDailyMissionTemplate } from '../../meta/missionsConfig.ts';
import { TANK_IDS, WEAPON_IDS_BY_TANK } from '../../meta/types.ts';
import { getWeaponConfig } from '../configs/weapons.ts';

const BALANCE_LEVELS = Array.from({ length: 15 }, (_, index) => index + 1);

/** Типичная умеренная прокачка к уровню кампании L (первые 15 уровней). */
function typicalProfile(level) {
  return {
    tankLevel: 1 + Math.floor((level - 1) / 2),
    stars: 1 + Math.floor((level - 1) / 5),
    weaponLevel: Math.floor((level + 1) / 5),
    masteryCount: Math.floor(level / 2),
  };
}

/** Усиленная, но реалистичная прокачка (для проверки «прокачанный сильнее»). */
function strongProfile(level) {
  return {
    tankLevel: Math.min(20, 1 + Math.floor(level * 0.8)),
    stars: Math.min(5, 1 + Math.floor(level / 3)),
    weaponLevel: Math.min(5, Math.floor(level / 3)),
    masteryCount: Math.min(30, Math.floor(level * 1.5)),
  };
}

/** Полностью прокачанный танк/оружие (проверка отсутствия 10-хитовых перестрелок). */
const MAXED_PROFILE = {
  tankLevel: 20,
  stars: 5,
  weaponLevel: 5,
  masteryCount: 30,
};

function buildProgress(level, tankId, weaponId, profile, metaPatch = {}) {
  const base = createDefaultProgress();
  const config = TANK_CONFIGS[tankId];
  assert.ok(config, `нет конфига танка ${tankId}`);

  const weaponLevels = {};
  for (const id of config.weaponIds) {
    weaponLevels[id] = 0;
  }
  weaponLevels[weaponId] = Math.min(5, profile.weaponLevel);
  let remaining = Math.max(0, profile.masteryCount - weaponLevels[weaponId]);
  for (const id of config.weaponIds) {
    if (id === weaponId || remaining <= 0) continue;
    const add = Math.min(5, remaining);
    weaponLevels[id] += add;
    remaining -= add;
  }

  const tanks = {};
  for (const id of TANK_IDS) {
    tanks[id] = {
      ...base.tanks[id],
      unlocked: true,
      level: id === tankId ? profile.tankLevel : 1,
      stars: id === tankId ? profile.stars : 1,
      weaponLevels: id === tankId ? weaponLevels : { ...base.tanks[id].weaponLevels },
    };
  }

  return {
    ...base,
    selectedTankId: tankId,
    selectedWeaponId: weaponId,
    currentCampaignLevel: level,
    tanks,
    meta: { ...base.meta, ...metaPatch },
  };
}

function loadoutFor(level, tankId, weaponId, profile) {
  const progress = buildProgress(level, tankId, weaponId, profile);
  return buildBattleLoadout(progress, { campaignLevel: level, tankId, weaponId });
}

function enemyMaxHp(level) {
  const scaling = getEnemyScaling(level);
  return Math.round(TANK.maxHp * scaling.hpMultiplier);
}

function enemyHitDamage(level, weaponId, phase = 1) {
  const weapon = getWeaponConfig(weaponId);
  assert.ok(weapon, `нет оружия ${weaponId}`);
  const scaling = getEnemyScaling(level);
  const phaseMultiplier =
    phase === 2 ? AI_PHASE.phaseTwoDamageMultiplier : 1;
  return Math.round(weapon.damage * scaling.damageMultiplier * phaseMultiplier);
}

function playerHitDamage(loadout, weaponId, { crit = false, superCharge = false } = {}) {
  const weapon = getWeaponConfig(weaponId);
  const entry = loadout.weapons.find((item) => item.id === weaponId);
  assert.ok(weapon, `нет оружия ${weaponId}`);
  assert.ok(entry, `нет ${weaponId} в ростере ${loadout.tankId}`);
  let multiplier = loadout.stats.damageMultiplier * entry.damageMultiplier;
  if (superCharge) multiplier *= 1.5;
  if (crit) multiplier *= loadout.stats.critMultiplier;
  return Math.round(weapon.damage * multiplier);
}

/**
 * «Хорошее попадание» за атаку: дробовик бьёт двумя лучами за один выстрел,
 * остальные залповые оружия считаем консервативно по одному прямому снаряду.
 */
function typicalAttackDamage(loadout, weaponId, options) {
  const weapon = getWeaponConfig(weaponId);
  assert.ok(weapon);
  const direct = playerHitDamage(loadout, weaponId, options);
  return weapon.id === 'shotgun' ? direct * weapon.projectilesCount : direct;
}

function hitsToKill(targetHp, damage) {
  assert.ok(damage > 0, 'урон должен быть положительным');
  return Math.ceil(targetHp / damage);
}

function ownerTankOfWeapon(weaponId) {
  for (const tankId of TANK_IDS) {
    if (WEAPON_IDS_BY_TANK[tankId].includes(weaponId)) {
      return tankId;
    }
  }
  return undefined;
}

function isWeaponUnlockedAt(weaponId, tankId, level) {
  const config = TANK_CONFIGS[tankId];
  const slot = config.weaponIds.indexOf(weaponId);
  if (slot < 0) return false;
  if (slot < 4) return true;
  const requiredStars = config.weaponUnlockStars[slot - 4];
  return typicalProfile(level).stars >= requiredStars;
}

test('баланс: базовая базука (810) — ур. 1 — 1 попадание, 2–4 — 2, 5–11 — 3–4 (максимум 4, без 5+)', () => {
  const baseDamage = getWeaponConfig('bazooka').damage;
  assert.equal(baseDamage, 810);
  const expectedHits = [1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 4];
  for (let level = 1; level <= 11; level += 1) {
    const eHp = enemyMaxHp(level);
    const hits = hitsToKill(eHp, baseDamage);
    assert.equal(
      hits,
      expectedHits[level - 1],
      `ур. ${level}: базовая базука должна убивать за ${expectedHits[level - 1]} попаданий (урон ${baseDamage}, HP ${eHp})`,
    );
    if (level >= 5) {
      assert.ok(
        hits <= 4,
        `ур. ${level}: базовая базука не должна требовать 5+ попаданий (${hits}, HP ${eHp})`,
      );
    }
  }
});

test('баланс: базука на ур. 1 — 1 попадание, 2–4 — 2, 5–15 — 3–4 (кроме 2★ скачка на 6 ур. — 2)', () => {
  const tankId = 'avanguard';
  for (const level of BALANCE_LEVELS) {
    const loadout = loadoutFor(level, tankId, 'bazooka', typicalProfile(level));
    const eHp = enemyMaxHp(level);
    const pDamage = playerHitDamage(loadout, 'bazooka');
    const playerHits = hitsToKill(eHp, pDamage);
    if (level === 1) {
      assert.equal(
        playerHits,
        1,
        `ур. 1: игрок должен убивать врага за 1 попадание (урон ${pDamage}, HP ${eHp})`,
      );
    } else if (level <= 4) {
      assert.equal(
        playerHits,
        2,
        `ур. ${level}: игрок должен убивать врага за 2 попадания (урон ${pDamage}, HP ${eHp})`,
      );
    } else if (level === 6) {
      // Спринт L1: 2★ даёт ×1.12 (было ×1.1) — на 6 ур. базука убивает за 2 попадания.
      assert.equal(
        playerHits,
        2,
        `ур. ${level}: игрок убивает врага за ${playerHits} попаданий (урон ${pDamage}, HP ${eHp})`,
      );
    } else {
      assert.ok(
        playerHits >= 3 && playerHits <= 4,
        `ур. ${level}: игрок убивает врага за ${playerHits} попаданий (урон ${pDamage}, HP ${eHp})`,
      );
    }

    const playerHp = Math.round(loadout.stats.effectiveMaxHp);
    const phase1Hits = hitsToKill(playerHp, enemyHitDamage(level, 'bazooka', 1));
    assert.ok(
      phase1Hits >= 3 && phase1Hits <= 4,
      `ур. ${level}: враг (фаза 1) убивает Авангард за ${phase1Hits} попаданий`,
    );
    const phase2Hits = hitsToKill(playerHp, enemyHitDamage(level, 'bazooka', 2));
    assert.ok(
      phase2Hits >= 2 && phase2Hits <= 4,
      `ур. ${level}: враг (фаза 2) убивает Авангард за ${phase2Hits} попаданий`,
    );
  }
});

test('баланс: все 5 танков с типичной прокачкой держат 2–5 попаданий врага на 1–15 (обе фазы)', () => {
  for (const tankId of TANK_IDS) {
    for (const level of BALANCE_LEVELS) {
      const loadout = loadoutFor(level, tankId, 'bazooka', typicalProfile(level));
      const playerHp = Math.round(loadout.stats.effectiveMaxHp);
      for (const phase of [1, 2]) {
        const hits = hitsToKill(playerHp, enemyHitDamage(level, 'bazooka', phase));
        assert.ok(
          hits >= 2 && hits <= 5,
          `${tankId}, ур. ${level}, фаза ${phase}: ${hits} попаданий врага (допуск 2–5)`,
        );
      }
    }
  }
});

test('баланс: вражеские базука/граната/дробовик по Авангарду — 3–6 попаданий/залпов на 1–15', () => {
  for (const level of BALANCE_LEVELS) {
    const loadout = loadoutFor(level, 'avanguard', 'bazooka', typicalProfile(level));
    const playerHp = Math.round(loadout.stats.effectiveMaxHp);

    const bazookaHits = hitsToKill(playerHp, enemyHitDamage(level, 'bazooka', 1));
    assert.ok(bazookaHits >= 3 && bazookaHits <= 4, `ур. ${level}: базука ${bazookaHits}`);

    const grenadeHits = hitsToKill(playerHp, enemyHitDamage(level, 'grenade', 1));
    assert.ok(grenadeHits >= 4 && grenadeHits <= 5, `ур. ${level}: граната ${grenadeHits}`);

    // Дробовик врага: 2 луча за атаку (каждый луч округляется отдельно).
    const shotgunRay = enemyHitDamage(level, 'shotgun', 1);
    const shotgunHits = hitsToKill(playerHp, shotgunRay * 2);
    assert.ok(shotgunHits >= 4 && shotgunHits <= 6, `ур. ${level}: дробовик ${shotgunHits}`);
  }
});

test('баланс: все 18 пушек игрока с типичной прокачкой укладываются в TTK 2–6', () => {
  const heavyIds = new Set([
    'meteor',
    'barrage',
    'bunker_buster',
    'heavy_mine',
    'earthquake',
    'rocket_salvo',
  ]);

  for (const weaponId of Object.keys(META_WEAPONS)) {
    const tankId = ownerTankOfWeapon(weaponId);
    assert.ok(tankId, `пушка ${weaponId} не принадлежит ни одному танку`);
    let checkedLevels = 0;

    for (const level of BALANCE_LEVELS) {
      if (!isWeaponUnlockedAt(weaponId, tankId, level)) continue;
      checkedLevels += 1;

      const loadout = loadoutFor(level, tankId, weaponId, typicalProfile(level));
      assert.equal(loadout.startingWeaponId, weaponId, `ур. ${level}: ${weaponId} не выбрана`);
      const enemyHp = enemyMaxHp(level);
      const hits = hitsToKill(
        enemyHp,
        typicalAttackDamage(loadout, weaponId),
      );

      if (level === 1) {
        // Ранний ваншот-уровень: слабые пушки добивают за 2 попадания.
        assert.ok(
          hits >= 1 && hits <= 2,
          `${tankId}/${weaponId}, ур. 1: ${hits} попаданий (ранний допуск 1–2, HP ${enemyHp})`,
        );
        if (weaponId === 'bazooka' || heavyIds.has(weaponId)) {
          assert.equal(hits, 1, `${weaponId}, ур. 1: ожидается ваншот`);
        } else if (weaponId === 'shotgun') {
          assert.equal(hits, 2, `дробовик (залп), ур. 1: ${hits}`);
        }
      } else if (level <= 4) {
        // Ур. 2–4: базука и тяжёлое оружие — 2 попадания, дробовик — 3.
        assert.ok(
          hits >= 2 && hits <= 3,
          `${tankId}/${weaponId}, ур. ${level}: ${hits} попаданий (ранний допуск 2–3, HP ${enemyHp})`,
        );
        if (weaponId === 'bazooka' || heavyIds.has(weaponId)) {
          assert.equal(hits, 2, `${weaponId}, ур. ${level}: ожидается 2 попадания`);
        } else if (weaponId === 'shotgun') {
          assert.equal(hits, 3, `дробовик (залп), ур. ${level}: ${hits}`);
        }
      } else if (level <= 11) {
        // Облегчённые 5–11: базука — 3–4, дробовик — 3–4, тяжёлое — 2–3, остальные — 2–4.
        assert.ok(
          hits >= 2 && hits <= 4,
          `${tankId}/${weaponId}, ур. ${level}: ${hits} попаданий (облегчённый допуск 2–4, HP ${enemyHp})`,
        );
        if (weaponId === 'bazooka') {
          if (level === 6) {
            assert.equal(hits, 2, `${weaponId}, ур. ${level}: 2★ скачок ×1.12`);
          } else {
            assert.ok(hits >= 3 && hits <= 4, `${weaponId}, ур. ${level}: ${hits}`);
          }
        } else if (weaponId === 'shotgun') {
          assert.ok(hits >= 3 && hits <= 4, `дробовик (залп), ур. ${level}: ${hits}`);
        } else if (heavyIds.has(weaponId)) {
          assert.ok(hits >= 2 && hits <= 3, `${weaponId} (тяжёлое), ур. ${level}: ${hits}`);
        } else {
          assert.ok(hits >= 2 && hits <= 4, `${weaponId}, ур. ${level}: ${hits}`);
        }
      } else {
        // 12–15: прежние допуски без ослабления.
        assert.ok(
          hits >= 2 && hits <= 6,
          `${tankId}/${weaponId}, ур. ${level}: ${hits} попаданий (общий допуск 2–6)`,
        );
        if (weaponId === 'bazooka') {
          assert.ok(hits >= 3 && hits <= 4, `${weaponId}, ур. ${level}: ${hits}`);
        } else if (weaponId === 'shotgun') {
          assert.ok(hits >= 4 && hits <= 6, `дробовик (залп), ур. ${level}: ${hits}`);
        } else if (heavyIds.has(weaponId)) {
          assert.ok(hits >= 2 && hits <= 3, `${weaponId} (тяжёлое), ур. ${level}: ${hits}`);
        } else {
          assert.ok(hits >= 2 && hits <= 5, `${weaponId}, ур. ${level}: ${hits}`);
        }
      }
    }
    assert.ok(checkedLevels > 0, `пушка ${weaponId} не проверена ни на одном уровне`);
  }
});

test('баланс: крит/супер-заряд тяжёлого оружия — ранние 1–4 быстрее, 5–11 облегчённые, 12–15 — 2–3 без ваншота', () => {
  // Бункер-бастер Титана доступен с 1★ (первый слот), поэтому проверяем 1–15.
  for (const level of BALANCE_LEVELS) {
    const loadout = loadoutFor(level, 'titan', 'bunker_buster', typicalProfile(level));
    const eHp = enemyMaxHp(level);

    const normalHits = hitsToKill(eHp, typicalAttackDamage(loadout, 'bunker_buster'));
    const critHits = hitsToKill(
      eHp,
      typicalAttackDamage(loadout, 'bunker_buster', { crit: true }),
    );
    const boostedHits = hitsToKill(
      eHp,
      typicalAttackDamage(loadout, 'bunker_buster', { crit: true, superCharge: true }),
    );

    if (level === 1) {
      assert.equal(normalHits, 1, `ур. 1: обычный выстрел — ваншот (HP ${eHp})`);
      assert.equal(critHits, 1, 'ур. 1: крит — ваншот');
      assert.equal(boostedHits, 1, 'ур. 1: крит+супер-заряд — ваншот');
    } else if (level <= 4) {
      assert.equal(normalHits, 2, `ур. ${level}: обычный — 2 попадания`);
      assert.equal(critHits, 1, `ур. ${level}: крит — 1 попадание`);
      assert.equal(boostedHits, 1, `ур. ${level}: крит+супер-заряд — 1 попадание`);
    } else if (level <= 11) {
      // Облегчённые 5–11: крит+супер-заряд может ваншотить, но не более 2 попаданий.
      assert.ok(normalHits >= 2 && normalHits <= 3, `ур. ${level}: обычный ${normalHits}`);
      assert.ok(critHits >= 2 && critHits <= 3, `ур. ${level}: крит ${critHits}`);
      assert.ok(
        boostedHits >= 1 && boostedHits <= 2,
        `ур. ${level}: крит+супер-заряд ${boostedHits} (на облегчённых 5–11 ваншот допустим)`,
      );
    } else {
      // 12–15: прежний допуск 2–3 и запрет ваншота.
      assert.ok(normalHits >= 2 && normalHits <= 3, `ур. ${level}: обычный ${normalHits}`);
      assert.ok(critHits >= 2 && critHits <= 3, `ур. ${level}: крит ${critHits}`);
      assert.ok(
        boostedHits >= 2 && boostedHits <= 3,
        `ур. ${level}: крит+супер-заряд ${boostedHits} (ваншот запрещён)`,
      );
    }
  }

  // Метеор + супер-заряд + крит: на ранних 1–4 ваншот допустим,
  // на облегчённых 5–8 тоже ваншотит (HP 1890–2538 < 2624),
  // а с 9 ур. (2754 HP) и с 12 ур. (5076 HP) не убивает бота одним выстрелом.
  const meteorWeapon = META_WEAPONS.meteor;
  const boostedMeteorDamage = Math.round(meteorWeapon.baseDamage * 1.5 * 1.35);
  assert.ok(
    boostedMeteorDamage >= enemyMaxHp(4),
    'ранний баланс: усиленный метеор должен ваншотить на 4 ур.',
  );
  assert.ok(
    boostedMeteorDamage < enemyMaxHp(9),
    'метеор + супер-заряд + крит с 9 ур. не должен ваншотить с базовыми статами',
  );
  assert.ok(
    boostedMeteorDamage < enemyMaxHp(12),
    'метеор + супер-заряд + крит с 12 ур. не должен ваншотить с базовыми статами',
  );
});

test('баланс: прокачанный танк сильнее, но с 5 ур. не превращается в ваншоты/10 хитов', () => {
  for (const level of BALANCE_LEVELS) {
    const typical = loadoutFor(level, 'avanguard', 'bazooka', typicalProfile(level));
    const strong = loadoutFor(level, 'avanguard', 'bazooka', strongProfile(level));
    const eHp = enemyMaxHp(level);

    const typicalHits = hitsToKill(eHp, playerHitDamage(typical, 'bazooka'));
    const strongHits = hitsToKill(eHp, playerHitDamage(strong, 'bazooka'));
    if (level === 1) {
      assert.equal(strongHits, 1, 'ур. 1: ранний ваншот даже с усиленной прокачкой');
    } else if (level <= 4) {
      assert.equal(strongHits, 2, `ур. ${level}: усиленный игрок убивает за 2 попадания`);
    } else {
      assert.ok(
        strongHits >= 2 && strongHits <= 4,
        `ур. ${level}: усиленный игрок убивает за ${strongHits} (допуск 2–4)`,
      );
    }
    assert.ok(strongHits <= typicalHits, `ур. ${level}: прокачка должна ускорять убийство`);

    const strongHp = Math.round(strong.stats.effectiveMaxHp);
    const strongEnemyHits = hitsToKill(strongHp, enemyHitDamage(level, 'bazooka', 1));
    assert.ok(
      strongEnemyHits >= 3 && strongEnemyHits <= 6,
      `ур. ${level}: усиленного Авангарда враг убивает за ${strongEnemyHits}`,
    );
  }

  // Полностью прокачанный Авангард на 15 ур.: 2 попадания по врагу (не ваншот),
  // врагу нужно меньше 10 попаданий.
  const maxed = loadoutFor(15, 'avanguard', 'bazooka', MAXED_PROFILE);
  const maxedHits = hitsToKill(enemyMaxHp(15), playerHitDamage(maxed, 'bazooka'));
  assert.equal(maxedHits, 2, 'максимальная прокачка на 15 ур. — 2 попадания, не ваншот');
  const maxedEnemyHits = hitsToKill(
    Math.round(maxed.stats.effectiveMaxHp),
    enemyHitDamage(15, 'bazooka', 1),
  );
  assert.ok(
    maxedEnemyHits >= 4 && maxedEnemyHits <= 8,
    `максимальный Авангард на 15 ур.: врагу нужно ${maxedEnemyHits} попаданий (<10)`,
  );
});

test('баланс: бустеры и навыки не выбивают типичный TTK из 2–6 на 1–15 (ур. 1 — ранний ваншот)', () => {
  for (const level of BALANCE_LEVELS) {
    const progress = buildProgress(
      level,
      'avanguard',
      'bazooka',
      typicalProfile(level),
      {
        boostersInventory: { armor_plate: 1 },
        equippedBoosters: ['armor_plate'],
        skills: { engineer: 5, mechanic: 5 },
      },
    );
    const loadout = buildBattleLoadout(progress, {
      campaignLevel: level,
      tankId: 'avanguard',
      weaponId: 'bazooka',
    });
    const playerHits = hitsToKill(
      enemyMaxHp(level),
      playerHitDamage(loadout, 'bazooka'),
    );
    if (level === 1) {
      assert.equal(playerHits, 1, `ур. 1: с Инженером 5 игрок убивает за ${playerHits}`);
    } else {
      assert.ok(
        playerHits >= 2 && playerHits <= 4,
        `ур. ${level}: с Инженером 5 игрок убивает за ${playerHits}`,
      );
    }
    const enemyHits = hitsToKill(
      Math.round(loadout.stats.effectiveMaxHp),
      enemyHitDamage(level, 'bazooka', 1),
    );
    assert.ok(
      enemyHits >= 3 && enemyHits <= 6,
      `ур. ${level}: с Бронепластиной и Механиком 5 враг убивает за ${enemyHits}`,
    );
  }
});

test('баланс: новые числа конфигов, лечение/щит, миссии и отброс согласованы', () => {
  // Масштабы и базовые числа.
  assert.equal(TANK_HP_SCALE, 5);
  assert.equal(DAMAGE_SCALE, 18);
  assert.equal(FLAT_HEAL_SCALE, 18);
  assert.equal(BASE_BOT_HP, 2700);
  assert.equal(TANK.maxHp, BASE_BOT_HP);

  // Базука: 810 прямое, 576→144 сплэш; на 1 ур. (756 HP) — ваншот,
  // по базовым 2700 HP — 4 попадания.
  const bazooka = getWeaponConfig('bazooka');
  assert.equal(bazooka.damage, 810);
  assert.equal(bazooka.splashMaxDamage, 576);
  assert.equal(bazooka.splashMinDamage, 144);
  assert.equal(enemyMaxHp(1), 756);
  assert.equal(Math.ceil(enemyMaxHp(1) / bazooka.damage), 1);
  assert.equal(Math.ceil(BASE_BOT_HP / bazooka.damage), 4);
  assert.equal(getWeaponConfig('grenade').damage, 684);
  assert.equal(getWeaponConfig('shotgun').damage, 288);
  assert.equal(getWeaponConfig('meteor').damage, 1296);

  // Титан: 4000 HP (800 × 5), остаётся самым тяжёлым танком.
  assert.equal(TANK_CONFIGS.titan.baseStats.hp, 4000);
  for (const id of TANK_IDS) {
    if (id !== 'titan') {
      assert.ok(TANK_CONFIGS.titan.baseStats.hp > TANK_CONFIGS[id].baseStats.hp);
    }
  }

  // Лечение/щит сохраняют ценность в «попаданиях» базуки (~0.55 и ~1.1 попадания).
  assert.equal(CRATE.medkitHeal, 25 * FLAT_HEAL_SCALE);
  assert.equal(CRATE.medkitHeal, 450);
  assert.equal(TITAN_SUDDEN_DEATH_SHIELD_HP, 50 * FLAT_HEAL_SCALE);
  assert.equal(TITAN_SUDDEN_DEATH_SHIELD_HP, 900);
  const medkitFraction = CRATE.medkitHeal / bazooka.damage;
  assert.ok(medkitFraction >= 0.4 && medkitFraction <= 0.7, `медкит ${medkitFraction} попадания`);
  const shieldFraction = TITAN_SUDDEN_DEATH_SHIELD_HP / bazooka.damage;
  assert.ok(shieldFraction >= 0.9 && shieldFraction <= 1.3, `щит ${shieldFraction} попадания`);

  // Миссии пересчитаны от DAMAGE_SCALE и остаются осмысленными (4–6 боёв на 1 ур.).
  const dmgMission = getDailyMissionTemplate('dmg800');
  assert.ok(dmgMission);
  assert.equal(dmgMission.target, 800 * DAMAGE_SCALE);
  assert.equal(dmgMission.target, 14400);
  assert.match(dmgMission.title, /14 400/);
  assert.ok(dmgMission.target / BASE_BOT_HP >= 4 && dmgMission.target / BASE_BOT_HP <= 6);
  const oneshotMission = getDailyMissionTemplate('oneshot180');
  assert.ok(oneshotMission);
  assert.equal(oneshotMission.target, 180 * DAMAGE_SCALE + 1);
  assert.equal(oneshotMission.target, 3241);
  assert.match(oneshotMission.title, /3 240/);

  // Отброс не вырос вместе с DAMAGE_SCALE: явные силы и формула прежние.
  assert.equal(bazooka.knockbackForce, 800);
  assert.equal(getWeaponConfig('grenade').knockbackForce, 780);
  assert.equal(getWeaponConfig('shotgun').knockbackForce, 240);
  assert.equal(getWeaponConfig('meteor').knockbackForce, 1200);
  assert.equal(getWeaponConfig('bunker_buster').knockbackForce, 900);
  assert.equal(getWeaponConfig('heavy_mine').knockbackForce, 1260);
  assert.equal(getWeaponConfig('earthquake').knockbackForce, 1150);
  assert.equal(getWeaponConfig('airstrike').knockbackForce, 915);
  assert.equal(getWeaponConfig('barrage').knockbackForce, 1162);
  for (const id of Object.keys(META_WEAPONS)) {
    assert.ok(getWeaponConfig(id).knockbackForce >= 240, `${id}: отброс ниже шкалы`);
  }
});
