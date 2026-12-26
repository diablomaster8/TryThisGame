"""
Local Blender 5.3.1 Generator for 24 NEW Grove Seasonal, Arena, Hollow & Village 3D Props (v4 pack).
100% original to Grove (zero copyrighted names, zero network calls).
Exports 24 lean, grounded, emissive-accented glTF 2.0 binary (.glb) models into
public/models/props/<id>.glb and idempotently merges them into manifest.json
(preserving all 60 existing props -> 84 total props!).

Categories:
  - Seasonal & Weather Decor (6): snowman_plush, autumn_maple_tree, spring_flower_arch,
    summer_beach_umbrella, rain_puddle_stepping_stones, frost_pine_tree
  - Battle Arena & Training Gear (6): arena_banner_sun, arena_banner_moon, sparring_dummy,
    speed_hurdle, stamina_treadmill, champion_pedestal
  - Dungeon & Hollow Props (6): hollow_rune_gate, mine_cart_crystal, ancient_brazier,
    stalagmite_spire, treasure_chest_gold, portal_compass_stone
  - Cozy Village & Market Props (6): market_stall_canopy, tea_table_set, garden_bench,
    mailbox_birdhouse, windmill_mini, campfire_stew_pot
"""
import json
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
REPO_DIR = argv[argv.index('--repo') + 1] if '--repo' in argv else ''
PROPS_DIR = os.path.join(REPO_DIR, 'public', 'models', 'props')
os.makedirs(PROPS_DIR, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(h):
    h = h.lstrip('#')
    return (
        srgb_to_linear(int(h[0:2], 16) / 255.0),
        srgb_to_linear(int(h[2:4], 16) / 255.0),
        srgb_to_linear(int(h[4:6], 16) / 255.0),
        1.0,
    )


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, col, metallic=0.0, rough=0.72, emissive=0.0):
    m = bpy.data.materials.new(name=name)
    rgba = hex_to_rgba(col)
    m.diffuse_color = rgba
    m.metallic = metallic
    m.roughness = rough
    if m.node_tree:
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        if bsdf:
            bsdf.inputs['Base Color'].default_value = rgba
            bsdf.inputs['Metallic'].default_value = metallic
            bsdf.inputs['Roughness'].default_value = rough
            if emissive > 0.0 and 'Emission Color' in bsdf.inputs:
                bsdf.inputs['Emission Color'].default_value = rgba
                bsdf.inputs['Emission Strength'].default_value = emissive
    return m


def part(kind, name, material, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), segs=12):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == 'sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(6, segs // 2 + 1), radius=0.5)
    elif kind == 'cone':
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=max(6, segs), radius1=0.5, radius2=0.04, depth=1.0)
    elif kind == 'cyl':
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=max(6, segs), radius1=0.5, radius2=0.5, depth=1.0)
    elif kind == 'cube':
        bmesh.ops.create_cube(bm, size=1.0)
    elif kind == 'torus':
        r_maj, r_min, nu, nv = 0.42, 0.11, 14, 7
        verts = []
        for iu in range(nu):
            th = 2 * math.pi * iu / nu
            for iv in range(nv):
                ph = 2 * math.pi * iv / nv
                rr = r_maj + r_min * math.cos(ph)
                verts.append(bm.verts.new((rr * math.cos(th), rr * math.sin(th), r_min * math.sin(ph))))
        for iu in range(nu):
            nu2 = (iu + 1) % nu
            for iv in range(nv):
                nv2 = (iv + 1) % nv
                bm.faces.new((verts[iu * nv + iv], verts[nu2 * nv + iv], verts[nu2 * nv + nv2], verts[iu * nv + nv2]))
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    obj.location = loc
    obj.scale = scale
    obj.rotation_euler = Euler(rot, 'XYZ')
    return obj


def ground_all():
    bpy.context.view_layer.update()
    min_z = 999.0
    for o in bpy.data.objects:
        if o.type == 'MESH':
            for c in o.bound_box:
                wz = (o.matrix_world @ Vector(c)).z
                if wz < min_z:
                    min_z = wz
    if min_z < 999.0:
        for o in bpy.data.objects:
            if o.type == 'MESH':
                o.location.z -= min_z
    bpy.context.view_layer.update()


def build_prop(sp):
    pid = sp['id']
    m_wood = mat('wood', '#8a5a32', rough=0.84)
    m_bark = mat('bark', '#5c3c24', rough=0.90)
    m_stone = mat('stone', '#8f96a3', rough=0.88)
    m_slate = mat('slate', '#475569', rough=0.82)
    m_snow = mat('snow', '#f8fafc', rough=0.58)
    m_gold = mat('gold', '#facc15', metallic=0.72, rough=0.28, emissive=0.35)
    m_iron = mat('iron', '#334155', metallic=0.78, rough=0.34)
    m_cream = mat('cream', '#fff3d6', rough=0.68)

    # ---- Seasonal & Weather Decor (6) ----
    if pid == 'snowman_plush':
        m_scarf = mat('scarf', '#ef4444', rough=0.85)
        m_nose = mat('carrot', '#f97316', rough=0.75)
        part('sphere', 'base', m_snow, (0, 0, 0.28), (0.64, 0.62, 0.56), segs=12)
        part('sphere', 'mid', m_snow, (0, 0, 0.66), (0.48, 0.46, 0.44), segs=12)
        part('sphere', 'head', m_snow, (0, 0, 0.96), (0.34, 0.34, 0.32), segs=12)
        part('torus', 'scarf', m_scarf, (0, 0, 0.80), (0.38, 0.38, 0.20))
        part('cone', 'carrot', m_nose, (0, -0.22, 0.96), (0.07, 0.07, 0.20), (-math.pi / 2, 0, 0), segs=8)
        part('cyl', 'hat_brim', m_iron, (0, 0, 1.11), (0.40, 0.40, 0.05), segs=10)
        part('cyl', 'hat_top', m_iron, (0, 0, 1.24), (0.26, 0.26, 0.24), segs=10)
    elif pid == 'autumn_maple_tree':
        m_a1 = mat('maple_red', '#dc2626', rough=0.68)
        m_a2 = mat('maple_gold', '#f59e0b', rough=0.66)
        part('cyl', 'trunk', m_bark, (0, 0, 0.55), (0.24, 0.24, 1.10), segs=10)
        part('sphere', 'can_c', m_a1, (0, 0, 1.22), (0.98, 0.92, 0.66), segs=12)
        part('sphere', 'can_l', m_a2, (-0.34, 0.10, 1.06), (0.58, 0.54, 0.44), segs=10)
        part('sphere', 'can_r', m_a2, (0.32, -0.10, 1.10), (0.56, 0.52, 0.44), segs=10)
    elif pid == 'spring_flower_arch':
        m_vine = mat('vine', '#22c55e', rough=0.78)
        m_pink = mat('pink', '#f472b6', rough=0.55, emissive=0.2)
        m_yel = mat('yel', '#fde047', rough=0.55, emissive=0.25)
        for sx in (-0.52, 0.52):
            part('cyl', f'post_{sx}', m_wood, (sx, 0, 0.56), (0.12, 0.12, 1.12), segs=8)
        part('torus', 'arch', m_vine, (0, 0, 1.02), (1.28, 0.30, 0.96), (math.pi / 2, 0, 0))
        for k in range(7):
            ang = math.pi * k / 6
            fx, fz = -0.52 * math.cos(ang), 1.02 + 0.38 * math.sin(ang)
            part('sphere', f'bloom_{k}', m_pink if k % 2 == 0 else m_yel, (fx, -0.06, fz), (0.16, 0.12, 0.16), segs=8)
    elif pid == 'summer_beach_umbrella':
        m_red = mat('u_red', '#f43f5e', rough=0.7)
        m_wht = mat('u_wht', '#f8fafc', rough=0.7)
        part('cyl', 'base', m_stone, (0, 0, 0.06), (0.36, 0.36, 0.12), segs=10)
        part('cyl', 'pole', m_wood, (0, 0, 0.62), (0.06, 0.06, 1.18), (0.12, 0.08, 0), segs=8)
        part('cone', 'canopy', m_red, (0.05, -0.07, 1.16), (1.24, 1.24, 0.36), (0.12, 0.08, 0), segs=10)
        part('torus', 'stripe', m_wht, (0.05, -0.07, 1.05), (1.16, 1.16, 0.14), (0.12, 0.08, 0))
    elif pid == 'rain_puddle_stepping_stones':
        m_wat = mat('puddle', '#38bdf8', rough=0.14, emissive=0.35)
        part('cyl', 'puddle', m_wat, (0, 0, 0.02), (1.18, 0.92, 0.04), segs=14)
        for idx, (ox, oy, sx, sy) in enumerate([(-0.28, -0.10, 0.32, 0.26), (0.04, 0.14, 0.30, 0.24), (0.32, -0.06, 0.28, 0.24)]):
            part('cyl', f'stone_{idx}', m_stone, (ox, oy, 0.06), (sx, sy, 0.08), segs=9)
    elif pid == 'frost_pine_tree':
        m_pine = mat('pine', '#0f766e', rough=0.78)
        part('cyl', 'trunk', m_bark, (0, 0, 0.24), (0.18, 0.18, 0.48), segs=8)
        for k, (z, r, h) in enumerate([(0.58, 0.92, 0.56), (0.94, 0.72, 0.50), (1.26, 0.50, 0.44)]):
            part('cone', f'tier_{k}', m_pine, (0, 0, z), (r, r, h), segs=10)
            part('cone', f'snow_{k}', m_snow, (0, 0, z + 0.08), (r * 0.80, r * 0.80, h * 0.65), segs=10)

    # ---- Battle Arena & Training Gear (6) ----
    elif pid in ('arena_banner_sun', 'arena_banner_moon'):
        is_sun = pid == 'arena_banner_sun'
        m_cloth = mat('cloth', '#f59e0b' if is_sun else '#6366f1', rough=0.78)
        m_em = mat('emblem', '#fef08a' if is_sun else '#c7d2fe', rough=0.25, emissive=0.75)
        part('cyl', 'base', m_stone, (0, 0, 0.07), (0.38, 0.38, 0.14), segs=10)
        part('cyl', 'pole', m_iron, (0, 0, 0.82), (0.07, 0.07, 1.56), segs=8)
        part('cube', 'cross', m_gold, (0, 0, 1.46), (0.64, 0.06, 0.06))
        part('cube', 'cloth', m_cloth, (0, -0.04, 1.02), (0.50, 0.04, 0.82))
        part('sphere', 'emblem', m_em, (0, -0.07, 1.06), (0.24, 0.05, 0.24), segs=10)
    elif pid == 'sparring_dummy':
        m_burlap = mat('burlap', '#d9a05b', rough=0.92)
        m_band = mat('band', '#ef4444', rough=0.8)
        part('cyl', 'base', m_wood, (0, 0, 0.06), (0.58, 0.58, 0.12), segs=10)
        part('cyl', 'post', m_bark, (0, 0, 0.56), (0.14, 0.14, 0.96), segs=8)
        part('cyl', 'torso', m_burlap, (0, 0, 0.78), (0.40, 0.36, 0.54), segs=10)
        part('sphere', 'head', m_burlap, (0, 0, 1.18), (0.30, 0.30, 0.30), segs=10)
        part('torus', 'belt', m_band, (0, 0, 0.72), (0.44, 0.40, 0.20))
        part('cyl', 'arm_bar', m_wood, (0, 0, 0.90), (0.09, 0.09, 0.86), (0, math.pi / 2, 0), segs=8)
    elif pid == 'speed_hurdle':
        m_bar = mat('hbar', '#f97316', rough=0.5)
        for sx in (-0.42, 0.42):
            part('cube', f'foot_{sx}', m_iron, (sx, 0, 0.04), (0.10, 0.34, 0.08))
            part('cyl', f'post_{sx}', m_iron, (sx, 0, 0.32), (0.06, 0.06, 0.56), segs=8)
        part('cube', 'rail', m_bar, (0, 0, 0.58), (0.94, 0.08, 0.12))
    elif pid == 'stamina_treadmill':
        m_belt = mat('belt', '#1e293b', rough=0.9)
        m_trim = mat('t_trim', '#14b8a6', rough=0.45, emissive=0.25)
        part('cube', 'deck', m_iron, (0, 0, 0.12), (0.64, 1.06, 0.18))
        part('cube', 'belt', m_belt, (0, 0, 0.22), (0.50, 0.94, 0.04))
        for sx in (-0.30, 0.30):
            part('cyl', f'upright_{sx}', m_iron, (sx, -0.44, 0.56), (0.06, 0.06, 0.82), segs=8)
        part('cube', 'console', m_trim, (0, -0.44, 0.92), (0.60, 0.18, 0.16), (-0.4, 0, 0))
    elif pid == 'champion_pedestal':
        m_gem = mat('p_gem', '#38bdf8', rough=0.15, emissive=0.8)
        part('cyl', 'step1', m_stone, (0, 0, 0.10), (0.96, 0.96, 0.20), segs=8)
        part('cyl', 'step2', m_cream, (0, 0, 0.30), (0.72, 0.72, 0.22), segs=8)
        part('cyl', 'step3', m_gold, (0, 0, 0.52), (0.48, 0.48, 0.26), segs=8)
        part('sphere', 'orb', m_gem, (0, 0, 0.82), (0.24, 0.24, 0.24), segs=10)

    # ---- Dungeon & Hollow Props (6) ----
    elif pid == 'hollow_rune_gate':
        m_rune = mat('rune', '#22d3ee', rough=0.2, emissive=1.05)
        for sx in (-0.48, 0.48):
            part('cube', f'pillar_{sx}', m_slate, (sx, 0, 0.68), (0.26, 0.26, 1.36))
            part('cube', f'rune_{sx}', m_rune, (sx, -0.14, 0.68), (0.08, 0.04, 0.84))
        part('cube', 'lintel', m_slate, (0, 0, 1.44), (1.28, 0.32, 0.24))
        part('sphere', 'keystone', m_rune, (0, -0.16, 1.44), (0.18, 0.12, 0.18), segs=8)
    elif pid == 'mine_cart_crystal':
        m_c1 = mat('mc1', '#a855f7', rough=0.2, emissive=0.8)
        m_c2 = mat('mc2', '#38bdf8', rough=0.2, emissive=0.75)
        part('cube', 'tub', m_iron, (0, 0, 0.32), (0.74, 0.52, 0.36))
        for sx in (-0.24, 0.24):
            for sy in (-0.28, 0.28):
                part('cyl', f'w_{sx}_{sy}', m_slate, (sx, sy, 0.12), (0.20, 0.20, 0.07), (math.pi / 2, 0, 0), segs=10)
        part('cone', 'crys1', m_c1, (-0.12, 0, 0.60), (0.22, 0.22, 0.42), (0.2, -0.3, 0), segs=6)
        part('cone', 'crys2', m_c2, (0.14, 0.06, 0.56), (0.20, 0.20, 0.38), (-0.15, 0.35, 0), segs=6)
    elif pid == 'ancient_brazier':
        m_fire = mat('b_fire', '#fb923c', rough=0.25, emissive=1.15)
        part('cyl', 'base', m_slate, (0, 0, 0.10), (0.48, 0.48, 0.20), segs=8)
        part('cyl', 'stem', m_iron, (0, 0, 0.38), (0.22, 0.22, 0.46), segs=8)
        part('cyl', 'bowl', m_iron, (0, 0, 0.64), (0.56, 0.56, 0.18), segs=10)
        for k, (ox, oy, h) in enumerate([(0, 0, 0.42), (-0.12, 0.08, 0.28), (0.12, -0.06, 0.30)]):
            part('cone', f'flame_{k}', m_fire, (ox, oy, 0.78 + h * 0.25), (0.22, 0.22, h), segs=7)
    elif pid == 'stalagmite_spire':
        m_tip = mat('s_tip', '#94a3b8', rough=0.72)
        part('cone', 'main', m_slate, (0, 0, 0.56), (0.48, 0.44, 1.12), segs=7)
        part('cone', 'side_a', m_tip, (-0.24, 0.10, 0.32), (0.28, 0.26, 0.64), (0.12, -0.22, 0), segs=6)
        part('cone', 'side_b', m_tip, (0.22, -0.10, 0.26), (0.24, 0.22, 0.52), (-0.1, 0.2, 0), segs=6)
    elif pid == 'treasure_chest_gold':
        m_glow = mat('cglow', '#fef08a', rough=0.2, emissive=0.75)
        part('cube', 'box', m_wood, (0, 0, 0.20), (0.68, 0.44, 0.36))
        part('cube', 'lid', m_wood, (0, 0.16, 0.46), (0.68, 0.42, 0.18), (-0.55, 0, 0))
        part('cube', 'trim', m_gold, (0, -0.22, 0.28), (0.14, 0.06, 0.14))
        part('sphere', 'loot', m_glow, (0, -0.02, 0.38), (0.42, 0.24, 0.12), segs=10)
    elif pid == 'portal_compass_stone':
        m_cyan = mat('pc_cyan', '#38bdf8', rough=0.2, emissive=0.95)
        part('cyl', 'slab', m_stone, (0, 0, 0.08), (0.94, 0.94, 0.16), segs=12)
        part('torus', 'ring', m_cyan, (0, 0, 0.17), (0.76, 0.76, 0.16))
        for k in range(4):
            ang = k * math.pi / 2
            part('cone', f'pt_{k}', m_gold, (math.cos(ang) * 0.24, math.sin(ang) * 0.24, 0.19), (0.12, 0.12, 0.28), (0, math.pi / 2, ang), segs=4)

    # ---- Cozy Village & Market Props (6) ----
    elif pid == 'market_stall_canopy':
        m_awning = mat('awning', '#e11d48', rough=0.75)
        part('cube', 'counter', m_wood, (0, 0, 0.26), (1.10, 0.50, 0.52))
        for sx in (-0.50, 0.50):
            for sy in (-0.20, 0.20):
                part('cyl', f'p_{sx}_{sy}', m_bark, (sx, sy, 0.62), (0.07, 0.07, 1.18), segs=8)
        part('cube', 'roof', m_awning, (0, 0, 1.24), (1.28, 0.78, 0.10), (0.20, 0, 0))
        part('cube', 'trim', m_cream, (0, -0.34, 1.12), (1.28, 0.06, 0.12))
    elif pid == 'tea_table_set':
        m_pot = mat('pot', '#f472b6', rough=0.35)
        part('cyl', 'top', m_cream, (0, 0, 0.44), (0.78, 0.78, 0.07), segs=14)
        part('cyl', 'leg', m_wood, (0, 0, 0.22), (0.12, 0.12, 0.42), segs=8)
        part('cyl', 'base', m_wood, (0, 0, 0.04), (0.42, 0.42, 0.08), segs=10)
        part('sphere', 'teapot', m_pot, (0, 0, 0.56), (0.22, 0.22, 0.18), segs=10)
        for sx in (-0.22, 0.22):
            part('cyl', f'cup_{sx}', m_snow, (sx, -0.06, 0.52), (0.09, 0.09, 0.09), segs=8)
    elif pid == 'garden_bench':
        part('cube', 'seat', m_wood, (0, 0, 0.30), (1.06, 0.38, 0.07))
        part('cube', 'back', m_wood, (0, 0.16, 0.56), (1.06, 0.07, 0.34), (-0.18, 0, 0))
        for sx in (-0.42, 0.42):
            part('cube', f'leg_f_{sx}', m_iron, (sx, -0.14, 0.15), (0.08, 0.08, 0.30))
            part('cube', f'leg_b_{sx}', m_iron, (sx, 0.14, 0.28), (0.08, 0.08, 0.56))
    elif pid == 'mailbox_birdhouse':
        m_roof = mat('mb_roof', '#0ea5e9', rough=0.6)
        part('cyl', 'post', m_bark, (0, 0, 0.46), (0.09, 0.09, 0.92), segs=8)
        part('cube', 'box', m_cream, (0, 0, 0.94), (0.34, 0.30, 0.28))
        part('cone', 'roof', m_roof, (0, 0, 1.18), (0.46, 0.42, 0.24), segs=4)
        part('sphere', 'hole', m_iron, (0, -0.16, 0.94), (0.10, 0.04, 0.10), segs=8)
    elif pid == 'windmill_mini':
        m_sail = mat('sail', '#fef3c7', rough=0.8)
        part('cone', 'tower', m_cream, (0, 0, 0.56), (0.56, 0.56, 1.12), segs=8)
        part('cone', 'cap', mat('cap', '#dc2626', rough=0.65), (0, 0, 1.18), (0.44, 0.44, 0.28), segs=8)
        for k in range(4):
            ang = k * math.pi / 2 + 0.4
            part('cube', f'sail_{k}', m_sail, (math.cos(ang) * 0.24, -0.22, 0.92 + math.sin(ang) * 0.24), (0.46, 0.03, 0.12), (0, ang, 0))
    elif pid == 'campfire_stew_pot':
        m_stew = mat('stew', '#f97316', rough=0.35, emissive=0.5)
        for k in range(3):
            ang = k * 2 * math.pi / 3
            part('cyl', f'tripod_{k}', m_bark, (math.cos(ang) * 0.28, math.sin(ang) * 0.28, 0.52), (0.05, 0.05, 1.12), (0.45 * math.sin(ang), -0.45 * math.cos(ang), 0), segs=6)
        part('sphere', 'pot', m_iron, (0, 0, 0.36), (0.48, 0.48, 0.36), segs=12)
        part('cyl', 'stew', m_stew, (0, 0, 0.48), (0.38, 0.38, 0.08), segs=10)
        for k in range(4):
            ang = k * math.pi / 2
            part('cube', f'log_{k}', m_wood, (math.cos(ang) * 0.18, math.sin(ang) * 0.18, 0.06), (0.36, 0.09, 0.09), (0, 0, ang))

    ground_all()


NEW_PROPS = [
    # Seasonal & Weather Decor (6)
    {'id': 'snowman_plush', 'category': 'seasonal'},
    {'id': 'autumn_maple_tree', 'category': 'seasonal'},
    {'id': 'spring_flower_arch', 'category': 'seasonal'},
    {'id': 'summer_beach_umbrella', 'category': 'seasonal'},
    {'id': 'rain_puddle_stepping_stones', 'category': 'seasonal'},
    {'id': 'frost_pine_tree', 'category': 'seasonal'},
    # Battle Arena & Training Gear (6)
    {'id': 'arena_banner_sun', 'category': 'arena'},
    {'id': 'arena_banner_moon', 'category': 'arena'},
    {'id': 'sparring_dummy', 'category': 'arena'},
    {'id': 'speed_hurdle', 'category': 'arena'},
    {'id': 'stamina_treadmill', 'category': 'arena'},
    {'id': 'champion_pedestal', 'category': 'arena'},
    # Dungeon & Hollow Props (6)
    {'id': 'hollow_rune_gate', 'category': 'hollow'},
    {'id': 'mine_cart_crystal', 'category': 'hollow'},
    {'id': 'ancient_brazier', 'category': 'hollow'},
    {'id': 'stalagmite_spire', 'category': 'hollow'},
    {'id': 'treasure_chest_gold', 'category': 'hollow'},
    {'id': 'portal_compass_stone', 'category': 'hollow'},
    # Cozy Village & Market Props (6)
    {'id': 'market_stall_canopy', 'category': 'village'},
    {'id': 'tea_table_set', 'category': 'village'},
    {'id': 'garden_bench', 'category': 'village'},
    {'id': 'mailbox_birdhouse', 'category': 'village'},
    {'id': 'windmill_mini', 'category': 'village'},
    {'id': 'campfire_stew_pot', 'category': 'village'},
]

manifest_path = os.path.join(PROPS_DIR, 'manifest.json')
existing = []
if os.path.exists(manifest_path):
    with open(manifest_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
        existing = data.get('props', []) if isinstance(data, dict) else data

by_id = {entry['id']: entry for entry in existing if isinstance(entry, dict) and 'id' in entry}
for idx, sp in enumerate(NEW_PROPS, 1):
    reset_scene()
    build_prop(sp)
    out_glb = os.path.join(PROPS_DIR, f"{sp['id']}.glb")
    bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', export_yup=True, export_materials='EXPORT')
    by_id[sp['id']] = {'id': sp['id'], 'category': sp['category'], 'file': f"{sp['id']}.glb"}
    if idx % 8 == 0 or idx == len(NEW_PROPS):
        print(f"[Blender 5.3 v4] Built {idx}/{len(NEW_PROPS)} v4 Grove Props (latest: {sp['id']})", flush=True)

merged = list(by_id.values())
with open(manifest_path, 'w', encoding='utf-8') as f:
    json.dump({'props': merged}, f, indent=2)
    f.write('\n')
print(f"Merged manifest.json -> {len(merged)} total 3D props in {PROPS_DIR}", flush=True)
