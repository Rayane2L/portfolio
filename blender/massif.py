# Massif enneigé de l'accueil : un sommet par rubrique (Projets, Parcours, Compétences)
# et un alpiniste encapuchonné sur un rocher au premier plan (Contact).
# Usage : blender --background --factory-startup --python blender/massif.py -- <dossier glb> <dossier aperçus>
#
# Le terrain est un champ de hauteurs (sommets gaussiens + bruit de crêtes), simplifié par
# un Decimate pour rester léger sur le web. Le glb ne contient que les positions et les
# indices : la neige, la roche et la lumière de lune sont calculées par le shader du site
# (et par le matériau ci-dessous pour les aperçus Blender).
# Chaque sommet est exporté comme un nœud vide « sommet-<id> » placé sur son point culminant,
# l'alpiniste comme un maillage « alpiniste » avec un nœud vide « alpiniste-tete ».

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
    ("projets", 0.0, 2.4, 6.6, 3.5),
    ("parcours", -7.0, 3.6, 5.3, 3.1),
    ("competences", 6.8, 3.2, 5.6, 3.1),
]
# crêtes sans nom, pour l'impression de massif
FILLERS = [
    (-9.5, 8.5, 4.2, 3.6), (-2.5, 9.5, 4.8, 3.8), (4.5, 9.8, 4.6, 3.6), (11.0, 8.0, 4.0, 3.4),
    (-3.6, -0.6, 3.4, 2.3), (3.4, -0.3, 3.2, 2.2), (11.5, 1.5, 3.0, 2.4), (-12.0, 1.8, 3.2, 2.6),
    (-14.0, 6.5, 3.4, 3.0), (15.0, 5.0, 3.2, 3.0), (0.5, 6.5, 4.4, 3.0),
]
# rocher du premier plan où se tient l'alpiniste
OUTCROP = (3.6, -5.0, 1.6, 1.2)
# taille de l'alpiniste : assez grand pour se détacher dans la vue d'ensemble
CLIMBER_SCALE = 1.6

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
    h = max(h, bump(x, y, *OUTCROP))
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

# ---------- alpiniste ----------
ox, oy = OUTCROP[0], OUTCROP[1]
base = None
for v in terrain.data.vertices:
    if math.hypot(v.co.x - ox, v.co.y - oy) < 0.55 and (base is None or v.co.z > base.z):
        base = v.co.copy()
base.z -= 0.04  # pieds légèrement enfoncés dans la neige

parts = []


def part(obj):
    parts.append(obj)
    return obj


def cyl(r1, r2, depth, loc, rot=(0, 0, 0), verts=10):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    return part(bpy.context.object)


def ball(r, loc, scale=(1, 1, 1), seg=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2 + 1, radius=r, location=loc)
    o = bpy.context.object
    o.scale = scale
    return part(o)


def box(size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    return part(o)


# silhouette d'environ 1,3 unité : long manteau à capuche qui cache le corps, piolet à la main.
# Construite face à -y (vers la caméra), puis tournée de trois quarts.
cyl(0.06, 0.05, 0.3, (-0.08, 0.0, 0.15))                                 # jambes sous le manteau
cyl(0.06, 0.05, 0.3, (0.09, 0.03, 0.15), (math.radians(6), 0, 0))
box((0.11, 0.19, 0.07), (-0.08, -0.03, 0.035))                           # chaussures
box((0.11, 0.19, 0.07), (0.1, 0.0, 0.035))
cyl(0.34, 0.15, 0.82, (0, 0.02, 0.66), verts=12)                         # manteau évasé
ball(0.2, (0, 0.02, 1.06), (1.15, 0.9, 0.55))                            # épaules
box((0.3, 0.16, 0.44), (0, 0.2, 0.86), (math.radians(-8), 0, 0))         # sac à dos
ball(0.12, (0, -0.02, 1.2))                                              # tête (dans l'ombre de la capuche)
ball(0.16, (0, 0.03, 1.22), (1, 1.12, 1.15))                             # capuche
cyl(0.075, 0.0, 0.26, (0, 0.17, 1.31), (math.radians(-62), 0, 0), 8)     # pointe de la capuche, retombant dans le dos
cyl(0.06, 0.05, 0.5, (0.27, -0.12, 0.86), (math.radians(28), math.radians(-24), 0))  # bras tendu vers le piolet
cyl(0.06, 0.05, 0.46, (-0.26, 0.0, 0.84), (0, math.radians(14), 0))       # bras le long du corps
cyl(0.022, 0.018, 0.98, (0.4, -0.3, 0.49), (math.radians(6), math.radians(-5), 0), 6)  # manche du piolet
box((0.24, 0.04, 0.045), (0.42, -0.26, 0.99), (0, 0, math.radians(-12))) # tête du piolet

bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
climber = bpy.context.object
climber.name = "alpiniste"
climber.data.name = "alpiniste"
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
climber.location = base
climber.rotation_euler = (0, 0, math.radians(-32))  # trois quarts
climber.scale = (CLIMBER_SCALE,) * 3
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for p in climber.data.polygons:
    p.use_smooth = False
head = bpy.data.objects.new("alpiniste-tete", None)
head.location = base + Vector((0, 0, 1.42 * CLIMBER_SCALE))
scene.collection.objects.link(head)
print("ALPINISTE", tuple(round(c, 2) for c in base), len(climber.data.polygons), "faces")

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

dark = bpy.data.materials.new("alpiniste")
dark.use_nodes = True
dark.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.012, 0.016, 0.026, 1)
dark.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.7
climber.data.materials.append(dark)
for p in terrain.data.polygons:
    p.use_smooth = False

# ---------- export : positions et indices seulement ----------
bpy.ops.object.select_all(action="DESELECT")
terrain.select_set(True)
for pid in summits:
    bpy.data.objects[f"sommet-{pid}"].select_set(True)
climber.select_set(True)
head.select_set(True)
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


# même cadrage que la vue d'ensemble du site en 16:9 (voir fitOverview dans massif3d.ts)
cam_data.sensor_fit = "VERTICAL"
cam_data.sensor_height = 24
cam_data.lens = 12 / math.tan(math.radians(18))
shot("massif-ensemble.png", (-0.6, -16.95, 5.33), (-0.6, 2.5, 3.6))
c = climber.location
shot("massif-alpiniste.png", (base.x - 2.2, base.y - 5.4, base.z + 1.6), (base.x, base.y, base.z + 1.1))

# image de fond de l'accueil (pendant le chargement, et sans WebGL)
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 78
look(cam, (-0.6, -16.95, 5.33), (-0.6, 2.5, 3.6))
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.filepath = os.path.join(os.path.dirname(OUT_DIR), "assets", "massif.webp")
bpy.ops.render.render(write_still=True)

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), "massif.blend"))
