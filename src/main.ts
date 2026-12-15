import './style.css';
import { createGame } from './game/config';
import { createPlatformAdapter } from './game/platform/PlatformAdapter';

const platform = createPlatformAdapter();
void platform.init();

createGame('game');
