import { rarityOf } from '../render/rarity';
import type { Nubbin } from '../sim/types';

export const tideSpecies = new Set([
  'gloomdrake',
  'silkfin',
  'skysteed',
  'frillhorn',
  'spookgrin',
  'frostplume',
  'ferrysong',
  'stampbull',
  'hornfin',
  'ribbonwyrm',
  'shellhalo',
  'rockhorn',
  'snoutspine',
  'fluffkit',
  'emberfoal',
  'trihead',
  'palmtrio',
  'sicklewing',
  'pinchking',
  'stormwyrm',
  'clawdrake',
  'blazesteed',
  'floeglide',
  'eggheart',
  'prismbird',
]);

export function tideModifier(id: string, n: Nubbin): string {
  if (!tideSpecies.has(id)) return '';
  const rarity = rarityOf(n);
  return rarity === 'common' ? '' : '~tide:' + (rarity === 'legendary' ? 'mythical' : rarity);
}
