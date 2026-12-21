// Unit-тесты чистой логики настроек TopTanks (node --test, без зависимостей).
// Запуск: npm run test

import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS } from '../constants.ts';
import {
  SETTING_KEYS,
  normalizeSettings,
  parseSettings,
  serializeSettings,
  setSetting,
  toggleSetting,
} from './settings.ts';

const DEFAULTS = { music: true, sound: true, shake: true };

test('SETTINGS: непустой ключ хранения и булевы дефолты', () => {
  assert.equal(typeof SETTINGS.storageKey, 'string');
  assert.ok(SETTINGS.storageKey.length > 0);
  assert.equal(SETTINGS.storageKey, SETTINGS.storageKey.trim());
  assert.deepEqual({ ...SETTINGS.defaults }, DEFAULTS);
  assert.deepEqual(SETTING_KEYS, ['music', 'sound', 'shake']);
});

test('parseSettings: null, пустая строка и пробелы → дефолты (новый объект)', () => {
  for (const raw of [null, '', '   ', '\n\t']) {
    const parsed = parseSettings(raw);
    assert.deepEqual(parsed, DEFAULTS);
    assert.notEqual(parsed, SETTINGS.defaults);
  }
  assert.notEqual(parseSettings(null), parseSettings(null));
});

test('parseSettings: битый JSON → дефолты', () => {
  for (const raw of ['{', '{"music":', 'not json', '{music:false}', 'undefined']) {
    assert.deepEqual(parseSettings(raw), DEFAULTS, raw);
  }
});

test('parseSettings: не объект (массив, число, строка, boolean, null) → дефолты', () => {
  for (const raw of ['[]', '[true,false,true]', '123', '0', '"music"', 'true', 'false', 'null']) {
    assert.deepEqual(parseSettings(raw), DEFAULTS, raw);
  }
});

test('parseSettings: частично валидный объект сохраняет валидные поля', () => {
  assert.deepEqual(parseSettings('{"music":false}'), {
    music: false,
    sound: true,
    shake: true,
  });
  assert.deepEqual(parseSettings('{"sound":false,"shake":false}'), {
    music: true,
    sound: false,
    shake: false,
  });
  assert.deepEqual(parseSettings('{"music":false,"sound":true,"shake":false}'), {
    music: false,
    sound: true,
    shake: false,
  });
});

test('parseSettings: поля не-boolean заменяются дефолтом этого поля', () => {
  assert.deepEqual(parseSettings('{"music":0,"sound":"false","shake":null}'), DEFAULTS);
  assert.deepEqual(parseSettings('{"music":false,"sound":1,"shake":false}'), {
    music: false,
    sound: true,
    shake: false,
  });
  assert.deepEqual(parseSettings('{"music":[],"sound":{},"shake":true}'), DEFAULTS);
});

test('parseSettings: лишние поля игнорируются, ровно три ключа', () => {
  const parsed = parseSettings('{"music":false,"extra":1,"sound":true,"shake":false,"x":"y"}');
  assert.deepEqual(parsed, { music: false, sound: true, shake: false });
  assert.deepEqual(Object.keys(parsed).sort(), ['music', 'shake', 'sound']);
});

test('serializeSettings: JSON ровно с тремя булевыми полями', () => {
  const raw = serializeSettings({ music: false, sound: true, shake: false });
  const parsed = JSON.parse(raw);
  assert.deepEqual(parsed, { music: false, sound: true, shake: false });
  assert.deepEqual(Object.keys(parsed).sort(), ['music', 'shake', 'sound']);
  for (const key of ['music', 'sound', 'shake']) {
    assert.equal(typeof parsed[key], 'boolean', key);
  }
});

test('serializeSettings: приводимые значения и мусор дают только булевы поля', () => {
  const parsed = JSON.parse(
    serializeSettings({ music: 1, sound: 'yes', shake: 0 }),
  );
  assert.deepEqual(parsed, { music: true, sound: true, shake: true });
  assert.equal(typeof parsed.music, 'boolean');
  assert.equal(typeof parsed.sound, 'boolean');
  assert.equal(typeof parsed.shake, 'boolean');
});

test('serializeSettings → parseSettings: round-trip всех комбинаций', () => {
  for (const music of [true, false]) {
    for (const sound of [true, false]) {
      for (const shake of [true, false]) {
        const settings = { music, sound, shake };
        assert.deepEqual(parseSettings(serializeSettings(settings)), settings);
      }
    }
  }
});

test('toggleSetting: переключает все три ключа и не мутирует вход', () => {
  for (const key of SETTING_KEYS) {
    const input = { music: true, sound: true, shake: true };
    const snapshot = { ...input };
    const toggled = toggleSetting(input, key);
    assert.deepEqual(input, snapshot, 'вход не изменился');
    assert.notEqual(toggled, input, 'новый объект');
    assert.equal(toggled[key], false, key);
    for (const other of SETTING_KEYS) {
      if (other !== key) assert.equal(toggled[other], true, `${key}: ${other} не изменился`);
    }
    const back = toggleSetting(toggled, key);
    assert.deepEqual(back, snapshot);
    assert.notEqual(back, toggled);
  }
});

test('toggleSetting: работает и при дефолтах constants.ts', () => {
  const input = { ...DEFAULTS };
  const next = toggleSetting(input, 'sound');
  assert.equal(next.sound, false);
  assert.equal(input.sound, true);
  assert.deepEqual(next, { music: true, sound: false, shake: true });
});

test('setSetting: устанавливает поле значением без мутации входа', () => {
  const input = { music: true, sound: true, shake: true };
  for (const key of SETTING_KEYS) {
    const off = setSetting(input, key, false);
    assert.equal(off[key], false);
    assert.deepEqual(input, DEFAULTS);
    const on = setSetting(off, key, true);
    assert.equal(on[key], true);
    assert.deepEqual(on, DEFAULTS);
  }
});

test('normalizeSettings: всегда новый объект ровно с тремя полями', () => {
  const source = { music: false, sound: true, shake: false, extra: true };
  const normalized = normalizeSettings(source);
  assert.deepEqual(normalized, { music: false, sound: true, shake: false });
  assert.notEqual(normalized, source);
  assert.deepEqual(Object.keys(normalized).sort(), ['music', 'shake', 'sound']);
  assert.deepEqual(normalizeSettings(undefined), DEFAULTS);
  assert.deepEqual(normalizeSettings('text'), DEFAULTS);
  assert.deepEqual(normalizeSettings([]), DEFAULTS);
});
