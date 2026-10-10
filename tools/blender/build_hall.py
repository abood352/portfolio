"""
Hall furnishings for the 3D portfolio: fountain, sculptures, bench, stanchions,
niche seating and vases, wall sconces and pendant lanterns.

    tools/blender/build.ps1 -Script build_hall.py -Out hall.glb [-PreviewDir <dir>]

Everything is modelled at its final position in the hall, so the web app adds the
file at the origin. Blender is Z-up: Blender (x, y, z) == hall (x, z_up = y_hall, -y = z_hall),
i.e. hall X stays X, hall Z (north- / south+) is Blender -Y, height is Blender Z.
Positions mirror src/config/room.ts — keep the constants below in sync with it.

Runtime contract with the web app:
    material "Bulb"   lamp glass that follows the light switch
    nodes  "Spin_*"   kinetic sculpture rings, spun around the vertical axis
"""
import math
import os
import sys
import traceback

sys.path.insert(0, os.path.dirname(__file__))
import build_studio as model  # shared modelling kit
import bpy
from mathutils import Euler, Vector

# ── room.ts mirror ──
HALF_X, HALF_Z, HEIGHT = 8.0, 10.0, 5.8
ARCADE_DEPTH = 0.4
FOUNTAIN = (0.0, 2.4)  # hall (x, z)
FOUNTAIN_R = 1.15
SILL_TOP = 0.56
# arched niches: (hall z of the centre, width, holds the About screen?)
WEST_NICHES = [(-4.4, 3.7, False), (3.0, 4.2, True), (7.9, 2.5, False)]
EAST_NICHES = [(-5.6, 3.7, False), (7.8, 2.5, False)]
WEST_PIERS = [-0.825, 5.875]  # hall z of the piers between openings
EAST_PIERS = [-2.85, 5.65]
IWAN_HALF, IWAN_DEPTH = 6.6, 0.4
PENDANTS = [(-5.0, 4.25, -1.7), (5.0, 4.25, -3.3), (-4.6, 4.25, 6.4)]  # hall (x, y, z)
GALLERY_Z = -HALF_Z + 0.16


def at(x, z, y=0.0):
    """Hall (x, height y, z) → Blender location."""
    return (x, -z, y)


def flat(obj):
    obj.data.polygons.foreach_set("use_smooth", [False] * len(obj.data.polygons))
    return obj


def materials():
    model.make_materials()
    model.material("Marble", "white", rough=0.32, coat=0.35)
    model.material("MarbleWarm", "ivory", rough=0.4, coat=0.25)
    model.material("StoneUmber", "umber", rough=0.5, coat=0.2)
    model.material("Velvet", "umber_light", rough=0.96)
    model.material("Leaf", "forest_light", rough=0.75)
    model.material("FrostGlass", "ivory", rough=0.35, alpha=0.5)
    # replaced at runtime by the app's lamp material so it follows the light switch
    model.material("Bulb", "ivory", rough=0.4, emit="ivory", emit_strength=3.0)


# ───────────────────────── fountain ─────────────────────────

def build_fountain():
    fx, fz = FOUNTAIN
    r = FOUNTAIN_R
    turn = (0, 0, math.pi / 8)  # octagon with a flat face toward the entrance
    # plinth step and basin wall are true octagons (flat facets), as in Damascene courtyards
    flat(model.lathe("fountain_step", [(0, 0), (r + 0.2, 0), (r + 0.2, 0.06), (r + 0.16, 0.1), (0, 0.1)], at(fx, fz), "StoneUmber", steps=8, rot=turn))
    wall = [(r, 0.1), (r + 0.03, 0.13), (r + 0.03, 0.16), (r, 0.19), (r, 0.4), (r + 0.045, 0.43), (r + 0.045, 0.485), (r - 0.15, 0.485), (r - 0.17, 0.45), (r - 0.17, 0.36), (0, 0.36)]
    flat(model.lathe("fountain_basin", wall, at(fx, fz), "Marble", steps=8, rot=turn))
    # inlaid stone panels on the eight faces, alternating umber and forest, framed in brass
    face = r * math.cos(math.pi / 8)
    for k in range(8):
        a = k * math.pi / 4
        centre = Vector(at(fx, fz, 0.295)) + Vector((math.cos(a), math.sin(a), 0)) * (face + 0.004)
        rot = (0, 0, a + math.pi / 2)
        model.rbox(f"fountain_inlay_{k}", (0.6, 0.012, 0.14), centre, "Umber" if k % 2 else "ForestPanel", bevel=0.003, rot=rot)
        for dz in (-0.082, 0.082):
            model.rbox(f"fountain_trim_{k}", (0.64, 0.014, 0.012), centre + Vector((0, 0, dz)), "Gold", bevel=0.002, rot=rot)
    # turned pedestal, upper bowl with a brass lip, and a finial
    pedestal = [(0, 0.36), (0.21, 0.36), (0.21, 0.4), (0.15, 0.43), (0.105, 0.52), (0.095, 0.6), (0.14, 0.69), (0.105, 0.77), (0.125, 0.83), (0, 0.84)]
    model.lathe("fountain_pedestal", pedestal, at(fx, fz), "Marble", steps=40)
    bowl = [(0, 0.83), (0.11, 0.83), (0.17, 0.87), (0.34, 0.945), (0.46, 1.02), (0.5, 1.055), (0.49, 1.075), (0.455, 1.06), (0.33, 0.985), (0.16, 0.95), (0, 0.945)]
    model.lathe("fountain_bowl", bowl, at(fx, fz), "MarbleWarm", steps=48)
    model.torus("fountain_lip", 0.495, 0.012, at(fx, fz, 1.068), "Gold", major_segments=48, minor_segments=8)
    model.lathe("fountain_finial", [(0, 0.94), (0.05, 0.94), (0.03, 0.99), (0.055, 1.05), (0.03, 1.1), (0.018, 1.13), (0, 1.14)], at(fx, fz), "Gold", steps=24)


# ───────────────────────── kinetic sculptures ─────────────────────────

def build_sculptures():
    for side in (-1, 1):
        x, z = side * 6.7, -HALF_Z + 1.5
        model.rbox(f"plinth_base_{side}", (0.8, 0.8, 0.1), at(x, z, 0.05), "StoneUmber", bevel=0.012, segments=3)
        model.rbox(f"plinth_body_{side}", (0.6, 0.6, 0.88), at(x, z, 0.54), "Marble", bevel=0.014, segments=3)
        model.rbox(f"plinth_neck_{side}", (0.66, 0.66, 0.03), at(x, z, 0.975), "Gold", bevel=0.006)
        model.rbox(f"plinth_cap_{side}", (0.72, 0.72, 0.06), at(x, z, 1.02), "Marble", bevel=0.02, segments=3)
        for a in range(4):  # brass inlay line on each face
            ang = a * math.pi / 2
            p = Vector(at(x, z, 0.54)) + Vector((math.cos(ang), math.sin(ang), 0)) * 0.301
            model.rbox(f"plinth_inlay_{side}_{a}", (0.38, 0.006, 0.012), p, "Gold", bevel=0.0, rot=(0, 0, ang + math.pi / 2))
        model.lathe(f"sculpt_stem_{side}", [(0, 0), (0.07, 0), (0.05, 0.02), (0.014, 0.05), (0.012, 0.2), (0, 0.2)], at(x, z, 1.05), "Gold", steps=24)
        model.sphere(f"sculpt_core_{side}", 0.085, at(x, z, 1.55), "Marble")
        # two interlocked rings; the app spins them in opposite directions
        for i, (radius, tilt) in enumerate(((0.27, 0.5), (0.21, -0.9))):
            model.torus(f"Spin_{'L' if side < 0 else 'R'}{i}", radius, 0.016, at(x, z, 1.55), "Gold", rot=(math.pi / 2 + tilt, 0, i * 0.8), major_segments=56, minor_segments=10, static=False)


# ───────────────────────── gallery bench and stanchions ─────────────────────────

def build_bench():
    x, z = 0.0, GALLERY_Z + 5.2
    for sx in (-1, 1):
        for sz in (-1, 1):
            model.cyl("bench_leg", 0.016, 0.34, at(x + sx * 1.15, z + sz * 0.25, 0.17), "Gold", radius_top=0.026, verts=16)
            model.cyl("bench_foot", 0.024, 0.012, at(x + sx * 1.15, z + sz * 0.25, 0.006), "Gold", verts=16)
        model.beam("bench_stretcher", at(x + sx * 1.15, z - 0.25, 0.12), at(x + sx * 1.15, z + 0.25, 0.12), 0.016, 0.016, "Gold", bevel=0.004)
    model.beam("bench_rail", at(x - 1.15, z, 0.12), at(x + 1.15, z, 0.12), 0.016, 0.016, "Gold", bevel=0.004)
    model.rbox("bench_frame", (2.56, 0.68, 0.06), at(x, z, 0.37), "Graphite", bevel=0.012, segments=3)
    # three upholstered sections with buttons
    for i in (-1, 0, 1):
        model.rbox("bench_cushion", (0.84, 0.66, 0.12), at(x + i * 0.85, z, 0.455), "Velvet", bevel=0.045, segments=4)
        for sz in (-0.16, 0.16):
            model.sphere("bench_button", 0.014, at(x + i * 0.85, z + sz, 0.512), "Gold", scale=(1, 1, 0.5))


def build_stanchions():
    z = -HALF_Z + 1.55
    xs = [-6.0, -3.6, -1.2, 1.2, 3.6, 6.0]
    post = [(0, 0), (0.16, 0), (0.16, 0.012), (0.13, 0.03), (0.05, 0.046), (0.024, 0.075), (0.021, 0.8), (0.034, 0.825), (0.034, 0.85), (0.022, 0.87), (0.046, 0.915), (0.05, 0.95), (0.03, 0.985), (0, 0.99)]
    for x in xs:
        model.lathe("stanchion", post, at(x, z), "Gold", steps=28)
    for a, b in zip(xs, xs[1:]):
        # velvet rope hanging in a shallow catenary between two posts
        pts = []
        for i in range(9):
            t = i / 8
            sag = 0.16 * (1 - (2 * t - 1) ** 2)
            pts.append(at(a + 0.05 + (b - a - 0.1) * t, z, 0.84 - sag))
        model.tube("rope", pts, 0.017, "Velvet")
        for end in (a + 0.05, b - 0.05):
            model.torus("rope_hook", 0.022, 0.005, at(end, z, 0.84), "Gold", rot=(math.pi / 2, 0, 0), major_segments=16, minor_segments=6)


# ───────────────────────── niche seating, vases and plants ─────────────────────────

VASE = [(0, 0), (0.05, 0), (0.085, 0.07), (0.1, 0.15), (0.075, 0.24), (0.045, 0.29), (0.062, 0.33), (0.052, 0.335), (0.036, 0.29), (0.06, 0.24), (0.085, 0.15), (0.07, 0.07), (0, 0.02)]
URN = [(0, 0), (0.06, 0), (0.06, 0.02), (0.035, 0.05), (0.09, 0.2), (0.075, 0.36), (0.05, 0.42), (0.07, 0.46), (0.06, 0.465), (0.04, 0.42), (0, 0.4)]


def plant(loc, height, seed, spread=1.0):
    x, y, z = loc
    for i in range(9):
        a = seed + i * 2.39996
        lean = (0.1 + 0.07 * (i % 3)) * spread
        tip = Vector((x + math.cos(a) * lean, y + math.sin(a) * lean, z + height * (0.55 + 0.05 * (i % 4))))
        model.tube("stem", [(x, y, z), (x + math.cos(a) * lean * 0.3, y + math.sin(a) * lean * 0.3, z + height * 0.3), tuple(tip)], 0.004, "Leaf", smooth=False)
        # low-poly ellipsoid leaf, smooth shaded: dozens of these stay cheap
        leaf = model.ico("leaf", 1.0, tip, "Leaf", scale=(0.03, 0.009, 0.085), subdivisions=1, rot=(0.5 * math.sin(a), 0.5 * math.cos(a), a))
        leaf.data.polygons.foreach_set("use_smooth", [True] * len(leaf.data.polygons))


def build_niches():
    for side, niches in ((-1, WEST_NICHES), (1, EAST_NICHES)):
        x = side * (HALF_X - ARCADE_DEPTH / 2)
        for z, width, screen in niches:
            end = width / 2 - 0.34
            if screen:
                # urns sit at the jambs and stay low, clear of the screen frame above the sill
                for e in (-1, 1):
                    corner = z + e * (width / 2 - 0.17)
                    model.lathe("urn", URN, at(x, corner, SILL_TOP), "Gold", steps=32)
                    plant(at(x, corner, SILL_TOP + 0.36), 0.24, e + 2, spread=0.5)
                continue
            # a low majlis seat: mattress, back bolster and a round cushion
            model.rbox("niche_mattress", (0.42, width * 0.56, 0.1), at(x - side * 0.02, z + 0.12, SILL_TOP + 0.05), "Velvet", bevel=0.04, segments=4)
            model.rbox("niche_trim", (0.43, width * 0.56 + 0.01, 0.014), at(x - side * 0.02, z + 0.12, SILL_TOP + 0.012), "Gold", bevel=0.004)
            model.cyl("niche_bolster", 0.085, 0.4, at(x + side * 0.08, z + 0.12 + width * 0.16, SILL_TOP + 0.185), "FabricGreen", rot=(math.pi / 2, 0, 0), verts=24, bevel=0.02)
            model.sphere("niche_cushion", 0.14, at(x - side * 0.02, z + 0.12 - width * 0.14, SILL_TOP + 0.16), "MarbleWarm", scale=(1, 1, 0.55))
            model.lathe("vase", VASE, at(x - side * 0.02, z - end, SILL_TOP), "Umber", steps=32)
            plant(at(x - side * 0.02, z - end, SILL_TOP + 0.3), 0.38, z)


# ───────────────────────── lighting fixtures ─────────────────────────

SHADE = [(0.034, 0.03), (0.07, 0.085), (0.086, 0.16), (0.078, 0.22), (0.07, 0.235), (0.064, 0.232), (0.072, 0.215), (0.079, 0.16), (0.064, 0.09), (0.03, 0.04)]


def sconce(loc, rot_z):
    """Wall light facing local -Y: brass plate, swan-neck arm, frosted tulip shade."""
    with model.Assembly("sconce", loc, rot_z):
        model.rbox("sconce_plate", (0.11, 0.022, 0.3), (0, -0.011, 0), "Gold", bevel=0.01, segments=3)
        model.sphere("sconce_boss", 0.03, (0, -0.03, -0.06), "Gold", scale=(1, 0.6, 1))
        model.tube("sconce_arm", [(0, -0.03, -0.06), (0, -0.1, -0.12), (0, -0.19, -0.1), (0, -0.2, -0.02)], 0.009, "Gold")
        model.lathe("sconce_cup", [(0, 0), (0.028, 0), (0.046, 0.022), (0.02, 0.034), (0, 0.034)], (0, -0.2, -0.02), "Gold", steps=24)
        model.lathe("sconce_shade", SHADE, (0, -0.2, -0.02), "FrostGlass", steps=32)
        model.ico("sconce_bulb", 0.036, (0, -0.2, 0.09), "Bulb", scale=(1, 1, 1.25), subdivisions=2).data.polygons.foreach_set("use_smooth", [True] * 320)


def build_sconces():
    face = HALF_X - ARCADE_DEPTH
    for z in WEST_PIERS:
        sconce(at(-face, z, 2.75), math.pi / 2)
    for z in EAST_PIERS:
        sconce(at(face, z, 2.75), -math.pi / 2)
    for side in (-1, 1):
        sconce(at(side * (IWAN_HALF + (HALF_X - IWAN_HALF) / 2), -HALF_Z + IWAN_DEPTH, 2.75), 0.0)


def build_pendants():
    for x, y, z in PENDANTS:
        base = Vector(at(x, z, y))
        drop = HEIGHT - y
        model.lathe("pendant_canopy", [(0, 0), (0.09, 0), (0.08, -0.03), (0.02, -0.05), (0, -0.05)], at(x, z, HEIGHT), "Gold", steps=24)
        # chain: alternating links
        links = int((drop - 0.42) / 0.045)
        for i in range(links):
            model.torus("pendant_link", 0.014, 0.0035, base + Vector((0, 0, 0.4 + i * 0.045)), "Gold", rot=(math.pi / 2, 0, (i % 2) * math.pi / 2), major_segments=10, minor_segments=5, scale=(1, 1.5, 1))
        # hexagonal lantern: brass cap and base, frosted panes, six ribs
        flat(model.lathe("pendant_cap", [(0, 0.38), (0.03, 0.38), (0.05, 0.33), (0.2, 0.26), (0.21, 0.235), (0, 0.235)], base, "Gold", steps=6))
        flat(model.lathe("pendant_glass", [(0.18, 0.235), (0.2, 0.0), (0.13, -0.22), (0.12, -0.22), (0.19, 0.0), (0.17, 0.235)], base, "FrostGlass", steps=6))
        flat(model.lathe("pendant_base", [(0, -0.3), (0.03, -0.3), (0.05, -0.26), (0.14, -0.22), (0.14, -0.2), (0, -0.2)], base, "Gold", steps=6))
        for k in range(6):
            a = k * math.pi / 3
            c, s = math.cos(a), math.sin(a)
            model.tube("pendant_rib", [tuple(base + Vector((c * 0.19, s * 0.19, 0.235))), tuple(base + Vector((c * 0.205, s * 0.205, 0.0))), tuple(base + Vector((c * 0.135, s * 0.135, -0.22)))], 0.006, "Gold", smooth=False)
        model.sphere("pendant_finial", 0.028, base + Vector((0, 0, -0.33)), "Gold", scale=(1, 1, 1.5))
        model.sphere("pendant_bulb", 0.07, base, "Bulb", scale=(1, 1, 1.35))


# ───────────────────────── previews & export ─────────────────────────

SHOTS = {
    "fountain": ((2.6, 3.4, 1.7), (0.0, -2.4, 0.55), 35),
    "gallery": ((0.0, 2.4, 1.8), (0.0, 8.6, 0.7), 26),
    "niche": ((-3.6, 1.2, 1.6), (-7.8, 4.4, 0.95), 35),
    "pendant": ((-3.2, 0.2, 2.6), (-5.0, 1.7, 4.2), 40),
    "sculpture": ((-5.2, 6.7, 1.7), (-6.7, 8.5, 1.3), 50),
}


def render_previews(directory):
    scene = bpy.context.scene
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = engine
            break
        except Exception:
            continue
    scene.render.resolution_x, scene.render.resolution_y = 1000, 700
    scene.render.image_settings.file_format = "JPEG"
    world = bpy.data.worlds.new("Preview")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = model.rgba("ivory")
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.5
    scene.world = world
    for name, size, loc in (
        ("pv_floor", (16, 20, 0.02), (0, 0, -0.012)),
        ("pv_west", (0.05, 20, 5.8), (-HALF_X + ARCADE_DEPTH - 0.03, 0, 2.9)),
        ("pv_east", (0.05, 20, 5.8), (HALF_X - ARCADE_DEPTH + 0.03, 0, 2.9)),
        ("pv_north", (16, 0.05, 5.8), (0, HALF_Z - IWAN_DEPTH + 0.03, 2.9)),
        ("pv_sill", (0.5, 3.7, 0.56), (-HALF_X + 0.2, 4.4, 0.28)),
    ):
        model.rbox(name, size, loc, "Ivory", bevel=0.0, static=False).parent = None
    for loc, energy in (((0, 0, 5.2), 2600), ((-3, -4, 4.0), 900), ((3, 6, 4.0), 900)):
        light = bpy.data.lights.new("pv_area", "AREA")
        light.energy, light.size = energy, 6.0
        lamp = bpy.data.objects.new("pv_area", light)
        lamp.location = loc
        bpy.context.collection.objects.link(lamp)
    cam_data = bpy.data.cameras.new("pv_cam")
    cam = bpy.data.objects.new("pv_cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    for name, (position, target, lens) in SHOTS.items():
        cam.location = position
        cam.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
        cam_data.lens = lens
        scene.render.filepath = os.path.join(directory, "hall_" + name + ".jpg")
        bpy.ops.render.render(write_still=True)
        model.log("rendered", name)


try:
    model.clean_scene()
    materials()
    build_fountain()
    build_sculptures()
    build_bench()
    build_stanchions()
    build_niches()
    build_sconces()
    build_pendants()
    model.join_by_material()
    total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    model.log("total tris", total)
    bpy.ops.export_scene.gltf(
        filepath=model.OUT_PATH,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
    )
    model.log("exported", model.OUT_PATH)
    if model.PREVIEW_DIR:
        os.makedirs(model.PREVIEW_DIR, exist_ok=True)
        render_previews(model.PREVIEW_DIR)
    model.log("STATUS OK")
except Exception:
    model.log("STATUS FAILED")
    model.log(traceback.format_exc())
finally:
    with open(model.LOG_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(model.LOG) + "\n")
