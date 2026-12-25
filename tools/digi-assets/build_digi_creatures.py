"""
Local Blender 5.3.1 Generator for all 70 Canonical Digimon (Digital-Line Ver.1-5) Assets.
Generates:
  - 70 rigged & animated glTF 2.0 binary (.glb) models in public/models/<id>.glb
    (Y-up, feet at y=0, facing +Z, named nodes: body, head, armL, armR, legL, legR,
     embedded animation clips: idle, walk, happy, sleep)
  - 70 multi-angle 2D pixel-crisp sprite sheets (.png + .json) in public/sprites/<id>.{png,json}
    (5 angles x 5 poses = 25 frames in 64x64 cells, transparent background, 1px outline)
  - Updates public/models/manifest.json and public/sprites/manifest.json
100% local Blender + Python + NumPy (ZERO network calls).
"""
import json
import math
import os
import struct
import sys
import zlib
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler

# Parse CLI args after '--'
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SPEC_PATH = ''
REPO_DIR = ''
ONLY_IDS = None
i = 0
while i < len(argv):
    if argv[i] == '--specs' and i + 1 < len(argv):
        SPEC_PATH = argv[i + 1]; i += 2
    elif argv[i] == '--repo' and i + 1 < len(argv):
        REPO_DIR = argv[i + 1]; i += 2
    elif argv[i] == '--only' and i + 1 < len(argv):
        ONLY_IDS = set(x.strip() for x in argv[i + 1].split(',') if x.strip()); i += 2
    else:
        i += 1

MODELS_DIR = os.path.join(REPO_DIR, 'public', 'models')
SPRITES_DIR = os.path.join(REPO_DIR, 'public', 'sprites')
TMP_FRAME = os.path.join(os.path.dirname(SPEC_PATH), '_tmp_frame.png')
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(SPRITES_DIR, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(h, alpha=1.0):
    h = h.lstrip('#')
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def hex_to_u8(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def write_png_rgba(path, arr_u8):
    """Pure-Python + zlib RGBA PNG writer (zero Pillow dependency)."""
    h, w, _ = arr_u8.shape
    raw = b''.join(b'\x00' + arr_u8[y].tobytes() for y in range(h))

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_specular_highlight = True
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = 'BOTH'
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_x = 64
    scene.render.resolution_y = 64
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'


mat_cache = {}


def get_mat(name, hex_col, metallic=0.0, rough=0.82):
    key = (name, hex_col, round(metallic, 2))
    if key in mat_cache and mat_cache[key].name in bpy.data.materials:
        return mat_cache[key]
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    rgba = hex_to_rgba(hex_col)
    m.diffuse_color = rgba
    m.roughness = rough
    m.metallic = metallic
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = rgba
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metallic
    mat_cache[key] = m
    return m


def add_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if parent:
        obj.parent = parent
    return obj


def add_part(kind, name, mat, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), parent=None, segs=12):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    if kind == 'sphere':
        bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(8, segs // 2 + 2), radius=0.5)
    elif kind == 'cone':
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=max(8, segs), radius1=0.5, radius2=0.03, depth=1.0)
    elif kind == 'cyl':
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=max(8, segs), radius1=0.5, radius2=0.46, depth=1.0)
    elif kind == 'cube':
        bmesh.ops.create_cube(bm, size=1.0)
    elif kind == 'torus':
        # Lightweight ring from segmented tube
        r_maj, r_min, nu, nv = 0.42, 0.14, 14, 8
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
    else:
        bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=8, radius=0.5)

    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.location = loc
    obj.scale = scale
    obj.rotation_euler = Euler(rot, 'XYZ')
    if parent:
        obj.parent = parent
    return obj


def build_creature(sp):
    """Constructs a stylized, rigged, unmistakable Digimon 3D model facing -Y (+Z in glTF)."""
    mat_cache.clear()
    col = sp['colors']
    m_body = get_mat('body', col['body'])
    m_shade = get_mat('shade', col['shade'])
    m_belly = get_mat('belly', col['belly'])
    m_acc = get_mat('accent', col['accent'])
    m_acc2 = get_mat('accent2', col['accent2'])
    m_eye = get_mat('eye', col['eye'])
    m_iris = get_mat('iris', sp.get('irisColor') or col['accent2'])
    m_white = get_mat('white', '#ffffff')
    m_metal = get_mat('metal', '#bfc7d5', metallic=0.72, rough=0.32)
    m_ink = get_mat('ink', '#14111f', rough=0.9)

    plan = sp.get('plan', 'biped')
    sz = float(sp.get('size', 1.0))
    ears = sp.get('ears', 'none')
    tail = sp.get('tail', 'none')
    crest = sp.get('crest', 'none')
    wings = sp.get('wings', 'none')
    arms = sp.get('arms', 'stub')
    legs = sp.get('legs', 'stub')
    eyes = sp.get('eyes', 'dot')
    marks = set(sp.get('marks') or [])
    extras = set(sp.get('extras') or [])
    addons = sp.get('addons') or []
    gen1b = set(sp.get('gen1b') or [])
    multi_head = sp.get('heads')

    root = add_empty(f"{sp['id']}_root", (0, 0, 0))
    body = add_empty('body', (0, 0, 0.45), root)

    # ---- 1. BODY PLAN GEOMETRY ----
    head_loc = (0, -0.05, 0.92)
    head_scale = (0.58, 0.56, 0.54)
    arm_y, arm_z, arm_x = -0.04, 0.56, 0.34
    leg_z, leg_x = 0.22, 0.17

    if plan == 'round':
        body.location = (0, 0, 0.38)
        add_part('sphere', 'torso', m_body, (0, 0, 0), (0.76, 0.72, 0.68), parent=body, segs=16)
        if 'belly' in marks:
            add_part('sphere', 'belly', m_belly, (0, -0.25, -0.06), (0.48, 0.34, 0.44), parent=body)
        head_loc = (0, -0.08, 0.54)
        head_scale = (0.42, 0.40, 0.38)
        arm_z, arm_x = 0.38, 0.36
        leg_z, leg_x = 0.12, 0.16
    elif plan == 'tall':
        body.location = (0, 0, 0.62)
        add_part('sphere', 'torso', m_body, (0, 0, 0), (0.64, 0.54, 0.84), parent=body, segs=16)
        if 'belly' in marks:
            add_part('sphere', 'belly', m_belly, (0, -0.22, -0.02), (0.42, 0.22, 0.62), parent=body)
        if 'chest' in marks:
            add_part('cube', 'chest_plate', m_metal if 'metal' in arms else m_acc, (0, -0.24, 0.14), (0.44, 0.14, 0.32), parent=body)
        head_loc = (0, -0.07, 1.18)
        head_scale = (0.52, 0.52, 0.48)
        arm_z, arm_x = 0.82, 0.38
        leg_z, leg_x = 0.28, 0.18
    elif plan == 'quad':
        body.location = (0, 0, 0.44)
        add_part('sphere', 'torso', m_body, (0, 0.08, 0), (0.56, 0.96, 0.50), parent=body, segs=16)
        add_part('sphere', 'chest', m_belly, (0, -0.30, -0.02), (0.42, 0.34, 0.38), parent=body)
        head_loc = (0, -0.46, 0.72)
        head_scale = (0.46, 0.52, 0.44)
        arm_y, arm_z, arm_x = -0.26, 0.24, 0.20
        leg_z, leg_x = 0.24, 0.20
        # Add rear legs on body
        for sx in (-1, 1):
            add_part('cyl', f'rear_leg_{sx}', m_shade, (sx * 0.20, 0.36, -0.22), (0.14, 0.14, 0.42), parent=body)
            add_part('sphere', f'rear_paw_{sx}', m_acc, (sx * 0.20, 0.32, -0.40), (0.16, 0.22, 0.10), parent=body)
    elif plan == 'serpent':
        body.location = (0, 0, 0.42)
        for k in range(7):
            t = k / 6.0
            by = -0.15 + t * 0.95
            bz = 0.22 * math.sin(t * math.pi * 1.4) + (1 - t) * 0.22 - 0.18
            rad = 0.42 * (1.0 - 0.52 * t)
            add_part('sphere', f'seg_{k}', m_body, (0, by, bz), (rad, rad * 1.25, rad), parent=body)
            add_part('sphere', f'seg_b_{k}', m_belly, (0, by - rad * 0.2, bz - rad * 0.25), (rad * 0.7, rad * 0.9, rad * 0.55), parent=body)
        head_loc = (0, -0.26, 0.92)
        head_scale = (0.46, 0.56, 0.42)
        arm_z, arm_x = 0.62, 0.28
        leg_z = 0.1
    elif plan == 'slug':
        body.location = (0, 0, 0.26)
        add_part('sphere', 'slug_base', m_body, (0, 0.08, -0.05), (0.72, 1.02, 0.46), parent=body, segs=16)
        add_part('sphere', 'slug_hump', m_shade, (0, 0.18, 0.12), (0.58, 0.66, 0.42), parent=body)
        head_loc = (0, -0.22, 0.52)
        head_scale = (0.48, 0.44, 0.38)
        arm_z, arm_x = 0.34, 0.34
    elif plan == 'fish':
        body.location = (0, 0, 0.46)
        add_part('sphere', 'fish_body', m_body, (0, 0.06, 0), (0.56, 1.12, 0.62), parent=body, segs=16)
        add_part('sphere', 'fish_belly', m_belly, (0, -0.04, -0.16), (0.44, 0.86, 0.32), parent=body)
        add_part('cone', 'dorsal_fin', m_acc, (0, 0.12, 0.38), (0.12, 0.36, 0.36), (-0.4, 0, 0), parent=body)
        for sx in (-1, 1):
            add_part('cone', f'fluke_{sx}', m_shade, (sx * 0.18, 0.66, 0.04), (0.28, 0.12, 0.36), (0.4, 0, sx * 0.5), parent=body)
        head_loc = (0, -0.34, 0.52)
        head_scale = (0.46, 0.44, 0.42)
    elif plan == 'shell':
        body.location = (0, 0, 0.42)
        add_part('sphere', 'shell_main', m_acc, (0, 0.18, 0.12), (0.80, 0.82, 0.78), parent=body, segs=16)
        add_part('torus', 'shell_spiral', m_acc2, (0, 0.22, 0.14), (0.72, 0.72, 0.66), (0, math.pi / 2, 0), parent=body)
        add_part('sphere', 'shell_body', m_body, (0, -0.22, -0.08), (0.52, 0.50, 0.46), parent=body)
        head_loc = (0, -0.34, 0.58)
        head_scale = (0.44, 0.46, 0.40)
    elif plan == 'stalk':
        body.location = (0, 0, 0.42)
        add_part('cyl', 'stem', m_shade, (0, 0, -0.16), (0.26, 0.26, 0.56), parent=body)
        add_part('sphere', 'bulb', m_body, (0, 0, 0.18), (0.62, 0.62, 0.54), parent=body, segs=16)
        head_loc = (0, -0.05, 0.74)
        head_scale = (0.54, 0.52, 0.48)
    elif plan == 'insect':
        body.location = (0, 0, 0.58)
        add_part('sphere', 'abdomen', m_shade, (0, 0.28, -0.10), (0.56, 0.70, 0.54), parent=body, segs=14)
        add_part('sphere', 'thorax', m_body, (0, -0.04, 0.12), (0.58, 0.52, 0.64), parent=body, segs=14)
        # Extra middle insect arms
        for sx in (-1, 1):
            add_part('cyl', f'mid_arm_{sx}', m_acc, (sx * 0.34, -0.08, -0.04), (0.10, 0.10, 0.36), (0.4, sx * 0.9, 0), parent=body)
        head_loc = (0, -0.16, 1.06)
        head_scale = (0.52, 0.56, 0.46)
        arm_z, arm_x = 0.78, 0.36
        leg_z, leg_x = 0.28, 0.20
    else:  # biped
        body.location = (0, 0, 0.50)
        add_part('sphere', 'torso', m_body, (0, 0, 0), (0.62, 0.56, 0.68), parent=body, segs=16)
        if 'belly' in marks:
            add_part('sphere', 'belly', m_belly, (0, -0.22, -0.04), (0.40, 0.22, 0.48), parent=body)
        head_loc = (0, -0.08, 0.98)
        head_scale = (0.54, 0.56, 0.50)
        arm_z, arm_x = 0.64, 0.35
        leg_z, leg_x = 0.22, 0.17

    # Stripes / Spots / Ribs / Chest Missile / Tubes / Heart on Body
    if 'stripes' in marks:
        for sz_off in (-0.12, 0.04, 0.18):
            add_part('torus', f'stripe_{sz_off:.2f}', m_acc2, (0, 0.02, sz_off), (0.62, 0.56, 0.16), parent=body)
    if 'spots' in marks:
        for sx, sy, sz_o in ((-0.2, -0.18, 0.1), (0.22, -0.14, -0.05), (0.0, 0.24, 0.14)):
            add_part('sphere', f'spot_{sx}_{sz_o}', m_acc2, (sx, sy, sz_o), (0.16, 0.16, 0.16), parent=body)
    if 'ribs' in extras:
        for rz in (-0.10, 0.04, 0.18):
            add_part('torus', f'rib_{rz:.2f}', m_white, (0, -0.06, rz), (0.62, 0.48, 0.14), parent=body)
    if 'chestMissile' in extras:
        for sx in (-0.12, 0.12):
            add_part('cyl', f'missile_{sx}', m_acc, (sx, -0.32, 0.14), (0.11, 0.11, 0.18), (math.pi / 2, 0, 0), parent=body)
    for ad in addons:
        k = ad.get('kind')
        mc = get_mat(f'ad_{k}', ad.get('color', col['accent']))
        mc2 = get_mat(f'ad2_{k}', ad.get('color2', col['accent2']))
        if k == 'heart':
            add_part('sphere', 'heart_l', mc, (-0.06, -0.29, 0.10), (0.16, 0.10, 0.16), parent=body)
            add_part('sphere', 'heart_r', mc, (0.06, -0.29, 0.10), (0.16, 0.10, 0.16), parent=body)
            add_part('cone', 'heart_b', mc, (0, -0.29, 0.01), (0.20, 0.10, 0.20), (math.pi, 0, 0), parent=body)
        elif k == 'belt':
            add_part('torus', 'belt', mc, (0, 0, -0.14), (0.64, 0.56, 0.22), parent=body)
        elif k == 'tubes':
            for sx in (-0.18, 0.18):
                add_part('torus', f'tube_{sx}', mc, (sx, -0.18, 0.18), (0.22, 0.22, 0.22), (0, math.pi / 2, 0), parent=body)
        elif k == 'angelWings':
            for row_z, span in ((0.22, 0.64), (0.04, 0.54), (-0.12, 0.44)):
                for sx in (-1, 1):
                    add_part('cube', f'awing_{row_z}_{sx}', mc, (sx * (0.28 + span * 0.45), 0.22, row_z), (span, 0.06, 0.18), (0.1, sx * -0.25, sx * 0.22), parent=body)
        elif k == 'batWings2':
            for sx in (-1, 1):
                add_part('cube', f'iwing_{sx}', mc, (sx * 0.48, 0.26, 0.20), (0.58, 0.04, 0.24), (0.2, sx * -0.35, sx * 0.3), parent=body)

    # ---- 2. TAIL & WINGS ----
    if tail != 'none':
        if tail == 'long':
            for k in range(4):
                add_part('sphere', f'tail_{k}', m_body, (0, 0.28 + k * 0.18, -0.16 + k * 0.04), (0.24 - k * 0.04, 0.26, 0.22 - k * 0.03), parent=body)
        elif tail == 'flame':
            add_part('cyl', 'tail_st', m_body, (0, 0.34, -0.06), (0.12, 0.12, 0.36), (1.1, 0, 0), parent=body)
            add_part('cone', 'tail_fl', m_acc, (0, 0.52, 0.08), (0.24, 0.24, 0.36), (0.3, 0, 0), parent=body)
        elif tail == 'spiky':
            for k in range(3):
                add_part('cone', f'spkt_{k}', m_acc, ((k - 1) * 0.12, 0.42, 0.02 + abs(k - 1) * 0.04), (0.14, 0.14, 0.36), (0.9, (k - 1) * 0.3, 0), parent=body)
        elif tail == 'club' or tail == 'ball':
            add_part('cyl', 'tail_s', m_body, (0, 0.32, -0.08), (0.10, 0.10, 0.32), (1.1, 0, 0), parent=body)
            add_part('sphere', 'tail_end', m_acc, (0, 0.48, -0.02), (0.24, 0.24, 0.24), parent=body)
        elif tail == 'curl':
            add_part('torus', 'tail_c', m_body, (0, 0.38, 0.02), (0.30, 0.30, 0.22), (0, math.pi / 2, 0), parent=body)
        else:
            add_part('sphere', 'tail_stub', m_body, (0, 0.30, -0.10), (0.20, 0.22, 0.18), parent=body)

    if wings != 'none':
        w_mat = m_acc if wings == 'feather' else m_shade
        for sx in (-1, 1):
            add_part('cube', f'wing_{sx}', w_mat, (sx * 0.50, 0.18, 0.14), (0.64, 0.06, 0.34), (0.15, sx * -0.3, sx * 0.28), parent=body)
            if wings == 'bat':
                add_part('cone', f'wing_tip_{sx}', m_acc, (sx * 0.76, 0.20, 0.26), (0.14, 0.06, 0.28), (0, sx * -0.7, 0), parent=body)

    # ---- 3. HEAD (NAMED LITERALLY 'head' FOR glbRig HATS & GAZE) ----
    head = add_empty('head', head_loc, root)

    def build_single_head(parent_node, scale_mult=1.0, suffix=''):
        hs = tuple(v * scale_mult for v in head_scale)
        if plan != 'round':
            add_part('sphere', f'cranium{suffix}', m_body, (0, 0, 0), hs, parent=parent_node, segs=16)

        # Snout / Beak / Drill / Skull Helmet / Gape
        if 'dinoSnout' in extras or plan in ('biped', 'quad', 'serpent'):
            add_part('sphere', f'snout{suffix}', m_body, (0, -hs[1] * 0.52, -hs[2] * 0.10), (hs[0] * 0.62, hs[1] * 0.64, hs[2] * 0.46), parent=parent_node)
        if 'beak' in extras:
            add_part('cone', f'beak{suffix}', m_acc, (0, -hs[1] * 0.66, -hs[2] * 0.06), (hs[0] * 0.32, hs[0] * 0.32, hs[1] * 0.52), (-math.pi / 2, 0, 0), parent=parent_node)
        if 'drill' in extras:
            add_part('cone', f'drill{suffix}', m_metal, (0, -hs[1] * 0.85, -hs[2] * 0.04), (hs[0] * 0.34, hs[0] * 0.34, hs[1] * 0.85), (-math.pi / 2, 0, 0), parent=parent_node)
        if 'skullHelmet' in extras:
            add_part('sphere', f'helmet_shell{suffix}', m_acc, (0, -0.02, hs[2] * 0.14), (hs[0] * 1.12, hs[1] * 1.16, hs[2] * 0.86), parent=parent_node)
            # Iconic 3 horns (two side + nose horn)
            add_part('cone', f'horn_nose{suffix}', m_white, (0, -hs[1] * 0.72, hs[2] * 0.18), (0.10, 0.10, 0.30), (-0.7, 0, 0), parent=parent_node)
            for sx in (-1, 1):
                add_part('cone', f'horn_side_{sx}{suffix}', m_white, (sx * hs[0] * 0.55, -0.02, hs[2] * 0.42), (0.12, 0.12, 0.38), (0.2, sx * -0.55, 0), parent=parent_node)
        if 'tusks' in extras:
            for sx in (-1, 1):
                add_part('cone', f'tusk_{sx}{suffix}', m_white, (sx * hs[0] * 0.38, -hs[1] * 0.58, -hs[2] * 0.18), (0.09, 0.09, 0.34), (-0.9, sx * -0.25, 0), parent=parent_node)
        if 'pincers' in extras:
            for sx in (-1, 1):
                add_part('cone', f'pincer_{sx}{suffix}', m_white, (sx * hs[0] * 0.34, -hs[1] * 0.62, hs[2] * 0.24), (0.12, 0.12, 0.44), (-1.2, sx * 0.35, 0), parent=parent_node)
        if 'mane' in extras:
            add_part('torus', f'mane{suffix}', m_acc, (0, 0.06, 0.0), (hs[0] * 1.48, hs[2] * 1.48, 0.48), (math.pi / 2, 0, 0), parent=parent_node)
        if 'propeller' in extras:
            add_part('cube', f'prop{suffix}', m_metal, (0, 0, hs[2] * 0.68), (0.64, 0.10, 0.05), parent=parent_node)
        for ad in addons:
            if ad.get('kind') == 'bucketHat':
                mc = get_mat('hat_c', ad.get('color', '#f2d34c'))
                mc2 = get_mat('hat_b', ad.get('color2', '#e0562e'))
                add_part('cyl', 'hat_top', mc, (0, 0, hs[2] * 0.52), (hs[0] * 0.9, hs[1] * 0.9, 0.26), parent=parent_node)
                add_part('cyl', 'hat_brim', mc2, (0, 0, hs[2] * 0.38), (hs[0] * 1.25, hs[1] * 1.25, 0.06), parent=parent_node)
            elif ad.get('kind') == 'gape':
                mc = get_mat('gape_c', ad.get('color', '#9e2b3f'))
                add_part('sphere', 'gape', mc, (0, -hs[1] * 0.48, -hs[2] * 0.18), (hs[0] * 0.48, 0.18, hs[2] * 0.34), parent=parent_node)

        # Eyes (facing -Y)
        ey = -hs[1] * 0.46 if plan != 'round' else -0.34
        ez = hs[2] * 0.10
        if 'shades' in extras:
            add_part('cube', f'shades{suffix}', m_ink, (0, ey - 0.05, ez), (hs[0] * 0.88, 0.10, 0.16), parent=parent_node)
        elif 'monoEye' in extras:
            add_part('sphere', f'mono_w{suffix}', m_white, (0, ey, ez), (0.20, 0.12, 0.20), parent=parent_node)
            add_part('sphere', f'mono_p{suffix}', m_eye, (0, ey - 0.05, ez), (0.10, 0.08, 0.10), parent=parent_node)
        elif eyes == 'stalk':
            for sx in (-1, 1):
                add_part('cyl', f'stalk_{sx}{suffix}', m_body, (sx * 0.16, ey * 0.5, hs[2] * 0.58), (0.07, 0.07, 0.34), (0.2, sx * -0.2, 0), parent=parent_node)
                add_part('sphere', f'stalk_eye_{sx}{suffix}', m_white, (sx * 0.20, ey * 0.6, hs[2] * 0.78), (0.16, 0.16, 0.16), parent=parent_node)
                add_part('sphere', f'stalk_p_{sx}{suffix}', m_eye, (sx * 0.20, ey * 0.6 - 0.07, hs[2] * 0.78), (0.07, 0.07, 0.07), parent=parent_node)
        else:
            e_sz = 0.17 if eyes == 'big' else (0.14 if eyes == 'angry' else 0.10)
            for sx in (-1, 1):
                add_part('sphere', f'eye_w_{sx}{suffix}', m_white, (sx * hs[0] * 0.28, ey, ez), (e_sz, e_sz * 0.65, e_sz * 1.05), parent=parent_node)
                add_part('sphere', f'eye_p_{sx}{suffix}', m_iris if sp.get('irisColor') else m_eye, (sx * hs[0] * 0.28, ey - e_sz * 0.32, ez), (e_sz * 0.56, e_sz * 0.45, e_sz * 0.62), parent=parent_node)
                if eyes == 'angry':
                    add_part('cube', f'brow_{sx}{suffix}', m_shade, (sx * hs[0] * 0.28, ey - 0.04, ez + e_sz * 0.52), (e_sz * 1.1, 0.06, 0.04), (0, sx * 0.28, 0), parent=parent_node)

        # Ears & Crests
        if ears in ('tallPointed', 'catTips', 'horns'):
            for sx in (-1, 1):
                add_part('cone', f'ear_{sx}{suffix}', m_acc if ears == 'horns' else m_body, (sx * hs[0] * 0.42, 0.02, hs[2] * 0.48), (0.15, 0.14, 0.38), (0.15, sx * -0.35, 0), parent=parent_node)
        elif ears in ('round', 'stubs'):
            for sx in (-1, 1):
                add_part('sphere', f'ear_{sx}{suffix}', m_body, (sx * hs[0] * 0.46, 0.0, hs[2] * 0.36), (0.18, 0.12, 0.18), parent=parent_node)
        elif ears == 'fins':
            for sx in (-1, 1):
                add_part('cube', f'fin_{sx}{suffix}', m_acc, (sx * hs[0] * 0.52, 0.04, hs[2] * 0.12), (0.28, 0.05, 0.20), (0, sx * -0.2, sx * 0.3), parent=parent_node)

        if crest == 'horn':
            add_part('cone', f'crest_h{suffix}', m_acc, (0, -hs[1] * 0.22, hs[2] * 0.58), (0.14, 0.14, 0.38), (-0.35, 0, 0), parent=parent_node)
        elif crest == 'twinHorns':
            for sx in (-1, 1):
                add_part('cone', f'crest_th_{sx}{suffix}', m_acc, (sx * hs[0] * 0.34, 0.0, hs[2] * 0.52), (0.12, 0.12, 0.36), (0.1, sx * -0.4, 0), parent=parent_node)
        elif crest == 'flame':
            for k in range(3):
                add_part('cone', f'crest_fl_{k}{suffix}', m_acc, ((k - 1) * 0.12, 0.04, hs[2] * 0.56), (0.16, 0.16, 0.38), (0.2, (k - 1) * -0.25, 0), parent=parent_node)
        elif crest == 'helmet':
            add_part('sphere', f'crest_helm{suffix}', m_metal, (0, -0.02, hs[2] * 0.18), (hs[0] * 1.08, hs[1] * 1.08, hs[2] * 0.72), parent=parent_node)
        elif crest == 'spikesTop':
            for k in range(3):
                add_part('cone', f'crest_sp_{k}{suffix}', m_acc, (0, (k - 1) * 0.14, hs[2] * 0.54), (0.12, 0.12, 0.28), parent=parent_node)
        elif crest == 'petals':
            for k in range(5):
                ang = k * 2 * math.pi / 5
                add_part('sphere', f'petal_{k}{suffix}', m_acc, (math.cos(ang) * 0.18, math.sin(ang) * 0.18, hs[2] * 0.54), (0.18, 0.18, 0.08), parent=parent_node)
        elif crest == 'antenna':
            for sx in (-1, 1):
                add_part('cyl', f'ant_{sx}{suffix}', m_acc, (sx * 0.14, -0.04, hs[2] * 0.62), (0.04, 0.04, 0.32), (0, sx * -0.35, 0), parent=parent_node)
        elif crest in ('dome', 'hair', 'forelock', 'bow'):
            add_part('sphere', f'crest_top{suffix}', m_acc, (0, -0.04, hs[2] * 0.48), (hs[0] * 0.78, hs[1] * 0.72, 0.24), parent=parent_node)

    build_single_head(head, 1.0, '')
    if multi_head and multi_head.get('count', 1) >= 3:
        for sx in (-1, 1):
            sub_h = add_empty(f'head_side_{sx}', (sx * 0.42, -0.08, -0.10), head)
            build_single_head(sub_h, 0.72, f'_{sx}')

    # ---- 4. ARMS (NAMED LITERALLY 'armL', 'armR') ----
    armL = add_empty('armL', (arm_x, arm_y, arm_z), root)
    armR = add_empty('armR', (-arm_x, arm_y, arm_z), root)
    if arms != 'none':
        a_len = 0.44 if arms in ('long', 'claws', 'metal', 'tentacles') else 0.26
        a_rad = 0.15 if arms == 'boxing' else 0.11
        for side, node in ((1, armL), (-1, armR)):
            a_mat = m_metal if (arms == 'metal' or (side == 1 and 'metalArm' in extras)) else m_body
            add_part('cyl', f'arm_m_{side}', a_mat, (side * a_len * 0.34, -0.08, -0.10), (a_rad * 2, a_rad * 2, a_len), (0.35, side * 2.05, 0), parent=node)
            if arms == 'claws' or (side == 1 and 'metalArm' in extras):
                for c_i in (-1, 0, 1):
                    add_part('cone', f'claw_{side}_{c_i}', m_white if arms == 'claws' else m_metal, (side * (a_len * 0.62), -0.16 + c_i * 0.04, -0.22), (0.05, 0.05, 0.16), (-0.9, side * 0.6, 0), parent=node)
            elif arms == 'boxing':
                add_part('sphere', f'glove_{side}', m_acc, (side * a_len * 0.62, -0.14, -0.20), (0.24, 0.24, 0.22), parent=node)
        if 'staff' in gen1b:
            add_part('cyl', 'staff', m_acc, (0.28, -0.14, 0.10), (0.06, 0.06, 1.35), parent=armL)
        if 'mic' in gen1b:
            add_part('cyl', 'mic_h', m_ink, (0.24, -0.18, -0.04), (0.05, 0.05, 0.24), (0.5, 0, 0), parent=armL)
            add_part('sphere', 'mic_top', m_metal, (0.24, -0.24, 0.07), (0.12, 0.12, 0.12), parent=armL)
    elif plan == 'quad':
        for side, node in ((1, armL), (-1, armR)):
            add_part('cyl', f'fleg_{side}', m_body, (0, 0, -0.12), (0.14, 0.14, 0.40), parent=node)
            add_part('sphere', f'fpaw_{side}', m_acc, (0, -0.05, -0.30), (0.16, 0.22, 0.10), parent=node)

    # ---- 5. LEGS (NAMED LITERALLY 'legL', 'legR') ----
    legL = add_empty('legL', (leg_x, 0.0, leg_z), root)
    legR = add_empty('legR', (-leg_x, 0.0, leg_z), root)
    if legs != 'none' and plan not in ('quad', 'serpent', 'fish', 'slug', 'stalk'):
        l_len = 0.42 if legs == 'long' else 0.24
        for side, node in ((1, legL), (-1, legR)):
            add_part('cyl', f'leg_m_{side}', m_shade, (0, 0, -l_len * 0.4), (0.15, 0.15, l_len), parent=node)
            add_part('sphere', f'foot_{side}', m_acc if legs == 'long' else m_body, (0, -0.07, -l_len * 0.85), (0.19, 0.28, 0.12), parent=node)

    # Scale to canonical species size & ground feet cleanly at Z = 0.0!
    root.scale = (sz, sz, sz)
    bpy.context.view_layer.update()
    min_z = 999.0
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            for corner in obj.bound_box:
                wz = (obj.matrix_world @ Vector(corner)).z
                if wz < min_z:
                    min_z = wz
    if min_z < 999.0:
        for ch in (body, head, armL, armR, legL, legR):
            ch.location.z -= min_z / sz
    bpy.context.view_layer.update()

    return root, {'body': body, 'head': head, 'armL': armL, 'armR': armR, 'legL': legL, 'legR': legR}


def add_animations(nodes):
    """Creates 4 embedded glTF animation clips: idle, walk, happy, sleep via NLA tracks."""
    rest = {k: (n.location.copy(), n.rotation_euler.copy()) for k, n in nodes.items()}
    clips = [
        ('idle', 24, lambda f: {
            'body': ((0, 0, 0.025 * math.sin(2 * math.pi * f / 24)), (0, 0, 0)),
            'head': ((0, 0, 0.03 * math.sin(2 * math.pi * f / 24)), (0.05 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'armL': ((0, 0, 0), (0, 0.08 * math.sin(2 * math.pi * f / 24), 0)),
            'armR': ((0, 0, 0), (0, -0.08 * math.sin(2 * math.pi * f / 24), 0)),
        }),
        ('walk', 24, lambda f: {
            'body': ((0, 0, abs(0.05 * math.sin(2 * math.pi * f / 24))), (0.06, 0, 0.08 * math.sin(2 * math.pi * f / 24))),
            'armL': ((0, 0, 0), (0.45 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'armR': ((0, 0, 0), (-0.45 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'legL': ((0, 0, 0), (-0.50 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'legR': ((0, 0, 0), (0.50 * math.sin(2 * math.pi * f / 24), 0, 0)),
        }),
        ('happy', 16, lambda f: {
            'body': ((0, 0, max(0.0, 0.18 * math.sin(math.pi * f / 8))), (0, 0, 0)),
            'head': ((0, 0, max(0.0, 0.20 * math.sin(math.pi * f / 8))), (-0.12, 0, 0.15 * math.sin(2 * math.pi * f / 16))),
            'armL': ((0, 0, 0), (0, -0.65, 0)),
            'armR': ((0, 0, 0), (0, 0.65, 0)),
        }),
        ('sleep', 24, lambda f: {
            'body': ((0, 0, -0.08 + 0.02 * math.sin(2 * math.pi * f / 24)), (0.28, 0, 0)),
            'head': ((0, -0.04, -0.10), (0.38, 0, 0.10)),
        }),
    ]
    for cname, length, pose_fn in clips:
        for k, n in nodes.items():
            if not n.animation_data:
                n.animation_data_create()
            act = bpy.data.actions.new(name=f"{cname}_{k}")
            n.animation_data.action = act
            for frame in (1, length // 4 + 1, length // 2 + 1, (3 * length) // 4 + 1, length + 1):
                p = pose_fn(frame - 1).get(k, ((0, 0, 0), (0, 0, 0)))
                rl, rr = rest[k]
                n.location = (rl.x + p[0][0], rl.y + p[0][1], rl.z + p[0][2])
                n.rotation_euler = Euler((rr.x + p[1][0], rr.y + p[1][1], rr.z + p[1][2]), 'XYZ')
                n.keyframe_insert('location', frame=frame)
                n.keyframe_insert('rotation_euler', frame=frame)
            trk = n.animation_data.nla_tracks.new()
            trk.name = cname
            strip = trk.strips.new(cname, 1, act)
            strip.name = cname
            n.animation_data.action = None
            n.location, n.rotation_euler = rest[k]
    return rest


def render_spritesheet(sp, root, nodes, rest, out_png, out_json):
    """Renders 5 angles x 5 poses into a crisp 320x320 transparent pixel-art PNG + JSON."""
    # Compute creature bounding box for framing
    bpy.context.view_layer.update()
    pts = []
    for obj in bpy.data.objects:
        if obj.type == 'MESH':
            for c in obj.bound_box:
                pts.append(obj.matrix_world @ Vector(c))
    xs = [p.x for p in pts] or [-0.5, 0.5]
    ys = [p.y for p in pts] or [-0.5, 0.5]
    zs = [p.z for p in pts] or [0.0, 1.0]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    cz = (min(zs) + max(zs)) * 0.5
    span = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs), 0.8)

    cam_data = bpy.data.cameras.new('SpriteCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = span * 1.38
    cam_obj = bpy.data.objects.new('SpriteCam', cam_data)
    bpy.context.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    angles = [
        ('front', 0.0),
        ('frontQuarter', math.radians(-45)),
        ('side', math.radians(-90)),
        ('backQuarter', math.radians(-135)),
        ('back', math.radians(180)),
    ]
    # Mute NLA tracks during manual pose snapshots so each row visibly shows its pose!
    for n in nodes.values():
        if n.animation_data:
            for trk in n.animation_data.nla_tracks:
                trk.mute = True

    poses = [
        ('idle', 0, {}),
        ('idle', 1, {'body': ((0, 0, 0.04), (0, 0, 0)), 'head': ((0, 0, 0.04), (0.08, 0, 0)), 'armL': ((0, 0, 0), (0, -0.12, 0)), 'armR': ((0, 0, 0), (0, 0.12, 0))}),
        ('walk', 0, {'body': ((0, 0, 0.05), (0.10, 0, 0.08)), 'armL': ((0, 0, 0), (0.55, 0, 0)), 'armR': ((0, 0, 0), (-0.55, 0, 0)), 'legL': ((0, 0, 0), (-0.55, 0, 0)), 'legR': ((0, 0, 0), (0.55, 0, 0))}),
        ('happy', 0, {'body': ((0, 0, 0.14), (-0.06, 0, 0)), 'head': ((0, 0, 0.16), (-0.14, 0, 0.10)), 'armL': ((0, 0, 0), (0, -0.95, 0)), 'armR': ((0, 0, 0), (0, 0.95, 0))}),
        ('sleep', 0, {'body': ((0, 0, -0.08), (0.34, 0, 0)), 'head': ((0, -0.06, -0.12), (0.45, 0, 0.12))}),
    ]

    cell = 64
    sheet = np.zeros((cell * len(poses), cell * len(angles), 4), dtype=np.uint8)
    outline_rgb = hex_to_u8(sp['colors'].get('outline', '#2b2440'))
    frames_map = {}

    for r_i, (clip_name, f_idx, pose_dict) in enumerate(poses):
        # Apply pose
        for k, n in nodes.items():
            rl, rr = rest[k]
            dp = pose_dict.get(k, ((0, 0, 0), (0, 0, 0)))
            n.location = (rl.x + dp[0][0], rl.y + dp[0][1], rl.z + dp[0][2])
            n.rotation_euler = Euler((rr.x + dp[1][0], rr.y + dp[1][1], rr.z + dp[1][2]), 'XYZ')
        bpy.context.view_layer.update()

        for c_i, (ang_name, yaw) in enumerate(angles):
            dist = 4.0
            cam_x = cx + dist * math.sin(yaw)
            cam_y = cy - dist * math.cos(yaw)
            cam_z = cz + 0.55
            cam_obj.location = (cam_x, cam_y, cam_z)
            direction = Vector((cx, cy, cz)) - cam_obj.location
            cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
            bpy.context.scene.render.filepath = TMP_FRAME
            bpy.ops.render.render(write_still=True)

            img = bpy.data.images.load(TMP_FRAME, check_existing=False)
            px = np.array(img.pixels[:], dtype=np.float32).reshape((cell, cell, 4))
            bpy.data.images.remove(img)
            # Blender pixels are bottom-to-top -> flip vertically + brighten for crisp toon palette
            px = np.flipud(px)
            px[:, :, :3] = np.clip(px[:, :, :3] * 1.18, 0.0, 1.0)
            u8 = np.clip(px * 255.0, 0, 255).astype(np.uint8)
            # Crisp alpha threshold for pixel art
            mask = u8[:, :, 3] > 90
            u8[~mask] = 0
            u8[mask, 3] = 255

            # Add 1px canonical outline around silhouette
            padded = np.pad(mask, 1, mode='constant', constant_values=False)
            dilated = padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
            border = dilated & (~mask)
            u8[border, 0] = outline_rgb[0]
            u8[border, 1] = outline_rgb[1]
            u8[border, 2] = outline_rgb[2]
            u8[border, 3] = 255

            # Anchor feet cleanly to row y=61 (slightly lifted for happy jump!)
            ys_nz = np.where(u8[:, :, 3] > 0)[0]
            if len(ys_nz):
                target_bottom = 55 if clip_name == 'happy' else 61
                shift = target_bottom - int(ys_nz.max())
                if shift != 0:
                    shifted = np.zeros_like(u8)
                    if shift > 0:
                        shifted[shift:, :] = u8[:-shift, :]
                    else:
                        shifted[:shift, :] = u8[-shift:, :]
                    u8 = shifted

            sheet[r_i * cell:(r_i + 1) * cell, c_i * cell:(c_i + 1) * cell] = u8
            frames_map[f"{clip_name}:{ang_name}:{f_idx}"] = [c_i * cell, r_i * cell, cell, cell]

    # Restore rest pose & remove temp camera
    for k, n in nodes.items():
        n.location, n.rotation_euler = rest[k]
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)

    write_png_rgba(out_png, sheet)
    with open(out_json, 'w', encoding='utf-8') as f:
        json.dump({
            'image': os.path.basename(out_png),
            'cell': [cell, cell],
            'frames': frames_map,
        }, f, indent=2)


def main():
    with open(SPEC_PATH, 'r', encoding='utf-8') as f:
        specs = json.load(f)
    if ONLY_IDS:
        specs = [s for s in specs if s['id'] in ONLY_IDS]

    done_ids = []
    for idx, sp in enumerate(specs, 1):
        reset_scene()
        root, nodes = build_creature(sp)
        rest = add_animations(nodes)

        # 1. Export rigged & animated GLB
        glb_path = os.path.join(MODELS_DIR, f"{sp['id']}.glb")
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format='GLB',
            export_yup=True,
            export_animations=True,
            export_animation_mode='NLA_TRACKS',
            export_nla_strips_merged_animation_name='idle',
            export_materials='EXPORT',
        )

        # 2. Render 25-frame multi-angle pixel sprite sheet + JSON
        png_path = os.path.join(SPRITES_DIR, f"{sp['id']}.png")
        json_path = os.path.join(SPRITES_DIR, f"{sp['id']}.json")
        render_spritesheet(sp, root, nodes, rest, png_path, json_path)

        done_ids.append(sp['id'])
        if idx % 10 == 0 or idx == len(specs):
            print(f"[Blender 5.3] Built {idx}/{len(specs)} Digimon (latest: {sp['id']} / {sp['ref']})", flush=True)

    if os.path.exists(TMP_FRAME):
        try:
            os.remove(TMP_FRAME)
        except OSError:
            pass

    if not ONLY_IDS:
        with open(os.path.join(MODELS_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
            json.dump({'species': done_ids}, f, indent=2)
            f.write('\n')
        with open(os.path.join(SPRITES_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
            json.dump({'species': done_ids}, f, indent=2)
            f.write('\n')
        print(f"Updated manifests with {len(done_ids)} Digimon species!")


if __name__ == '__main__':
    main()
