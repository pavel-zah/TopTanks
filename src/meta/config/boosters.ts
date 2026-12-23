// Конфиги 5 расходных бустеров перед боем (extra.md §3.1).
// Цены в монетах и эффекты в готовых значениях для BattleModifiers.

import { tr } from '../../i18n.ts';
import type { BoosterId } from '../types.ts';

/** Максимум бустеров одного вида в инвентаре (совпадает с normalizer сохранения). */
export const MAX_BOOSTER_COUNT = 9999;

/** Максимум одновременно надетых бустеров на следующий бой. */
export const MAX_EQUIPPED_BOOSTERS = 3;

/** Бронепластина: +20% к максимальному HP на 1 бой. */
export const ARMOR_PLATE_HP_MULTIPLIER = 1.2;
/** Двойной бак: +40% к запасу топлива на 1 бой. */
export const DOUBLE_TANK_FUEL_MULTIPLIER = 1.4;
/** Лазерный баллистик: длина линии траектории прицела ×1.5 на 1 бой. */
export const LASER_BALLISTICS_AIM_LENGTH_MULTIPLIER = 1.5;
/** Супер-заряд: первый выстрел в бою наносит ×1.5 урона. */
export const SUPER_CHARGE_FIRST_SHOT_MULTIPLIER = 1.5;
/** Ремкомплект: восстанавливает 25% максимального HP. */
export const REPAIR_KIT_AUTO_REPAIR_PERCENT = 0.25;
/** Ремкомплект: порог HP в процентах, при падении ниже которого срабатывает ремонт. */
export const REPAIR_KIT_TRIGGER_HP_PERCENT = 30;

export interface BoosterDef {
  id: BoosterId;
  title: string;
  description: string;
  /** Цена покупки в монетах. */
  price: number;
  /** Множитель максимального HP (перемножается с базовым hpMultiplier). */
  hpMultiplier?: number;
  /** Множитель запаса топлива (перемножается с базовым fuelMultiplier). */
  fuelMultiplier?: number;
  /** Множитель длины линии траектории прицела. */
  aimLengthMultiplier?: number;
  /** Итоговый множитель урона первого выстрела в бою. */
  firstShotDamageMultiplier?: number;
  /** Доля HP для авто-восстановления (порог срабатывания — REPAIR_KIT_TRIGGER_HP_PERCENT). */
  autoRepairPercent?: number;
}

/** Цены всех бустеров в монетах. */
export const BOOSTER_PRICES: Readonly<Record<BoosterId, number>> = {
  armor_plate: 100,
  double_tank: 80,
  laser_ballistics: 120,
  super_charge: 150,
  repair_kit: 120,
};

/** Пять бустеров строго по ТЗ (extra.md §3.1). */
export const BOOSTER_DEFS: readonly BoosterDef[] = [
  {
    id: 'armor_plate',
    get title() {
      return tr('Бронепластина', 'Armor Plate');
    },
    get description() {
      return tr('+20% к максимальному HP на 1 бой.', '+20% to maximum HP for 1 battle.');
    },
    price: BOOSTER_PRICES.armor_plate,
    hpMultiplier: ARMOR_PLATE_HP_MULTIPLIER,
  },
  {
    id: 'double_tank',
    get title() {
      return tr('Двойной бак', 'Double Tank');
    },
    get description() {
      return tr('+40% к запасу топлива на 1 бой.', '+40% to fuel capacity for 1 battle.');
    },
    price: BOOSTER_PRICES.double_tank,
    fuelMultiplier: DOUBLE_TANK_FUEL_MULTIPLIER,
  },
  {
    id: 'laser_ballistics',
    get title() {
      return tr('Лазерный баллистик', 'Laser Ballistics');
    },
    get description() {
      return tr(
        'Удлинённая линия траектории прицела (×1.5) на 1 бой.',
        'Extended aiming trajectory line (×1.5) for 1 battle.',
      );
    },
    price: BOOSTER_PRICES.laser_ballistics,
    aimLengthMultiplier: LASER_BALLISTICS_AIM_LENGTH_MULTIPLIER,
  },
  {
    id: 'super_charge',
    get title() {
      return tr('Супер-заряд', 'Super Charge');
    },
    get description() {
      return tr(
        'Первый выстрел в бою наносит ×1.5 урона.',
        'The first shot of the battle deals ×1.5 damage.',
      );
    },
    price: BOOSTER_PRICES.super_charge,
    firstShotDamageMultiplier: SUPER_CHARGE_FIRST_SHOT_MULTIPLIER,
  },
  {
    id: 'repair_kit',
    get title() {
      return tr('Ремкомплект', 'Repair Kit');
    },
    get description() {
      return tr(
        'Автоматически восстанавливает 25% HP при падении ниже 30% (1 раз за бой).',
        'Automatically restores 25% HP when falling below 30% (once per battle).',
      );
    },
    price: BOOSTER_PRICES.repair_kit,
    autoRepairPercent: REPAIR_KIT_AUTO_REPAIR_PERCENT,
  },
];

/** Находит описание бустера по id; undefined для неизвестного id. */
export function getBoosterDef(id: string): BoosterDef | undefined {
  return BOOSTER_DEFS.find((def) => def.id === id);
}
