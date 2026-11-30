"""Build the original Solstice circuit and garage models.

Run from the repository root: blender -b -t 4 -P scripts/circuit_assets.py
To compress GLBs, run gltfpack -cc -i <original.glb> -o <optimized.glb>.
"""
import bisect
import json
import math
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

OUT = (Path.cwd() / "public/game/solstice").resolve()
OUT.mkdir(parents=True, exist_ok=True)
WIDTH = 7.6


def linear(value):
    return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4


def material(name, rgb, roughness=.68):
    color = tuple(linear(int(rgb[i:i+2], 16) / 255) for i in (0, 2, 4)) + (1,)
    value = bpy.data.materials.new(name)
    value.diffuse_color = color
    value.use_nodes = True
    shader = value.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = roughness
    return value


def mesh(name, vertices, faces, color):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    geometry = bmesh.new()
    geometry.from_mesh(data)
    bmesh.ops.recalc_face_normals(geometry, faces=geometry.faces)
    geometry.to_mesh(data)
    geometry.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(color)
    return obj


def box(name, at, size, color, angle=0, edge=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.rotation_euler.z = angle
    obj.data.materials.append(color)
    if edge:
        bevel = obj.modifiers.new("Milled edges", "BEVEL")
        bevel.width = edge
        bevel.segments = 1
    return obj


def cylinder(name, at, radius, depth, color, sideways=False, segments=14):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=depth, location=at,
                                        rotation=(0, math.pi / 2 if sideways else 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(color)
    return obj


def loft(name, profiles, color):
    points = []
    for y, half_width, bottom, shoulder, top, roof in profiles:
        points.extend([(-half_width*.86, y, bottom), (half_width*.86, y, bottom),
                       (half_width, y, shoulder), (roof, y, top), (-roof, y, top),
                       (-half_width, y, shoulder)])
    count = 6
    quads = [tuple(range(count)), tuple(range(len(points)-count, len(points)))]
    for layer in range(0, len(points)-count, count):
        for i in range(count):
            j = (i + 1) % count
            quads.append((layer+i, layer+j, layer+j+count, layer+i+count))
    return mesh(name, points, quads, color)


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def export(slug):
    bpy.ops.export_scene.gltf(filepath=str(OUT / (slug + ".glb")), export_format="GLB", export_apply=True)


def render(slug, at, target, scale, resolution):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = .64
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes.get("Background")
    sky.inputs["Color"].default_value = (.65,.78,1.0,1)
    sky.inputs["Strength"].default_value = .64
    bpy.ops.object.light_add(type="SUN", location=(-scale*.4,-scale*.45,scale*.65))
    sun = bpy.context.object
    sun.rotation_euler = (Vector((0,0,0)) - sun.location).to_track_quat("-Z", "Y").to_euler()
    sun.data.energy = 2.4
    sun.data.angle = .28
    scene.render.film_transparent = True
    bpy.ops.object.camera_add(location=at)
    camera = bpy.context.object
    camera.rotation_euler = (Vector(target) - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = scale
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 83
    scene.render.filepath = str(OUT / (slug + ".webp"))
    bpy.ops.render.render(write_still=True)


rubber = material("Track rubber", "242934")
sidewall = material("Sidewall", "171c27")
hub = material("Forged silver", "9ca6b2")
black = material("Dark steel", "263243")
glass = material("Blue glass", "2f7c91", .33)
light = material("Running lights", "fff6dc")
accent = material("Ivory livery", "fff5e1")
red = material("Tail lights", "b92736")
bumper = material("Silver guard", "e1e8ed")


def wheels(x, positions, radius, width):
    for axle, y in enumerate(positions):
        for side in (-1, 1):
            center = x * side
            cylinder(f"Wheel {axle} {side}", (center, y, radius), radius, width, rubber, True)
            outer = center + width * .5 * side
            cylinder("Sidewall insert", (outer, y, radius), radius*.91, .035, sidewall, True)
            cylinder("Wheel hub", (outer+.025*side, y, radius), radius*.50, .043, hub, True, 10)
            cylinder("Axle lock", (outer+.05*side, y, radius), radius*.16, .055, black, True, 8)


def formula():
    paint = material("Paint", "ee4434", .33)
    loft("Open wheel chassis", [(-2.08,.28,.15,.28,.33,.23), (-1.20,.32,.13,.35,.49,.29),
         (-.45,.65,.16,.54,.72,.36), (.43,.70,.17,.57,.76,.39),
         (1.14,.62,.16,.55,.70,.40), (1.80,.39,.18,.40,.53,.28)], paint)
    loft("Nose stripe", [(-2.04,.052,.330,.344,.347,.043), (-1.19,.081,.478,.497,.501,.076),
         (-.63,.115,.638,.655,.662,.10)], accent)
    loft("Cockpit", [(-.55,.27,.56,.63,.67,.20), (-.18,.28,.66,.75,.81,.18), (.43,.31,.65,.75,.77,.23)], black)
    loft("Visor", [(-.48,.27,.61,.66,.68,.22), (-.18,.28,.7,.76,.79,.19)], glass)
    box("Pit intake", (.0,.57,.81), (.27,.32,.25), paint, edge=.045)
    box("Front spoiler", (0,-2.1,.18), (1.95,.43,.13), paint, edge=.035)
    box("Front splitter", (0,-2.31,.14), (1.93,.1,.07), accent, edge=.013)
    for side in (-1,1):
        box("Wing endplate", (.94*side,-2.09,.29), (.09,.42,.34), paint, edge=.027)
        box("Axle brace", (.65*side,-1.27,.36), (.75,.19,.11), black, edge=.03)
        box("Rear axle brace", (.65*side,1.28,.37), (.78,.24,.11), black, edge=.03)
        box("Wing strut", (.39*side,1.78,.72), (.12,.14,.72), black, edge=.016)
        box("Rear wing endplate", (.80*side,1.79,1.06), (.09,.57,.35), paint, edge=.025)
    box("Rear wing", (0,1.79,1.08), (1.66,.59,.16), paint, edge=.028)
    box("Rear wing stripe", (0,1.86,1.165), (.18,.50,.03), accent, edge=.006)
    box("Rain light", (0,1.94,.36), (.21,.07,.12), red, edge=.012)
    wheels(.91, (-1.30,1.27), .41, .39)


def wedge():
    paint = material("Paint", "466cdb", .29)
    loft("Touring shell", [(-2.12,.81,.19,.40,.44,.76), (-1.48,.98,.14,.48,.55,.89),
        (-.56,1.00,.19,.55,.63,.87), (.63,1.02,.16,.58,.65,.88),
        (1.65,.96,.18,.57,.65,.85), (2.03,.84,.23,.49,.56,.79)], paint)
    loft("Wraparound glass", [(-.99,.79,.53,.63,.65,.70), (-.26,.72,.59,.86,.96,.57),
        (.57,.70,.62,.90,.96,.58), (1.35,.70,.61,.69,.71,.66)], glass)
    loft("Roof skin", [(-.28,.59,.901,.943,.974,.55), (.29,.61,.908,.951,.980,.56),
        (.66,.59,.903,.937,.970,.54)], paint)
    box("Nose splitter", (0,-2.05,.20), (1.73,.25,.11), black, edge=.034)
    box("Rear diffuser", (0,2.0,.23), (1.65,.24,.18), black, edge=.04)
    for side in (-1,1):
        box("Headlight blade", (.63*side,-1.97,.44), (.37,.16,.065), light, angle=.16*side, edge=.027)
        box("Tail lamp", (.62*side,2.005,.46), (.40,.09,.08), red, edge=.025)
        box("Race skirt", (.94*side,.02,.22), (.12,1.77,.11), accent, edge=.025)
    box("Deck spoiler", (0,1.78,.76), (1.68,.34,.12), paint, edge=.035)
    wheels(.83, (-1.23,1.30), .35, .31)


def rally():
    paint = material("Paint", "288972", .39)
    loft("Rally hatch shell", [(-1.87,.81,.18,.56,.65,.74), (-1.40,.94,.16,.62,.74,.84),
        (-.57,.94,.18,.67,.78,.84), (.62,.95,.19,.66,.76,.84),
        (1.56,.91,.17,.66,.75,.81), (1.86,.80,.24,.56,.65,.72)], paint)
    loft("Rally panoramas", [(-1.0,.79,.73,.79,.81,.73), (-.54,.78,.75,1.10,1.20,.66),
        (.70,.78,.75,1.12,1.25,.69), (1.42,.75,.72,1.03,1.14,.66),
        (1.68,.73,.70,.87,.90,.68)], glass)
    loft("Ivory roof", [(-.55,.68,1.105,1.177,1.21,.65), (.75,.71,1.155,1.23,1.270,.69),
        (1.43,.69,1.065,1.119,1.158,.65)], accent)
    box("Rally grille", (0,-1.855,.48), (1.29,.13,.20), black, edge=.05)
    box("Skid plate", (0,-1.815,.25), (1.49,.22,.15), bumper, edge=.045)
    box("Rear bumper", (0,1.84,.29), (1.61,.19,.16), black, edge=.05)
    for side in (-1,1):
        box("Side molding", (.90*side,.03,.35), (.16,1.87,.19), black, edge=.045)
        box("Headlight", (.65*side,-1.883,.57), (.31,.14,.18), light, edge=.045)
        box("Tail lamp", (.66*side,1.84,.61), (.26,.12,.28), red, edge=.045)
        box("Roof rail", (.40*side,.35,1.28), (.09,1.41,.15), black, edge=.029)
    wheels(.86, (-1.11,1.12), .40, .36)


def catmull(a, b, c, d, t):
    return .5 * ((2*b) + (-a+c)*t + (2*a-5*b+4*c-d)*t*t + (-a+3*b-3*c+d)*t*t*t)


def path_samples():
    knots = list(map(Vector, [
        (-21,-17,2.0), (-9,-24,2.0), (11,-24,2.0), (29,-18,2.8),
        (38,-5,4.4), (34,8,6.1), (22,11,6.9), (14,6,7.4),
        (8,12,8.3), (-4,24,8.4), (-20,26,7.2), (-35,18,5.0),
        (-37,4,3.3), (-25,0,2.5), (-17,-5,2.1), (-19,-11,2.0),
    ]))
    raw = []
    for i in range(len(knots)):
        control = [knots[(i+s) % len(knots)] for s in (-1,0,1,2)]
        raw.extend(catmull(*control, step/100) for step in range(100))
    raw.append(raw[0])
    distances = [0]
    for a,b in zip(raw,raw[1:]):
        distances.append(distances[-1] + (b-a).length)
    points = []
    for i in range(360):
        distance = distances[-1]*i/360
        index = bisect.bisect_right(distances,distance)-1
        t = (distance-distances[index])/(distances[index+1]-distances[index])
        points.append(raw[index].lerp(raw[index+1], t))
    return points


def course():
    road = material("White composite road", "f7f7f5")
    ledge = material("Cast porcelain", "e4e7e9")
    curb = material("White kerb", "ffffff")
    rail = material("Satin white guard rail", "eceff0")
    seam = material("Road marking", "b5bdc6")
    dark = material("Paddock detail", "5d6574")
    grass = material("Snowfield", "e9edf0")
    lighter = material("Snowfield terraces", "f3f5f5")
    coral = material("Start lights", "f65242")
    points = path_samples()
    length = len(points)
    sides = []
    for i in range(length):
        tangent = points[(i+1) % length] - points[i-1]
        sides.append(Vector((-tangent.y,tangent.x,0)).normalized())

    def strip(name, left, right, color, offset=0):
        vertices = [tuple(p+s*d+Vector((0,0,offset))) for p,s in zip(points,sides) for d in (left,right)]
        faces = [(i*2,i*2+1,(i*2+3)%(length*2),(i*2+2)%(length*2)) for i in range(length)]
        mesh(name, vertices, faces, color)

    strip("Racing line", -WIDTH/2, WIDTH/2, road)
    strip("Lower deck", -WIDTH/2, WIDTH/2, ledge, -.58)
    for side in (-1,1):
        edges = [tuple(p+s*side*WIDTH/2+Vector((0,0,h))) for p,s in zip(points,sides) for h in (0,-.58)]
        faces = [(i*2,i*2+1,(i*2+3)%(length*2),(i*2+2)%(length*2)) for i in range(length)]
        mesh("Slab face", edges, faces, ledge)
        strip("Outer curb", side*(WIDTH/2-.29), side*WIDTH/2, curb, .039)
        strip("Continuous guard rail", side*(WIDTH/2-.17), side*WIDTH/2, rail, .43)
        rail_positions = [tuple(p+s*side*WIDTH/2+Vector((0,0,h))) for p,s in zip(points,sides) for h in (.35,.43)]
        mesh("Guard face", rail_positions, faces, curb)
        for i in range(0,length,9):
            p=points[i]+sides[i]*side*(WIDTH/2-.09)
            box("Guard upright", p+Vector((0,0,.20)), (.16,.16,.40), rail, edge=.014)

    def road_mark(index, across, size, color, height):
        spacing = (points[1] - points[0]).length
        vertices = []
        for travel, offset in ((-1,-1), (-1,1), (1,1), (1,-1)):
            position = index + travel * size[1] / (2 * spacing)
            lower = math.floor(position)
            blend = position - lower
            a, b = lower % length, (lower + 1) % length
            foot = points[a].lerp(points[b], blend)
            outward = sides[a].lerp(sides[b], blend)
            vertices.append(tuple(foot + outward * (across + offset * size[0] / 2) + Vector((0,0,height))))
        mesh("Course inlay", vertices, [(0,1,2,3)], color)

    for i in range(5,length,7):
        road_mark(i, 0, (.095,1.25), seam, .047)
    for index in (1,2):
        for column in range(12):
            road_mark(index,(column-5.5)*.53,(.53,.49), dark if (index+column)%2 else curb, .047)
    for i in range(17,length,14):
        p=points[i]
        top=p.z-.55
        box("Viaduct column", (p.x,p.y,top/2), (2.08,1.45,top), ledge, edge=.10)
        box("Column head", (p.x,p.y,top-.12), (3.12,1.85,.38), curb, edge=.072)

    for i in (3, 36, 89, 147, 203, 254):
        p=points[i]
        s=sides[i]
        angle=math.atan2(s.y,s.x)
        for side in (-1,1):
            foot=p+s*side*4.06
            box("Porcelain gate upright", foot+Vector((0,0,1.49)), (.29,.52,3.25), curb, angle, .065)
            box("Gate base", foot+Vector((0,0,.19)), (.57,.71,.38), ledge, angle, .044)
        box("Start gantry" if i==3 else "Checkpoint bridge", p+Vector((0,0,3.16)), (8.52,.62,.46), curb, angle, .09)
        for lamp in range(3):
            box("Gantry signal", p+s*(lamp-1)*.43+Vector((0,0,2.89)), (.23,.36,.13),
                coral if i==3 else seam, angle, .027)

    box("Main terrace", (0,0,-.49), (108,87,.9), grass, edge=.40)
    for x,y,width,depth,h in [(-3,10,14,8,.84), (25,-2,11,6,1.1), (-15,15,8,5,1.7),
                             (4,-11,17,3,.92), (-17,-27,23,5,.96), (41,18,7,6,2.3),
                             (-42,-13,8,9,1.38), (1,31,23,4,1.8)]:
        box("Porcelain paddock", (x,y,h*.5), (width,depth,h), lighter, edge=.14)
        box("Paddock top", (x,y,h+.03), (width+.15,depth+.12,.23), curb, edge=.075)
    for row in range(5):
        box("Terrace steps", (1,33+row*.73,.25+row*.22), (24,.85,.5+row*.44), rail, edge=.055)
    for x,y,z in [(-25,29,7),(29,17,6),(-4,-28,6),(33,-24,5),(-40,7,6)]:
        cylinder("Flood light column", (x,y,z*.5), .145,z, seam, segments=9)
        box("Flood light housing", (x,y,z), (1.18,.35,.22), curb, edge=.055)
    (OUT / "line.json").write_text(json.dumps([[round(p.x,4),round(p.z,4),round(-p.y,4)] for p in points],
                                              separators=(",",":"))+"\n")


for slug, build in (("formula",formula),("wedge",wedge),("rally",rally)):
    reset()
    build()
    export(slug)
    render(slug, (6.3,-8.5,5.6), (0,0,.52), 5.7, (600,350))

reset()
course()
export("course")
render("course", (70,-88,86), (1,1,3), 118, (1200,765))
