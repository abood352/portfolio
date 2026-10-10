"""Rounded limestone planter and an olive sapling; shared by both entrance pots."""
import sys
import os
import math
import random
import traceback
sys.path.insert(0, os.path.dirname(__file__))
import build_studio as model
import bpy
from mathutils import Vector

try:
    model.clean_scene()
    model.make_materials()
    model.material('Limestone', 'ivory', rough=0.85)
    model.material('Bark', 'wheat_deep', rough=0.92)
    model.material('Soil', 'charcoal_deep', rough=1)
    model.material('LeafLight', 'forest_light', rough=0.72)
    model.rbox('planter_body', (.8, .8, .6), (0, 0, .3), 'Limestone', bevel=.035, segments=4)
    model.rbox('recessed_soil', (.68, .68, .009), (0, 0, .606), 'Soil', bevel=.02)
    for side in (-1, 1):
        model.rbox('rim_x', (.84, .07, .055), (0, side * .385, .625), 'Gold', bevel=.008, segments=3)
        model.rbox('rim_y', (.07, .7, .055), (side * .385, 0, .625), 'Gold', bevel=.008, segments=3)
    model.tube('trunk', [(0, 0, .61), (.015, .015, .9), (-.02, .018, 1.28), (.015, 0, 1.72), (0, 0, 2.12)], .018, 'Bark')
    rng = random.Random(81)
    for i in range(24):
        angle = i * 2.39996
        z = .97 + i / 24 * 1.05
        reach = .28 * math.sin((z - .75) / 1.6 * math.pi)
        tip = Vector((math.cos(angle) * reach, math.sin(angle) * reach, z + .16))
        start = Vector((0, 0, z))
        model.tube('branch', [start, start.lerp(tip, .6), tip], .0035, 'Bark')
        for j in range(16):
            t = .24 + j / 16 * .76
            centre = start.lerp(tip, t)
            centre.x += rng.uniform(-.07, .07)
            centre.y += rng.uniform(-.07, .07)
            centre.z += rng.uniform(-.04, .04)
            # Curved, lanceolate leaves instead of geometric foliage cones.
            length, width = rng.uniform(.065, .105), .018
            verts = [(0, 0, 0), (-width, length * .35, .008), (0, length * .4, .015), (width, length * .35, .008), (0, length, .01)]
            mesh = bpy.data.meshes.new('OliveLeaf')
            mesh.from_pydata(verts, [], [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)])
            obj = bpy.data.objects.new('leaf', mesh)
            obj.location = centre
            obj.rotation_euler = (rng.uniform(-.7, .7), rng.uniform(-.7, .7), angle + (math.pi if j % 2 else 0))
            model.link(obj, 'LeafLight' if j % 3 else 'Foliage')
    model.join_by_material()
    for key in ('LeafLight', 'Foliage'):
        model.MATS[key].use_backface_culling = False
    bpy.ops.export_scene.gltf(filepath=model.OUT_PATH, export_format='GLB', export_apply=True, export_cameras=False, export_lights=False)
    model.log('STATUS OK')
except Exception:
    model.log('STATUS FAILED', traceback.format_exc())
finally:
    with open(model.LOG_PATH, 'w', encoding='utf-8') as output:
        output.write('\n'.join(model.LOG))
