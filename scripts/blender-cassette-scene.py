#!/usr/bin/env python3
"""Render one cassette product photo in Blender Cycles.

Case about 109 x 70 x 17 mm, shell about 100 x 64 x 12 mm. Both stand
with the long side vertical, side by side, on a plain light ground.
The J-card sits inside the case and wraps the spine. The shell label
is a small paper sticker. No generated imagery.

Run:
  blender -b -P scripts/blender-cassette-scene.py -- classic-jazz /tmp/out.png
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
CARDS = ROOT / "scripts" / "cassette-mockups" / "cards"

# Millimetres. Scene unit is 1 mm.
CASE = (70.0, 17.0, 109.0)  # width, depth, height when standing
SHELL = (63.8, 12.0, 100.4)


def argv():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if len(args) != 2:
        raise SystemExit("usage: blender -b -P scripts/blender-cassette-scene.py -- <id> <out.png>")
    return args[0], Path(args[1])


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_obj(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    return link(obj)


def box(name, size, loc=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return obj


def cylinder(name, radius, depth, loc, rot=(0, 0, 0), verts=32):
    bpy.ops.mesh.primitive_cylinder_add(
        radius=radius, depth=depth, location=loc, rotation=rot, vertices=verts
    )
    obj = bpy.context.active_object
    obj.name = name
    return obj


def principled(name, color, roughness=0.4, transmission=0.0, ior=1.45, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Transmission Weight"].default_value = transmission
    bsdf.inputs["IOR"].default_value = ior
    if transmission > 0:
        mat.blend_method = "HASHED"
        mat.use_screen_refraction = True
    return mat


def image_mat(name, path: Path, roughness=0.55):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(path))
    tex.interpolation = "Cubic"
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def assign(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def boolean_cut(obj, cutter):
    mod = obj.modifiers.new("cut", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def bevel(obj, width, segments=3):
    mod = obj.modifiers.new("bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def shade_smooth(obj):
    for poly in obj.data.polygons:
        poly.use_smooth = True


def make_case(front_path: Path, spine_path: Path, origin):
    """Clear Norelco case standing on its short edge. Front faces -Y.

    Built from thin plates so the plastic stays clear and the card sits
    directly behind the front face, edge to edge.
    """
    w, d, h = CASE
    ox, oy, oz = origin
    plastic = principled("case-plastic", (0.95, 0.97, 0.98), roughness=0.04, transmission=1.0, ior=1.49)
    # Edges read as pale plastic, not a black outline.
    rim = principled("case-rim", (0.86, 0.88, 0.90), roughness=0.14, transmission=0.45, ior=1.49)
    wall = 1.15

    def plate(name, size, loc, mat):
        obj = box(name, size, loc)
        assign(obj, mat)
        return obj

    # Back, front, and four edges. Front is the face the camera sees.
    plate("case-back", (w, wall, h), (ox, oy + d / 2 - wall / 2, oz + h / 2), rim)
    plate("case-front", (w, wall, h), (ox, oy - d / 2 + wall / 2, oz + h / 2), plastic)
    plate("case-left", (wall, d, h), (ox - w / 2 + wall / 2, oy, oz + h / 2), rim)
    plate("case-right", (wall, d, h), (ox + w / 2 - wall / 2, oy, oz + h / 2), rim)
    plate("case-top", (w, d, wall), (ox, oy, oz + h - wall / 2), rim)
    plate("case-bottom", (w, d, wall), (ox, oy, oz + wall / 2), rim)

    # Card fills the front opening, just behind the plastic.
    card = box("jcard-front", (w - 1.6, 0.3, h - 1.6), (ox, oy - d / 2 + wall + 0.35, oz + h / 2))
    assign(card, image_mat("jcard-front", front_path, 0.58))
    uv_front(card)

    spine = box("jcard-spine", (0.3, d - 2.6, h - 2.2), (ox - w / 2 + wall + 0.35, oy, oz + h / 2))
    assign(spine, image_mat("jcard-spine", spine_path, 0.58))
    uv_spine(spine)

    return card


def uv_front(obj):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    xs = [v.co.x for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    min_x, max_x = min(xs), max(xs)
    min_z, max_z = min(zs), max(zs)
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            u = (co.x - min_x) / (max_x - min_x)
            v = (co.z - min_z) / (max_z - min_z)
            uv[li].uv = (u, v)


def uv_spine(obj):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    ys = [v.co.y for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    min_y, max_y = min(ys), max(ys)
    min_z, max_z = min(zs), max(zs)
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            u = (co.y - min_y) / (max_y - min_y)
            v = (co.z - min_z) / (max_z - min_z)
            uv[li].uv = (u, v)


def make_cassette(label_path: Path, origin):
    """Black short-run shell standing on its short edge. Front faces -Y.

    Built flat (long side on X), then rotated so the long side is vertical
    and the head openings sit at the bottom.
    """
    # Build in local millimetres, centred, then move and rotate as a group.
    parts = []
    shell_mat = principled("shell", (0.035, 0.035, 0.038), roughness=0.58)
    hub_mat = principled("hub", (0.78, 0.76, 0.72), roughness=0.38)
    tape_mat = principled("tape", (0.12, 0.07, 0.04), roughness=0.55)
    screw_mat = principled("screw", (0.35, 0.35, 0.36), roughness=0.28, metallic=0.85)
    window_mat = principled("window", (0.9, 0.92, 0.93), roughness=0.02, transmission=1.0, ior=1.49)

    length, thick, height = 100.4, 12.0, 63.8
    shell = box("shell", (length, thick, height), (0, 0, 0))
    bevel(shell, 1.4, 3)

    # Hub holes and the tape window, cut through the thickness.
    for x in (-21.25, 21.25):
        hole = cylinder("hub-hole", 5.6, thick + 2, (x, 0, 1.2), rot=(math.radians(90), 0, 0))
        boolean_cut(shell, hole)
    window = box("window-cut", (28.0, thick + 2, 13.5), (0, 0, 1.2))
    boolean_cut(shell, window)

    # Head openings along the bottom edge (negative Z), plus the trapezoid step.
    trap = box("trap", (62.0, thick + 2, 8.0), (0, 0, -30.2))
    boolean_cut(shell, trap)
    for x in (-32.0, 32.0):
        roller = cylinder("roller", 4.2, thick + 2, (x, 0, -24.5), rot=(math.radians(90), 0, 0))
        boolean_cut(shell, roller)
    for x in (-12.5, 12.5):
        cap = cylinder("capstan", 2.1, thick + 2, (x, 0, -26.2), rot=(math.radians(90), 0, 0))
        boolean_cut(shell, cap)

    # Screw holes, then screws sitting in them.
    screw_pts = [(-45.5, 27.2), (45.5, 27.2), (-45.5, -27.2), (45.5, -27.2), (0, -26.8)]
    for x, z in screw_pts:
        hole = cylinder("screw-hole", 1.5, thick + 2, (x, 0, z), rot=(math.radians(90), 0, 0), verts=16)
        boolean_cut(shell, hole)

    assign(shell, shell_mat)
    shade_smooth(shell)
    parts.append(shell)

    # Close the back of the shell so the studio does not show through the window.
    back = box("shell-back", (length - 3.0, 0.8, height - 3.0), (0, thick / 2 - 0.55, 0))
    assign(back, shell_mat)
    parts.append(back)

    # Clear window pane behind the opening.
    pane = box("window-pane", (27.2, 0.4, 12.8), (0, 0, 1.2))
    assign(pane, window_mat)
    parts.append(pane)

    # Tape pack visible through the window, larger on one hub.
    tape_l = cylinder("tape-l", 14.5, 8.2, (-21.25, 0, 1.2), rot=(math.radians(90), 0, 0), verts=48)
    tape_r = cylinder("tape-r", 10.2, 8.2, (21.25, 0, 1.2), rot=(math.radians(90), 0, 0), verts=48)
    assign(tape_l, tape_mat)
    assign(tape_r, tape_mat)
    parts.extend([tape_l, tape_r])

    # Hubs with a simple tooth ring.
    for x in (-21.25, 21.25):
        hub = cylinder("hub", 5.0, 8.4, (x, 0, 1.2), rot=(math.radians(90), 0, 0), verts=32)
        assign(hub, hub_mat)
        parts.append(hub)
        hole = cylinder("hub-center", 2.3, 8.8, (x, -0.2, 1.2), rot=(math.radians(90), 0, 0), verts=20)
        assign(hole, shell_mat)
        parts.append(hole)
        for i in range(6):
            ang = i * math.tau / 6
            tooth = box(
                "tooth",
                (1.8, 1.4, 3.1),
                (x + math.cos(ang) * 3.6, -5.5, 1.2 + math.sin(ang) * 3.6),
            )
            tooth.rotation_euler = (0, -ang, 0)
            assign(tooth, hub_mat)
            parts.append(tooth)

    for x, z in screw_pts:
        screw = cylinder("screw", 1.7, 0.7, (x, -thick / 2 + 0.15, z), rot=(math.radians(90), 0, 0), verts=16)
        assign(screw, screw_mat)
        parts.append(screw)

    # Paper label in the label well, text along the long side.
    label = box("label", (68.0, 0.2, 18.0), (0, -thick / 2 - 0.05, 17.5))
    assign(label, image_mat("label", label_path, 0.7))
    uv_label(label)
    parts.append(label)

    # Stand it up: long side vertical. Local +X becomes world +Z.
    # Head openings (local -Z) end up on the side, which is correct when
    # a cassette stands on its short edge.
    root = bpy.data.objects.new("cassette", None)
    link(root)
    for part in parts:
        part.parent = root
    root.rotation_euler = (0, math.radians(-90), 0)
    ox, oy, oz = origin
    root.location = (ox, oy, oz + SHELL[2] / 2)
    return root


def uv_label(obj):
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv = mesh.uv_layers.active.data
    xs = [v.co.x for v in mesh.vertices]
    zs = [v.co.z for v in mesh.vertices]
    min_x, max_x = min(xs), max(xs)
    min_z, max_z = min(zs), max(zs)
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            co = mesh.vertices[mesh.loops[li].vertex_index].co
            u = (co.x - min_x) / (max_x - min_x)
            v = (co.z - min_z) / (max_z - min_z)
            uv[li].uv = (u, v)


def setup_world_and_camera():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 6
    scene.cycles.transmission_bounces = 6
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1600
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"

    world = bpy.data.worlds.new("world")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (1, 1, 1, 1)
    bg.inputs["Strength"].default_value = 0.55

    # Ground and a plain backdrop.
    ground = box("ground", (800, 800, 1), (0, 0, -0.5))
    assign(ground, principled("ground", (0.97, 0.97, 0.965), roughness=0.65))
    backdrop = box("backdrop", (800, 1, 400), (0, 80, 160))
    assign(backdrop, principled("backdrop", (0.98, 0.98, 0.975), roughness=0.8))

    # One soft key, upper left.
    light_data = bpy.data.lights.new("key", "AREA")
    light_data.energy = 420000
    light_data.size = 260
    light_data.shape = "DISK"
    light = bpy.data.objects.new("key", light_data)
    link(light)
    light.location = (-90, -140, 180)
    light.rotation_euler = (math.radians(50), 0, math.radians(-25))

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 85
    cam_data.clip_start = 1
    cam_data.clip_end = 2000
    cam = bpy.data.objects.new("cam", cam_data)
    link(cam)
    scene.camera = cam
    # Look at the pair from slightly above, square frame.
    # Slightly off-axis so the case spine reads, far enough to hold both objects.
    cam.location = (-72, -458, 66)
    direction = Vector((-8, 0, 54)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


def main():
    rid, out = argv()
    clear()
    front = CARDS / f"{rid}-front.png"
    spine = CARDS / f"{rid}-spine.png"
    label = CARDS / f"{rid}-label.png"
    for path in (front, spine, label):
        if not path.exists():
            raise SystemExit(f"missing {path}")

    # Pair fills a square: case left, tape right, small gap.
    make_case(front, spine, (-50, 0, 0))
    make_cassette(label, (28, 0, 0))
    setup_world_and_camera()
    bpy.context.scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    print(f"rendered {rid} -> {out}")


if __name__ == "__main__":
    main()
