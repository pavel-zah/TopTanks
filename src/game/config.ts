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
    scene: [GameScene],
  };

  return new Phaser.Game(config);
}
