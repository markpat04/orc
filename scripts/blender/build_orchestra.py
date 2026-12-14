"""ORC original procedural storybook orchestra assets (CC0).

Run Blender --background --factory-startup --python build_orchestra.py -- --outdir REPO.
Writes public/models/orchestra.glb, assets/blender/orchestra.blend, and
.local/blender-build-result.json. Blender coordinates: X right, Y depth, Z up.
Actors face native -Y (glTF +Z). Anatomical conductor left is Blender +X.
Named conductor limbs have baked radius and UNIT mesh length along Blender Z,
which exports to glTF Y. Runtime replaces their midpoint/quaternion/Y length.
"""
import argparse
import json
import math
import sys
import time
import traceback
from datetime import datetime, timezone
from pathlib import Path

import bpy
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
parser = argparse.ArgumentParser()
parser.add_argument("--outdir", default=str(Path(__file__).resolve().parents[2]))
args = parser.parse_args(ARGS)
ROOT = Path(args.outdir).resolve()
LOG = ROOT / ".local" / "blender-build.log"
RESULT = ROOT / ".local" / "blender-build-result.json"
LOG.parent.mkdir(parents=True, exist_ok=True)
LOG.write_text("ORC Blender asset build starting\n", encoding="utf8")
START = time.time()
STARTED_AT = datetime.now(timezone.utc).isoformat()
RESULT.write_text(json.dumps({"success": None, "status": "building", "started_at": STARTED_AT}), encoding="utf8")
MESHES = {}
STATIC = []


def log(message):
    print(message, flush=True)
    with LOG.open("a", encoding="utf8") as stream:
        stream.write(str(message) + "\n")


def material(name, color, metallic=0, roughness=.65, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    if emission:
        shader.inputs["Emission Color"].default_value = (*color, 1)
        shader.inputs["Emission Strength"].default_value = emission
    return mat


def local_position(parent, point):
    return Vector(point) - Vector(parent.get("coordinate_origin", (0, 0, 0))) if parent else Vector(point)


def empty(name, position=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = local_position(parent, position)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = .12
    return obj


def mesh_object(name, mesh, position, scale=(1, 1, 1), parent=None, static=False):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = local_position(parent, position)
    obj.scale = scale
    if static:
        STATIC.append(obj)
    return obj


def primitive(shape, mat):
    key = (shape, mat.name)
    if key in MESHES:
        return MESHES[key]
    if shape == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8)
    elif shape == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1, depth=1)
    elif shape == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=1, radius2=0, depth=1)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    mesh = obj.data
    mesh.name = "Shared_" + shape + "_" + mat.name
    mesh.materials.append(mat)
    for polygon in mesh.polygons:
        polygon.use_smooth = shape in ("sphere", "cylinder")
    bpy.data.objects.remove(obj, do_unlink=True)
    MESHES[key] = mesh
    return mesh


def shape(name, kind, pos, size, mat, parent=None, static=False):
    return mesh_object(name, primitive(kind, mat), pos, size, parent, static)


def sphere(name, pos, size, mat, parent=None, static=False):
    return shape(name, "sphere", pos, size, mat, parent, static)


def cube(name, pos, size, mat, parent=None, static=False):
    return shape(name, "cube", pos, size, mat, parent, static)


def rod(name, a, b, radius, mat, parent=None, static=False):
    a, b = Vector(a), Vector(b)
    obj = shape(name, "cylinder", (a + b) * .5, (radius, radius, (b-a).length), mat, parent, static)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (b-a).to_track_quat("Z", "Y")
    return obj


def pipe(name, points, radius, mat, parent=None, static=False):
    # Beveled poly-curves are editable in the blend and portable mesh on export.
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 1
    curve.bevel_depth = radius
    curve.bevel_resolution = 1
    spline = curve.splines.new("POLY")
    spline.points.add(len(points)-1)
    for point, value in zip(spline.points, points):
        point.co = (*value, 1)
    curve.materials.append(mat)
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = -Vector(parent.get("coordinate_origin", (0, 0, 0))) if parent else (0, 0, 0)
    if static:
        STATIC.append(obj)
    return obj


def ring(name, center, radius, thickness, mat, parent=None, static=False):
    points = [(center[0]+radius*math.cos(i*math.tau/24), center[1]+radius*math.sin(i*math.tau/24), center[2]) for i in range(25)]
    return pipe(name, points, thickness, mat, parent, static)


def cloth_panel(name, verts, mat, parent):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], [tuple(range(len(verts)))])
    mesh.materials.append(mat)
    return mesh_object(name, mesh, (0, 0, 0), parent=parent)


def bell(name, start, end, radius, mat, parent):
    # Open brass flare, not a closed solid cone.
    a, b = Vector(start), Vector(end)
    length = (b-a).length
    vertices, faces = [], []
    for z, r in [(0, radius*.24), (length*.65, radius*.4), (length, radius)]:
        vertices.extend([(r*math.cos(i*math.tau/16), r*math.sin(i*math.tau/16), z) for i in range(16)])
    for layer in range(2):
        for i in range(16):
            j = (i+1) % 16
            faces.append((layer*16+i, layer*16+j, (layer+1)*16+j, (layer+1)*16+i))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = mesh_object(name, mesh, a, parent=parent)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (b-a).to_track_quat("Z", "Y")
    return obj


def violin(parent, section, wood, gold, ebony):
    upright = section in ("cello", "bass")
    scale = .34 if not upright else .65 if section == "cello" else .95
    base = empty("Instrument_"+section, (0, -.35, .93 if not upright else .26), parent)
    if not upright:
        base.rotation_euler[1] = -1.05
    # Distinct lower bouts, narrow waist, upper bouts and fingerboard.
    sphere("Lower_bout", (0, 0, scale*.35), (scale*.27, .055, scale*.33), wood, base)
    sphere("Upper_bout", (0, 0, scale*.76), (scale*.23, .05, scale*.25), wood, base)
    cube("Waist", (0, 0, scale*.56), (scale*.30, .085, scale*.28), wood, base)
    rod("Neck", (0, 0, scale*.89), (0, 0, scale*1.55), scale*.035, ebony, base)
    sphere("Scroll", (0, 0, scale*1.59), (scale*.08, .045, scale*.065), wood, base)
    for x in [-.025, -.008, .008, .025]:
        rod("String", (x, -.059, scale*.15), (x, -.059, scale*1.52), .0015, gold, base)
    for side in [-1, 1]:
        pipe("Sound_hole", [(side*scale*.13, -.06, scale*.39), (side*scale*.16, -.06, scale*.48), (side*scale*.12, -.06, scale*.57)], .006, ebony, base)
    rod("Bow_stick", (-scale*.55, -.09, scale*.55), (scale*.58, -.09, scale*.72), .006, wood, base)
    rod("Bow_hair", (-scale*.55, -.105, scale*.53), (scale*.58, -.105, scale*.70), .003, IVORY, base)
    if upright:
        rod("Endpin", (0, 0, 0), (0, 0, -.2), .012, ebony, base)


def woodwind(parent, section):
    if section == "flute":
        rod("Silver_flute", (-.08, -.23, 1.35), (.65, -.25, 1.35), .025, SILVER, parent)
        for i in range(8):
            sphere("Flute_key", (.05+i*.065, -.28, 1.37), (.025, .012, .025), GOLD, parent)
    elif section == "bassoon":
        rod("Bassoon_long_bore", (.12, -.38, .5), (.12, -.38, 1.55), .048, REDWOOD, parent)
        rod("Bassoon_return_bore", (-.02, -.38, .5), (-.02, -.38, 1.17), .04, REDWOOD, parent)
        pipe("Bassoon_crook", [(.12, -.38, 1.18), (.04, -.34, 1.35), (0, -.22, 1.4)], .012, SILVER, parent)
        pipe("Bassoon_U_joint", [(-.02, -.38, .5), (.02, -.38, .44), (.12, -.38, .5)], .035, SILVER, parent)
        for i in range(7): sphere("Bassoon_key", (.12, -.43, .64+i*.1), (.022, .012, .022), SILVER, parent)
    else:
        end = (.08, -.51, .72 if section == "clarinet" else .85)
        start = (0, -.23, 1.4)
        rod("Reed_body", start, end, .03 if section == "oboe" else .04, EBONY, parent)
        bell("Reed_bell", end, (end[0], end[1]-.04, end[2]-.13), .075 if section == "clarinet" else .05, EBONY, parent)
        a, b = Vector(start), Vector(end)
        for i in range(1, 8):
            point = a.lerp(b, i/9); point.y -= .035
            sphere("Reed_key", point, (.022, .014, .018), SILVER, parent)


def brass(parent, section):
    if section == "horn":
        points = [(.0+.24*math.cos(i*math.tau/32), -.4, 1.0+.24*math.sin(i*math.tau/32)) for i in range(33)]
        pipe("Horn_coiled_tubing", points, .025, GOLD, parent)
        pipe("Horn_leadpipe", [(0, -.22, 1.4), (-.19, -.3, 1.27), (-.24, -.4, 1.0)], .02, GOLD, parent)
        bell("Horn_flare", (.18, -.4, 1.0), (.43, -.35, .88), .17, GOLD, parent)
    elif section == "tuba":
        pipe("Tuba_large_loop", [(-.18, -.4, 1.2), (-.25, -.4, .65), (0, -.43, .48), (.23, -.4, .65), (.23, -.4, 1.28)], .065, GOLD, parent)
        bell("Tuba_upright_bell", (.23, -.4, 1.18), (.23, -.4, 1.65), .24, GOLD, parent)
        rod("Tuba_mouthpipe", (0, -.22, 1.4), (-.18, -.4, 1.2), .025, GOLD, parent)
    elif section == "trombone":
        pipe("Trombone_slide", [(-.1, -.28, 1.34), (-.1, -1.03, 1.1), (.02, -1.08, 1.1), (.02, -.3, 1.36)], .018, GOLD, parent)
        bell("Trombone_bell", (.12, -.3, 1.32), (.12, -.83, 1.32), .13, GOLD, parent)
        rod("Slide_brace", (-.1, -.75, 1.2), (.02, -.75, 1.2), .012, SILVER, parent)
    else:
        pipe("Trumpet_loop", [(-.1, -.25, 1.35), (-.1, -.65, 1.2), (.08, -.67, 1.2), (.08, -.3, 1.35)], .025, GOLD, parent)
        bell("Trumpet_bell", (.1, -.35, 1.36), (.1, -.83, 1.36), .12, GOLD, parent)
        for i in range(3):
            rod("Trumpet_valve", (-.08+i*.065, -.44, 1.22), (-.08+i*.065, -.44, 1.45), .022, SILVER, parent)


def percussion(parent, section):
    if section == "harp":
        base = empty("Golden_harp", (.15, -.45, .15), parent)
        rod("Harp_pillar", (-.35, 0, 0), (-.35, 0, 1.65), .065, GOLD, base)
        pipe("Harp_neck", [(-.35, 0, 1.65), (-.12, 0, 1.8), (.2, 0, 1.65), (.42, 0, 1.3)], .07, GOLD, base)
        rod("Harp_soundboard", (-.3, 0, .05), (.42, 0, 1.3), .09, REDWOOD, base)
        for i in range(11):
            t = i/12
            rod("Harp_string", (-.3+.68*t, -.03, .1+1.15*t), (-.3+.68*t, -.03, 1.67-.25*t), .003, SILVER if i % 3 else GOLD, base)
        cube("Harp_foot", (-.15, 0, .02), (.6, .22, .12), GOLD, base)
    elif section == "timpani":
        for index, x in enumerate([-.35, .35]):
            sphere("Timpani_copper_bowl", (x, -.6, .65), (.32, .32, .33), COPPER, parent)
            shape("Timpani_head", "cylinder", (x, -.6, .83), (.33, .33, .035), IVORY, parent)
            ring("Timpani_rim", (x, -.6, .85), .33, .018, GOLD, parent)
            for dx in [-.18, .18]: rod("Drum_leg", (x+dx, -.6, .5), (x+dx, -.6, .07), .018, EBONY, parent)
        for x in [-.18, .18]:
            rod("Timpani_mallet", (x, -.28, 1.05), (x, -.65, 1.2), .012, REDWOOD, parent)
            sphere("Mallet_felt", (x, -.65, 1.2), (.045, .045, .045), IVORY, parent)
    else:
        shape("Snare_drum", "cylinder", (0, -.55, .8), (.28, .28, .18), REDWOOD, parent)
        shape("Snare_head", "cylinder", (0, -.55, .9), (.29, .29, .025), IVORY, parent)
        ring("Snare_rim", (0, -.55, .92), .29, .018, SILVER, parent)
        rod("Cymbal_stand", (.45, -.4, 0), (.45, -.4, 1.25), .018, SILVER, parent)
        sphere("Bronze_cymbal", (.45, -.4, 1.26), (.33, .33, .035), GOLD, parent)
        for x in [-.16, .16]: rod("Drumstick", (x, -.28, 1.03), (x, -.62, 1.16), .009, IVORY, parent)


def chair_and_stand(position, angle, number):
    root = empty("Furniture_%02d" % number, position)
    root.rotation_euler.z = angle
    cube("Chair_seat", (0, .03, .58), (.48, .43, .09), CHAIR, root, True)
    cube("Chair_back", (0, .24, .99), (.46, .07, .66), CHAIR, root, True)
    for x in [-.18, .18]:
        for y in [-.12, .18]: rod("Chair_leg", (x, y, .56), (x, y, .03), .025, GOLD, root, True)
    rod("Stand_pole", (0, -.75, .03), (0, -.75, 1.01), .018, EBONY, root, True)
    for x, y in [(-.22, -.88), (.22, -.88), (0, -.5)]: rod("Stand_tripod", (0, -.75, .18), (x, y, .03), .014, EBONY, root, True)
    tray = cube("Stand_desk", (0, -.75, 1.02), (.48, .31, .025), EBONY, root, True)
    tray.rotation_euler.x = -.28
    page = cube("Open_score", (0, -.75, 1.045), (.42, .26, .008), PAPER, root, True)
    page.rotation_euler.x = -.28
    for line in range(4):
        rod("Score_staff", (-.17, -.83+line*.035, 1.07), (.17, -.83+line*.035, 1.07), .0015, EBONY, root, True)


def player(index, section, position, angle):
    root = empty("Player_%02d" % index, position)
    root.rotation_euler.z = angle
    root["section"] = section
    root["asset_kind"] = "seated_musician"
    skin = SKINS[index % len(SKINS)]
    robe = ROBES[index % len(ROBES)]
    hair = HAIRS[index % len(HAIRS)]
    chair_and_stand(position, angle, index)
    sphere("Player_torso", (0, .02, .98), (.23, .16, .36), robe, root)
    cube("Player_waistcoat", (0, -.145, 1.04), (.22, .025, .34), IVORY, root)
    rod("Player_collar_gold", (-.13, -.15, 1.21), (.13, -.15, 1.21), .018, GOLD, root)
    sphere("Player_hips", (0, 0, .68), (.23, .18, .15), robe, root)
    for side in [-1, 1]:
        rod("Seated_thigh", (side*.13, 0, .68), (side*.14, -.31, .56), .09, robe, root)
        rod("Seated_shin", (side*.14, -.31, .56), (side*.14, -.31, .12), .065, NAVY, root)
        sphere("Player_shoe", (side*.14, -.38, .07), (.085, .15, .07), EBONY, root)
    sphere("Player_neck", (0, 0, 1.3), (.075, .07, .1), skin, root)
    sphere("Player_head", (0, -.005, 1.46), (.15, .13, .19), skin, root)
    sphere("Player_hair", (0, .02, 1.55), (.155, .135, .13), hair, root)
    for side in [-1, 1]:
        sphere("Eye_white", (side*.053, -.124, 1.49), (.026, .013, .022), IVORY, root)
        sphere("Eye_pupil", (side*.053, -.137, 1.49), (.012, .006, .014), EBONY, root)
    sphere("Player_nose", (0, -.142, 1.44), (.027, .035, .035), skin, root)
    rod("Player_smile", (-.035, -.129, 1.39), (.035, -.129, 1.39), .006, ROSE, root)
    action = empty("Player_%02d_Action" % index, (0, 0, 1.06), root)
    action["coordinate_origin"] = [0, 0, 1.06]
    action["section"] = section
    # Arms and held instrument share one editable gesture pivot.
    for side in [-1, 1]:
        shoulder = (side*.21, -.015, 1.18)
        elbow = (side*.31, -.18, .99)
        wrist = (side*.16, -.4, 1.12)
        if section == "flute": wrist = (side*.18+.13, -.25, 1.34)
        if section in ("cello", "bass"): wrist = (side*.14, -.38, 1.15 if side < 0 else .82)
        rod("Player_upper_arm", shoulder, elbow, .07, robe, action)
        rod("Player_forearm", elbow, wrist, .055, robe, action)
        sphere("Player_hand", wrist, (.055, .04, .06), skin, action)
    if section in ("violin", "violin2", "viola", "cello", "bass"):
        violin(action, "violin" if section == "violin2" else section, REDWOOD, GOLD, EBONY)
    elif section in ("flute", "oboe", "clarinet", "bassoon"):
        woodwind(action, section)
    elif section in ("horn", "trumpet", "trombone", "tuba"):
        brass(action, section)
    else:
        percussion(action, section)


def limb_mesh(name, a, b, radius, mat, parent):
    key = ("unit_limb", radius, mat.name)
    if key not in MESHES:
        vertices, faces = [], []
        for z, profile in [(-.5, .0), (-.485, .6), (-.45, .95), (-.4, 1), (.4, 1), (.45, .95), (.485, .6), (.5, 0)]:
            vertices.extend([(radius*profile*math.cos(i*math.tau/12), radius*profile*math.sin(i*math.tau/12), z) for i in range(12)])
        for layer in range(7):
            for i in range(12):
                j = (i+1) % 12
                faces.append((layer*12+i, layer*12+j, (layer+1)*12+j, (layer+1)*12+i))
        mesh = bpy.data.meshes.new("Runtime_UnitZ_Capsule")
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(mat)
        for polygon in mesh.polygons: polygon.use_smooth = True
        MESHES[key] = mesh
    a, b = Vector(a), Vector(b)
    obj = mesh_object(name, MESHES[key], (a+b)*.5, (1, 1, (b-a).length), parent)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (b-a).to_track_quat("Z", "Y")
    obj["runtime_axis"] = "unit glTF +Y, center origin, radius baked"
    return obj


def conductor():
    root = empty("Conductor", (0, -4.3, .83))
    root["native_front"] = "Blender -Y / glTF +Z"
    root["anatomical_left"] = "Blender +X / glTF +X"
    root["authored_height_m"] = 2.15
    rig = empty("Conductor_Rig", parent=root)
    # Elegant original silver-haired fantasy musician; not a licensed character.
    for side in [-1, 1]:
        rod("Conductor_Trouser", (side*.11, 0, .1), (side*.12, .0, 1.0), .092, NAVY, root)
        sphere("Conductor_Boot", (side*.11, -.08, .07), (.095, .19, .08), EBONY, root)
        rod("Conductor_Trouser_Gold", (side*.17, -.005, .22), (side*.17, -.005, .98), .007, GOLD, root)
    sphere("Conductor_Ivory_Shirt", (0, -.02, 1.4), (.23, .13, .4), IVORY, root)
    cube("Conductor_High_Waist", (0, 0, 1.03), (.38, .24, .24), NAVY, root)
    cube("Conductor_Gold_Belt", (0, -.133, 1.1), (.38, .025, .045), GOLD, root)
    for side in [-1, 1]:
        sphere("Conductor_Velvet_Lapel", (side*.19, .015, 1.43), (.13, .15, .36), TEAL, root)
        rod("Conductor_Lapel_Trim", (side*.08, -.135, 1.7), (side*.14, -.145, 1.15), .009, GOLD, root)
        cloth_panel("Conductor_Magenta_Lining", [(side*.04, .12, 1.3), (side*.29, .12, 1.35), (side*.35, .26, .46), (side*.1, .24, .61)], MAGENTA, root)
        cloth_panel("Conductor_Coat_Tail", [(side*.04, .14, 1.3), (side*.3, .14, 1.35), (side*.35, .28, .46), (side*.1, .26, .61)], TEAL, root)
        rod("Conductor_Coat_Tail_Trim", (side*.3, .145, 1.35), (side*.35, .285, .46), .009, GOLD, root)
    for height in [1.23, 1.35, 1.47]: sphere("Conductor_Gold_Button", (0, -.16, height), (.018, .012, .018), GOLD, root)
    sphere("Conductor_Neck", (0, 0, 1.77), (.065, .065, .12), SKINS[0], root)
    sphere("Conductor_Head", (0, -.01, 1.95), (.15, .135, .19), SKINS[0], root)
    hair = empty("Conductor_Hair", parent=root)
    sphere("Silver_Hair_Crown", (0, .035, 2.04), (.165, .14, .135), SILVER_HAIR, hair)
    for index in range(9):
        x = -.14 + index*.035
        sphere("Long_Silver_Lock", (x, .105+abs(x)*.35, 1.72), (.035, .05, .35-abs(x)*.7), SILVER_HAIR, hair)
    for side in [-1, 1]:
        sphere("Silver_Front_Lock", (side*.14, -.07, 1.84), (.035, .045, .23), SILVER_HAIR, hair)
        sphere("Conductor_Eye_White", (side*.052, -.136, 1.98), (.03, .012, .022), IVORY, root)
        sphere("Conductor_Eye_Teal", (side*.052, -.149, 1.98), (.014, .006, .017), TEAL, root)
        sphere("Conductor_Earring", (side*.16, -.005, 1.9), (.02, .018, .035), GOLD, root)
    sphere("Conductor_Nose", (0, -.149, 1.93), (.025, .035, .04), SKINS[0], root)
    rod("Conductor_Smile", (-.035, -.135, 1.88), (.035, -.135, 1.88), .006, ROSE, root)
    for suffix, side in [("L", 1), ("R", -1)]:
        shoulder = (side*.24, 0, 1.65)
        elbow = (side*.48, -.08, 1.32)
        wrist = (side*.6, -.32, 1.15)
        tip = (side*.65, -.42, 1.09)
        for joint, point in [("Shoulder", shoulder), ("Elbow", elbow), ("Wrist", wrist)]:
            empty("Conductor_%s_%s_Anchor" % (joint, suffix), point, rig)
        limb_mesh("Conductor_UpperArm_"+suffix, shoulder, elbow, .075, TEAL, root)
        limb_mesh("Conductor_Forearm_"+suffix, elbow, wrist, .058, TEAL, root)
        limb_mesh("Conductor_Hand_"+suffix, wrist, tip, .048, SKINS[0], root)
    # A small baton is attached to the hand and inherits its live segment transform.
    hand = bpy.data.objects["Conductor_Hand_R"]
    rod("Conductor_Baton", (0, 0, .15), (0, 0, 2.8), .009, IVORY, hand)


def tower(x, y, height=3.5, radius=.75):
    z = .6
    shape("Castle_tower", "cylinder", (x, y, z+height/2), (radius, radius, height), STONE, static=True)
    for level in [.35, height*.5, height-.15]: ring("Tower_gold_cornice", (x, y, z+level), radius*1.03, .035, GOLD, static=True)
    shape("Mint_turret_roof", "cone", (x, y, z+height+.8), (radius*1.2, radius*1.2, 1.8), MINT, static=True)
    sphere("Roof_finial", (x, y, z+height+1.75), (.08, .08, .12), GOLD, static=True)
    for level in [1.1, 2.3]:
        if level > height-.5: continue
        cube("Tower_window", (x, y-radius-.015, z+level), (.24, .025, .54), WINDOW, static=True)
        sphere("Arched_window_top", (x, y-radius-.025, z+level+.25), (.12, .025, .15), WINDOW, static=True)
        rod("Window_mullion", (x, y-radius-.05, z+level-.2), (x, y-radius-.05, z+level+.3), .014, GOLD, static=True)


def scenery():
    shape("Floating_Terrace", "cylinder", (0, 0, .1), (8.8, 8.8, 1), STONE, static=True)
    ring("Terrace_Gold_Edge", (0, 0, .58), 8.73, .07, GOLD, static=True)
    shape("Floating_Island_Rock", "cone", (0, 0, -1.7), (8.6, 8.6, 3.8), ROCK, static=True).rotation_euler.x = math.pi
    for x in range(-8, 9):
        for y in range(-8, 9):
            if x*x+y*y < 72:
                cube("Terrace_Masonry", (x, y, .615), (.97, .97, .045), TILES[(x+y) % len(TILES)], static=True)
    for index in range(43):
        angle = math.radians(-42 + index*264/42)
        x, y = 8.55*math.cos(angle), 8.55*math.sin(angle)
        rod("Railing_Post", (x, y, .62), (x, y, 1.55), .035, GOLD, static=True)
        sphere("Railing_Pearl", (x, y, 1.58), (.055, .055, .055), IVORY, static=True)
    for height in [1.05, 1.5]:
        points = [(8.55*math.cos(math.radians(-42+i*264/80)), 8.55*math.sin(math.radians(-42+i*264/80)), height) for i in range(81)]
        pipe("Golden_Terrace_Rail", points, .025, GOLD, static=True)
    for x in [-5.8, 5.8]: tower(x, 6.1, 3.5, .72)
    for x in [-2.1, 2.1]: tower(x, 7.1, 4.6, .5)
    cube("Castle_Back_Wall", (0, 7.9, 1.65), (10.8, .38, 2.1), STONE, static=True)
    for x in [-4.6, -3.3, 3.3, 4.6]:
        cube("Wall_Recess", (x, 7.68, 1.7), (.65, .025, 1.2), WINDOW, static=True)
        sphere("Wall_Arched_Recess", (x, 7.65, 2.25), (.325, .04, .35), WINDOW, static=True)
    # Open central arch framing sky, modeled from individual stone voussoirs.
    for side in [-1, 1]: cube("Gateway_Pier", (side*1.25, 7.5, 2.15), (.45, .55, 3.1), STONE, static=True)
    for i in range(13):
        angle = i*math.pi/12
        block = cube("Arch_Stone", (1.25*math.cos(angle), 7.5, 3.7+1.25*math.sin(angle)), (.32, .6, .45), STONE, static=True)
        block.rotation_euler.y = angle-math.pi/2
    pipe("Arch_Gold_Inlay", [(1.01*math.cos(i*math.pi/32), 7.17, 3.7+1.01*math.sin(i*math.pi/32)) for i in range(33)], .018, GOLD, static=True)
    shape("Conductor_Podium", "cylinder", (0, -4.3, .72), (.8, .8, .23), NAVY, static=True)
    ring("Podium_Gold_Rim", (0, -4.3, .84), .8, .025, GOLD, static=True)
    for i, (x, y, z) in enumerate([(-10, 2, -1), (10, 5, -1), (-8, -3, -2), (8, -4, -2.6), (-12, 9, 2), (13, 9, 3)]):
        for j in range(5): sphere("Cloud_Island", (x+(j-2)*.65, y+.3*math.sin(j), z+.23*math.cos(j)), (1.15, .85, .45), CLOUD, static=True)
    # Small distant floating castle provides depth without external textures.
    shape("Far_Island", "cone", (-12, 11, 1.8), (2, 2, 2.4), ROCK, static=True).rotation_euler.x = math.pi
    for x in [-12.8, -11.3]: tower(x, 11, 3.1, .35)
    cube("Far_Bridge", (-12, 11, 2.3), (2.0, .5, 1.8), STONE, static=True)


def consolidate_static():
    # Join architecture/furniture by material after evaluating parent transforms.
    bpy.context.view_layer.update()
    groups = {}
    for obj in STATIC:
        if obj.type == "CURVE":
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.convert(target="MESH")
        matrix = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = matrix
        groups.setdefault(obj.data.materials[0].name, []).append(obj)
    for name, objects in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects: obj.select_set(True)
        # Join writes into the active mesh. Its primitive may also be used by
        # non-static instrument/body nodes: detach before joining, or every
        # remaining neck/rod would inherit the entire terrace/furniture mesh.
        objects[0].data = objects[0].data.copy()
        bpy.context.view_layer.objects.active = objects[0]
        bpy.ops.object.join()
        objects[0].name = "Scenery_"+name
    # Regression gate: reusable unit primitives must remain unit geometry.
    # A multi-user join mutation previously exploded props around every actor.
    for key, mesh in MESHES.items():
        if any(abs(component) > 1.001 for vertex in mesh.vertices for component in vertex.co):
            raise RuntimeError("Static join corrupted linked unit primitive: %s" % (key,))


def main():
    global GOLD, SILVER, EBONY, IVORY, PAPER, REDWOOD, COPPER, TEAL, NAVY, MAGENTA, ROSE, SILVER_HAIR, STONE, MINT, WINDOW, ROCK, CLOUD, CHAIR, SKINS, ROBES, HAIRS, TILES
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    GOLD = material("Antique_Gold", (.72, .46, .12), .65, .3)
    SILVER = material("Instrument_Silver", (.68, .78, .8), .75, .25)
    EBONY = material("Ebony", (.025, .035, .045), .05, .45)
    IVORY = material("Warm_Ivory", (.91, .85, .68))
    PAPER = material("Score_Paper", (.96, .93, .82))
    REDWOOD = material("Instrument_Rosewood", (.38, .095, .035), .05, .3)
    COPPER = material("Timpani_Copper", (.57, .21, .08), .65, .35)
    TEAL = material("Prince_Teal_Velvet", (.025, .23, .22), .1, .85)
    NAVY = material("Midnight_Navy", (.025, .055, .13), .05, .7)
    MAGENTA = material("Coat_Magenta_Lining", (.43, .04, .17), .05, .6)
    ROSE = material("Soft_Rose", (.4, .09, .09))
    SILVER_HAIR = material("Silver_Long_Hair", (.76, .81, .86), .3, .38)
    STONE = material("Castle_Cream_Stone", (.76, .68, .51))
    MINT = material("Turret_Mint_Copper", (.18, .43, .38), .25, .5)
    WINDOW = material("Deep_Teal_Windows", (.025, .12, .14), .1, .35)
    ROCK = material("Floating_Island_Stone", (.33, .38, .35))
    CLOUD = material("Cloud_Pearl", (.88, .91, .87))
    CHAIR = material("Chair_Dark_Walnut", (.17, .075, .045))
    SKINS = [material("Skin_%d" % i, color) for i, color in enumerate([(.78, .53, .38), (.45, .25, .15), (.65, .37, .22), (.87, .67, .49), (.3, .15, .09)])]
    ROBES = [material("Musician_Robe_%d" % i, color) for i, color in enumerate([(.06, .18, .22), (.22, .08, .2), (.13, .23, .16), (.13, .13, .28), (.28, .13, .07)])]
    HAIRS = [material("Hair_%d" % i, color) for i, color in enumerate([(.035, .025, .02), (.19, .065, .025), (.36, .24, .08), (.48, .5, .48)])]
    TILES = [material("Terrace_Tile_%d" % i, color) for i, color in enumerate([(.7, .65, .52), (.76, .71, .59), (.67, .63, .52)])]
    log("Materials ready; building castle terrace")
    scenery()
    rows = [
        ["violin"]*4+["violin2"]*4,
        ["viola"]*3+["cello"]*3+["bass"]*2,
        ["flute"]*2+["oboe"]*2+["clarinet"]*2+["bassoon"]*2,
        ["horn"]*2+["trumpet"]*2+["trombone"]*2+["tuba", "timpani", "percussion", "harp"],
    ]
    index = 0
    for row, sections in enumerate(rows):
        count = len(sections)
        for slot, section in enumerate(sections):
            x = (slot-(count-1)/2)*(1.28 if row < 3 else 1.05)
            y = -.8+row*1.65+.06*x*x
            angle = math.atan2(-x, y+4.3)
            player(index, section, (x, y, .66), angle)
            index += 1
    log("Built %d seated musicians; building conductor rig" % index)
    conductor()
    log("Consolidating static architecture and furniture")
    consolidate_static()
    # Convert remaining editable instrument curves for reliable GLB export.
    for obj in list(bpy.data.objects):
        if obj.type == "CURVE":
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.convert(target="MESH")
    bpy.context.scene.world.color = (.35, .45, .5)
    bpy.context.scene.unit_settings.system = "METRIC"
    scene = bpy.context.scene
    scene["asset_license"] = "CC0 original procedural geometry authored for ORC"
    scene["rig_contract"] = "Conductor limbs: local glTF Y unit length; baked radius; direct children"
    scene["section_count"] = 16
    scene["player_count"] = index
    # The editable source also has a usable preview camera/light setup; GLB excludes these.
    bpy.ops.object.camera_add(location=(13, -19, 11))
    camera = bpy.context.object
    camera.name = "Authoring_Preview_Camera"
    camera.rotation_euler = (Vector((0, 0, 1.5))-camera.location).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = 42
    scene.camera = camera
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1000
    scene.render.resolution_percentage = 100
    for name, position, power, size in [("Authoring_Key", (-6, -8, 13), 2300, 9), ("Authoring_Fill", (8, -3, 8), 1200, 7)]:
        light_data = bpy.data.lights.new(name, "AREA")
        light_data.energy = power
        light_data.shape = "DISK"
        light_data.size = size
        light = bpy.data.objects.new(name, light_data)
        bpy.context.collection.objects.link(light)
        light.location = position
        light.rotation_euler = (Vector((0, 0, 1))-light.location).to_track_quat("-Z", "Y").to_euler()
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (.47, .63, .72, 1)
    background.inputs["Strength"].default_value = .6
    bpy.ops.object.select_all(action="DESELECT")
    blend = ROOT / "assets" / "blender" / "orchestra.blend"
    glb = ROOT / "public" / "models" / "orchestra.glb"
    blend.parent.mkdir(parents=True, exist_ok=True)
    glb.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend))
    log("Saved editable Blender source; exporting GLB")
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_yup=True, export_extras=True, export_cameras=False, export_lights=False, export_animations=False)
    result = {"success": True, "started_at": STARTED_AT, "finished_at": datetime.now(timezone.utc).isoformat(), "blender": bpy.app.version_string, "players": index, "sections": sorted({obj.get("section") for obj in bpy.data.objects if obj.name.startswith("Player_") and obj.get("section")}), "glb": str(glb), "glb_bytes": glb.stat().st_size, "blend": str(blend), "blend_bytes": blend.stat().st_size, "seconds": round(time.time()-START, 2), "objects": len(bpy.data.objects), "shared_meshes": len(bpy.data.meshes)}
    RESULT.write_text(json.dumps(result, indent=2), encoding="utf8")
    log(json.dumps(result))


try:
    main()
except Exception:
    error = traceback.format_exc()
    log(error)
    RESULT.write_text(json.dumps({"success": False, "started_at": STARTED_AT, "error": error, "seconds": time.time()-START}, indent=2), encoding="utf8")
    raise
