import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  applyEquipmentLoadout,
  keeperLoadoutFromGear,
  normalizeArmorSlot,
  nubbinLoadoutFromGear,
} from '../../src/render3d/armor-slots';

function makeSlotMesh(slot: string, color = '#ffffff'): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.userData.groveSlot = slot;
  const mat = new THREE.MeshStandardMaterial({ color });
  return new THREE.Mesh(geo, mat);
}

describe('armor-slots', () => {
  it('normalizes canonical and Studio 7 slot aliases', () => {
    expect(normalizeArmorSlot('base')).toBe('base');
    expect(normalizeArmorSlot('top')).toBe('head');
    expect(normalizeArmorSlot('coat')).toBe('chest');
    expect(normalizeArmorSlot('bracers')).toBe('wrists');
    expect(normalizeArmorSlot('belt')).toBe('waist');
    expect(normalizeArmorSlot('boots')).toBe('feet');
    expect(normalizeArmorSlot('shoulders')).toBe('shoulders');
    expect(normalizeArmorSlot('unknown-slot')).toBeNull();
  });

  it('keeps base visible while toggling and tinting modular armor slots', () => {
    const group = new THREE.Group();
    const base = makeSlotMesh('base');
    const chest = makeSlotMesh('coat');
    const shoulders = makeSlotMesh('shoulders');
    const head = makeSlotMesh('top');
    group.add(base, chest, shoulders, head);

    const res = applyEquipmentLoadout(group, {
      chest: { equipped: true, rarity: 'mythical' },
      shoulders: false,
      head: { equipped: true, rarity: 'shiny' },
    });

    expect(base.visible).toBe(true);
    expect(chest.visible).toBe(true);
    expect(shoulders.visible).toBe(false);
    expect(head.visible).toBe(true);
    expect(res.visibleSlots).toEqual(['chest', 'head']);
    expect(res.hiddenSlots).toEqual(['shoulders']);

    // Unequipping chest hides it without affecting base
    applyEquipmentLoadout(group, { chest: null, shoulders: true });
    expect(base.visible).toBe(true);
    expect(chest.visible).toBe(false);
    expect(shoulders.visible).toBe(true);
  });

  it('maps Keeper and Nubbin GearState to modular equipment loadouts', () => {
    const gear = {
      items: [
        { id: 'i1', base: 'boots', slot: 'boots', rarity: 'legendary', level: 3, affixes: [] },
        { id: 'i2', base: 'bracelet', slot: 'bracelet', rarity: 'fancy', level: 2, affixes: [] },
      ],
      keeper: { boots: 'i1' },
      nubbins: { n1: { bracelet: 'i2' } },
      next: 3,
    };
    const kLoad = keeperLoadoutFromGear(gear);
    expect(kLoad?.feet).toEqual({ equipped: true, rarity: 'legendary' });
    expect(kLoad?.back).toEqual({ equipped: false });

    const nLoad = nubbinLoadoutFromGear({ id: 'n1', hat: null, hideBelt: true }, gear);
    expect(nLoad.wrists).toEqual({ equipped: true, rarity: 'fancy' });
    expect(nLoad.waist).toEqual({ equipped: false });
    expect(nLoad.head).toEqual({ equipped: false });
  });
});
