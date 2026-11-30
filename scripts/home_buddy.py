"""Build ProofLoop's original homepage mascot.

Run from the repository root with blender -b -t 4 -P scripts/home_buddy.py.
"""
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector


OUTPUT = Path.cwd() / "public/home"
OUTPUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)


def finish(hex_color, roughness=.58):
    def linear(channel):
        value = int(channel, 16) / 255
        return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4

    material = bpy.data.materials.new(hex_color)
    rgba = (*[linear(hex_color[i:i+2]) for i in range(0, 6, 2)], 1)
    material.diffuse_color = rgba
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = roughness
    return material


porcelain = finish("fff8e7")
lilac = finish("b9a4f4", .47)
lavender = finish("e1d8fd")
chalk = finish("f5eefc", .66)
night = finish("26243e", .28)
deep = finish("544577", .53)
lime = finish("e3f895", .43)
mint = finish("689685", .56)
plinth = finish("d9cdf6", .75)
trace = finish("ae99d9")


def pivot(name, at=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = at
    if parent:
        obj.parent = parent
    return obj


def box(name, at, size, material, bevel=.06, parent=None, rotation=None):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.location = at
    if parent:
        obj.parent = parent
    if rotation:
        obj.rotation_euler = rotation
    edges = obj.modifiers.new("Rounded edges", "BEVEL")
    edges.width, edges.segments = bevel, 5
    obj.modifiers.new("Face normals", "WEIGHTED_NORMAL").keep_sharp = True
    obj.data.materials.append(material)
    return obj


def sphere(name, at, size, material, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12)
    obj = bpy.context.object
    obj.name = name
    obj.location, obj.scale = at, size
    if parent:
        obj.parent = parent
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(material)
    return obj


def bar(name, start, end, radius, material, parent=None):
    a, b = Vector(start), Vector(end)
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius, depth=(b-a).length)
    obj = bpy.context.object
    obj.name = name
    obj.location = (a+b)/2
    obj.rotation_euler = (b-a).to_track_quat("Z", "Y").to_euler()
    if parent:
        obj.parent = parent
    obj.data.materials.append(material)
    bpy.ops.object.shade_smooth()
    return obj


def line(name, points, radius, material, parent=None):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.bevel_depth, data.bevel_resolution = radius, 3
    spline = data.splines.new("BEZIER")
    spline.bezier_points.add(len(points)-1)
    for point, coordinate in zip(spline.bezier_points, points):
        point.co = coordinate
        point.handle_left_type = point.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    obj.data.materials.append(material)


desk = pivot("Desk")
box("Base in lavender", (0,.04,.18), (4.62,3.08,.36), plinth, .17, desk)
box("Top surface", (0,.04,.38), (4.46,2.94,.14), chalk, .065, desk)
for x in (-1.97, 1.95):
    box("Base light", (x,-1.51,.22), (.20,.03,.055), lime, .015, desk)
line("Workbench trace", [(-2,-1.09,.458),(-1.31,-1.09,.458),(-1.01,-.85,.458),(-.71,-.85,.458)], .019, trace, desk)
line("Right workbench trace", [(2.02,-.95,.458),(1.44,-.95,.458),(1.28,-.70,.458)], .019, trace, desk)
for x, y in ((-2,-1.09), (2.02,-.95), (-.71,-.85)):
    sphere("Solder pad", (x,y,.462), (.046,.046,.02), deep, desk)

boots = pivot("Boots")
for side in (-1,1):
    hand = side*.44
    box("Rubber sole", (hand,-.27,.53), (.63,.86,.15), deep, .064, boots)
    box("Boot toe", (hand,-.29,.67), (.59,.79,.27), lavender, .115, boots)
    bar("Leg", (hand,.01,.70), (hand*.73,.01,1.06), .102, deep, boots)
    box("Boot stitch", (hand,-.68,.68), (.24,.023,.052), porcelain, .012, boots)

buddy = pivot("Buddy", (0,0,1.02))
box("Torso", (0,0,.28), (1.22,.99,.68), porcelain, .19, buddy)
box("Front plate", (0,-.490,.25), (.56,.062,.36), lavender, .068, buddy)
for i in (-1,0,1):
    box("ProofLoop stripe", (i*.123,-.530,.25), (.05,.022,.153), deep, .010,
        buddy, (0,radians(-29),0))
bar("Neck collar", (0,0,.59), (0,0,.76), .25, deep, buddy)

head = pivot("Head", (0,0,.72), buddy)
box("Screen housing", (0,0,.69), (2.33,1.56,1.43), lilac, .30, head)
box("Ceramic face rim", (0,-.67,.69), (2.10,.325,1.21), porcelain, .24, head)
box("Dark face", (0,-.825,.69), (1.72,.105,.93), night, .169, head)
box("Screen glint", (-.46,-.882,1.038), (.35,.011,.019), deep, .007, head,
    (0,radians(-7),0))
for side in (-1,1):
    sphere("Head pivot", (side*1.142,.105,.69), (.125,.254,.254), lavender, head)
    sphere("Pivot center", (side*1.234,.107,.69), (.049,.102,.102), deep, head)
    eye = pivot("EyeLeft" if side < 0 else "EyeRight", (side*.355,-.886,.785), head)
    box("Lime pixel", (0,0,0), (.142,.035,.229), lime, .052, eye)
line("Smile pixels", [(-.132,-.887,.596),(-.081,-.894,.535),(0,-.895,.516),(.083,-.894,.535),(.132,-.887,.596)], .026, lime, head)
for side in (-1, 1):
    box("Screen status", (side*.59,-.891,.52), (.112,.018,.02), deep, .007, head)
bar("Antenna seat", (-.52,.13,1.36), (-.52,.13,1.49), .12, deep, head)
bar("Angled antenna", (-.52,.13,1.46), (-.68,.11,1.79), .044, porcelain, head)
sphere("Antenna light", (-.69,.11,1.84), (.13,.13,.13), lime, head)

left = pivot("ArmLeft", (-.59,0,.45), buddy)
bar("Left upper arm", (0,0,0), (-.26,-.026,-.11), .089, deep, left)
sphere("Left elbow", (-.26,-.026,-.11), (.113,.115,.112), lavender, left)
bar("Left forearm", (-.26,-.026,-.11), (-.31,-.35,-.27), .076, deep, left)
box("Left glove", (-.30,-.43,-.28), (.30,.34,.28), porcelain, .104, left)

right = pivot("ArmRight", (.61,0,.43), buddy)
bar("Right upper arm", (0,0,0), (.265,-.04,-.07), .089, deep, right)
sphere("Right elbow", (.27,-.048,-.07), (.122,.112,.109), lavender, right)
bar("Right forearm", (.27,-.04,-.07), (.47,-.43,.07), .083, deep, right)
box("Right glove", (.49,-.51,.085), (.33,.31,.28), porcelain, .11, right)
tag = pivot("CheckTile", (.66,-.52,.31), right)
tag.rotation_euler = (radians(-7), radians(-10), radians(-11))
box("Tile housing", (0,0,0), (.82,.19,.76), lime, .117, tag)
box("Tile inset", (0,-.099,0), (.65,.04,.60), porcelain, .095, tag)
bar("Check short stroke", (-.16,-.13,.002), (-.033,-.13,-.114), .038, mint, tag)
bar("Check long stroke", (-.033,-.13,-.114), (.180,-.13,.152), .038, mint, tag)

bpy.ops.export_scene.gltf(filepath=str(OUTPUT / "proof-buddy.glb"), export_format="GLB", export_apply=True)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 44
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.view_settings.view_transform = "AgX"
scene.view_settings.exposure = .52
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (.82,.76,1,1)
bg.inputs["Strength"].default_value = .54

for location, power, size, color in [
    ((-2.8,-5.4,7), 583, 4.6, (1,.91,.83)),
    ((4.2,-1.3,5.8), 248, 3.8, (.88,.84,1)),
    ((.2,4.1,5.0), 365, 3.2, (1,.94,.84)),
]:
    bpy.ops.object.light_add(type="AREA", location=location)
    light = bpy.context.object
    light.data.energy, light.data.shape, light.data.size, light.data.color = power, "DISK", size, color
    light.rotation_euler = (Vector((0,0,1.6)) - light.location).to_track_quat("-Z","Y").to_euler()

bpy.ops.object.camera_add(location=(6.4,-10.8,6.1))
camera = bpy.context.object
camera.rotation_euler = (Vector((0,-.03,1.65)) - camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 6.2
scene.camera = camera
scene.render.resolution_x = 1080
scene.render.resolution_y = 945
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.color_mode = "RGBA"
scene.render.image_settings.quality = 86
scene.render.filepath = str(OUTPUT / "proof-buddy.webp")
bpy.ops.render.render(write_still=True)
