// Unit-тесты SVG-скинов танков (Спринт L4): слои, палитры, декор и уникальные id.
// Node без DOM: tankSvg.ts импортируется, но buildTankLayers() не трогает document.

import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTankLayers } from './tankSvg.ts';
import { TANK_IDS } from '../../meta/types.ts';
import { SKIN_IDS } from '../../meta/lootConfig.ts';

const LAYER_KEYS = ['shadow', 'tracks', 'hull', 'turretBack', 'barrel', 'turretFront'];

test('buildTankLayers: все 5 танков × 4 скина дают непустые слои и корректные поля', () => {
  for (const tankId of TANK_IDS) {
    for (const skin of SKIN_IDS) {
      const uid = `uid-${tankId}-${skin}`;
      const set = buildTankLayers(tankId, skin, uid);

      assert.equal(set.tankId, tankId);
      assert.equal(set.skin, skin);
      assert.equal(set.golden, skin === 'golden');
      assert.ok(set.defs.includes(`id="${uid}-hull"`), `${tankId}/${skin}: градиент с uid`);
      assert.ok(Number.isFinite(set.geometry.pivot.x));
      assert.ok(Number.isFinite(set.geometry.muzzle.x));

      for (const key of LAYER_KEYS) {
        assert.equal(typeof set.layers[key], 'string', `${tankId}/${skin}/${key}: строка`);
        assert.ok(set.layers[key].trim().length > 0, `${tankId}/${skin}/${key}: непустой`);
        assert.ok(
          !set.layers[key].includes('<!--tt-muzzle-->'),
          `${tankId}/${skin}/${key}: слот вспышки обработан`,
        );
      }
    }
  }
});

test('скины отличаются палитрой и декором; golden содержит искры и корону', () => {
  for (const tankId of TANK_IDS) {
    const base = buildTankLayers(tankId, 'default', `u-default-${tankId}`);
    const camo = buildTankLayers(tankId, 'camo', `u-camo-${tankId}`);
    const neon = buildTankLayers(tankId, 'neon', `u-neon-${tankId}`);
    const golden = buildTankLayers(tankId, 'golden', `u-golden-${tankId}`);

    assert.notEqual(base.defs, camo.defs, `${tankId}: палитра camo`);
    assert.notEqual(base.defs, neon.defs, `${tankId}: палитра neon`);
    assert.notEqual(base.defs, golden.defs, `${tankId}: палитра golden`);

    assert.equal(base.sparkles, '');
    assert.ok(!base.layers.hull.includes('tt-tank-decor'), `${tankId}: default без декора`);

    assert.ok(camo.layers.hull.includes('tt-tank-decor--camo'), `${tankId}: camo hull`);
    assert.ok(camo.layers.turretFront.includes('tt-tank-decor--camo'), `${tankId}: camo turret`);
    assert.ok(camo.layers.barrel.includes('tt-tank-decor--camo'), `${tankId}: camo barrel`);
    assert.notEqual(camo.layers.hull, base.layers.hull);

    assert.ok(neon.layers.hull.includes('tt-tank-decor--neon'), `${tankId}: neon hull`);
    assert.ok(neon.layers.barrel.includes('tt-tank-decor--neon'), `${tankId}: neon barrel`);
    assert.ok(neon.defs.includes(`id="u-neon-${tankId}-neon-glow"`), `${tankId}: neon glow`);
    assert.ok(neon.defs.includes('feGaussianBlur'), `${tankId}: neon filter`);
    assert.equal(neon.sparkles, '');
    assert.notEqual(neon.layers.hull, camo.layers.hull);

    assert.ok(golden.sparkles.includes('#fffbe6'), `${tankId}: golden искры`);
    assert.ok(
      golden.layers.turretFront.includes('tt-tank-decor--golden'),
      `${tankId}: golden корона`,
    );
    assert.notEqual(golden.layers.turretFront, base.layers.turretFront);
  }
});

test('id градиентов и фильтров уникальны при разных uid', () => {
  const a = buildTankLayers('avanguard', 'neon', 'uid-alpha');
  const b = buildTankLayers('avanguard', 'neon', 'uid-beta');
  assert.ok(a.defs.includes('id="uid-alpha-hull"'));
  assert.ok(a.defs.includes('id="uid-alpha-neon-glow"'));
  assert.ok(!a.defs.includes('uid-beta'));
  assert.ok(b.defs.includes('id="uid-beta-hull"'));
  assert.ok(b.defs.includes('id="uid-beta-neon-glow"'));
  assert.ok(!b.defs.includes('uid-alpha'));
  assert.notEqual(a.defs, b.defs);
});
