// Профили ботов (4 архетипа из ГДД §8.2; подключены к сцене в срезе 8).
// Ошибка и веса заданы в диапазоне 0..1; меньше accuracyError — точнее бот.

import { tr } from '../../i18n.ts';
import type { BotProfile } from './types';

export const BOT_PROFILES: readonly BotProfile[] = [
  {
    id: 'sniper',
    get name() {
      return tr('Артиллерист', 'Artilleryman');
    },
    archetype: 'sniper',
    accuracyError: 0.12,
    aimCorrectionRate: 0.5, // после промаха ошибка уменьшается на 50%
    aggressionWeight: 0.45,
    lootPriorityWeight: 0.25,
    hazardTargetWeight: 0.3,
  },
  {
    id: 'demolitionist',
    get name() {
      return tr('Подрывник', 'Demolitionist');
    },
    archetype: 'demolitionist',
    accuracyError: 0.2,
    aimCorrectionRate: 0.5,
    aggressionWeight: 0.4,
    lootPriorityWeight: 0.25,
    hazardTargetWeight: 0.95, // высокий приоритет бочек, мин и обрушения грунта
  },
  {
    id: 'loot_hunter',
    get name() {
      return tr('Охотник за лутом', 'Loot Hunter');
    },
    archetype: 'loot_hunter',
    accuracyError: 0.22,
    aimCorrectionRate: 0.5,
    aggressionWeight: 0.3,
    lootPriorityWeight: 0.95, // высокий приоритет ящиков
    hazardTargetWeight: 0.35,
  },
  {
    id: 'aggressor',
    get name() {
      return tr('Агрессор', 'Aggressor');
    },
    archetype: 'aggressor',
    accuracyError: 0.28,
    aimCorrectionRate: 0.5,
    aggressionWeight: 0.95, // сближение и атака в упор
    lootPriorityWeight: 0.35,
    hazardTargetWeight: 0.35,
  },
];

/** Находит профиль бота по id; возвращает undefined, если такого нет. */
export function getBotProfile(id: string): BotProfile | undefined {
  return BOT_PROFILES.find((profile) => profile.id === id);
}
