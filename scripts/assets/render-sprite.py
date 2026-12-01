# Render a 3D model (or a built-in prop) to a transparent PNG with Blender, for game art and icons.
# Usage: <blender python> scripts/assets/render-sprite.py --out icon.png [--model file.glb|.obj|.fbx] [--prop football]
#        [--size 512] [--angle 35] [--bg "#1f7a3a"]
# Uses Cycles on the CPU so it runs headless anywhere. Models should be CC0 (e.g. Kenney, Quaternius).
import argparse, math, sys
import bpy

ap = argparse.ArgumentParser()
ap.add_argument('--out', required=True)
ap.add_argument('--model')
ap.add_argument('--prop')
ap.add_argument('--size', type=int, default=512)
ap.add_argument('--angle', type=float, default=35)
ap.add_argument('--bg', default='')
ap.add_argument('--samples', type=int, default=48)
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def mat(name, rgb, rough=0.5, bump=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*rgb, 1); bsdf.inputs['Roughness'].default_value = rough
    if bump:
        nt = m.node_tree
        noise = nt.nodes.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 140
        b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump
        nt.links.new(noise.outputs['Fac'], b.inputs['Height']); nt.links.new(b.outputs['Normal'], bsdf.inputs['Normal'])
    return m

def football():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1)
    ball = bpy.context.object; ball.scale = (1.0, 0.62, 0.62)
    bpy.ops.object.shade_smooth()
    # pointed tips
    for v in ball.data.vertices:
        x = v.co.x; k = 1 - 0.18 * abs(x) ** 3
        v.co.y *= k; v.co.z *= k
    ball.data.materials.append(mat('leather', (0.32, 0.12, 0.04), 0.55, 0.25))
    white = mat('white', (0.95, 0.95, 0.92), 0.4)
    for sx in (-0.6, 0.6):  # stripes near each end, sized to sit on the surface
        r = 0.62 * math.sqrt(1 - sx * sx) * (1 - 0.18 * abs(sx) ** 3)
        bpy.ops.mesh.primitive_torus_add(major_radius=r - 0.012, minor_radius=0.028, location=(sx, 0, 0), rotation=(0, math.pi / 2, 0))
        t = bpy.context.object; t.data.materials.append(white)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.6))  # lace spine
    s = bpy.context.object; s.scale = (0.62, 0.035, 0.03); s.data.materials.append(white)
    for i in range(-3, 4):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(i * 0.09, 0, 0.61))
        l = bpy.context.object; l.scale = (0.025, 0.16, 0.03); l.data.materials.append(white)

if a.model:
    ext = a.model.lower().rsplit('.', 1)[-1]
    {'glb': lambda: bpy.ops.import_scene.gltf(filepath=a.model), 'gltf': lambda: bpy.ops.import_scene.gltf(filepath=a.model),
     'obj': lambda: bpy.ops.wm.obj_import(filepath=a.model), 'fbx': lambda: bpy.ops.import_scene.fbx(filepath=a.model)}[ext]()
elif a.prop == 'football':
    football()
else:
    sys.exit('give --model or --prop')

# Frame everything, light it like a product shot, render with a transparent background.
objs = [o for o in scene.objects if o.type == 'MESH']
import mathutils
pts = [o.matrix_world @ mathutils.Vector(c) for o in objs for c in o.bound_box]
lo = mathutils.Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = mathutils.Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
center = (lo + hi) / 2; radius = (hi - lo).length / 2
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = radius * 2.3
el = math.radians(a.angle)
cam.location = center + mathutils.Vector((radius * 0.6, -radius * 3 * math.cos(el), radius * 3 * math.sin(el)))
cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
for name, energy, loc in (('key', 900, (3, -4, 6)), ('fill', 250, (-5, -2, 2)), ('rim', 600, (0, 6, 4))):
    L = bpy.data.objects.new(name, bpy.data.lights.new(name, 'AREA')); L.data.energy = energy; L.data.size = 4
    L.location = center + mathutils.Vector(loc) * max(radius, 0.5); L.rotation_euler = (center - L.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(L)
scene.render.engine = 'CYCLES'; scene.cycles.device = 'CPU'; scene.cycles.samples = a.samples
scene.render.resolution_x = scene.render.resolution_y = a.size
scene.render.film_transparent = not a.bg
if a.bg:
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    h = a.bg.lstrip('#'); rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = a.out
bpy.ops.render.render(write_still=True)
print('rendered', a.out)
