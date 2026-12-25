"""
Local Blender 5.3.1 Generator for 30 NEW Grove & Biome World 3D Props (v3 pack).
100% original to Grove (zero copyrighted names, zero network calls).
Exports 30 lean, grounded, emissive-accented glTF 2.0 binary (.glb) models into
public/models/props/<id>.glb and idempotently merges them into manifest.json
(preserving all 30 existing props -> 60 total props!).

Categories:
  - Berries & Treats (8): berry_sun, berry_moon, berry_ember, berry_frost,
    berry_spark, berry_bloom, honey_jar, star_fruit
  - Grove Nature & Biomes (8): lantern_post, moss_boulder, glow_mushroom_cluster,
    cherry_blossom_tree, crystal_geode, pond_lilypad_bloom, wooden_signpost, stone_bridge_arch
  - Cozy Toys & Care (8): plush_ball, music_box, cozy_nest_bed, watering_can,
    bubble_wand, ribbon_crown, picnic_basket, wind_chime
  - Story & Shrine Landmarks (6): sun_obelisk, moon_obelisk, keeper_bell,
    ancient_bookshelf, star_telescope, friendship_fountain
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


def build_berry(c1, c2, glow=0.35, spike=False):
    m_main = mat('body', c1, rough=0.38, emissive=glow)
    m_leaf = mat('leaf', '#4ea83b', rough=0.68)
    m_stem = mat('stem', '#6b4423', rough=0.85)
    m_hi = mat('accent', c2, rough=0.3, emissive=glow + 0.25)
    part('sphere', 'berry_core', m_main, (0, 0, 0.26), (0.48, 0.48, 0.46), segs=14)
    part('cyl', 'stem', m_stem, (0, 0, 0.52), (0.05, 0.05, 0.14), (0.12, 0, 0))
    for k in range(3):
        ang = k * 2 * math.pi / 3
        part('sphere', f'leaf_{k}', m_leaf, (math.cos(ang) * 0.14, math.sin(ang) * 0.14, 0.49), (0.20, 0.10, 0.04), (0.25, 0, ang))
    if spike:
        for k in range(4):
            ang = k * math.pi / 2 + 0.4
            part('cone', f'pip_{k}', m_hi, (math.cos(ang) * 0.22, math.sin(ang) * 0.22, 0.26), (0.09, 0.09, 0.18), (0.9 * math.sin(ang), -0.9 * math.cos(ang), 0))
    else:
        for k in range(3):
            ang = k * 2 * math.pi / 3 + 0.5
            part('sphere', f'dot_{k}', m_hi, (math.cos(ang) * 0.20, math.sin(ang) * 0.20, 0.30), (0.10, 0.10, 0.10), segs=8)


def build_prop(sp):
    pid = sp['id']
    m_wood = mat('wood', '#8a5a32', rough=0.85)
    m_bark = mat('bark', '#5c3c24', rough=0.9)
    m_stone = mat('stone', '#8f96a3', rough=0.88)
    m_moss = mat('moss', '#55a646', rough=0.86)
    m_gold = mat('gold', '#facc15', metallic=0.72, rough=0.28, emissive=0.25)
    m_iron = mat('iron', '#475569', metallic=0.78, rough=0.35)
    m_cream = mat('cream', '#fff3d6', rough=0.65)
    m_petal = mat('petal', '#f9a8d4', rough=0.68)

    if pid == 'berry_sun':
        build_berry('#f59e0b', '#fef08a', glow=0.45)
    elif pid == 'berry_moon':
        build_berry('#6366f1', '#c7d2fe', glow=0.45)
    elif pid == 'berry_ember':
        build_berry('#ef4444', '#fb923c', glow=0.55, spike=True)
    elif pid == 'berry_frost':
        build_berry('#38bdf8', '#e0f2fe', glow=0.5, spike=True)
    elif pid == 'berry_spark':
        build_berry('#eab308', '#fef9c3', glow=0.65, spike=True)
    elif pid == 'berry_bloom':
        build_berry('#ec4899', '#fbcfe8', glow=0.35)
    elif pid == 'honey_jar':
        m_honey = mat('honey', '#f59e0b', rough=0.22, emissive=0.2)
        m_cloth = mat('cloth', '#f8fafc', rough=0.82)
        m_band = mat('band', '#dc2626', rough=0.7)
        part('cyl', 'jar', m_honey, (0, 0, 0.25), (0.44, 0.44, 0.46), segs=14)
        part('sphere', 'shoulder', m_honey, (0, 0, 0.44), (0.44, 0.44, 0.16), segs=12)
        part('cyl', 'lid', m_cloth, (0, 0, 0.54), (0.36, 0.36, 0.10), segs=12)
        part('torus', 'ribbon', m_band, (0, 0, 0.49), (0.40, 0.40, 0.18))
    elif pid == 'star_fruit':
        m_star = mat('star', '#fde047', rough=0.32, emissive=0.6)
        m_edge = mat('edge', '#fb923c', rough=0.45)
        for k in range(5):
            ang = k * 2 * math.pi / 5
            part('cone', f'ray_{k}', m_star, (math.cos(ang) * 0.16, math.sin(ang) * 0.16, 0.28), (0.20, 0.14, 0.38), (0, math.pi / 2, ang))
        part('sphere', 'center', m_edge, (0, 0, 0.28), (0.28, 0.28, 0.24), segs=12)
    elif pid == 'lantern_post':
        m_glow = mat('lamp', '#fef08a', rough=0.25, emissive=1.1)
        part('cyl', 'base', m_stone, (0, 0, 0.08), (0.34, 0.34, 0.16), segs=10)
        part('cyl', 'pole', m_iron, (0, 0, 0.72), (0.09, 0.09, 1.24), segs=8)
        part('cube', 'arm', m_iron, (0.18, 0, 1.28), (0.42, 0.07, 0.07))
        part('cyl', 'cap', m_iron, (0.36, 0, 1.20), (0.26, 0.26, 0.08), segs=8)
        part('sphere', 'bulb', m_glow, (0.36, 0, 1.06), (0.20, 0.20, 0.24), segs=10)
    elif pid == 'moss_boulder':
        part('sphere', 'rock_a', m_stone, (0, 0, 0.28), (0.86, 0.68, 0.56), segs=10)
        part('sphere', 'rock_b', m_stone, (0.28, 0.14, 0.18), (0.46, 0.42, 0.36), segs=9)
        part('sphere', 'moss_cap', m_moss, (-0.06, -0.02, 0.48), (0.66, 0.52, 0.18), segs=10)
    elif pid == 'glow_mushroom_cluster':
        m_cap_a = mat('cap_a', '#38bdf8', rough=0.35, emissive=0.75)
        m_cap_b = mat('cap_b', '#a855f7', rough=0.35, emissive=0.7)
        for idx, (ox, oy, sc, cm) in enumerate([(0, 0, 1.0, m_cap_a), (-0.22, 0.12, 0.7, m_cap_b), (0.22, -0.08, 0.58, m_cap_a)]):
            part('cyl', f'stem_{idx}', m_cream, (ox, oy, 0.20 * sc), (0.12 * sc, 0.12 * sc, 0.40 * sc), segs=8)
            part('sphere', f'cap_{idx}', cm, (ox, oy, 0.42 * sc), (0.40 * sc, 0.40 * sc, 0.20 * sc), segs=12)
    elif pid == 'cherry_blossom_tree':
        m_p2 = mat('petal2', '#fbcfe8', rough=0.65)
        part('cyl', 'trunk', m_bark, (0, 0, 0.55), (0.24, 0.24, 1.1), segs=10)
        part('sphere', 'canopy_c', m_petal, (0, 0, 1.18), (0.98, 0.92, 0.66), segs=12)
        part('sphere', 'canopy_l', m_p2, (-0.34, 0.12, 1.04), (0.58, 0.54, 0.46), segs=10)
        part('sphere', 'canopy_r', m_p2, (0.34, -0.10, 1.08), (0.56, 0.52, 0.44), segs=10)
    elif pid == 'crystal_geode':
        m_crys = mat('crys', '#c084fc', metallic=0.15, rough=0.2, emissive=0.7)
        m_crys2 = mat('crys2', '#67e8f9', metallic=0.1, rough=0.2, emissive=0.65)
        part('sphere', 'shell', m_stone, (0, 0, 0.24), (0.68, 0.56, 0.44), segs=10)
        for k, (ox, oy, rot, cm) in enumerate([
            (0, 0, (0, 0, 0), m_crys),
            (-0.14, 0.08, (0.3, -0.4, 0), m_crys2),
            (0.14, -0.06, (-0.25, 0.45, 0), m_crys2),
        ]):
            part('cone', f'shard_{k}', cm, (ox, oy, 0.44), (0.18, 0.18, 0.46), rot, segs=6)
    elif pid == 'pond_lilypad_bloom':
        m_pad = mat('pad', '#22c55e', rough=0.7)
        m_lotus = mat('lotus', '#f472b6', rough=0.5, emissive=0.25)
        part('cyl', 'pad', m_pad, (0, 0, 0.04), (0.76, 0.72, 0.05), segs=14)
        for k in range(6):
            ang = k * math.pi / 3
            part('sphere', f'p_{k}', m_lotus, (math.cos(ang) * 0.12, math.sin(ang) * 0.12, 0.14), (0.18, 0.10, 0.10), (0, -0.45, ang), segs=8)
        part('sphere', 'core', m_gold, (0, 0, 0.16), (0.12, 0.12, 0.10), segs=8)
    elif pid == 'wooden_signpost':
        part('cyl', 'post', m_bark, (0, 0, 0.48), (0.11, 0.11, 0.96), segs=8)
        part('cube', 'board', m_wood, (0.14, 0, 0.74), (0.62, 0.08, 0.24), (0, 0, 0.04))
        part('cone', 'arrow', m_wood, (0.48, 0, 0.74), (0.24, 0.08, 0.20), (0, math.pi / 2, 0.04), segs=4)
    elif pid == 'stone_bridge_arch':
        m_rail = mat('rail', '#a3a8b5', rough=0.82)
        for k in range(7):
            t = (k - 3) / 3.0
            part('cube', f'deck_{k}', m_stone, (t * 0.48, 0, 0.28 * (1 - 0.65 * t * t)), (0.22, 0.64, 0.10), (0, t * 0.42, 0))
            for sy in (-0.30, 0.30):
                part('cube', f'rail_{k}_{sy}', m_rail, (t * 0.48, sy, 0.28 * (1 - 0.65 * t * t) + 0.14), (0.08, 0.08, 0.22))
    elif pid == 'plush_ball':
        m_a = mat('pa', '#f43f5e', rough=0.9)
        m_b = mat('pb', '#fef08a', rough=0.9)
        part('sphere', 'ball', m_a, (0, 0, 0.26), (0.50, 0.50, 0.50), segs=14)
        part('torus', 'stripe', m_b, (0, 0, 0.26), (0.56, 0.56, 0.30), (math.pi / 2, 0, 0))
    elif pid == 'music_box':
        m_box = mat('box', '#b45309', rough=0.55)
        m_trim = mat('trim', '#fbbf24', metallic=0.75, rough=0.3)
        part('cube', 'body', m_box, (0, 0, 0.18), (0.48, 0.38, 0.30))
        part('cube', 'lid', m_box, (0, 0.14, 0.38), (0.48, 0.36, 0.08), (-0.7, 0, 0))
        part('cyl', 'key', m_trim, (0.28, 0, 0.18), (0.06, 0.14, 0.06), (0, math.pi / 2, 0))
        part('sphere', 'gem', m_trim, (0, -0.02, 0.34), (0.14, 0.14, 0.14), segs=10)
    elif pid == 'cozy_nest_bed':
        m_ring = mat('ring', '#d97706', rough=0.92)
        m_cush = mat('cush', '#fda4af', rough=0.92)
        part('torus', 'rim', m_ring, (0, 0, 0.14), (0.96, 0.96, 0.68))
        part('cyl', 'cushion', m_cush, (0, 0, 0.09), (0.64, 0.64, 0.14), segs=14)
    elif pid == 'watering_can':
        m_can = mat('can', '#14b8a6', metallic=0.35, rough=0.4)
        part('cyl', 'body', m_can, (0, 0, 0.22), (0.36, 0.36, 0.38), segs=12)
        part('cyl', 'spout', m_can, (0.26, 0, 0.28), (0.08, 0.08, 0.36), (0, 0.9, 0), segs=8)
        part('cyl', 'rose', m_gold, (0.40, 0, 0.40), (0.14, 0.14, 0.06), (0, 0.9, 0), segs=10)
        part('torus', 'handle', m_can, (-0.22, 0, 0.24), (0.28, 0.28, 0.16), (math.pi / 2, 0, 0))
    elif pid == 'bubble_wand':
        m_wand = mat('wand', '#ec4899', rough=0.38)
        m_bub = mat('bub', '#bae6fd', rough=0.1, emissive=0.55)
        part('cyl', 'stick', m_wand, (0, 0, 0.28), (0.05, 0.05, 0.56), segs=8)
        part('torus', 'loop', m_wand, (0, 0, 0.62), (0.28, 0.28, 0.18), (math.pi / 2, 0, 0))
        part('sphere', 'bubble', m_bub, (0.06, -0.04, 0.72), (0.18, 0.18, 0.18), segs=12)
    elif pid == 'ribbon_crown':
        m_rib = mat('rib', '#fb7185', rough=0.6)
        part('torus', 'band', m_gold, (0, 0, 0.10), (0.50, 0.50, 0.28))
        for k in range(5):
            ang = k * 2 * math.pi / 5
            part('cone', f'pt_{k}', m_gold, (math.cos(ang) * 0.21, math.sin(ang) * 0.21, 0.22), (0.11, 0.09, 0.22), segs=6)
        part('sphere', 'bow', m_rib, (0, -0.24, 0.12), (0.16, 0.10, 0.10), segs=8)
    elif pid == 'picnic_basket':
        m_wicker = mat('wicker', '#d9a05b', rough=0.88)
        m_check = mat('check', '#ef4444', rough=0.85)
        part('cube', 'base', m_wicker, (0, 0, 0.18), (0.56, 0.40, 0.30))
        part('cube', 'cloth', m_check, (0, 0, 0.34), (0.58, 0.42, 0.05))
        part('torus', 'handle', m_wicker, (0, 0, 0.42), (0.48, 0.48, 0.18), (math.pi / 2, 0, 0))
    elif pid == 'wind_chime':
        m_glass = mat('glass', '#7dd3fc', rough=0.18, emissive=0.45)
        m_str = mat('str', '#e2e8f0', rough=0.6)
        part('cyl', 'top', m_wood, (0, 0, 0.86), (0.28, 0.28, 0.06), segs=12)
        for k in range(4):
            ang = k * math.pi / 2
            part('cyl', f'chime_{k}', m_glass, (math.cos(ang) * 0.10, math.sin(ang) * 0.10, 0.54 - k * 0.03), (0.05, 0.05, 0.42 + k * 0.04), segs=8)
        part('cyl', 'cord', m_str, (0, 0, 0.34), (0.02, 0.02, 0.46), segs=6)
        part('cube', 'tag', m_petal, (0, 0, 0.12), (0.14, 0.02, 0.22))
    elif pid == 'sun_obelisk':
        m_sun = mat('sun', '#fbbf24', metallic=0.35, rough=0.3, emissive=0.85)
        part('cyl', 'plinth', m_stone, (0, 0, 0.10), (0.62, 0.62, 0.20), segs=4)
        part('cyl', 'shaft', m_cream, (0, 0, 0.72), (0.34, 0.34, 1.10), segs=4)
        part('cone', 'apex', m_sun, (0, 0, 1.42), (0.34, 0.34, 0.34), segs=4)
        part('torus', 'halo', m_sun, (0, 0, 1.05), (0.52, 0.52, 0.22))
    elif pid == 'moon_obelisk':
        m_moon = mat('moon', '#818cf8', metallic=0.3, rough=0.28, emissive=0.85)
        part('cyl', 'plinth', m_iron, (0, 0, 0.10), (0.62, 0.62, 0.20), segs=6)
        part('cyl', 'shaft', m_stone, (0, 0, 0.72), (0.32, 0.32, 1.10), segs=6)
        part('sphere', 'orb', m_moon, (0, 0, 1.44), (0.30, 0.30, 0.30), segs=12)
        part('torus', 'ring', m_moon, (0, 0, 1.44), (0.50, 0.50, 0.16), (0.5, 0.3, 0))
    elif pid == 'keeper_bell':
        part('cyl', 'post_l', m_bark, (-0.34, 0, 0.58), (0.10, 0.10, 1.16), segs=8)
        part('cyl', 'post_r', m_bark, (0.34, 0, 0.58), (0.10, 0.10, 1.16), segs=8)
        part('cube', 'beam', m_wood, (0, 0, 1.12), (0.94, 0.14, 0.12))
        part('cone', 'bell', m_gold, (0, 0, 0.80), (0.40, 0.40, 0.42), segs=12)
        part('sphere', 'clapper', m_iron, (0, 0, 0.56), (0.12, 0.12, 0.12), segs=8)
    elif pid == 'ancient_bookshelf':
        part('cube', 'frame', m_bark, (0, 0, 0.66), (0.78, 0.30, 1.28))
        colors = ['#ef4444', '#3b82f6', '#10b981', '#eab308', '#a855f7']
        for row in range(3):
            z = 0.30 + row * 0.36
            for bi in range(5):
                mb = mat(f'bk_{row}_{bi}', colors[(row + bi) % len(colors)], rough=0.75)
                part('cube', f'book_{row}_{bi}', mb, (-0.24 + bi * 0.12, -0.05, z), (0.09, 0.24, 0.24))
    elif pid == 'star_telescope':
        m_brass = mat('brass', '#eab308', metallic=0.82, rough=0.25)
        m_lens = mat('lens', '#38bdf8', rough=0.1, emissive=0.7)
        for k in range(3):
            ang = k * 2 * math.pi / 3
            part('cyl', f'leg_{k}', m_bark, (math.cos(ang) * 0.18, math.sin(ang) * 0.18, 0.38), (0.05, 0.05, 0.84), (0.28 * math.sin(ang), -0.28 * math.cos(ang), 0), segs=6)
        part('cyl', 'tube', m_brass, (0, -0.06, 0.86), (0.18, 0.18, 0.84), (1.05, 0, 0), segs=12)
        part('sphere', 'lens', m_lens, (0, -0.44, 1.08), (0.16, 0.08, 0.16), segs=10)
    elif pid == 'friendship_fountain':
        m_water = mat('water', '#38bdf8', rough=0.12, emissive=0.45)
        part('cyl', 'basin_rim', m_stone, (0, 0, 0.14), (1.10, 1.10, 0.24), segs=14)
        part('cyl', 'pool', m_water, (0, 0, 0.24), (0.94, 0.94, 0.06), segs=14)
        part('cyl', 'pillar', m_cream, (0, 0, 0.50), (0.24, 0.24, 0.62), segs=10)
        part('cyl', 'bowl', m_stone, (0, 0, 0.78), (0.54, 0.54, 0.12), segs=12)
        part('sphere', 'crest', m_gold, (0, 0, 0.98), (0.18, 0.18, 0.20), segs=10)

    ground_all()


NEW_PROPS = [
    # Berries & Treats (8)
    {'id': 'berry_sun', 'category': 'berry'},
    {'id': 'berry_moon', 'category': 'berry'},
    {'id': 'berry_ember', 'category': 'berry'},
    {'id': 'berry_frost', 'category': 'berry'},
    {'id': 'berry_spark', 'category': 'berry'},
    {'id': 'berry_bloom', 'category': 'berry'},
    {'id': 'honey_jar', 'category': 'berry'},
    {'id': 'star_fruit', 'category': 'berry'},
    # Grove Nature & Biomes (8)
    {'id': 'lantern_post', 'category': 'nature'},
    {'id': 'moss_boulder', 'category': 'nature'},
    {'id': 'glow_mushroom_cluster', 'category': 'nature'},
    {'id': 'cherry_blossom_tree', 'category': 'nature'},
    {'id': 'crystal_geode', 'category': 'nature'},
    {'id': 'pond_lilypad_bloom', 'category': 'nature'},
    {'id': 'wooden_signpost', 'category': 'nature'},
    {'id': 'stone_bridge_arch', 'category': 'nature'},
    # Cozy Toys & Care (8)
    {'id': 'plush_ball', 'category': 'toy'},
    {'id': 'music_box', 'category': 'toy'},
    {'id': 'cozy_nest_bed', 'category': 'toy'},
    {'id': 'watering_can', 'category': 'toy'},
    {'id': 'bubble_wand', 'category': 'toy'},
    {'id': 'ribbon_crown', 'category': 'toy'},
    {'id': 'picnic_basket', 'category': 'toy'},
    {'id': 'wind_chime', 'category': 'toy'},
    # Story & Shrine Landmarks (6)
    {'id': 'sun_obelisk', 'category': 'landmark'},
    {'id': 'moon_obelisk', 'category': 'landmark'},
    {'id': 'keeper_bell', 'category': 'landmark'},
    {'id': 'ancient_bookshelf', 'category': 'landmark'},
    {'id': 'star_telescope', 'category': 'landmark'},
    {'id': 'friendship_fountain', 'category': 'landmark'},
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
    if idx % 10 == 0 or idx == len(NEW_PROPS):
        print(f"[Blender 5.3 v3] Built {idx}/{len(NEW_PROPS)} Grove World Props (latest: {sp['id']})", flush=True)

merged = list(by_id.values())
with open(manifest_path, 'w', encoding='utf-8') as f:
    json.dump({'props': merged}, f, indent=2)
    f.write('\n')
print(f"Merged manifest.json -> {len(merged)} total 3D props in {PROPS_DIR}", flush=True)
