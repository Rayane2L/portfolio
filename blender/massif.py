# Massif enneigé du portfolio : un sommet par catégorie de compétences.
# Usage : blender --background --factory-startup --python blender/massif.py -- <dossier glb> <dossier aperçus>
#
# Le terrain est un champ de hauteurs (sommets gaussiens + bruit de crêtes), simplifié par
# un Decimate pour rester léger sur le web. Le glb ne contient que les positions et les
# indices : la neige, la roche et la lumière de lune sont calculées par le shader du site
# (et par le matériau ci-dessous pour les aperçus Blender).
# Chaque sommet est exporté comme un nœud vide « sommet-<id> » placé sur son point culminant.

import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector, noise

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT_DIR = os.path.abspath(argv[0] if argv else "public/models")
PREVIEW_DIR = os.path.abspath(argv[1] if len(argv) > 1 else "blender/previews")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

# ---------- relief ----------
# (id, x, y, hauteur, rayon) ; y croît vers le fond, la caméra regarde depuis y négatif.
PEAKS = [
    ("cyber", 0.0, 2.2, 6.4, 3.4),
    ("web", 6.4, 3.6, 5.1, 3.0),
    ("langages", -6.6, 4.0, 4.8, 3.0),
    ("ia-data", -3.4, -0.9, 3.9, 2.4),
    ("infra", 3.6, -0.6, 3.6, 2.3),
    ("electronique", -11.2, 1.6, 3.0, 2.4),
]
# crêtes de fond, sans nom, pour l'impression de massif
FILLERS = [
    (-9.5, 8.5, 4.2, 3.6), (-2.5, 9.5, 4.8, 3.8), (4.5, 9.8, 4.6, 3.6), (11.0, 8.0, 4.0, 3.4),
    (10.5, 1.5, 2.6, 2.2), (-14.0, 6.5, 3.4, 3.0), (15.0, 5.0, 3.2, 3.0), (0.5, 6.0, 4.2, 3.0),
]

X0, X1, Y0, Y1 = -17.0, 17.0, -6.0, 12.0
NX, NY = 260, 140
TARGET_FACES = 16000


def bump(x, y, cx, cy, h, r):
    d = math.hypot(x - cx, (y - cy) * 1.15)
    # rayon modulé par l'angle : sommets dissymétriques, arêtes
    a = math.atan2(y - cy, x - cx)
    r *= 1.0 + 0.22 * math.sin(3 * a + cx) + 0.12 * math.sin(5 * a - cy)
    return h * math.exp(-((d / r) ** 1.3))


def height(x, y):
    h = 0.0
    for _, cx, cy, ph, r in PEAKS:
        h = max(h, bump(x, y, cx, cy, ph, r))
    for cx, cy, ph, r in FILLERS:
        h = max(h, bump(x, y, cx, cy, ph, r))
    # déformation du domaine : arêtes sinueuses plutôt que cônes réguliers
    w = noise.noise_vector(Vector((x * 0.12, y * 0.12, 1.7)), noise_basis="PERLIN_ORIGINAL")
    p = Vector(((x + 2.2 * w.x) * 0.24, (y + 2.2 * w.y) * 0.24, 0.0))
    ridges = noise.ridged_multi_fractal(p, 1.0, 2.1, 6, 1.0, 2.0, noise_basis="PERLIN_ORIGINAL")
    detail = noise.noise(Vector((x * 0.9, y * 0.9, 3.3)), noise_basis="PERLIN_ORIGINAL")
    env = min(1.0, h / 2.0)
    h += env * (1.0 * (ridges - 0.75)) + 0.14 * detail
    # vallée douce au premier plan
    h += 0.35 * max(0.0, (y - Y0) / (Y1 - Y0))
    return max(h, 0.0)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

verts = []
for j in range(NY + 1):
    y = Y0 + (Y1 - Y0) * j / NY
    for i in range(NX + 1):
        x = X0 + (X1 - X0) * i / NX
        verts.append((x, y, height(x, y)))
faces = []
for j in range(NY):
    for i in range(NX):
        a = j * (NX + 1) + i
        faces.append((a, a + 1, a + NX + 2, a + NX + 1))

mesh = bpy.data.meshes.new("massif")
mesh.from_pydata(verts, [], faces)
mesh.update()
terrain = bpy.data.objects.new("massif", mesh)
scene.collection.objects.link(terrain)

bpy.context.view_layer.objects.active = terrain
terrain.select_set(True)
dec = terrain.modifiers.new("simplifier", "DECIMATE")
dec.ratio = TARGET_FACES / (len(faces) * 2)
dec.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier=dec.name)
print("FACES", len(terrain.data.polygons), "VERTS", len(terrain.data.vertices))

# ---------- sommets : nœud vide sur le point culminant de chaque pic ----------
summits = {}
for pid, cx, cy, _, r in PEAKS:
    best = None
    for v in terrain.data.vertices:
        if math.hypot(v.co.x - cx, v.co.y - cy) < r * 0.6 and (best is None or v.co.z > best.z):
            best = v.co.copy()
    summits[pid] = best
    e = bpy.data.objects.new(f"sommet-{pid}", None)
    e.empty_display_type = "CONE"
    e.empty_display_size = 0.3
    e.location = best
    scene.collection.objects.link(e)
    print("SOMMET", pid, tuple(round(c, 2) for c in best))

# ---------- matériau des aperçus : neige selon altitude et pente ----------
mat = bpy.data.materials.new("neige-roche")
mat.use_nodes = True
nt = mat.node_tree
nt.nodes.clear()
out = nt.nodes.new("ShaderNodeOutputMaterial")
bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
bsdf.inputs["Roughness"].default_value = 0.85
geo = nt.nodes.new("ShaderNodeNewGeometry")
sep_n = nt.nodes.new("ShaderNodeSeparateXYZ")
sep_p = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(geo.outputs["True Normal"], sep_n.inputs[0])
nt.links.new(geo.outputs["Position"], sep_p.inputs[0])
slope = nt.nodes.new("ShaderNodeMapRange")
slope.inputs["From Min"].default_value = 0.55
slope.inputs["From Max"].default_value = 0.72
nt.links.new(sep_n.outputs["Z"], slope.inputs["Value"])
alt = nt.nodes.new("ShaderNodeMapRange")
alt.inputs["From Min"].default_value = 1.6
alt.inputs["From Max"].default_value = 2.6
nt.links.new(sep_p.outputs["Z"], alt.inputs["Value"])
both = nt.nodes.new("ShaderNodeMath")
both.operation = "MULTIPLY"
nt.links.new(slope.outputs["Result"], both.inputs[0])
nt.links.new(alt.outputs["Result"], both.inputs[1])
mix = nt.nodes.new("ShaderNodeMix")
mix.data_type = "RGBA"
mix.inputs["A"].default_value = (0.035, 0.045, 0.065, 1)  # roche
mix.inputs["B"].default_value = (0.72, 0.80, 0.95, 1)  # neige bleutée
nt.links.new(both.outputs[0], mix.inputs["Factor"])
nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
nt.links.new(bsdf.outputs[0], out.inputs[0])
terrain.data.materials.append(mat)
for p in terrain.data.polygons:
    p.use_smooth = False

# ---------- export : positions et indices seulement ----------
bpy.ops.object.select_all(action="DESELECT")
terrain.select_set(True)
for pid in summits:
    bpy.data.objects[f"sommet-{pid}"].select_set(True)
glb = os.path.join(OUT_DIR, "massif.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_yup=True,
                          export_apply=True, export_normals=False, export_texcoords=False,
                          export_materials="NONE")
print("GLB", glb, os.path.getsize(glb) // 1024, "Ko")

# ---------- aperçus ----------
world = bpy.data.worlds.new("nuit")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.006, 0.009, 0.02, 1)
bg.inputs["Strength"].default_value = 1.0
scene.world = world

moon = bpy.data.lights.new("lune", "SUN")
moon.energy = 2.2
moon.color = (0.72, 0.8, 1.0)
moon.angle = math.radians(1.5)
moon_obj = bpy.data.objects.new("lune", moon)
moon_obj.rotation_euler = (math.radians(58), 0, math.radians(-35))
scene.collection.objects.link(moon_obj)

cam_data = bpy.data.cameras.new("camera")
cam_data.lens = 32
cam = bpy.data.objects.new("camera", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
scene.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in engines else ("BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in engines else "CYCLES")
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x, scene.render.resolution_y = 1600, 900


def look(cam_obj, eye, target):
    cam_obj.location = eye
    cam_obj.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()


def shot(name, eye, target):
    look(cam, eye, target)
    scene.render.filepath = os.path.join(PREVIEW_DIR, name)
    bpy.ops.render.render(write_still=True)


shot("massif-ensemble.png", (0, -19, 6.5), (0, 3, 2.2))
c = summits["cyber"]
shot("massif-cyber.png", (c.x + 3.5, c.y - 7.5, c.z + 1.2), (c.x, c.y, c.z - 0.6))

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), "massif.blend"))
