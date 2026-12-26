"""
Local Blender 5.3.1 v2 Generator for ALL 251 Canonical Grove Species
(70 Digimon Ver.1-5 + 180 Pocket Line + 1 Chao Mascot).

Upgrades over v1:
  - Higher-detail smooth-shaded geometry (20-segment torso/head)
  - Specular eye catchlights, cute cheek blush, crisp angled brow ridges
  - Complete 12 body plans: chao, biped, tall, round, shell, slug, stalk,
    insect, quad (toad/horse/seal stances), fish, bird, serpent (plated/spikes/jaw)
  - Full 3D sculpting for all 49 addon kinds, all 13 extras, key gen1b parts,
    lightning/lightningCurl tails, roundBig/prongs ears, all crests & wings
  - Preserves exact TryThisGame runtime contracts:
      Y-up glTF 2.0 (.glb), feet at y=0, facing +Z, named nodes:
      body, head, armL, armR, legL, legR, embedded NLA clips: idle, walk, happy, sleep
      + 320x320 transparent 25-frame PNG sprite sheet & JSON descriptor.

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

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SPEC_PATH = ''
REPO_DIR = ''
ONLY_IDS = None
CHUNK_IDX = 0
CHUNK_TOTAL = 1
WRITE_MANIFESTS_ONLY = False
i = 0
while i < len(argv):
    if argv[i] == '--specs' and i + 1 < len(argv):
        SPEC_PATH = argv[i + 1]; i += 2
    elif argv[i] == '--repo' and i + 1 < len(argv):
        REPO_DIR = argv[i + 1]; i += 2
    elif argv[i] == '--only' and i + 1 < len(argv):
        ONLY_IDS = set(x.strip() for x in argv[i + 1].split(',') if x.strip()); i += 2
    elif argv[i] == '--chunk' and i + 1 < len(argv):
        parts = argv[i + 1].split('/')
        CHUNK_IDX = int(parts[0])
        CHUNK_TOTAL = max(1, int(parts[1]))
        i += 2
    elif argv[i] == '--write-manifests-only':
        WRITE_MANIFESTS_ONLY = True; i += 1
    else:
        i += 1

MODELS_DIR = os.path.join(REPO_DIR, 'public', 'models')
SPRITES_DIR = os.path.join(REPO_DIR, 'public', 'sprites')
TMP_FRAME = os.path.join(os.path.dirname(SPEC_PATH) or '.', f'_tmp_frame_v3_{os.getpid()}.png')
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(SPRITES_DIR, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(h, alpha=1.0):
    h = (h or '#ffffff').lstrip('#')
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), alpha)


def hex_to_u8(h):
    h = (h or '#2b2440').lstrip('#')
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
    scene.display.shading.cavity_ridge_factor = 1.35
    scene.display.shading.cavity_valley_factor = 1.15
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_x = 64
    scene.render.resolution_y = 64
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'


mat_cache = {}


def get_mat(name, hex_col, metallic=0.0, rough=0.78, emissive=0.0):
    col = hex_col or '#ffffff'
    key = (name, col, round(metallic, 2), round(rough, 2), round(emissive, 2))
    if key in mat_cache and mat_cache[key].name in bpy.data.materials:
        return mat_cache[key]
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    rgba = hex_to_rgba(col)
    m.diffuse_color = rgba
    m.roughness = rough
    m.metallic = metallic
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = rgba
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metallic
        if emissive > 0.0 and 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = rgba
            bsdf.inputs['Emission Strength'].default_value = emissive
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
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=max(8, segs), radius1=0.5, radius2=0.45, depth=1.0)
    elif kind == 'cube':
        bmesh.ops.create_cube(bm, size=1.0)
    elif kind == 'torus':
        r_maj, r_min, nu, nv = 0.42, 0.14, 16, 8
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
        f.smooth = (kind != 'cube')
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
    """Constructs a stylized, rigged, high-clarity v2 3D creature facing -Y (+Z in glTF)."""
    mat_cache.clear()
    col = sp['colors']
    m_body = get_mat('body', col['body'])
    m_shade = get_mat('shade', col['shade'])
    m_belly = get_mat('belly', col['belly'])
    m_acc = get_mat('accent', col['accent'])
    m_acc2 = get_mat('accent2', col['accent2'])
    m_eye = get_mat('eye', col['eye'])
    m_iris = get_mat('iris', sp.get('irisColor') or col['accent2'])
    m_white = get_mat('white', '#ffffff', rough=0.5)
    m_blush = get_mat('blush', '#f472b6', rough=0.9)
    m_gold = get_mat('gold', '#facc15', metallic=0.65, rough=0.30, emissive=0.45)
    m_metal = get_mat('metal', '#cbd5e1', metallic=0.76, rough=0.28)
    m_ink = get_mat('ink', '#14111f', rough=0.9)
    m_glint = get_mat('glint', '#ffffff', rough=0.25, emissive=0.45)
    m_glow_acc = get_mat('glow_acc', col['accent'], rough=0.38, emissive=0.62)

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
    quad = sp.get('quad') or {}
    serp = sp.get('serpent') or {}

    root = add_empty(f"{sp['id']}_root", (0, 0, 0))
    body = add_empty('body', (0, 0, 0.48), root)

    head_loc = (0, -0.05, 0.96)
    head_scale = (0.58, 0.56, 0.54)
    arm_y, arm_z, arm_x = -0.04, 0.58, 0.34
    leg_z, leg_x = 0.22, 0.17

    # ---- 1. BODY PLANS (12 DISTINCT SILHOUETTES) ----
    if plan == 'chao':
        body.location = (0, 0, 0.42)
        add_part('sphere', 'torso', m_body, (0, 0, 0), (0.52, 0.48, 0.50), parent=body, segs=20)
        add_part('sphere', 'belly', m_belly, (0, -0.18, -0.04), (0.34, 0.20, 0.34), parent=body, segs=16)
        head_loc = (0, -0.04, 0.88)
        head_scale = (0.58, 0.54, 0.52)
        arm_z, arm_x = 0.52, 0.28
        leg_z, leg_x = 0.20, 0.14
    elif plan == 'round':
        body.location = (0, 0, 0.38)
        add_part('sphere', 'torso', m_body, (0, 0, 0), (0.78, 0.74, 0.70), parent=body, segs=20)
        if 'belly' in marks:
            add_part('sphere', 'belly', m_belly, (0, -0.26, -0.06), (0.48, 0.34, 0.44), parent=body, segs=16)
        head_loc = (0, -0.06, 0.54)
        head_scale = (0.44, 0.42, 0.40)
        arm_z, arm_x = 0.38, 0.37
        leg_z, leg_x = 0.12, 0.16
    elif plan == 'tall':
        body.location = (0, 0, 0.62)
        add_part('sphere', 'torso', m_body, (0, 0, 0), (0.64, 0.54, 0.86), parent=body, segs=20)
        if 'belly' in marks:
            add_part('sphere', 'belly', m_belly, (0, -0.22, -0.02), (0.42, 0.22, 0.64), parent=body, segs=16)
        if 'chest' in marks:
            add_part('cube', 'chest_plate', m_metal if arms == 'metal' else m_acc, (0, -0.24, 0.14), (0.44, 0.14, 0.32), parent=body)
        head_loc = (0, -0.07, 1.20)
        head_scale = (0.52, 0.52, 0.48)
        arm_z, arm_x = 0.82, 0.38
        leg_z, leg_x = 0.28, 0.18
    elif plan == 'quad':
        stance = quad.get('stance', 'dog')
        leg_len_m = float(quad.get('legLen', 0.72))
        neck_m = float(quad.get('neck', 0.0))
        if stance == 'toad':
            body.location = (0, 0, 0.38)
            add_part('sphere', 'torso', m_body, (0, 0.06, 0), (0.76, 0.82, 0.54), parent=body, segs=20)
            add_part('sphere', 'chest', m_belly, (0, -0.20, -0.08), (0.56, 0.44, 0.34), parent=body, segs=16)
            head_loc = (0, -0.34, 0.52)
            head_scale = (0.56, 0.54, 0.46)
            arm_y, arm_z, arm_x = -0.24, 0.24, 0.28
            leg_z, leg_x = 0.24, 0.28
            for sx in (-1, 1):
                add_part('cyl', f'rear_leg_{sx}', m_shade, (sx * 0.28, 0.26, -0.14), (0.19, 0.19, 0.32), parent=body)
                add_part('sphere', f'rear_paw_{sx}', m_body, (sx * 0.28, 0.20, -0.28), (0.20, 0.26, 0.11), parent=body)
        elif stance == 'horse':
            l_h = max(0.38, min(0.68, leg_len_m * 0.52))
            body.location = (0, 0, 0.20 + l_h)
            add_part('sphere', 'torso', m_body, (0, 0.08, 0), (0.48, 0.96, 0.44), parent=body, segs=20)
            add_part('cyl', 'neck_h', m_body, (0, -0.32, 0.24 + neck_m * 0.18), (0.22, 0.24, 0.44 + neck_m * 0.22), (0.45, 0, 0), parent=body)
            head_loc = (0, -0.44, 0.62 + l_h + neck_m * 0.20)
            head_scale = (0.38, 0.52, 0.36)
            arm_y, arm_z, arm_x = -0.26, 0.12 + l_h, 0.18
            leg_z, leg_x = 0.12 + l_h, 0.18
            for sx in (-1, 1):
                add_part('cyl', f'rear_leg_{sx}', m_body, (sx * 0.18, 0.38, -l_h * 0.52), (0.11, 0.11, l_h), parent=body)
                add_part('sphere', f'rear_hoof_{sx}', m_ink, (sx * 0.18, 0.38, -l_h), (0.13, 0.15, 0.09), parent=body)
        elif stance == 'seal':
            body.location = (0, 0, 0.32)
            add_part('sphere', 'torso', m_body, (0, 0.08, 0), (0.58, 1.04, 0.44), parent=body, segs=20)
            add_part('cone', 'seal_tail', m_shade, (0, 0.62, -0.06), (0.34, 0.16, 0.38), (1.3, 0, 0), parent=body)
            head_loc = (0, -0.36, 0.56)
            head_scale = (0.44, 0.46, 0.42)
            arm_y, arm_z, arm_x = -0.18, 0.22, 0.30
            leg_z, leg_x = 0.18, 0.22
        else:
            body.location = (0, 0, 0.44)
            add_part('sphere', 'torso', m_body, (0, 0.08, 0), (0.56, 0.96, 0.50), parent=body, segs=20)
            add_part('sphere', 'chest', m_belly, (0, -0.30, -0.02), (0.42, 0.34, 0.38), parent=body, segs=16)
            head_loc = (0, -0.46, 0.72)
            head_scale = (0.46, 0.52, 0.44)
            arm_y, arm_z, arm_x = -0.26, 0.24, 0.20
            leg_z, leg_x = 0.24, 0.20
            for sx in (-1, 1):
                add_part('cyl', f'rear_leg_{sx}', m_shade, (sx * 0.20, 0.36, -0.22), (0.14, 0.14, 0.42), parent=body)
                add_part('sphere', f'rear_paw_{sx}', m_acc, (sx * 0.20, 0.32, -0.40), (0.16, 0.22, 0.10), parent=body)
    elif plan == 'serpent':
        segs_n = int(serp.get('segments', 7))
        taper = float(serp.get('taper', 0.52))
        rise = float(serp.get('rise', 3))
        plated = bool(serp.get('plated', False))
        spiky = bool(serp.get('spikes', False))
        body.location = (0, 0, 0.40)
        for k in range(max(5, min(11, segs_n))):
            t = k / max(1, segs_n - 1)
            by = -0.14 + t * 1.05
            bz = 0.18 * math.sin(t * math.pi * 1.6) + (1 - t) * (0.06 * rise) - 0.16
            rad = 0.42 * (1.0 - taper * t)
            s_mat = m_metal if (plated and k % 2 == 1) else m_body
            add_part('sphere', f'seg_{k}', s_mat, (0, by, bz), (rad, rad * 1.25, rad), parent=body, segs=16)
            if serp.get('belly', True):
                add_part('sphere', f'seg_b_{k}', m_belly, (0, by - rad * 0.18, bz - rad * 0.24), (rad * 0.7, rad * 0.85, rad * 0.55), parent=body)
            if spiky and k % 2 == 0:
                add_part('cone', f'seg_sp_{k}', m_acc, (0, by, bz + rad * 0.58), (0.10, 0.10, 0.26), parent=body)
        seg0_z = 0.40 + 0.06 * rise - 0.16
        head_loc = (0, -0.24, 0.72 + rise * 0.055)
        # v3 seamless 2-segment curved neck bridge + collar (zero floating gap!)
        for ni, nt in enumerate((0.36, 0.72)):
            ny = -0.14 + (-0.24 - (-0.14)) * nt
            nz = (seg0_z - 0.40) + ((head_loc[2] - 0.40) - (seg0_z - 0.40)) * nt
            nmat = m_metal if (plated and ni == 1) else m_body
            add_part('sphere', f'neck_{ni}', nmat, (0, ny, nz), (0.34 - 0.04 * ni, 0.36 - 0.03 * ni, 0.34), parent=body, segs=14)
        collar_z = (seg0_z - 0.40) + ((head_loc[2] - 0.40) - (seg0_z - 0.40)) * 0.80
        add_part('torus', 'neck_collar', m_metal if plated else m_acc, (0, -0.22, collar_z), (0.42, 0.42, 0.28), (0.18, 0, 0), parent=body)
        head_scale = (0.48, 0.58, 0.44)
        arm_z, arm_x = 0.60, 0.28
        leg_z = 0.1
    elif plan == 'bird':
        body.location = (0, 0, 0.52)
        add_part('sphere', 'torso', m_body, (0, 0.04, 0), (0.56, 0.66, 0.56), parent=body, segs=20)
        add_part('sphere', 'breast', m_belly, (0, -0.20, -0.02), (0.42, 0.26, 0.44), parent=body, segs=16)
        for k in (-1, 0, 1):
            add_part('cone', f'tail_f_{k}', m_acc, (k * 0.10, 0.42, 0.06), (0.12, 0.06, 0.36), (1.1, k * 0.25, 0), parent=body)
        head_loc = (0, -0.18, 0.94)
        head_scale = (0.46, 0.46, 0.44)
        arm_z, arm_x = 0.58, 0.36
        leg_z, leg_x = 0.26, 0.15
    elif plan == 'slug':
        body.location = (0, 0, 0.26)
        add_part('sphere', 'slug_base', m_body, (0, 0.08, -0.05), (0.74, 1.04, 0.46), parent=body, segs=20)
        add_part('sphere', 'slug_hump', m_shade, (0, 0.18, 0.12), (0.60, 0.68, 0.44), parent=body, segs=16)
        head_loc = (0, -0.22, 0.52)
        head_scale = (0.48, 0.44, 0.38)
        arm_z, arm_x = 0.34, 0.34
    elif plan == 'fish':
        body.location = (0, 0, 0.46)
        add_part('sphere', 'fish_body', m_body, (0, 0.06, 0), (0.48, 1.14, 0.64), parent=body, segs=20)
        add_part('sphere', 'fish_belly', m_belly, (0, -0.04, -0.16), (0.38, 0.86, 0.32), parent=body, segs=16)
        add_part('cone', 'dorsal_fin', m_acc, (0, 0.10, 0.40), (0.10, 0.38, 0.38), (-0.42, 0, 0), parent=body)
        for sx in (-1, 1):
            add_part('cone', f'fluke_{sx}', m_acc2, (0, 0.68, sx * 0.14), (0.10, 0.36, 0.38), (1.4 + sx * 0.42, 0, 0), parent=body)
            add_part('cube', f'pect_{sx}', m_acc, (sx * 0.32, -0.06, -0.06), (0.34, 0.18, 0.05), (0.2, sx * -0.35, sx * 0.25), parent=body)
        head_loc = (0, -0.36, 0.52)
        head_scale = (0.44, 0.44, 0.44)
    elif plan == 'shell':
        body.location = (0, 0, 0.42)
        add_part('sphere', 'shell_main', m_acc, (0, 0.18, 0.12), (0.82, 0.84, 0.78), parent=body, segs=20)
        add_part('torus', 'shell_spiral', m_acc2, (0, 0.22, 0.14), (0.72, 0.72, 0.66), (0, math.pi / 2, 0), parent=body)
        add_part('sphere', 'shell_body', m_body, (0, -0.22, -0.08), (0.52, 0.50, 0.46), parent=body, segs=16)
        head_loc = (0, -0.34, 0.58)
        head_scale = (0.44, 0.46, 0.40)
    elif plan == 'stalk':
        body.location = (0, 0, 0.42)
        add_part('cyl', 'stem', m_shade, (0, 0, -0.16), (0.26, 0.26, 0.56), parent=body)
        add_part('sphere', 'bulb', m_body, (0, 0, 0.18), (0.62, 0.62, 0.54), parent=body, segs=20)
        head_loc = (0, -0.05, 0.74)
        head_scale = (0.54, 0.52, 0.48)
    elif plan == 'insect':
        body.location = (0, 0, 0.58)
        add_part('sphere', 'abdomen', m_shade, (0, 0.28, -0.10), (0.58, 0.72, 0.54), parent=body, segs=18)
        add_part('sphere', 'thorax', m_body, (0, -0.04, 0.12), (0.58, 0.52, 0.64), parent=body, segs=18)
        for sx in (-1, 1):
            add_part('cyl', f'mid_arm_{sx}', m_acc, (sx * 0.34, -0.08, -0.04), (0.10, 0.10, 0.36), (0.4, sx * 0.9, 0), parent=body)
        head_loc = (0, -0.16, 1.06)
        head_scale = (0.52, 0.56, 0.46)
        arm_z, arm_x = 0.78, 0.36
        leg_z, leg_x = 0.28, 0.20
    else:  # biped
        body.location = (0, 0, 0.50)
        add_part('sphere', 'torso', m_body, (0, 0, 0), (0.64, 0.58, 0.68), parent=body, segs=20)
        if 'belly' in marks:
            add_part('sphere', 'belly', m_belly, (0, -0.22, -0.04), (0.42, 0.22, 0.50), parent=body, segs=16)
        head_loc = (0, -0.08, 0.98)
        head_scale = (0.54, 0.56, 0.50)
        arm_z, arm_x = 0.64, 0.35
        leg_z, leg_x = 0.22, 0.17

    # ---- Body Markings & Extras ----
    if 'stripes' in marks:
        for sz_off in (-0.12, 0.04, 0.18):
            add_part('torus', f'stripe_{sz_off:.2f}', m_acc2, (0, 0.02, sz_off), (0.62, 0.56, 0.16), parent=body)
    if 'spots' in marks:
        for sx, sy, sz_o in ((-0.20, -0.18, 0.10), (0.22, -0.14, -0.05), (0.0, 0.24, 0.14)):
            add_part('sphere', f'spot_{sx}_{sz_o}', m_acc2, (sx, sy, sz_o), (0.15, 0.15, 0.15), parent=body)
    if 'swirl' in marks or any(a.get('kind') == 'swirl' for a in addons):
        add_part('torus', 'belly_swirl', m_white, (0, -0.34, 0.0), (0.30, 0.30, 0.08), (math.pi / 2, 0, 0), parent=body)
    if 'star' in marks:
        add_part('sphere', 'chest_star', m_gold, (0, -0.30, 0.06), (0.16, 0.08, 0.16), parent=body)
    if 'ribs' in extras:
        for rz in (-0.10, 0.04, 0.18):
            add_part('torus', f'rib_{rz:.2f}', m_white, (0, -0.06, rz), (0.62, 0.48, 0.14), parent=body)
    if 'chestMissile' in extras:
        for sx in (-0.12, 0.12):
            add_part('cyl', f'missile_{sx}', m_acc, (sx, -0.32, 0.14), (0.11, 0.11, 0.18), (math.pi / 2, 0, 0), parent=body)

    # ---- Body/Back Addons (All Signature Parts!) ----
    for ad in addons:
        k = ad.get('kind')
        mc = get_mat(f'ad_{k}', ad.get('color', col['accent']))
        mc2 = get_mat(f'ad2_{k}', ad.get('color2', col['accent2']))
        if k == 'bulb':
            add_part('sphere', 'back_bulb', mc, (0, 0.18, 0.28), (0.56, 0.56, 0.50), parent=body, segs=16)
            add_part('cone', 'back_bulb_tip', mc2, (0, 0.18, 0.52), (0.28, 0.28, 0.22), parent=body)
        elif k == 'bud':
            add_part('sphere', 'back_bud_base', mc2, (0, 0.18, 0.28), (0.56, 0.56, 0.24), parent=body, segs=16)
            add_part('cone', 'back_bud', mc, (0, 0.18, 0.48), (0.36, 0.36, 0.38), parent=body)
        elif k == 'bloom':
            add_part('cyl', 'bloom_stem', get_mat('bloom_st', '#15803d'), (0, 0.16, 0.30), (0.34, 0.34, 0.26), parent=body)
            for p_i in range(6):
                ang = p_i * math.pi / 3
                add_part('sphere', f'bloom_petal_{p_i}', mc, (math.cos(ang) * 0.32, 0.16 + math.sin(ang) * 0.32, 0.44), (0.36, 0.36, 0.12), parent=body)
            add_part('sphere', 'bloom_center', mc2, (0, 0.16, 0.48), (0.26, 0.26, 0.20), parent=body)
        elif k == 'backShell':
            add_part('sphere', 'back_shell', mc, (0, 0.24, 0.04), (0.68, 0.48, 0.72), parent=body, segs=18)
            add_part('torus', 'back_shell_rim', mc2, (0, 0.14, 0.04), (0.68, 0.68, 0.16), (math.pi / 2, 0, 0), parent=body)
        elif k == 'cannons':
            for sx in (-1, 1):
                add_part('cyl', f'cannon_{sx}', m_metal, (sx * 0.28, 0.16, 0.36), (0.15, 0.15, 0.46), (-0.75, 0, 0), parent=body)
                add_part('torus', f'cannon_rim_{sx}', m_ink, (sx * 0.28, 0.01, 0.52), (0.16, 0.16, 0.06), (0.8, 0, 0), parent=body)
        elif k == 'backSpikes':
            for s_i in range(3):
                add_part('cone', f'bspike_{s_i}', mc, (0, 0.28, -0.14 + s_i * 0.20), (0.14, 0.14, 0.32), (1.05, 0, 0), parent=body)
        elif k == 'flameMane':
            for f_i in range(5):
                ang = (f_i - 2) * 0.32
                add_part('cone', f'fmane_{f_i}', mc if f_i % 2 == 0 else mc2, (math.sin(ang) * 0.18, 0.22 + abs(f_i - 2) * 0.06, 0.28 + (2 - abs(f_i - 2)) * 0.08), (0.20, 0.20, 0.44), (0.6, ang, 0), parent=body)
        elif k == 'mushrooms':
            for sx in (-1, 1):
                add_part('cyl', f'mush_s_{sx}', m_white, (sx * 0.24, 0.12, 0.26), (0.09, 0.09, 0.22), parent=body)
                add_part('sphere', f'mush_c_{sx}', mc, (sx * 0.24, 0.12, 0.38), (0.28, 0.28, 0.16), parent=body)
        elif k == 'hood':
            add_part('sphere', 'cobra_hood', mc, (0, 0.06, 0.28), (0.88, 0.18, 0.52), parent=body)
        elif k == 'foxTails':
            cnt = min(9, int(ad.get('n', 5)))
            for t_i in range(cnt):
                ang = (t_i - (cnt - 1) / 2.0) * 0.28
                add_part('cone', f'ftail_{t_i}', mc, (math.sin(ang) * 0.36, 0.42, 0.12 + math.cos(ang) * 0.18), (0.16, 0.16, 0.56), (0.7, ang, 0), parent=body)
        elif k == 'butterflyWings':
            for sx in (-1, 1):
                add_part('sphere', f'bfw_u_{sx}', mc, (sx * 0.46, 0.22, 0.24), (0.58, 0.06, 0.42), (0.1, sx * -0.25, 0), parent=body)
                add_part('sphere', f'bfw_l_{sx}', mc2, (sx * 0.36, 0.22, -0.02), (0.40, 0.06, 0.32), (0.1, sx * -0.2, 0), parent=body)
        elif k == 'insectWings':
            for sx in (-1, 1):
                add_part('sphere', f'inw_{sx}', mc, (sx * 0.44, 0.22, 0.22), (0.54, 0.04, 0.24), (0.15, sx * -0.35, 0), parent=body)
        elif k == 'angelWings':
            for row_z, span in ((0.24, 0.68), (0.04, 0.56), (-0.12, 0.44)):
                for sx in (-1, 1):
                    add_part('cube', f'awing_{row_z}_{sx}', mc, (sx * (0.28 + span * 0.45), 0.22, row_z), (span, 0.06, 0.18), (0.1, sx * -0.25, sx * 0.22), parent=body)
        elif k == 'batWings2':
            for sx in (-1, 1):
                add_part('cube', f'iwing_{sx}', mc, (sx * 0.48, 0.26, 0.20), (0.58, 0.04, 0.24), (0.2, sx * -0.35, sx * 0.3), parent=body)
        elif k == 'fourArms':
            for sx in (-1, 1):
                add_part('cyl', f'farm_{sx}', m_body, (sx * 0.36, -0.04, 0.16), (0.13, 0.13, 0.42), (0.3, sx * 1.4, 0), parent=body)
        elif k == 'leafArms':
            for sx in (-1, 1):
                add_part('sphere', f'larm_{sx}', mc, (sx * 0.36, -0.06, 0.06), (0.38, 0.08, 0.22), (0.2, sx * -0.4, 0), parent=body)
        elif k == 'heart':
            add_part('sphere', 'heart_l', mc, (-0.06, -0.29, 0.10), (0.16, 0.10, 0.16), parent=body)
            add_part('sphere', 'heart_r', mc, (0.06, -0.29, 0.10), (0.16, 0.10, 0.16), parent=body)
            add_part('cone', 'heart_b', mc, (0, -0.29, 0.01), (0.20, 0.10, 0.20), (math.pi, 0, 0), parent=body)
        elif k == 'belt':
            add_part('torus', 'belt', mc, (0, 0, -0.14), (0.64, 0.56, 0.20), parent=body)
        elif k == 'tubes':
            for sx in (-0.18, 0.18):
                add_part('torus', f'tube_{sx}', mc, (sx, -0.18, 0.18), (0.22, 0.22, 0.22), (0, math.pi / 2, 0), parent=body)
        elif k == 'skirt':
            add_part('cone', 'skirt', mc, (0, 0, -0.24), (0.72, 0.66, 0.34), parent=body)
        elif k == 'gems':
            add_part('sphere', 'gem_c', mc, (0, -0.32, 0.08), (0.14, 0.10, 0.18), parent=body)
        elif k == 'plates' or k == 'rocks':
            for rx, ry, rz in ((-0.26, 0.18, 0.10), (0.26, 0.18, 0.06), (0.0, 0.28, 0.18)):
                add_part('cube', f'rock_{rx}_{rz}', mc, (rx, ry, rz), (0.22, 0.18, 0.20), (0.2, 0.3, 0.1), parent=body)

    # Gen1b Body Parts
    if 'backShell' in gen1b:
        add_part('sphere', 'g1b_shell', m_acc, (0, 0.24, 0.04), (0.66, 0.46, 0.70), parent=body)
    if 'pouchEgg' in gen1b:
        add_part('sphere', 'pouch', m_belly, (0, -0.30, -0.12), (0.34, 0.20, 0.24), parent=body)
        add_part('sphere', 'pouch_egg', m_white, (0, -0.34, -0.02), (0.18, 0.16, 0.22), parent=body)
    if 'gem' in gen1b or 'pearl' in gen1b:
        add_part('sphere', 'chest_gem', m_acc, (0, -0.30, 0.06), (0.18, 0.14, 0.18), parent=body)
    if 'star5' in gen1b or 'star10' in gen1b:
        pts = 10 if 'star10' in gen1b else 5
        for p_i in range(pts):
            ang = p_i * 2 * math.pi / pts
            add_part('cone', f'star_pt_{p_i}', m_body, (math.cos(ang) * 0.34, 0, math.sin(ang) * 0.34), (0.18, 0.14, 0.44), (0, math.pi / 2 - ang, 0), parent=body)
    if 'ruff' in gen1b or 'spikeRuff' in gen1b:
        add_part('torus', 'ruff', m_belly, (0, 0, 0.28), (0.62, 0.62, 0.22), parent=body)
    if 'magnets' in gen1b:
        for sx in (-1, 1):
            add_part('torus', f'mag_{sx}', m_metal, (sx * 0.44, 0, 0.04), (0.28, 0.28, 0.12), (0, math.pi / 2, 0), parent=body)
    if 'vines' in gen1b:
        for sx in (-1, 1):
            add_part('cyl', f'vine_{sx}', get_mat('vine_g', '#16a34a'), (sx * 0.36, 0.12, 0.16), (0.07, 0.07, 0.62), (0.6, sx * -0.5, 0), parent=body)

    # ---- 2. TAIL & WINGS ----
    if tail != 'none':
        if tail == 'long':
            for k in range(4):
                add_part('sphere', f'tail_{k}', m_body, (0, 0.28 + k * 0.18, -0.16 + k * 0.04), (0.24 - k * 0.04, 0.26, 0.22 - k * 0.03), parent=body)
        elif tail in ('lightning', 'lightningCurl'):
            add_part('cube', 'tail_z0', m_acc if tail == 'lightningCurl' else m_body, (0, 0.32, -0.02), (0.07, 0.24, 0.14), (0.5, 0, 0), parent=body)
            add_part('cube', 'tail_z1', m_body, (0, 0.46, 0.16), (0.07, 0.28, 0.16), (-0.4, 0, 0), parent=body)
            add_part('cube', 'tail_z2', m_body, (0, 0.56, 0.34), (0.07, 0.22, 0.28), (0.45, 0, 0), parent=body)
        elif tail == 'flame':
            add_part('cyl', 'tail_st', m_body, (0, 0.34, -0.06), (0.12, 0.12, 0.36), (1.1, 0, 0), parent=body)
            add_part('cone', 'tail_fl', m_acc, (0, 0.52, 0.10), (0.24, 0.24, 0.38), (0.3, 0, 0), parent=body)
        elif tail == 'spiky':
            for k in range(3):
                add_part('cone', f'spkt_{k}', m_acc, ((k - 1) * 0.12, 0.42, 0.02 + abs(k - 1) * 0.04), (0.14, 0.14, 0.36), (0.9, (k - 1) * 0.3, 0), parent=body)
        elif tail in ('club', 'ball'):
            add_part('cyl', 'tail_s', m_body, (0, 0.32, -0.08), (0.09, 0.09, 0.30), (1.1, 0, 0), parent=body)
            add_part('sphere', 'tail_end', m_acc, (0, 0.48, -0.02), (0.22, 0.22, 0.22), parent=body)
        elif tail == 'curl':
            add_part('torus', 'tail_c', m_body, (0, 0.38, 0.02), (0.30, 0.30, 0.22), (0, math.pi / 2, 0), parent=body)
        else:
            add_part('sphere', 'tail_stub', m_body, (0, 0.30, -0.10), (0.20, 0.22, 0.18), parent=body)

    if wings != 'none':
        w_mat = m_acc if wings == 'feather' else (m_acc2 if plan == 'chao' else m_shade)
        w_span = 0.34 if wings == 'small' else 0.66
        for sx in (-1, 1):
            add_part('cube', f'wing_{sx}', w_mat, (sx * (0.26 + w_span * 0.42), 0.20, 0.14), (w_span, 0.06, 0.30), (0.15, sx * -0.3, sx * 0.28), parent=body)
            if wings == 'bat':
                add_part('cone', f'wing_tip_{sx}', m_acc, (sx * (0.30 + w_span * 0.72), 0.22, 0.26), (0.14, 0.06, 0.28), (0, sx * -0.7, 0), parent=body)

    # ---- 3. HEAD (NAMED LITERALLY 'head' FOR glbRig HATS & GAZE) ----
    head = add_empty('head', head_loc, root)

    def build_single_head(parent_node, scale_mult=1.0, suffix=''):
        hs = tuple(v * scale_mult for v in head_scale)
        if plan != 'round':
            add_part('sphere', f'cranium{suffix}', m_body, (0, 0, 0), hs, parent=parent_node, segs=20)

        if plan == 'chao':
            add_part('cone', f'chao_tip{suffix}', m_body, (0, 0.02, hs[2] * 0.56), (0.22, 0.22, 0.30), (0.25, 0, 0), parent=parent_node)
            add_part('sphere', f'chao_tip_dot{suffix}', m_gold, (0, 0.06, hs[2] * 0.70), (0.14, 0.14, 0.14), parent=parent_node)
            add_part('sphere', f'chao_halo{suffix}', m_gold, (0, 0.02, hs[2] * 1.12), (0.22, 0.22, 0.22), parent=parent_node)

        if 'dinoSnout' in extras or plan in ('biped', 'quad', 'serpent'):
            if plan != 'chao':
                add_part('sphere', f'snout{suffix}', m_body, (0, -hs[1] * 0.50, -hs[2] * 0.10), (hs[0] * 0.60, hs[1] * 0.62, hs[2] * 0.44), parent=parent_node, segs=16)
        if plan == 'serpent' and serp.get('jaw'):
            add_part('cube', f'jaw_plate{suffix}', m_metal, (0, -hs[1] * 0.56, -hs[2] * 0.34), (hs[0] * 0.64, hs[1] * 0.66, hs[2] * 0.24), (0.12, 0, 0), parent=parent_node)
            for sx in (-1, 1):
                add_part('cone', f'jaw_fang_{sx}{suffix}', m_white, (sx * hs[0] * 0.22, -hs[1] * 0.78, -hs[2] * 0.14), (0.06, 0.06, 0.18), (0.15, 0, 0), parent=parent_node)
        if 'beak' in extras or plan == 'bird' or any(a.get('kind') in ('beak', 'longBeak', 'bill') for a in addons) or 'beak' in gen1b:
            b_len = hs[1] * (0.78 if any(a.get('kind') == 'longBeak' for a in addons) else 0.48)
            add_part('cone', f'beak{suffix}', m_acc, (0, -hs[1] * 0.66, -hs[2] * 0.06), (hs[0] * 0.30, hs[0] * 0.26, b_len), (-math.pi / 2, 0, 0), parent=parent_node)
        if 'drill' in extras:
            add_part('cone', f'drill{suffix}', m_metal, (0, -hs[1] * 0.85, -hs[2] * 0.04), (hs[0] * 0.34, hs[0] * 0.34, hs[1] * 0.85), (-math.pi / 2, 0, 0), parent=parent_node)
        if 'skullHelmet' in extras:
            add_part('sphere', f'helmet_shell{suffix}', m_acc, (0, -0.02, hs[2] * 0.14), (hs[0] * 1.12, hs[1] * 1.16, hs[2] * 0.86), parent=parent_node, segs=16)
            add_part('cone', f'horn_nose{suffix}', m_white, (0, -hs[1] * 0.72, hs[2] * 0.18), (0.10, 0.10, 0.30), (-0.7, 0, 0), parent=parent_node)
            for sx in (-1, 1):
                add_part('cone', f'horn_side_{sx}{suffix}', m_white, (sx * hs[0] * 0.55, -0.02, hs[2] * 0.42), (0.12, 0.12, 0.38), (0.2, sx * -0.55, 0), parent=parent_node)
        if 'tusks' in extras:
            for sx in (-1, 1):
                add_part('cone', f'tusk_{sx}{suffix}', m_white, (sx * hs[0] * 0.38, -hs[1] * 0.58, -hs[2] * 0.18), (0.09, 0.09, 0.34), (-0.9, sx * -0.25, 0), parent=parent_node)
        if 'pincers' in extras or 'pincers' in gen1b:
            for sx in (-1, 1):
                add_part('cone', f'pincer_{sx}{suffix}', m_white, (sx * hs[0] * 0.34, -hs[1] * 0.62, hs[2] * 0.24), (0.12, 0.12, 0.44), (-1.2, sx * 0.35, 0), parent=parent_node)
        if 'mane' in extras or any(a.get('kind') == 'mane' for a in addons):
            add_part('torus', f'mane{suffix}', m_acc, (0, 0.06, 0.0), (hs[0] * 1.48, hs[2] * 1.48, 0.46), (math.pi / 2, 0, 0), parent=parent_node)
        if 'propeller' in extras:
            add_part('cube', f'prop{suffix}', m_metal, (0, 0, hs[2] * 0.68), (0.64, 0.10, 0.05), parent=parent_node)
        if 'skull' in gen1b:
            add_part('sphere', f'skull_mask{suffix}', m_white, (0, -0.06, hs[2] * 0.12), (hs[0] * 1.04, hs[1] * 1.04, hs[2] * 0.90), parent=parent_node)

        for ad in addons:
            ak = ad.get('kind')
            mc = get_mat(f'had_{ak}', ad.get('color', col['accent']))
            mc2 = get_mat(f'had2_{ak}', ad.get('color2', col['accent2']))
            if ak == 'bucketHat':
                add_part('cyl', f'hat_top{suffix}', mc, (0, 0, hs[2] * 0.52), (hs[0] * 0.9, hs[1] * 0.9, 0.26), parent=parent_node)
                add_part('cyl', f'hat_brim{suffix}', mc2, (0, 0, hs[2] * 0.38), (hs[0] * 1.25, hs[1] * 1.25, 0.06), parent=parent_node)
            elif ak == 'cap':
                add_part('sphere', f'cap_top{suffix}', mc, (0, 0, hs[2] * 0.38), (hs[0] * 0.96, hs[1] * 0.96, 0.24), parent=parent_node)
            elif ak == 'coin':
                add_part('cyl', f'coin{suffix}', m_gold, (0, -hs[1] * 0.44, hs[2] * 0.38), (0.14, 0.14, 0.04), (math.pi / 2, 0, 0), parent=parent_node)
            elif ak == 'crown':
                add_part('torus', f'crown{suffix}', m_gold, (0, 0, hs[2] * 0.46), (hs[0] * 0.72, hs[1] * 0.72, 0.12), parent=parent_node)
            elif ak == 'leafTuft':
                for lk in (-1, 0, 1):
                    add_part('cone', f'ltuft_{lk}{suffix}', mc, (lk * 0.10, 0, hs[2] * 0.58), (0.14, 0.06, 0.30), (0, lk * 0.4, 0), parent=parent_node)
            elif ak == 'bigFlower' or ak == 'flowers':
                for pk in range(5):
                    ang = pk * 2 * math.pi / 5
                    add_part('sphere', f'bfp_{pk}{suffix}', mc, (math.cos(ang) * 0.18, math.sin(ang) * 0.18, hs[2] * 0.56), (0.18, 0.18, 0.08), parent=parent_node)
                add_part('sphere', f'bfc{suffix}', mc2, (0, 0, hs[2] * 0.60), (0.12, 0.12, 0.09), parent=parent_node)
            elif ak == 'antennae':
                for sx in (-1, 1):
                    add_part('cyl', f'hant_{sx}{suffix}', mc, (sx * 0.12, -0.02, hs[2] * 0.64), (0.04, 0.04, 0.32), (0, sx * -0.35, 0), parent=parent_node)
            elif ak == 'gape':
                add_part('sphere', f'gape{suffix}', mc, (0, -hs[1] * 0.48, -hs[2] * 0.18), (hs[0] * 0.48, 0.18, hs[2] * 0.34), parent=parent_node)
            elif ak == 'fangs':
                for sx in (-1, 1):
                    add_part('cone', f'fang_{sx}{suffix}', m_white, (sx * hs[0] * 0.20, -hs[1] * 0.62, -hs[2] * 0.22), (0.06, 0.06, 0.16), (math.pi, 0, 0), parent=parent_node)
            elif ak == 'whiskers' or ak == 'moustache':
                for sx in (-1, 1):
                    add_part('cyl', f'whisk_{sx}{suffix}', mc, (sx * hs[0] * 0.44, -hs[1] * 0.46, -hs[2] * 0.08), (0.03, 0.03, 0.34), (0, sx * 1.4, 0), parent=parent_node)
            elif ak == 'nose':
                add_part('sphere', f'nose{suffix}', mc, (0, -hs[1] * 0.64, -hs[2] * 0.02), (0.14, 0.12, 0.12), parent=parent_node)
            elif ak == 'plume':
                add_part('cone', f'plume{suffix}', mc, (0, 0.04, hs[2] * 0.62), (0.18, 0.26, 0.34), (0.35, 0, 0), parent=parent_node)

        # Eyes + v4 flush recess + specular catchlights + cute blush!
        ey = -hs[1] * 0.40 if plan != 'round' else -0.245
        ez = hs[2] * 0.10
        if 'shades' in extras:
            add_part('cube', f'shades{suffix}', m_ink, (0, ey - 0.035, ez), (hs[0] * 0.88, 0.08, 0.16), parent=parent_node)
        elif 'monoEye' in extras or 'cyclops' in gen1b:
            add_part('sphere', f'mono_w{suffix}', m_white, (0, ey, ez), (0.20, 0.09, 0.20), parent=parent_node)
            add_part('sphere', f'mono_p{suffix}', m_eye, (0, ey - 0.03, ez), (0.10, 0.06, 0.10), parent=parent_node)
            add_part('sphere', f'mono_gl{suffix}', m_glint, (0.03, ey - 0.05, ez + 0.03), (0.04, 0.025, 0.04), parent=parent_node)
        elif eyes == 'stalk':
            for sx in (-1, 1):
                add_part('cyl', f'stalk_{sx}{suffix}', m_body, (sx * 0.16, ey * 0.5, hs[2] * 0.58), (0.07, 0.07, 0.34), (0.2, sx * -0.2, 0), parent=parent_node)
                add_part('sphere', f'stalk_eye_{sx}{suffix}', m_white, (sx * 0.20, ey * 0.6, hs[2] * 0.78), (0.16, 0.16, 0.16), parent=parent_node)
                add_part('sphere', f'stalk_p_{sx}{suffix}', m_eye, (sx * 0.20, ey * 0.6 - 0.07, hs[2] * 0.78), (0.07, 0.07, 0.07), parent=parent_node)
        else:
            e_sz = 0.18 if eyes in ('big', 'cute') else (0.14 if eyes == 'angry' else 0.11)
            for sx in (-1, 1):
                ex_x = sx * hs[0] * 0.28
                add_part('sphere', f'eye_w_{sx}{suffix}', m_white, (ex_x, ey, ez), (e_sz, e_sz * 0.42, e_sz * 1.04), parent=parent_node)
                add_part('sphere', f'eye_p_{sx}{suffix}', m_iris if sp.get('irisColor') else m_eye, (ex_x, ey - e_sz * 0.16, ez), (e_sz * 0.56, e_sz * 0.34, e_sz * 0.62), parent=parent_node)
                # v4 flush crisp specular catchlight!
                add_part('sphere', f'eye_gl_{sx}{suffix}', m_glint, (ex_x + sx * 0.018, ey - e_sz * 0.24, ez + e_sz * 0.16), (e_sz * 0.22, e_sz * 0.14, e_sz * 0.22), parent=parent_node)
                if eyes == 'angry':
                    add_part('cube', f'brow_{sx}{suffix}', m_shade, (ex_x, ey - 0.02, ez + e_sz * 0.50), (e_sz * 1.10, 0.055, 0.045), (0, sx * 0.30, 0), parent=parent_node)
                if 'cheeks' in marks or eyes == 'cute':
                    add_part('sphere', f'cheek_{sx}{suffix}', m_blush, (sx * hs[0] * 0.38, ey - 0.005, ez - e_sz * 0.50), (0.085, 0.04, 0.055), parent=parent_node)

        # Ears & Crests
        if ears in ('tallPointed', 'catTips', 'horns', 'prongs'):
            h_len = 0.48 if ears == 'tallPointed' else 0.38
            for sx in (-1, 1):
                add_part('cone', f'ear_{sx}{suffix}', m_acc if ears in ('horns', 'prongs') else m_body, (sx * hs[0] * 0.42, 0.02, hs[2] * 0.50), (0.14, 0.13, h_len), (0.14, sx * -0.35, 0), parent=parent_node)
        elif ears in ('round', 'roundBig', 'stubs'):
            r_sz = 0.28 if ears == 'roundBig' else 0.18
            for sx in (-1, 1):
                add_part('sphere', f'ear_{sx}{suffix}', m_body, (sx * hs[0] * 0.48, 0.0, hs[2] * 0.40), (r_sz, r_sz * 0.68, r_sz), parent=parent_node)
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
                add_part('cone', f'crest_fl_{k}{suffix}', m_glow_acc, ((k - 1) * 0.12, 0.04, hs[2] * 0.56), (0.16, 0.16, 0.38), (0.2, (k - 1) * -0.25, 0), parent=parent_node)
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
        elif crest in ('dome', 'hair', 'forelock', 'bow', 'shellTop'):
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
            if 'scythes' in gen1b:
                add_part('cone', f'scythe_{side}', m_metal, (side * (a_len * 0.64), -0.18, -0.18), (0.10, 0.24, 0.44), (-0.8, side * 0.3, 0), parent=node)
            elif 'bigPincer' in gen1b:
                add_part('sphere', f'bpincer_{side}', m_acc, (side * (a_len * 0.68), -0.16, -0.18), (0.26, 0.34, 0.22), parent=node)
        if 'staff' in gen1b:
            add_part('cyl', 'staff', m_acc, (0.28, -0.14, 0.10), (0.06, 0.06, 1.35), parent=armL)
        if 'mic' in gen1b:
            add_part('cyl', 'mic_h', m_ink, (0.24, -0.18, -0.04), (0.05, 0.05, 0.24), (0.5, 0, 0), parent=armL)
            add_part('sphere', 'mic_top', m_metal, (0.24, -0.24, 0.07), (0.12, 0.12, 0.12), parent=armL)
        if 'bone' in gen1b:
            add_part('cyl', 'bone_club', m_white, (0.28, -0.20, -0.04), (0.08, 0.08, 0.46), (0.5, 0, 0), parent=armL)
    elif plan == 'quad':
        stance = quad.get('stance', 'dog')
        f_len = 0.28 if stance == 'toad' else (max(0.38, min(0.68, float(quad.get('legLen', 0.72)) * 0.52)) if stance == 'horse' else 0.40)
        for side, node in ((1, armL), (-1, armR)):
            add_part('cyl', f'fleg_{side}', m_body, (0, 0, -f_len * 0.4), (0.14, 0.14, f_len), parent=node)
            add_part('sphere', f'fpaw_{side}', m_ink if stance == 'horse' else m_acc, (0, -0.05, -f_len * 0.85), (0.16, 0.20, 0.10), parent=node)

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


def add_animations(nodes, plan='biped'):
    """Creates 6 embedded glTF animation clips: idle, walk, happy, sleep, attack, swim."""
    rest = {k: (n.location.copy(), n.rotation_euler.copy()) for k, n in nodes.items()}
    is_quad = (plan == 'quad')
    clips = [
        ('idle', 24, lambda f: {
            'body': ((0, 0, 0.032 * math.sin(2 * math.pi * f / 24)), (0.02 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'head': ((0, 0, 0.038 * math.sin(2 * math.pi * f / 24)), (0.06 * math.sin(2 * math.pi * f / 24), 0, 0.03 * math.sin(2 * math.pi * f / 24))),
            'armL': ((0, 0, 0), (0, 0.11 * math.sin(2 * math.pi * f / 24), 0)),
            'armR': ((0, 0, 0), (0, -0.11 * math.sin(2 * math.pi * f / 24), 0)),
        }),
        ('walk', 24, lambda f: {
            'body': ((0, 0, abs(0.065 * math.sin(2 * math.pi * f / 24))), (0.08, 0, 0.10 * math.sin(2 * math.pi * f / 24))),
            'head': ((0, 0, abs(0.04 * math.sin(2 * math.pi * f / 24))), (-0.04, 0, -0.05 * math.sin(2 * math.pi * f / 24))),
            'armL': ((0, 0, 0), (0.52 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'armR': ((0, 0, 0), (-0.52 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'legL': ((0, 0, 0), (-0.58 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'legR': ((0, 0, 0), (0.58 * math.sin(2 * math.pi * f / 24), 0, 0)),
        }),
        ('happy', 16, lambda f: {
            'body': ((0, 0, max(0.0, 0.22 * math.sin(math.pi * f / 8))), (-0.08 * math.sin(math.pi * f / 8) if is_quad else -0.05 * math.sin(math.pi * f / 8), 0, 0)),
            'head': ((0, 0, max(0.0, 0.24 * math.sin(math.pi * f / 8))), (-0.14, 0, 0.18 * math.sin(2 * math.pi * f / 16))),
            'armL': ((0, 0, 0), (-0.36 - 0.14 * math.sin(math.pi * f / 8), 0, 0) if is_quad else (0, -0.78 - 0.18 * math.sin(math.pi * f / 8), 0)),
            'armR': ((0, 0, 0), (-0.36 - 0.14 * math.sin(math.pi * f / 8), 0, 0) if is_quad else (0, 0.78 + 0.18 * math.sin(math.pi * f / 8), 0)),
        }),
        ('sleep', 24, lambda f: {
            'body': ((0, 0, -0.08 + 0.028 * math.sin(2 * math.pi * f / 24)), (0.30, 0, 0)),
            'head': ((0, -0.04, -0.10 + 0.02 * math.sin(2 * math.pi * f / 24)), (0.40, 0, 0.12)),
        }),
        ('attack', 16, lambda f: {
            'body': ((0, -0.14 * math.sin(2 * math.pi * f / 16), 0.04 * abs(math.sin(math.pi * f / 8))), (-0.24 * math.sin(2 * math.pi * f / 16), 0, 0)),
            'head': ((0, -0.18 * math.sin(2 * math.pi * f / 16), 0.05), (0.18 * math.sin(2 * math.pi * f / 16), 0, 0)),
            'armL': ((0, 0, 0), (-0.85 * math.sin(2 * math.pi * f / 16), -0.30, 0)),
            'armR': ((0, 0, 0), (0.65 * math.sin(2 * math.pi * f / 16), 0.25, 0)),
            'legL': ((0, 0, 0), (0.30 * math.sin(2 * math.pi * f / 16), 0, 0)),
            'legR': ((0, 0, 0), (-0.30 * math.sin(2 * math.pi * f / 16), 0, 0)),
        }),
        ('swim', 24, lambda f: {
            'body': ((0, 0, 0.06 + 0.05 * math.sin(2 * math.pi * f / 24)), (0.42, 0, 0.08 * math.sin(2 * math.pi * f / 24))),
            'head': ((0, -0.04, 0.08 + 0.04 * math.sin(2 * math.pi * f / 24)), (-0.22, 0, 0)),
            'armL': ((0, 0, 0), (0.35, -0.65 * math.sin(2 * math.pi * f / 24), 0.25)),
            'armR': ((0, 0, 0), (0.35, 0.65 * math.sin(2 * math.pi * f / 24), -0.25)),
            'legL': ((0, 0, 0), (-0.62 * math.sin(2 * math.pi * f / 24), 0, 0)),
            'legR': ((0, 0, 0), (0.62 * math.sin(2 * math.pi * f / 24), 0, 0)),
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
        ('happy', 0, (
            {'body': ((0, 0, 0.14), (-0.10, 0, 0)), 'head': ((0, 0, 0.16), (-0.14, 0, 0.08)), 'armL': ((0, 0, 0), (-0.36, 0, 0)), 'armR': ((0, 0, 0), (-0.36, 0, 0))}
            if sp.get('plan') == 'quad'
            else {'body': ((0, 0, 0.14), (-0.06, 0, 0)), 'head': ((0, 0, 0.16), (-0.14, 0, 0.10)), 'armL': ((0, 0, 0), (0, -0.95, 0)), 'armR': ((0, 0, 0), (0, 0.95, 0))}
        )),
        ('sleep', 0, {'body': ((0, 0, -0.08), (0.34, 0, 0)), 'head': ((0, -0.06, -0.12), (0.45, 0, 0.12))}),
    ]

    cell = 64
    sheet = np.zeros((cell * len(poses), cell * len(angles), 4), dtype=np.uint8)
    outline_rgb = hex_to_u8(sp['colors'].get('outline', '#2b2440'))
    frames_map = {}

    for r_i, (clip_name, f_idx, pose_dict) in enumerate(poses):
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
            px = np.flipud(px)
            px[:, :, :3] = np.clip(px[:, :, :3] * 1.20, 0.0, 1.0)
            u8 = np.clip(px * 255.0, 0, 255).astype(np.uint8)
            mask = u8[:, :, 3] > 90
            u8[~mask] = 0
            u8[mask, 3] = 255

            padded = np.pad(mask, 1, mode='constant', constant_values=False)
            dilated = padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
            border = dilated & (~mask)
            u8[border, 0] = outline_rgb[0]
            u8[border, 1] = outline_rgb[1]
            u8[border, 2] = outline_rgb[2]
            u8[border, 3] = 255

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

    for k, n in nodes.items():
        n.location, n.rotation_euler = rest[k]
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)

    write_png_rgba(out_png, sheet)
    with open(out_json, 'w', encoding='utf-8') as f:
        json.dump({'image': os.path.basename(out_png), 'cell': [cell, cell], 'frames': frames_map}, f, indent=2)


def main():
    with open(SPEC_PATH, 'r', encoding='utf-8') as f:
        all_specs = json.load(f)
    if WRITE_MANIFESTS_ONLY:
        all_ids = [s['id'] for s in all_specs]
        with open(os.path.join(MODELS_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
            json.dump({'species': all_ids}, f, indent=2)
            f.write('\n')
        with open(os.path.join(SPRITES_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
            json.dump({'species': all_ids}, f, indent=2)
            f.write('\n')
        print(f"Updated manifests with ALL {len(all_ids)} v3 species!", flush=True)
        return
    specs = [s for s in all_specs if s['id'] in ONLY_IDS] if ONLY_IDS else all_specs
    if CHUNK_TOTAL > 1:
        specs = [s for idx, s in enumerate(specs) if idx % CHUNK_TOTAL == CHUNK_IDX]
        print(f"[Chunk {CHUNK_IDX}/{CHUNK_TOTAL}] Processing {len(specs)} species...", flush=True)

    done_ids = []
    for idx, sp in enumerate(specs, 1):
        reset_scene()
        root, nodes = build_creature(sp)
        rest = add_animations(nodes, sp.get('plan', 'biped'))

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

        png_path = os.path.join(SPRITES_DIR, f"{sp['id']}.png")
        json_path = os.path.join(SPRITES_DIR, f"{sp['id']}.json")
        render_spritesheet(sp, root, nodes, rest, png_path, json_path)

        done_ids.append(sp['id'])
        if idx % 25 == 0 or idx == len(specs):
            print(f"[Blender 5.3 v2] Built {idx}/{len(specs)} species (latest: {sp['id']} [{sp['family']}/{sp['plan']}])", flush=True)

    if os.path.exists(TMP_FRAME):
        try:
            os.remove(TMP_FRAME)
        except OSError:
            pass

    if not ONLY_IDS and CHUNK_TOTAL == 1:
        with open(os.path.join(MODELS_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
            json.dump({'species': done_ids}, f, indent=2)
            f.write('\n')
        with open(os.path.join(SPRITES_DIR, 'manifest.json'), 'w', encoding='utf-8') as f:
            json.dump({'species': done_ids}, f, indent=2)
            f.write('\n')
        print(f"Updated manifests with ALL {len(done_ids)} v2 species!", flush=True)


if __name__ == '__main__':
    main()
