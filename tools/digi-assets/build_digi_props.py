"""
Local Blender 5.3.1 Generator for 30 3D Digimon World, Digivice, Digi-Egg, Crest, Care & Battle Props.
Exports 30 glTF 2.0 binary (.glb) models into public/models/props/<name>.glb + manifest.json.
100% local Blender + Python (ZERO network calls).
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
    return (srgb_to_linear(int(h[0:2], 16) / 255.0), srgb_to_linear(int(h[2:4], 16) / 255.0), srgb_to_linear(int(h[4:6], 16) / 255.0), 1.0)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, col, metallic=0.0, rough=0.75):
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
    return m


def part(kind, name, material, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), segs=14):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == 'sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(8, segs // 2 + 2), radius=0.5)
    elif kind == 'cone':
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=max(8, segs), radius1=0.5, radius2=0.04, depth=1.0)
    elif kind == 'cyl':
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=max(8, segs), radius1=0.5, radius2=0.5, depth=1.0)
    elif kind == 'cube':
        bmesh.ops.create_cube(bm, size=1.0)
    elif kind == 'torus':
        r_maj, r_min, nu, nv = 0.42, 0.12, 16, 8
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


def build_egg(base_hex, spot_hex, ring_hex):
    m_base = mat('egg_base', base_hex, rough=0.45)
    m_spot = mat('egg_spot', spot_hex, rough=0.5)
    m_ring = mat('egg_ring', ring_hex, metallic=0.35, rough=0.35)
    part('sphere', 'egg_shell', m_base, (0, 0, 0.55), (0.82, 0.82, 1.08), segs=18)
    part('torus', 'egg_band', m_ring, (0, 0, 0.50), (0.88, 0.88, 0.30))
    for k in range(6):
        ang = k * math.pi / 3
        part('sphere', f'spot_{k}', m_spot, (0.34 * math.cos(ang), 0.34 * math.sin(ang), 0.62 + (0.12 if k % 2 else -0.10)), (0.20, 0.20, 0.20))


def build_crest(tag_hex, gem_hex, motif):
    m_frame = mat('frame', '#bfc7d5', metallic=0.8, rough=0.25)
    m_tag = mat('tag', tag_hex, metallic=0.45, rough=0.35)
    m_gem = mat('gem', gem_hex, metallic=0.2, rough=0.18)
    part('cube', 'tag_body', m_frame, (0, 0, 0.55), (0.58, 0.14, 0.82))
    part('cube', 'tag_inlay', m_tag, (0, -0.05, 0.55), (0.44, 0.08, 0.66))
    part('torus', 'tag_loop', m_frame, (0, 0, 1.02), (0.22, 0.10, 0.22), (math.pi / 2, 0, 0))
    if motif == 'sun':
        part('sphere', 'sym_c', m_gem, (0, -0.10, 0.55), (0.22, 0.08, 0.22))
        for k in range(8):
            a = k * math.pi / 4
            part('cone', f'ray_{k}', m_gem, (0.18 * math.cos(a), -0.10, 0.55 + 0.18 * math.sin(a)), (0.06, 0.06, 0.14), (0, a - math.pi / 2, 0))
    elif motif == 'star':
        for k in range(4):
            a = k * math.pi / 4
            part('cube', f'st_{k}', m_gem, (0, -0.10, 0.55), (0.34, 0.07, 0.08), (0, a, 0))
    elif motif == 'heart':
        part('sphere', 'hl', m_gem, (-0.08, -0.10, 0.60), (0.18, 0.08, 0.18))
        part('sphere', 'hr', m_gem, (0.08, -0.10, 0.60), (0.18, 0.08, 0.18))
        part('cone', 'hb', m_gem, (0, -0.10, 0.46), (0.24, 0.08, 0.22), (math.pi, 0, 0))
    elif motif == 'drop':
        part('sphere', 'dr_b', m_gem, (0, -0.10, 0.48), (0.22, 0.08, 0.22))
        part('cone', 'dr_t', m_gem, (0, -0.10, 0.64), (0.18, 0.08, 0.24))
    else:
        part('torus', 'sym_r', m_gem, (0, -0.10, 0.55), (0.32, 0.32, 0.12), (math.pi / 2, 0, 0))
        part('sphere', 'sym_dot', m_gem, (0, -0.10, 0.55), (0.14, 0.08, 0.14))


def build_prop(spec):
    name = spec['id']
    kind = spec['kind']
    if kind == 'egg':
        build_egg(spec['c1'], spec['c2'], spec['c3'])
    elif kind == 'crest':
        build_crest(spec['c1'], spec['c2'], spec['motif'])
    elif name == 'digivice_classic':
        m_b = mat('dv_b', '#4a9be0', rough=0.35)
        m_s = mat('dv_s', '#8ae5d2', rough=0.2)
        m_btn = mat('dv_btn', '#f2d34c', rough=0.4)
        m_ant = mat('dv_ant', '#bfc7d5', metallic=0.8, rough=0.25)
        part('sphere', 'case', m_b, (0, 0, 0.45), (0.72, 0.26, 0.72), segs=18)
        part('cube', 'screen', m_s, (0, -0.13, 0.48), (0.36, 0.06, 0.30))
        part('cyl', 'antenna', m_ant, (0.22, 0, 0.88), (0.07, 0.07, 0.32))
        for bx, bz in ((-0.24, 0.56), (-0.24, 0.38), (0.24, 0.47)):
            part('sphere', f'btn_{bx}_{bz}', m_btn, (bx, -0.13, bz), (0.10, 0.08, 0.10))
    elif name == 'digivice_vpet_brick':
        m_b = mat('vp_b', '#e0562e', rough=0.4)
        m_f = mat('vp_f', '#2b2440', rough=0.5)
        m_s = mat('vp_s', '#c6ec6a', rough=0.2)
        m_btn = mat('vp_btn', '#f2d34c', rough=0.4)
        part('cube', 'brick', m_b, (0, 0, 0.40), (0.78, 0.22, 0.58))
        part('cube', 'bezel', m_f, (-0.06, -0.10, 0.42), (0.48, 0.06, 0.38))
        part('cube', 'lcd', m_s, (-0.06, -0.13, 0.42), (0.38, 0.03, 0.28))
        for bz in (0.54, 0.40, 0.26):
            part('sphere', f'b_{bz}', m_btn, (0.27, -0.12, bz), (0.08, 0.06, 0.08))
    elif name == 'digivice_d3':
        m_b = mat('d3_b', '#2e5ca8', rough=0.3)
        m_g = mat('d3_g', '#ffffff', rough=0.3)
        m_s = mat('d3_s', '#8fd6f0', rough=0.2)
        part('sphere', 'body', m_b, (0, 0, 0.50), (0.62, 0.28, 0.86))
        part('torus', 'grip', m_g, (0, 0, 0.50), (0.68, 0.32, 0.86), (math.pi / 2, 0, 0))
        part('cube', 'screen', m_s, (0, -0.14, 0.62), (0.32, 0.05, 0.26))
        part('cyl', 'ant', m_g, (0, 0, 0.98), (0.08, 0.08, 0.22))
    elif name == 'digital_terminal':
        m_p = mat('term_p', '#4a4063', metallic=0.6, rough=0.35)
        m_s = mat('term_s', '#3fbfa8', rough=0.15)
        part('cube', 'pedestal', m_p, (0, 0, 0.45), (0.65, 0.45, 0.90))
        part('cube', 'monitor', m_p, (0, 0.04, 1.15), (0.95, 0.20, 0.66), (-0.15, 0, 0))
        part('cube', 'display', m_s, (0, -0.07, 1.15), (0.80, 0.04, 0.50), (-0.15, 0, 0))
    elif name in ('meat_slab', 'sirloin_steak'):
        m_m = mat('meat', '#e0562e' if name == 'meat_slab' else '#9e2b3f', rough=0.55)
        m_b = mat('bone', '#fff1c9', rough=0.65)
        part('cyl', 'bone', m_b, (0, 0, 0.32), (0.14, 0.14, 1.05), (0, math.pi / 2, 0))
        part('sphere', 'bone_l', m_b, (-0.52, 0, 0.32), (0.20, 0.20, 0.24))
        part('sphere', 'bone_r', m_b, (0.52, 0, 0.32), (0.20, 0.20, 0.24))
        part('sphere', 'cut', m_m, (0, 0, 0.32), (0.72, 0.52, 0.54))
    elif name == 'protein_can':
        m_c = mat('can', '#2e5ca8', metallic=0.55, rough=0.3)
        m_l = mat('lid', '#f2d34c', metallic=0.7, rough=0.25)
        part('cyl', 'can_body', m_c, (0, 0, 0.45), (0.52, 0.52, 0.78))
        part('cyl', 'can_lid', m_l, (0, 0, 0.86), (0.56, 0.56, 0.08))
        part('cube', 'bolt', m_l, (0, -0.27, 0.45), (0.14, 0.04, 0.34), (0, 0.3, 0))
    elif name == 'vitamin_pill':
        m_a = mat('p_a', '#e0562e', rough=0.25)
        m_b = mat('p_b', '#ffffff', rough=0.25)
        part('sphere', 'cap_a', m_a, (-0.22, 0, 0.28), (0.48, 0.36, 0.36))
        part('sphere', 'cap_b', m_b, (0.22, 0, 0.28), (0.48, 0.36, 0.36))
    elif name == 'bandage_kit':
        m_w = mat('med_w', '#ffffff', rough=0.4)
        m_r = mat('med_r', '#e0562e', rough=0.4)
        part('cube', 'box', m_w, (0, 0, 0.32), (0.76, 0.46, 0.52))
        part('cube', 'cx', m_r, (0, -0.24, 0.32), (0.30, 0.04, 0.10))
        part('cube', 'cy', m_r, (0, -0.24, 0.32), (0.10, 0.04, 0.30))
        part('torus', 'handle', m_r, (0, 0, 0.62), (0.28, 0.10, 0.20), (math.pi / 2, 0, 0))
    elif name == 'poop_swirl_prop':
        m_p = mat('swirl', '#e85a7a', rough=0.45)
        part('torus', 's1', m_p, (0, 0, 0.14), (0.76, 0.76, 0.34))
        part('torus', 's2', m_p, (0, 0, 0.34), (0.54, 0.54, 0.28))
        part('cone', 's3', m_p, (0, 0, 0.56), (0.34, 0.34, 0.34))
    elif name == 'training_punchbag':
        m_b = mat('bag', '#9e2b3f', rough=0.6)
        m_s = mat('stand', '#4a4063', metallic=0.7, rough=0.3)
        part('cyl', 'base', m_s, (0, 0, 0.06), (0.95, 0.95, 0.10))
        part('cyl', 'post', m_s, (0, 0.38, 0.85), (0.12, 0.12, 1.65))
        part('cube', 'arm', m_s, (0, 0.15, 1.62), (0.12, 0.58, 0.10))
        part('cyl', 'bag', m_b, (0, -0.06, 0.95), (0.44, 0.44, 0.92))
    elif name == 'training_dumbbell':
        m_m = mat('iron', '#4a4063', metallic=0.8, rough=0.3)
        m_g = mat('grip', '#f29c2e', rough=0.5)
        part('cyl', 'bar', m_g, (0, 0, 0.26), (0.10, 0.10, 0.95), (0, math.pi / 2, 0))
        for sx in (-0.38, 0.38):
            part('cyl', f'w_{sx}', m_m, (sx, 0, 0.26), (0.44, 0.44, 0.18), (0, math.pi / 2, 0))
    elif name == 'evolution_altar':
        m_st = mat('stone', '#7a6f8c', rough=0.75)
        m_gl = mat('glow', '#8ae5d2', rough=0.15)
        part('cyl', 'step1', m_st, (0, 0, 0.10), (1.8, 1.8, 0.20))
        part('cyl', 'step2', m_st, (0, 0, 0.26), (1.3, 1.3, 0.16))
        part('torus', 'ring', m_gl, (0, 0, 0.36), (1.15, 1.15, 0.12))
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            part('cyl', f'pil_{k}', m_st, (0.72 * math.cos(a), 0.72 * math.sin(a), 0.78), (0.16, 0.16, 0.95))
            part('sphere', f'orb_{k}', m_gl, (0.72 * math.cos(a), 0.72 * math.sin(a), 1.32), (0.20, 0.20, 0.20))
    elif name == 'warp_portal_gate':
        m_f = mat('arch', '#2e5ca8', metallic=0.65, rough=0.3)
        m_e = mat('energy', '#8fd6f0', rough=0.1)
        part('torus', 'gate', m_f, (0, 0, 1.05), (1.85, 1.85, 0.32), (math.pi / 2, 0, 0))
        part('cyl', 'portal_disc', m_e, (0, 0, 1.05), (1.42, 1.42, 0.04), (math.pi / 2, 0, 0))
        part('cube', 'plinth', m_f, (0, 0, 0.12), (1.9, 0.55, 0.24))
    elif name == 'data_crystal_pillar':
        m_c = mat('crys', '#3fbfa8', rough=0.15)
        m_b = mat('cbase', '#2b2440', rough=0.7)
        part('cyl', 'rock', m_b, (0, 0, 0.15), (0.95, 0.95, 0.30), segs=8)
        part('cone', 'c1', m_c, (0, 0, 0.85), (0.48, 0.48, 1.35), segs=6)
        part('cone', 'c2', m_c, (0.30, -0.14, 0.55), (0.28, 0.28, 0.78), (0.2, 0.3, 0), segs=6)
        part('cone', 'c3', m_c, (-0.28, 0.16, 0.50), (0.26, 0.26, 0.68), (-0.2, -0.3, 0), segs=6)
    elif name == 'arena_trophy':
        m_g = mat('gold', '#f2d34c', metallic=0.85, rough=0.22)
        m_b = mat('base', '#3b2416', rough=0.6)
        part('cube', 'plinth', m_b, (0, 0, 0.14), (0.56, 0.56, 0.28))
        part('cyl', 'stem', m_g, (0, 0, 0.44), (0.16, 0.16, 0.38))
        part('sphere', 'cup', m_g, (0, 0, 0.78), (0.54, 0.54, 0.54))
        for sx in (-0.30, 0.30):
            part('torus', f'h_{sx}', m_g, (sx, 0, 0.78), (0.22, 0.22, 0.10), (math.pi / 2, 0, 0))
    elif name == 'campfire_beacon':
        m_w = mat('wood', '#6b3f22', rough=0.85)
        m_f = mat('fire', '#f29c2e', rough=0.2)
        m_c = mat('core', '#fff3a6', rough=0.1)
        for k in range(4):
            a = k * math.pi / 4
            part('cyl', f'log_{k}', m_w, (0, 0, 0.12), (0.16, 0.16, 0.95), (math.pi / 2, 0, a))
        part('cone', 'flame_out', m_f, (0, 0, 0.54), (0.52, 0.52, 0.78))
        part('cone', 'flame_in', m_c, (0, -0.06, 0.44), (0.28, 0.28, 0.48))

    ground_all()


PROPS = [
    # 5 Digi-Eggs (Ver.1 - Ver.5)
    {'id': 'digi_egg_v1', 'kind': 'egg', 'category': 'egg', 'c1': '#fff1c9', 'c2': '#e0562e', 'c3': '#f29c2e'},
    {'id': 'digi_egg_v2', 'kind': 'egg', 'category': 'egg', 'c1': '#cdf0fb', 'c2': '#2e5ca8', 'c3': '#f2d34c'},
    {'id': 'digi_egg_v3', 'kind': 'egg', 'category': 'egg', 'c1': '#fff3a6', 'c2': '#4f9c3f', 'c3': '#f29c2e'},
    {'id': 'digi_egg_v4', 'kind': 'egg', 'category': 'egg', 'c1': '#ffc8d8', 'c2': '#4f9c3f', 'c3': '#e85a7a'},
    {'id': 'digi_egg_v5', 'kind': 'egg', 'category': 'egg', 'c1': '#b3a9bd', 'c2': '#5a2d8c', 'c3': '#e0562e'},
    # 8 Crests
    {'id': 'crest_courage',     'kind': 'crest', 'category': 'crest', 'c1': '#f29c2e', 'c2': '#fff3a6', 'motif': 'sun'},
    {'id': 'crest_friendship',  'kind': 'crest', 'category': 'crest', 'c1': '#2e5ca8', 'c2': '#8fd6f0', 'motif': 'ring'},
    {'id': 'crest_love',        'kind': 'crest', 'category': 'crest', 'c1': '#e85a7a', 'c2': '#ffc8d8', 'motif': 'heart'},
    {'id': 'crest_knowledge',   'kind': 'crest', 'category': 'crest', 'c1': '#9b5de5', 'c2': '#e0c9f7', 'motif': 'ring'},
    {'id': 'crest_reliability', 'kind': 'crest', 'category': 'crest', 'c1': '#4a9be0', 'c2': '#cdf0fb', 'motif': 'drop'},
    {'id': 'crest_sincerity',   'kind': 'crest', 'category': 'crest', 'c1': '#4f9c3f', 'c2': '#c6ec6a', 'motif': 'drop'},
    {'id': 'crest_hope',        'kind': 'crest', 'category': 'crest', 'c1': '#f2d34c', 'c2': '#ffffff', 'motif': 'star'},
    {'id': 'crest_light',       'kind': 'crest', 'category': 'crest', 'c1': '#f7a3c2', 'c2': '#ffffff', 'motif': 'star'},
    # 4 Devices
    {'id': 'digivice_classic',    'kind': 'device', 'category': 'device'},
    {'id': 'digivice_vpet_brick', 'kind': 'device', 'category': 'device'},
    {'id': 'digivice_d3',         'kind': 'device', 'category': 'device'},
    {'id': 'digital_terminal',    'kind': 'device', 'category': 'device'},
    # 13 Care, Food, Training & World Props
    {'id': 'meat_slab',           'kind': 'care',  'category': 'care'},
    {'id': 'sirloin_steak',       'kind': 'care',  'category': 'care'},
    {'id': 'protein_can',         'kind': 'care',  'category': 'care'},
    {'id': 'vitamin_pill',        'kind': 'care',  'category': 'care'},
    {'id': 'bandage_kit',         'kind': 'care',  'category': 'care'},
    {'id': 'poop_swirl_prop',     'kind': 'care',  'category': 'care'},
    {'id': 'training_punchbag',   'kind': 'train', 'category': 'training'},
    {'id': 'training_dumbbell',   'kind': 'train', 'category': 'training'},
    {'id': 'evolution_altar',     'kind': 'world', 'category': 'world'},
    {'id': 'warp_portal_gate',    'kind': 'world', 'category': 'world'},
    {'id': 'data_crystal_pillar', 'kind': 'world', 'category': 'world'},
    {'id': 'arena_trophy',        'kind': 'world', 'category': 'world'},
    {'id': 'campfire_beacon',     'kind': 'world', 'category': 'world'},
]

manifest = []
for idx, sp in enumerate(PROPS, 1):
    reset_scene()
    build_prop(sp)
    out_glb = os.path.join(PROPS_DIR, f"{sp['id']}.glb")
    bpy.ops.export_scene.gltf(filepath=out_glb, export_format='GLB', export_yup=True, export_materials='EXPORT')
    manifest.append({'id': sp['id'], 'category': sp['category'], 'file': f"{sp['id']}.glb"})
    if idx % 10 == 0 or idx == len(PROPS):
        print(f"[Blender 5.3] Built {idx}/{len(PROPS)} 3D Props (latest: {sp['id']})", flush=True)

with open(os.path.join(PROPS_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
    json.dump({'props': manifest}, f, indent=2)
    f.write('\n')
print(f"Exported {len(manifest)} 3D Digimon props -> {PROPS_DIR}")
