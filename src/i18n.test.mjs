// Unit-тесты i18n (node:test, без DOM/Phaser).
// Запуск: node --test src/i18n.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { getLocale, onLocaleChange, setLocale, tr } from './i18n.ts';

test('i18n: по умолчанию русская локаль, tr возвращает ru-текст', () => {
  assert.equal(getLocale(), 'ru');
  assert.equal(tr('Привет', 'Hello'), 'Привет');
});

test('i18n: setLocale переключает локаль, tr выбирает текст по текущей локали', () => {
  setLocale('en');
  assert.equal(getLocale(), 'en');
  assert.equal(tr('Привет', 'Hello'), 'Hello');

  setLocale('ru');
  assert.equal(getLocale(), 'ru');
  assert.equal(tr('Привет', 'Hello'), 'Привет');
});

test('i18n: подписчики уведомляются при смене языка и отписываются', () => {
  setLocale('ru');
  const seen = [];
  const unsubscribe = onLocaleChange((locale) => seen.push(locale));

  setLocale('en');
  assert.deepEqual(seen, ['en']);

  setLocale('en');
  assert.deepEqual(seen, ['en'], 'повторная установка той же локали не уведомляет');

  unsubscribe();
  setLocale('ru');
  assert.deepEqual(seen, ['en'], 'после отписки слушатель не вызывается');
  assert.equal(getLocale(), 'ru');
});

test('i18n: невалидная локаль нормализуется в ru', () => {
  setLocale('en');
  const seen = [];
  const unsubscribe = onLocaleChange((locale) => seen.push(locale));

  setLocale('de');
  assert.equal(getLocale(), 'ru');
  assert.deepEqual(seen, ['ru']);

  unsubscribe();
});

test('i18n: работает без document', () => {
  const originalDocument = globalThis.document;
  delete globalThis.document;
  try {
    setLocale('en');
    assert.equal(getLocale(), 'en');
    setLocale('ru');
    assert.equal(getLocale(), 'ru');
  } finally {
    if (originalDocument !== undefined) {
      globalThis.document = originalDocument;
    }
  }
});

test('i18n: setLocale синхронизирует lang и текст #rotate-overlay p в document', () => {
  const originalDocument = globalThis.document;
  const overlayText = { textContent: '' };
  const fakeDocument = {
    documentElement: { lang: 'ru' },
    querySelector(selector) {
      return selector === '#rotate-overlay p' ? overlayText : null;
    },
  };
  globalThis.document = fakeDocument;
  try {
    setLocale('ru');
    setLocale('en');
    assert.equal(fakeDocument.documentElement.lang, 'en');
    assert.equal(
      overlayText.textContent,
      'Rotate your phone horizontally for a better experience',
    );

    setLocale('en');
    assert.equal(fakeDocument.documentElement.lang, 'en');

    setLocale('ru');
    assert.equal(fakeDocument.documentElement.lang, 'ru');
    assert.equal(
      overlayText.textContent,
      'Поверните телефон горизонтально для лучшей игры',
    );
  } finally {
    setLocale('ru');
    if (originalDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = originalDocument;
    }
  }
});
