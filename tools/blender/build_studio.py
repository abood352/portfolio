"""
Builds the gaming / developer studio as a GLB for the 3D portfolio.

Run headless (Microsoft Store build of Blender only exposes the launcher):
    blender-launcher.exe -b --factory-startup --python tools/blender/build_studio.py -- <out.glb> <log.txt>

Blender is Z-up; the glTF exporter converts to Y-up. Everything is modelled so that
the visitor stands at -Y looking toward +Y, the desk is centred on the origin and
the studio's back wall sits at Y = BACK. Units are metres.

Colours come only from the Syrian visual identity palette (syrian.zone/syid):
white / ivory as the base, Forest green, Golden Wheat and Deep Umber as accents.

Objects that the web app drives at runtime keep their own node and name:
    Screen_C / Screen_L / Screen_R   monitor panels (the app assigns live textures)
    Key_Legends / Note_Cover / Book_Spines* / Panel_Phone / Panel_Tablet   quads the app letters with canvas textures
    Rotor_*                          fan rotors, spin axis = local Z
Everything else is joined per material to keep draw calls low.
"""

import math
import os
import re
import sys
import traceback
import xml.etree.ElementTree as ET

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1 :]
OUT_PATH, LOG_PATH = ARGS[0], ARGS[1]
PREVIEW_DIR = ARGS[2] if len(ARGS) > 2 else None
LOG = []


def log(*parts):
    LOG.append(" ".join(str(p) for p in parts))


# ───────────────────────── palette & materials ─────────────────────────

PALETTE = {
    "white": "#ffffff",
    "ivory": "#edebe0",
    "wheat": "#b9a779",
    "wheat_deep": "#988561",
    "forest_light": "#428177",
    "forest": "#054239",
    "forest_deep": "#002623",
    "umber_light": "#6b1f2a",
    "umber": "#4a151e",
    "charcoal": "#3d3a3b",
    "charcoal_deep": "#161616",
}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgba(name, alpha=1.0):
    h = PALETTE[name].lstrip("#")
    return tuple(srgb_to_linear(int(h[i : i + 2], 16) / 255) for i in (0, 2, 4)) + (alpha,)


MATS = {}


def material(key, color, rough=0.5, metal=0.0, coat=0.0, emit=None, emit_strength=0.0, alpha=1.0, value=1.0):
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r, g, b, a = rgba(color)
    bsdf.inputs["Base Color"].default_value = (r * value, g * value, b * value, a)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.15
    if emit:
        bsdf.inputs["Emission Color"].default_value = rgba(emit)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        for attr, value in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
            try:
                setattr(mat, attr, value)
            except Exception:  # property differs between Blender versions
                pass
    MATS[key] = mat
    return mat


def make_materials():
    material("Lacquer", "white", rough=0.26, coat=0.8, value=0.8)  # glossy white furniture shells
    material("Ivory", "ivory", rough=0.6)  # matte wall / ceiling panels
    material("FloorGloss", "ivory", rough=0.16, coat=0.5)  # polished platform deck
    material("Graphite", "charcoal_deep", rough=0.38, metal=0.5)
    material("Rubber", "charcoal_deep", rough=0.85)
    material("Aluminium", "white", rough=0.32, metal=1.0, value=0.85)
    material("Gold", "wheat", rough=0.22, metal=1.0)
    material("FabricWhite", "white", rough=0.95, value=0.82)
    material("FabricGreen", "forest", rough=0.9)
    material("FabricDark", "charcoal", rough=0.95)
    material("ForestPanel", "forest", rough=0.55)
    material("Umber", "umber_light", rough=0.6)
    material("Foliage", "forest_light", rough=0.9)
    material("PCB", "forest_deep", rough=0.6, metal=0.2)
    material("Glass", "white", rough=0.02, alpha=0.14)
    material("KeyWhite", "white", rough=0.5, value=0.78)
    material("KeyDark", "charcoal", rough=0.5)
    # LEDs: emissive strength > 1 so the bloom pass picks them up
    material("LED_Green", "forest_light", rough=0.4, emit="forest_light", emit_strength=4.0)
    material("LED_Gold", "wheat", rough=0.4, emit="wheat", emit_strength=3.0)
    material("LED_Red", "umber_light", rough=0.4, emit="umber_light", emit_strength=5.0)
    material("LED_White", "ivory", rough=0.4, emit="ivory", emit_strength=2.4)
    for key, color in (("RGB_Red", "#ff4268"), ("RGB_Green", "#36f9a0"), ("RGB_Blue", "#438aff"), ("RGB_Violet", "#bd58ff")):
        PALETTE[key] = color
        material(key, key, rough=0.35, emit=key, emit_strength=2.4)
    material("Screen", "charcoal_deep", rough=0.2)
    material("Oak", "wheat", rough=0.42, coat=0.18)
    material("Thread", "wheat_deep", rough=0.9)
    material("Coffee", "umber", rough=0.22)
    # Image textures survive glTF export; Blender-only procedural nodes do not.
    for key in ("FabricWhite", "FabricGreen", "FabricDark", "Rubber", "Aluminium", "Oak"):
        add_surface_maps(key)
    for key in ("LED_Green", "LED_Gold", "LED_Red", "LED_White"):
        MATS[key].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value *= 0.55


def add_surface_maps(key):
    """Deterministic, tileable PBR maps with physically sized UV projection."""
    size = 512
    y, x = np.mgrid[0:size, 0:size] / size
    rng = np.random.default_rng(42)
    if key == 'Oak':
        # grain runs along X: growth rings drift slowly, fibres and pores are fine streaks
        rings = np.sin(math.tau * (7 * y + 0.3 * np.sin(math.tau * x) + 0.1 * np.sin(math.tau * 3 * x + 1.3)))
        fibre = np.sin(math.tau * (58 * y + 0.5 * np.sin(math.tau * 2 * x)))
        pores = np.repeat(rng.random((size, size // 64)), 64, axis=1)
        pores = (pores + np.roll(pores, 16, axis=1) + np.roll(pores, -16, axis=1)) / 3 - 0.5
        height = rings * 0.22 + fibre * 0.08 + pores * 0.5
        base = np.array(rgba('wheat')[:3])
        color = np.clip(base[None, None, :] * (0.94 + height[:, :, None] * 0.13), 0, 1)
        roughness = 0.4 + height * 0.1
        strength = 0.1
    elif key == 'Aluminium':
        height = np.sin(y * math.tau * 160) * 0.2 + np.repeat(rng.random((size, 8)), size // 8, axis=1) * 0.25
        color = None
        roughness = 0.3 + height * 0.12
        strength = 0.1
    else:
        height = (np.sin(x * math.tau * 64) * np.cos(y * math.tau * 64) * 0.4
                  + np.sin(y * math.tau * 128) * 0.12 + (rng.random((size, size)) - 0.5) * 0.12)
        color = None
        roughness = 0.86 + height * 0.08
        strength = 0.3 if key.startswith('Fabric') else 0.18
    nodes, links = MATS[key].node_tree.nodes, MATS[key].node_tree.links
    bsdf = nodes.get('Principled BSDF')

    def image_node(suffix, pixels, data=True):
        image = bpy.data.images.new(key + '_' + suffix, width=size, height=size, alpha=False)
        if data:
            image.colorspace_settings.name = 'Non-Color'
        image.pixels.foreach_set(np.asarray(pixels, dtype=np.float32).ravel())
        image.pack()
        node = nodes.new('ShaderNodeTexImage')
        node.image = image
        node.interpolation = 'Linear'
        return node

    packed = np.ones((size, size, 4))
    packed[:, :, 1] = roughness
    packed[:, :, 2] = bsdf.inputs['Metallic'].default_value
    orm = image_node('ORM', packed)
    separate = nodes.new('ShaderNodeSeparateColor')
    links.new(orm.outputs['Color'], separate.inputs['Color'])
    links.new(separate.outputs['Green'], bsdf.inputs['Roughness'])
    links.new(separate.outputs['Blue'], bsdf.inputs['Metallic'])
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    normal = np.stack((-dx, -dy, np.ones_like(dx)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    pixels = np.ones((size, size, 4))
    pixels[:, :, :3] = normal * 0.5 + 0.5
    normal_map = nodes.new('ShaderNodeNormalMap')
    links.new(image_node('Normal', pixels).outputs['Color'], normal_map.inputs['Color'])
    links.new(normal_map.outputs['Normal'], bsdf.inputs['Normal'])
    if color is not None:
        pixels = np.ones((size, size, 4))
        # Encode linear palette values as sRGB for the base-color image.
        pixels[:, :, :3] = np.where(color <= 0.0031308, color * 12.92, 1.055 * color ** (1 / 2.4) - 0.055)
        links.new(image_node('Color', pixels, data=False).outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Base Color'].default_value = (1, 1, 1, 1)


# ───────────────────────── modelling helpers ─────────────────────────

STATIC = []  # objects to be joined per material
PARENT = [None]  # current parent empty (for assemblies placed/rotated as a unit)


def link(obj, mat, static=True):
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(MATS[mat])
    if PARENT[0] is not None:
        obj.parent = PARENT[0]
    if static:
        STATIC.append(obj)
    return obj


def finish(obj, bevel=0.0, segments=3):
    """Smooth shading + optional bevel + weighted normals = believable edges."""
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(35)
    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    return obj


def new_object(name, bm, loc=(0, 0, 0), rot=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = Euler(rot)
    return obj


def rbox(name, size, loc, mat, bevel=0.008, segments=3, rot=(0, 0, 0), static=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, calc_uvs=True)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    obj = new_object(name, bm, loc, rot)
    limit = min(size) / 2 * 0.92
    return link(finish(obj, min(bevel, limit), segments), mat, static)


def cyl(name, radius, height, loc, mat, rot=(0, 0, 0), radius_top=None, verts=40, bevel=0.0, static=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=verts,
        radius1=radius, radius2=radius if radius_top is None else radius_top, depth=height, calc_uvs=True,
    )
    obj = new_object(name, bm, loc, rot)
    return link(finish(obj, bevel, 3), mat, static)


def sphere(name, radius, loc, mat, scale=(1, 1, 1), rot=(0, 0, 0), cut_below=None, static=True):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=radius, calc_uvs=True)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    if cut_below is not None:
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        result = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, cut_below), plane_no=(0, 0, 1), clear_inner=True)
        edges = [e for e in result["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.contextual_create(bm, geom=edges)
    obj = new_object(name, bm, loc, rot)
    return link(finish(obj), mat, static)


def ico(name, radius, loc, mat, scale=(1, 1, 1), subdivisions=1, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    obj = new_object(name, bm, loc, rot)
    for p in obj.data.polygons:
        p.use_smooth = False
    return link(obj, mat)


def prism(name, outline, depth, loc, mat, bevel=0.008, segments=2, rot=(0, 0, 0), static=True):
    """Extrude a 2D outline (XY plane, counter-clockwise) along +Z by `depth`."""
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, 0)) for x, y in outline]
    face = bm.faces.new(verts)
    result = bmesh.ops.extrude_face_region(bm, geom=[face])
    top = [v for v in result["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, depth), verts=top)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object(name, bm, loc, rot)
    return link(finish(obj, bevel, segments), mat, static)


def lathe(name, profile, loc, mat, steps=48, rot=(0, 0, 0)):
    """Spin a (radius, height) profile around the Z axis."""
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0, z)) for r, z in profile]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=steps, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object(name, bm, loc, rot)
    return link(finish(obj), mat)


def torus(name, major, minor, loc, mat, rot=(0, 0, 0), major_segments=56, minor_segments=12, scale=(1, 1, 1), static=True, sweep=math.tau):
    bm = bmesh.new()
    ring = []
    for i in range(minor_segments):
        a = math.tau * i / minor_segments
        ring.append(bm.verts.new((major + math.cos(a) * minor, 0, math.sin(a) * minor)))
    edges = [bm.edges.new((ring[i], ring[(i + 1) % minor_segments])) for i in range(minor_segments)]
    bmesh.ops.spin(bm, geom=ring + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=sweep, steps=major_segments, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0002)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object(name, bm, loc, rot)
    return link(finish(obj), mat, static)


def tube(name, points, radius, mat, smooth=True):
    """Cable / pipe following a list of points."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    curve.resolution_u = 8
    spline = curve.splines.new("NURBS" if smooth else "POLY")
    spline.points.add(len(points) - 1)
    for p, co in zip(spline.points, points):
        p.co = (*co, 1.0)
    if smooth:
        spline.use_endpoint_u = True
        spline.order_u = min(4, len(points))
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(MATS[mat])
    if PARENT[0] is not None:
        obj.parent = PARENT[0]
    STATIC.append(obj)
    return obj


def beam(name, a, b, width, thickness, mat, bevel=0.004):
    """Rounded bar between two points (monitor / mic arms, LED runs)."""
    a, b = Vector(a), Vector(b)
    direction = b - a
    obj = rbox(name, (width, thickness, direction.length), (a + b) / 2, mat, bevel)
    obj.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
    return obj


def led_run(name, points, mat="LED_Green", size=0.014):
    for i in range(len(points) - 1):
        beam(f"{name}_{i}", points[i], points[i + 1], size, size, mat, bevel=0.0)


def screen(name, width, height, loc, rot=(0, 0, 0)):
    """Monitor panel with 0–1 UVs; kept as its own node for the live texture."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    corners = [(-width / 2, -height / 2, 0, 0), (width / 2, -height / 2, 1, 0), (width / 2, height / 2, 1, 1), (-width / 2, height / 2, 0, 1)]
    verts = [bm.verts.new((x, 0, z)) for x, z, _, _ in corners]
    face = bm.faces.new(verts)
    for loop, (_, _, u, v) in zip(face.loops, corners):
        loop[uv].uv = (u, v)
    obj = new_object(name, bm, loc, rot)
    return link(obj, "Screen", static=False)


class Assembly:
    """Groups parts under an empty so the whole unit can be placed and rotated."""

    def __init__(self, name, loc=(0, 0, 0), rot_z=0.0, scale=1.0):
        self.empty = bpy.data.objects.new(name, None)
        self.empty.location = loc
        self.empty.scale = (scale, scale, scale)
        self.empty.rotation_euler = Euler((0, 0, rot_z))
        self.empty.parent = PARENT[0]
        bpy.context.collection.objects.link(self.empty)

    def __enter__(self):
        self.previous = PARENT[0]
        PARENT[0] = self.empty
        return self.empty

    def __exit__(self, *exc):
        PARENT[0] = self.previous


def star8(name, radius, loc, mat="Gold", thickness=0.006, depth=0.006, rot=(0, 0, 0)):
    """Eight-pointed star outline (two overlaid squares) — Damascene geometric motif."""
    with Assembly(name, loc):
        PARENT[0].rotation_euler = Euler(rot)
        for turn in (0.0, math.pi / 4):
            for i in range(4):
                a = turn + i * math.pi / 2
                mid = Vector((math.cos(a), 0, math.sin(a))) * radius * math.sqrt(0.5)
                bar = rbox(f"{name}_bar", (radius * math.sqrt(2), depth, thickness), mid, mat, bevel=0.0)
                bar.rotation_euler = Euler((0, -(a + math.pi / 2), 0))


def eagle_badge(name, width, loc, rot=(0, 0, 0)):
    """Raised emblem from the actual supplied SVG, including its three stars."""
    path = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'brand', 'eagle.svg')
    root = ET.parse(path).getroot()
    contours = []
    for element in root.findall('.//{http://www.w3.org/2000/svg}g/{http://www.w3.org/2000/svg}path'):
        transform = [float(n) for n in re.findall(r'[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?', element.get('transform'))]
        a, b, c, d, tx, ty = transform
        tokens = re.findall(r'[a-zA-Z]|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?', element.get('d'))
        i, command, current, start, points = 0, None, Vector((0, 0)), Vector((0, 0)), []
        def finish_contour():
            if points:
                contours.append([(a * p.x + c * p.y + tx, -(b * p.x + d * p.y + ty)) for p in points])
        while i < len(tokens):
            if tokens[i].isalpha():
                command = tokens[i]
                i += 1
            relative = command.islower()
            op = command.upper()
            if op == 'Z':
                finish_contour()
                points = []
                current = start.copy()
                command = None
                continue
            count = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6}[op]
            values = [float(n) for n in tokens[i:i + count]]
            i += count
            if op in ('M', 'L'):
                target = Vector(values)
                if relative:
                    target += current
                if op == 'M':
                    finish_contour()
                    points = []
                    start = target.copy()
                    command = 'l' if relative else 'L'
                current = target
                points.append(current.copy())
            elif op in ('H', 'V'):
                axis = 0 if op == 'H' else 1
                current[axis] = values[0] + (current[axis] if relative else 0)
                points.append(current.copy())
            else:
                p1, p2, end = (Vector(values[j:j + 2]) for j in (0, 2, 4))
                if relative:
                    p1 += current
                    p2 += current
                    end += current
                for step in range(1, 9):
                    t = step / 8
                    points.append((1-t)**3 * current + 3*(1-t)**2*t*p1 + 3*(1-t)*t*t*p2 + t**3*end)
                current = end
        finish_contour()
    all_points = [p for contour in contours for p in contour]
    xmin, xmax = min(p[0] for p in all_points), max(p[0] for p in all_points)
    ymin, ymax = min(p[1] for p in all_points), max(p[1] for p in all_points)
    scale = width / (xmax - xmin)
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '2D'
    curve.fill_mode = 'BOTH'
    curve.extrude = 0.00045
    for contour in contours:
        spline = curve.splines.new('POLY')
        spline.points.add(len(contour) - 1)
        for point, (x, y) in zip(spline.points, contour):
            point.co = ((x - (xmin + xmax)/2)*scale, (y - (ymin + ymax)/2)*scale, 0, 1)
        spline.use_cyclic_u = True
    badge = bpy.data.objects.new(name, curve)
    badge.location = loc
    badge.rotation_euler = Euler(rot)
    link(badge, 'Gold')


def fan(name, radius, loc, rot, ring="LED_Green"):
    """Cooling fan: frame, LED ring and a nine-blade rotor that the app spins."""
    with Assembly(name + "_mount", loc):
        PARENT[0].rotation_euler = Euler(rot)
        frame = radius * 2.18
        rbox(name + "_frame", (frame, frame, 0.024), (0, 0, 0), "Graphite", bevel=0.006)
        cyl(name + "_well", radius * 1.0, 0.026, (0, 0, 0.001), "Screen", verts=32)
        torus(name + "_ring", radius * 0.97, radius * 0.06, (0, 0, 0.014), ring)
        for sx in (-1, 1):
            for sy in (-1, 1):
                cyl(name + "_screw", 0.004, 0.004, (sx * frame * 0.43, sy * frame * 0.43, 0.013), "Aluminium", verts=10)
        # rotor: one object, origin on the hub, spin axis = local Z
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=radius * 0.3, radius2=radius * 0.3, depth=0.014)
        for i in range(9):
            blade = bmesh.ops.create_cube(bm, size=1.0)["verts"]
            bmesh.ops.scale(bm, vec=(radius * 0.66, radius * 0.36, 0.003), verts=blade)
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(0.5, 3, "X"), verts=blade)
            bmesh.ops.translate(bm, vec=(radius * 0.6, 0, 0), verts=blade)
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.tau * i / 9, 3, "Z"), verts=blade)
        rotor = new_object("Rotor_" + name, bm, (0, 0, 0.016))
        rotor.data.polygons.foreach_set("use_smooth", [False] * len(rotor.data.polygons))
        link(rotor, "Ivory", static=False)


# ───────────────────────── dimensions ─────────────────────────

DESK_H = 0.76  # desk surface
BACK = 1.45  # studio back wall (Y)
JAMB = 1.05  # face of the side wall the bay is recessed into (Y)
BAY = 3.35  # half width of the bay (X)


# ───────────────────────── studio shell ─────────────────────────

def build_shell():
    # polished deck over the raised platform
    rbox("deck", (7.0, 2.86, 0.014), (-0.08, -0.4, 0.005), "FloorGloss", bevel=0.004)
    rbox("chair_mat", (1.7, 1.35, 0.006), (-1.5, -1.2, 0.016), "Graphite", bevel=0.003)

    # lower wall band behind the desk: sheared panels at alternating depths
    panels, x0, width, gap, shear = 7, -3.3, 6.6, 0.03, 0.16
    step = width / panels
    for i in range(panels):
        a, b = x0 + i * step + gap / 2, x0 + (i + 1) * step - gap / 2
        s = shear if i % 2 == 0 else -shear
        depth = 0.09 if i % 2 == 0 else 0.05
        outline = [(a + s / 2, 0.14), (b + s / 2, 0.14), (b - s / 2, 1.94), (a - s / 2, 1.94)]
        prism(f"wall_lo_{i}", outline, depth, (0, BACK - 0.005, 0), "Lacquer", bevel=0.01, rot=(math.pi / 2, 0, 0))
    # LED seams between some panels, following the shear
    for i in (2, 5):
        x = x0 + i * step
        s = shear if i % 2 == 0 else -shear
        led_run(f"seam_{i}", [(x + s / 2, BACK - 0.03, 0.16), (x - s / 2, BACK - 0.03, 1.92)], "LED_Green", 0.016)
    # angular LED line running along the top of the band (as in the reference)
    y = BACK - 0.11
    led_run("wall_line", [(-3.25, y, 1.3), (-1.9, y, 1.3), (-1.55, y, 1.62), (1.45, y, 1.62), (1.8, y, 1.3), (3.25, y, 1.3)], "LED_Green", 0.02)
    rbox("wall_rail", (6.6, 0.03, 0.05), (0, BACK - 0.03, 1.985), "Aluminium", bevel=0.004)

    # slim upper band above the skills board
    for i in range(5):
        a, b = -3.3 + i * 1.32 + 0.02, -3.3 + (i + 1) * 1.32 - 0.02
        rbox(f"wall_hi_{i}", (b - a, 0.05 if i % 2 else 0.08, 0.26), ((a + b) / 2, BACK - 0.04, 4.42), "Lacquer", bevel=0.01)
    led_run("wall_line_hi", [(-3.25, BACK - 0.1, 4.26), (3.25, BACK - 0.1, 4.26)], "LED_Gold", 0.014)

    # vertical fins on the bay jambs with a broken LED line
    for side in (-1, 1):
        x = side * (BAY - 0.07)
        rbox(f"fin_{side}", (0.1, 0.36, 4.5), (x, JAMB + 0.2, 2.3), "Lacquer", bevel=0.014)
        fx, fy = side * (BAY - 0.125), JAMB + 0.015
        led_run(f"fin_led_{side}", [(fx, fy, 0.2), (fx, fy, 4.4)], "LED_Green", 0.014)

    # floating multi-level ceiling island above the desk
    tier1 = [(-3.3, JAMB), (-3.3, -0.9), (-2.6, -1.65), (2.6, -1.65), (3.3, -0.9), (3.3, JAMB)]
    prism("ceil_tier1", tier1, 0.12, (0, 0, 4.86), "Ivory", bevel=0.012)
    tier2 = [(-2.5, JAMB - 0.25), (-2.5, -0.55), (-1.95, -1.15), (1.95, -1.15), (2.5, -0.55), (2.5, JAMB - 0.25)]
    prism("ceil_tier2", tier2, 0.14, (0, 0, 4.72), "Lacquer", bevel=0.014)
    # LED perimeter tucked under each tier
    led_run("ceil_led1", [(x * 0.985, y * 0.985 if y < 0 else y - 0.03, 4.853) for x, y in tier1], "LED_Green", 0.016)
    led_run("ceil_led2", [(x * 0.97, y * 0.97 if y < 0 else y - 0.03, 4.713) for x, y in tier2], "LED_Gold", 0.012)
    # angular light graphic on the underside, echoing the reference ceiling
    led_run("ceil_graphic", [(-2.1, 0.5, 4.716), (-0.9, 0.5, 4.716), (-0.5, 0.05, 4.716), (0.5, 0.05, 4.716), (0.9, 0.5, 4.716), (2.1, 0.5, 4.716)], "LED_Green", 0.014)
    # recessed downlights and suspension rods
    for x in (-1.5, -0.5, 0.5, 1.5):
        cyl(f"downlight_{x}", 0.055, 0.02, (x, -0.55, 4.715), "Aluminium", verts=24)
        cyl(f"downlight_lens_{x}", 0.04, 0.006, (x, -0.55, 4.704), "LED_White", verts=24)
    for x in (-2.7, 2.7):
        for y in (-0.4, 0.6):
            cyl(f"rod_{x}_{y}", 0.008, 0.7, (x, y, 5.33), "Aluminium", verts=10)
    # central air vent slats (a small architectural detail from the reference)
    for i in range(6):
        rbox(f"vent_{i}", (0.5, 0.012, 0.004), (0, 0.2 + i * 0.03, 4.716), "Graphite", bevel=0.0)


# ───────────────────────── desk ─────────────────────────

def build_desk():
    top = [(-2.3, 0.62), (-2.3, -0.3), (-1.85, -0.62), (1.85, -0.62), (2.3, -0.3), (2.3, 0.62)]
    prism("desk_top", top, 0.045, (0, 0, DESK_H - 0.045), "Oak", bevel=0.006, segments=4)
    # steel frame under the top
    for y in (-0.42, 0.45):
        rbox(f"desk_rail_{y}", (4.1, 0.04, 0.05), (0, y, DESK_H - 0.07), "Graphite", bevel=0.004)
    for x in (-1.2, 0, 1.2):
        rbox(f"desk_cross_{x}", (0.04, 0.84, 0.04), (x, 0.01, DESK_H - 0.07), "Graphite", bevel=0.004)
    # blade legs: tapered profile, extruded across the desk width
    leg = [(-0.52, 0.0), (0.52, 0.0), (0.46, 0.05), (0.24, 0.69), (-0.24, 0.69), (-0.46, 0.05)]
    for side in (-1, 1):
        x = side * 2.02
        prism(f"desk_leg_{side}", leg, 0.08, (x - 0.04, 0.04, 0), "Lacquer", bevel=0.012, rot=(math.pi / 2, 0, math.pi / 2))
        rbox(f"desk_foot_{side}", (0.1, 1.12, 0.022), (x, 0.04, 0.011), "Graphite", bevel=0.006)
        rbox(f"desk_leg_inlay_{side}", (0.006, 0.012, 0.46), (x - side * 0.045, 0.04, 0.36), "LED_Green", bevel=0.0)
    # modesty panel with a gold eight-pointed star
    rbox("desk_modesty", (3.7, 0.022, 0.42), (0, 0.52, 0.44), "Lacquer", bevel=0.008)
    star8("desk_star", 0.15, (0, 0.505, 0.44))
    rbox("desk_tray", (2.6, 0.14, 0.05), (0, 0.4, 0.63), "Graphite", bevel=0.006)
    # drawer pedestal
    rbox("drawer_body", (0.52, 0.6, 0.56), (-1.55, -0.02, 0.33), "Lacquer", bevel=0.012)
    for i in range(3):
        z = 0.14 + i * 0.185
        rbox(f"drawer_front_{i}", (0.49, 0.014, 0.165), (-1.55, -0.325, z + 0.05), "Lacquer", bevel=0.006)
        rbox(f"drawer_pull_{i}", (0.22, 0.008, 0.008), (-1.55, -0.336, z + 0.11), "LED_Green", bevel=0.0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(f"drawer_wheel_{sx}_{sy}", 0.022, 0.02, (-1.55 + sx * 0.2, -0.02 + sy * 0.24, 0.025), "Rubber", rot=(0, math.pi / 2, 0), verts=14)
    # LED strip following the chamfered front edge
    z = DESK_H - 0.058
    led_run("desk_led", [(-2.28, -0.3, z), (-1.84, -0.6, z), (1.84, -0.6, z), (2.28, -0.3, z)], "LED_Green", 0.012)
    # cable grommets
    for x in (-0.95, 0.95):
        torus(f"grommet_{x}", 0.03, 0.006, (x, 0.5, DESK_H + 0.002), "Graphite", major_segments=20, minor_segments=6)
    # monitor riser
    rbox("riser", (1.3, 0.28, 0.024), (0, 0.3, DESK_H + 0.092), "Lacquer", bevel=0.008)
    for x in (-0.58, 0.58):
        rbox(f"riser_foot_{x}", (0.03, 0.26, 0.08), (x, 0.3, DESK_H + 0.04), "Lacquer", bevel=0.006)
    rbox("riser_led", (1.2, 0.006, 0.006), (0, 0.165, DESK_H + 0.078), "LED_Gold", bevel=0.0)


# ───────────────────────── monitors ─────────────────────────

def monitor(name, width, height, loc, rot_z):
    with Assembly(name, loc, rot_z):
        rbox(name + "_bezel", (width + 0.03, 0.022, height + 0.03), (0, 0, 0), "Graphite", bevel=0.007, segments=3)
        rbox(name + "_back", (width * 0.62, 0.04, height * 0.6), (0, 0.028, -0.01), "Graphite", bevel=0.016, segments=3)
        rbox(name + "_chin", (0.06, 0.004, 0.006), (0, -0.012, -height / 2 - 0.006), "LED_White", bevel=0.0)
        rbox(name + "_vesa", (0.12, 0.016, 0.12), (0, 0.055, 0), "Aluminium", bevel=0.004)
        screen("Screen_" + name[-1].upper(), width, height, (0, -0.0125, 0))
        for i in range(12):
            rbox(name + '_vent', (0.004, 0.002, 0.065), ((i - 5.5) * 0.018, 0.049, height * 0.12), 'Rubber', bevel=0.001)
        for sx in (-1, 1):
            for sz in (-1, 1):
                cyl(name + '_vesa_screw', 0.004, 0.003, (sx * 0.045, 0.065, sz * 0.045), 'Graphite', rot=(math.pi / 2, 0, 0), verts=12)


def build_monitors():
    base_z = DESK_H + 0.104
    centre_z = base_z + 0.62
    monitor("mon_c", 1.4, 0.7875, (0, 0.3, centre_z), 0.0)
    # centre stand: neck, hinge and a V-shaped foot
    rbox("stand_neck", (0.09, 0.03, 0.5), (0, 0.365, base_z + 0.3), "Aluminium", bevel=0.01)
    cyl("stand_hinge", 0.03, 0.12, (0, 0.36, centre_z - 0.06), "Graphite", rot=(0, math.pi / 2, 0), verts=20)
    for side in (-1, 1):
        foot = rbox(f"stand_foot_{side}", (0.42, 0.07, 0.016), (side * 0.17, 0.3, base_z + 0.008), "Aluminium", bevel=0.006)
        foot.rotation_euler = Euler((0, 0, side * 0.42))
    # light bar on top of the centre monitor
    cyl("lightbar", 0.014, 0.6, (0, 0.27, centre_z + 0.421), "Graphite", rot=(0, math.pi / 2, 0), verts=16)
    rbox("lightbar_led", (0.54, 0.006, 0.006), (0, 0.262, centre_z + 0.409), "LED_White", bevel=0.0)
    rbox("lightbar_clip", (0.08, 0.05, 0.02), (0, 0.3, centre_z + 0.409), "Graphite", bevel=0.005)

    # side monitors on gas-spring arms, angled toward the seat
    for side, key in ((-1, "l"), (1, "r")):
        x, y = side * 1.3, 0.06
        rot = -side * 0.52
        monitor("mon_" + key, 1.3, 0.73125, (x, y, centre_z), rot)
        pole = (side * 0.92, 0.52, 0)
        cyl(f"arm_pole_{key}", 0.022, 0.7, (pole[0], pole[1], DESK_H + 0.35), "Aluminium", verts=18)
        rbox(f"arm_clamp_{key}", (0.09, 0.11, 0.05), (pole[0], pole[1] + 0.03, DESK_H + 0.005), "Graphite", bevel=0.008)
        elbow = (side * 1.12, 0.36, centre_z + 0.02)
        back = (x + math.sin(rot) * -0.07, y + math.cos(rot) * 0.07, centre_z)
        beam(f"arm_a_{key}", (pole[0], pole[1], centre_z + 0.02), elbow, 0.04, 0.03, "Aluminium", bevel=0.008)
        beam(f"arm_b_{key}", elbow, back, 0.04, 0.03, "Aluminium", bevel=0.008)
        cyl(f"arm_joint_{key}", 0.028, 0.05, elbow, "Graphite", verts=18)
        cyl(f"arm_collar_{key}", 0.03, 0.05, (pole[0], pole[1], centre_z + 0.02), "Graphite", verts=18)


# ───────────────────────── peripherals ─────────────────────────

KEY_ROWS = [
    [1.0] * 15,
    [1.5] + [1.0] * 12 + [1.5],
    [1.75] + [1.0] * 11 + [2.25],
    [2.25] + [1.0] * 10 + [2.75],
    [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25],
]


def build_keyboard():
    u, gap = 0.0188, 0.0022
    width = 15 * u
    with Assembly("keyboard", (-0.12, -0.3, DESK_H + 0.004), scale=1.55):
        PARENT[0].rotation_euler = Euler((math.radians(4.5), 0, 0))
        rbox("kb_case", (width + 0.018, 5 * u + 0.018, 0.022), (0, 0, 0.011), "Lacquer", bevel=0.007, segments=3)
        rbox("kb_plate", (width + 0.002, 5 * u + 0.002, 0.004), (0, 0, 0.0225), "LED_Green", bevel=0.0)
        rbox("kb_badge", (0.03, 0.004, 0.006), (width / 2 - 0.03, -(5 * u) / 2 - 0.0085, 0.012), "Gold", bevel=0.0)
        for r, row in enumerate(KEY_ROWS):
            x = -width / 2
            y = (2 - r) * u
            for c, w in enumerate(row):
                kw = w * u - gap
                accent = (r == 0 and c == 0) or (r == 2 and c == len(row) - 1)
                mat = "LED_Gold" if accent else ("KeyDark" if (w != 1.0 and w < 6) else "KeyWhite")
                rgb = ("RGB_Red", "RGB_Violet", "RGB_Blue", "RGB_Green")[min(3, int((x + width / 2) / width * 4))]
                rbox("kb_rgb_light", (kw + 0.0006, u - gap + 0.0006, 0.003), (x + w * u / 2, y, 0.0245), rgb, bevel=0.0008)
                # tapered keycap: top face smaller than the base
                bm = bmesh.new()
                bmesh.ops.create_cube(bm, size=1.0)
                bmesh.ops.scale(bm, vec=(kw, u - gap, 0.0095), verts=bm.verts)
                top = [v for v in bm.verts if v.co.z > 0]
                bmesh.ops.scale(bm, vec=((kw - 0.004) / kw, 0.8, 1.0), verts=top)
                key = new_object("key", bm, (x + w * u / 2, y, 0.0295))
                link(finish(key, 0.0012, 2), mat)
                x += w * u
        # one quad over the keycaps; the app draws the legends onto it
        screen("Key_Legends", width, 5 * u, (0, 0, 0.0349), rot=(-math.pi / 2, 0, 0))
        for sx in (-1, 1):
            cyl(f"kb_foot_{sx}", 0.008, 0.006, (sx * (width / 2 - 0.02), 0.035, 0.0), "Rubber", verts=12)


def build_mouse_and_pad():
    rbox("mousepad", (1.05, 0.44, 0.004), (0.02, -0.3, DESK_H + 0.002), "FabricDark", bevel=0.002)
    led_run("pad_edge", [(-0.5, -0.518, DESK_H + 0.0035), (0.54, -0.518, DESK_H + 0.0035)], "LED_Green", 0.004)
    star8("pad_star", 0.035, (-0.42, -0.46, DESK_H + 0.0045), "Gold", thickness=0.003, depth=0.001, rot=(-math.pi / 2, 0, 0))
    with Assembly("mouse", (0.44, -0.3, DESK_H + 0.004), 0.12, scale=1.5):
        sphere("mouse_body", 1.0, (0, 0, 0.0), "Lacquer", scale=(0.032, 0.06, 0.036), cut_below=0.0)
        sphere("mouse_grip", 1.0, (0, -0.004, 0.0), "Graphite", scale=(0.0335, 0.05, 0.02), cut_below=0.0)
        rbox("mouse_split", (0.0012, 0.05, 0.004), (0, 0.03, 0.03), "Graphite", bevel=0.0)
        cyl("mouse_wheel", 0.009, 0.007, (0, 0.03, 0.03), "Rubber", rot=(0, math.pi / 2, 0), verts=16)
        torus("mouse_glow", 0.03, 0.002, (0, -0.004, 0.003), "LED_Green", scale=(1.0, 1.75, 1.0), major_segments=28, minor_segments=6)
    # wireless dock
    cyl("dock_base", 0.03, 0.01, (0.62, -0.12, DESK_H + 0.005), "Graphite", verts=20)
    torus("dock_ring", 0.026, 0.0025, (0.62, -0.12, DESK_H + 0.011), "LED_Gold", major_segments=24, minor_segments=6)


def build_headset():
    with Assembly("headset", (-1.2, -0.12, DESK_H), scale=1.25):
        cyl("hs_base", 0.075, 0.016, (0, 0, 0.008), "Aluminium", verts=28, bevel=0.003)
        torus("hs_base_led", 0.068, 0.0025, (0, 0, 0.004), "LED_Green", major_segments=28, minor_segments=6)
        cyl("hs_pole", 0.009, 0.27, (0, 0, 0.15), "Aluminium", verts=14)
        rbox("hs_hook", (0.03, 0.13, 0.016), (0, 0, 0.288), "Aluminium", bevel=0.006)
        # headband: half torus, with a padded inner band
        for radius, minor, mat in ((0.1, 0.011, "Lacquer"), (0.088, 0.009, "FabricDark")):
            torus("hs_band", radius, minor, (0, 0, 0.175), mat, rot=(math.pi / 2, 0, math.pi / 2), major_segments=24, minor_segments=8, sweep=math.pi)
        for side in (-1, 1):
            y = side * 0.1
            cyl(f"hs_yoke_{side}", 0.006, 0.07, (0, y, 0.21), "Aluminium", verts=10)
            cyl(f"hs_cup_{side}", 0.048, 0.034, (0, y, 0.165), "Lacquer", rot=(math.pi / 2, 0, 0), verts=28, bevel=0.006)
            torus(f"hs_pad_{side}", 0.036, 0.013, (0, y - side * 0.02, 0.165), "FabricDark", rot=(math.pi / 2, 0, 0), major_segments=24, minor_segments=8)
            torus(f"hs_led_{side}", 0.036, 0.0025, (0, y + side * 0.018, 0.165), "LED_Green", rot=(math.pi / 2, 0, 0), major_segments=24, minor_segments=6)


def build_microphone():
    clamp = Vector((1.25, 0.56, DESK_H))
    elbow = Vector((1.05, 0.42, DESK_H + 0.52))
    wrist = Vector((0.72, 0.02, DESK_H + 0.5))
    rbox("mic_clamp", (0.07, 0.09, 0.06), clamp + Vector((0, 0.02, -0.01)), "Graphite", bevel=0.008)
    cyl("mic_post", 0.014, 0.08, clamp + Vector((0, 0, 0.05)), "Aluminium", verts=14)
    for name, a, b in (("mic_arm_a", clamp + Vector((0, 0, 0.09)), elbow), ("mic_arm_b", elbow, wrist)):
        beam(name, a, b, 0.03, 0.022, "Lacquer", bevel=0.007)
        offset = Vector((0, 0, 0.028))
        beam(name + "_spring", a + offset, b + offset, 0.008, 0.008, "Aluminium", bevel=0.0)
    for name, p in (("mic_joint_a", clamp + Vector((0, 0, 0.09))), ("mic_joint_b", elbow), ("mic_joint_c", wrist)):
        cyl(name, 0.022, 0.04, p, "Graphite", rot=(0, math.pi / 2, 0.6), verts=18)
    # capsule in a shock mount, with a pop filter
    with Assembly("mic", wrist + Vector((-0.02, -0.03, -0.13)), scale=1.3):
        PARENT[0].rotation_euler = Euler((math.radians(18), 0, 0.2))
        cyl("mic_body", 0.027, 0.13, (0, 0, 0), "Graphite", verts=24, bevel=0.004)
        cyl("mic_grille", 0.0285, 0.06, (0, 0, 0.045), "Aluminium", verts=24)
        sphere("mic_cap", 0.0285, (0, 0, 0.075), "Aluminium", cut_below=0.0)
        torus("mic_band", 0.0282, 0.003, (0, 0, 0.012), "Gold", major_segments=24, minor_segments=6)
        cyl("mic_led", 0.0275, 0.004, (0, 0, -0.03), "LED_Green", verts=24)
        for z in (-0.03, 0.03):
            torus(f"mic_mount_{z}", 0.045, 0.004, (0, 0, z), "Lacquer", major_segments=28, minor_segments=6)
        for i in range(6):
            a = i * math.tau / 6
            beam(f"mic_cord_{i}", (math.cos(a) * 0.045, math.sin(a) * 0.045, -0.03), (math.cos(a + 0.5) * 0.045, math.sin(a + 0.5) * 0.045, 0.03), 0.002, 0.002, "Rubber", bevel=0.0)
        cyl("mic_pop", 0.058, 0.004, (0, -0.075, 0.03), "FabricDark", rot=(math.pi / 2, 0, 0), verts=28)
        torus("mic_pop_rim", 0.058, 0.004, (0, -0.075, 0.03), "Graphite", rot=(math.pi / 2, 0, 0), major_segments=28, minor_segments=6)
        beam("mic_pop_arm", (0.03, -0.075, -0.02), (0.03, 0, -0.04), 0.004, 0.004, "Graphite", bevel=0.0)
    tube("mic_cable", [tuple(wrist), tuple(elbow + Vector((0.02, 0.02, -0.03))), tuple(clamp + Vector((0.03, 0.03, 0.2))), tuple(clamp + Vector((0.02, 0.05, 0.02)))], 0.004, "Rubber")


def build_accessories():
    # phone on a stand
    with Assembly("phone", (0.86, -0.02, DESK_H), -0.3, scale=1.4):
        rbox("phone_base", (0.09, 0.07, 0.008), (0, 0, 0.004), "Aluminium", bevel=0.003)
        rbox("phone_arm", (0.02, 0.008, 0.11), (0, 0.025, 0.06), "Aluminium", bevel=0.003, rot=(-0.25, 0, 0))
        rbox("phone_body", (0.075, 0.009, 0.155), (0, 0.0, 0.1), "Graphite", bevel=0.004, rot=(-0.25, 0, 0))
        rbox("phone_screen", (0.068, 0.002, 0.146), (0, -0.0062, 0.1012), "Graphite", bevel=0.0, rot=(-0.25, 0, 0))
        screen("Panel_Phone", 0.066, 0.144, (0, -0.00765, 0.10157), rot=(-0.25, 0, 0))
    # mug
    lathe("mug", [(0.0, 0.0), (0.036, 0.0), (0.04, 0.012), (0.042, 0.1), (0.038, 0.1), (0.036, 0.014), (0.0, 0.012)], (-0.78, -0.42, DESK_H), "Lacquer", steps=28)
    torus("mug_handle", 0.026, 0.006, (-0.825, -0.42, DESK_H + 0.055), "Lacquer", rot=(math.pi / 2, 0, 0), major_segments=20, minor_segments=8)
    cyl("mug_coaster", 0.052, 0.004, (-0.78, -0.42, DESK_H + 0.002), "Gold", verts=24)
    cyl('coffee_surface', 0.036, 0.001, (-0.78, -0.42, DESK_H + 0.083), 'Coffee', verts=40)
    # plant
    lathe("pot", [(0.0, 0.0), (0.06, 0.0), (0.085, 0.14), (0.078, 0.14), (0.056, 0.012), (0.0, 0.012)], (-2.05, 0.32, DESK_H), "Lacquer", steps=28)
    for i in range(9):
        a = i * 2.4
        tip = (-2.05 + math.cos(a) * 0.05, 0.32 + math.sin(a) * 0.05, DESK_H + 0.2 + (i % 3) * 0.06)
        tube(f'plant_stem_{i}', [(-2.05, 0.32, DESK_H + 0.13), tip], 0.002, 'Foliage')
        sphere(f"leaf_{i}", 0.07, tip, "Foliage", scale=(0.32, 0.65, 1.5), rot=(math.cos(a) * 0.5, math.sin(a) * 0.5, a))
    # vertical RGB light bars at the back corners
    for side, mat in ((-1, "LED_Green"), (1, "LED_Gold")):
        cyl(f"bar_base_{side}", 0.04, 0.012, (side * 2.12, 0.46, DESK_H + 0.006), "Graphite", verts=20)
        cyl(f"bar_{side}", 0.013, 0.46, (side * 2.12, 0.46, DESK_H + 0.24), mat, verts=14)
        cyl(f"bar_cap_{side}", 0.015, 0.012, (side * 2.12, 0.46, DESK_H + 0.476), "Graphite", verts=14)
    # tidy cable runs down to the tray and floor
    tube("cable_mon", [(0, 0.39, DESK_H + 0.5), (0.02, 0.44, DESK_H + 0.2), (0.3, 0.5, DESK_H + 0.02), (0.95, 0.5, DESK_H - 0.03)], 0.005, "Rubber")
    tube("cable_floor", [(0.95, 0.5, DESK_H - 0.03), (1.0, 0.44, 0.62), (1.3, 0.5, 0.3), (1.9, 0.62, 0.03), (2.6, 0.8, 0.02)], 0.007, "Rubber")
    rbox("power_strip", (0.34, 0.06, 0.04), (0.3, 0.4, 0.675), "Lacquer", bevel=0.006)
    rbox("power_led", (0.012, 0.004, 0.012), (0.44, 0.368, 0.675), "LED_Red", bevel=0.0)


def build_desk_extras():
    """A designer's working desk: speakers, pen tablet, macro pad, notebook, swatches."""
    # bookshelf speakers at the desk ends, toed in toward the seat
    for side in (-1, 1):
        with Assembly(f"speaker_{side}", (side * 2.06, 0.06, DESK_H), -side * 0.38):
            rbox("spk_pad", (0.12, 0.14, 0.008), (0, 0, 0.004), "Rubber", bevel=0.002)
            rbox("spk_body", (0.125, 0.15, 0.21), (0, 0, 0.113), "Lacquer", bevel=0.014, segments=3)
            rbox("spk_baffle", (0.105, 0.004, 0.19), (0, -0.076, 0.113), "Graphite", bevel=0.01)
            cyl("spk_woofer", 0.04, 0.006, (0, -0.079, 0.08), "Rubber", rot=(math.pi / 2, 0, 0), verts=28)
            sphere("spk_cap", 0.016, (0, -0.078, 0.08), "Aluminium", scale=(1, 0.5, 1))
            torus("spk_ring", 0.042, 0.0025, (0, -0.081, 0.08), "LED_Green", rot=(math.pi / 2, 0, 0), major_segments=28, minor_segments=6)
            cyl("spk_tweeter", 0.017, 0.005, (0, -0.079, 0.165), "Aluminium", rot=(math.pi / 2, 0, 0), verts=20)
            cyl("spk_knob", 0.008, 0.008, (0.036, -0.08, 0.2), "Gold", rot=(math.pi / 2, 0, 0), verts=14)

    # macro pad left of the keyboard
    with Assembly("macropad", (-0.66, -0.2, DESK_H + 0.004), 0.16):
        rbox("macro_body", (0.125, 0.09, 0.016), (0, 0, 0.008), "Lacquer", bevel=0.005)
        for i in range(6):
            mat = ("LED_Green", "KeyWhite", "LED_Gold", "KeyWhite", "LED_Red", "KeyDark")[i]
            rbox(f"macro_key_{i}", (0.03, 0.03, 0.007), ((i % 3 - 1) * 0.036, (i // 3 - 0.5) * 0.036, 0.0195), mat, bevel=0.003)
        cyl("macro_dial", 0.011, 0.012, (0.048, 0.03, 0.022), "Aluminium", verts=18, bevel=0.002)

    # wrist rest in front of the keyboard
    rbox("wrist_rest", (0.44, 0.07, 0.018), (-0.12, -0.44, DESK_H + 0.013), "FabricGreen", bevel=0.009, segments=3)

    # pen tablet with stylus, right of the mouse
    with Assembly("tablet", (1.24, -0.32, DESK_H), -0.14):
        rbox("tab_body", (0.37, 0.25, 0.008), (0, 0, 0.004), "Graphite", bevel=0.004)
        rbox("tab_surface", (0.3, 0.2, 0.001), (0.022, 0, 0.0085), "FabricDark", bevel=0.0)
        screen("Panel_Tablet", 0.3, 0.2, (0.022, 0, 0.0093), rot=(-math.pi / 2, 0, 0))
        for i in range(4):
            rbox(f"tab_key_{i}", (0.02, 0.03, 0.002), (-0.158, (i - 1.5) * 0.045, 0.009), "KeyDark", bevel=0.001)
        rbox("tab_led", (0.004, 0.02, 0.001), (-0.176, 0.105, 0.0085), "LED_Green", bevel=0.0)
        cyl("stylus", 0.0045, 0.15, (0.06, -0.02, 0.0135), "Lacquer", rot=(math.pi / 2, 0, 0.7), verts=12)
        cyl("stylus_grip", 0.005, 0.04, (0.095, -0.062, 0.0135), "Rubber", rot=(math.pi / 2, 0, 0.7), verts=12)

    # colour swatch fan
    for i, mat in enumerate(("Umber", "Gold", "FabricGreen", "ForestPanel", "KeyDark", "Lacquer")):
        with Assembly(f"swatch_{i}", (1.72, -0.5, DESK_H + 0.001 + i * 0.0022), 0.9 - i * 0.2):
            rbox("swatch", (0.045, 0.15, 0.002), (0, 0.065, 0), mat, bevel=0.0006)
    cyl("swatch_rivet", 0.006, 0.016, (1.72, -0.5, DESK_H + 0.008), "Aluminium", verts=12)

    # sketchbook with a pen, and a pen cup
    with Assembly("sketchbook", (-1.66, -0.36, DESK_H), 0.12):
        rbox("book_pages", (0.2, 0.275, 0.014), (0, 0, 0.008), "Ivory", bevel=0.002)
        rbox("book_cover", (0.206, 0.28, 0.003), (0, 0, 0.0165), "Umber", bevel=0.001)
        rbox("book_band", (0.012, 0.281, 0.0035), (0.07, 0, 0.0167), "Gold", bevel=0.0)
        cyl("book_pen", 0.004, 0.14, (-0.135, 0.01, 0.004), "Gold", rot=(math.pi / 2, 0, -0.08), verts=14)
        # the app writes the cover lettering onto this quad
        screen("Note_Cover", 0.2, 0.275, (0, 0, 0.0186), rot=(-math.pi / 2, 0, 0))
    lathe("pen_cup", [(0.0, 0.0), (0.038, 0.0), (0.04, 0.1), (0.035, 0.1), (0.033, 0.008), (0.0, 0.008)], (-1.9, -0.06, DESK_H), "Graphite", steps=24)
    for i, mat in enumerate(("Gold", "Lacquer", "Umber", "FabricGreen", "Aluminium")):
        a = i * 1.26
        base = Vector((-1.9 + math.cos(a) * 0.012, -0.06 + math.sin(a) * 0.012, DESK_H + 0.01))
        tip = base + Vector((math.cos(a) * 0.03, math.sin(a) * 0.03, 0.15 + (i % 2) * 0.02))
        tube(f"cup_pen_{i}", [tuple(base), tuple(tip)], 0.004, mat)


# ───────────────────────── gaming PC ─────────────────────────

def build_pc():
    w, d, h = 0.5, 0.23, 0.52  # length (X), width (Y), height (Z); glass faces -Y
    # Dedicated side stand keeps the case visible and clear of the right screen.
    rbox("pc_stand_top", (0.78, 0.72, 0.035), (2.68, -0.22, DESK_H - 0.0175), "Oak", bevel=0.008)
    for dx in (-0.31, 0.31):
        rbox("pc_stand_leg", (0.04, 0.58, DESK_H - 0.035), (2.68 + dx, -0.22, (DESK_H - 0.035) / 2), "Lacquer", bevel=0.008)
    with Assembly("pc", (2.68, -0.22, DESK_H + 0.018), 0.3, scale=1.1):
        for sx in (-1, 1):
            for sy in (-1, 1):
                cyl("pc_foot", 0.016, 0.014, (sx * (w / 2 - 0.04), sy * (d / 2 - 0.03), -0.007), "Rubber", verts=14)
        rbox("pc_floor", (w, d, 0.014), (0, 0, 0.007), "Lacquer", bevel=0.005)
        rbox("pc_roof", (w, d, 0.014), (0, 0, h - 0.007), "Lacquer", bevel=0.005)
        rbox("pc_rear", (0.014, d, h), (-w / 2 + 0.007, 0, h / 2), "Lacquer", bevel=0.005)
        rbox("pc_front", (0.014, d, h), (w / 2 - 0.007, 0, h / 2), "Lacquer", bevel=0.005)
        rbox("pc_side", (w, 0.012, h), (0, d / 2 - 0.006, h / 2), "Lacquer", bevel=0.005)
        rbox("pc_glass", (w - 0.012, 0.005, h - 0.012), (0, -d / 2 + 0.0025, h / 2), "Glass", bevel=0.002)
        for sx in (-1, 1):
            for sz in (-1, 1):
                cyl("pc_thumb", 0.008, 0.008, (sx * (w / 2 - 0.03), -d / 2 - 0.002, h / 2 + sz * (h / 2 - 0.03)), "Gold", rot=(math.pi / 2, 0, 0), verts=12)
        # front panel vents and a gold star badge
        for i in range(9):
            rbox("pc_vent", (0.004, d * 0.7, 0.006), (w / 2 + 0.001, 0, 0.09 + i * 0.04), "Graphite", bevel=0.0)
        eagle_badge('pc_eagle', 0.12, (0, -d / 2 - 0.004, 0.067), rot=(math.pi / 2, 0, 0))
        # PSU shroud
        rbox("pc_shroud", (w - 0.03, d - 0.03, 0.1), (0, 0.004, 0.064), "Graphite", bevel=0.006)
        rbox("pc_shroud_led", (w - 0.06, 0.004, 0.004), (0, -d / 2 + 0.022, 0.115), "LED_Green", bevel=0.0)
        # motherboard with heatsinks
        board_y = d / 2 - 0.022
        rbox("pc_board", (0.3, 0.006, 0.31), (-0.06, board_y, 0.29), "PCB", bevel=0.002)
        for i in range(7):
            rbox("pc_vrm", (0.012, 0.03, 0.09), (-0.185 + i * 0.016, board_y - 0.018, 0.39), "Aluminium", bevel=0.002)
        rbox("pc_vrm_top", (0.11, 0.03, 0.01), (-0.137, board_y - 0.018, 0.44), "Aluminium", bevel=0.002)
        # CPU water block
        cyl("pc_block", 0.036, 0.024, (-0.07, board_y - 0.018, 0.34), "Aluminium", rot=(math.pi / 2, 0, 0), verts=28, bevel=0.003)
        torus("pc_block_led", 0.03, 0.003, (-0.07, board_y - 0.032, 0.34), "LED_Green", rot=(math.pi / 2, 0, 0), major_segments=28, minor_segments=6)
        star8("pc_block_star", 0.016, (-0.07, board_y - 0.0315, 0.34), "Gold", thickness=0.002, depth=0.002)
        # memory with lit tops
        for i in range(4):
            x = 0.0 + i * 0.014
            rbox("pc_ram", (0.006, 0.03, 0.13), (x, board_y - 0.02, 0.35), "Graphite", bevel=0.001)
            rbox("pc_ram_led", (0.006, 0.03, 0.01), (x, board_y - 0.02, 0.42), "LED_Gold" if i % 2 else "LED_Green", bevel=0.0)
        # vertically mounted graphics card facing the glass, three fans
        gy = -0.02
        rbox("pc_gpu", (0.3, 0.036, 0.11), (-0.05, gy, 0.19), "Graphite", bevel=0.006)
        rbox("pc_gpu_plate", (0.3, 0.004, 0.11), (-0.05, gy + 0.02, 0.19), "Aluminium", bevel=0.002)
        rbox("pc_gpu_led", (0.26, 0.004, 0.005), (-0.05, gy - 0.019, 0.249), "LED_Gold", bevel=0.0)
        for i in range(3):
            fan(f"gpu{i}", 0.038, (-0.145 + i * 0.095, gy - 0.02, 0.186), (math.pi / 2, 0, 0), "LED_Gold" if i == 1 else "LED_Green")
        # side intake fans facing the glass
        for i in range(3):
            fan(f"side{i}", 0.052, (0.165, 0.0, 0.2 + i * 0.118 - 0.02), (math.pi / 2, 0, 0), ("LED_Green", "LED_Gold", "LED_Green")[i])
        # top radiator
        rbox("pc_rad", (0.36, d - 0.07, 0.028), (-0.02, 0.0, h - 0.034), "Graphite", bevel=0.004)
        for i in range(16):
            rbox("pc_fin", (0.002, d - 0.08, 0.02), (-0.19 + i * 0.022, 0.0, h - 0.034), "Aluminium", bevel=0.0)
        # reservoir with glowing coolant
        cyl("pc_res", 0.028, 0.2, (-0.2, -0.03, 0.3), "Glass", verts=24)
        cyl("pc_res_liquid", 0.022, 0.15, (-0.2, -0.03, 0.285), "LED_Green", verts=20)
        for z in (0.2, 0.4):
            cyl("pc_res_cap", 0.03, 0.016, (-0.2, -0.03, z), "Aluminium", verts=24, bevel=0.002)
        # hard-line tubing
        tube("pc_tube_a", [(-0.2, -0.03, 0.408), (-0.2, -0.03, 0.455), (-0.12, 0.02, 0.47), (-0.07, 0.06, 0.47)], 0.006, "LED_Green", smooth=False)
        tube("pc_tube_b", [(-0.07, board_y - 0.03, 0.34), (-0.07, 0.03, 0.34), (-0.07, 0.03, 0.47)], 0.006, "LED_Green", smooth=False)
        tube("pc_tube_c", [(-0.2, -0.03, 0.192), (-0.2, -0.03, 0.15), (-0.12, 0.03, 0.13)], 0.006, "LED_Green", smooth=False)
        # sleeved cables from the shroud to the card and the board
        for i in range(4):
            tube(f"pc_cable_{i}", [(0.06 + i * 0.008, -0.01, 0.114), (0.07 + i * 0.008, -0.03, 0.16), (0.06 + i * 0.008, -0.01, 0.23), (0.04, 0.02, 0.26)], 0.003, "FabricGreen" if i % 2 else "KeyWhite")
        led_run("pc_frame_led", [(-w / 2 + 0.02, -d / 2 + 0.016, h - 0.022), (w / 2 - 0.02, -d / 2 + 0.016, h - 0.022)], "LED_Green", 0.005)
        led_run("pc_frame_led_v", [(w / 2 - 0.022, -d / 2 + 0.016, 0.13), (w / 2 - 0.022, -d / 2 + 0.016, h - 0.022)], "LED_Green", 0.005)


# ───────────────────────── gaming chair ─────────────────────────

def build_chair():
    with Assembly("chair", (-1.55, -1.25, 0.016), math.radians(-34)):
        # five-star base with twin casters
        cyl("ch_hub", 0.045, 0.06, (0, 0, 0.11), "Lacquer", verts=24, bevel=0.006)
        spoke = [(0.0, -0.028), (0.34, -0.016), (0.34, 0.016), (0.0, 0.028)]
        for i in range(5):
            a = i * math.tau / 5 + 0.3
            with Assembly(f"ch_spoke_{i}", (0, 0, 0)):
                PARENT[0].rotation_euler = Euler((0, 0, a))
                prism("ch_spoke", spoke, 0.03, (0, 0, 0.085), "Lacquer", bevel=0.007)
                rbox("ch_spoke_led", (0.2, 0.004, 0.004), (0.2, 0, 0.117), "LED_Green", bevel=0.0)
                rbox("ch_fork", (0.034, 0.05, 0.04), (0.33, 0, 0.065), "Graphite", bevel=0.006)
                for sy in (-1, 1):
                    cyl("ch_wheel", 0.03, 0.018, (0.33, sy * 0.014, 0.03), "Rubber", rot=(math.pi / 2, 0, 0), verts=20, bevel=0.003)
        # gas lift
        cyl("ch_lift_cover", 0.036, 0.14, (0, 0, 0.2), "Graphite", radius_top=0.03, verts=22)
        cyl("ch_lift", 0.022, 0.16, (0, 0, 0.33), "Aluminium", verts=18)
        rbox("ch_mech", (0.26, 0.3, 0.05), (0, 0.02, 0.42), "Graphite", bevel=0.01)
        cyl("ch_lever", 0.006, 0.16, (0.19, 0.04, 0.41), "Graphite", rot=(0, math.pi / 2, 0), verts=10)
        # seat: upholstered pad inside a lacquered shell with bolsters
        rbox("ch_seat_shell", (0.54, 0.52, 0.06), (0, 0.02, 0.47), "Lacquer", bevel=0.022, segments=3)
        rbox("ch_seat_pad", (0.42, 0.46, 0.08), (0, 0.03, 0.525), "FabricWhite", bevel=0.032, segments=4)
        rbox("ch_seat_stripe", (0.1, 0.4, 0.082), (0, 0.03, 0.526), "FabricGreen", bevel=0.03, segments=3)
        # Upholstery piping and double seams, sized in millimetres.
        tube('seat_piping', [(-0.18, -0.17, 0.56), (-0.19, 0.19, 0.56), (0.19, 0.19, 0.56), (0.18, -0.17, 0.56)], 0.0015, 'Thread')
        for side in (-1, 1):
            for i in range(22):
                rbox('seat_stitch', (0.001, 0.005, 0.001), (side * 0.065, -0.14 + i * 0.015, 0.568), 'Thread', bevel=0.0)
        for side in (-1, 1):
            bolster = rbox(f"ch_bolster_{side}", (0.085, 0.46, 0.11), (side * 0.25, 0.03, 0.535), "Lacquer", bevel=0.03, segments=4)
            bolster.rotation_euler = Euler((0, side * 0.3, 0))
        # backrest: shield silhouette with shoulder wings, tilted back
        shell = [(-0.2, 0.0), (0.2, 0.0), (0.27, 0.24), (0.25, 0.52), (0.31, 0.62), (0.28, 0.86), (0.15, 0.94), (-0.15, 0.94), (-0.28, 0.86), (-0.31, 0.62), (-0.25, 0.52), (-0.27, 0.24)]
        with Assembly("ch_back", (0, -0.24, 0.5)):
            PARENT[0].rotation_euler = Euler((math.radians(100), 0, 0))
            prism("ch_back_shell", shell, 0.06, (0, 0, -0.03), "Lacquer", bevel=0.02, segments=3)
            pad = [(x * 0.74, 0.07 + y * 0.84) for x, y in shell]
            prism("ch_back_pad", pad, 0.04, (0, 0, -0.06), "FabricWhite", bevel=0.016, segments=3)
            for side in (-1, 1):
                tube('back_seam', [(side * 0.16, 0.13, -0.061), (side * 0.18, 0.35, -0.061), (side * 0.17, 0.65, -0.061)], 0.0015, 'Thread')
            rbox("ch_back_stripe", (0.09, 0.62, 0.044), (0, 0.42, -0.042), "FabricGreen", bevel=0.014, segments=3)
            rbox("ch_head", (0.27, 0.15, 0.075), (0, 0.84, -0.085), "FabricGreen", bevel=0.034, segments=4)
            rbox("ch_lumbar", (0.34, 0.15, 0.075), (0, 0.22, -0.08), "FabricGreen", bevel=0.034, segments=4)
            for side in (-1, 1):
                rbox(f"ch_wing_slot_{side}", (0.05, 0.11, 0.07), (side * 0.19, 0.7, 0.0), "Graphite", bevel=0.016)
                rbox(f"ch_edge_led_{side}", (0.006, 0.42, 0.006), (side * 0.262, 0.26, 0.034), "LED_Green", bevel=0.0)
            eagle_badge('chair_eagle_back', 0.18, (0, 0.59, 0.032))
            eagle_badge('chair_eagle_headrest', 0.13, (0, 0.84, -0.1235), rot=(0, math.pi, 0))
        rbox("ch_hinge", (0.5, 0.06, 0.07), (0, -0.23, 0.5), "Graphite", bevel=0.016)
        # adjustable armrests
        for side in (-1, 1):
            x = side * 0.33
            rbox(f"ch_arm_bracket_{side}", (0.1, 0.05, 0.03), (side * 0.28, 0.02, 0.45), "Graphite", bevel=0.008)
            rbox(f"ch_arm_post_{side}", (0.04, 0.055, 0.22), (x, 0.02, 0.57), "Graphite", bevel=0.01)
            rbox(f"ch_arm_sleeve_{side}", (0.05, 0.065, 0.08), (x, 0.02, 0.52), "Lacquer", bevel=0.012)
            rbox(f"ch_arm_pad_{side}", (0.085, 0.27, 0.03), (x, 0.03, 0.695), "Rubber", bevel=0.013, segments=3)


# ───────────────────────── display shelving ─────────────────────────

def trophy(loc, kind):
    x, y, z = loc
    if kind == 0:  # cup
        lathe("cup", [(0.0, 0.0), (0.04, 0.0), (0.04, 0.012), (0.012, 0.02), (0.01, 0.08), (0.03, 0.1), (0.062, 0.2), (0.056, 0.2), (0.024, 0.104), (0.0, 0.1)], loc, "Gold", steps=24)
        for side in (-1, 1):
            torus("cup_handle", 0.028, 0.004, (x + side * 0.062, y, z + 0.15), "Gold", rot=(math.pi / 2, 0, 0), major_segments=16, minor_segments=6)
    elif kind == 1:  # glowing crystal award
        rbox("crystal_base", (0.1, 0.06, 0.024), (x, y, z + 0.012), "Graphite", bevel=0.004)
        ico("crystal", 0.07, (x, y, z + 0.13), "LED_Green", scale=(0.7, 0.5, 1.4))
    elif kind == 2:  # books
        for i, (mat, hgt) in enumerate((("Umber", 0.22), ("Lacquer", 0.19), ("ForestPanel", 0.24), ("Gold", 0.2), ("FabricDark", 0.21))):
            book = rbox("book", (0.034, 0.15, hgt), (x - 0.08 + i * 0.038, y, z + hgt / 2), mat, bevel=0.003)
            if i == 4:
                book.rotation_euler = Euler((0, -0.2, 0))
        # spine lettering for the four upright books, drawn by the app
        screen("Book_Spines", 0.148, 0.24, (x - 0.023, y - 0.0762, z + 0.12))
    elif kind == 3:  # globe
        cyl("globe_base", 0.045, 0.012, (x, y, z + 0.006), "Graphite", verts=20)
        cyl("globe_stem", 0.005, 0.05, (x, y, z + 0.035), "Gold", verts=10)
        sphere("globe", 0.07, (x, y, z + 0.13), "ForestPanel")
        torus("globe_ring", 0.082, 0.004, (x, y, z + 0.13), "Gold", rot=(0.4, 0.2, 0), major_segments=32, minor_segments=6)
    elif kind == 4:  # glass plaque on a gold base
        rbox("plaque_base", (0.16, 0.05, 0.02), (x, y, z + 0.01), "Gold", bevel=0.004)
        rbox("plaque", (0.14, 0.012, 0.18), (x, y, z + 0.11), "Glass", bevel=0.004)
        star8("plaque_star", 0.04, (x, y - 0.008, z + 0.12), "Gold", thickness=0.004, depth=0.002)
    elif kind == 5:  # vase with foliage
        lathe("vase", [(0.0, 0.0), (0.03, 0.0), (0.05, 0.06), (0.03, 0.14), (0.036, 0.17), (0.03, 0.17), (0.024, 0.14), (0.0, 0.01)], loc, "Umber", steps=24)
        for i in range(5):
            ico("vase_leaf", 0.04, (x + math.cos(i * 1.3) * 0.02, y + math.sin(i * 1.3) * 0.02, z + 0.22 + (i % 2) * 0.04), "Foliage", scale=(0.5, 0.8, 1.5), rot=(0.3 * math.cos(i), 0.3 * math.sin(i), i))
    elif kind == 6:  # collector's lit cube
        rbox("cube", (0.11, 0.11, 0.11), (x, y, z + 0.055), "Graphite", bevel=0.01).rotation_euler = Euler((0, 0, 0.5))
        rbox("cube_led", (0.114, 0.114, 0.012), (x, y, z + 0.055), "LED_Gold", bevel=0.0).rotation_euler = Euler((0, 0, 0.5))
    else:  # hourglass sculpture
        lathe("hourglass", [(0.0, 0.0), (0.045, 0.0), (0.045, 0.012), (0.008, 0.09), (0.045, 0.168), (0.045, 0.18), (0.0, 0.18)], loc, "Aluminium", steps=24)


def build_shelves():
    for side, seed in ((-1, 0), (1, 4)):
        x = side * 2.86
        y = JAMB - 0.22
        width, depth = 0.86, 0.34
        with Assembly(f"shelf_{side}", (x, y, 0.016)):
            for sx in (-1, 1):
                rbox("sh_side", (0.026, depth, 2.02), (sx * (width / 2 - 0.013), 0, 1.01), "Lacquer", bevel=0.008)
            rbox("sh_back", (width - 0.03, 0.014, 2.0), (0, depth / 2 - 0.007, 1.01), "ForestPanel", bevel=0.002)
            rbox("sh_plinth", (width, depth, 0.07), (0, 0, 0.035), "Lacquer", bevel=0.008)
            rbox("sh_cap", (width + 0.02, depth + 0.02, 0.03), (0, 0, 2.02), "Lacquer", bevel=0.008)
            star8("sh_star", 0.09, (0, depth / 2 - 0.016, 1.74), "Gold", thickness=0.005, depth=0.004)
            levels = [0.07, 0.5, 0.93, 1.36]
            for i, z in enumerate(levels):
                if i:
                    rbox("sh_glass", (width - 0.05, depth - 0.02, 0.012), (0, 0, z), "Glass", bevel=0.003)
                    rbox("sh_rail", (width - 0.05, 0.008, 0.016), (0, -depth / 2 + 0.012, z), "Aluminium", bevel=0.002)
                rbox("sh_led", (width - 0.1, 0.006, 0.006), (0, depth / 2 - 0.03, z + 0.4), "LED_Gold" if i % 2 else "LED_Green", bevel=0.0)
                top = z + (0.006 if i else 0.0)
                trophy((-0.2, -0.01, top), (seed + i * 2) % 8)
                trophy((0.2, 0.0, top), (seed + i * 2 + 1) % 8)


# ───────────────────────── export ─────────────────────────

def clean_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)


def join_by_material():
    """Apply modifiers and merge static meshes per material."""
    bpy.context.view_layer.update()
    static = [o for o in STATIC if o.name in bpy.data.objects and not o.hide_render]
    for obj in static:
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world
    bpy.ops.object.select_all(action="DESELECT")
    for obj in static:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = static[0]
    bpy.ops.object.convert(target="MESH")  # applies modifiers, converts curves
    # Box projection in physical units: stable texel density across large and
    # small parts, including prisms whose original mesh has no UV coordinates.
    for obj in static:
        key = obj.data.materials[0].name if obj.data.materials else ''
        if key not in ('Oak', 'Aluminium', 'Rubber', 'FabricWhite', 'FabricGreen', 'FabricDark'):
            continue
        uv = obj.data.uv_layers.active or obj.data.uv_layers.new(name='UVMap')
        scale = 1.4 if key == 'Oak' else 5.0
        for polygon in obj.data.polygons:
            axis = max(range(3), key=lambda i: abs(polygon.normal[i]))
            axes = ((1, 2), (0, 2), (0, 1))[axis]
            for loop_index in polygon.loop_indices:
                co = obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
                uv.data[loop_index].uv = (co[axes[0]] * scale, co[axes[1]] * scale)
    groups = {}
    for obj in static:
        key = obj.data.materials[0].name if obj.data.materials else "None"
        groups.setdefault(key, []).append(obj)
    for key, objs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objs:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        merged.name = "Studio_" + key
        log("material", key, "objects", len(objs), "tris", sum(len(p.vertices) - 2 for p in merged.data.polygons))


PREVIEW_SHOTS = {
    # name: (camera position, look-at target, focal length mm)
    "wide": ((-3.6, -5.6, 2.5), (0.2, 0.2, 1.6), 24),
    "front": ((0.0, -4.2, 1.9), (0.0, 0.3, 1.5), 28),
    "desk": ((0.25, -1.75, 1.5), (0.1, 0.2, 1.05), 26),
    "pc": ((3.3, -2.0, 1.55), (1.75, -0.15, 1.05), 40),
    "chair": ((-2.9, -3.0, 1.5), (-0.95, -1.2, 0.75), 40),
}


def render_previews():
    """Quick EEVEE renders so the model can be checked without the web app."""
    import os

    scene = bpy.context.scene
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = engine
            break
        except Exception:
            continue
    scene.render.resolution_x, scene.render.resolution_y = 1100, 760
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 88
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        pass
    world = bpy.data.worlds.new("Preview")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = rgba("ivory")
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    scene.world = world
    # stand-ins for the room: floor and the bay walls
    for name, size, loc in (
        ("pv_floor", (14, 12, 0.02), (0, -2, -0.012)),
        ("pv_back", (7.2, 0.05, 5.8), (0, BACK + 0.03, 2.9)),
        ("pv_left", (0.05, 0.5, 5.8), (-BAY - 0.03, JAMB + 0.2, 2.9)),
        ("pv_right", (0.05, 0.5, 5.8), (BAY + 0.03, JAMB + 0.2, 2.9)),
        ("pv_wall_l", (4.0, 0.05, 5.8), (-BAY - 2.0, JAMB, 2.9)),
        ("pv_wall_r", (4.0, 0.05, 5.8), (BAY + 2.0, JAMB, 2.9)),
    ):
        obj = rbox(name, size, loc, "Ivory", bevel=0.0, static=False)
        obj.parent = None
    for loc, energy, size in (((0, -1.5, 4.5), 900, 5.0), ((-3, -3.5, 3.2), 420, 3.0), ((3.2, -3.0, 2.6), 300, 3.0)):
        light = bpy.data.lights.new("pv_area", "AREA")
        light.energy, light.size = energy, size
        lamp = bpy.data.objects.new("pv_area", light)
        lamp.location = loc
        lamp.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(lamp)
    cam_data = bpy.data.cameras.new("pv_cam")
    cam = bpy.data.objects.new("pv_cam", cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    for name, (position, target, lens) in PREVIEW_SHOTS.items():
        cam.location = position
        cam.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
        cam_data.lens = lens
        scene.render.filepath = os.path.join(PREVIEW_DIR, "preview_" + name + ".jpg")
        bpy.ops.render.render(write_still=True)
        log("rendered", name)


def main():
    clean_scene()
    make_materials()
    build_shell()
    build_desk()
    build_monitors()
    build_keyboard()
    build_mouse_and_pad()
    build_headset()
    # Wireless desk setup: microphone omitted.
    build_accessories()
    build_desk_extras()
    build_pc()
    build_chair()
    build_shelves()
    # drop helper objects that were only used for layout
    for obj in list(bpy.data.objects):
        if obj.hide_render:
            if obj in STATIC:
                STATIC.remove(obj)
            bpy.data.objects.remove(obj, do_unlink=True)
    join_by_material()
    dynamic = [o.name for o in bpy.data.objects if o.name.startswith(("Screen_", "Rotor_"))]
    log("dynamic nodes", len(dynamic), ",".join(sorted(dynamic)))
    total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    log("total tris", total)
    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_image_format="JPEG",
        export_jpeg_quality=88,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
    )
    log("exported", OUT_PATH)
    if PREVIEW_DIR:
        os.makedirs(PREVIEW_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(PREVIEW_DIR, 'studio.blend'))


if __name__ == '__main__':
    try:
        main()
        if PREVIEW_DIR:
            render_previews()
        log("STATUS OK")
    except Exception:
        log("STATUS FAILED")
        log(traceback.format_exc())
    finally:
        with open(LOG_PATH, "w", encoding="utf-8") as f:
            f.write("\n".join(LOG) + "\n")
