import bpy
import sys
import math
from mathutils import Vector

after_glb, before_glb, out_dir = sys.argv[-3:]


def reset_scene(res_x, res_y, samples=64, transparent=False, bg_rgb=(0.082, 0.145, 0.204)):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.resolution_x = res_x
    s.render.resolution_y = res_y
    s.render.resolution_percentage = 100
    s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.world = bpy.data.worlds.new('StudioWorld')
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (*bg_rgb, 1.0)
        bg.inputs[1].default_value = 0.85
    return s


def aim_at(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat('-Z', 'Y').to_euler()


def add_studio_lights(center):
    lights = [
        ((-2.6, -3.8, 4.2), 420, 3.2, (1.0, 0.91, 0.78)),
        ((2.4, -1.5, 2.5), 360, 2.4, (0.64, 0.90, 1.0)),
        ((0.0, 3.6, 2.8), 280, 2.8, (0.58, 0.95, 0.88)),
    ]
    for xyz, energy, size, col in lights:
        bpy.ops.object.light_add(type='AREA', location=center + Vector(xyz))
        lt = bpy.context.object
        lt.data.energy = energy
        lt.data.size = size
        lt.data.color = col
        aim_at(lt, center)


def add_shadow_disc(x, z_rot=0.0, radius=0.46):
    bpy.ops.mesh.primitive_circle_add(vertices=48, radius=radius, fill_type='NGON', location=(x, 0.0, 0.002))
    disc = bpy.context.object
    disc.scale = (1.0, 0.82, 1.0)
    mat = bpy.data.materials.new('ShadowDisc')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf:
        bsdf.inputs['Base Color'].default_value = (0.02, 0.05, 0.08, 1.0)
        bsdf.inputs['Roughness'].default_value = 1.0
    disc.data.materials.append(mat)
    return disc


def import_character(glb_path, x_offset=0.0, yaw_deg=0.0, clear_anim=True):
    s = bpy.context.scene
    before = set(s.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    added = list(set(s.objects) - before)
    roots = [o for o in added if o.parent is None]
    wrapper = bpy.data.objects.new('Placement', None)
    s.collection.objects.link(wrapper)
    for r in roots:
        r.parent = wrapper
    # glTF importer maps glTF (+Z forward, +Y up) -> Blender (-Y forward, +Z up)
    wrapper.location = (x_offset, 0.0, 0.0)
    wrapper.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
    if clear_anim:
        for o in added:
            o.animation_data_clear()
            if o.name.startswith('closedLids'):
                o.scale = (0.001, 0.001, 0.001)
    return wrapper, added


# 1) Turnaround Scene (Frame 1: FRONT + REVERSE side-by-side matching Rimekin II; Frame 2: 3/4 + Side showcase)
s = reset_scene(1600, 900, samples=64, transparent=False, bg_rgb=(0.045, 0.095, 0.145))
s.frame_start = 1
s.frame_end = 2
center = Vector((0.0, 0.0, 0.78))
add_studio_lights(center)
bpy.ops.object.camera_add(location=(0.0, -7.0, 0.86))
cam = bpy.context.object
s.camera = cam
aim_at(cam, Vector((0.0, 0.0, 0.76)))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 3.85

left_wrap, _ = import_character(after_glb, x_offset=-0.98, yaw_deg=0.0, clear_anim=True)
right_wrap, _ = import_character(after_glb, x_offset=0.98, yaw_deg=180.0, clear_anim=True)
add_shadow_disc(-0.98)
add_shadow_disc(0.98)

# Keyframe Frame 1 (Front 0 deg / Reverse 180 deg) and Frame 2 (3/4 Spriglet angle -28 deg / 3/4 Rear 145 deg)
for frame, l_yaw, r_yaw in [(1, 0.0, 180.0), (2, -28.0, 145.0)]:
    s.frame_set(frame)
    left_wrap.rotation_euler = (0.0, 0.0, math.radians(l_yaw))
    right_wrap.rotation_euler = (0.0, 0.0, math.radians(r_yaw))
    left_wrap.keyframe_insert(data_path='rotation_euler', frame=frame)
    right_wrap.keyframe_insert(data_path='rotation_euler', frame=frame)

s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=f'{out_dir}\\briarkit_turnaround.blend', compress=True)

# 2) 6-Clip Motion Proof Scene (Frames 1..6 = peak pose of idle, walk, happy, sleep, attack, swim)
s = reset_scene(640, 640, samples=48, transparent=False, bg_rgb=(0.055, 0.11, 0.165))
s.frame_start = 1
s.frame_end = 6
center = Vector((0.0, 0.0, 0.76))
add_studio_lights(center)
bpy.ops.object.camera_add(location=(1.8, -6.4, 1.05))
cam = bpy.context.object
s.camera = cam
aim_at(cam, center)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.22

wrap, objs = import_character(after_glb, x_offset=0.0, yaw_deg=-18.0, clear_anim=False)
add_shadow_disc(0.0)

# Collect actions by clip name and bake peak pose onto frames 1..6
clip_peaks = [
    ('idle', 0.35),
    ('walk', 0.25),
    ('happy', 0.35),
    ('sleep', 0.50),
    ('attack', 0.48),
    ('swim', 0.30),
]

# Snapshot animated objects' NLA tracks / actions per clip
obj_actions = {}
for o in objs:
    if o.animation_data and o.animation_data.nla_tracks:
        tracks = {}
        for tr in o.animation_data.nla_tracks:
            for st in tr.strips:
                if st.action:
                    tracks[tr.name] = st.action
        obj_actions[o] = tracks

# Evaluate each clip at its peak normalized time and store pose transforms
pose_snapshots = []
for clip_name, norm_t in clip_peaks:
    snap = {}
    for o, tracks in obj_actions.items():
        act = tracks.get(clip_name)
        if not act:
            for k, v in tracks.items():
                if clip_name in k.lower() or clip_name in v.name.lower():
                    act = v
                    break
        if act:
            o.animation_data.action = act
            f_start, f_end = act.frame_range
            eval_f = f_start + norm_t * max(1.0, (f_end - f_start))
            s.frame_set(int(round(eval_f)))
            bpy.context.view_layer.update()
            snap[o] = (o.location.copy(), o.rotation_quaternion.copy(), o.rotation_euler.copy(), o.scale.copy())
    pose_snapshots.append(snap)

for o in objs:
    o.animation_data_clear()

for idx, snap in enumerate(pose_snapshots, start=1):
    s.frame_set(idx)
    for o, (loc, rq, re, sc) in snap.items():
        o.location = loc
        o.rotation_quaternion = rq
        o.rotation_euler = re
        o.scale = sc
        o.keyframe_insert(data_path='location', frame=idx)
        if o.rotation_mode == 'QUATERNION':
            o.keyframe_insert(data_path='rotation_quaternion', frame=idx)
        else:
            o.keyframe_insert(data_path='rotation_euler', frame=idx)
        o.keyframe_insert(data_path='scale', frame=idx)

s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=f'{out_dir}\\briarkit_anims.blend', compress=True)

# 3) Matched-Scale Before vs After Comparison Scene
s = reset_scene(1400, 820, samples=48, transparent=False, bg_rgb=(0.05, 0.10, 0.15))
s.frame_start = 1
s.frame_end = 1
center = Vector((0.0, 0.0, 0.76))
add_studio_lights(center)
bpy.ops.object.camera_add(location=(0.0, -6.8, 0.96))
cam = bpy.context.object
s.camera = cam
aim_at(cam, center)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 3.65

import_character(before_glb, x_offset=-0.95, yaw_deg=-18.0, clear_anim=True)
import_character(after_glb, x_offset=0.95, yaw_deg=-18.0, clear_anim=True)
add_shadow_disc(-0.95)
add_shadow_disc(0.95)

s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=f'{out_dir}\\briarkit_compare.blend', compress=True)

# 4) 25-Frame Full-Color Cycles Sprite Atlas Scene (5 poses x 5 angles = frames 1..25 at 64x64 RGBA)
s = reset_scene(64, 64, samples=32, transparent=True)
s.frame_start = 1
s.frame_end = 25
center = Vector((0.0, 0.0, 0.75))
add_studio_lights(center)
bpy.ops.object.camera_add(location=(0.0, -6.5, 0.92))
cam = bpy.context.object
s.camera = cam
aim_at(cam, center)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 1.92

sp_wrap, sp_objs = import_character(after_glb, x_offset=0.0, yaw_deg=0.0, clear_anim=False)
sp_actions = {}
for o in sp_objs:
    if o.animation_data and o.animation_data.nla_tracks:
        tracks = {}
        for tr in o.animation_data.nla_tracks:
            for st in tr.strips:
                if st.action:
                    tracks[tr.name] = st.action
        sp_actions[o] = tracks

sprite_rows = [
    ('idle', 0.0),
    ('idle', 0.35),
    ('walk', 0.25),
    ('happy', 0.35),
    ('sleep', 0.50),
]
sprite_yaws = [0.0, -45.0, -90.0, -135.0, 180.0]

row_poses = []
for cname, nt in sprite_rows:
    snap = {}
    for o, tracks in sp_actions.items():
        act = tracks.get(cname)
        if not act:
            for k, v in tracks.items():
                if cname in k.lower() or cname in v.name.lower():
                    act = v
                    break
        if act:
            o.animation_data.action = act
            f0, f1 = act.frame_range
            s.frame_set(int(round(f0 + nt * max(1.0, f1 - f0))))
            bpy.context.view_layer.update()
            snap[o] = (o.location.copy(), o.rotation_quaternion.copy(), o.rotation_euler.copy(), o.scale.copy())
    row_poses.append(snap)

for o in sp_objs:
    o.animation_data_clear()

f_idx = 1
for snap in row_poses:
    for yaw in sprite_yaws:
        s.frame_set(f_idx)
        sp_wrap.rotation_euler = (0.0, 0.0, math.radians(yaw))
        sp_wrap.keyframe_insert(data_path='rotation_euler', frame=f_idx)
        for o, (loc, rq, re, sc) in snap.items():
            o.location = loc
            o.rotation_quaternion = rq
            o.rotation_euler = re
            o.scale = sc
            o.keyframe_insert(data_path='location', frame=f_idx)
            if o.rotation_mode == 'QUATERNION':
                o.keyframe_insert(data_path='rotation_quaternion', frame=f_idx)
            else:
                o.keyframe_insert(data_path='rotation_euler', frame=f_idx)
            o.keyframe_insert(data_path='scale', frame=f_idx)
        f_idx += 1

s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=f'{out_dir}\\briarkit_sprite25.blend', compress=True)
print('STAGED_ALL_4_BLENDS_OK')
