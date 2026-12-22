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
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [GameScene],
  };

  return new Phaser.Game(config);
}
