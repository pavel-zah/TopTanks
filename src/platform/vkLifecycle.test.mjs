// Unit-тесты жизненного цикла VK Mini App (node --test, без реального DOM/VK).
// Запуск: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import { installVkLifecycle } from './vkLifecycle.ts';

function createFakeDocument(hidden = false) {
  const listeners = new Map();
  return {
    hidden,
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(listener);
    },
    removeEventListener(type, listener) {
      const list = listeners.get(type);
      if (!list) return;
      const index = list.indexOf(listener);
      if (index >= 0) list.splice(index, 1);
    },
    dispatch(type) {
      const list = [...(listeners.get(type) ?? [])];
      for (const listener of list) {
        listener({ type });
      }
    },
    listenerCount(type) {
      return (listeners.get(type) ?? []).length;
    },
  };
}

function createFakeVkSubscribe() {
  const listeners = new Set();
  return {
    listeners,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(type) {
      for (const listener of [...listeners]) {
        listener({ detail: { type, data: {} } });
      }
    },
  };
}

test('скрытие по visibilitychange и VKWebAppViewHide дедуплицируется', () => {
  const doc = createFakeDocument();
  const vk = createFakeVkSubscribe();
  const changes = [];
  const cleanup = installVkLifecycle((hidden) => changes.push(hidden), {
    document: doc,
    subscribeVk: (listener) => vk.subscribe(listener),
  });

  assert.deepEqual(changes, []);
  assert.equal(vk.listeners.size, 1);

  doc.hidden = true;
  doc.dispatch('visibilitychange');
  doc.dispatch('visibilitychange');
  vk.emit('VKWebAppViewHide');
  vk.emit('VKWebAppViewHide');

  assert.deepEqual(changes, [true]);
  cleanup();
});

test('возврат после обоих источников: сначала restore VK, потом вкладка', () => {
  const doc = createFakeDocument();
  const vk = createFakeVkSubscribe();
  const changes = [];
  const cleanup = installVkLifecycle((hidden) => changes.push(hidden), {
    document: doc,
    subscribeVk: (listener) => vk.subscribe(listener),
  });

  doc.hidden = true;
  doc.dispatch('visibilitychange');
  assert.deepEqual(changes, [true]);

  vk.emit('VKWebAppViewHide');
  assert.deepEqual(changes, [true]);

  vk.emit('VKWebAppViewRestore');
  assert.deepEqual(changes, [true], 'вкладка всё ещё скрыта — возврата нет');

  doc.hidden = false;
  doc.dispatch('visibilitychange');
  assert.deepEqual(changes, [true, false]);

  cleanup();
});

test('возврат после обоих источников: сначала вкладка, потом restore VK', () => {
  const doc = createFakeDocument();
  const vk = createFakeVkSubscribe();
  const changes = [];
  const cleanup = installVkLifecycle((hidden) => changes.push(hidden), {
    document: doc,
    subscribeVk: (listener) => vk.subscribe(listener),
  });

  doc.hidden = true;
  doc.dispatch('visibilitychange');
  vk.emit('VKWebAppViewHide');
  assert.deepEqual(changes, [true]);

  doc.hidden = false;
  doc.dispatch('visibilitychange');
  assert.deepEqual(changes, [true], 'VK всё ещё скрыт — возврата нет');

  vk.emit('VKWebAppViewRestore');
  assert.deepEqual(changes, [true, false]);

  cleanup();
});

test('VKWebAppViewRestore без скрытой вкладки сразу снимает скрытие', () => {
  const doc = createFakeDocument();
  const vk = createFakeVkSubscribe();
  const changes = [];
  const cleanup = installVkLifecycle((hidden) => changes.push(hidden), {
    document: doc,
    subscribeVk: (listener) => vk.subscribe(listener),
  });

  vk.emit('VKWebAppViewHide');
  vk.emit('VKWebAppViewRestore');
  vk.emit('VKWebAppViewRestore');

  assert.deepEqual(changes, [true, false]);
  cleanup();
});

test('вне VK работает только visibilitychange, без ошибок в Node', () => {
  const doc = createFakeDocument();
  const changes = [];
  const cleanup = installVkLifecycle((hidden) => changes.push(hidden), { document: doc });

  doc.hidden = true;
  doc.dispatch('visibilitychange');
  doc.hidden = false;
  doc.dispatch('visibilitychange');

  assert.deepEqual(changes, [true, false]);
  cleanup();

  // Без document (Node) и с дефолтной подпиской VK установка/очистка безопасны.
  const cleanupNoDocument = installVkLifecycle(() => {});
  cleanupNoDocument();
});

test('очистка снимает DOM-listener и VK-подписку, повторный вызов безопасен', () => {
  const doc = createFakeDocument();
  const vk = createFakeVkSubscribe();
  const changes = [];
  const cleanup = installVkLifecycle((hidden) => changes.push(hidden), {
    document: doc,
    subscribeVk: (listener) => vk.subscribe(listener),
  });

  assert.equal(doc.listenerCount('visibilitychange'), 1);
  assert.equal(vk.listeners.size, 1);

  cleanup();
  assert.equal(doc.listenerCount('visibilitychange'), 0);
  assert.equal(vk.listeners.size, 0);

  doc.hidden = true;
  doc.dispatch('visibilitychange');
  doc.hidden = false;
  doc.dispatch('visibilitychange');
  vk.emit('VKWebAppViewHide');
  vk.emit('VKWebAppViewRestore');
  assert.deepEqual(changes, []);

  cleanup();
});
