// Адаптер платформы: локальный mock для веб-запуска без VK.
// VK Bridge и VKWebAppInit подключаются через platform/vkBridge, platform/vkPlatform
// и meta/vkStorageAdapter.

export interface PlatformAdapter {
  readonly name: 'web' | 'vk';
  init(): Promise<void>;
  load(key: string): Promise<string | null>;
  save(key: string, value: string): Promise<void>;
}

class MockPlatformAdapter implements PlatformAdapter {
  readonly name = 'web' as const;

  async init(): Promise<void> {
    // Локальная версия не требует инициализации SDK.
  }

  async load(key: string): Promise<string | null> {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  async save(key: string, value: string): Promise<void> {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // В приватном режиме/при переполнении просто игнорируем сохранение.
    }
  }
}

let sharedAdapter: PlatformAdapter | null = null;

/** Общий singleton адаптера: один и тот же экземпляр в main.ts и GameScene. */
export function getPlatformAdapter(): PlatformAdapter {
  if (!sharedAdapter) {
    sharedAdapter = new MockPlatformAdapter();
  }
  return sharedAdapter;
}

export function createPlatformAdapter(): PlatformAdapter {
  return getPlatformAdapter();
}
