// Unit-тесты чистой логики combat juice (node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_SHAKE,
  CAMERA_ZOOM_IMPULSE,
  CHAIN_REACTION,
  HITSTOP,
  HIT_FLASH,
  HP_LAG,
  SLOW_MOTION,
} from '../constants.ts';
import { BATTLE_WEAPONS } from '../configs/weapons.ts';
import {
  CALLOUT_LABELS,
  classifyExplosionElement,
  computeZoomImpulseFactor,
  isStrongExplosion,
  isSuperWeaponSource,
  resolveCalloutAction,
  resolveCameraShake,
  resolveHitstopMs,
} from './combatJuice.ts';

function assertClose(actual, expected, epsilon = 1e-9, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `${label}: ${actual} ≠ ${expected} (допуск ${epsilon})`,
  );
}

test('classifyExplosionElement: крио и огонь по оружию, остальные — standard', () => {
  for (const id of ['ice_shell', 'frost_mine', 'blizzard']) {
    assert.equal(classifyExplosionElement(id), 'cryo', id);
  }
  for (const id of ['napalm', 'firestorm', 'meteor']) {
    assert.equal(classifyExplosionElement(id), 'fire', id);
  }
  for (const id of [
    'bazooka',
    'shotgun',
    'grenade',
    'airstrike',
    'mortar',
    'laser',
    'bunker_buster',
    'heavy_mine',
    'earthquake',
    'rocket_salvo',
    'homing_rocket',
    'barrage',
    'barrel',
    'crate',
    '',
    'unknown_weapon',
  ]) {
    assert.equal(classifyExplosionElement(id), 'standard', `источник "${id}"`);
  }
});

test('classifyExplosionElement: все 18 пушек получают валидную стихию', () => {
  assert.equal(BATTLE_WEAPONS.length, 18);
  const valid = new Set(['standard', 'fire', 'cryo', 'acid', 'electric']);
  const used = new Set();
  for (const weapon of BATTLE_WEAPONS) {
    const element = classifyExplosionElement(weapon.id);
    assert.ok(valid.has(element), `${weapon.id} → ${element}`);
    used.add(element);
  }
  // Прямого оружия кислоты/электричества среди 18 пушек нет — их палитры резервные.
  assert.ok(used.has('cryo'));
  assert.ok(used.has('fire'));
  assert.ok(used.has('standard'));
  assert.equal(used.has('acid'), false);
  assert.equal(used.has('electric'), false);
});

test('isSuperWeaponSource и isStrongExplosion: супер-оружие и порог радиуса', () => {
  for (const id of ['meteor', 'earthquake', 'barrage', 'bunker_buster']) {
    assert.equal(isSuperWeaponSource(id), true, id);
  }
  for (const id of ['bazooka', 'grenade', 'barrel', 'crate', 'ice_shell']) {
    assert.equal(isSuperWeaponSource(id), false, id);
  }

  assert.equal(isStrongExplosion('barrel', 100), true);
  assert.equal(isStrongExplosion('bazooka', 72), false);
  assert.equal(isStrongExplosion('bazooka', CAMERA_ZOOM_IMPULSE.minBlastRadius), true);
  // Супер-оружие даёт импульс зума даже с небольшим blastRadius (бункер-бастер).
  assert.equal(isStrongExplosion('bunker_buster', 60), true);
  assert.equal(isStrongExplosion('meteor', 0), true);
  assert.equal(isStrongExplosion('bazooka', Number.NaN), false);
  assert.equal(isStrongExplosion('meteor', Number.NaN), true);
});

test('resolveHitstopMs: земля 0–20, прямое/бочка/мина 45, супер 70–90', () => {
  const ground = resolveHitstopMs({
    source: 'bazooka',
    directHit: false,
    killed: false,
    crit: false,
  });
  assert.equal(ground, HITSTOP.groundMs);
  assert.ok(ground >= 0 && ground <= 20);

  for (const context of [
    { source: 'bazooka', directHit: true },
    { source: 'barrel', directHit: false },
    { source: 'heavy_mine', directHit: false },
    { source: 'frost_mine', directHit: false },
  ]) {
    assert.equal(
      resolveHitstopMs({ ...context, killed: false, crit: false }),
      HITSTOP.directMs,
      JSON.stringify(context),
    );
    assert.equal(HITSTOP.directMs, 45);
  }

  for (const id of ['meteor', 'earthquake', 'barrage', 'bunker_buster']) {
    const ms = resolveHitstopMs({ source: id, directHit: false, killed: false, crit: false });
    assert.equal(ms, HITSTOP.superWeaponMs, id);
    assert.ok(ms >= 70 && ms <= 90, `${id}: ${ms}`);
  }

  // Обычный ящик без прямого попадания — короткая пауза земли.
  assert.equal(
    resolveHitstopMs({ source: 'crate', directHit: false, killed: false, crit: false }),
    HITSTOP.groundMs,
  );
});

test('resolveHitstopMs: крит и убийство 70–90, приоритет по максимуму', () => {
  const crit = resolveHitstopMs({
    source: 'bazooka',
    directHit: false,
    killed: false,
    crit: true,
  });
  assert.equal(crit, HITSTOP.critMs);
  assert.ok(crit >= 70 && crit <= 90);

  const lethal = resolveHitstopMs({
    source: 'bazooka',
    directHit: false,
    killed: true,
    crit: false,
  });
  assert.equal(lethal, HITSTOP.lethalMs);
  assert.ok(lethal >= 70 && lethal <= 90);

  // Максимум из причин: убийство > крит > супер > прямое.
  assert.equal(
    resolveHitstopMs({ source: 'meteor', directHit: true, killed: true, crit: true }),
    HITSTOP.lethalMs,
  );
  assert.equal(
    resolveHitstopMs({ source: 'bazooka', directHit: true, killed: false, crit: true }),
    HITSTOP.critMs,
  );
  assert.equal(
    resolveHitstopMs({ source: 'meteor', directHit: true, killed: false, crit: false }),
    HITSTOP.superWeaponMs,
  );
});

test('computeZoomImpulseFactor: 1.0 → 1.04 → 1.0 за 240 мс', () => {
  const duration = CAMERA_ZOOM_IMPULSE.durationMs;
  const peak = CAMERA_ZOOM_IMPULSE.peakScale;
  assert.equal(duration, 240);
  assert.equal(peak, 1.04);

  assert.equal(computeZoomImpulseFactor(0, duration), 1);
  assert.equal(computeZoomImpulseFactor(-10, duration), 1);
  const peakAt = duration * CAMERA_ZOOM_IMPULSE.riseFraction;
  assertClose(computeZoomImpulseFactor(peakAt, duration), peak, 1e-9, 'пик импульса');
  assert.equal(computeZoomImpulseFactor(duration, duration), 1);
  assert.equal(computeZoomImpulseFactor(duration + 50, duration), 1);
  assert.equal(computeZoomImpulseFactor(10, 0), 1);

  // Рост до пика, затем спад к 1; значения в пределах [1, peak].
  let previous = computeZoomImpulseFactor(0, duration);
  for (let ms = 0; ms <= peakAt; ms += 4) {
    const value = computeZoomImpulseFactor(ms, duration);
    assert.ok(value >= previous - 1e-9, `рост нарушен на ${ms} мс`);
    assert.ok(value >= 1 && value <= peak + 1e-9);
    previous = value;
  }
  previous = computeZoomImpulseFactor(peakAt, duration);
  for (let ms = peakAt; ms <= duration; ms += 4) {
    const value = computeZoomImpulseFactor(ms, duration);
    assert.ok(value <= previous + 1e-9, `спад нарушен на ${ms} мс`);
    assert.ok(value >= 1 - 1e-9 && value <= peak + 1e-9);
    previous = value;
  }
});

test('computeZoomImpulseFactor: повторный импульс стартует от текущего множителя без скачка', () => {
  const duration = CAMERA_ZOOM_IMPULSE.durationMs;
  assertClose(computeZoomImpulseFactor(0, duration, 1.02, 1.04), 1.02, 1e-9);
  const peakAt = duration * CAMERA_ZOOM_IMPULSE.riseFraction;
  assertClose(computeZoomImpulseFactor(peakAt, duration, 1.02, 1.04), 1.04, 1e-9);
  assert.equal(computeZoomImpulseFactor(duration, duration, 1.02, 1.04), 1);
  // Пик ниже стартового множителя не опускает зум.
  assertClose(computeZoomImpulseFactor(peakAt, duration, 1.05, 1.04), 1.05, 1e-9);
  // Некорректные значения не дают NaN/зум меньше базового.
  assert.equal(computeZoomImpulseFactor(50, duration, Number.NaN, Number.NaN), 1);
});

test('константы таймингов Sprint 3 соответствуют combat_juice.md', () => {
  assert.ok(CHAIN_REACTION.delayMs >= 130 && CHAIN_REACTION.delayMs <= 180);
  assert.equal(CHAIN_REACTION.delayMs, 150);
  assert.equal(SLOW_MOTION.scale, 0.35);
  assert.equal(SLOW_MOTION.durationMs, 250);
  assert.ok(HITSTOP.groundMs >= 0 && HITSTOP.groundMs <= 20);
  assert.equal(HITSTOP.directMs, 45);
  assert.ok(HITSTOP.superWeaponMs >= 70 && HITSTOP.superWeaponMs <= 90);
  assert.ok(HITSTOP.critMs >= 70 && HITSTOP.critMs <= 90);
  assert.ok(HITSTOP.lethalMs >= 70 && HITSTOP.lethalMs <= 90);
});

test('resolveCameraShake: три ступени по калибру (мелкий/стандарт/тяжёлый)', () => {
  // Значения по combat_juice.md §5.4: 0.004/120, 0.010/200, 0.018/300.
  assert.equal(CAMERA_SHAKE.light.intensity, 0.004);
  assert.equal(CAMERA_SHAKE.light.durationMs, 120);
  assert.equal(CAMERA_SHAKE.standard.intensity, 0.01);
  assert.equal(CAMERA_SHAKE.standard.durationMs, 200);
  assert.equal(CAMERA_SHAKE.heavy.intensity, 0.018);
  assert.equal(CAMERA_SHAKE.heavy.durationMs, 300);

  // Мелкий выстрел: дробовик/лазер (26/20 px) и некорректный радиус.
  for (const radius of [0, 20, 26, CAMERA_SHAKE.standardMinRadius - 1, -10, Number.NaN]) {
    const shake = resolveCameraShake(radius);
    assert.equal(shake.tier, 'light', `radius=${radius}`);
    assert.equal(shake.intensity, 0.004);
    assert.equal(shake.durationMs, 120);
  }
  // Стандарт: граната 64, базука 72, ящик 64.
  for (const radius of [
    CAMERA_SHAKE.standardMinRadius,
    64,
    72,
    CAMERA_SHAKE.heavyMinRadius - 1,
  ]) {
    const shake = resolveCameraShake(radius);
    assert.equal(shake.tier, 'standard', `radius=${radius}`);
    assert.equal(shake.intensity, 0.01);
    assert.equal(shake.durationMs, 200);
  }
  // Тяжёлый калибр/бочка: порог 76, бочка 100, метеор 140.
  for (const radius of [CAMERA_SHAKE.heavyMinRadius, 100, 140]) {
    const shake = resolveCameraShake(radius);
    assert.equal(shake.tier, 'heavy', `radius=${radius}`);
    assert.equal(shake.intensity, 0.018);
    assert.equal(shake.durationMs, 300);
  }
  // Ступени монотонно усиливаются и удлиняются.
  assert.ok(
    resolveCameraShake(20).intensity < resolveCameraShake(64).intensity &&
      resolveCameraShake(64).intensity < resolveCameraShake(100).intensity,
  );
  assert.ok(
    resolveCameraShake(20).durationMs < resolveCameraShake(64).durationMs &&
      resolveCameraShake(64).durationMs < resolveCameraShake(100).durationMs,
  );
});

test('resolveCalloutAction: приоритет и замена без наложения выкриков', () => {
  assert.equal(CALLOUT_LABELS.direct_hit, 'ПРЯМОЕ ПОПАДАНИЕ!');
  assert.equal(CALLOUT_LABELS.crit, 'КРИТ!');
  assert.equal(CALLOUT_LABELS.chain_reaction, 'ЦЕПНАЯ РЕАКЦИЯ!');
  assert.equal(CALLOUT_LABELS.acid_drop, 'В КИСЛОТУ!');

  // Свободный слот — показываем.
  assert.equal(resolveCalloutAction(null, 'direct_hit'), 'show');
  // Крит перебивает прямое попадание, а прямое попадание не затирает крит.
  assert.equal(resolveCalloutAction('direct_hit', 'crit'), 'replace');
  assert.equal(resolveCalloutAction('crit', 'direct_hit'), 'ignore');
  // Цепочка перебивает прямое попадание, но не крит.
  assert.equal(resolveCalloutAction('direct_hit', 'chain_reaction'), 'replace');
  assert.equal(resolveCalloutAction('crit', 'chain_reaction'), 'ignore');
  // Кислота (ring-out) — самый важный момент, перебивает даже крит.
  assert.equal(resolveCalloutAction('crit', 'acid_drop'), 'replace');
  assert.equal(resolveCalloutAction('acid_drop', 'crit'), 'ignore');
  // Повтор того же выкрика обновляет (перезапускает) pop-анимацию.
  assert.equal(resolveCalloutAction('direct_hit', 'direct_hit'), 'replace');
});

test('константы Sprint 4: Hit Flash 85 мс и HP-хвост 350 мс', () => {
  assert.equal(HIT_FLASH.durationMs, 85);
  assert.equal(HP_LAG.durationMs, 350);
});
