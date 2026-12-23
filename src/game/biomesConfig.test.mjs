// Unit-тесты конфига 8 биомов и плана фоновых Props (node --test, без Phaser/DOM).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { BARREL, TANK, TERRAIN, WORLD_WIDTH } from './constants.ts';
import {
  BIOMES,
  BIOME_IDS,
  BIOME_PROP_LAYOUT,
  getBiomeById,
  getBiomeForLevel,
  getBiomeIndexForLevel,
  planBiomeProps,
} from './biomesConfig.ts';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const flatSurface = () => 500;

function collectColors(biome) {
  const groups = [biome.sky, biome.backdrop, biome.terrain, biome.liquid];
  const colors = [];
  for (const group of groups) {
    for (const [key, value] of Object.entries(group)) {
      colors.push({ key, value });
    }
  }
  return colors;
}

// Относительная яркость sRGB-цвета (WCAG) для проверки читаемости.
function relativeLuminance(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  const channels = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

test('биомы: ровно 8 уникальных биомов в порядке таблицы ТЗ', () => {
  assert.equal(BIOME_IDS.length, 8);
  assert.equal(BIOMES.length, 8);
  assert.deepEqual(
    BIOMES.map((biome) => biome.id),
    [...BIOME_IDS],
  );
  assert.equal(new Set(BIOME_IDS).size, 8);
  assert.equal(new Set(BIOMES.map((biome) => biome.name)).size, 8);
  for (const biome of BIOMES) {
    assert.ok(biome.name.length > 0, `пустое имя у ${biome.id}`);
  }
});

test('биомы: все цвета палитр — валидные hex #rrggbb', () => {
  for (const biome of BIOMES) {
    for (const { key, value } of collectColors(biome)) {
      assert.match(value, HEX_COLOR, `${biome.id}.${key} = ${value}`);
    }
  }
});

test('биомы: палитры неба, земли и жидкости различаются у всех 8 биомов', () => {
  for (const pick of [
    (biome) => biome.sky.skyTop,
    (biome) => biome.terrain.base,
    (biome) => biome.liquid.main,
  ]) {
    const values = BIOMES.map(pick);
    assert.equal(new Set(values).size, BIOMES.length);
  }
});

test('биомы: светлый HUD и танки читаемы, жидкости контрастны', () => {
  for (const biome of BIOMES) {
    // Белый текст HUD на верхней кромке неба: контраст WCAG >= 4.5.
    const skyLuminance = relativeLuminance(biome.sky.skyTop);
    const whiteContrast = 1.05 / (skyLuminance + 0.05);
    assert.ok(whiteContrast >= 4.5, `${biome.id}: контраст HUD ${whiteContrast.toFixed(2)}`);

    // Грунт — средний тон: жёлтый/красный танки и тёмные контуры не сливаются.
    const groundLuminance = relativeLuminance(biome.terrain.base);
    assert.ok(
      groundLuminance >= 0.03 && groundLuminance <= 0.35,
      `${biome.id}: яркость грунта ${groundLuminance.toFixed(3)}`,
    );

    // Светлая кромка жидкости заметно светлее глубины (смертельная зона читаема).
    const lightLuminance = relativeLuminance(biome.liquid.light);
    const deepLuminance = relativeLuminance(biome.liquid.deep);
    assert.ok(
      lightLuminance - deepLuminance >= 0.25,
      `${biome.id}: перепад жидкости ${lightLuminance.toFixed(2)}–${deepLuminance.toFixed(2)}`,
    );
  }
});

test('биомы: у каждого есть 3+ Prop-типа, метаданные зверюшек и размеры', () => {
  const allKinds = new Set();
  for (const biome of BIOMES) {
    assert.ok(biome.props.length >= 3, `${biome.id}: мало Props`);
    const kinds = new Set();
    for (const def of biome.props) {
      assert.ok(def.kind.length > 0);
      assert.ok(def.weight > 0, `${biome.id}.${def.kind}: weight`);
      assert.ok(def.scaleMin > 0 && def.scaleMin <= def.scaleMax, `${biome.id}.${def.kind}: scale`);
      assert.ok(def.width > 0 && def.height > 0, `${biome.id}.${def.kind}: size`);
      assert.ok(!kinds.has(def.kind), `${biome.id}: дубль Prop "${def.kind}"`);
      kinds.add(def.kind);
      allKinds.add(def.kind);
    }

    const { ground, flying, habit } = biome.critters;
    assert.ok(ground.length + flying.length > 0, `${biome.id}: нет зверюшек`);
    assert.ok(['ground', 'mixed', 'flying'].includes(habit), `${biome.id}: habit`);
    if (habit === 'ground') assert.ok(ground.length > 0 && flying.length === 0);
    if (habit === 'flying') assert.ok(flying.length > 0 && ground.length === 0);
    if (habit === 'mixed') assert.ok(ground.length > 0 && flying.length > 0);
  }
  // Все виды Props рисуются отдельной процедурной функцией — без общих дублей между биомами.
  assert.equal(allKinds.size, BIOMES.reduce((sum, biome) => sum + biome.props.length, 0));
});

test('биомы: характерные Props и зверюшки из таблицы 8.md на месте', () => {
  const kindsOf = (id) => getBiomeById(id).props.map((def) => def.kind);
  assert.ok(kindsOf('desert_canyon').includes('cactus'));
  assert.ok(kindsOf('cursed_graveyard').includes('gravestone'));
  assert.ok(kindsOf('tactical_polygon').includes('hedgehog'));
  assert.ok(kindsOf('arctic').includes('ice_crystal'));
  assert.ok(kindsOf('acid_swamp').includes('glow_mushroom'));
  assert.ok(kindsOf('volcano_caldera').includes('obsidian_spike'));
  assert.ok(kindsOf('jungle').includes('palm'));
  assert.ok(kindsOf('lunar_base').includes('satellite_dish'));

  assert.deepEqual(getBiomeById('cursed_graveyard').critters.flying, ['ghost', 'bat']);
  assert.ok(getBiomeById('lunar_base').critters.ground.includes('lunar_rover'));
  assert.ok(getBiomeById('arctic').critters.ground.includes('penguin'));
  // Опциональная пониженная гравитация Луны задана метаданными в разумных пределах.
  const gravity = getBiomeById('lunar_base').gravityScale;
  assert.ok(typeof gravity === 'number' && gravity > 0 && gravity < 1);
});

test('биомы: getBiomeById находит биом и не падает на неизвестном id', () => {
  for (const biome of BIOMES) {
    assert.equal(getBiomeById(biome.id), biome);
  }
  assert.equal(getBiomeById('unknown_biome'), undefined);
  assert.equal(getBiomeById(''), undefined);
});

test('биомы: выбор по уровню цикличен и детерминирован (мета 1..30 и legacy 1..4)', () => {
  assert.equal(getBiomeForLevel(1).id, 'desert_canyon');
  assert.equal(getBiomeForLevel(2).id, 'cursed_graveyard');
  assert.equal(getBiomeForLevel(4).id, 'arctic');
  assert.equal(getBiomeForLevel(8).id, 'lunar_base');
  assert.equal(getBiomeForLevel(9).id, 'desert_canyon');
  // Кампания 1..30 покрывает все 8 биомов; уровень 30 → индекс (29 % 8) = 5.
  const covered = new Set();
  for (let level = 1; level <= 30; level += 1) {
    const first = getBiomeForLevel(level);
    const second = getBiomeForLevel(level);
    assert.equal(first, second, `уровень ${level}: выбор не детерминирован`);
    assert.equal(first.id, BIOME_IDS[getBiomeIndexForLevel(level)]);
    covered.add(first.id);
  }
  assert.equal(covered.size, 8);
  assert.equal(getBiomeForLevel(30).id, BIOME_IDS[5]);

  // Некорректные значения не ломают выбор и трактуются как 1-й уровень.
  for (const invalid of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(getBiomeForLevel(invalid).id, 'desert_canyon');
  }
  assert.equal(getBiomeForLevel(2.9).id, 'cursed_graveyard');
});

test('Props: план детерминирован, 10–20 объектов, без спама у танков и бочек', () => {
  for (const biome of BIOMES) {
    const first = planBiomeProps(biome, flatSurface);
    const second = planBiomeProps(biome, flatSurface);
    assert.deepEqual(first, second, `${biome.id}: план не детерминирован`);
    assert.ok(
      first.length >= 10 && first.length <= 20,
      `${biome.id}: ожидалось 10–20 Props, получено ${first.length}`,
    );

    const allowedKinds = new Map(biome.props.map((def) => [def.kind, def]));
    for (let i = 0; i < first.length; i += 1) {
      const prop = first[i];
      assert.ok(allowedKinds.has(prop.kind), `${biome.id}: чужой Prop ${prop.kind}`);
      const def = allowedKinds.get(prop.kind);
      assert.ok(prop.scale >= def.scaleMin && prop.scale <= def.scaleMax);
      assert.ok(prop.x >= BIOME_PROP_LAYOUT.margin && prop.x <= WORLD_WIDTH - BIOME_PROP_LAYOUT.margin);
      assert.ok(Math.abs(prop.x - TANK.playerX) >= BIOME_PROP_LAYOUT.tankClearance);
      assert.ok(Math.abs(prop.x - TANK.enemyX) >= BIOME_PROP_LAYOUT.tankClearance);
      for (const barrel of BARREL.positions) {
        assert.ok(Math.abs(prop.x - barrel.x) >= BIOME_PROP_LAYOUT.barrelClearance);
      }
      if (i > 0) {
        assert.ok(prop.x - first[i - 1].x >= BIOME_PROP_LAYOUT.minSpacing);
        assert.ok(prop.x >= first[i - 1].x, 'план должен быть отсортирован по X');
      }
    }
  }
});

test('Props: не ставятся на камень/кислоту и учитывают рельеф', () => {
  const biome = BIOMES[0];
  // Вся карта ниже порога грунта (камень/кислота) — пропов нет.
  assert.deepEqual(planBiomeProps(biome, () => TERRAIN.rockTopY + 10), []);
  assert.deepEqual(planBiomeProps(biome, () => Number.NaN), []);

  // Правая половина карты — камень: все пропы остаются на левой половине.
  const mixed = planBiomeProps(biome, (x) => (x < WORLD_WIDTH / 2 ? 500 : TERRAIN.rockTopY + 10));
  assert.ok(mixed.length > 0);
  for (const prop of mixed) {
    assert.ok(prop.x < WORLD_WIDTH / 2, `Prop на камне: x=${prop.x}`);
  }
});
