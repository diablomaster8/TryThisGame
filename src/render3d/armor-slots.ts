import * as THREE from 'three';
import type { GearItem, GearState, Nubbin } from '../sim/types';

/**
 * World-of-Warcraft-style modular equipment slots for both humans (Keeper / NPCs)
 * and creatures (Nubbins / species).
 *
 * Assets tag each GLB primitive with `extras.groveSlot` (exposed by GLTFLoader as
 * `geometry.userData.groveSlot` or `mesh.userData.groveSlot`):
 * - `'base'`: complete unarmored organic body underneath (always visible).
 * - Armor/wearable slots: `'head'`, `'shoulders'`, `'chest'`, `'back'`, `'wrists'`,
 *   `'hands'`, `'waist'`, `'legs'`, `'feet'`, `'neck'`, `'face'` (plus Studio 7 aliases
 *   `'top'`, `'coat'`, `'bracers'`, `'belt'`, `'boots'`).
 */
export const ARMOR_SLOTS = [
  'head',
  'shoulders',
  'chest',
  'back',
  'wrists',
  'hands',
  'waist',
  'legs',
  'feet',
  'neck',
  'face',
] as const;

export type ArmorSlot = (typeof ARMOR_SLOTS)[number];

export interface SlotEquip {
  /** Whether the slot is visible/equipped (`false` hides it to reveal the unarmored base). */
  equipped: boolean;
  /** Optional rarity tier for metallic/emissive tinting (`plain`..`set`, `basic`..`mythical`). */
  rarity?: string;
  /** Optional custom hex color override (e.g. `'#9eb6d4'`). */
  tint?: string;
  /** Optional custom emissive hex override for Mythical/Legendary inlays. */
  emissive?: string;
}

export type EquipmentLoadout = Partial<Record<ArmorSlot, SlotEquip | boolean | null>>;

/** Studio 7 and legacy slot name aliases normalized to canonical `ArmorSlot`. */
const SLOT_ALIAS: Record<string, ArmorSlot> = {
  top: 'head',
  hat: 'head',
  helm: 'head',
  pauldrons: 'shoulders',
  coat: 'chest',
  body: 'chest',
  armor: 'chest',
  satchel: 'back',
  backpack: 'back',
  cape: 'back',
  bracers: 'wrists',
  bracelet: 'wrists',
  gloves: 'hands',
  gauntlets: 'hands',
  belt: 'waist',
  greaves: 'legs',
  boots: 'feet',
  scarf: 'neck',
  charm: 'neck',
  goggles: 'face',
  lantern: 'hands',
};

export function normalizeArmorSlot(raw: string | undefined | null): ArmorSlot | 'base' | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  if (key === 'base') return 'base';
  if ((ARMOR_SLOTS as readonly string[]).includes(key)) return key as ArmorSlot;
  return SLOT_ALIAS[key] ?? null;
}

/** Rarity-driven metal/trim finish presets (WoW quality tiers + Grove tiers). */
const RARITY_FINISH: Record<string, { color: string; emissive?: string; emissiveIntensity?: number }> = {
  plain: { color: '#9aa4b2' },
  basic: { color: '#9aa4b2' },
  shiny: { color: '#6ea8f0' },
  uncommon: { color: '#6ea8f0' },
  fancy: { color: '#e6b84c', emissive: '#5a3c08', emissiveIntensity: 0.2 },
  rare: { color: '#c8d6e8', emissive: '#224466', emissiveIntensity: 0.15 },
  legendary: { color: '#e89834', emissive: '#ff7828', emissiveIntensity: 0.45 },
  mythical: { color: '#e8b43c', emissive: '#44f0d8', emissiveIntensity: 0.45 },
  set: { color: '#62d488', emissive: '#1e8858', emissiveIntensity: 0.35 },
  charm: { color: '#b480ff', emissive: '#6838d8', emissiveIntensity: 0.35 },
};

const BASE_TINT = new WeakMap<THREE.Material, THREE.Color>();

function resolveSlotState(
  loadout: EquipmentLoadout | null | undefined,
  slot: ArmorSlot,
): SlotEquip | null {
  if (!loadout) return null;
  const entry = loadout[slot];
  if (entry === undefined) return null;
  if (entry === null || entry === false) return { equipped: false };
  if (entry === true) return { equipped: true };
  return entry;
}

function applyMaterialFinish(mat: THREE.Material, state: SlotEquip): void {
  const m = mat as THREE.MeshStandardMaterial;
  if (!m || typeof m !== 'object' || !('color' in m) || !(m.color instanceof THREE.Color)) return;
  if (!BASE_TINT.has(m)) BASE_TINT.set(m, m.color.clone());
  const baseColor = BASE_TINT.get(m)!;

  const preset = state.rarity ? RARITY_FINISH[state.rarity.toLowerCase()] : undefined;
  const hex = state.tint ?? preset?.color;
  if (hex) {
    m.color.copy(baseColor).multiply(new THREE.Color(hex));
  } else {
    m.color.copy(baseColor);
  }
  if ('emissive' in m && m.emissive instanceof THREE.Color) {
    const eHex = state.emissive ?? preset?.emissive;
    if (eHex) {
      m.emissive.set(eHex);
      m.emissiveIntensity = preset?.emissiveIntensity ?? 0.35;
    }
  }
}

/**
 * Apply a modular `EquipmentLoadout` to any rigged 3D model (human or creature).
 * - Meshes tagged `base` stay visible.
 * - Meshes tagged with an `ArmorSlot` (or Studio 7 alias) are shown/hidden and tinted
 *   according to `loadout`. Unspecified slots remain in their default asset visibility.
 */
export function applyEquipmentLoadout(
  root: THREE.Object3D,
  loadout: EquipmentLoadout | null | undefined,
): { slotsFound: ArmorSlot[]; visibleSlots: ArmorSlot[]; hiddenSlots: ArmorSlot[] } {
  const found = new Set<ArmorSlot>();
  const visible = new Set<ArmorSlot>();
  const hidden = new Set<ArmorSlot>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const rawSlot =
      (mesh.geometry?.userData?.groveSlot as string | undefined) ??
      (mesh.userData?.groveSlot as string | undefined);
    const slot = normalizeArmorSlot(rawSlot);
    if (!slot) return;
    if (slot === 'base') {
      mesh.visible = true;
      return;
    }
    found.add(slot);
    const state = resolveSlotState(loadout, slot);
    if (state) {
      mesh.visible = state.equipped;
      if (state.equipped) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) applyMaterialFinish(mat, state);
      }
    }
    if (mesh.visible) visible.add(slot);
    else hidden.add(slot);
  });

  return {
    slotsFound: [...found],
    visibleSlots: [...visible],
    hiddenSlots: [...hidden],
  };
}

/** Build a `EquipmentLoadout` for the Keeper from `world.gear` (`keeper` + `items`). */
export function keeperLoadoutFromGear(gear: GearState | undefined): EquipmentLoadout | null {
  if (!gear) return null;
  const byId = new Map<string, GearItem>(gear.items.map((it) => [it.id, it]));
  const out: EquipmentLoadout = {};
  const map: Array<[string, ArmorSlot]> = [
    ['satchel', 'back'],
    ['boots', 'feet'],
    ['gloves', 'hands'],
    ['scarf', 'neck'],
    ['lantern', 'wrists'],
  ];
  for (const [gearSlot, armorSlot] of map) {
    const itemId = gear.keeper[gearSlot];
    const item = itemId ? byId.get(itemId) : undefined;
    out[armorSlot] = item ? { equipped: true, rarity: item.rarity } : { equipped: false };
  }
  return out;
}

/** Build a `EquipmentLoadout` for a creature/Nubbin from `world.gear` and `Nubbin` wear state. */
export function nubbinLoadoutFromGear(
  nubbin: Pick<Nubbin, 'id' | 'hat' | 'wear' | 'hideBelt'>,
  gear: GearState | undefined,
): EquipmentLoadout {
  const out: EquipmentLoadout = {};
  if (nubbin.hideBelt) out.waist = { equipped: false };
  else if (nubbin.hat || nubbin.wear) out.waist = { equipped: true };

  if (nubbin.hat !== undefined) out.head = { equipped: !!nubbin.hat };
  if (nubbin.wear?.back !== undefined) out.back = { equipped: !!nubbin.wear.back };
  if (nubbin.wear?.neck !== undefined) out.neck = { equipped: !!nubbin.wear.neck };
  if (nubbin.wear?.face !== undefined) out.face = { equipped: !!nubbin.wear.face };
  if (nubbin.wear?.body !== undefined) out.chest = { equipped: !!nubbin.wear.body };

  if (gear) {
    const byId = new Map<string, GearItem>(gear.items.map((it) => [it.id, it]));
    const slots = gear.nubbins[nubbin.id] ?? {};
    const map: Array<[string, ArmorSlot]> = [
      ['charm', 'neck'],
      ['bracelet', 'wrists'],
      ['backpack', 'back'],
    ];
    for (const [gearSlot, armorSlot] of map) {
      const itemId = slots[gearSlot];
      const item = itemId ? byId.get(itemId) : undefined;
      if (item) out[armorSlot] = { equipped: true, rarity: item.rarity };
      else if (!(armorSlot in out)) out[armorSlot] = { equipped: false };
    }
  }
  return out;
}
