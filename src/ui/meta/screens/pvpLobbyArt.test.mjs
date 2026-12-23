// Тесты чистых SVG-генераторов PvP-лобби (сцена биома, иконки, ландшафт, VS).
import test from 'node:test';
import assert from 'node:assert/strict';
import { BIOMES } from '../../../game/biomesConfig.ts';
import {
  LOBBY_ICON_NAMES,
  biomeCssVars,
  biomeSceneSvg,
  hexToRgbTriplet,
  lobbyIconSvg,
  terrainArtSvg,
  vsBadgeSvg,
} from './pvpLobbyArt.ts';

test('hexToRgbTriplet: полный и короткий hex, безопасный fallback', () => {
  assert.equal(hexToRgbTriplet('#3b82f6'), '59, 130, 246');
  assert.equal(hexToRgbTriplet('#ef4444'), '239, 68, 68');
  assert.equal(hexToRgbTriplet('#fff'), '255, 255, 255');
  assert.equal(hexToRgbTriplet('#0a0'), '0, 170, 0');
  assert.equal(hexToRgbTriplet('oops'), '255, 255, 255');
});

test('biomeCssVars: каждая палитра биома попадает в CSS-переменные', () => {
  for (const biome of BIOMES) {
    const vars = biomeCssVars(biome);
    const values = Object.values(vars);
    assert.ok(values.includes(biome.sky.skyTop), `${biome.id}: skyTop`);
    assert.ok(values.includes(biome.sky.skyBottom), `${biome.id}: skyBottom`);
    assert.ok(values.includes(biome.backdrop.hillsFar), `${biome.id}: hillsFar`);
    assert.ok(values.includes(biome.backdrop.accentSecondary), `${biome.id}: accentSecondary`);
    assert.ok(values.includes(biome.terrain.surface), `${biome.id}: terrain.surface`);
    assert.ok(values.includes(biome.terrain.scorched), `${biome.id}: terrain.scorched`);
    assert.ok(values.includes(biome.liquid.deep), `${biome.id}: liquid.deep`);
    for (const [name, value] of Object.entries(vars)) {
      assert.match(name, /^--biome-[a-z0-9-]+$/);
      assert.match(value, /^#[0-9a-fA-F]{6}$/);
    }
  }
});

test('biomeSceneSvg: валидная геометрическая сцена для всех биомов и fallback', () => {
  for (const biome of BIOMES) {
    const svg = biomeSceneSvg(biome.id);
    assert.match(svg, /^<svg class="tt-pvp__scene-svg" viewBox="0 0 1600 900"/);
    assert.ok(svg.includes('var(--biome-hills-far)'), `${biome.id}: far hills`);
    assert.ok(svg.includes('var(--biome-hills-near)'), `${biome.id}: near hills`);
    assert.ok(svg.includes('var(--biome-terrain-surface)'), `${biome.id}: ground`);
    assert.ok(svg.includes('var(--biome-liquid-main)'), `${biome.id}: liquid`);
    assert.ok(svg.includes('var(--biome-sun)'), `${biome.id}: sun`);
    assert.ok(!svg.includes('<circle'), `${biome.id}: без кругов`);
    assert.ok(!svg.includes('<ellipse'), `${biome.id}: без овалов`);
    assert.ok(!/NaN|undefined|Infinity/.test(svg), `${biome.id}: без NaN/undefined`);
    assert.equal(biomeSceneSvg(biome.id), svg, `${biome.id}: кэш стабилен`);
  }
  const fallback = biomeSceneSvg('unknown_biome');
  assert.equal(fallback, biomeSceneSvg(BIOMES[0].id));
  assert.ok(fallback.length > 1000);
});

test('lobbyIconSvg: все иконки объявлены, без кругов и мусора', () => {
  const unique = new Set(LOBBY_ICON_NAMES);
  assert.equal(unique.size, LOBBY_ICON_NAMES.length);
  for (const name of LOBBY_ICON_NAMES) {
    const svg = lobbyIconSvg(name);
    assert.match(svg, /^<svg class="tt-pvp-icon" viewBox="0 0 (24 24|32 32)"/, name);
    assert.ok(svg.includes('<polygon') || svg.includes('<rect'), `${name}: геометрия`);
    assert.ok(!svg.includes('<circle'), `${name}: без кругов`);
    assert.ok(!svg.includes('<ellipse'), `${name}: без овалов`);
    assert.ok(!svg.includes('<path'), `${name}: только polygon/rect`);
    assert.ok(!/NaN|undefined|Infinity/.test(svg), `${name}: без NaN/undefined`);
  }
});

test('terrainArtSvg: 4 силуэта ландшафта корректны и различны', () => {
  const presets = ['hills', 'canyon', 'platforms', 'caverns'];
  const arts = presets.map((preset) => terrainArtSvg(preset));
  for (let i = 0; i < presets.length; i += 1) {
    const svg = arts[i];
    assert.match(svg, /^<svg class="tt-pvp__terrain-svg" viewBox="0 0 120 60"/);
    assert.ok(svg.includes('<polygon'));
    assert.ok(!svg.includes('<circle') && !svg.includes('<ellipse'));
    assert.ok(!/NaN|undefined|Infinity/.test(svg));
  }
  assert.equal(new Set(arts).size, presets.length);
});

test('vsBadgeSvg: щит использует цвета игроков через CSS-переменные', () => {
  const svg = vsBadgeSvg();
  assert.ok(svg.includes('var(--pvp-p1)'));
  assert.ok(svg.includes('var(--pvp-p2)'));
  assert.ok(!svg.includes('<circle') && !svg.includes('<ellipse') && !svg.includes('<path'));
  assert.ok(!/NaN|undefined/.test(svg));
});
