import './style.css';
import { createGame } from './game/config';
import { getPlatformAdapter } from './game/platform/PlatformAdapter';

const platform = getPlatformAdapter();
void platform.init();

createGame('game');
