import Phaser from 'phaser';
import { GameScene } from './GameScene';
import { GAME } from './constants';
import { THEME } from '../ui/theme';

export function createGame(parent: string): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: GAME.width,
    height: GAME.height,
    backgroundColor: THEME.colors.bg.skyTop,
    scale: {
      // Размер canvas подстраивает GameScene под окно (с учётом DPR до 2x):
      // компактный логический мир боя (WORLD_WIDTH×GAME.height), камера показывает окно
      // CAMERA_VIEW.width×GAME.height и масштабирует его на экран.
      mode: Phaser.Scale.NONE,
    },
    // Отключаем сглаживание delta в TimeStep: после микро-подвисания физика и камера
    // не «догоняют» усреднённым dt (вся игровая логика уже зависит от dt напрямую).
    fps: {
      smoothStep: false,
    },
    render: {
      // Отключаем MSAA у WebGL-контекста (векторные края HUD/линий остаются на DPR-сглаживании):
      // на больших Retina-экранах это заметно снижает нагрузку на заполнение кадра.
      antialiasGL: false,
      // Просим браузер выбрать производительный GPU на устройствах с двумя видеокартами.
      powerPreference: 'high-performance',
    },
    scene: [GameScene],
  };

  return new Phaser.Game(config);
}
